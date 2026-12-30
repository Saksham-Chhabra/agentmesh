import {
  AgentManifestSchema,
  LinksManifestSchema,
  ResolvedNetworkSchema,
  validateResolvedNetworkGraph,
  type AgentManifest,
  type LinksManifest,
  type ResolvedNetwork,
} from "@agentmesh/shared";
import { extractOrigin, OriginConsentError } from "./security.js";
import type { ConsentHandler, LoadedNetworkBundle, RuntimeEvent } from "./types.js";

export function validateManifest(input: unknown): AgentManifest {
  return AgentManifestSchema.parse(input);
}

export function validateResolvedNetwork(input: unknown): ResolvedNetwork {
  return ResolvedNetworkSchema.parse(input);
}

export function validateLinksManifest(input: unknown): LinksManifest {
  return LinksManifestSchema.parse(input);
}

/**
 * Resolves a manifest URL from either a direct manifest URL or a site origin.
 */
export function normalizeManifestUrl(urlOrOrigin: string): string {
  const trimmed = urlOrOrigin.trim();
  const parsed = new URL(trimmed);
  if (parsed.pathname.endsWith(".json")) {
    return parsed.toString();
  }
  return new URL("/.well-known/agent-manifest.json", parsed.origin).toString();
}

/**
 * WWAW MVP 0.3 Manifest Loader & Validator.
 * Enforces explicit origin consent BEFORE contacting any third-party origin.
 */
export async function loadWwawNetwork(input: {
  manifestUrlOrOrigin: string;
  networkName?: string;
  sameOrigin?: string;
  approvedOrigins?: Set<string>;
  onOriginConsent?: ConsentHandler;
  onEvent?: (event: RuntimeEvent) => void;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
}): Promise<LoadedNetworkBundle> {
  const fetchFn = input.fetchImpl ?? fetch;
  const manifestUrl = normalizeManifestUrl(input.manifestUrlOrOrigin);
  const origin = extractOrigin(manifestUrl);
  const approved = input.approvedOrigins ?? new Set<string>();
  const emit = (event: RuntimeEvent) => input.onEvent?.(event);

  const ensureConsent = async (targetUrl: string, reason: string) => {
    const targetOrigin = extractOrigin(targetUrl);
    if (input.sameOrigin && targetOrigin === input.sameOrigin) return;
    if (approved.has(targetOrigin)) return;

    emit({
      type: "consent_required",
      origin: targetOrigin,
      reason,
      timestamp: new Date().toISOString(),
    });

    const ok = input.onOriginConsent
      ? await input.onOriginConsent({ origin: targetOrigin, url: targetUrl, reason })
      : false;

    if (!ok) {
      emit({
        type: "consent_denied",
        origin: targetOrigin,
        timestamp: new Date().toISOString(),
      });
      throw new OriginConsentError(targetOrigin);
    }

    approved.add(targetOrigin);
    emit({
      type: "consent_granted",
      origin: targetOrigin,
      timestamp: new Date().toISOString(),
    });
  };

  await ensureConsent(manifestUrl, "Fetch WWAW agent-manifest.json");
  emit({ type: "status", message: `Fetching manifest ${manifestUrl}`, timestamp: new Date().toISOString() });

  const manifestRes = await fetchFn(manifestUrl, { signal: input.signal });
  if (!manifestRes.ok) {
    throw new Error(`Failed to fetch manifest (${manifestRes.status}) from ${manifestUrl}.`);
  }
  const manifestRaw = (await manifestRes.json()) as unknown;
  const manifest = validateManifest(manifestRaw);

  if (manifest.networks.length === 0) {
    throw new Error(`Manifest at ${manifestUrl} declares no published networks.`);
  }

  const entry = input.networkName
    ? manifest.networks.find((n) => n.name === input.networkName || n.slug === input.networkName)
    : manifest.networks[0];

  if (!entry) {
    throw new Error(
      `Requested network "${input.networkName}" was not found in manifest at ${manifestUrl}.`,
    );
  }

  await ensureConsent(entry.network_url, `Fetch resolved network definition "${entry.name}"`);
  emit({
    type: "status",
    message: `Loading network "${entry.name}" v${entry.version}`,
    timestamp: new Date().toISOString(),
  });

  const networkRes = await fetchFn(entry.network_url, { signal: input.signal });
  if (!networkRes.ok) {
    let serverReason = "";
    try {
      const errBody = (await networkRes.json()) as { message?: string };
      if (typeof errBody.message === "string" && errBody.message.trim()) {
        serverReason = errBody.message.trim();
      }
    } catch {
      // non-JSON error response
    }
    const hint =
      networkRes.status === 403
        ? " Switch to Hosted mode (Platform model or Hosted BYOK) to run paid or protected agents."
        : "";
    throw new Error(
      `Failed to fetch network definition (${networkRes.status}) from ${entry.network_url}.${serverReason ? ` ${serverReason}` : ""}${hint}`,
    );
  }
  const networkRaw = (await networkRes.json()) as unknown;
  const validation = validateResolvedNetworkGraph(networkRaw);
  if (!validation.result.valid || !validation.normalized) {
    const firstErr = validation.result.issues.find((i) => i.severity === "error")?.message ?? "Invalid graph.";
    throw new Error(`Network "${entry.name}" failed validation: ${firstErr}`);
  }

  let links: LinksManifest | null = null;
  if (entry.links_url) {
    await ensureConsent(entry.links_url, `Fetch links.json for "${entry.name}"`);
    const linksRes = await fetchFn(entry.links_url, { signal: input.signal });
    if (linksRes.ok) {
      links = validateLinksManifest(await linksRes.json());
    }
  }

  return {
    manifestUrl,
    origin,
    networkName: entry.name,
    version: entry.version,
    manifest,
    network: validation.normalized,
    links,
  };
}

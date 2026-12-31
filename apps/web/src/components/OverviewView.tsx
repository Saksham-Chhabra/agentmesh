import { useState } from "react";
import { ArrowUpRight, Check, Copy, Play, Plus } from "lucide-react";
import type { HealthPayload, ModelProviderDescriptor, PublicUser } from "../api";
import { HelpCard } from "./HelpCard";
import { MarketplaceSection } from "./MarketplaceSection";

interface ManifestNetworkItem {
  name: string;
  slug: string;
  version: string;
  front_agent: string;
  description?: string;
  execution_modes?: string[];
  capabilities?: string[];
}

export function OverviewView({
  health,
  manifest,
  providers,
  apiError,
  user,
  onNavigate,
  onRunNetwork,
  onOpenCreator,
}: {
  health: HealthPayload | null;
  manifest: Record<string, unknown> | null;
  providers: ModelProviderDescriptor[];
  apiError: string | null;
  user: PublicUser | null;
  onNavigate: (tab: string) => void;
  onRunNetwork: (slug: string) => void;
  onOpenCreator?: (handle: string) => void;
}) {
  const [copiedUrl, setCopiedUrl] = useState(false);

  const publishedNetworks = Array.isArray(manifest?.networks)
    ? (manifest.networks as ManifestNetworkItem[])
    : [];
  const manifestUrl = `${window.location.origin}/.well-known/agent-manifest.json`;

  async function copyManifestUrl() {
    try {
      await navigator.clipboard.writeText(manifestUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1600);
    } catch {
      // ignore clipboard restrictions
    }
  }

  return (
    <div className="animate-view-in space-y-8">
      {/* Page Header — concise operational console lead, zero landing-page bloat */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="display-title text-[28px] font-semibold text-[#f1f3f5]">Discover</h1>
          <p className="body-copy max-w-[60ch] text-[14px] text-[#8b93a1]">
            Portable multi-agent networks published under the Worldwide Agentic Web MVP 0.3 specification.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate("playground")}
            className="btn-secondary"
          >
            <Play className="h-3.5 w-3.5 translate-x-[0.5px]" />
            Run Playground
          </button>
          {user && (user.role === "developer" || user.role === "admin") && (
            <button
              type="button"
              onClick={() => onNavigate("studio")}
              className="btn-primary"
            >
              <Plus className="h-4 w-4 -ml-0.5" />
              New Network
            </button>
          )}
        </div>
      </header>

      {apiError && (
        <div
          role="alert"
          className="rounded-xl px-4 py-3 text-[13px] text-[#e27d7d]"
          style={{
            backgroundColor: "rgba(226, 125, 125, 0.08)",
            boxShadow: "0 0 0 1px rgba(226, 125, 125, 0.25)",
          }}
        >
          <strong className="font-medium text-[#f1f3f5]">Control Plane API unreachable.</strong>{" "}
          {apiError}
          {import.meta.env.DEV && (
            <>
              {" "}
              — run <code className="font-mono text-[12px]">npm start</code> to start local services.
            </>
          )}
        </div>
      )}

      {/* Unified Telemetry Strip — single hairline grid, zero box soup */}
      <section
        aria-label="System telemetry"
        className="panel overflow-hidden rounded-xl"
      >
        <div className="grid grid-cols-2 divide-x divide-y divide-white/[0.06] md:grid-cols-4 md:divide-y-0">
          <MetricCell
            label="Control Plane"
            value={health?.status === "ok" ? "Operational" : "Offline"}
            sub={health ? "Fastify 5 · API v1" : "No response"}
            tone={health?.status === "ok" ? "ok" : "bad"}
          />
          <MetricCell
            label="Ledger DB"
            value={health?.database === "connected" ? "Connected" : "Unavailable"}
            sub="MongoDB · Replica Set"
            tone={health?.database === "connected" ? "ok" : "bad"}
          />
          <MetricCell
            label="Published Networks"
            value={String(publishedNetworks.length)}
            sub={publishedNetworks.length === 1 ? "1 public WWAW entry" : `${publishedNetworks.length} public WWAW entries`}
            tone="neutral"
          />
          <MetricCell
            label="Discovery Profile"
            value={manifest ? "MVP 0.3" : "Unavailable"}
            sub="CORS * enabled"
            tone={manifest ? "neutral" : "warn"}
          />
        </div>

        {/* Live Manifest Endpoint Bar — signature hardware-patchbay line */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] bg-[#0e1013] px-5 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="shrink-0 text-[12px] font-medium text-[#8b93a1]">Manifest</span>
            <code className="truncate font-mono text-[12px] text-[#b4bac4]">{manifestUrl}</code>
          </div>
          <div className="-ml-2.5 flex items-center gap-1 sm:ml-0">
            <button
              type="button"
              onClick={() => void copyManifestUrl()}
              data-tooltip="Copy manifest URL"
              style={{ cursor: "copy" }}
              className="chip-press inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2.5 text-[12px] font-medium text-[#b4bac4] transition-colors duration-150 hover:bg-white/[0.06] hover:text-[#f1f3f5]"
            >
              {copiedUrl ? (
                <>
                  <Check className="animate-check-pop h-3.5 w-3.5 text-[#5cd68d]" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy URL
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => onNavigate("integrations")}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-md px-2.5 text-[12px] font-medium text-[#b4bac4] transition-colors duration-150 hover:bg-white/[0.06] hover:text-[#f1f3f5]"
            >
              Inspect
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Inference Routing Ledger — aligned table rows, zero awkward card voids */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#f1f3f5]">
              Inference Routing
            </h2>
            <HelpCard
              title="Provider-Independent Routing"
              badge="BYOK + Hosted"
              body="Agent definitions never hardcode a model vendor. In Browser Local mode, your active caller router overrides peer-published preferences; in Hosted mode, you pick a managed tier or send ephemeral X-Byok-* headers."
            />
          </div>
          <span className="text-[12px] text-[#8b93a1]">
            Caller router takes precedence · Keys remain isolated from agents
          </span>
        </div>

        <div className="panel overflow-hidden rounded-xl">
          {/* Mobile stacked rows — zero horizontal clipping at 390px */}
          <div className="divide-y divide-white/[0.06] sm:hidden">
            {providers.length === 0 ? (
              <div className="px-4 py-5 text-center text-[13px] text-[#8b93a1]">
                Loading inference provider status…
              </div>
            ) : (
              providers.map((p) => (
                <div key={p.id} className="space-y-1.5 px-4 py-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-medium text-[#f1f3f5]">{p.displayName}</span>
                    <StatusDot
                      tone={
                        p.status === "available"
                          ? "ok"
                          : p.status === "caller_supplied"
                            ? "info"
                            : "warn"
                      }
                      label={
                        p.status === "available"
                          ? "Available"
                          : p.status === "caller_supplied"
                            ? "BYOK"
                            : "Unavailable"
                      }
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[12px] text-[#b4bac4]">
                    <span>{p.modelIdentifier}</span>
                    <span className="text-[#6d7584]">·</span>
                    <span className="font-sans text-[#8b93a1]">
                      {p.executionScope === "platform_hosted" ? "Platform hosted" : "Caller direct"}
                    </span>
                  </div>
                  <p className="text-[12px] leading-relaxed text-[#8b93a1]">
                    {p.reason ?? p.providerLabel}
                  </p>
                </div>
              ))
            )}
          </div>

          {/* Desktop single-baseline ledger table */}
          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-white/[0.06] text-[12px] text-[#8b93a1]">
                  <th className="whitespace-nowrap px-5 py-3 font-medium">Option</th>
                  <th className="whitespace-nowrap px-4 py-3 font-medium">Model ID</th>
                  <th className="whitespace-nowrap px-4 py-3 font-medium">Scope</th>
                  <th className="whitespace-nowrap px-4 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Configuration</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {providers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-6 text-center text-[13px] text-[#8b93a1]">
                      Loading inference provider status…
                    </td>
                  </tr>
                ) : (
                  providers.map((p) => (
                    <tr key={p.id} className="row-hover transition-colors duration-150">
                      <td className="whitespace-nowrap px-5 py-3.5 font-medium text-[#f1f3f5]">
                        {p.displayName}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 font-mono text-[12px] text-[#b4bac4]">
                        {p.modelIdentifier}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-[12px] text-[#8b93a1]">
                        {p.executionScope === "platform_hosted" ? "Platform hosted" : "Caller direct"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <StatusDot
                          tone={
                            p.status === "available"
                              ? "ok"
                              : p.status === "caller_supplied"
                                ? "info"
                                : "warn"
                          }
                          label={
                            p.status === "available"
                              ? "Available"
                              : p.status === "caller_supplied"
                                ? "BYOK Ready"
                                : "Unavailable"
                          }
                        />
                      </td>
                      <td className="px-5 py-3.5 text-[12px] text-[#8b93a1]">
                        {p.reason ?? p.providerLabel}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Searchable Marketplace Catalog (Phase 6) */}
      <MarketplaceSection
        user={user}
        onRunNetwork={onRunNetwork}
        onCreateNew={() => onNavigate("studio")}
        onOpenCreator={onOpenCreator}
      />
    </div>
  );
}

function MetricCell({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub: string;
  tone: "ok" | "bad" | "warn" | "neutral";
}) {
  const dotColor =
    tone === "ok"
      ? "bg-[#5cd68d]"
      : tone === "bad"
        ? "bg-[#e27d7d]"
        : tone === "warn"
          ? "bg-[#d8a75c]"
          : "bg-[#8b93a1]";
  return (
    <div className="px-5 py-4">
      <div className="text-[12px] font-medium text-[#8b93a1]">{label}</div>
      <div className="mt-2 flex items-center gap-2">
        {tone !== "neutral" && <span className={`h-2 w-2 shrink-0 rounded-full ${dotColor}`} />}
        <span className="font-mono text-[17px] font-medium tabular-nums tracking-[-0.015em] text-[#f1f3f5]">
          {value}
        </span>
      </div>
      <div className="mt-1 truncate text-[12px] text-[#8b93a1]">{sub}</div>
    </div>
  );
}

function StatusDot({ tone, label }: { tone: "ok" | "warn" | "info"; label: string }) {
  const dot =
    tone === "ok" ? "bg-[#5cd68d]" : tone === "info" ? "bg-[#8db3d1]" : "bg-[#d8a75c]";
  const text =
    tone === "ok" ? "text-[#a7e6be]" : tone === "info" ? "text-[#b6d0e6]" : "text-[#e7c489]";
  return (
    <span className={`inline-flex items-center gap-2 text-[12px] font-medium ${text}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {label}
    </span>
  );
}

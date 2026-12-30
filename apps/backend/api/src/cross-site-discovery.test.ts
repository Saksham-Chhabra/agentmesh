import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { AgentManifestSchema, LinksManifestSchema, WWAW_SPEC_PROFILE } from "@agentmesh/shared";
import { buildApp } from "./app.js";

function listenExternalWwawSite(handler: (req: http.IncomingMessage, res: http.ServerResponse, origin: string) => void) {
  return new Promise<{ server: http.Server; origin: string; close: () => Promise<void> }>((resolve) => {
    const server = http.createServer((req, res) => {
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      handler(req, res, `http://127.0.0.1:${port}`);
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      const origin = `http://127.0.0.1:${port}`;
      resolve({
        server,
        origin,
        close: () => new Promise<void>((resClose) => server.close(() => resClose())),
      });
    });
  });
}

test("Cross-website discovery: two independent origins discover public agents, enforce CORS, hide private & protect paid definitions", async () => {
  let siteAReceivedAuth = false;
  let siteBReceivedAuth = false;

  // Site A: real AgentMesh control plane running on an ephemeral local port
  const { app: siteA, config: siteAConfig } = await buildApp({
    config: {
      nodeEnv: "test",
      databasePath: ":memory:",
      corsAllowedOrigins: ["https://allowed-consumer.example"],
      env: {
        NODE_ENV: "test",
        CORS_ALLOWED_ORIGINS: "https://allowed-consumer.example",
      },
    },
  });
  await siteA.listen({ host: "127.0.0.1", port: 0 });
  const addrA = siteA.server.address();
  const portA = typeof addrA === "object" && addrA ? addrA.port : 0;
  const originA = `http://127.0.0.1:${portA}`;
  siteAConfig.publicSiteUrl = originA;

  // Site B: independent external website implementing WWAW MVP 0.3
  const siteB = await listenExternalWwawSite((req, res, originB) => {
    if (req.headers.authorization) siteBReceivedAuth = true;
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Access-Control-Allow-Origin", "*");
    if (req.url === "/.well-known/agent-manifest.json") {
      res.end(
        JSON.stringify({
          spec_profile: WWAW_SPEC_PROFILE,
          site: { name: "External Weather Site", origin: originB },
          generated_at: new Date().toISOString(),
          policies: {
            caller_controls_router: true,
            cross_origin_requires_consent: true,
            private_context_stripped: true,
          },
          allowed_peers: [originA],
          networks: [
            {
              name: "weather-radar",
              slug: "weather-radar",
              version: "1.0.0",
              front_agent: "forecaster",
              description: "Forecasts weather across cities.",
              network_url: `${originB}/networks/weather-radar/1.0.0/network.json`,
              capabilities: ["forecaster"],
              execution_modes: ["browser_local"],
              tags: ["weather"],
              checksum_sha256: "f".repeat(64),
            },
          ],
        }),
      );
      return;
    }
    if (req.url === "/networks/weather-radar/1.0.0/network.json") {
      res.end(
        JSON.stringify({
          tools: [{ name: "forecaster", instructions: "Return forecast JSON.", tools: [] }],
        }),
      );
      return;
    }
    res.statusCode = 404;
    res.end(JSON.stringify({ error: "NOT_FOUND" }));
  });

  try {
    // Register developer on Site A and publish 3 networks: public, paid discoverable, private
    const reg = await siteA.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: {
        email: "dev-a@example.com",
        password: "StrongPassword123",
        displayName: "Site A Dev",
        role: "developer",
      },
    });
    const tokenA: string = reg.json().session.token;

    const makeDraft = (peerToB: boolean) => ({
      frontAgent: "coordinator",
      tags: ["cross-site"],
      license: "MIT",
      modelTier: "caller_default" as const,
      temperature: 0.2,
      maxTokens: 1024,
      maxSteps: 10,
      maxIterations: 5,
      maxDelegationDepth: 3,
      maxExecutionSeconds: 60,
      maxAttempts: 1,
      maxBudgetMicrocredits: 0,
      commonReplacements: {},
      privateContextPolicy: "deny_by_default" as const,
      peers: peerToB
        ? [
            {
              alias: "weather",
              manifestUrl: `${siteB.origin}/.well-known/agent-manifest.json`,
              networkName: "weather-radar",
              description: "External weather peer on Site B",
              requiresConsent: true,
            },
          ]
        : [],
      agents: [
        {
          name: "coordinator",
          description: "Front coordinator",
          instructions: "Route queries.",
          command: "Go.",
          inputSchema: { type: "object" as const },
          modelTier: "caller_default" as const,
          timeoutSeconds: 30,
          maxInvocations: 4,
          privateContextPolicy: "deny_by_default" as const,
          privateContextKeys: [],
          mcpToolRefs: [],
          delegatesTo: [],
          peerRefs: peerToB ? ["weather"] : [],
        },
      ],
    });

    async function createAndPublish(opts: {
      slug: string;
      visibility: "public" | "discoverable" | "private";
      pricingMode: "free_local" | "per_execution";
      priceMicrocredits?: number;
      peerToB?: boolean;
    }) {
      const c = await siteA.inject({
        method: "POST",
        url: "/api/v1/networks",
        headers: { authorization: `Bearer ${tokenA}` },
        payload: {
          slug: opts.slug,
          title: opts.slug,
          description: `Test network ${opts.slug}`,
          category: "general",
          visibility: opts.visibility,
          pricingMode: opts.pricingMode,
          priceMicrocredits: opts.priceMicrocredits ?? 0,
          draftDefinition: makeDraft(Boolean(opts.peerToB)),
        },
      });
      assert.equal(c.statusCode, 201, `Create ${opts.slug} failed: ${c.body}`);
      const id = c.json().network.id as string;
      const p = await siteA.inject({
        method: "POST",
        url: `/api/v1/networks/${id}/publish`,
        headers: { authorization: `Bearer ${tokenA}` },
        payload: { version: "1.0.0" },
      });
      assert.equal(p.statusCode, 201, `Publish ${opts.slug} failed: ${p.body}`);
    }

    await createAndPublish({
      slug: "public-trip-planner",
      visibility: "public",
      pricingMode: "free_local",
      peerToB: true,
    });
    await createAndPublish({
      slug: "paid-market-intel",
      visibility: "discoverable",
      pricingMode: "per_execution",
      priceMicrocredits: 25_000,
    });
    await createAndPublish({
      slug: "secret-internal-bot",
      visibility: "private",
      pricingMode: "free_local",
    });

    // 1. Site B fetches Site A's manifest over REAL HTTP from an untrusted origin
    const manifestRespA = await fetch(`${originA}/.well-known/agent-manifest.json`, {
      headers: { Origin: siteB.origin },
    });
    assert.equal(manifestRespA.status, 200);
    assert.equal(manifestRespA.headers.get("access-control-allow-origin"), "*");
    assert.equal(
      manifestRespA.headers.get("access-control-allow-credentials"),
      null,
      "Wildcard CORS must NEVER be paired with Allow-Credentials: true.",
    );

    const parsedA = AgentManifestSchema.parse(await manifestRespA.json());
    const slugsA = parsedA.networks.map((n) => n.slug);
    assert.ok(slugsA.includes("public-trip-planner"), "Public agent must be discoverable");
    assert.ok(slugsA.includes("paid-market-intel"), "Paid discoverable agent listing must be discoverable");
    assert.ok(!slugsA.includes("secret-internal-bot"), "Private agent MUST NOT appear in manifest");

    // 2. Site A's public agent follows links.json -> Site B's manifest -> Site B's network.json
    const publicEntry = parsedA.networks.find((n) => n.slug === "public-trip-planner")!;
    assert.ok(publicEntry.links_url, "Public agent with peer should expose links_url");
    // NOTE: publicSiteUrl in buildApp was baked before listen() so normalize host for loopback check
    const linksPath = new URL(publicEntry.links_url!).pathname;
    const linksResp = await fetch(`${originA}${linksPath}`, { headers: { Origin: siteB.origin } });
    assert.equal(linksResp.status, 200);
    const parsedLinks = LinksManifestSchema.parse(await linksResp.json());
    const weatherPeer = parsedLinks.peers.weather!;
    assert.equal(weatherPeer.manifest_url, `${siteB.origin}/.well-known/agent-manifest.json`);

    const manifestRespB = await fetch(weatherPeer.manifest_url, { headers: { Origin: originA } });
    assert.equal(manifestRespB.status, 200);
    const parsedB = AgentManifestSchema.parse(await manifestRespB.json());
    const weatherEntry = parsedB.networks.find((n) => n.slug === weatherPeer.network_name)!;
    const weatherNetResp = await fetch(weatherEntry.network_url, { headers: { Origin: originA } });
    assert.equal(weatherNetResp.status, 200);
    const weatherNet = (await weatherNetResp.json()) as { tools: Array<{ name: string }> };
    assert.equal(weatherNet.tools[0]?.name, "forecaster");

    // 3. Site B CANNOT download paid discoverable raw network.json (403 IP protected)
    const paidResp = await fetch(`${originA}/networks/paid-market-intel/1.0.0/network.json`, {
      headers: { Origin: siteB.origin },
    });
    assert.equal(paidResp.status, 403);

    // 4. Site B CANNOT inspect private network.json (404 non-enumeration)
    const privResp = await fetch(`${originA}/networks/secret-internal-bot/1.0.0/network.json`, {
      headers: { Origin: siteB.origin },
    });
    assert.equal(privResp.status, 404);

    // 5. Trusted consumer origin gets exact echoed ACAO + Allow-Credentials: true
    const trustedResp = await fetch(`${originA}/.well-known/agent-manifest.json`, {
      headers: { Origin: "https://allowed-consumer.example" },
    });
    assert.equal(trustedResp.status, 200);
    assert.equal(trustedResp.headers.get("access-control-allow-origin"), "https://allowed-consumer.example");
    assert.equal(trustedResp.headers.get("access-control-allow-credentials"), "true");

    // 6. Zero unsolicited auth headers leaked between origins
    assert.equal(siteAReceivedAuth, false);
    assert.equal(siteBReceivedAuth, false);
  } finally {
    await siteB.close();
    await siteA.close();
  }
});

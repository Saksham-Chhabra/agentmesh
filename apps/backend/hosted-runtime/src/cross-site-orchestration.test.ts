import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { WWAW_SPEC_PROFILE } from "@agentmesh/shared";
import { runHostedOrchestration } from "./orchestrator.js";

function startJsonServer(
  handler: (req: http.IncomingMessage, res: http.ServerResponse, origin: string) => void,
) {
  return new Promise<{ origin: string; close: () => Promise<void> }>((resolve) => {
    const server = http.createServer((req, res) => {
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      handler(req, res, `http://127.0.0.1:${port}`);
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      resolve({
        origin: `http://127.0.0.1:${port}`,
        close: () => new Promise<void>((done) => server.close(() => done())),
      });
    });
  });
}

test("Cross-website orchestrator: real HTTP peer discovery, zero key leak, and production SSRF guard", async () => {
  let externalSawAuth = false;
  let manifestFetches = 0;

  // External Site B serving real WWAW manifest + network.json over HTTP
  const siteB = await startJsonServer((req, res, originB) => {
    if (req.headers.authorization) externalSawAuth = true;
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/.well-known/agent-manifest.json") {
      manifestFetches++;
      res.end(
        JSON.stringify({
          spec_profile: WWAW_SPEC_PROFILE,
          site: { name: "Site B Weather", origin: originB },
          generated_at: new Date().toISOString(),
          policies: {
            caller_controls_router: true,
            cross_origin_requires_consent: true,
            private_context_stripped: true,
          },
          allowed_peers: [],
          networks: [
            {
              name: "weather-radar",
              slug: "weather-radar",
              version: "1.0.0",
              front_agent: "forecaster",
              description: "Weather specialist",
              network_url: `${originB}/networks/weather-radar/1.0.0/network.json`,
              capabilities: ["forecaster"],
              execution_modes: ["browser_local"],
              tags: [],
              checksum_sha256: "b".repeat(64),
            },
          ],
        }),
      );
      return;
    }
    if (req.url === "/networks/weather-radar/1.0.0/network.json") {
      res.end(
        JSON.stringify({
          tools: [{ name: "forecaster", instructions: "Report weather concisely.", tools: [] }],
        }),
      );
      return;
    }
    res.statusCode = 404;
    res.end("{}");
  });

  // Mock LLM endpoint only (peer HTTP calls use real fetch against siteB!)
  let llmStep = 0;
  const hybridFetch: typeof fetch = async (url, init) => {
    const u = String(url);
    if (u.startsWith("https://llm.mock.local")) {
      llmStep++;
      if (llmStep === 1) {
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: null,
                  tool_calls: [
                    {
                      id: "tc_ext_1",
                      type: "function",
                      function: { name: "peer__site_b", arguments: '{"task":"Weather in Tokyo?"}' },
                    },
                  ],
                },
              },
            ],
            usage: { prompt_tokens: 40, completion_tokens: 15 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (llmStep === 2) {
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: "Tokyo: 21C, clear skies." } }],
            usage: { prompt_tokens: 30, completion_tokens: 10 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: "Site B reports Tokyo is 21C and clear." } }],
          usage: { prompt_tokens: 55, completion_tokens: 12 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    return fetch(url, init);
  };

  try {
    // 1. In development/test, real HTTP cross-site discovery succeeds & leaks zero auth headers
    const devRes = await runHostedOrchestration({
      rootSlug: "site-a-trip",
      resolvedNet: {
        max_steps: 10,
        max_iterations: 5,
        max_execution_seconds: 20,
        max_attempts: 1,
        tools: [{ name: "planner", instructions: "Use site_b for weather.", tools: ["peer:site_b"] }],
      },
      links: {
        spec_profile: WWAW_SPEC_PROFILE,
        network: "site-a-trip",
        peers: {
          site_b: {
            manifest_url: `${siteB.origin}/.well-known/agent-manifest.json`,
            network_name: "weather-radar",
            description: "Site B weather agent",
            requires_consent: true,
          },
        },
      },
      userInput: "Plan Tokyo trip",
      provider: { baseUrl: "https://llm.mock.local", apiKey: "top-secret-key", modelId: "mock-1" },
      maxOutputTokens: 256,
      maxSteps: 8,
      maxDelegationDepth: 2,
      maxTotalTokens: 10_000,
      timeoutMs: 10_000,
      nodeEnv: "test",
      fetchImpl: hybridFetch,
      peerLookup: {
        findPublishedBySlug: () => null,
        canCallerExecute: () => false,
      },
    });

    assert.equal(devRes.output, "Site B reports Tokyo is 21C and clear.");
    assert.equal(manifestFetches, 1);
    assert.equal(devRes.trace.length, 1);
    assert.equal(devRes.trace[0]?.type, "peer_wwaw");
    assert.equal(devRes.trace[0]?.status, "ok");
    assert.equal(externalSawAuth, false, "LLM secret must NEVER be forwarded to external peer websites.");

    // 2. In production, SSRF guard blocks loopback HTTP peer URLs before sending any request
    llmStep = 0;
    const prodRes = await runHostedOrchestration({
      rootSlug: "site-a-trip",
      resolvedNet: {
        max_steps: 10,
        max_iterations: 5,
        max_execution_seconds: 20,
        max_attempts: 1,
        tools: [{ name: "planner", instructions: "Use site_b for weather.", tools: ["peer:site_b"] }],
      },
      links: {
        spec_profile: WWAW_SPEC_PROFILE,
        network: "site-a-trip",
        peers: {
          site_b: {
            manifest_url: `${siteB.origin}/.well-known/agent-manifest.json`,
            network_name: "weather-radar",
            description: "Blocked loopback peer",
            requires_consent: true,
          },
        },
      },
      userInput: "Try SSRF",
      provider: { baseUrl: "https://llm.mock.local", apiKey: "top-secret-key", modelId: "mock-1" },
      maxOutputTokens: 256,
      maxSteps: 8,
      maxDelegationDepth: 2,
      maxTotalTokens: 10_000,
      timeoutMs: 10_000,
      nodeEnv: "production",
      fetchImpl: hybridFetch,
      peerLookup: {
        findPublishedBySlug: () => null,
        canCallerExecute: () => false,
      },
    });

    assert.equal(manifestFetches, 1, "Production SSRF guard must block loopback fetch completely.");
    assert.equal(prodRes.trace[0]?.status, "error");
    assert.match(prodRes.trace[0]?.summary ?? "", /Blocked unsafe peer URL/i);
  } finally {
    await siteB.close();
  }
});

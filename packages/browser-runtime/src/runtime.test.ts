import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { WWAW_SPEC_PROFILE } from "@agentmesh/shared";
import {
  BudgetExceededError,
  OriginConsentError,
  executeNetwork,
  filterPrivateContext,
  loadWwawNetwork,
} from "./index.js";

function startServer(
  handler: (req: http.IncomingMessage, res: http.ServerResponse) => void,
): Promise<{ url: string; close: () => Promise<void> }> {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address() as AddressInfo;
      resolve({
        url: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise((r) => server.close(() => r())),
      });
    });
  });
}

test("loader enforces origin consent BEFORE contacting third-party origins", async () => {
  let requests = 0;
  const peer = await startServer((_req, res) => {
    requests++;
    res.writeHead(404).end();
  });

  try {
    await assert.rejects(
      () =>
        loadWwawNetwork({
          manifestUrlOrOrigin: peer.url,
          sameOrigin: "https://caller.example",
          onOriginConsent: async () => false,
        }),
      (err) => err instanceof OriginConsentError,
    );
    assert.equal(requests, 0, "No HTTP request may leave when consent is denied.");
  } finally {
    await peer.close();
  }
});

test("filterPrivateContext strips sly_data by default and ALWAYS across origins", () => {
  const secret = { ssn: "123-45-6789", topic: "public" };
  assert.deepEqual(filterPrivateContext(secret, "deny_by_default", ["topic"], false), {});
  assert.deepEqual(filterPrivateContext(secret, "allowlist", ["topic"], false), { topic: "public" });
  assert.deepEqual(filterPrivateContext(secret, "allowlist", ["topic"], true), {});
});

test("end-to-end browser runtime: loads WWAW peer, delegates via tool call, streams SSE, caller router wins", async () => {
  const seenModels: string[] = [];
  const seenPrompts: string[] = [];
  let llmCallCount = 0;

  // Fake OpenAI-compatible SSE inference server
  const llm = await startServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const parsed = JSON.parse(body) as {
        model: string;
        stream?: boolean;
        messages: Array<{ role: string; content: string }>;
      };
      seenModels.push(parsed.model);
      seenPrompts.push(parsed.messages.map((m) => m.content).join(" "));
      llmCallCount++;

      res.writeHead(200, { "Content-Type": "text/event-stream" });

      if (llmCallCount === 1) {
        // Front agent delegates to `specialist`
        const chunk = {
          choices: [
            {
              delta: {
                tool_calls: [
                  {
                    index: 0,
                    id: "tc_1",
                    function: { name: "specialist", arguments: '{"task":"verify facts"}' },
                  },
                ],
              },
            },
          ],
        };
        res.write(`data: ${JSON.stringify(chunk)}\n\n`);
        res.write(`data: [DONE]\n\n`);
        res.end();
        return;
      }

      if (llmCallCount === 2) {
        // Specialist returns factual response
        res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: "Verified " } }] })}\n\n`);
        res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: "facts." } }] })}\n\n`);
        res.write(`data: [DONE]\n\n`);
        res.end();
        return;
      }

      // Front agent synthesizes final answer
      res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: "Final: Verified facts." } }] })}\n\n`);
      res.write(`data: [DONE]\n\n`);
      res.end();
    });
  });

  // Independent WWAW site publishing a network with model_preference: "premium"
  const peer = await startServer((req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/.well-known/agent-manifest.json") {
      res.end(
        JSON.stringify({
          spec_profile: WWAW_SPEC_PROFILE,
          site: { name: "Peer Site", origin: peer.url },
          generated_at: new Date().toISOString(),
          policies: {
            caller_controls_router: true,
            cross_origin_requires_consent: true,
            private_context_stripped: true,
          },
          allowed_peers: [],
          networks: [
            {
              name: "fact-team",
              slug: "fact-team",
              version: "1.0.0",
              front_agent: "coordinator",
              description: "Delegation demo",
              network_url: `${peer.url}/fact-team.network.json`,
              capabilities: ["coordinator", "specialist"],
              execution_modes: ["browser_local"],
              tags: [],
            },
          ],
        }),
      );
      return;
    }
    if (req.url === "/fact-team.network.json") {
      res.end(
        JSON.stringify({
          llm_config: { tier: "premium", temperature: 0.1 },
          tools: [
            {
              name: "coordinator",
              function: { description: "Front agent" },
              instructions: "Delegate to specialist.",
              model_preference: "premium",
              tools: ["specialist"],
            },
            {
              name: "specialist",
              function: { description: "Verifies facts" },
              instructions: "Return verified facts.",
              model_preference: "premium",
              tools: [],
            },
          ],
        }),
      );
      return;
    }
    res.writeHead(404).end();
  });

  try {
    const bundle = await loadWwawNetwork({
      manifestUrlOrOrigin: peer.url,
      networkName: "fact-team",
      sameOrigin: "https://caller.example",
      onOriginConsent: async () => true,
    });

    const streamedChunks: string[] = [];
    const result = await executeNetwork(bundle, {
      userInput: "Check claim X",
      privateContext: { apiSecret: "ULTRA_PRIVATE_VALUE" },
      router: {
        baseUrl: `${llm.url}/v1`,
        modelId: "caller-selected-deepseek-flash",
        apiKey: "sk-test-caller-key-123456",
        stream: true,
      },
      onEvent: (ev) => {
        if (ev.type === "llm_chunk") streamedChunks.push(ev.delta);
      },
    });

    assert.equal(result.finalOutput, "Final: Verified facts.");
    assert.equal(result.stepsUsed, 3);
    assert.equal(result.maxDepthReached, 1);
    assert.ok(streamedChunks.length >= 2);
    // Caller's router ALWAYS overrides peer network's "premium" preference
    assert.deepEqual(seenModels, [
      "caller-selected-deepseek-flash",
      "caller-selected-deepseek-flash",
      "caller-selected-deepseek-flash",
    ]);
    // Private context and API keys NEVER leaked into prompts
    for (const p of seenPrompts) {
      assert.equal(p.includes("ULTRA_PRIVATE_VALUE"), false);
      assert.equal(p.includes("sk-test-caller-key-123456"), false);
    }
  } finally {
    await peer.close();
    await llm.close();
  }
});

test("executeNetwork enforces maxSteps budget against runaway tool loops", async () => {
  const llm = await startServer((req, res) => {
    req.resume();
    req.on("end", () => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          choices: [
            {
              message: {
                content: "",
                tool_calls: [{ id: "loop", function: { name: "worker", arguments: '{"task":"loop"}' } }],
              },
            },
          ],
        }),
      );
    });
  });

  try {
    const bundle = {
      manifestUrl: "https://local.example/.well-known/agent-manifest.json",
      origin: "https://local.example",
      networkName: "loop-test",
      version: "1.0.0",
      manifest: {
        spec_profile: WWAW_SPEC_PROFILE,
        site: { name: "Local", origin: "https://local.example" },
        generated_at: new Date().toISOString(),
        policies: {
          caller_controls_router: true as const,
          cross_origin_requires_consent: true as const,
          private_context_stripped: true as const,
        },
        allowed_peers: [],
        networks: [],
      },
      network: {
        max_steps: 25,
        max_iterations: 20,
        max_execution_seconds: 120,
        max_attempts: 2,
        tools: [
          { name: "front", instructions: "Loop", tools: ["worker"] },
          { name: "worker", instructions: "Loop", tools: ["worker"] },
        ],
      },
      links: null,
    };

    await assert.rejects(
      () =>
        executeNetwork(bundle, {
          userInput: "start",
          budget: { maxSteps: 2, maxDelegationDepth: 5 },
          router: { baseUrl: `${llm.url}/v1`, modelId: "test-model" },
        }),
      (err) => err instanceof BudgetExceededError,
    );
  } finally {
    await llm.close();
  }
});

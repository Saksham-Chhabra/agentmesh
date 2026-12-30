import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import { LinksManifestSchema, type ResolvedNetwork } from "@agentmesh/shared";
import { runHostedOrchestration } from "./orchestrator.js";

test("hosted orchestrator discovers and calls live MCP tools safely (read-only, no key leak, prod SSRF block)", async () => {
  const seenAuthHeaders: Array<string | undefined> = [];
  const calledMethods: string[] = [];

  const mcpServer = http.createServer((req, res) => {
    seenAuthHeaders.push(req.headers.authorization);
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const rpc = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {
        id: number;
        method: string;
        params?: { name?: string; arguments?: Record<string, unknown> };
      };
      calledMethods.push(rpc.method);
      res.setHeader("Content-Type", "application/json");

      if (rpc.method === "tools/list") {
        res.end(
          JSON.stringify({
            jsonrpc: "2.0",
            id: rpc.id,
            result: {
              tools: [
                {
                  name: "search_restaurants",
                  description: "List Bengaluru restaurants",
                  isWriteOperation: false,
                  inputSchema: { type: "object", properties: { dietary: { type: "string" } } },
                },
                {
                  name: "create_reservation",
                  description: "Write reservation",
                  isWriteOperation: true,
                  inputSchema: { type: "object" },
                },
              ],
            },
          }),
        );
        return;
      }

      if (rpc.method === "tools/call" && rpc.params?.name === "search_restaurants") {
        res.end(
          JSON.stringify({
            jsonrpc: "2.0",
            id: rpc.id,
            result: {
              content: [
                {
                  type: "text",
                  text: JSON.stringify({ restaurants: [{ name: "Burma Burma", dietary: rpc.params.arguments?.dietary }] }),
                },
              ],
            },
          }),
        );
        return;
      }

      res.statusCode = 404;
      res.end();
    });
  });

  await new Promise<void>((resolve) => mcpServer.listen(0, "127.0.0.1", resolve));
  const addr = mcpServer.address() as { port: number };
  const mcpUrl = `http://127.0.0.1:${addr.port}/mcp`;

  try {
    const links = LinksManifestSchema.parse({
      network: "veranda-concierge",
      peers: {
        rest: {
          manifest_url: "http://localhost:6101/.well-known/agent-manifest.json",
          network_name: "rest",
          description: null,
          requires_consent: true,
        },
      },
      mcp_servers: {
        tablepass: {
          url: mcpUrl,
          description: null,
          allowed_tools: ["search_restaurants", "create_reservation"],
          allow_writes: false,
        },
      },
    });

    const net: ResolvedNetwork = {
      max_steps: 6,
      max_iterations: 4,
      max_execution_seconds: 30,
      max_attempts: 1,
      tools: [
        {
          name: "front_desk",
          instructions: "Use mcp:tablepass to fetch the live list of restaurants.",
          tools: ["mcp:tablepass"],
        },
      ],
    };

    let llmTurn = 0;
    let exposedToolNames: string[] = [];
    const mockFetch: typeof fetch = async (url, init) => {
      if (String(url).includes("/chat/completions")) {
        llmTurn++;
        const payload = JSON.parse(String(init?.body ?? "{}")) as {
          tools?: Array<{ function: { name: string } }>;
          messages: Array<{ role: string; content: string | null }>;
        };
        if (llmTurn === 1) {
          exposedToolNames = (payload.tools ?? []).map((t) => t.function.name);
          return new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    content: null,
                    tool_calls: [
                      {
                        id: "tc-1",
                        type: "function",
                        function: {
                          name: "mcp__tablepass__search_restaurants",
                          arguments: JSON.stringify({ dietary: "vegan" }),
                        },
                      },
                    ],
                  },
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        const toolMsg = payload.messages.find((m) => m.role === "tool");
        assert.ok(toolMsg?.content?.includes("Burma Burma"));
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: "I found Burma Burma for vegan dining." } }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return fetch(url, init);
    };

    const result = await runHostedOrchestration({
      rootSlug: "veranda-concierge",
      resolvedNet: net,
      links,
      userInput: "List vegan restaurants nearby",
      provider: { baseUrl: "https://mock-llm.local", apiKey: "sk-secret-must-not-leak", modelId: "deepseek-flash" },
      maxOutputTokens: 400,
      maxSteps: 6,
      maxDelegationDepth: 2,
      maxTotalTokens: 12000,
      timeoutMs: 10000,
      nodeEnv: "development",
      fetchImpl: mockFetch,
      peerLookup: { findPublishedBySlug: async () => null, canCallerExecute: async () => false },
    });

    assert.deepEqual(exposedToolNames, ["mcp__tablepass__search_restaurants"]);
    assert.deepEqual(calledMethods, ["tools/list", "tools/call"]);
    assert.ok(seenAuthHeaders.every((h) => h === undefined), "Must never forward provider API key to MCP server");
    assert.ok(result.output.includes("Burma Burma"));
    assert.ok(result.trace.some((t) => t.type === "mcp_tool" && t.status === "ok" && t.to === "mcp:tablepass:search_restaurants"));

    // Verify SSRF block in production
    const prodRes = await runHostedOrchestration({
      rootSlug: "veranda-concierge",
      resolvedNet: net,
      links,
      userInput: "List restaurants",
      provider: { baseUrl: "https://mock-llm.local", apiKey: "sk-secret", modelId: "deepseek-flash" },
      maxOutputTokens: 200,
      maxSteps: 4,
      maxDelegationDepth: 2,
      maxTotalTokens: 8000,
      timeoutMs: 5000,
      nodeEnv: "production",
      fetchImpl: async () =>
        new Response(JSON.stringify({ choices: [{ message: { content: "No tools available." } }] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      peerLookup: { findPublishedBySlug: async () => null, canCallerExecute: async () => false },
    });
    assert.ok(prodRes.trace.some((t) => t.type === "mcp_tool" && t.status === "error" && t.summary.includes("unsafe")));
  } finally {
    mcpServer.close();
  }
});

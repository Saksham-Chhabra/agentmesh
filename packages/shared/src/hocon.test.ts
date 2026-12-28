import test from "node:test";
import assert from "node:assert/strict";
import {
  buildLinksManifestFromDraft,
  buildResolvedNetworkFromDraft,
  compileHoconNetwork,
  generateNeuroSanHocon,
  validateResolvedNetworkGraph,
} from "./index.js";

test("round-trip draft -> resolved JSON -> HOCON -> compiled JSON preserves front_man and graph", () => {
  const draft = {
    frontAgent: "orchestrator",
    tags: ["research", "multi-agent"],
    license: "Apache-2.0",
    modelTier: "primary" as const,
    temperature: 0.2,
    maxTokens: 4096,
    maxSteps: 20,
    maxIterations: 15,
    maxDelegationDepth: 3,
    maxExecutionSeconds: 90,
    maxAttempts: 2,
    maxBudgetMicrocredits: 50000,
    commonReplacements: { domain: "technical research" },
    privateContextPolicy: "deny_by_default" as const,
    peers: [
      {
        alias: "docs_peer",
        manifestUrl: "https://docs.example/.well-known/agent-manifest.json",
        networkName: "docs-search",
        description: "External documentation lookup",
        requiresConsent: true,
      },
    ],
    agents: [
      {
        name: "summarizer",
        description: "Produces crisp executive summaries",
        instructions: "Summarize verified findings cleanly with bullet points.",
        command: "Write the final summary.",
        inputSchema: { type: "object" as const, properties: { notes: { type: "string" } } },
        modelTier: "caller_default" as const,
        timeoutSeconds: 45,
        maxInvocations: 5,
        privateContextPolicy: "deny_by_default" as const,
        privateContextKeys: [],
        mcpToolRefs: ["web_fetch"],
        delegatesTo: [],
        peerRefs: ["docs_peer"],
      },
      {
        name: "orchestrator",
        description: "Front agent coordinating research workflow",
        instructions: "Break down the user request and delegate cleanly to summarizer.",
        command: "Analyze the query and coordinate execution.",
        inputSchema: {
          type: "object" as const,
          properties: { query: { type: "string" } },
          required: ["query"],
        },
        modelTier: "primary" as const,
        timeoutSeconds: 60,
        maxInvocations: 10,
        privateContextPolicy: "deny_by_default" as const,
        privateContextKeys: [],
        mcpToolRefs: [],
        delegatesTo: ["summarizer"],
        peerRefs: [],
      },
    ],
  };

  const resolved = buildResolvedNetworkFromDraft("research-mesh", "Research Mesh", "Demo", draft, "0.2.0");
  // Even though summarizer was listed first in draft, front_man MUST be index 0!
  assert.equal(resolved.tools[0]?.name, "orchestrator");

  const links = buildLinksManifestFromDraft("research-mesh", draft);
  assert.equal(links?.peers.docs_peer?.requires_consent, true);

  const hocon = generateNeuroSanHocon(resolved);
  const compiled = compileHoconNetwork(hocon, draft.maxDelegationDepth);
  assert.equal(compiled.result.valid, true);
  assert.equal(compiled.result.frontAgent, "orchestrator");
  assert.equal(compiled.result.maxDetectedDepth, 1);
  assert.equal(compiled.normalized?.tools[0]?.name, "orchestrator");
});

test("HOCON compiler resolves commondefs substitutions and comments", () => {
  const hocon = `
    # Neuro SAN comment
    {
      commondefs: {
        replacement_strings: {
          role_desc: "security auditor"
        }
      }
      // Inline comment
      tools: [
        {
          name: "lead_auditor"
          function: { description: "Runs audits" }
          instructions: """
            You are a \${role_desc}. Check configurations carefully.
          """
          tools: []
        }
      ]
    }
  `;
  const compiled = compileHoconNetwork(hocon);
  assert.equal(compiled.result.valid, true);
  assert.equal(compiled.normalized?.tools[0]?.instructions?.includes("security auditor"), true);
});

test("validator rejects delegation cycles, excessive depth, and inline secrets", () => {
  const cyclic = validateResolvedNetworkGraph({
    tools: [
      { name: "a", function: { description: "A" }, instructions: "Delegate to b.", tools: ["b"] },
      { name: "b", function: { description: "B" }, instructions: "Delegate back to a.", tools: ["a"] },
    ],
  });
  assert.equal(cyclic.result.valid, false);
  assert.ok(cyclic.result.issues.some((i) => i.code === "DELEGATION_CYCLE"));

  const tooDeep = validateResolvedNetworkGraph(
    {
      tools: [
        { name: "n0", function: { description: "0" }, instructions: "Call n1.", tools: ["n1"] },
        { name: "n1", function: { description: "1" }, instructions: "Call n2.", tools: ["n2"] },
        { name: "n2", function: { description: "2" }, instructions: "Done.", tools: [] },
      ],
    },
    { maxDelegationDepth: 1 },
  );
  assert.equal(tooDeep.result.valid, false);
  assert.ok(tooDeep.result.issues.some((i) => i.code === "DELEGATION_DEPTH_EXCEEDED"));

  const inlineSecret = validateResolvedNetworkGraph({
    tools: [
      {
        name: "leaky",
        function: { description: "Leaky agent" },
        instructions: "Use sk-abcdefghijklmnopqrstuvwxyz123456 to call API",
        tools: [],
      },
    ],
  });
  assert.equal(inlineSecret.result.valid, false);
  assert.ok(inlineSecret.result.issues.some((i) => i.code === "INLINE_SECRET_DETECTED"));
});

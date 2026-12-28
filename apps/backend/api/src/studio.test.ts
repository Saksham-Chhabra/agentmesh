import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "./app.js";

test("Phase 2 Studio API: creator profiles, agents CRUD, networks compile/validate, isolation & admin controls", async () => {
  const { app } = await buildApp({
    config: {
      nodeEnv: "test",
      databasePath: ":memory:",
      seedAdminEmail: "admin@agentmesh.local",
      seedAdminPassword: "AdminStrongPassword99",
      env: {},
    },
  });

  try {
    // Register consumer & developer
    const consumerReg = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: {
        email: "consumer@example.com",
        password: "StrongPassword123",
        displayName: "Consumer User",
        role: "consumer",
      },
    });
    const consumerToken: string = consumerReg.json().session.token;

    const devReg = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: {
        email: "dev1@example.com",
        password: "StrongPassword123",
        displayName: "Dev One",
        role: "developer",
      },
    });
    const devToken: string = devReg.json().session.token;

    const dev2Reg = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: {
        email: "dev2@example.com",
        password: "StrongPassword123",
        displayName: "Dev Two",
        role: "developer",
      },
    });
    const dev2Token: string = dev2Reg.json().session.token;

    // 1. Consumer cannot create agents or networks (403)
    const consumerBlock = await app.inject({
      method: "POST",
      url: "/api/v1/networks",
      headers: { authorization: `Bearer ${consumerToken}` },
      payload: {},
    });
    assert.equal(consumerBlock.statusCode, 403);

    // 2. Creator profile upsert
    const profileRes = await app.inject({
      method: "PUT",
      url: "/api/v1/profile/creator",
      headers: { authorization: `Bearer ${devToken}` },
      payload: {
        handle: "dev-one-labs",
        bio: "Building open multi-agent systems.",
        websiteUrl: "https://devone.example",
      },
    });
    assert.equal(profileRes.statusCode, 200);
    assert.equal(profileRes.json().profile.handle, "dev-one-labs");

    // 3. Individual reusable agent CRUD
    const agentCreate = await app.inject({
      method: "POST",
      url: "/api/v1/agents",
      headers: { authorization: `Bearer ${devToken}` },
      payload: {
        name: "fact_checker",
        displayName: "Fact Checker",
        description: "Cross-references claims against sources",
        instructions: "Validate every factual claim rigorously.",
        command: "Verify claims.",
        modelTier: "primary",
        timeoutSeconds: 45,
        maxInvocations: 6,
        privateContextPolicy: "deny_by_default",
        privateContextKeys: [],
        mcpToolRefs: ["web_search"],
        subAgentRefs: [],
      },
    });
    assert.equal(agentCreate.statusCode, 201);
    const agentId: string = agentCreate.json().agent.id;

    // 4. Create multi-agent network -> generates HOCON, resolved JSON, links.json & checksum
    const netCreate = await app.inject({
      method: "POST",
      url: "/api/v1/networks",
      headers: { authorization: `Bearer ${devToken}` },
      payload: {
        slug: "research-crew",
        title: "Research Crew",
        description: "Coordinates research and verification.",
        category: "research",
        visibility: "public",
        pricingMode: "free_local",
        priceMicrocredits: 0,
        draftDefinition: {
          frontAgent: "coordinator",
          tags: ["research"],
          license: "Apache-2.0",
          modelTier: "primary",
          temperature: 0.2,
          maxTokens: 4096,
          maxSteps: 25,
          maxIterations: 20,
          maxDelegationDepth: 3,
          maxExecutionSeconds: 120,
          maxAttempts: 2,
          maxBudgetMicrocredits: 0,
          commonReplacements: { domain: "science" },
          privateContextPolicy: "deny_by_default",
          peers: [
            {
              alias: "arxiv_peer",
              manifestUrl: "https://arxiv-agent.example/.well-known/agent-manifest.json",
              networkName: "arxiv-search",
              description: "Paper search peer",
              requiresConsent: true,
            },
          ],
          agents: [
            {
              name: "coordinator",
              description: "Front agent",
              instructions: "Delegate verification to fact_checker.",
              command: "Start research.",
              inputSchema: { type: "object", properties: { topic: { type: "string" } }, required: ["topic"] },
              modelTier: "primary",
              timeoutSeconds: 60,
              maxInvocations: 10,
              privateContextPolicy: "deny_by_default",
              privateContextKeys: [],
              mcpToolRefs: [],
              delegatesTo: ["fact_checker"],
              peerRefs: ["arxiv_peer"],
            },
            {
              name: "fact_checker",
              description: "Checks facts",
              instructions: "Inspect claims and return structured verdicts.",
              command: "Verify claims.",
              inputSchema: { type: "object", properties: { claim: { type: "string" } } },
              modelTier: "caller_default",
              timeoutSeconds: 45,
              maxInvocations: 6,
              privateContextPolicy: "deny_by_default",
              privateContextKeys: [],
              mcpToolRefs: ["web_search"],
              delegatesTo: [],
              peerRefs: [],
            },
          ],
        },
      },
    });
    assert.equal(netCreate.statusCode, 201);
    const netBody = netCreate.json();
    assert.equal(netBody.validation.valid, true);
    assert.equal(netBody.validation.frontAgent, "coordinator");
    assert.equal(typeof netBody.validation.checksumSha256, "string");
    assert.equal(netBody.resolvedJson.tools[0].name, "coordinator");
    const networkId: string = netBody.network.id;

    // 5. Dev 2 CANNOT read or delete Dev 1's draft network (owner isolation!)
    const crossRead = await app.inject({
      method: "GET",
      url: `/api/v1/networks/${networkId}`,
      headers: { authorization: `Bearer ${dev2Token}` },
    });
    assert.equal(crossRead.statusCode, 404);

    // 6. Export draft HOCON, resolved JSON, and links.json
    const exported = await app.inject({
      method: "GET",
      url: `/api/v1/networks/${networkId}/export`,
      headers: { authorization: `Bearer ${devToken}` },
    });
    assert.equal(exported.statusCode, 200);
    assert.ok(exported.json().hocon.includes("Generated by AgentMesh Studio"));
    assert.equal(exported.json().linksJson.peers.arxiv_peer.requires_consent, true);

    // 7. Standalone HOCON compile catches delegation cycles
    const cyclicCompile = await app.inject({
      method: "POST",
      url: "/api/v1/studio/compile-hocon",
      headers: { authorization: `Bearer ${devToken}` },
      payload: {
        hocon: `{
          tools: [
            { name: "alpha", function: { description: "A" }, instructions: "Call beta.", tools: ["beta"] },
            { name: "beta", function: { description: "B" }, instructions: "Call alpha.", tools: ["alpha"] }
          ]
        }`,
      },
    });
    assert.equal(cyclicCompile.statusCode, 200);
    assert.equal(cyclicCompile.json().validation.valid, false);

    // 8. MCP integration draft rejects raw key names (must be uppercase env var ref)
    const badMcp = await app.inject({
      method: "POST",
      url: "/api/v1/mcp-integrations",
      headers: { authorization: `Bearer ${devToken}` },
      payload: {
        name: "github-mcp",
        endpointUrl: "https://mcp.example/v1",
        authMode: "bearer_env",
        authEnvRef: "sk-live-raw-key-should-fail",
      },
    });
    assert.equal(badMcp.statusCode, 400);

    const goodMcp = await app.inject({
      method: "POST",
      url: "/api/v1/mcp-integrations",
      headers: { authorization: `Bearer ${devToken}` },
      payload: {
        name: "github-mcp",
        endpointUrl: "https://mcp.example/v1",
        authMode: "bearer_env",
        authEnvRef: "GITHUB_MCP_TOKEN",
        approvedTools: ["list_issues"],
        requiresWriteConfirmation: true,
        userConsented: true,
      },
    });
    assert.equal(goodMcp.statusCode, 201);
    assert.equal(goodMcp.json().integration.status, "active");

    // 9. Admin can suspend network and update platform fee settings
    const adminLogin = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { email: "admin@agentmesh.local", password: "AdminStrongPassword99" },
    });
    const adminToken: string = adminLogin.json().session.token;

    const suspendRes = await app.inject({
      method: "PATCH",
      url: `/api/v1/admin/networks/${networkId}/status`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { status: "suspended" },
    });
    assert.equal(suspendRes.statusCode, 200);
    assert.equal(suspendRes.json().network.status, "suspended");

    const settingsRes = await app.inject({
      method: "PATCH",
      url: "/api/v1/admin/settings",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { platformCommissionBps: 1200 },
    });
    assert.equal(settingsRes.statusCode, 200);
    assert.equal(settingsRes.json().settings.platform_commission_bps, 1200);

    // Clean delete reusable agent
    const delAgent = await app.inject({
      method: "DELETE",
      url: `/api/v1/agents/${agentId}`,
      headers: { authorization: `Bearer ${devToken}` },
    });
    assert.equal(delAgent.statusCode, 200);
  } finally {
    await app.close();
  }
});

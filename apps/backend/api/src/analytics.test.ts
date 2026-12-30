import test from "node:test";
import assert from "node:assert/strict";
import { BillingRepository } from "@agentmesh/db";
import { buildApp } from "./app.js";

test("Phase 9 Analytics: accurate aggregation, owner scoping, consumer RBAC block & admin overview", async () => {
  const { app, db } = await buildApp({
    config: {
      nodeEnv: "test",
      databasePath: ":memory:",
      seedAdminEmail: "admin@agentmesh.local",
      seedAdminPassword: "AdminStrongPassword99",
      env: {},
    },
  });

  try {
    const devReg = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: { email: "dev@a.test", password: "StrongPassword123", displayName: "Dev A", role: "developer" },
    });
    const devId: string = devReg.json().user.id;
    const devToken: string = devReg.json().session.token;

    const consReg = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: { email: "c@a.test", password: "StrongPassword123", displayName: "Cons", role: "consumer" },
    });
    const consId: string = consReg.json().user.id;
    const consToken: string = consReg.json().session.token;

    // Consumer blocked from developer analytics
    const denied = await app.inject({
      method: "GET",
      url: "/api/v1/developer/analytics",
      headers: { authorization: `Bearer ${consToken}` },
    });
    assert.equal(denied.statusCode, 403);

    // Create a network & record two executions (1 success, 1 error)
    const net = await app.inject({
      method: "POST",
      url: "/api/v1/networks",
      headers: { authorization: `Bearer ${devToken}` },
      payload: {
        slug: "metrics-net",
        title: "Metrics Net",
        description: "Test",
        category: "general",
        visibility: "public",
        pricingMode: "free_local",
        priceMicrocredits: 0,
        draftDefinition: {
          frontAgent: "main",
          tags: [],
          license: "Apache-2.0",
          modelTier: "primary",
          temperature: 0.2,
          maxTokens: 1024,
          maxSteps: 10,
          maxIterations: 5,
          maxDelegationDepth: 2,
          maxExecutionSeconds: 30,
          maxAttempts: 1,
          maxBudgetMicrocredits: 0,
          commonReplacements: {},
          privateContextPolicy: "deny_by_default",
          peers: [],
          agents: [
            {
              name: "main",
              description: "Main",
              instructions: "Run cleanly.",
              command: "Go.",
              inputSchema: { type: "object" },
              modelTier: "primary",
              timeoutSeconds: 30,
              maxInvocations: 4,
              privateContextPolicy: "deny_by_default",
              privateContextKeys: [],
              mcpToolRefs: [],
              delegatesTo: [],
              peerRefs: [],
            },
          ],
        },
      },
    });
    const netId: string = net.json().network.id;

    const billing = new BillingRepository(db);
    await billing.logExecution({
      executionId: "00000000-0000-4000-8000-000000000001",
      networkId: netId,
      networkVersion: "1.0.0",
      callerUserId: consId,
      runtimeMode: "hosted_authenticated",
      modelId: "deepseek-flash",
      inputTokens: 100,
      outputTokens: 50,
      latencyMs: 400,
      status: "success",
      costMicrocredits: 5000,
    });
    await billing.logExecution({
      executionId: "00000000-0000-4000-8000-000000000002",
      networkId: netId,
      networkVersion: "1.0.0",
      callerUserId: devId,
      runtimeMode: "hosted_authenticated",
      modelId: "deepseek-flash",
      inputTokens: 60,
      outputTokens: 0,
      latencyMs: 200,
      status: "error",
      errorCode: "PROVIDER_ERROR",
      costMicrocredits: 0,
    });

    const stats = await app.inject({
      method: "GET",
      url: "/api/v1/developer/analytics",
      headers: { authorization: `Bearer ${devToken}` },
    });
    assert.equal(stats.statusCode, 200);
    const body = stats.json();
    assert.equal(body.networks.draft, 1);
    assert.equal(body.executions.total, 2);
    assert.equal(body.executions.succeeded, 1);
    assert.equal(body.executions.failed, 1);
    assert.equal(body.executions.errorRate, 50);
    assert.equal(body.executions.avgLatencyMs, 300);
    assert.equal(body.executions.activeCallers, 2);
    assert.equal(body.tokens.inputTokens, 160);
    assert.equal(body.tokens.outputTokens, 50);
    assert.equal(body.modelBreakdown[0].modelId, "deepseek-flash");

    // Admin overview
    const adminLogin = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { email: "admin@agentmesh.local", password: "AdminStrongPassword99" },
    });
    const adminOv = await app.inject({
      method: "GET",
      url: "/api/v1/admin/overview",
      headers: { authorization: `Bearer ${adminLogin.json().session.token}` },
    });
    assert.equal(adminOv.statusCode, 200);
    assert.equal(adminOv.json().totalUsers, 3);
    assert.equal(adminOv.json().totalNetworks, 1);
    assert.equal(adminOv.json().totalExecutions, 2);
  } finally {
    await app.close();
  }
});

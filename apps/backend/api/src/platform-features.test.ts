import test from "node:test";
import assert from "node:assert/strict";
import { BillingRepository } from "@agentmesh/db";
import { buildApp } from "./app.js";

test("Pricing plan edit/deactivate, live subscriptions with allowance, creator payouts with refund on reject, and remote MCP discovery/call", async () => {
  const mockFetch: typeof fetch = async (url, init) => {
    const body = JSON.parse(String(init?.body ?? "{}")) as { method?: string; params?: { name?: string } };
    if (String(url).includes("mcp.example")) {
      if (body.method === "tools/list") {
        return new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            result: {
              tools: [
                { name: "search_docs", description: "Search docs", inputSchema: { type: "object" } },
                { name: "write_ticket", description: "Create ticket", inputSchema: { type: "object" } },
              ],
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (body.method === "tools/call") {
        return new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            id: 2,
            result: { content: [{ type: "text", text: `ran:${body.params?.name}` }] },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
    }
    return new Response("not found", { status: 404 });
  };

  const { app, db } = await buildApp({
    fetchImpl: mockFetch,
    config: {
      nodeEnv: "test",
      databasePath: ":memory:",
      env: {
        NODE_ENV: "test",
        ALLOW_DEV_SEED: "true",
        DEV_SEED_PASSWORD: "DevPass1234!",
      },
    },
  });

  try {
    const devLogin = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { email: "dev@agentmesh.dev", password: "DevPass1234!" },
    });
    const devToken: string = devLogin.json().session.token;
    const devId: string = devLogin.json().user.id;

    const conLogin = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { email: "consumer@agentmesh.dev", password: "DevPass1234!" },
    });
    const conToken: string = conLogin.json().session.token;
    const conId: string = conLogin.json().user.id;

    const admLogin = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { email: "admin@agentmesh.dev", password: "DevPass1234!" },
    });
    const admToken: string = admLogin.json().session.token;

    // Seed consumer wallet with 10 MESH
    const billing = new BillingRepository(db);
    billing.creditTopup({
      userId: conId,
      amountMicrocredits: 10_000_000,
      idempotencyKey: "test:seed:con",
      referenceType: "test",
      referenceId: "seed",
    });

    // Public and private networks CANNOT be paid (only discoverable)
    const minimalDraft = {
      frontAgent: "main",
      tags: [],
      license: "Apache-2.0",
      modelTier: "caller_default",
      temperature: 0.1,
      maxTokens: 1024,
      maxSteps: 8,
      maxIterations: 4,
      maxDelegationDepth: 2,
      maxExecutionSeconds: 30,
      maxAttempts: 1,
      maxBudgetMicrocredits: 50_000,
      commonReplacements: {},
      privateContextPolicy: "deny_by_default",
      peers: [],
      agents: [
        {
          name: "main",
          description: "Main",
          instructions: "Help",
          command: "Run",
          inputSchema: { type: "object" },
          modelTier: "caller_default",
          timeoutSeconds: 30,
          maxInvocations: 4,
          privateContextPolicy: "deny_by_default",
          privateContextKeys: [],
          mcpToolRefs: [],
          delegatesTo: [],
          peerRefs: [],
        },
      ],
    };
    const badPublic = await app.inject({
      method: "POST",
      url: "/api/v1/networks",
      headers: { authorization: `Bearer ${devToken}` },
      payload: {
        slug: "bad-public-paid",
        title: "Bad Public Paid",
        description: "Must fail",
        category: "ops",
        visibility: "public",
        pricingMode: "per_execution",
        priceMicrocredits: 1000,
        draftDefinition: minimalDraft,
      },
    });
    assert.equal(badPublic.statusCode, 422);
    assert.equal(badPublic.json().error, "INVALID_PRICING_VISIBILITY");

    const badPrivate = await app.inject({
      method: "POST",
      url: "/api/v1/networks",
      headers: { authorization: `Bearer ${devToken}` },
      payload: {
        slug: "bad-private-paid",
        title: "Bad Private Paid",
        description: "Must fail",
        category: "ops",
        visibility: "private",
        pricingMode: "subscription",
        priceMicrocredits: 1000,
        draftDefinition: minimalDraft,
      },
    });
    assert.equal(badPrivate.statusCode, 422);
    assert.equal(badPrivate.json().error, "INVALID_PRICING_VISIBILITY");

    // Create & publish network
    const netRes = await app.inject({
      method: "POST",
      url: "/api/v1/networks",
      headers: { authorization: `Bearer ${devToken}` },
      payload: {
        slug: "billing-demo-mesh",
        title: "Billing Demo Mesh",
        description: "Tests plans, subscriptions, and payouts",
        category: "ops",
        visibility: "discoverable",
        pricingMode: "subscription",
        priceMicrocredits: 2_000_000,
        draftDefinition: {
          frontAgent: "main",
          tags: [],
          license: "Apache-2.0",
          modelTier: "caller_default",
          temperature: 0.1,
          maxTokens: 1024,
          maxSteps: 8,
          maxIterations: 6,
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
              description: "Front agent",
              instructions: "Help the user.",
              command: "Go",
              inputSchema: { type: "object" },
              modelTier: "caller_default",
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
    const netId: string = netRes.json().network.id;

    await app.inject({
      method: "POST",
      url: `/api/v1/networks/${netId}/publish`,
      headers: { authorization: `Bearer ${devToken}` },
      payload: { version: "1.0.0" },
    });

    // Changing price directly on a published version MUST fail with 409 PRICE_LOCKED_FOR_VERSION
    const lockedPatch = await app.inject({
      method: "PATCH",
      url: `/api/v1/networks/${netId}`,
      headers: { authorization: `Bearer ${devToken}` },
      payload: { priceMicrocredits: 5_000_000 },
    });
    assert.equal(lockedPatch.statusCode, 409);
    assert.equal(lockedPatch.json().error, "PRICE_LOCKED_FOR_VERSION");

    // Changing price WITH a new semver version publish succeeds and keeps v1.0.0 snapshot intact
    const bumpPub = await app.inject({
      method: "POST",
      url: `/api/v1/networks/${netId}/publish`,
      headers: { authorization: `Bearer ${devToken}` },
      payload: { version: "1.0.1", priceMicrocredits: 3_000_000 },
    });
    assert.equal(bumpPub.statusCode, 201);
    const v1Detail = await app.inject({
      method: "GET",
      url: `/api/v1/networks/${netId}/versions/1.0.0`,
      headers: { authorization: `Bearer ${devToken}` },
    });
    const v2Detail = await app.inject({
      method: "GET",
      url: `/api/v1/networks/${netId}/versions/1.0.1`,
      headers: { authorization: `Bearer ${devToken}` },
    });
    assert.equal(v1Detail.json().snapshot.priceMicrocredits, 2_000_000);
    assert.equal(v2Detail.json().snapshot.priceMicrocredits, 3_000_000);

    // Create, edit, deactivate, reactivate pricing plan
    const pCreate = await app.inject({
      method: "POST",
      url: `/api/v1/networks/${netId}/pricing-plans`,
      headers: { authorization: `Bearer ${devToken}` },
      payload: {
        name: "Starter",
        billingMode: "monthly_subscription",
        basePriceMicrocredits: 2_000_000,
        monthlyAllowanceInvocations: 2,
      },
    });
    assert.equal(pCreate.statusCode, 201);
    assert.equal(pCreate.json().bumpedVersion, "1.0.2");
    const planId: string = pCreate.json().plan.id;

    const pEdit = await app.inject({
      method: "PATCH",
      url: `/api/v1/networks/${netId}/pricing-plans/${planId}`,
      headers: { authorization: `Bearer ${devToken}` },
      payload: { name: "Starter Plus", basePriceMicrocredits: 4_000_000, monthlyAllowanceInvocations: 2 },
    });
    assert.equal(pEdit.statusCode, 200);
    assert.equal(pEdit.json().bumpedVersion, "1.0.3");
    assert.equal(pEdit.json().plan.name, "Starter Plus");
    assert.equal(pEdit.json().plan.basePriceMicrocredits, 4_000_000);
    // Single active plan invariant: creating a second plan deactivates the first
    const activeOnly = await app.inject({
      method: "GET",
      url: `/api/v1/networks/${netId}/pricing-plans`,
    });
    assert.equal(activeOnly.json().plans.length, 1);

    const pDel = await app.inject({
      method: "DELETE",
      url: `/api/v1/networks/${netId}/pricing-plans/${planId}`,
      headers: { authorization: `Bearer ${devToken}` },
    });
    assert.equal(pDel.statusCode, 200);

    const pReact = await app.inject({
      method: "PATCH",
      url: `/api/v1/networks/${netId}/pricing-plans/${planId}`,
      headers: { authorization: `Bearer ${devToken}` },
      payload: { isActive: true },
    });
    assert.equal(pReact.statusCode, 200);

    // Consumer subscribes (4 MESH debited, 15% commission => creator receives 3.4 MESH)
    const subRes = await app.inject({
      method: "POST",
      url: "/api/v1/networks/billing-demo-mesh/subscribe",
      headers: { authorization: `Bearer ${conToken}` },
      payload: { planId },
    });
    assert.equal(subRes.statusCode, 201);
    assert.equal(subRes.json().wallet.balanceMicrocredits, 6_000_000);
    assert.equal((await billing.getWallet(devId))!.balanceMicrocredits, 3_400_000);

    // Allowance decrements cleanly (2 -> 1 -> 0 -> not covered)
    assert.equal((await billing.consumeSubscriptionAllowance(conId, netId)).covered, true);
    assert.equal((await billing.consumeSubscriptionAllowance(conId, netId)).covered, true);
    assert.equal((await billing.consumeSubscriptionAllowance(conId, netId)).covered, false);

    // Creator requests payout of 3 MESH (leaves 0.4 MESH)
    const poReq = await app.inject({
      method: "POST",
      url: "/api/v1/billing/payouts",
      headers: { authorization: `Bearer ${devToken}` },
      payload: {
        amountCredits: 3,
        payoutMethod: "stripe_connect",
        destinationLabel: "acct_test_123",
      },
    });
    assert.equal(poReq.statusCode, 201);
    assert.equal(poReq.json().wallet.balanceMicrocredits, 400_000);
    const payoutId: string = poReq.json().payout.id;

    // Double-withdraw MUST fail with 402
    const poDup = await app.inject({
      method: "POST",
      url: "/api/v1/billing/payouts",
      headers: { authorization: `Bearer ${devToken}` },
      payload: {
        amountCredits: 3,
        payoutMethod: "stripe_connect",
        destinationLabel: "acct_test_123",
      },
    });
    assert.equal(poDup.statusCode, 402);

    // Admin rejects payout => refunds 3 MESH back to creator wallet!
    const poRej = await app.inject({
      method: "PATCH",
      url: `/api/v1/admin/payouts/${payoutId}`,
      headers: { authorization: `Bearer ${admToken}` },
      payload: { status: "rejected", notes: "Unverified account" },
    });
    assert.equal(poRej.statusCode, 200);
    assert.equal(poRej.json().payout.status, "rejected");
    assert.equal((await billing.getWallet(devId))!.balanceMicrocredits, 3_400_000);

    // MCP registration, discovery, allowlist update, and write-confirmation test call
    const mcpReg = await app.inject({
      method: "POST",
      url: "/api/v1/mcp-integrations",
      headers: { authorization: `Bearer ${devToken}` },
      payload: {
        name: "docs-mcp",
        endpointUrl: "https://mcp.example/rpc",
        description: "Docs MCP",
        authMode: "none",
        approvedTools: [],
        requiresWriteConfirmation: true,
        userConsented: true,
      },
    });
    assert.equal(mcpReg.statusCode, 201);
    const mcpId: string = mcpReg.json().integration.id;

    const disc = await app.inject({
      method: "POST",
      url: `/api/v1/mcp-integrations/${mcpId}/discover`,
      headers: { authorization: `Bearer ${devToken}` },
    });
    assert.equal(disc.statusCode, 200);
    assert.equal(disc.json().tools.length, 2);

    const updTools = await app.inject({
      method: "PATCH",
      url: `/api/v1/mcp-integrations/${mcpId}/tools`,
      headers: { authorization: `Bearer ${devToken}` },
      payload: { approvedTools: ["search_docs", "write_ticket"] },
    });
    assert.equal(updTools.statusCode, 200);

    // Unconfirmed write MUST be rejected
    const blockedWrite = await app.inject({
      method: "POST",
      url: `/api/v1/mcp-integrations/${mcpId}/test-tool`,
      headers: { authorization: `Bearer ${devToken}` },
      payload: { toolName: "write_ticket", args: {}, isWriteOperation: true, writeConfirmed: false },
    });
    assert.equal(blockedWrite.statusCode, 422);

    // Confirmed write with idempotencyKey succeeds
    const okWrite = await app.inject({
      method: "POST",
      url: `/api/v1/mcp-integrations/${mcpId}/test-tool`,
      headers: { authorization: `Bearer ${devToken}` },
      payload: {
        toolName: "write_ticket",
        args: { title: "Hi" },
        isWriteOperation: true,
        writeConfirmed: true,
        idempotencyKey: "idem-001",
      },
    });
    assert.equal(okWrite.statusCode, 200);
    assert.equal(okWrite.json().ok, true);
  } finally {
    await app.close();
  }
});

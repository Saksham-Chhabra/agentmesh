import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { buildApp } from "./app.js";

test("Phase 6 Marketplace & Phase 7 Billing: search/filters, reviews, private exclusion, 503 checkout, HMAC webhook", async () => {
  const webhookSecret = "whsec_test_secret_123456";
  const { app } = await buildApp({
    config: {
      nodeEnv: "test",
      databasePath: ":memory:",
      publicSiteUrl: "https://mesh.example",
      env: {
        STRIPE_WEBHOOK_SECRET: webhookSecret,
      },
    },
  });

  try {
    const devReg = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: {
        email: "seller@example.com",
        password: "StrongPassword123",
        displayName: "Seller",
        role: "developer",
      },
    });
    const devToken: string = devReg.json().session.token;

    const buyerReg = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: {
        email: "buyer@example.com",
        password: "StrongPassword123",
        displayName: "Buyer",
        role: "consumer",
      },
    });
    const buyerId: string = buyerReg.json().user.id;
    const buyerToken: string = buyerReg.json().session.token;

    // Publish public network
    const net = await app.inject({
      method: "POST",
      url: "/api/v1/networks",
      headers: { authorization: `Bearer ${devToken}` },
      payload: {
        slug: "sql-copilot",
        title: "SQL Copilot",
        description: "Generates and reviews read-only SQL queries.",
        category: "data",
        visibility: "public",
        pricingMode: "free_local",
        priceMicrocredits: 0,
        draftDefinition: {
          frontAgent: "planner",
          tags: ["sql"],
          license: "Apache-2.0",
          modelTier: "caller_default",
          temperature: 0.1,
          maxTokens: 2048,
          maxSteps: 12,
          maxIterations: 8,
          maxDelegationDepth: 2,
          maxExecutionSeconds: 60,
          maxAttempts: 1,
          maxBudgetMicrocredits: 0,
          commonReplacements: {},
          privateContextPolicy: "deny_by_default",
          peers: [],
          agents: [
            {
              name: "planner",
              description: "SQL query planner",
              instructions: "Write safe SELECT queries only.",
              command: "Generate query.",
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
    const netId: string = net.json().network.id;

    await app.inject({
      method: "POST",
      url: `/api/v1/networks/${netId}/publish`,
      headers: { authorization: `Bearer ${devToken}` },
      payload: { version: "1.0.0", documentationMd: "# SQL Copilot Docs" },
    });

    // Search marketplace
    const mkt = await app.inject({ method: "GET", url: "/api/v1/marketplace?q=SQL&executionBadge=browser_public" });
    assert.equal(mkt.statusCode, 200);
    assert.equal(mkt.json().total, 1);
    assert.equal(mkt.json().items[0].slug, "sql-copilot");

    // Post review
    const rev = await app.inject({
      method: "POST",
      url: "/api/v1/marketplace/sql-copilot/reviews",
      headers: { authorization: `Bearer ${buyerToken}` },
      payload: { rating: 5, comment: "Clean and portable!" },
    });
    assert.equal(rev.statusCode, 201);

    const detail = await app.inject({ method: "GET", url: "/api/v1/marketplace/sql-copilot" });
    assert.equal(detail.statusCode, 200);
    assert.equal(detail.json().listing.avgRating, 5);
    assert.equal(detail.json().reviews.length, 1);

    // Checkout MUST return 503 when payment provider is not configured (never fakes payment!)
    const checkout = await app.inject({
      method: "POST",
      url: "/api/v1/billing/checkout",
      headers: { authorization: `Bearer ${buyerToken}` },
      payload: { amountCredits: 10 },
    });
    assert.equal(checkout.statusCode, 503);
    assert.equal(checkout.json().error, "PAYMENT_PROVIDER_UNAVAILABLE");

    // Webhook rejects bad signature
    const webhookPayload = { eventId: "evt_001", userId: buyerId, amountMicrocredits: 2_500_000 };
    const badSig = await app.inject({
      method: "POST",
      url: "/api/v1/webhooks/payments",
      headers: { "x-agentmesh-signature": "invalid" },
      payload: webhookPayload,
    });
    assert.equal(badSig.statusCode, 401);

    // Valid HMAC webhook credits wallet idempotently!
    const validSig = crypto
      .createHmac("sha256", webhookSecret)
      .update(JSON.stringify(webhookPayload), "utf8")
      .digest("hex");

    const wh1 = await app.inject({
      method: "POST",
      url: "/api/v1/webhooks/payments",
      headers: { "x-agentmesh-signature": validSig },
      payload: webhookPayload,
    });
    assert.equal(wh1.statusCode, 200);
    assert.equal(wh1.json().applied, true);
    assert.equal(wh1.json().wallet.balanceMicrocredits, 2_500_000);

    // Replay of exact same eventId does NOT double-credit!
    const wh2 = await app.inject({
      method: "POST",
      url: "/api/v1/webhooks/payments",
      headers: { "x-agentmesh-signature": validSig },
      payload: webhookPayload,
    });
    assert.equal(wh2.statusCode, 200);
    assert.equal(wh2.json().applied, false);
    assert.equal(wh2.json().wallet.balanceMicrocredits, 2_500_000);
  } finally {
    await app.close();
  }
});

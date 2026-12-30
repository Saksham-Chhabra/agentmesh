import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "./app.js";
import { signStripeTestPayload } from "./services/stripe.js";

test("Phase 6 Marketplace & Phase 7 Billing: search/filters, reviews, 503 unconfigured checkout, real Stripe Checkout + raw-body stripe-signature webhook", async () => {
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

    // Checkout MUST return 503 when Stripe secret key is not configured
    const checkout = await app.inject({
      method: "POST",
      url: "/api/v1/billing/checkout",
      headers: { authorization: `Bearer ${buyerToken}` },
      payload: { amountCredits: 10 },
    });
    assert.equal(checkout.statusCode, 503);
    assert.equal(checkout.json().error, "PAYMENT_PROVIDER_UNAVAILABLE");

    // Webhook rejects invalid Stripe-Signature header
    const stripeEvent = {
      id: "evt_stripe_001",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_test_001",
          metadata: {
            user_id: buyerId,
            amount_microcredits: "2500000",
          },
        },
      },
    };
    const rawBody = JSON.stringify(stripeEvent);

    const badSig = await app.inject({
      method: "POST",
      url: "/api/v1/webhooks/payments",
      headers: {
        "content-type": "application/json",
        "stripe-signature": "t=1700000000,v1=deadbeef",
      },
      payload: rawBody,
    });
    assert.equal(badSig.statusCode, 401);

    // Valid Stripe-Signature webhook credits wallet idempotently!
    const validSig = signStripeTestPayload(rawBody, webhookSecret);
    const wh1 = await app.inject({
      method: "POST",
      url: "/api/v1/webhooks/payments",
      headers: {
        "content-type": "application/json",
        "stripe-signature": validSig,
      },
      payload: rawBody,
    });
    assert.equal(wh1.statusCode, 200);
    assert.equal(wh1.json().applied, true);
    assert.equal(wh1.json().wallet.balanceMicrocredits, 2_500_000);

    // Replay of exact same Stripe event id does NOT double-credit!
    const wh2 = await app.inject({
      method: "POST",
      url: "/api/v1/webhooks/payments",
      headers: {
        "content-type": "application/json",
        "stripe-signature": validSig,
      },
      payload: rawBody,
    });
    assert.equal(wh2.statusCode, 200);
    assert.equal(wh2.json().applied, false);
    assert.equal(wh2.json().wallet.balanceMicrocredits, 2_500_000);
  } finally {
    await app.close();
  }
});

test("Stripe Checkout Session creation creates payment order and settles via webhook", async () => {
  const webhookSecret = "whsec_live_like_test";
  let capturedUrl = "";
  let capturedAuth = "";
  let capturedBody = "";

  const mockFetch: typeof fetch = async (url, init) => {
    capturedUrl = String(url);
    capturedAuth = (init?.headers as Record<string, string>)?.Authorization ?? "";
    capturedBody = String(init?.body ?? "");
    return new Response(
      JSON.stringify({ id: "cs_test_checkout_99", url: "https://checkout.stripe.com/c/pay/cs_test_checkout_99" }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  };

  const { app } = await buildApp({
    fetchImpl: mockFetch,
    config: {
      nodeEnv: "test",
      databasePath: ":memory:",
      env: {
        PAYMENT_PROVIDER: "stripe",
        STRIPE_SECRET_KEY: "sk_test_fake_123",
        STRIPE_WEBHOOK_SECRET: webhookSecret,
        CREDIT_PRICE_USD_CENTS: "100",
      },
    },
  });

  try {
    const reg = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: {
        email: "stripebuyer@example.com",
        password: "StrongPassword123",
        displayName: "Stripe Buyer",
        role: "consumer",
      },
    });
    const token: string = reg.json().session.token;

    const co = await app.inject({
      method: "POST",
      url: "/api/v1/billing/checkout",
      headers: { authorization: `Bearer ${token}` },
      payload: { amountCredits: 10 },
    });
    assert.equal(co.statusCode, 201);
    assert.equal(co.json().sessionId, "cs_test_checkout_99");
    assert.equal(co.json().amountCents, 1000);
    assert.equal(capturedUrl, "https://api.stripe.com/v1/checkout/sessions");
    assert.equal(capturedAuth, "Bearer sk_test_fake_123");
    assert.ok(capturedBody.includes("line_items%5B0%5D%5Bquantity%5D=10"));

    const orderId: string = co.json().orderId;
    const rawEvent = JSON.stringify({
      id: "evt_order_settle_1",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_test_checkout_99",
          client_reference_id: orderId,
          metadata: { order_id: orderId },
        },
      },
    });

    const wh = await app.inject({
      method: "POST",
      url: "/api/v1/webhooks/payments",
      headers: {
        "content-type": "application/json",
        "stripe-signature": signStripeTestPayload(rawEvent, webhookSecret),
      },
      payload: rawEvent,
    });
    assert.equal(wh.statusCode, 200);
    assert.equal(wh.json().applied, true);
    assert.equal(wh.json().wallet.balanceMicrocredits, 10_000_000);

    const ordersRes = await app.inject({
      method: "GET",
      url: "/api/v1/billing/orders",
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(ordersRes.statusCode, 200);
    assert.equal(ordersRes.json().orders[0].status, "completed");
  } finally {
    await app.close();
  }
});

test("Stripe Checkout redirect confirmation settles idempotently with webhooks", async () => {
  const webhookSecret = "whsec_confirm_test";
  let lastOrderId = "";

  const mockFetch: typeof fetch = async (url, init) => {
    const u = String(url);
    const method = (init?.method ?? "GET").toUpperCase();
    if (method === "POST" && u === "https://api.stripe.com/v1/checkout/sessions") {
      const sp = new URLSearchParams(String(init?.body ?? ""));
      lastOrderId = sp.get("client_reference_id") ?? "";
      return new Response(
        JSON.stringify({ id: "cs_test_confirm_42", url: "https://checkout.stripe.com/c/pay/cs_test_confirm_42" }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    if (method === "GET" && u === "https://api.stripe.com/v1/checkout/sessions/cs_test_confirm_42") {
      return new Response(
        JSON.stringify({
          id: "cs_test_confirm_42",
          status: "complete",
          payment_status: "paid",
          amount_total: 1000,
          currency: "usd",
          client_reference_id: lastOrderId,
          metadata: { order_id: lastOrderId },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    return new Response("Not found", { status: 404 });
  };

  const { app } = await buildApp({
    fetchImpl: mockFetch,
    config: {
      nodeEnv: "test",
      databasePath: ":memory:",
      env: {
        PAYMENT_PROVIDER: "stripe",
        STRIPE_SECRET_KEY: "sk_test_fake_confirm",
        STRIPE_WEBHOOK_SECRET: webhookSecret,
        CREDIT_PRICE_USD_CENTS: "100",
      },
    },
  });

  try {
    const reg = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: {
        email: "confirmbuyer@example.com",
        password: "StrongPassword123",
        displayName: "Confirm Buyer",
        role: "consumer",
      },
    });
    const token: string = reg.json().session.token;

    const other = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: {
        email: "otherbuyer@example.com",
        password: "StrongPassword123",
        displayName: "Other Buyer",
        role: "consumer",
      },
    });
    const otherToken: string = other.json().session.token;

    const co = await app.inject({
      method: "POST",
      url: "/api/v1/billing/checkout",
      headers: { authorization: `Bearer ${token}` },
      payload: { amountCredits: 10 },
    });
    assert.equal(co.statusCode, 201);
    const orderId: string = co.json().orderId;

    // Another user cannot confirm someone else's session
    const denied = await app.inject({
      method: "POST",
      url: "/api/v1/billing/checkout/confirm",
      headers: { authorization: `Bearer ${otherToken}` },
      payload: { sessionId: "cs_test_confirm_42" },
    });
    assert.equal(denied.statusCode, 404);

    // Owner confirms paid session -> credited once, order completed
    const conf = await app.inject({
      method: "POST",
      url: "/api/v1/billing/checkout/confirm",
      headers: { authorization: `Bearer ${token}` },
      payload: { sessionId: "cs_test_confirm_42" },
    });
    assert.equal(conf.statusCode, 200);
    assert.equal(conf.json().status, "completed");
    assert.equal(conf.json().applied, true);
    assert.equal(conf.json().wallet.balanceMicrocredits, 10_000_000);

    // Subsequent webhook delivery for the same order does NOT double-credit!
    const rawEvent = JSON.stringify({
      id: "evt_after_confirm_1",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_test_confirm_42",
          client_reference_id: orderId,
          metadata: { order_id: orderId },
        },
      },
    });
    const wh = await app.inject({
      method: "POST",
      url: "/api/v1/webhooks/payments",
      headers: {
        "content-type": "application/json",
        "stripe-signature": signStripeTestPayload(rawEvent, webhookSecret),
      },
      payload: rawEvent,
    });
    assert.equal(wh.statusCode, 200);
    assert.equal(wh.json().applied, false);
    assert.equal(wh.json().wallet.balanceMicrocredits, 10_000_000);
  } finally {
    await app.close();
  }
});

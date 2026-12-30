import crypto from "node:crypto";

export interface StripeCheckoutSessionResult {
  id: string;
  url: string;
}

export interface CreateStripeCheckoutParams {
  secretKey: string;
  orderId: string;
  userId: string;
  customerEmail: string;
  amountCredits: number;
  amountMicrocredits: number;
  unitAmountCents: number;
  currency?: string;
  successUrl: string;
  cancelUrl: string;
  fetchImpl?: typeof fetch;
}

/**
 * Creates a real Stripe Checkout Session using Stripe's official REST API
 * (`POST /v1/checkout/sessions`) with zero extra runtime dependencies.
 * Works identically with `sk_test_*` and `sk_live_*` secret keys.
 */
export async function createStripeCheckoutSession(
  params: CreateStripeCheckoutParams,
): Promise<StripeCheckoutSessionResult> {
  const fetchFn = params.fetchImpl ?? fetch;
  const currency = (params.currency ?? "usd").toLowerCase();

  const form = new URLSearchParams();
  form.set("mode", "payment");
  form.set("success_url", params.successUrl);
  form.set("cancel_url", params.cancelUrl);
  form.set("customer_email", params.customerEmail);
  form.set("client_reference_id", params.orderId);
  form.set("line_items[0][quantity]", String(params.amountCredits));
  form.set("line_items[0][price_data][currency]", currency);
  form.set("line_items[0][price_data][unit_amount]", String(params.unitAmountCents));
  form.set("line_items[0][price_data][product_data][name]", "AgentMesh Credits (MESH)");
  form.set(
    "line_items[0][price_data][product_data][description]",
    "Prepaid credits for hosted agent network execution.",
  );
  form.set("metadata[order_id]", params.orderId);
  form.set("metadata[user_id]", params.userId);
  form.set("metadata[amount_credits]", String(params.amountCredits));
  form.set("metadata[amount_microcredits]", String(params.amountMicrocredits));

  const res = await fetchFn("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${params.secretKey}`,
      "Content-Type": "application/x-www-form-urlencoded",
      "Idempotency-Key": `order:${params.orderId}`,
    },
    body: form.toString(),
  });

  const data = (await res.json().catch(() => ({}))) as {
    id?: string;
    url?: string;
    error?: { message?: string };
  };

  if (!res.ok || !data.id || !data.url) {
    throw new Error(data.error?.message || `Stripe Checkout API error (${res.status}).`);
  }

  return { id: data.id, url: data.url };
}

export interface RetrievedStripeCheckoutSession {
  id: string;
  status: string | null;
  paymentStatus: string | null;
  amountTotal: number | null;
  currency: string | null;
  clientReferenceId: string | null;
  metadata: Record<string, string | undefined>;
}

/**
 * Retrieves an existing Stripe Checkout Session directly from Stripe's API
 * (`GET /v1/checkout/sessions/:id`) using the server's secret key.
 * Safe to call after browser redirect to verify payment without trusting query params.
 */
export async function retrieveStripeCheckoutSession(params: {
  secretKey: string;
  sessionId: string;
  fetchImpl?: typeof fetch;
}): Promise<RetrievedStripeCheckoutSession> {
  const fetchFn = params.fetchImpl ?? fetch;
  const res = await fetchFn(
    `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(params.sessionId)}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${params.secretKey}`,
      },
    },
  );

  const data = (await res.json().catch(() => ({}))) as {
    id?: string;
    status?: string | null;
    payment_status?: string | null;
    amount_total?: number | null;
    currency?: string | null;
    client_reference_id?: string | null;
    metadata?: Record<string, string | undefined>;
    error?: { message?: string };
  };

  if (!res.ok || !data.id) {
    throw new Error(data.error?.message || `Stripe Checkout retrieval error (${res.status}).`);
  }

  return {
    id: data.id,
    status: data.status ?? null,
    paymentStatus: data.payment_status ?? null,
    amountTotal: typeof data.amount_total === "number" ? data.amount_total : null,
    currency: typeof data.currency === "string" ? data.currency : null,
    clientReferenceId: typeof data.client_reference_id === "string" ? data.client_reference_id : null,
    metadata: data.metadata ?? {},
  };
}

/**
 * Verifies the official Stripe `Stripe-Signature` header (`t=timestamp,v1=hex,...`)
 * against the EXACT raw UTF-8 request payload bytes using HMAC-SHA256 + timingSafeEqual.
 */
export function verifyStripeWebhookSignature(
  rawBody: Buffer | string,
  signatureHeader: string | undefined,
  webhookSecret: string,
  toleranceSeconds = 300,
): { valid: boolean; reason?: string } {
  if (!signatureHeader || !signatureHeader.trim()) {
    return { valid: false, reason: "Missing Stripe-Signature header." };
  }

  const parts = signatureHeader.split(",").map((p) => p.trim());
  let timestamp: string | null = null;
  const signatures: string[] = [];

  for (const part of parts) {
    const eqIdx = part.indexOf("=");
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key === "t") timestamp = val;
    if (key === "v1" && val) signatures.push(val);
  }

  if (!timestamp || signatures.length === 0) {
    return { valid: false, reason: "Malformed Stripe-Signature header." };
  }

  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum)) {
    return { valid: false, reason: "Invalid signature timestamp." };
  }

  const ageSeconds = Math.abs(Math.floor(Date.now() / 1000) - tsNum);
  if (toleranceSeconds > 0 && ageSeconds > toleranceSeconds) {
    return { valid: false, reason: "Stripe webhook signature timestamp outside tolerance window." };
  }

  const payloadString = Buffer.isBuffer(rawBody) ? rawBody.toString("utf8") : rawBody;
  const signedPayload = `${timestamp}.${payloadString}`;
  const expectedHex = crypto
    .createHmac("sha256", webhookSecret)
    .update(signedPayload, "utf8")
    .digest("hex");
  const expectedBuf = Buffer.from(expectedHex, "utf8");

  for (const sig of signatures) {
    const sigBuf = Buffer.from(sig, "utf8");
    if (sigBuf.length === expectedBuf.length && crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return { valid: true };
    }
  }

  return { valid: false, reason: "Stripe signature mismatch." };
}

/** Utility helper to build a valid Stripe-Signature header in automated tests. */
export function signStripeTestPayload(rawBody: string, secret: string, timestamp?: number): string {
  const ts = timestamp ?? Math.floor(Date.now() / 1000);
  const sig = crypto
    .createHmac("sha256", secret)
    .update(`${ts}.${rawBody}`, "utf8")
    .digest("hex");
  return `t=${ts},v1=${sig}`;
}

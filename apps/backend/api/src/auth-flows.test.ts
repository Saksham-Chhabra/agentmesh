import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "./app.js";

test("Auth email flows (dev_outbox): verify email, forgot/reset password revokes sessions", async () => {
  const { app } = await buildApp({
    config: {
      nodeEnv: "test",
      databasePath: ":memory:",
      env: {
        MAIL_PROVIDER: "dev_outbox",
        ALLOW_DEV_SEED: "true",
        ALLOW_DEV_PAYMENT_BYPASS: "true",
      },
    },
  });

  try {
    // Dev seed accounts exist in non-prod
    const sys = await app.inject({ method: "GET", url: "/api/v1/system/config" });
    assert.equal(sys.statusCode, 200);
    assert.equal(sys.json().appMode, "development");
    assert.equal(sys.json().auth.devOutboxAvailable, true);
    assert.equal(sys.json().auth.devSeedEnabled, true);
    assert.equal(sys.json().payments.devBypassEnabled, true);

    const reg = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: {
        email: "verifyme@example.com",
        password: "InitialPassword123",
        displayName: "Verify User",
        role: "developer",
      },
    });
    assert.equal(reg.statusCode, 201);
    assert.equal(reg.json().emailVerificationSent, true);
    const oldToken: string = reg.json().session.token;

    // Extract verification token from dev outbox
    const ob1 = await app.inject({ method: "GET", url: "/api/v1/dev/outbox" });
    assert.equal(ob1.statusCode, 200);
    const verifyMsg = ob1.json().messages.find((m: { kind: string }) => m.kind === "verify_email");
    assert.ok(verifyMsg?.actionUrl);
    const verifyToken = new URL(verifyMsg.actionUrl).searchParams.get("token")!;

    const verRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/verify-email",
      payload: { token: verifyToken },
    });
    assert.equal(verRes.statusCode, 200);
    assert.ok(verRes.json().user.emailVerifiedAt);

    // Token reuse MUST be rejected
    const reuseRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/verify-email",
      payload: { token: verifyToken },
    });
    assert.equal(reuseRes.statusCode, 400);

    // Forgot password returns 200 even for unknown email (prevents enumeration)
    const unknownForgot = await app.inject({
      method: "POST",
      url: "/api/v1/auth/forgot-password",
      payload: { email: "nobody@example.com" },
    });
    assert.equal(unknownForgot.statusCode, 200);

    // Forgot password for real user writes reset email to outbox
    const realForgot = await app.inject({
      method: "POST",
      url: "/api/v1/auth/forgot-password",
      payload: { email: "verifyme@example.com" },
    });
    assert.equal(realForgot.statusCode, 200);

    const ob2 = await app.inject({ method: "GET", url: "/api/v1/dev/outbox" });
    const resetMsg = ob2.json().messages.find((m: { kind: string }) => m.kind === "password_reset");
    assert.ok(resetMsg?.actionUrl);
    const resetToken = new URL(resetMsg.actionUrl).searchParams.get("token")!;

    const resetRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/reset-password",
      payload: { token: resetToken, newPassword: "NewStrongPassword456" },
    });
    assert.equal(resetRes.statusCode, 200);
    assert.equal(resetRes.json().revokedSessions, 1);

    // Old session MUST be invalidated!
    const oldMe = await app.inject({
      method: "GET",
      url: "/api/v1/auth/me",
      headers: { authorization: `Bearer ${oldToken}` },
    });
    assert.equal(oldMe.statusCode, 401);

    // Login succeeds with new password
    const loginNew = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { email: "verifyme@example.com", password: "NewStrongPassword456" },
    });
    assert.equal(loginNew.statusCode, 200);

    // Dev test top-up works strictly in non-prod when enabled
    const topup = await app.inject({
      method: "POST",
      url: "/api/v1/dev/billing/test-topup",
      headers: { authorization: `Bearer ${loginNew.json().session.token}` },
      payload: { amountCredits: 5 },
    });
    assert.equal(topup.statusCode, 200);
    assert.equal(topup.json().wallet.balanceMicrocredits, 5_000_000);
  } finally {
    await app.close();
  }
});

test("Production mode hard-disables dev outbox, dev seed, simulated payments, and dev payment bypass", async () => {
  const { app } = await buildApp({
    config: {
      nodeEnv: "production",
      databasePath: ":memory:",
      env: {
        NODE_ENV: "production",
        ALLOW_DEV_SEED: "true",
        ALLOW_DEV_PAYMENT_BYPASS: "true",
        PAYMENT_MODE: "simulated",
        MAIL_PROVIDER: "dev_outbox",
      },
    },
  });

  try {
    const sys = await app.inject({ method: "GET", url: "/api/v1/system/config" });
    assert.equal(sys.statusCode, 200);
    assert.equal(sys.json().appMode, "production");
    assert.equal(sys.json().auth.mailMode, "disabled");
    assert.equal(sys.json().auth.devOutboxAvailable, false);
    assert.equal(sys.json().auth.devSeedEnabled, false);
    assert.equal(sys.json().payments.devBypassEnabled, false);

    // Dev endpoints MUST NOT exist in production
    const outbox = await app.inject({ method: "GET", url: "/api/v1/dev/outbox" });
    assert.equal(outbox.statusCode, 404);

    const bypass = await app.inject({
      method: "POST",
      url: "/api/v1/dev/billing/test-topup",
      payload: { amountCredits: 10 },
    });
    assert.equal(bypass.statusCode, 404);

    // Forgot password MUST return 503 when mail is unconfigured in production
    const forgot = await app.inject({
      method: "POST",
      url: "/api/v1/auth/forgot-password",
      payload: { email: "anyone@example.com" },
    });
    assert.equal(forgot.statusCode, 503);
    assert.equal(forgot.json().error, "MAIL_PROVIDER_UNAVAILABLE");

    // Dev seed account must NOT have been created
    const seedLogin = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { email: "admin@agentmesh.dev", password: "DevPass1234!" },
    });
    assert.equal(seedLogin.statusCode, 401);
  } finally {
    await app.close();
  }
});

test("Hackathon PAYMENT_MODE=simulated credits wallet via checkout in non-prod and logs order", async () => {
  const { app } = await buildApp({
    config: {
      nodeEnv: "test",
      databasePath: ":memory:",
      env: {
        NODE_ENV: "test",
        PAYMENT_MODE: "simulated",
      },
    },
  });

  try {
    const reg = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: {
        email: "hack@example.com",
        password: "StrongPassword123",
        displayName: "Hackathon Judge",
        role: "consumer",
      },
    });
    const token: string = reg.json().session.token;

    const w1 = await app.inject({
      method: "GET",
      url: "/api/v1/billing/wallet",
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(w1.json().paymentProvider.mode, "simulated");

    const co = await app.inject({
      method: "POST",
      url: "/api/v1/billing/checkout",
      headers: { authorization: `Bearer ${token}` },
      payload: { amountCredits: 25 },
    });
    assert.equal(co.statusCode, 201);
    assert.equal(co.json().simulated, true);
    assert.equal(co.json().wallet.balanceMicrocredits, 25_000_000);

    const orders = await app.inject({
      method: "GET",
      url: "/api/v1/billing/orders",
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(orders.json().orders[0].provider, "simulated_hackathon");
    assert.equal(orders.json().orders[0].status, "completed");
  } finally {
    await app.close();
  }
});

test("Resend mail adapter posts to official API endpoint with bearer key", async () => {
  let calledUrl = "";
  let calledAuth = "";
  let sentPayload: Record<string, unknown> = {};

  const mockFetch: typeof fetch = async (url, init) => {
    calledUrl = String(url);
    calledAuth = (init?.headers as Record<string, string>)?.Authorization ?? "";
    sentPayload = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    return new Response(JSON.stringify({ id: "re_msg_123" }), { status: 200 });
  };

  const { app } = await buildApp({
    fetchImpl: mockFetch,
    config: {
      nodeEnv: "production",
      databasePath: ":memory:",
      env: {
        NODE_ENV: "production",
        MAIL_PROVIDER: "resend",
        RESEND_API_KEY: "re_test_key_abc",
        MAIL_FROM: "AgentMesh <no-reply@agentmesh.io>",
      },
    },
  });

  try {
    const reg = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: {
        email: "realuser@example.com",
        password: "StrongPassword123",
        displayName: "Real User",
        role: "consumer",
      },
    });
    assert.equal(reg.statusCode, 201);
    assert.equal(reg.json().emailVerificationSent, true);
    assert.equal(calledUrl, "https://api.resend.com/emails");
    assert.equal(calledAuth, "Bearer re_test_key_abc");
    assert.equal(sentPayload.from, "AgentMesh <no-reply@agentmesh.io>");
    assert.deepEqual(sentPayload.to, ["realuser@example.com"]);
  } finally {
    await app.close();
  }
});

test("SMTP mail adapter sends real verification email and honors one-time verify token", async () => {
  const sent: Array<{ from?: string; to?: string; subject?: string; text?: string }> = [];
  const fakeTransporter = {
    async sendMail(opts: { from?: string; to?: string; subject?: string; text?: string }) {
      sent.push(opts);
      return { messageId: "<smtp-msg-1@example.com>" };
    },
  };

  const { app } = await buildApp({
    smtpTransporter: fakeTransporter as never,
    config: {
      nodeEnv: "production",
      databasePath: ":memory:",
      env: {
        NODE_ENV: "production",
        MAIL_PROVIDER: "smtp",
        SMTP_HOST: "smtp.gmail.com",
        SMTP_PORT: "465",
        SMTP_SECURE: "true",
        SMTP_USER: "demo@gmail.com",
        SMTP_PASS: "abcd efgh ijkl mnop",
        WEB_APP_URL: "https://agentmesh.example",
      },
    },
  });

  try {
    const sys = await app.inject({ method: "GET", url: "/api/v1/system/config" });
    assert.equal(sys.statusCode, 200);
    assert.equal(sys.json().auth.mailMode, "smtp");
    assert.equal(sys.json().auth.devOutboxAvailable, false);

    const reg = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: {
        email: "smtpuser@example.com",
        password: "StrongPassword123",
        displayName: "SMTP User",
        role: "consumer",
      },
    });
    assert.equal(reg.statusCode, 201);
    assert.equal(reg.json().emailVerificationSent, true);
    assert.equal(sent.length, 1);
    assert.equal(sent[0]?.to, "smtpuser@example.com");
    assert.equal(sent[0]?.from, "AgentMesh <demo@gmail.com>");

    const urlMatch = sent[0]?.text?.match(/https:\/\/agentmesh\.example\/verify-email\?token=[^\s]+/);
    assert.ok(urlMatch, "Verification email must include verify-email link");
    const token = new URL(urlMatch[0]).searchParams.get("token")!;

    const verify = await app.inject({
      method: "POST",
      url: "/api/v1/auth/verify-email",
      payload: { token },
    });
    assert.equal(verify.statusCode, 200);
    assert.ok(verify.json().user.emailVerifiedAt);
  } finally {
    await app.close();
  }
});

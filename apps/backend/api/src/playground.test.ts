import assert from "node:assert/strict";
import test from "node:test";
import { buildApp } from "./app.js";

test("Playground account history: CRUD, owner isolation, and hosted execute proxy", async () => {
  const seenCalls: Array<{ url: string; auth?: string; byokKey?: string; body?: unknown }> = [];
  const { app } = await buildApp({
    config: {
      databasePath: ":memory:",
      nodeEnv: "test",
      rateLimitMax: 1000,
      authRateLimitMax: 1000,
    },
    fetchImpl: async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const headers = (init?.headers ?? {}) as Record<string, string>;
      seenCalls.push({
        url,
        auth: headers.Authorization,
        byokKey: headers["X-Byok-Api-Key"],
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      });
      return new Response(
        JSON.stringify({
          output: "hello from hosted mock",
          modelId: "deepseek-flash",
          billing: { chargedMicrocredits: 0, coveredBySubscription: false },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    },
  });

  try {
    // Unauthenticated requests are rejected
    const anonList = await app.inject({ method: "GET", url: "/api/v1/playground/threads" });
    assert.equal(anonList.statusCode, 401);

    // Register User A & User B
    const regA = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: {
        email: "alice-pg@example.com",
        password: "StrongPassword123!",
        displayName: "Alice",
        role: "consumer",
      },
    });
    assert.equal(regA.statusCode, 201);
    const cookieA = String(regA.headers["set-cookie"]).split(";")[0]!;

    const regB = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: {
        email: "bob-pg@example.com",
        password: "StrongPassword123!",
        displayName: "Bob",
        role: "consumer",
      },
    });
    assert.equal(regB.statusCode, 201);
    const cookieB = String(regB.headers["set-cookie"]).split(";")[0]!;

    // User A saves two turns to the same account-backed thread
    const save1 = await app.inject({
      method: "POST",
      url: "/api/v1/playground/turns",
      headers: { cookie: cookieA },
      payload: {
        mode: "hosted",
        networkSlug: "research-mesh",
        modelId: "deepseek-flash",
        userPrompt: "Summarize Q4 metrics",
        assistantOutput: "Q4 revenue rose 18%.",
        chargedMicrocredits: 1000,
        coveredBySubscription: false,
      },
    });
    assert.equal(save1.statusCode, 201);
    const threadId = save1.json().thread.id as string;
    assert.equal(save1.json().thread.messages.length, 2);

    const save2 = await app.inject({
      method: "POST",
      url: "/api/v1/playground/turns",
      headers: { cookie: cookieA },
      payload: {
        threadId,
        mode: "hosted",
        networkSlug: "research-mesh",
        modelId: "deepseek-flash",
        userPrompt: "Make it one bullet",
        assistantOutput: "- Q4 revenue +18%.",
      },
    });
    assert.equal(save2.statusCode, 201);
    assert.equal(save2.json().thread.messages.length, 4);

    // User B cannot read, append to, or delete User A's thread
    const bList = await app.inject({
      method: "GET",
      url: "/api/v1/playground/threads",
      headers: { cookie: cookieB },
    });
    assert.equal(bList.json().threads.length, 0);

    const bGet = await app.inject({
      method: "GET",
      url: `/api/v1/playground/threads/${threadId}`,
      headers: { cookie: cookieB },
    });
    assert.equal(bGet.statusCode, 404);

    const bAppend = await app.inject({
      method: "POST",
      url: "/api/v1/playground/turns",
      headers: { cookie: cookieB },
      payload: {
        threadId,
        mode: "hosted",
        networkSlug: "research-mesh",
        userPrompt: "hijack",
        assistantOutput: "nope",
      },
    });
    assert.equal(bAppend.statusCode, 403);

    const bDel = await app.inject({
      method: "DELETE",
      url: `/api/v1/playground/threads/${threadId}`,
      headers: { cookie: cookieB },
    });
    assert.equal(bDel.statusCode, 404);

    // Hosted execute proxy forwards session token automatically (and X-Byok-* only on byok tier)
    const execRes = await app.inject({
      method: "POST",
      url: "/api/v1/playground/execute",
      headers: { cookie: cookieA },
      payload: {
        networkSlug: "research-mesh",
        input: "Ping",
        modelTier: "primary",
      },
    });
    assert.equal(execRes.statusCode, 200);
    assert.equal(execRes.json().output, "hello from hosted mock");
    assert.match(seenCalls[0]!.url, /\/v1\/execute$/);
    assert.ok(seenCalls[0]!.auth?.startsWith("Bearer "));
    assert.equal(seenCalls[0]!.byokKey, undefined);

    const byokRes = await app.inject({
      method: "POST",
      url: "/api/v1/playground/execute",
      headers: { cookie: cookieA },
      payload: {
        networkSlug: "research-mesh",
        input: "Ping BYOK",
        modelTier: "byok",
        byok: {
          baseUrl: "https://api.deepseek.com",
          modelId: "deepseek-flash",
          apiKey: "sk-ephemeral-test-key",
        },
      },
    });
    assert.equal(byokRes.statusCode, 200);
    assert.equal(seenCalls[1]!.byokKey, "sk-ephemeral-test-key");

    // Delete & clear work for User A
    const delA = await app.inject({
      method: "DELETE",
      url: `/api/v1/playground/threads/${threadId}`,
      headers: { cookie: cookieA },
    });
    assert.equal(delA.statusCode, 200);
    const listAfter = await app.inject({
      method: "GET",
      url: "/api/v1/playground/threads",
      headers: { cookie: cookieA },
    });
    assert.equal(listAfter.json().threads.length, 0);
  } finally {
    await app.close();
  }
});

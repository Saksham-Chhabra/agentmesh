import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "./app.js";
import { hashPassword, verifyPassword } from "./security.js";

test("scrypt password hashing uses per-user salt and rejects wrong passwords", async () => {
  const h1 = await hashPassword("MyStrongPass42");
  const h2 = await hashPassword("MyStrongPass42");
  assert.notEqual(h1, h2);
  assert.equal(await verifyPassword("MyStrongPass42", h1), true);
  assert.equal(await verifyPassword("WrongPassword42", h1), false);
});

test("health, WWAW manifest CORS, and explicit unavailable model status", async () => {
  const { app } = await buildApp({
    config: {
      nodeEnv: "test",
      databasePath: ":memory:",
      corsAllowedOrigins: ["https://allowed.example"],
      env: {},
    },
  });

  try {
    const health = await app.inject({ method: "GET", url: "/health" });
    assert.equal(health.statusCode, 200);
    assert.equal(health.json().database, "connected");

    const manifest = await app.inject({ method: "GET", url: "/.well-known/agent-manifest.json" });
    assert.equal(manifest.statusCode, 200);
    assert.equal(manifest.headers["access-control-allow-origin"], "*");
    assert.equal(manifest.json().spec_profile, "worldwide-agentic-web-mvp-0.3");
    assert.equal(manifest.json().policies.caller_controls_router, true);

    const models = await app.inject({ method: "GET", url: "/api/v1/system/models" });
    assert.equal(models.statusCode, 200);
    const providers = models.json().providers as Array<{ id: string; status: string }>;
    assert.equal(providers.find((p) => p.id === "deepseek-flash")?.status, "unavailable");
    assert.equal(providers.find((p) => p.id === "oss-120b")?.status, "unavailable");
    assert.equal(providers.find((p) => p.id === "byok")?.status, "caller_supplied");
  } finally {
    await app.close();
  }
});

test("full auth lifecycle, session revocation, RBAC, and audit trail", async () => {
  const { app } = await buildApp({
    config: {
      nodeEnv: "test",
      databasePath: ":memory:",
      seedAdminEmail: "admin@agentmesh.local",
      seedAdminPassword: "AdminStrongPassword99",
      seedAdminName: "Root Admin",
      env: {},
    },
  });

  try {
    // 1. Self-registration as admin is forbidden
    const adminAttempt = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: {
        email: "evil@example.com",
        password: "StrongPassword123",
        displayName: "Evil User",
        role: "admin",
      },
    });
    assert.equal(adminAttempt.statusCode, 400);

    // 2. Register developer account + atomic 0-balance wallet
    const devReg = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: {
        email: "creator@example.com",
        password: "StrongPassword123",
        displayName: "Creator One",
        role: "developer",
      },
    });
    assert.equal(devReg.statusCode, 201);
    const devBody = devReg.json();
    assert.equal(devBody.user.role, "developer");
    assert.equal(devBody.wallet.balanceMicrocredits, 0);
    assert.equal("passwordHash" in devBody.user, false);
    assert.equal("password_hash" in devBody.user, false);
    const devToken: string = devBody.session.token;

    // 3. Duplicate registration returns 409
    const dup = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: {
        email: "creator@example.com",
        password: "StrongPassword123",
        displayName: "Duplicate",
        role: "consumer",
      },
    });
    assert.equal(dup.statusCode, 409);

    // 4. Authenticated /me via Bearer token works and never leaks password hash
    const me = await app.inject({
      method: "GET",
      url: "/api/v1/auth/me",
      headers: { authorization: `Bearer ${devToken}` },
    });
    assert.equal(me.statusCode, 200);
    assert.equal(me.json().user.email, "creator@example.com");
    assert.equal(JSON.stringify(me.json()).includes("scrypt$"), false);

    // 5. Developer is blocked from admin endpoints (403)
    const devAdminAttempt = await app.inject({
      method: "GET",
      url: "/api/v1/admin/users",
      headers: { authorization: `Bearer ${devToken}` },
    });
    assert.equal(devAdminAttempt.statusCode, 403);

    // 6. Seeded admin logs in and accesses admin endpoints
    const badLogin = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { email: "admin@agentmesh.local", password: "WrongPassword1" },
    });
    assert.equal(badLogin.statusCode, 401);

    const adminLogin = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { email: "admin@agentmesh.local", password: "AdminStrongPassword99" },
    });
    assert.equal(adminLogin.statusCode, 200);
    const adminToken: string = adminLogin.json().session.token;

    const usersList = await app.inject({
      method: "GET",
      url: "/api/v1/admin/users",
      headers: { authorization: `Bearer ${adminToken}` },
    });
    assert.equal(usersList.statusCode, 200);
    assert.equal(usersList.json().total, 2);

    // 7. Admin updates developer role and action appears in audit logs
    const rolePatch = await app.inject({
      method: "PATCH",
      url: `/api/v1/admin/users/${devBody.user.id}/role`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { role: "consumer" },
    });
    assert.equal(rolePatch.statusCode, 200);
    assert.equal(rolePatch.json().user.role, "consumer");

    const auditLogs = await app.inject({
      method: "GET",
      url: "/api/v1/admin/audit-logs",
      headers: { authorization: `Bearer ${adminToken}` },
    });
    assert.equal(auditLogs.statusCode, 200);
    const auditActions = (auditLogs.json().items as Array<{ action: string }>).map((a) => a.action);
    assert.ok(auditActions.includes("auth.register"));
    assert.ok(auditActions.includes("auth.login"));
    assert.ok(auditActions.includes("authorization.denied"));
    assert.ok(auditActions.includes("admin.user_role_updated"));
    assert.equal(JSON.stringify(auditLogs.json()).includes("AdminStrongPassword99"), false);
    assert.equal(JSON.stringify(auditLogs.json()).includes(adminToken), false);

    // 8. Logout invalidates session immediately
    const logout = await app.inject({
      method: "POST",
      url: "/api/v1/auth/logout",
      headers: { authorization: `Bearer ${devToken}` },
    });
    assert.equal(logout.statusCode, 200);

    const meAfterLogout = await app.inject({
      method: "GET",
      url: "/api/v1/auth/me",
      headers: { authorization: `Bearer ${devToken}` },
    });
    assert.equal(meAfterLogout.statusCode, 401);
  } finally {
    await app.close();
  }
});

test("CORS rejects untrusted origins on authenticated API routes", async () => {
  const { app } = await buildApp({
    config: {
      nodeEnv: "test",
      databasePath: ":memory:",
      corsAllowedOrigins: ["https://trusted.agentmesh.local"],
      env: {},
    },
  });

  try {
    const blocked = await app.inject({
      method: "GET",
      url: "/api/v1/system/models",
      headers: { origin: "https://evil.example" },
    });
    assert.equal(blocked.headers["access-control-allow-origin"], undefined);

    const allowed = await app.inject({
      method: "GET",
      url: "/api/v1/system/models",
      headers: { origin: "https://trusted.agentmesh.local" },
    });
    assert.equal(allowed.headers["access-control-allow-origin"], "https://trusted.agentmesh.local");
  } finally {
    await app.close();
  }
});

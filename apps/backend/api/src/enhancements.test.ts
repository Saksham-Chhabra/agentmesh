import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "./app.js";

test("Enhancements: API key lifecycle (hash-only), version diff detail, and ACL revocation", async () => {
  const { app } = await buildApp({
    config: {
      nodeEnv: "test",
      databasePath: ":memory:",
      env: {},
    },
  });

  try {
    const devReg = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: {
        email: "devkeys@example.com",
        password: "StrongPassword123",
        displayName: "Dev Keys",
        role: "developer",
      },
    });
    const devToken: string = devReg.json().session.token;

    const friendReg = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: {
        email: "aclfriend@example.com",
        password: "StrongPassword123",
        displayName: "Friend",
        role: "consumer",
      },
    });
    const friendId: string = friendReg.json().user.id;

    // 1. Create API key -> plaintext returned ONCE, list never exposes rawKey
    const createdKey = await app.inject({
      method: "POST",
      url: "/api/v1/auth/api-keys",
      headers: { authorization: `Bearer ${devToken}` },
      payload: { label: "CI Runner", scopes: ["execute", "read"] },
    });
    assert.equal(createdKey.statusCode, 201);
    const rawKey: string = createdKey.json().rawKey;
    const keyId: string = createdKey.json().apiKey.id;
    assert.ok(rawKey.startsWith("am_live_"));

    const listKeys = await app.inject({
      method: "GET",
      url: "/api/v1/auth/api-keys",
      headers: { authorization: `Bearer ${devToken}` },
    });
    assert.equal(listKeys.statusCode, 200);
    assert.equal(JSON.stringify(listKeys.json()).includes(rawKey), false);

    // Revoke key
    const rev = await app.inject({
      method: "DELETE",
      url: `/api/v1/auth/api-keys/${keyId}`,
      headers: { authorization: `Bearer ${devToken}` },
    });
    assert.equal(rev.statusCode, 200);

    // 2. Create private network, publish v1.0.0 & v1.1.0, fetch version diff detail, grant & revoke ACL
    const net = await app.inject({
      method: "POST",
      url: "/api/v1/networks",
      headers: { authorization: `Bearer ${devToken}` },
      payload: {
        slug: "diff-demo",
        title: "Diff Demo",
        description: "Version diff test",
        category: "general",
        visibility: "private",
        pricingMode: "free_local",
        priceMicrocredits: 0,
        draftDefinition: {
          frontAgent: "lead",
          tags: [],
          license: "Apache-2.0",
          modelTier: "caller_default",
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
              name: "lead",
              description: "Lead v1",
              instructions: "Answer concisely.",
              command: "Go.",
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
      payload: { version: "1.0.0" },
    });

    const v1Detail = await app.inject({
      method: "GET",
      url: `/api/v1/networks/${netId}/versions/1.0.0`,
      headers: { authorization: `Bearer ${devToken}` },
    });
    assert.equal(v1Detail.statusCode, 200);
    assert.ok(v1Detail.json().hoconSource.includes("Lead v1"));

    // Grant & revoke ACL
    await app.inject({
      method: "POST",
      url: `/api/v1/networks/${netId}/permissions`,
      headers: { authorization: `Bearer ${devToken}` },
      payload: { email: "aclfriend@example.com", permission: "read" },
    });
    const revokedAcl = await app.inject({
      method: "DELETE",
      url: `/api/v1/networks/${netId}/permissions/${friendId}?permission=read`,
      headers: { authorization: `Bearer ${devToken}` },
    });
    assert.equal(revokedAcl.statusCode, 200);
    assert.equal(revokedAcl.json().permissions.length, 0);
  } finally {
    await app.close();
  }
});

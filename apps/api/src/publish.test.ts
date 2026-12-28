import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildApp } from "./app.js";

test("Phase 3 Publishing: immutable semver, public CORS manifest/artifacts, private isolation, ACLs & unpublish", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "agentmesh-pub-"));
  const dbPath = path.join(tmpDir, "test.sqlite");

  const { app } = await buildApp({
    config: {
      nodeEnv: "test",
      databasePath: dbPath,
      publicSiteUrl: "https://mesh.example",
      env: {},
    },
  });

  try {
    const devReg = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: {
        email: "pubdev@example.com",
        password: "StrongPassword123",
        displayName: "Publisher",
        role: "developer",
      },
    });
    const devToken: string = devReg.json().session.token;

    const friendReg = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: {
        email: "friend@example.com",
        password: "StrongPassword123",
        displayName: "Friend",
        role: "consumer",
      },
    });
    const friendToken: string = friendReg.json().session.token;

    const baseDraft = {
      frontAgent: "lead",
      tags: ["open"],
      license: "Apache-2.0",
      modelTier: "caller_default",
      temperature: 0.2,
      maxTokens: 2048,
      maxSteps: 16,
      maxIterations: 10,
      maxDelegationDepth: 2,
      maxExecutionSeconds: 60,
      maxAttempts: 2,
      maxBudgetMicrocredits: 0,
      commonReplacements: {},
      privateContextPolicy: "deny_by_default",
      peers: [
        {
          alias: "partner",
          manifestUrl: "https://partner.example/.well-known/agent-manifest.json",
          networkName: "helper",
          description: "External helper network",
          requiresConsent: true,
        },
      ],
      agents: [
        {
          name: "lead",
          description: "Coordinator",
          instructions: "Route work cleanly.",
          command: "Run.",
          inputSchema: { type: "object", properties: { q: { type: "string" } } },
          modelTier: "caller_default",
          timeoutSeconds: 30,
          maxInvocations: 5,
          privateContextPolicy: "deny_by_default",
          privateContextKeys: [],
          mcpToolRefs: [],
          delegatesTo: [],
          peerRefs: ["partner"],
        },
      ],
    };

    // 1. Create & publish PUBLIC network
    const pubNet = await app.inject({
      method: "POST",
      url: "/api/v1/networks",
      headers: { authorization: `Bearer ${devToken}` },
      payload: {
        slug: "open-researcher",
        title: "Open Researcher",
        description: "Publicly loadable WWAW network",
        category: "research",
        visibility: "public",
        pricingMode: "free_local",
        priceMicrocredits: 0,
        draftDefinition: baseDraft,
      },
    });
    const pubNetId: string = pubNet.json().network.id;

    const pubRes = await app.inject({
      method: "POST",
      url: `/api/v1/networks/${pubNetId}/publish`,
      headers: { authorization: `Bearer ${devToken}` },
      payload: { version: "1.0.0", documentationMd: "# Open Researcher" },
    });
    assert.equal(pubRes.statusCode, 201);
    assert.ok(pubRes.json().publicUrls.networkJson.endsWith("/networks/open-researcher/1.0.0/network.json"));

    // Duplicate publish of same semver MUST be rejected (immutable!)
    const dupPub = await app.inject({
      method: "POST",
      url: `/api/v1/networks/${pubNetId}/publish`,
      headers: { authorization: `Bearer ${devToken}` },
      payload: { version: "1.0.0" },
    });
    assert.equal(dupPub.statusCode, 409);

    // 2. Create & publish PRIVATE network
    const privNet = await app.inject({
      method: "POST",
      url: "/api/v1/networks",
      headers: { authorization: `Bearer ${devToken}` },
      payload: {
        slug: "secret-internal",
        title: "Secret Internal",
        description: "Confidential instructions inside",
        category: "enterprise",
        visibility: "private",
        pricingMode: "free_local",
        priceMicrocredits: 0,
        draftDefinition: {
          ...baseDraft,
          peers: [],
          agents: [
            {
              ...baseDraft.agents[0],
              instructions: "TOP_SECRET_PROPRIETARY_INSTRUCTIONS_XYZ",
              peerRefs: [],
            },
          ],
        },
      },
    });
    const privNetId: string = privNet.json().network.id;

    const privPub = await app.inject({
      method: "POST",
      url: `/api/v1/networks/${privNetId}/publish`,
      headers: { authorization: `Bearer ${devToken}` },
      payload: { version: "1.0.0" },
    });
    assert.equal(privPub.statusCode, 201);
    assert.equal(privPub.json().publicUrls, null);

    // Confirm private network was NEVER written to public artifact directory on disk!
    assert.equal(fs.existsSync(path.join(tmpDir, "artifacts", "secret-internal")), false);
    assert.equal(fs.existsSync(path.join(tmpDir, "artifacts", "open-researcher", "1.0.0", "network.json")), true);
    assert.equal(fs.existsSync(path.join(tmpDir, "artifacts", "open-researcher", "1.0.0", "links.json")), true);

    // 3. Global /.well-known/agent-manifest.json lists ONLY public network with CORS *
    const globalManifest = await app.inject({ method: "GET", url: "/.well-known/agent-manifest.json" });
    assert.equal(globalManifest.statusCode, 200);
    assert.equal(globalManifest.headers["access-control-allow-origin"], "*");
    const slugs = (globalManifest.json().networks as Array<{ slug: string }>).map((n) => n.slug);
    assert.deepEqual(slugs, ["open-researcher"]);
    assert.equal(JSON.stringify(globalManifest.json()).includes("TOP_SECRET_PROPRIETARY"), false);

    // 4. Public artifact endpoints serve network.json, links.json & bundle with CORS *
    const netJson = await app.inject({ method: "GET", url: "/networks/open-researcher/1.0.0/network.json" });
    assert.equal(netJson.statusCode, 200);
    assert.equal(netJson.headers["access-control-allow-origin"], "*");
    assert.equal(netJson.json().tools[0].name, "lead");

    const linksJson = await app.inject({ method: "GET", url: "/networks/open-researcher/1.0.0/links.json" });
    assert.equal(linksJson.statusCode, 200);
    assert.equal(linksJson.json().peers.partner.requires_consent, true);

    const bundle = await app.inject({ method: "GET", url: "/networks/open-researcher/1.0.0/bundle" });
    assert.equal(bundle.statusCode, 200);
    assert.ok(bundle.json().files["agent-manifest.json"]);

    // 5. Private network returns 404 to unauthenticated and unauthorized callers
    const unauthPriv = await app.inject({ method: "GET", url: "/networks/secret-internal/1.0.0/network.json" });
    assert.equal(unauthPriv.statusCode, 404);

    const friendDenied = await app.inject({
      method: "GET",
      url: "/networks/secret-internal/1.0.0/network.json",
      headers: { authorization: `Bearer ${friendToken}` },
    });
    assert.equal(friendDenied.statusCode, 404);

    // 6. Grant ACL permission -> friend can now read private network
    const grant = await app.inject({
      method: "POST",
      url: `/api/v1/networks/${privNetId}/permissions`,
      headers: { authorization: `Bearer ${devToken}` },
      payload: { email: "friend@example.com", permission: "read" },
    });
    assert.equal(grant.statusCode, 201);

    const friendAllowed = await app.inject({
      method: "GET",
      url: "/networks/secret-internal/1.0.0/network.json",
      headers: { authorization: `Bearer ${friendToken}` },
    });
    assert.equal(friendAllowed.statusCode, 200);
    assert.ok(friendAllowed.body.includes("TOP_SECRET_PROPRIETARY"));

    // 7. Unpublish removes public network from global manifest and deletes disk artifacts
    const unpub = await app.inject({
      method: "POST",
      url: `/api/v1/networks/${pubNetId}/unpublish`,
      headers: { authorization: `Bearer ${devToken}` },
    });
    assert.equal(unpub.statusCode, 200);

    const manifestAfter = await app.inject({ method: "GET", url: "/.well-known/agent-manifest.json" });
    assert.equal((manifestAfter.json().networks as unknown[]).length, 0);
    assert.equal(fs.existsSync(path.join(tmpDir, "artifacts", "open-researcher")), false);
  } finally {
    await app.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

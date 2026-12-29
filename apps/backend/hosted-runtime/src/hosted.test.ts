import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  AgentMeshDatabase,
  BillingRepository,
  NetworkRepository,
  PublishRepository,
  SessionRepository,
  UserRepository,
} from "@agentmesh/db";
import { buildHostedApp } from "./app.js";
import { validateToolCallArgs } from "./mcp-validator.js";

test("MCP tool validator enforces schemas, allowlist, and write confirmation + idempotency", () => {
  const badArgs = validateToolCallArgs({
    toolName: "delete_record",
    schema: { type: "object", required: ["id"], properties: { id: { type: "string" } }, additionalProperties: false },
    args: { extra: 123 },
    isWriteOperation: true,
    writeConfirmed: false,
    allowedTools: ["read_record"],
  });
  assert.equal(badArgs.valid, false);
  assert.equal(badArgs.requiresConfirmation, true);
  assert.ok(badArgs.errors.length >= 3);

  const okWrite = validateToolCallArgs({
    toolName: "create_ticket",
    schema: { type: "object", required: ["title"], properties: { title: { type: "string", minLength: 3 } } },
    args: { title: "Fix CORS header" },
    isWriteOperation: true,
    writeConfirmed: true,
    idempotencyKey: "idem_001",
    allowedTools: ["create_ticket"],
  });
  assert.equal(okWrite.valid, true);
});

test("Hosted runtime: paid execution atomically reserves/captures credits, splits commission, releases on failure", async () => {
  const db = new AgentMeshDatabase(":memory:");
  db.migrate();

  const users = new UserRepository(db);
  const sessions = new SessionRepository(db);
  const networks = new NetworkRepository(db);
  const publishes = new PublishRepository(db);
  const billing = new BillingRepository(db);

  const creator = users.createWithWallet({
    email: "creator@hosted.test",
    displayName: "Creator",
    role: "developer",
    passwordHash: "hash",
  });
  const consumer = users.createWithWallet({
    email: "buyer@hosted.test",
    displayName: "Buyer",
    role: "consumer",
    passwordHash: "hash",
  });

  // Top up buyer wallet with 100,000 microcredits (0.10 MESH) via backend ledger
  billing.creditTopup({
    userId: consumer.id,
    amountMicrocredits: 100_000,
    idempotencyKey: "seed_topup_1",
    referenceType: "test_seed",
    referenceId: "t1",
  });

  const rawBuyerToken = crypto.randomBytes(24).toString("base64url");
  sessions.create({
    userId: consumer.id,
    tokenHash: crypto.createHash("sha256").update(rawBuyerToken).digest("hex"),
    ttlHours: 2,
    userAgent: "test",
    ipAddress: "127.0.0.1",
  });

  const draft = {
    frontAgent: "analyst",
    tags: ["paid"],
    license: "Commercial",
    modelTier: "primary" as const,
    temperature: 0.2,
    maxTokens: 1024,
    maxSteps: 10,
    maxIterations: 5,
    maxDelegationDepth: 2,
    maxExecutionSeconds: 30,
    maxAttempts: 1,
    maxBudgetMicrocredits: 10_000,
    commonReplacements: {},
    privateContextPolicy: "deny_by_default" as const,
    peers: [],
    agents: [
      {
        name: "analyst",
        description: "Paid analyst",
        instructions: "Analyze concisely.",
        command: "Go.",
        inputSchema: { type: "object" as const },
        modelTier: "primary" as const,
        timeoutSeconds: 30,
        maxInvocations: 4,
        privateContextPolicy: "deny_by_default" as const,
        privateContextKeys: [],
        mcpToolRefs: [],
        delegatesTo: [],
        peerRefs: [],
      },
    ],
  };

  const net = networks.create({
    ownerUserId: creator.id,
    slug: "paid-analyst",
    title: "Paid Analyst",
    description: "Metered execution",
    category: "analytics",
    visibility: "discoverable",
    pricingMode: "per_execution",
    priceMicrocredits: 10_000,
    draftDefinition: draft,
    draftHocon: "{}",
    draftLinks: null,
    validation: {
      valid: true,
      frontAgent: "analyst",
      agentCount: 1,
      edgeCount: 0,
      maxDetectedDepth: 0,
      issues: [],
      checksumSha256: "a".repeat(64),
    },
  });

  publishes.publishVersion({
    networkId: net.id,
    slug: net.slug,
    version: "1.0.0",
    visibility: "discoverable",
    pricingMode: "per_execution",
    hoconSource: "{}",
    resolvedNetwork: {
      max_steps: 10,
      max_iterations: 5,
      max_execution_seconds: 30,
      max_attempts: 1,
      tools: [{ name: "analyst", instructions: "Analyze.", tools: [] }],
    },
    manifestEntry: { slug: net.slug, version: "1.0.0" },
    linksJson: null,
    documentationMd: null,
    artifacts: [],
    checksumSha256: "a".repeat(64),
  });

  // 1. Unconfigured provider returns 503 explicitly — NEVER charges buyer!
  const unconf = await buildHostedApp({ db, env: { NODE_ENV: "test" } });
  const unavailableRes = await unconf.app.inject({
    method: "POST",
    url: "/v1/execute",
    headers: { authorization: `Bearer ${rawBuyerToken}` },
    payload: { networkSlug: "paid-analyst", input: "Summarize Q4", modelTier: "primary" },
  });
  assert.equal(unavailableRes.statusCode, 503);
  assert.equal(billing.getWallet(consumer.id)?.balanceMicrocredits, 100_000);

  // 2. Configured provider succeeds -> charges dynamic platform compute (cost+margin floor) + creator fee,
  //    keeps compute + 15% commission for platform, credits creator 85% of creator fee, refunds unused hold!
  const conf = await buildHostedApp({
    db,
    env: { NODE_ENV: "test", DEEPSEEK_API_KEY: "test-key", DEEPSEEK_BASE_URL: "https://api.deepseek.com" },
    fetchImpl: (async () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: "Q4 revenue grew 18%." } }],
          usage: { prompt_tokens: 120, completion_tokens: 40 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      )) as typeof fetch,
  });

  const okRes = await conf.app.inject({
    method: "POST",
    url: "/v1/execute",
    headers: { authorization: `Bearer ${rawBuyerToken}` },
    payload: { networkSlug: "paid-analyst", input: "Summarize Q4", modelTier: "primary" },
  });
  assert.equal(okRes.statusCode, 200);
  const okBody = okRes.json();
  assert.equal(okBody.output, "Q4 revenue grew 18%.");

  const breakdown = okBody.billing.breakdown;
  assert.equal(okBody.billing.creatorNetMicrocredits, 8_500);
  assert.equal(breakdown.creatorFeeMicrocredits, 10_000);
  assert.equal(breakdown.platformCommissionMicrocredits, 1_500);
  // Platform compute fee covers direct provider + infra cost with positive margin
  assert.ok(breakdown.platformComputeFeeMicrocredits >= 800);
  assert.ok(breakdown.estimatedProfitMicrocredits > 0);
  // Exact ledger invariant: platformFee + creatorNet === charged
  assert.equal(
    okBody.billing.platformFeeMicrocredits + okBody.billing.creatorNetMicrocredits,
    okBody.billing.chargedMicrocredits,
  );
  // Upfront worst-case hold was larger than actual small reply, so unused credits were refunded
  assert.ok(okBody.billing.reservedMicrocredits > okBody.billing.chargedMicrocredits);
  assert.equal(
    okBody.billing.refundedHoldMicrocredits,
    okBody.billing.reservedMicrocredits - okBody.billing.chargedMicrocredits,
  );

  const expectedBalAfterOk = 100_000 - okBody.billing.chargedMicrocredits;
  assert.equal(billing.getWallet(consumer.id)?.balanceMicrocredits, expectedBalAfterOk);
  assert.equal(billing.getWallet(consumer.id)?.reservedMicrocredits, 0);
  assert.equal(billing.getWallet(creator.id)?.balanceMicrocredits, 8_500);
  assert.equal(billing.listCreatorEarnings(creator.id).totals.netMicrocredits, 8_500);

  // 3. Upstream failure releases reservation cleanly (buyer balance unchanged!)
  const failing = await buildHostedApp({
    db,
    env: { NODE_ENV: "test", DEEPSEEK_API_KEY: "test-key", DEEPSEEK_BASE_URL: "https://api.deepseek.com" },
    fetchImpl: (async () => new Response("upstream down", { status: 500 })) as typeof fetch,
  });
  const failRes = await failing.app.inject({
    method: "POST",
    url: "/v1/execute",
    headers: { authorization: `Bearer ${rawBuyerToken}` },
    payload: { networkSlug: "paid-analyst", input: "Retry", modelTier: "primary" },
  });
  assert.equal(failRes.statusCode, 502);
  assert.equal(billing.getWallet(consumer.id)?.balanceMicrocredits, expectedBalAfterOk);
  assert.equal(billing.getWallet(consumer.id)?.reservedMicrocredits, 0);

  // 4. Dynamic model pricing: premium costs strictly more than primary, and BYOK costs strictly less than primary
  const premiumApp = await buildHostedApp({
    db,
    env: {
      NODE_ENV: "test",
      DEEPSEEK_API_KEY: "test-key",
      DEEPSEEK_BASE_URL: "https://api.deepseek.com",
      OSS_120B_API_KEY: "test-key-2",
      OSS_120B_BASE_URL: "https://openrouter.ai/api/v1",
    },
    fetchImpl: (async () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: "Detailed analysis." } }],
          usage: { prompt_tokens: 1_200, completion_tokens: 1_500 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      )) as typeof fetch,
  });

  // Top up so buyer covers premium max hold (with 10 MESH = $1.00 USD default rate)
  billing.creditTopup({
    userId: consumer.id,
    amountMicrocredits: 500_000,
    idempotencyKey: "seed_topup_2",
    referenceType: "test_seed",
    referenceId: "t2",
  });

  const bigPrimary = await premiumApp.app.inject({
    method: "POST",
    url: "/v1/execute",
    headers: { authorization: `Bearer ${rawBuyerToken}` },
    payload: { networkSlug: "paid-analyst", input: "Big task", modelTier: "primary" },
  });
  const bigPremium = await premiumApp.app.inject({
    method: "POST",
    url: "/v1/execute",
    headers: { authorization: `Bearer ${rawBuyerToken}` },
    payload: { networkSlug: "paid-analyst", input: "Big task", modelTier: "premium" },
  });
  const bigByok = await premiumApp.app.inject({
    method: "POST",
    url: "/v1/execute",
    headers: { authorization: `Bearer ${rawBuyerToken}` },
    payload: { networkSlug: "paid-analyst", input: "Big task", modelTier: "byok" },
  });
  assert.equal(bigPrimary.statusCode, 200);
  assert.equal(bigPremium.statusCode, 200);
  assert.equal(bigByok.statusCode, 400); // missing X-Byok-* headers

  const p1 = bigPrimary.json().billing.breakdown;
  const p2 = bigPremium.json().billing.breakdown;
  assert.ok(p2.platformComputeFeeMicrocredits > p1.platformComputeFeeMicrocredits);
  assert.ok(p1.platformComputeFeeMicrocredits > breakdown.platformComputeFeeMicrocredits);
  assert.ok(p1.complexityMultiplier > 1.0); // >800 input & >1000 output triggered complexity bump
  assert.ok(p2.estimatedProfitMicrocredits > 0);

  const byokOk = await premiumApp.app.inject({
    method: "POST",
    url: "/v1/execute",
    headers: {
      authorization: `Bearer ${rawBuyerToken}`,
      "x-byok-base-url": "https://api.deepseek.com",
      "x-byok-model-id": "deepseek-flash",
      "x-byok-api-key": "caller-key",
    },
    payload: { networkSlug: "paid-analyst", input: "Big task", modelTier: "byok" },
  });
  assert.equal(byokOk.statusCode, 200);
  const pByok = byokOk.json().billing.breakdown;
  assert.ok(pByok.platformComputeFeeMicrocredits < p1.platformComputeFeeMicrocredits);
  assert.equal(pByok.rawProviderCostMicrousd, 0);
  assert.ok(pByok.estimatedProfitMicrocredits > 0);

  // 5. Owner self-use: never pays themselves a creator fee (and logs no fake earnings),
  //    but ALWAYS covers platform compute/routing cost so the platform never runs at a loss.
  const rawCreatorToken = crypto.randomBytes(24).toString("base64url");
  sessions.create({
    userId: creator.id,
    tokenHash: crypto.createHash("sha256").update(rawCreatorToken).digest("hex"),
    ttlHours: 2,
    userAgent: "test",
    ipAddress: "127.0.0.1",
  });
  billing.creditTopup({
    userId: creator.id,
    amountMicrocredits: 100_000,
    idempotencyKey: "seed_creator_topup",
    referenceType: "test_seed",
    referenceId: "t3",
  });
  const earningsCountBefore = billing.listCreatorEarnings(creator.id).items.length;

  const ownerPrimary = await premiumApp.app.inject({
    method: "POST",
    url: "/v1/execute",
    headers: { authorization: `Bearer ${rawCreatorToken}` },
    payload: { networkSlug: "paid-analyst", input: "Owner self test", modelTier: "primary" },
  });
  assert.equal(ownerPrimary.statusCode, 200);
  const op = ownerPrimary.json().billing.breakdown;
  assert.equal(op.creatorFeeMicrocredits, 0);
  assert.equal(op.creatorNetMicrocredits, 0);
  assert.ok(op.platformComputeFeeMicrocredits > 0);
  assert.ok(op.estimatedProfitMicrocredits > 0);

  const ownerByok = await premiumApp.app.inject({
    method: "POST",
    url: "/v1/execute",
    headers: {
      authorization: `Bearer ${rawCreatorToken}`,
      "x-byok-base-url": "https://api.deepseek.com",
      "x-byok-model-id": "deepseek-flash",
      "x-byok-api-key": "owner-key",
    },
    payload: { networkSlug: "paid-analyst", input: "Owner BYOK test", modelTier: "byok" },
  });
  assert.equal(ownerByok.statusCode, 200);
  const ob = ownerByok.json().billing.breakdown;
  assert.equal(ob.creatorFeeMicrocredits, 0);
  assert.equal(ob.rawProviderCostMicrousd, 0);
  assert.ok(ob.platformComputeFeeMicrocredits > 0); // server routing cost still covered
  assert.equal(billing.listCreatorEarnings(creator.id).items.length, earningsCountBefore);

  // 6. Subscription-only network blocks non-subscribers with 402 SUBSCRIPTION_REQUIRED
  const subNet = networks.create({
    ownerUserId: creator.id,
    slug: "sub-only-agent",
    title: "Sub Only Agent",
    description: "Requires active subscription",
    category: "analytics",
    visibility: "discoverable",
    pricingMode: "subscription",
    priceMicrocredits: 0,
    draftDefinition: draft,
    draftHocon: "{}",
    draftLinks: null,
    validation: {
      valid: true,
      frontAgent: "analyst",
      agentCount: 1,
      edgeCount: 0,
      maxDetectedDepth: 0,
      issues: [],
      checksumSha256: "b".repeat(64),
    },
  });
  publishes.publishVersion({
    networkId: subNet.id,
    slug: subNet.slug,
    version: "1.0.0",
    visibility: "discoverable",
    pricingMode: "subscription",
    hoconSource: "{}",
    resolvedNetwork: {
      max_steps: 10,
      max_iterations: 5,
      max_execution_seconds: 30,
      max_attempts: 1,
      tools: [{ name: "analyst", instructions: "Analyze.", tools: [] }],
    },
    manifestEntry: { slug: subNet.slug, version: "1.0.0" },
    linksJson: null,
    documentationMd: null,
    artifacts: [],
    checksumSha256: "b".repeat(64),
  });
  const unsubRes = await premiumApp.app.inject({
    method: "POST",
    url: "/v1/execute",
    headers: { authorization: `Bearer ${rawBuyerToken}` },
    payload: { networkSlug: "sub-only-agent", input: "Try without sub", modelTier: "primary" },
  });
  assert.equal(unsubRes.statusCode, 402);
  assert.equal(unsubRes.json().error, "SUBSCRIPTION_REQUIRED");

  db.close();
});

test("Hosted runtime: multi-agent sub-delegation, hosted paid peer settlement, private ACL block, and external WWAW peer", async () => {
  const db = new AgentMeshDatabase(":memory:");
  db.migrate();
  const users = new UserRepository(db);
  const sessions = new SessionRepository(db);
  const networks = new NetworkRepository(db);
  const publishes = new PublishRepository(db);
  const billing = new BillingRepository(db);

  const creatorA = users.createWithWallet({
    email: "a@peer.test",
    displayName: "Creator A",
    role: "developer",
    passwordHash: "hash",
  });
  const creatorB = users.createWithWallet({
    email: "b@peer.test",
    displayName: "Creator B",
    role: "developer",
    passwordHash: "hash",
  });
  const buyer = users.createWithWallet({
    email: "buyer@peer.test",
    displayName: "Buyer",
    role: "consumer",
    passwordHash: "hash",
  });

  billing.creditTopup({
    userId: buyer.id,
    amountMicrocredits: 200_000,
    idempotencyKey: "peer_topup_1",
    referenceType: "test_seed",
    referenceId: "p1",
  });
  const rawBuyerToken = crypto.randomBytes(24).toString("base64url");
  sessions.create({
    userId: buyer.id,
    tokenHash: crypto.createHash("sha256").update(rawBuyerToken).digest("hex"),
    ttlHours: 2,
    userAgent: "test",
    ipAddress: "127.0.0.1",
  });

  const baseDraft = {
    frontAgent: "front",
    tags: [],
    license: "MIT",
    modelTier: "primary" as const,
    temperature: 0.2,
    maxTokens: 1024,
    maxSteps: 12,
    maxIterations: 6,
    maxDelegationDepth: 3,
    maxExecutionSeconds: 30,
    maxAttempts: 1,
    maxBudgetMicrocredits: 50_000,
    commonReplacements: {},
    privateContextPolicy: "deny_by_default" as const,
    peers: [],
    agents: [
      {
        name: "front",
        description: "Front",
        instructions: "Go",
        command: "Go",
        inputSchema: { type: "object" as const },
        modelTier: "primary" as const,
        timeoutSeconds: 30,
        maxInvocations: 4,
        privateContextPolicy: "deny_by_default" as const,
        privateContextKeys: [],
        mcpToolRefs: [],
        delegatesTo: [],
        peerRefs: [],
      },
    ],
  };

  // Creator B publishes a paid discoverable peer agent
  const peerB = networks.create({
    ownerUserId: creatorB.id,
    slug: "peer-research",
    title: "Peer Research",
    description: "Paid specialist",
    category: "research",
    visibility: "discoverable",
    pricingMode: "per_execution",
    priceMicrocredits: 5_000,
    draftDefinition: baseDraft,
    draftHocon: "{}",
    draftLinks: null,
    validation: {
      valid: true,
      frontAgent: "front",
      agentCount: 1,
      edgeCount: 0,
      maxDetectedDepth: 0,
      issues: [],
      checksumSha256: "c".repeat(64),
    },
  });
  publishes.publishVersion({
    networkId: peerB.id,
    slug: peerB.slug,
    version: "1.0.0",
    visibility: "discoverable",
    pricingMode: "per_execution",
    hoconSource: "{}",
    resolvedNetwork: {
      max_steps: 10,
      max_iterations: 5,
      max_execution_seconds: 30,
      max_attempts: 1,
      tools: [{ name: "researcher", instructions: "Return brief fact.", tools: [] }],
    },
    manifestEntry: { slug: peerB.slug, version: "1.0.0" },
    linksJson: null,
    documentationMd: null,
    artifacts: [],
    checksumSha256: "c".repeat(64),
  });

  // Creator A publishes a coordinator agent that calls internal sub-agent + Creator B peer + external WWAW peer
  const netA = networks.create({
    ownerUserId: creatorA.id,
    slug: "coordinator-a",
    title: "Coordinator A",
    description: "Multi-agent + peers",
    category: "ops",
    visibility: "discoverable",
    pricingMode: "per_execution",
    priceMicrocredits: 10_000,
    draftDefinition: baseDraft,
    draftHocon: "{}",
    draftLinks: null,
    validation: {
      valid: true,
      frontAgent: "front",
      agentCount: 2,
      edgeCount: 1,
      maxDetectedDepth: 1,
      issues: [],
      checksumSha256: "d".repeat(64),
    },
  });
  publishes.publishVersion({
    networkId: netA.id,
    slug: netA.slug,
    version: "1.0.0",
    visibility: "discoverable",
    pricingMode: "per_execution",
    hoconSource: "{}",
    resolvedNetwork: {
      max_steps: 16,
      max_iterations: 6,
      max_execution_seconds: 30,
      max_attempts: 1,
      tools: [
        { name: "front", instructions: "Coordinate.", tools: ["helper", "peer:b_research", "peer:ext_wwaw"] },
        { name: "helper", instructions: "Help.", tools: [] },
      ],
    },
    manifestEntry: { slug: netA.slug, version: "1.0.0" },
    linksJson: {
      spec_profile: "worldwide-agentic-web-mvp-0.3",
      network: netA.slug,
      peers: {
        b_research: {
          manifest_url: "http://127.0.0.1:4000/.well-known/agent-manifest.json",
          network_name: "peer-research",
          description: "Hosted peer B",
          requires_consent: false,
        },
        ext_wwaw: {
          manifest_url: "https://external-peer.test/.well-known/agent-manifest.json",
          network_name: "ext-helper",
          description: "External WWAW peer",
          requires_consent: true,
        },
      },
    },
    documentationMd: null,
    artifacts: [],
    checksumSha256: "d".repeat(64),
  });

  let callCount = 0;
  let extSawAuthHeader = false;
  const { app } = await buildHostedApp({
    db,
    env: { NODE_ENV: "test", DEEPSEEK_API_KEY: "secret-platform-key", DEEPSEEK_BASE_URL: "https://api.deepseek.com" },
    fetchImpl: (async (url, init) => {
      const u = typeof url === "string" ? url : url.toString();
      if (u === "https://external-peer.test/.well-known/agent-manifest.json") {
        const h = (init?.headers ?? {}) as Record<string, string>;
        if (h.Authorization || h.authorization) extSawAuthHeader = true;
        return new Response(
          JSON.stringify({
            spec_profile: "worldwide-agentic-web-mvp-0.3",
            site: { name: "External", origin: "https://external-peer.test" },
            generated_at: new Date().toISOString(),
            policies: {
              caller_controls_router: true,
              cross_origin_requires_consent: true,
              private_context_stripped: true,
            },
            allowed_peers: [],
            networks: [
              {
                name: "ext-helper",
                slug: "ext-helper",
                version: "1.0.0",
                front_agent: "ext_front",
                description: "External peer",
                network_url: "https://external-peer.test/networks/ext-helper.json",
                capabilities: ["ext_front"],
                execution_modes: ["browser_local"],
                tags: [],
                checksum_sha256: "e".repeat(64),
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (u === "https://external-peer.test/networks/ext-helper.json") {
        return new Response(
          JSON.stringify({
            tools: [{ name: "ext_front", instructions: "External answer.", tools: [] }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      callCount++;
      // Step 1: root front calls sub-agent + hosted peer B + external WWAW peer
      if (callCount === 1) {
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: null,
                  tool_calls: [
                    { id: "tc1", type: "function", function: { name: "agent__helper", arguments: '{"task":"sub"}' } },
                    { id: "tc2", type: "function", function: { name: "peer__b_research", arguments: '{"task":"peerB"}' } },
                    { id: "tc3", type: "function", function: { name: "peer__ext_wwaw", arguments: '{"task":"ext"}' } },
                  ],
                },
              },
            ],
            usage: { prompt_tokens: 100, completion_tokens: 30 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      // Sub-agent / peer responses
      if (callCount <= 4) {
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: `Hop ${callCount} done.` } }],
            usage: { prompt_tokens: 50, completion_tokens: 20 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      // Final synthesis by front
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: "All 3 delegations synthesized." } }],
          usage: { prompt_tokens: 140, completion_tokens: 25 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch,
  });

  const res = await app.inject({
    method: "POST",
    url: "/v1/execute",
    headers: { authorization: `Bearer ${rawBuyerToken}` },
    payload: { networkSlug: "coordinator-a", input: "Coordinate everything", modelTier: "primary" },
  });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.output, "All 3 delegations synthesized.");
  assert.equal(body.usage.toolCalls, 3);
  assert.equal(body.trace.length, 3);
  assert.equal(body.trace[0].type, "sub_agent");
  assert.equal(body.trace[1].type, "peer_hosted");
  assert.equal(body.trace[2].type, "peer_wwaw");
  assert.equal(extSawAuthHeader, false, "Platform API key must NEVER be sent to external WWAW peers.");
  // Summed tokens across all 5 LLM calls: (100+50*3+140)=390 in, (30+20*3+25)=115 out
  assert.equal(body.usage.inputTokens, 390);
  assert.equal(body.usage.outputTokens, 115);
  // BOTH Creator A (10,000 * 85% = 8,500) AND Creator B (5,000 * 85% = 4,250) got paid!
  assert.equal(billing.getWallet(creatorA.id)?.balanceMicrocredits, 8_500);
  assert.equal(billing.getWallet(creatorB.id)?.balanceMicrocredits, 4_250);
  assert.equal(body.billing.peerSettlements.length, 1);
  assert.equal(body.billing.peerSettlements[0].slug, "peer-research");

  db.close();
});

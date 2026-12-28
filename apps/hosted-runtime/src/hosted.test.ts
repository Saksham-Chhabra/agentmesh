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

  // Top up buyer wallet with 50,000 microcredits via backend ledger
  billing.creditTopup({
    userId: consumer.id,
    amountMicrocredits: 50_000,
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
  assert.equal(billing.getWallet(consumer.id)?.balanceMicrocredits, 50_000);

  // 2. Configured provider succeeds -> deducts 10,000, takes 15% fee (1,500), credits creator 8,500!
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
  assert.equal(okBody.billing.chargedMicrocredits, 10_000);
  assert.equal(okBody.billing.platformFeeMicrocredits, 1_500);
  assert.equal(okBody.billing.creatorNetMicrocredits, 8_500);

  assert.equal(billing.getWallet(consumer.id)?.balanceMicrocredits, 40_000);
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
  assert.equal(billing.getWallet(consumer.id)?.balanceMicrocredits, 40_000);
  assert.equal(billing.getWallet(consumer.id)?.reservedMicrocredits, 0);

  db.close();
});

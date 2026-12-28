import test from "node:test";
import assert from "node:assert/strict";
import {
  AgentManifestSchema,
  LinksManifestSchema,
  RegisterRequestSchema,
  ResolvedNetworkSchema,
  WWAW_SPEC_PROFILE,
  getFrontAgent,
  hasPermission,
} from "./index.js";

test("RegisterRequestSchema rejects self-registration as admin", () => {
  const res = RegisterRequestSchema.safeParse({
    email: "attacker@example.com",
    password: "StrongPassword123",
    displayName: "Attacker",
    role: "admin",
  });
  assert.equal(res.success, false);
});

test("RegisterRequestSchema accepts valid developer registration and normalizes email", () => {
  const res = RegisterRequestSchema.safeParse({
    email: "  Dev@Example.COM ",
    password: "StrongPassword123",
    displayName: "Ada Lovelace",
    role: "developer",
  });
  assert.equal(res.success, true);
  if (res.success) {
    assert.equal(res.data.email, "dev@example.com");
    assert.equal(res.data.role, "developer");
  }
});

test("ResolvedNetworkSchema enforces front_man and rejects embedded secrets", () => {
  const valid = ResolvedNetworkSchema.parse({
    metadata: { description: "Demo research network", tags: ["research"] },
    llm_config: { tier: "primary", temperature: 0.2 },
    tools: [
      {
        name: "coordinator",
        function: { description: "Front agent delegating research" },
        instructions: "Coordinate sub-agents.",
        tools: ["synthesizer"],
      },
      {
        name: "synthesizer",
        function: { description: "Summarizes findings" },
        instructions: "Return concise structured output.",
        tools: [],
      },
    ],
  });
  assert.equal(getFrontAgent(valid).name, "coordinator");

  const withSecret = ResolvedNetworkSchema.safeParse({
    tools: [
      {
        name: "leaky_agent",
        instructions: "Hi",
        api_key: "sk-live-secret-should-fail",
      },
    ],
  });
  assert.equal(withSecret.success, false);

  const duplicateNames = ResolvedNetworkSchema.safeParse({
    tools: [{ name: "dup" }, { name: "dup" }],
  });
  assert.equal(duplicateNames.success, false);
});

test("AgentManifestSchema and LinksManifestSchema validate WWAW MVP 0.3 payloads", () => {
  const manifest = AgentManifestSchema.parse({
    spec_profile: WWAW_SPEC_PROFILE,
    site: { name: "AgentMesh", origin: "https://agentmesh.example" },
    generated_at: new Date().toISOString(),
    policies: {
      caller_controls_router: true,
      cross_origin_requires_consent: true,
      private_context_stripped: true,
    },
    allowed_peers: [],
    networks: [],
  });
  assert.equal(manifest.spec_profile, WWAW_SPEC_PROFILE);

  const links = LinksManifestSchema.parse({
    network: "research-hub",
    peers: {
      weather: {
        manifest_url: "https://weather.example/.well-known/agent-manifest.json",
        network_name: "forecast",
        requires_consent: true,
      },
    },
  });
  assert.equal(links.peers.weather?.requires_consent, true);
});

test("RBAC permission checks isolate admin capabilities", () => {
  assert.equal(hasPermission("consumer", "admin:users"), false);
  assert.equal(hasPermission("consumer", "studio:write"), false);
  assert.equal(hasPermission("developer", "studio:write"), true);
  assert.equal(hasPermission("developer", "admin:users"), false);
  assert.equal(hasPermission("admin", "admin:users"), true);
});

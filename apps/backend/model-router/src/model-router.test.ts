import test from "node:test";
import assert from "node:assert/strict";
import { inspectModelProviders, ModelRouter, ProviderUnavailableError } from "./index.js";

test("inspectModelProviders reports explicit unavailable status when credentials are missing", () => {
  const providers = inspectModelProviders({});
  const primary = providers.find((p) => p.id === "deepseek-flash");
  const premium = providers.find((p) => p.id === "oss-120b");
  const byok = providers.find((p) => p.id === "byok");

  assert.equal(primary?.status, "unavailable");
  assert.equal(primary?.modelIdentifier, "deepseek-flash");
  assert.equal(premium?.status, "unavailable");
  assert.equal(premium?.modelIdentifier, "openai/gpt-oss-120b");
  assert.equal(byok?.status, "caller_supplied");
});

test("inspectModelProviders never leaks secret keys into returned descriptors", () => {
  const secretKey = "sk-super-secret-value-never-expose";
  const providers = inspectModelProviders({
    DEEPSEEK_API_KEY: secretKey,
    DEEPSEEK_BASE_URL: "https://api.deepseek.com",
    OSS_120B_API_KEY: secretKey,
    OSS_120B_BASE_URL: "https://openrouter.ai/api/v1",
    OSS_120B_PROVIDER_LABEL: "OpenRouter",
  });
  const serialized = JSON.stringify(providers);
  assert.equal(serialized.includes(secretKey), false);
  assert.equal(providers.find((p) => p.id === "deepseek-flash")?.status, "available");
  assert.equal(providers.find((p) => p.id === "oss-120b")?.status, "available");
});

test("ModelRouter enforces caller precedence and throws explicit ProviderUnavailableError", async () => {
  const router = new ModelRouter({});
  const resolved = router.resolveActiveTier("premium", "byok");
  assert.equal(resolved.id, "byok");

  await assert.rejects(
    () => router.complete({ tier: "primary", messages: [{ role: "user", content: "ping" }] }),
    (err) => err instanceof ProviderUnavailableError && err.code === "MODEL_PROVIDER_UNAVAILABLE",
  );
});

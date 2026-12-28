-- AgentMesh Schema v002 — Complete Spec Entities (SQLite runtime)
-- Adds remaining entities required by the System Requirements Specification:
-- creator_profiles, agents, agent_dependencies, published_artifacts,
-- marketplace_listings, network_permissions, mcp_integrations, model_providers,
-- user_inference_profiles, pricing_plans, subscriptions, token_usage_records,
-- creator_earnings. Plus Studio draft columns on networks.

CREATE TABLE IF NOT EXISTS creator_profiles (
  user_id TEXT PRIMARY KEY,
  handle TEXT NOT NULL COLLATE NOCASE UNIQUE,
  bio TEXT NOT NULL DEFAULT '',
  website_url TEXT,
  avatar_url TEXT,
  is_verified INTEGER NOT NULL DEFAULT 0 CHECK (is_verified IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS agents (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  display_name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  instructions TEXT NOT NULL DEFAULT '',
  command TEXT NOT NULL DEFAULT '',
  input_schema_json TEXT NOT NULL DEFAULT '{"type":"object","properties":{}}',
  output_schema_json TEXT,
  model_tier TEXT NOT NULL DEFAULT 'caller_default' CHECK (model_tier IN ('primary', 'premium', 'byok', 'caller_default')),
  temperature REAL CHECK (temperature IS NULL OR (temperature >= 0 AND temperature <= 2)),
  max_tokens INTEGER CHECK (max_tokens IS NULL OR (max_tokens > 0 AND max_tokens <= 128000)),
  timeout_seconds INTEGER NOT NULL DEFAULT 60 CHECK (timeout_seconds >= 5 AND timeout_seconds <= 600),
  max_invocations INTEGER NOT NULL DEFAULT 10 CHECK (max_invocations >= 1 AND max_invocations <= 100),
  private_context_policy TEXT NOT NULL DEFAULT 'deny_by_default' CHECK (private_context_policy IN ('deny_by_default', 'allowlist')),
  private_context_keys_json TEXT NOT NULL DEFAULT '[]',
  mcp_tool_refs_json TEXT NOT NULL DEFAULT '[]',
  sub_agent_refs_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (owner_user_id, name),
  FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_agents_owner ON agents(owner_user_id);

CREATE TABLE IF NOT EXISTS mcp_integrations (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  endpoint_url TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  auth_mode TEXT NOT NULL DEFAULT 'none' CHECK (auth_mode IN ('none', 'bearer_env', 'oauth', 'custom_header')),
  auth_env_ref TEXT,
  approved_tools_json TEXT NOT NULL DEFAULT '[]',
  requires_write_confirmation INTEGER NOT NULL DEFAULT 1 CHECK (requires_write_confirmation IN (0, 1)),
  user_consented INTEGER NOT NULL DEFAULT 0 CHECK (user_consented IN (0, 1)),
  status TEXT NOT NULL DEFAULT 'pending_approval' CHECK (status IN ('pending_approval', 'active', 'revoked')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (owner_user_id, name),
  FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Studio draft columns for networks (keeps Phase 1 columns intact)
ALTER TABLE networks ADD COLUMN draft_definition_json TEXT;
ALTER TABLE networks ADD COLUMN draft_hocon TEXT;
ALTER TABLE networks ADD COLUMN draft_links_json TEXT;
ALTER TABLE networks ADD COLUMN max_delegation_depth INTEGER NOT NULL DEFAULT 3;
ALTER TABLE networks ADD COLUMN max_execution_seconds INTEGER NOT NULL DEFAULT 120;
ALTER TABLE networks ADD COLUMN max_steps INTEGER NOT NULL DEFAULT 25;
ALTER TABLE networks ADD COLUMN max_budget_microcredits INTEGER NOT NULL DEFAULT 0;
ALTER TABLE networks ADD COLUMN last_validation_json TEXT;

CREATE TABLE IF NOT EXISTS agent_dependencies (
  id TEXT PRIMARY KEY,
  network_id TEXT NOT NULL,
  source_agent_name TEXT NOT NULL,
  target_type TEXT NOT NULL CHECK (target_type IN ('sub_agent', 'mcp_tool', 'peer_network')),
  target_ref TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (network_id, source_agent_name, target_type, target_ref),
  FOREIGN KEY (network_id) REFERENCES networks(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_agent_deps_network ON agent_dependencies(network_id);

CREATE TABLE IF NOT EXISTS published_artifacts (
  id TEXT PRIMARY KEY,
  network_id TEXT NOT NULL,
  version TEXT NOT NULL,
  artifact_type TEXT NOT NULL CHECK (artifact_type IN ('network_json', 'agent_manifest', 'links_json', 'documentation')),
  storage_key TEXT NOT NULL,
  public_url TEXT,
  visibility TEXT NOT NULL CHECK (visibility IN ('public', 'discoverable', 'private')),
  content_type TEXT NOT NULL,
  checksum_sha256 TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  UNIQUE (network_id, version, artifact_type),
  FOREIGN KEY (network_id) REFERENCES networks(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS marketplace_listings (
  network_id TEXT PRIMARY KEY,
  headline TEXT NOT NULL DEFAULT '',
  documentation_md TEXT NOT NULL DEFAULT '',
  examples_json TEXT NOT NULL DEFAULT '[]',
  capabilities_json TEXT NOT NULL DEFAULT '[]',
  model_requirements_json TEXT NOT NULL DEFAULT '[]',
  has_external_tools INTEGER NOT NULL DEFAULT 0 CHECK (has_external_tools IN (0, 1)),
  execution_badge TEXT NOT NULL DEFAULT 'browser_public' CHECK (execution_badge IN ('browser_public', 'hosted_paid', 'private_auth', 'hybrid')),
  featured INTEGER NOT NULL DEFAULT 0 CHECK (featured IN (0, 1)),
  updated_at TEXT NOT NULL,
  FOREIGN KEY (network_id) REFERENCES networks(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS network_permissions (
  id TEXT PRIMARY KEY,
  network_id TEXT NOT NULL,
  grantee_user_id TEXT NOT NULL,
  permission TEXT NOT NULL CHECK (permission IN ('read', 'execute', 'manage')),
  granted_by_user_id TEXT,
  expires_at TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (network_id, grantee_user_id, permission),
  FOREIGN KEY (network_id) REFERENCES networks(id) ON DELETE CASCADE,
  FOREIGN KEY (grantee_user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (granted_by_user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS model_providers (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  model_identifier TEXT NOT NULL,
  tier TEXT NOT NULL CHECK (tier IN ('primary', 'premium', 'byok')),
  base_url_env_key TEXT,
  api_key_env_key TEXT,
  input_cost_microusd_per_1k INTEGER NOT NULL DEFAULT 0,
  output_cost_microusd_per_1k INTEGER NOT NULL DEFAULT 0,
  is_enabled INTEGER NOT NULL DEFAULT 1 CHECK (is_enabled IN (0, 1)),
  updated_at TEXT NOT NULL
);

-- Stores non-secret BYOK profile metadata only. NEVER stores API keys in DB!
CREATE TABLE IF NOT EXISTS user_inference_profiles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  label TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('platform_primary', 'platform_premium', 'byok_browser_direct')),
  provider_base_url TEXT,
  model_identifier TEXT,
  is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS pricing_plans (
  id TEXT PRIMARY KEY,
  network_id TEXT NOT NULL,
  name TEXT NOT NULL,
  billing_mode TEXT NOT NULL CHECK (billing_mode IN ('free', 'per_invocation', 'usage_based', 'monthly_subscription')),
  base_price_microcredits INTEGER NOT NULL DEFAULT 0 CHECK (base_price_microcredits >= 0),
  per_1k_input_microcredits INTEGER NOT NULL DEFAULT 0 CHECK (per_1k_input_microcredits >= 0),
  per_1k_output_microcredits INTEGER NOT NULL DEFAULT 0 CHECK (per_1k_output_microcredits >= 0),
  tool_call_microcredits INTEGER NOT NULL DEFAULT 0 CHECK (tool_call_microcredits >= 0),
  monthly_allowance_invocations INTEGER,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  FOREIGN KEY (network_id) REFERENCES networks(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  pricing_plan_id TEXT NOT NULL,
  network_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'canceled', 'past_due', 'expired')),
  allowance_remaining INTEGER,
  current_period_start TEXT NOT NULL,
  current_period_end TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (pricing_plan_id) REFERENCES pricing_plans(id) ON DELETE RESTRICT,
  FOREIGN KEY (network_id) REFERENCES networks(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS token_usage_records (
  id TEXT PRIMARY KEY,
  execution_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  model_identifier TEXT NOT NULL,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  provider_cost_microusd INTEGER NOT NULL DEFAULT 0,
  charged_microcredits INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_token_usage_exec ON token_usage_records(execution_id);

CREATE TABLE IF NOT EXISTS creator_earnings (
  id TEXT PRIMARY KEY,
  creator_user_id TEXT NOT NULL,
  network_id TEXT NOT NULL,
  execution_id TEXT NOT NULL UNIQUE,
  gross_microcredits INTEGER NOT NULL CHECK (gross_microcredits >= 0),
  platform_fee_microcredits INTEGER NOT NULL CHECK (platform_fee_microcredits >= 0),
  net_microcredits INTEGER NOT NULL CHECK (net_microcredits >= 0),
  status TEXT NOT NULL CHECK (status IN ('accrued', 'settled', 'reversed')),
  created_at TEXT NOT NULL,
  FOREIGN KEY (creator_user_id) REFERENCES users(id) ON DELETE RESTRICT,
  FOREIGN KEY (network_id) REFERENCES networks(id) ON DELETE RESTRICT
);

-- Platform-configurable economic parameters (admin managed)
CREATE TABLE IF NOT EXISTS platform_settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_by_user_id TEXT,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON DELETE SET NULL
);

INSERT OR IGNORE INTO platform_settings (key, value_json, updated_at) VALUES
  ('platform_commission_bps', '1500', datetime('now')),
  ('microcredits_per_usd', '10000000', datetime('now'));

INSERT OR IGNORE INTO model_providers (id, display_name, model_identifier, tier, base_url_env_key, api_key_env_key, is_enabled, updated_at) VALUES
  ('deepseek-flash', 'DeepSeek Flash V4', 'deepseek-flash', 'primary', 'DEEPSEEK_BASE_URL', 'DEEPSEEK_API_KEY', 1, datetime('now')),
  ('oss-120b', 'OpenAI OSS 120B', 'openai/gpt-oss-120b', 'premium', 'OSS_120B_BASE_URL', 'OSS_120B_API_KEY', 1, datetime('now')),
  ('byok', 'Bring Your Own Key', 'caller-defined', 'byok', NULL, NULL, 1, datetime('now'));

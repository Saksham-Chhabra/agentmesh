-- AgentMesh Schema v002 — Complete Spec Entities (PostgreSQL Production DDL)
-- Matches packages/db/migrations/002_spec_entities.sql semantics.

CREATE TABLE IF NOT EXISTS creator_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  handle CITEXT NOT NULL UNIQUE,
  bio TEXT NOT NULL DEFAULT '',
  website_url TEXT,
  avatar_url TEXT,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS agents (
  id UUID PRIMARY KEY,
  owner_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  display_name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  instructions TEXT NOT NULL DEFAULT '',
  command TEXT NOT NULL DEFAULT '',
  input_schema_json JSONB NOT NULL DEFAULT '{"type":"object","properties":{}}'::jsonb,
  output_schema_json JSONB,
  model_tier TEXT NOT NULL DEFAULT 'caller_default' CHECK (model_tier IN ('primary', 'premium', 'byok', 'caller_default')),
  temperature DOUBLE PRECISION CHECK (temperature IS NULL OR (temperature >= 0 AND temperature <= 2)),
  max_tokens INTEGER CHECK (max_tokens IS NULL OR (max_tokens > 0 AND max_tokens <= 128000)),
  timeout_seconds INTEGER NOT NULL DEFAULT 60 CHECK (timeout_seconds >= 5 AND timeout_seconds <= 600),
  max_invocations INTEGER NOT NULL DEFAULT 10 CHECK (max_invocations >= 1 AND max_invocations <= 100),
  private_context_policy TEXT NOT NULL DEFAULT 'deny_by_default' CHECK (private_context_policy IN ('deny_by_default', 'allowlist')),
  private_context_keys_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  mcp_tool_refs_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  sub_agent_refs_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (owner_user_id, name)
);

CREATE TABLE IF NOT EXISTS mcp_integrations (
  id UUID PRIMARY KEY,
  owner_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  endpoint_url TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  auth_mode TEXT NOT NULL DEFAULT 'none' CHECK (auth_mode IN ('none', 'bearer_env', 'oauth', 'custom_header')),
  auth_env_ref TEXT,
  approved_tools_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  requires_write_confirmation BOOLEAN NOT NULL DEFAULT TRUE,
  user_consented BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'pending_approval' CHECK (status IN ('pending_approval', 'active', 'revoked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (owner_user_id, name)
);

ALTER TABLE networks
  ADD COLUMN IF NOT EXISTS draft_definition_json JSONB,
  ADD COLUMN IF NOT EXISTS draft_hocon TEXT,
  ADD COLUMN IF NOT EXISTS draft_links_json JSONB,
  ADD COLUMN IF NOT EXISTS max_delegation_depth INTEGER NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS max_execution_seconds INTEGER NOT NULL DEFAULT 120,
  ADD COLUMN IF NOT EXISTS max_steps INTEGER NOT NULL DEFAULT 25,
  ADD COLUMN IF NOT EXISTS max_budget_microcredits BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_validation_json JSONB;

CREATE TABLE IF NOT EXISTS agent_dependencies (
  id UUID PRIMARY KEY,
  network_id UUID NOT NULL REFERENCES networks(id) ON DELETE CASCADE,
  source_agent_name TEXT NOT NULL,
  target_type TEXT NOT NULL CHECK (target_type IN ('sub_agent', 'mcp_tool', 'peer_network')),
  target_ref TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (network_id, source_agent_name, target_type, target_ref)
);

CREATE TABLE IF NOT EXISTS published_artifacts (
  id UUID PRIMARY KEY,
  network_id UUID NOT NULL REFERENCES networks(id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  artifact_type TEXT NOT NULL CHECK (artifact_type IN ('network_json', 'agent_manifest', 'links_json', 'documentation')),
  storage_key TEXT NOT NULL,
  public_url TEXT,
  visibility TEXT NOT NULL CHECK (visibility IN ('public', 'discoverable', 'private')),
  content_type TEXT NOT NULL,
  checksum_sha256 CHAR(64) NOT NULL,
  size_bytes BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (network_id, version, artifact_type)
);

CREATE TABLE IF NOT EXISTS marketplace_listings (
  network_id UUID PRIMARY KEY REFERENCES networks(id) ON DELETE CASCADE,
  headline TEXT NOT NULL DEFAULT '',
  documentation_md TEXT NOT NULL DEFAULT '',
  examples_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  capabilities_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  model_requirements_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  has_external_tools BOOLEAN NOT NULL DEFAULT FALSE,
  execution_badge TEXT NOT NULL DEFAULT 'browser_public' CHECK (execution_badge IN ('browser_public', 'hosted_paid', 'private_auth', 'hybrid')),
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS network_permissions (
  id UUID PRIMARY KEY,
  network_id UUID NOT NULL REFERENCES networks(id) ON DELETE CASCADE,
  grantee_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  permission TEXT NOT NULL CHECK (permission IN ('read', 'execute', 'manage')),
  granted_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (network_id, grantee_user_id, permission)
);

CREATE TABLE IF NOT EXISTS model_providers (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  model_identifier TEXT NOT NULL,
  tier TEXT NOT NULL CHECK (tier IN ('primary', 'premium', 'byok')),
  base_url_env_key TEXT,
  api_key_env_key TEXT,
  input_cost_microusd_per_1k BIGINT NOT NULL DEFAULT 0,
  output_cost_microusd_per_1k BIGINT NOT NULL DEFAULT 0,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_inference_profiles (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('platform_primary', 'platform_premium', 'byok_browser_direct')),
  provider_base_url TEXT,
  model_identifier TEXT,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pricing_plans (
  id UUID PRIMARY KEY,
  network_id UUID NOT NULL REFERENCES networks(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  billing_mode TEXT NOT NULL CHECK (billing_mode IN ('free', 'per_invocation', 'usage_based', 'monthly_subscription')),
  base_price_microcredits BIGINT NOT NULL DEFAULT 0 CHECK (base_price_microcredits >= 0),
  per_1k_input_microcredits BIGINT NOT NULL DEFAULT 0 CHECK (per_1k_input_microcredits >= 0),
  per_1k_output_microcredits BIGINT NOT NULL DEFAULT 0 CHECK (per_1k_output_microcredits >= 0),
  tool_call_microcredits BIGINT NOT NULL DEFAULT 0 CHECK (tool_call_microcredits >= 0),
  monthly_allowance_invocations INTEGER,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pricing_plan_id UUID NOT NULL REFERENCES pricing_plans(id) ON DELETE RESTRICT,
  network_id UUID NOT NULL REFERENCES networks(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('active', 'canceled', 'past_due', 'expired')),
  allowance_remaining INTEGER,
  current_period_start TIMESTAMPTZ NOT NULL,
  current_period_end TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS token_usage_records (
  id UUID PRIMARY KEY,
  execution_id UUID NOT NULL,
  provider_id TEXT NOT NULL,
  model_identifier TEXT NOT NULL,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  provider_cost_microusd BIGINT NOT NULL DEFAULT 0,
  charged_microcredits BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS creator_earnings (
  id UUID PRIMARY KEY,
  creator_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  network_id UUID NOT NULL REFERENCES networks(id) ON DELETE RESTRICT,
  execution_id UUID NOT NULL UNIQUE,
  gross_microcredits BIGINT NOT NULL CHECK (gross_microcredits >= 0),
  platform_fee_microcredits BIGINT NOT NULL CHECK (platform_fee_microcredits >= 0),
  net_microcredits BIGINT NOT NULL CHECK (net_microcredits >= 0),
  status TEXT NOT NULL CHECK (status IN ('accrued', 'settled', 'reversed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS platform_settings (
  key TEXT PRIMARY KEY,
  value_json JSONB NOT NULL,
  updated_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

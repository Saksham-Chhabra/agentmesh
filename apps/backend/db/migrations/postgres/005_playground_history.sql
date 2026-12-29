-- AgentMesh Schema v005 (PostgreSQL production DDL)
-- Account-scoped Playground chat threads and messages (no secrets/API keys stored).

CREATE TABLE IF NOT EXISTS playground_threads (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('browser', 'hosted')),
  network_slug TEXT NOT NULL DEFAULT '',
  manifest_url TEXT NOT NULL DEFAULT '',
  model_id TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_playground_threads_user_updated
  ON playground_threads(user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS playground_messages (
  id UUID PRIMARY KEY,
  thread_id UUID NOT NULL REFERENCES playground_threads(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  model_id TEXT,
  charged_microcredits BIGINT,
  covered_by_subscription BOOLEAN NOT NULL DEFAULT FALSE,
  seq INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_playground_messages_thread_seq
  ON playground_messages(thread_id, seq ASC);

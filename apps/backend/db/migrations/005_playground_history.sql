-- AgentMesh Schema v005 (SQLite runtime — matches postgres/005_playground_history.sql)
-- Account-scoped Playground chat threads and messages (no secrets/API keys stored).

CREATE TABLE IF NOT EXISTS playground_threads (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('browser', 'hosted')),
  network_slug TEXT NOT NULL DEFAULT '',
  manifest_url TEXT NOT NULL DEFAULT '',
  model_id TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_playground_threads_user_updated
  ON playground_threads(user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS playground_messages (
  id TEXT PRIMARY KEY,
  thread_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  model_id TEXT,
  charged_microcredits INTEGER,
  covered_by_subscription INTEGER NOT NULL DEFAULT 0,
  seq INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (thread_id) REFERENCES playground_threads(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_playground_messages_thread_seq
  ON playground_messages(thread_id, seq ASC);

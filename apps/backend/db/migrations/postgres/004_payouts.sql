-- AgentMesh Schema v004 (PostgreSQL production DDL)
-- Adds creator payout requests and settlement audit tracking.

CREATE TABLE IF NOT EXISTS creator_payouts (
  id UUID PRIMARY KEY,
  creator_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  amount_microcredits BIGINT NOT NULL CHECK (amount_microcredits > 0),
  amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0),
  currency TEXT NOT NULL DEFAULT 'usd',
  payout_method TEXT NOT NULL CHECK (payout_method IN ('stripe_connect', 'bank_wire', 'manual')),
  destination_label TEXT NOT NULL,
  stripe_transfer_id TEXT,
  status TEXT NOT NULL CHECK (status IN ('requested', 'approved', 'paid', 'rejected')),
  notes TEXT NOT NULL DEFAULT '',
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ,
  processed_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_creator_payouts_creator ON creator_payouts(creator_user_id, requested_at DESC);
CREATE INDEX IF NOT EXISTS idx_creator_payouts_status ON creator_payouts(status, requested_at DESC);

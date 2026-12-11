ALTER TABLE subscriptions ADD COLUMN paid BOOLEAN NOT NULL DEFAULT TRUE;

CREATE INDEX idx_subscriptions_unpaid ON subscriptions (deleted_at, paid) WHERE deleted_at IS NULL AND paid = FALSE;

ALTER TABLE users ADD COLUMN IF NOT EXISTS anonymized_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_users_pending_anonymization
    ON users (gym_id, deleted_at)
    WHERE deleted_at IS NOT NULL AND anonymized_at IS NULL;

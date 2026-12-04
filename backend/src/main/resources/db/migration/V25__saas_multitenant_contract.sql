-- ============================================================================
-- V25: Multi-Tenant SaaS Contract (NOT NULL, tenant-scoped UNIQUE, indexes)
-- ============================================================================

-- 1. Enforce NOT NULL and UNIQUE on gyms.slug / custom_domain
ALTER TABLE gyms ALTER COLUMN slug SET NOT NULL;
ALTER TABLE gyms ADD CONSTRAINT uq_gyms_slug UNIQUE (slug);
ALTER TABLE gyms ADD CONSTRAINT uq_gyms_custom_domain UNIQUE (custom_domain);

-- 2. Trigger to auto-populate child gym_id from users.gym_id when omitted
CREATE OR REPLACE FUNCTION fn_sync_child_gym_id()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.gym_id IS NULL AND NEW.user_id IS NOT NULL THEN
        SELECT gym_id INTO NEW.gym_id FROM users WHERE id = NEW.user_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_subscriptions_gym_id BEFORE INSERT ON subscriptions FOR EACH ROW EXECUTE FUNCTION fn_sync_child_gym_id();
CREATE TRIGGER trg_medical_certificates_gym_id BEFORE INSERT ON medical_certificates FOR EACH ROW EXECUTE FUNCTION fn_sync_child_gym_id();
CREATE TRIGGER trg_vouchers_gym_id BEFORE INSERT ON vouchers FOR EACH ROW EXECUTE FUNCTION fn_sync_child_gym_id();
CREATE TRIGGER trg_user_documents_gym_id BEFORE INSERT ON user_documents FOR EACH ROW EXECUTE FUNCTION fn_sync_child_gym_id();
CREATE TRIGGER trg_dossier_notes_gym_id BEFORE INSERT ON client_dossier_notes FOR EACH ROW EXECUTE FUNCTION fn_sync_child_gym_id();
CREATE TRIGGER trg_dossier_progress_gym_id BEFORE INSERT ON client_dossier_progress FOR EACH ROW EXECUTE FUNCTION fn_sync_child_gym_id();
CREATE TRIGGER trg_dossier_documents_gym_id BEFORE INSERT ON client_dossier_documents FOR EACH ROW EXECUTE FUNCTION fn_sync_child_gym_id();
CREATE TRIGGER trg_dossier_fields_gym_id BEFORE INSERT ON client_dossier_fields FOR EACH ROW EXECUTE FUNCTION fn_sync_child_gym_id();
CREATE TRIGGER trg_dossier_profiles_gym_id BEFORE INSERT ON client_dossier_profiles FOR EACH ROW EXECUTE FUNCTION fn_sync_child_gym_id();
CREATE TRIGGER trg_dossier_programs_gym_id BEFORE INSERT ON client_dossier_programs FOR EACH ROW EXECUTE FUNCTION fn_sync_child_gym_id();

-- 3. Enforce NOT NULL on backfilled child gym_id columns
ALTER TABLE subscriptions ALTER COLUMN gym_id SET NOT NULL;
ALTER TABLE medical_certificates ALTER COLUMN gym_id SET NOT NULL;
ALTER TABLE vouchers ALTER COLUMN gym_id SET NOT NULL;
ALTER TABLE user_documents ALTER COLUMN gym_id SET NOT NULL;
ALTER TABLE client_dossier_notes ALTER COLUMN gym_id SET NOT NULL;
ALTER TABLE client_dossier_progress ALTER COLUMN gym_id SET NOT NULL;
ALTER TABLE client_dossier_documents ALTER COLUMN gym_id SET NOT NULL;
ALTER TABLE client_dossier_fields ALTER COLUMN gym_id SET NOT NULL;
ALTER TABLE client_dossier_profiles ALTER COLUMN gym_id SET NOT NULL;
ALTER TABLE client_dossier_programs ALTER COLUMN gym_id SET NOT NULL;

-- 4. Fix email_notification_logs FKs and tenant-scoped unique constraint
DELETE FROM email_notification_logs enl
WHERE NOT EXISTS (SELECT 1 FROM gyms g WHERE g.id = enl.gym_id)
   OR (enl.user_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = enl.user_id));

ALTER TABLE email_notification_logs
    ADD CONSTRAINT fk_email_notif_gym FOREIGN KEY (gym_id) REFERENCES gyms(id) ON DELETE CASCADE,
    ADD CONSTRAINT fk_email_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE email_notification_logs DROP CONSTRAINT IF EXISTS uk_email_notification_target;
ALTER TABLE email_notification_logs
    ADD CONSTRAINT uk_email_notification_target UNIQUE (gym_id, notification_type, target_type, target_id, days_before);

-- 5. Replace global UNIQUE on users.client_code and nfc_tags.tag_uid with tenant-scoped UNIQUE
DROP INDEX IF EXISTS idx_users_client_code;
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_client_code_key;
ALTER TABLE users ADD CONSTRAINT uq_users_gym_client_code UNIQUE (gym_id, client_code);

ALTER TABLE nfc_tags DROP CONSTRAINT IF EXISTS nfc_tags_tag_uid_key;
ALTER TABLE nfc_tags ADD CONSTRAINT uq_nfc_tags_gym_uid UNIQUE (gym_id, tag_uid);

-- 6. Composite tenant-scoped indexes
CREATE INDEX IF NOT EXISTS idx_staff_users_gym_active ON staff_users(gym_id) WHERE active = true;
CREATE INDEX IF NOT EXISTS idx_users_gym_active ON users(gym_id, active) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_users_gym_name ON users(gym_id, LOWER(last_name), LOWER(first_name)) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_users_gym_email ON users(gym_id, LOWER(email)) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_nfc_tags_gym_uid_active ON nfc_tags(gym_id, tag_uid) WHERE active = true;
CREATE INDEX IF NOT EXISTS idx_nfc_tags_gym_user ON nfc_tags(gym_id, user_id);
CREATE INDEX IF NOT EXISTS idx_sub_types_gym_active ON subscription_types(gym_id) WHERE active = true;
CREATE INDEX IF NOT EXISTS idx_subscriptions_gym_end ON subscriptions(gym_id, end_date) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_subscriptions_gym_user ON subscriptions(gym_id, user_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_payments_gym_date_active ON payments(gym_id, payment_date DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_payments_user_id ON payments(user_id);
CREATE INDEX IF NOT EXISTS idx_receipts_gym_issue_active ON receipts(gym_id, issue_date DESC, receipt_number DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_certs_gym_user ON medical_certificates(gym_id, user_id);
CREATE INDEX IF NOT EXISTS idx_vouchers_gym_user ON vouchers(gym_id, user_id);
CREATE INDEX IF NOT EXISTS idx_staff_memberships_user ON staff_gym_memberships(staff_user_id) WHERE active = true;
CREATE INDEX IF NOT EXISTS idx_staff_memberships_gym ON staff_gym_memberships(gym_id) WHERE active = true;
CREATE INDEX IF NOT EXISTS idx_gym_devices_gym ON gym_devices(gym_id) WHERE active = true;

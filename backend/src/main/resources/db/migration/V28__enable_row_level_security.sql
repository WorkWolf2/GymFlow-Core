-- ============================================================================
-- V28: Enable PostgreSQL Row-Level Security (RLS) for tenant isolation
-- ============================================================================
-- Uses session GUCs:
--   - app.current_gym_id  (UUID string of the active tenant)
--   - app.platform_scope  ('true' for platform admin / cross-tenant jobs)
--
-- Table owner (e.g. gymsaas / Flyway / pg_dump) bypasses RLS because
-- FORCE ROW LEVEL SECURITY is intentionally NOT enabled.
-- Application runtime role (gymflow_app) has NOBYPASSRLS and is subject to RLS.
-- ============================================================================

-- 1. Create non-owner, NOBYPASSRLS application role idempotently
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'gymflow_app') THEN
        CREATE ROLE gymflow_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
    END IF;
END
$$;

-- 2. Grant schema, table, and sequence privileges to gymflow_app
GRANT USAGE ON SCHEMA public TO gymflow_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO gymflow_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO gymflow_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO gymflow_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO gymflow_app;

-- 3. Direct gym_id tenant-scoped tables (ENABLE ROW LEVEL SECURITY only, NOT FORCE)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_users ON users
    AS PERMISSIVE FOR ALL
    USING (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    )
    WITH CHECK (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    );

ALTER TABLE nfc_tags ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_nfc_tags ON nfc_tags
    AS PERMISSIVE FOR ALL
    USING (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    )
    WITH CHECK (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    );

ALTER TABLE subscription_types ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_subscription_types ON subscription_types
    AS PERMISSIVE FOR ALL
    USING (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    )
    WITH CHECK (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    );

ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_payments ON payments
    AS PERMISSIVE FOR ALL
    USING (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    )
    WITH CHECK (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    );

ALTER TABLE accesses ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_accesses ON accesses
    AS PERMISSIVE FOR ALL
    USING (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    )
    WITH CHECK (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    );

ALTER TABLE receipts ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_receipts ON receipts
    AS PERMISSIVE FOR ALL
    USING (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    )
    WITH CHECK (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    );

ALTER TABLE reservations ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_reservations ON reservations
    AS PERMISSIVE FOR ALL
    USING (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    )
    WITH CHECK (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    );

ALTER TABLE email_notification_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_email_notification_logs ON email_notification_logs
    AS PERMISSIVE FOR ALL
    USING (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    )
    WITH CHECK (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    );

ALTER TABLE course_types ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_course_types ON course_types
    AS PERMISSIVE FOR ALL
    USING (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    )
    WITH CHECK (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    );

ALTER TABLE courses ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_courses ON courses
    AS PERMISSIVE FOR ALL
    USING (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    )
    WITH CHECK (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    );

ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_subscriptions ON subscriptions
    AS PERMISSIVE FOR ALL
    USING (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    )
    WITH CHECK (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    );

ALTER TABLE medical_certificates ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_medical_certificates ON medical_certificates
    AS PERMISSIVE FOR ALL
    USING (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    )
    WITH CHECK (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    );

ALTER TABLE vouchers ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_vouchers ON vouchers
    AS PERMISSIVE FOR ALL
    USING (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    )
    WITH CHECK (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    );

ALTER TABLE client_dossier_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_client_dossier_profiles ON client_dossier_profiles
    AS PERMISSIVE FOR ALL
    USING (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    )
    WITH CHECK (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    );

ALTER TABLE client_dossier_progress ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_client_dossier_progress ON client_dossier_progress
    AS PERMISSIVE FOR ALL
    USING (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    )
    WITH CHECK (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    );

ALTER TABLE client_dossier_programs ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_client_dossier_programs ON client_dossier_programs
    AS PERMISSIVE FOR ALL
    USING (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    )
    WITH CHECK (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    );

ALTER TABLE client_dossier_notes ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_client_dossier_notes ON client_dossier_notes
    AS PERMISSIVE FOR ALL
    USING (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    )
    WITH CHECK (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    );

ALTER TABLE client_dossier_fields ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_client_dossier_fields ON client_dossier_fields
    AS PERMISSIVE FOR ALL
    USING (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    )
    WITH CHECK (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    );

ALTER TABLE client_dossier_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_client_dossier_documents ON client_dossier_documents
    AS PERMISSIVE FOR ALL
    USING (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    )
    WITH CHECK (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    );

-- 4. audit_logs (nullable gym_id: platform-level rows have gym_id IS NULL)
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_audit_logs ON audit_logs
    AS PERMISSIVE FOR ALL
    USING (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    )
    WITH CHECK (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    );

-- 5. roles (system roles have gym_id IS NULL and are readable by all; writes require matching gym_id or platform scope)
ALTER TABLE roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_roles_select ON roles
    AS PERMISSIVE FOR SELECT
    USING (
        gym_id IS NULL
        OR current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    );

CREATE POLICY tenant_isolation_roles_insert ON roles
    AS PERMISSIVE FOR INSERT
    WITH CHECK (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    );

CREATE POLICY tenant_isolation_roles_update ON roles
    AS PERMISSIVE FOR UPDATE
    USING (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    )
    WITH CHECK (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    );

CREATE POLICY tenant_isolation_roles_delete ON roles
    AS PERMISSIVE FOR DELETE
    USING (
        current_setting('app.platform_scope', true) = 'true'
        OR gym_id = NULLIF(current_setting('app.current_gym_id', true), '')::uuid
    );

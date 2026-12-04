-- ============================================================================
-- V23: Multi-Tenant SaaS Expand (backward-compatible)
-- ============================================================================

-- 1. Extend gyms with slug, status, custom_domain, country, timezone
ALTER TABLE gyms
    ADD COLUMN IF NOT EXISTS slug VARCHAR(63),
    ADD COLUMN IF NOT EXISTS status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
    ADD COLUMN IF NOT EXISTS custom_domain VARCHAR(255),
    ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS country VARCHAR(2) NOT NULL DEFAULT 'IT',
    ADD COLUMN IF NOT EXISTS timezone VARCHAR(50) NOT NULL DEFAULT 'Europe/Rome';

-- 2. Extend permissions with scope (TENANT vs PLATFORM)
ALTER TABLE permissions
    ADD COLUMN IF NOT EXISTS scope VARCHAR(20) NOT NULL DEFAULT 'TENANT';

-- 3. Extend staff_users with token_version for global session invalidation
ALTER TABLE staff_users
    ADD COLUMN IF NOT EXISTS token_version BIGINT NOT NULL DEFAULT 0;

-- 4. Add nullable gym_id to child tables currently scoped only via user_id
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS gym_id UUID REFERENCES gyms(id) ON DELETE CASCADE;
ALTER TABLE medical_certificates ADD COLUMN IF NOT EXISTS gym_id UUID REFERENCES gyms(id) ON DELETE CASCADE;
ALTER TABLE vouchers ADD COLUMN IF NOT EXISTS gym_id UUID REFERENCES gyms(id) ON DELETE CASCADE;
ALTER TABLE user_documents ADD COLUMN IF NOT EXISTS gym_id UUID REFERENCES gyms(id) ON DELETE CASCADE;
ALTER TABLE client_dossier_notes ADD COLUMN IF NOT EXISTS gym_id UUID REFERENCES gyms(id) ON DELETE CASCADE;
ALTER TABLE client_dossier_progress ADD COLUMN IF NOT EXISTS gym_id UUID REFERENCES gyms(id) ON DELETE CASCADE;
ALTER TABLE client_dossier_documents ADD COLUMN IF NOT EXISTS gym_id UUID REFERENCES gyms(id) ON DELETE CASCADE;
ALTER TABLE client_dossier_fields ADD COLUMN IF NOT EXISTS gym_id UUID REFERENCES gyms(id) ON DELETE CASCADE;
ALTER TABLE client_dossier_profiles ADD COLUMN IF NOT EXISTS gym_id UUID REFERENCES gyms(id) ON DELETE CASCADE;
ALTER TABLE client_dossier_programs ADD COLUMN IF NOT EXISTS gym_id UUID REFERENCES gyms(id) ON DELETE CASCADE;

-- 5. Fix missing ON DELETE CASCADE / SET NULL on child FKs so tenant deletion never deadlocks
ALTER TABLE vouchers DROP CONSTRAINT IF EXISTS vouchers_user_id_fkey;
ALTER TABLE vouchers ADD CONSTRAINT vouchers_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE client_dossier_notes DROP CONSTRAINT IF EXISTS fk_dossier_note_user;
ALTER TABLE client_dossier_notes ADD CONSTRAINT fk_dossier_note_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE client_dossier_notes DROP CONSTRAINT IF EXISTS fk_dossier_note_author;
ALTER TABLE client_dossier_notes ADD CONSTRAINT fk_dossier_note_author
    FOREIGN KEY (author_id) REFERENCES staff_users(id) ON DELETE SET NULL;

ALTER TABLE client_dossier_progress DROP CONSTRAINT IF EXISTS fk_dossier_progress_user;
ALTER TABLE client_dossier_progress ADD CONSTRAINT fk_dossier_progress_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE client_dossier_documents DROP CONSTRAINT IF EXISTS fk_dossier_document_user;
ALTER TABLE client_dossier_documents ADD CONSTRAINT fk_dossier_document_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE client_dossier_fields DROP CONSTRAINT IF EXISTS fk_dossier_field_user;
ALTER TABLE client_dossier_fields ADD CONSTRAINT fk_dossier_field_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE subscriptions DROP CONSTRAINT IF EXISTS subscriptions_subscription_type_id_fkey;
ALTER TABLE subscriptions ADD CONSTRAINT subscriptions_subscription_type_id_fkey
    FOREIGN KEY (subscription_type_id) REFERENCES subscription_types(id) ON DELETE RESTRICT;

-- 6. New SaaS platform & multi-tenant tables
CREATE TABLE IF NOT EXISTS platform_admins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(150) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(150) NOT NULL,
    role VARCHAR(30) NOT NULL DEFAULT 'SUPERADMIN',
    active BOOLEAN NOT NULL DEFAULT true,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS staff_gym_memberships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    staff_user_id UUID NOT NULL REFERENCES staff_users(id) ON DELETE CASCADE,
    gym_id UUID NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    role_id BIGINT NOT NULL REFERENCES roles(id),
    active BOOLEAN NOT NULL DEFAULT true,
    is_default BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_staff_gym_membership UNIQUE (staff_user_id, gym_id)
);

CREATE TABLE IF NOT EXISTS gym_devices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    gym_id UUID NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    device_name VARCHAR(100) NOT NULL,
    device_type VARCHAR(30) NOT NULL DEFAULT 'BRIDGE_WS',
    api_key_hash VARCHAR(255) NOT NULL UNIQUE,
    api_key_prefix VARCHAR(16),
    last_seen_at TIMESTAMPTZ,
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS gym_counters (
    gym_id UUID NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    counter_key VARCHAR(50) NOT NULL,
    last_value BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (gym_id, counter_key)
);

CREATE TABLE IF NOT EXISTS tenant_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    monthly_price NUMERIC(10, 2),
    annual_price NUMERIC(10, 2),
    max_active_members INT,
    max_staff_users INT,
    max_storage_mb INT,
    max_bridges INT,
    features JSONB NOT NULL DEFAULT '{}'::jsonb,
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS saas_subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    gym_id UUID NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    plan_id UUID NOT NULL REFERENCES tenant_plans(id),
    status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
    trial_ends_at TIMESTAMPTZ,
    current_period_start TIMESTAMPTZ,
    current_period_end TIMESTAMPTZ,
    external_customer_id VARCHAR(150),
    external_subscription_id VARCHAR(150),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS saas_invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    gym_id UUID REFERENCES gyms(id) ON DELETE SET NULL,
    saas_subscription_id UUID REFERENCES saas_subscriptions(id) ON DELETE SET NULL,
    amount NUMERIC(10, 2) NOT NULL,
    status VARCHAR(30) NOT NULL,
    issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    pdf_path VARCHAR(500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS platform_audit_logs (
    id BIGSERIAL PRIMARY KEY,
    platform_admin_id UUID REFERENCES platform_admins(id) ON DELETE SET NULL,
    target_gym_id UUID REFERENCES gyms(id) ON DELETE SET NULL,
    action VARCHAR(100) NOT NULL,
    metadata JSONB,
    ip_address VARCHAR(45),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tenant_onboarding_steps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    gym_id UUID NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    step_code VARCHAR(50) NOT NULL,
    completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_onboarding_step UNIQUE (gym_id, step_code)
);

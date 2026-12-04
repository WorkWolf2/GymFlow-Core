-- ============================================================================
-- V24: Multi-Tenant SaaS Backfill
-- ============================================================================

-- 1. Backfill gyms.slug and gyms.status
UPDATE gyms
SET slug = 'legion'
WHERE id = '00000000-0000-0000-0000-000000000001'
  AND (slug IS NULL OR slug = '');

UPDATE gyms
SET slug = LOWER(REGEXP_REPLACE(name, '[^a-zA-Z0-9]+', '-', 'g')) || '-' || LEFT(id::text, 6)
WHERE slug IS NULL OR slug = '';

UPDATE gyms
SET status = CASE WHEN active THEN 'ACTIVE' ELSE 'SUSPENDED' END;

-- 2. Seed commercial plans (BASE, PRO, ENTERPRISE)
INSERT INTO tenant_plans (code, name, max_active_members, max_staff_users, max_storage_mb, max_bridges, features)
VALUES
    ('BASE', 'Base', 250, 3, 2048, 1, '{"PUBLIC_BOOKING": true, "CLIENT_DOSSIER": false, "NFC_BRIDGE": false, "BULK_EMAIL": false, "ADVANCED_REPORTS": false, "CUSTOM_ROLES": false, "CUSTOM_DOMAIN": false}'::jsonb),
    ('PRO', 'Pro', 1000, 10, 10240, 3, '{"PUBLIC_BOOKING": true, "CLIENT_DOSSIER": true, "NFC_BRIDGE": true, "BULK_EMAIL": true, "ADVANCED_REPORTS": true, "CUSTOM_ROLES": true, "CUSTOM_DOMAIN": false}'::jsonb),
    ('ENTERPRISE', 'Enterprise', NULL, NULL, NULL, NULL, '{"PUBLIC_BOOKING": true, "CLIENT_DOSSIER": true, "NFC_BRIDGE": true, "BULK_EMAIL": true, "ADVANCED_REPORTS": true, "CUSTOM_ROLES": true, "CUSTOM_DOMAIN": true}'::jsonb)
ON CONFLICT (code) DO NOTHING;

-- 3. Backfill gym_id on child tables from users.gym_id
UPDATE subscriptions s SET gym_id = u.gym_id FROM users u WHERE s.user_id = u.id AND s.gym_id IS NULL;
UPDATE medical_certificates m SET gym_id = u.gym_id FROM users u WHERE m.user_id = u.id AND m.gym_id IS NULL;
UPDATE vouchers v SET gym_id = u.gym_id FROM users u WHERE v.user_id = u.id AND v.gym_id IS NULL;
UPDATE user_documents d SET gym_id = u.gym_id FROM users u WHERE d.user_id = u.id AND d.gym_id IS NULL;
UPDATE client_dossier_notes n SET gym_id = u.gym_id FROM users u WHERE n.user_id = u.id AND n.gym_id IS NULL;
UPDATE client_dossier_progress p SET gym_id = u.gym_id FROM users u WHERE p.user_id = u.id AND p.gym_id IS NULL;
UPDATE client_dossier_documents d SET gym_id = u.gym_id FROM users u WHERE d.user_id = u.id AND d.gym_id IS NULL;
UPDATE client_dossier_fields f SET gym_id = u.gym_id FROM users u WHERE f.user_id = u.id AND f.gym_id IS NULL;
UPDATE client_dossier_profiles pr SET gym_id = u.gym_id FROM users u WHERE pr.user_id = u.id AND pr.gym_id IS NULL;
UPDATE client_dossier_programs pg SET gym_id = u.gym_id FROM users u WHERE pg.user_id = u.id AND pg.gym_id IS NULL;

-- 4. Validate zero NULL gym_id rows remain on backfilled child tables
DO $$
DECLARE
    null_count BIGINT;
BEGIN
    SELECT (
        (SELECT COUNT(*) FROM subscriptions WHERE gym_id IS NULL) +
        (SELECT COUNT(*) FROM medical_certificates WHERE gym_id IS NULL) +
        (SELECT COUNT(*) FROM vouchers WHERE gym_id IS NULL) +
        (SELECT COUNT(*) FROM user_documents WHERE gym_id IS NULL) +
        (SELECT COUNT(*) FROM client_dossier_notes WHERE gym_id IS NULL) +
        (SELECT COUNT(*) FROM client_dossier_progress WHERE gym_id IS NULL) +
        (SELECT COUNT(*) FROM client_dossier_documents WHERE gym_id IS NULL) +
        (SELECT COUNT(*) FROM client_dossier_fields WHERE gym_id IS NULL) +
        (SELECT COUNT(*) FROM client_dossier_profiles WHERE gym_id IS NULL) +
        (SELECT COUNT(*) FROM client_dossier_programs WHERE gym_id IS NULL)
    ) INTO null_count;

    IF null_count > 0 THEN
        RAISE EXCEPTION 'Backfill failed: % rows still have NULL gym_id', null_count;
    END IF;
END $$;

-- 5. Backfill staff_gym_memberships from existing staff_users
INSERT INTO staff_gym_memberships (staff_user_id, gym_id, role_id, active, is_default)
SELECT id, gym_id, role_id, active, true
FROM staff_users
ON CONFLICT (staff_user_id, gym_id) DO NOTHING;

-- 6. Backfill gym_counters for CLIENT_CODE and RECEIPT_<year>
INSERT INTO gym_counters (gym_id, counter_key, last_value)
SELECT g.id, 'CLIENT_CODE', COALESCE(MAX(u.client_code), 0)
FROM gyms g
LEFT JOIN users u ON u.gym_id = g.id
GROUP BY g.id
ON CONFLICT (gym_id, counter_key) DO NOTHING;

INSERT INTO gym_counters (gym_id, counter_key, last_value)
SELECT gym_id, 'RECEIPT_' || receipt_year, COALESCE(MAX(receipt_number), 0)
FROM receipts
GROUP BY gym_id, receipt_year
ON CONFLICT (gym_id, counter_key) DO NOTHING;

-- 7. Assign PRO SaaS subscription to existing gyms without one
INSERT INTO saas_subscriptions (gym_id, plan_id, status, current_period_start)
SELECT g.id, p.id, CASE WHEN g.active THEN 'ACTIVE' ELSE 'SUSPENDED' END, NOW()
FROM gyms g
CROSS JOIN tenant_plans p
WHERE p.code = 'PRO'
  AND NOT EXISTS (SELECT 1 FROM saas_subscriptions ss WHERE ss.gym_id = g.id);

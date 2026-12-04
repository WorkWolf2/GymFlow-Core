-- ============================================================
-- V21: Dynamic modular roles & permissions (multi-tenant)
-- ============================================================

-- 1. Extend roles table for tenant-scoped custom roles + system templates
ALTER TABLE roles
    ADD COLUMN IF NOT EXISTS gym_id UUID REFERENCES gyms(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS description VARCHAR(255),
    ADD COLUMN IF NOT EXISTS is_system BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- Replace global unique constraint on roles(name) with scoped partial unique indexes
ALTER TABLE roles DROP CONSTRAINT IF EXISTS roles_name_key;

CREATE UNIQUE INDEX IF NOT EXISTS uq_roles_system_name
    ON roles (LOWER(name))
    WHERE gym_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_roles_gym_name
    ON roles (gym_id, LOWER(name))
    WHERE gym_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_roles_gym
    ON roles (gym_id);

-- Mark built-in roles as system templates with Italian descriptions
UPDATE roles
SET is_system = true,
    description = 'Amministratore di sistema con accesso completo a tutte le funzionalità'
WHERE name = 'ADMIN' AND gym_id IS NULL;

UPDATE roles
SET is_system = true,
    description = 'Operatore di reception per gestione clienti, abbonamenti, pagamenti e accessi'
WHERE name = 'RECEPTION' AND gym_id IS NULL;

UPDATE roles
SET is_system = true,
    description = 'Istruttore per consultazione anagrafiche clienti, abbonamenti e accessi'
WHERE name = 'TRAINER' AND gym_id IS NULL;

-- 2. Extend permissions table with module grouping and UI metadata
ALTER TABLE permissions
    ADD COLUMN IF NOT EXISTS module VARCHAR(50) NOT NULL DEFAULT 'GENERAL',
    ADD COLUMN IF NOT EXISTS label VARCHAR(100),
    ADD COLUMN IF NOT EXISTS description VARCHAR(255);

-- Add DASHBOARD_READ permission
INSERT INTO permissions (name, module, label, description)
VALUES ('DASHBOARD_READ', 'DASHBOARD', 'Visualizza Dashboard', 'Accesso alla dashboard e alle statistiche')
ON CONFLICT (name) DO NOTHING;

-- Populate Italian metadata and module grouping for existing permissions
UPDATE permissions SET module = 'DASHBOARD',   label = 'Visualizza Dashboard',   description = 'Accesso alla dashboard e alle statistiche' WHERE name = 'DASHBOARD_READ';
UPDATE permissions SET module = 'CLIENTI',     label = 'Visualizza Clienti',     description = 'Consultazione anagrafica, dossier e certificati medici dei clienti' WHERE name = 'USER_READ';
UPDATE permissions SET module = 'CLIENTI',     label = 'Gestisci Clienti',       description = 'Creazione e modifica anagrafica, dossier e certificati medici dei clienti' WHERE name = 'USER_WRITE';
UPDATE permissions SET module = 'CLIENTI',     label = 'Elimina Clienti',        description = 'Eliminazione (archiviazione) delle anagrafiche clienti' WHERE name = 'USER_DELETE';
UPDATE permissions SET module = 'ABBONAMENTI', label = 'Visualizza Abbonamenti', description = 'Consultazione abbonamenti, pacchetti e listini' WHERE name = 'SUBSCRIPTION_READ';
UPDATE permissions SET module = 'ABBONAMENTI', label = 'Gestisci Abbonamenti',   description = 'Creazione, rinnovo, modifica, Stop & Go e gestione tipi abbonamento' WHERE name = 'SUBSCRIPTION_WRITE';
UPDATE permissions SET module = 'PAGAMENTI',   label = 'Visualizza Pagamenti',   description = 'Consultazione incassi, ricevute ASD e voucher' WHERE name = 'PAYMENT_READ';
UPDATE permissions SET module = 'PAGAMENTI',   label = 'Registra Pagamenti',     description = 'Registrazione pagamenti, emissione ricevute ASD e gestione voucher' WHERE name = 'PAYMENT_WRITE';
UPDATE permissions SET module = 'ACCESSI',     label = 'Gestisci Accessi',       description = 'Consultazione log accessi, controllo varchi NFC e apertura porte' WHERE name = 'ACCESS_READ';
UPDATE permissions SET module = 'REPORT',      label = 'Esporta Report',         description = 'Visualizzazione analytics avanzate ed esportazione report PDF/Excel' WHERE name = 'REPORT_EXPORT';
UPDATE permissions SET module = 'SISTEMA',     label = 'Gestisci Impostazioni',  description = 'Configurazione palestra, staff, ruoli, permessi e backup' WHERE name = 'SETTINGS_WRITE';
UPDATE permissions SET module = 'SISTEMA',     label = 'Visualizza Audit Log',   description = 'Consultazione registro delle attività e modifiche di sistema' WHERE name = 'AUDIT_READ';

-- Grant DASHBOARD_READ to ADMIN and RECEPTION
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.name = 'DASHBOARD_READ'
WHERE r.name IN ('ADMIN', 'RECEPTION') AND r.gym_id IS NULL
ON CONFLICT DO NOTHING;

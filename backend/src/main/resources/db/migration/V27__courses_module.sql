-- ============================================================================
-- V27: Courses module (course_types, courses, subscriptions.course_id)
-- ============================================================================

-- 1. Course types (categories)
CREATE TABLE IF NOT EXISTS course_types (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    gym_id UUID NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    color VARCHAR(7) NOT NULL DEFAULT '#6366f1',
    active BOOLEAN NOT NULL DEFAULT true,
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_course_types_gym_active
    ON course_types (gym_id)
    WHERE deleted_at IS NULL AND active = true;

-- 2. Courses
CREATE TABLE IF NOT EXISTS courses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    gym_id UUID NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    course_type_id UUID NOT NULL REFERENCES course_types(id) ON DELETE RESTRICT,
    name VARCHAR(120) NOT NULL,
    description TEXT,
    instructor_name VARCHAR(120),
    max_participants INTEGER,
    color VARCHAR(7) NOT NULL DEFAULT '#6366f1',
    active BOOLEAN NOT NULL DEFAULT true,
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_courses_gym_active
    ON courses (gym_id)
    WHERE deleted_at IS NULL AND active = true;

CREATE INDEX IF NOT EXISTS idx_courses_gym_type
    ON courses (gym_id, course_type_id)
    WHERE deleted_at IS NULL;

-- 3. Associate subscriptions with optional course
ALTER TABLE subscriptions
    ADD COLUMN IF NOT EXISTS course_id UUID REFERENCES courses(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_subscriptions_gym_course
    ON subscriptions (gym_id, course_id)
    WHERE deleted_at IS NULL;

-- 4. Permissions & role_permissions for COURSES module
INSERT INTO permissions (name, module, label, description, scope)
VALUES
    ('COURSE_READ', 'COURSES', 'Visualizza Corsi', 'Consultazione corsi e categorie corsi', 'TENANT'),
    ('COURSE_WRITE', 'COURSES', 'Gestisci Corsi', 'Creazione, modifica ed eliminazione corsi e categorie corsi', 'TENANT')
ON CONFLICT (name) DO NOTHING;

-- Grant COURSE_READ and COURSE_WRITE to system ADMIN role
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.name IN ('COURSE_READ', 'COURSE_WRITE')
WHERE r.name = 'ADMIN' AND r.gym_id IS NULL
ON CONFLICT DO NOTHING;

-- Grant COURSE_READ to system RECEPTION and TRAINER roles
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.name = 'COURSE_READ'
WHERE r.name IN ('RECEPTION', 'TRAINER') AND r.gym_id IS NULL
ON CONFLICT DO NOTHING;

-- 5. Add COURSES feature flag to tenant_plans if missing
UPDATE tenant_plans
SET features = features || jsonb_build_object(
    'COURSES',
    CASE WHEN code IN ('PRO', 'ENTERPRISE') THEN true ELSE false END
)
WHERE NOT (features ? 'COURSES');

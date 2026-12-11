-- V30: Optional course association on subscription_types
ALTER TABLE subscription_types
    ADD COLUMN course_id UUID REFERENCES courses(id) ON DELETE SET NULL;

CREATE INDEX idx_subscription_types_gym_course
    ON subscription_types(gym_id, course_id);

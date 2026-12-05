-- ============================================================================
-- V29: Drop legacy unmapped V1 tables with zero JPA/Java/template references
-- ============================================================================
-- Verified unreferenced in backend/src (outside V1__initial_schema.sql and
-- V23/V24/V25 multitenant backfill/contract on user_documents):
--   - emails_log       (superseded by email_notification_logs in V8)
--   - internal_notes   (superseded by client_dossier_notes in V9)
--   - user_documents   (superseded by client_dossier_documents in V9)
--   - settings         (superseded by gyms.settings JSONB)
-- ============================================================================

DROP TABLE IF EXISTS emails_log, internal_notes, user_documents, settings;

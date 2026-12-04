#!/usr/bin/env bash
set -euo pipefail

# Verify an encrypted PostgreSQL backup by restoring into a temporary container.
# Usage: BACKUP_ENCRYPTION_KEY=... ./deploy/restore-test.sh /path/to/pg_gymsaas_YYYYMMDD_HHMMSS.sql.gz.enc

ENC_FILE="${1:?Usage: $0 <encrypted-dump-file>}"
BACKUP_ENCRYPTION_KEY="${BACKUP_ENCRYPTION_KEY:?BACKUP_ENCRYPTION_KEY must be set}"
TMP_SQL="/tmp/restore_verify_$$.sql"
CONTAINER_NAME="gymflow-restore-verify-$$"

cleanup() {
  rm -f "$TMP_SQL"
  docker rm -f "$CONTAINER_NAME" >/dev/null 2>&1 || true
}
trap cleanup EXIT

openssl enc -d -aes-256-cbc -pbkdf2 -in "$ENC_FILE" -pass env:BACKUP_ENCRYPTION_KEY | gunzip > "$TMP_SQL"

docker run -d --name "$CONTAINER_NAME" -e POSTGRES_PASSWORD=verify_pass postgres:16-alpine >/dev/null
sleep 4
docker exec -i "$CONTAINER_NAME" psql -U postgres < "$TMP_SQL" >/dev/null

GYM_COUNT=$(docker exec "$CONTAINER_NAME" psql -U postgres -tAc "SELECT count(*) FROM gyms;")
USER_COUNT=$(docker exec "$CONTAINER_NAME" psql -U postgres -tAc "SELECT count(*) FROM users;")
echo "Restore verification PASSED: gyms=$GYM_COUNT users=$USER_COUNT"

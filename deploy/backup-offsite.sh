#!/usr/bin/env bash
set -euo pipefail

# Encrypted off-site backup for GymFlow PostgreSQL + MinIO data.
# Schedule via cron on the VPS host, e.g. daily at 03:30:
#   30 3 * * * /opt/gymflow/deploy/backup-offsite.sh >> /var/log/gymflow-backup.log 2>&1

BACKUP_DIR="${BACKUP_DIR:-/tmp/gymflow-backups}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
DB_NAME="${DB_NAME:-gymsaas}"
DB_USER="${DB_USER:-gymsaas}"
RCLONE_REMOTE="${RCLONE_REMOTE:?RCLONE_REMOTE must be set (e.g. b2:gymflow-backups)}"
BACKUP_ENCRYPTION_KEY="${BACKUP_ENCRYPTION_KEY:?BACKUP_ENCRYPTION_KEY must be set}"

mkdir -p "$BACKUP_DIR"
DUMP_FILE="$BACKUP_DIR/pg_${DB_NAME}_${TIMESTAMP}.sql.gz"
ENC_FILE="${DUMP_FILE}.enc"

echo "[$(date -Is)] Starting PostgreSQL dump..."
docker exec gymflow-postgres pg_dump -U "$DB_USER" -d "$DB_NAME" --no-owner --no-privileges | gzip > "$DUMP_FILE"

echo "[$(date -Is)] Encrypting dump..."
openssl enc -aes-256-cbc -salt -pbkdf2 -in "$DUMP_FILE" -out "$ENC_FILE" -pass env:BACKUP_ENCRYPTION_KEY
rm -f "$DUMP_FILE"

echo "[$(date -Is)] Uploading encrypted dump to $RCLONE_REMOTE/postgres/..."
rclone copy "$ENC_FILE" "$RCLONE_REMOTE/postgres/"
rm -f "$ENC_FILE"

echo "[$(date -Is)] Syncing MinIO bucket data..."
docker run --rm --volumes-from gymflow-minio -v "$BACKUP_DIR:/backup" alpine \
  tar -czf "/backup/minio_${TIMESTAMP}.tar.gz" -C /data .
openssl enc -aes-256-cbc -salt -pbkdf2 \
  -in "$BACKUP_DIR/minio_${TIMESTAMP}.tar.gz" \
  -out "$BACKUP_DIR/minio_${TIMESTAMP}.tar.gz.enc" \
  -pass env:BACKUP_ENCRYPTION_KEY
rm -f "$BACKUP_DIR/minio_${TIMESTAMP}.tar.gz"
rclone copy "$BACKUP_DIR/minio_${TIMESTAMP}.tar.gz.enc" "$RCLONE_REMOTE/minio/"
rm -f "$BACKUP_DIR/minio_${TIMESTAMP}.tar.gz.enc"

echo "[$(date -Is)] Off-site backup completed successfully."

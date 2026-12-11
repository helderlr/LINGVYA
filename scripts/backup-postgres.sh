#!/usr/bin/env bash
set -euo pipefail

# Uso: ./scripts/backup-postgres.sh [diretorio-destino]
# Requer container lingvya-postgres em execução (compose) ou pg_dump apontando para DATABASE_URL.

DEST_DIR="${1:-./backups}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$DEST_DIR"
OUT="$DEST_DIR/lingvya-$STAMP.sql.gz"

if docker ps --format '{{.Names}}' | grep -qx 'lingvya-postgres'; then
  echo "Backup via docker exec → $OUT"
  docker exec lingvya-postgres pg_dump -U "${POSTGRES_USER:-lingvya}" -d "${POSTGRES_DB:-lingvya}" \
    | gzip -c > "$OUT"
else
  : "${DATABASE_URL:?Defina DATABASE_URL ou suba o container lingvya-postgres}"
  echo "Backup via pg_dump → $OUT"
  pg_dump "$DATABASE_URL" | gzip -c > "$OUT"
fi

echo "OK: $OUT"
echo "Guarde o arquivo criptografado fora do servidor (ex.: age/gpg + object storage)."

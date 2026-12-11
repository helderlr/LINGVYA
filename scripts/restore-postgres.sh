#!/usr/bin/env bash
set -euo pipefail

# Uso: ./scripts/restore-postgres.sh caminho/backup.sql.gz
# ATENÇÃO: sobrescreve o banco. Não rode em produção sem autorização.

BACKUP="${1:?Informe o arquivo .sql.gz}"

if [[ ! -f "$BACKUP" ]]; then
  echo "Arquivo não encontrado: $BACKUP" >&2
  exit 1
fi

echo "Restaurando $BACKUP (destrutivo)..."

if docker ps --format '{{.Names}}' | grep -qx 'lingvya-postgres'; then
  gunzip -c "$BACKUP" | docker exec -i lingvya-postgres \
    psql -U "${POSTGRES_USER:-lingvya}" -d "${POSTGRES_DB:-lingvya}"
else
  : "${DATABASE_URL:?Defina DATABASE_URL ou suba o container lingvya-postgres}"
  gunzip -c "$BACKUP" | psql "$DATABASE_URL"
fi

echo "Restore concluído. Rode 'npx prisma migrate deploy' se necessário alinhar schema."

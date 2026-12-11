#!/bin/sh
set -eu

echo "[lingvya] aplicando migrations..."
npx prisma migrate deploy

echo "[lingvya] iniciando Next.js..."
exec node server.js

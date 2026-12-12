# Deploy e operação (Etapa H)

## Stack

- App Next.js (`output: "standalone"`) em Docker
- PostgreSQL como recurso separado (Coolify) ou `docker-compose.dev.yml` no local
- Proxy HTTPS (Coolify/Traefik) na frente da porta 3000
- Spaces (S3) e OpenAI somente via variáveis de ambiente no servidor

## Coolify (igual erp_aresia)

1. Crie/mantenha um recurso **PostgreSQL** no mesmo ambiente.
2. Na app, vincule esse banco (Coolify injeta `DATABASE_URL`).
3. Defina `AUTH_SECRET` (≥32 caracteres).
4. Em Advanced do Compose: ative **Connect To Predefined Network** para a app alcançar o Postgres.
5. Deploy — o entrypoint roda `prisma migrate deploy` antes de `node server.js`.

## Subir com Compose (VPS/local com DATABASE_URL já definida)

```bash
cp .env.example .env
# AUTH_SECRET (32+) e DATABASE_URL apontando ao Postgres
docker compose up -d --build
curl -fsS http://localhost:3000/api/health
```

Somente Postgres no desenvolvimento:

```bash
docker compose -f docker-compose.dev.yml up -d
```

## HTTPS

HTTPS é obrigatório em produção (microfone, PWA, cookies). Exemplo mínimo Nginx:

```nginx
server {
  listen 443 ssl http2;
  server_name app.exemplo.com;

  # ssl_certificate / ...;
  # ssl_certificate_key / ...;

  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

## Healthcheck

- App: `GET /api/health` → `{ ok, database, time }`
- Compose e Dockerfile usam esse endpoint
- Postgres: `pg_isready`

## Logs

- Container app: `docker logs -f lingvya-app`
- Não logar tokens, chaves, áudio ou transcrição completa
- Proxy: access/error logs sem query strings sensíveis

## Backup

```bash
./scripts/backup-postgres.sh ./backups
```

Guarde o `.sql.gz` criptografado fora da VPS. Teste restore periodicamente:

```bash
./scripts/restore-postgres.sh ./backups/lingvya-YYYYMMDD.sql.gz
npx prisma migrate deploy
```

Áudio no Spaces: use versionamento/lifecycle do bucket; exclusão de reunião remove o prefixo no app.

## Migrações

```bash
npx prisma migrate deploy
```

Em deploy Docker isso já ocorre no start. Não use `migrate dev` em produção.

## Checklist pós-deploy

1. `/api/health` retorna `ok: true`
2. Login/cadastro
3. Instalação PWA (Chrome Android / desktop); Safari iOS via Compartilhar → Tela de Início
4. Microfone só em HTTPS
5. Backup de teste restaurado em ambiente de homologação

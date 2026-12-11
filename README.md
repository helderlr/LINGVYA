# LINGVYA

Aplicação web/PWA para transcrição e tradução de reuniões.

- Etapa C: PostgreSQL, auth, CRUD de reuniões  
- Etapa D: captura local (MediaRecorder)  
- Etapa E: Realtime Translation (`gpt-realtime-translate`) via WebRTC e credencial efêmera  
- Etapa F: upload direto ao DigitalOcean Spaces (URL pré-assinada), fila IndexedDB e reprodução assinada  
- Etapa G: histórico com filtros, resumo/ata estruturados (versionados) e exportação txt/JSON  
- Etapa H: PWA (manifest/SW), Docker, healthcheck, backup/restore  
- Etapa I: consumo/planos internos, PDF/DOCX e links privados de artefatos  

Documentação: `docs/realtime.md`, `docs/spaces.md`, `docs/post-meeting.md`, `docs/usage-export-share.md`, `docs/pwa.md`, `docs/deploy.md`.

## Requisitos

- Node.js 22
- PostgreSQL 16+ (local, embutido ou Docker)
- Docker opcional para Postgres ou stack completa

## Configuração local

```bash
cp .env.example .env.local
```

Ajuste `DATABASE_URL` e `AUTH_SECRET` (mínimo 32 caracteres).

Opção A — Postgres embutido:

```bash
npm install
npm run db:up   # terminal 1
npm run db:deploy
npm run dev
```

Opção B — só Postgres via Docker:

```bash
docker compose -f docker-compose.dev.yml up -d
npm install
npm run db:deploy
npm run dev
```

Defina `OPENAI_API_KEY` e `S3_*` conforme necessidade. Sem elas, a captura local continua.

Abra [http://localhost:3000](http://localhost:3000).

## Produção (Docker)

```bash
cp .env.example .env
# AUTH_SECRET obrigatório; demais variáveis conforme docs/deploy.md
docker compose up -d --build
curl -fsS http://localhost:3000/api/health
```

HTTPS na frente do app é obrigatório (microfone + PWA). Veja `docs/deploy.md`.

## Scripts

- `npm run dev` / `build` / `start`
- `npm run lint` / `typecheck` / `test`
- `npm run db:generate` / `db:migrate` / `db:deploy`
- `npm run pwa:icons`
- `npm run healthcheck` (app já no ar)

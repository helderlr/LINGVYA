# DigitalOcean Spaces — upload de áudio (Etapa F)

## Configuração

Bucket **privado**. Variáveis só no servidor:

```env
S3_ENDPOINT=https://nyc3.digitaloceanspaces.com
S3_REGION=nyc3
S3_BUCKET=seu-bucket
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
# opcional
S3_FORCE_PATH_STYLE=false
```

Sem essas variáveis, a captura local continua e a UI marca upload como indisponível (`SPACES_NOT_CONFIGURED`).

## Fluxo

1. O browser grava partes (~60 s) com `MediaRecorder`.
2. Cada parte entra na fila (IndexedDB quando disponível).
3. `POST /api/meetings/:id/audio/upload-url` — backend valida sessão, reunião, MIME, tamanho e cria/atualiza `AudioFile` (`UPLOADING`), devolvendo URL pré-assinada PUT. A chave permanente S3 **nunca** vai ao browser.
4. O browser faz `PUT` direto no Spaces.
5. `POST /api/meetings/:id/audio/confirm` — backend faz `HeadObject`, confere tamanho e marca `CONFIRMED`.
6. Reprodução: `GET /api/meetings/:id/audio/:audioFileId/url` — URL GET assinada de curta validade.

Chave de objeto: `users/{userId}/meetings/{meetingId}/parts/{nnnn}-{clientPartId}.{ext}`.

## Retentativa e sync

- Falhas de rede: status `FAILED` / pendente na fila; botão “Retentar”.
- Reabertura da sala: retoma partes ainda no IndexedDB.
- Finalizar reunião com uploads pendentes: `Meeting.audioSyncStatus = INCOMPLETE` (ou `SYNCING` enquanto há `PENDING`/`UPLOADING`).
- `POST .../audio/reconcile` — confirma objetos já presentes, marca falhas após muitas tentativas e remove órfãos no prefixo da reunião.

## Limites honestos

- Suspender a aba, trocar de app ou o iOS encerrar o processo **pode perder** partes só locais.
- Quota do IndexedDB pode falhar; nesse caso o aviso aparece na sala.
- Não concatenamos bytes de codecs distintos no servidor nesta etapa: reprodução é sequencial por parte.

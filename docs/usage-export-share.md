# Consumo, exportação e compartilhamento (Etapa I)

## Consumo

- Eventos em `UsageEvent` (servidor): `captured_seconds`, `storage_bytes`, `ai_summary` / `ai_minutes`, `export`, `share_link_create`.
- Planos: `Plan` + `UserEntitlement` (seed `internal_test` ilimitado e `free` com tetos de teste).
- `USAGE_LIMITS_ENABLED=true` ativa bloqueio de **nova** reunião / export / link ao estourar. Gravação em andamento não é cortada.
- `DEFAULT_PLAN_CODE` (padrão `internal_test`).
- Sem gateway de pagamento.

Regra de minutos: duração (`durationSeconds`) gravada no servidor ao concluir a reunião.

## Exportação PDF/DOCX

- `GET /api/meetings/:id/export/pdf?artifact=transcript|summary|minutes`
- `GET /api/meetings/:id/export/docx?artifact=...`
- Gera no servidor (`pdfkit` / `docx`), audita `export.pdf` / `export.docx` e conta uso.

## Links privados

- `POST /api/meetings/:id/share-links` — devolve token **uma vez**; no banco só `tokenHash` (SHA-256).
- Escopo: somente `SUMMARY` ou `MINUTES` (nunca áudio/transcrição completa por padrão).
- `DELETE .../share-links/:id` revoga.
- Público: `/compartilhado/:token` e `GET /api/shared/:token`.
- Auditoria: `share_link.create`, `share_link.revoke`, `share_link.access` (sem token nos logs).

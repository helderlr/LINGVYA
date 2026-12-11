# Resumo e ata pós-reunião (Etapa G)

## Modelo

- Padrão: `gpt-4o-mini` via Chat Completions + `response_format.json_schema` (strict).
- Override: `OPENAI_POST_MEETING_MODEL`.
- Exige `OPENAI_API_KEY` no servidor. Sem chave → `503 OPENAI_NOT_CONFIGURED`.

## Regras de conteúdo

- Entrada: **somente segmentos finais** da reunião.
- A IA não deve inventar participantes, decisões, responsáveis ou prazos.
- Placeholder oficial: `Não identificado na transcrição`.
- Saídas validadas com Zod no servidor antes de persistir.
- Ata sempre nasce com `aiAssisted=true` e `needsHumanReview=true`.

## APIs

- `POST /api/meetings/:id/summary` — gera nova versão de resumo
- `GET /api/meetings/:id/summary` — última versão
- `POST /api/meetings/:id/minutes` — gera nova versão de ata (DRAFT)
- `PATCH /api/meetings/:id/minutes` — salva edição humana como nova versão
- `GET /api/meetings/:id/minutes` — última ata (`?versions=1` lista versões)
- `GET /api/meetings/:id/export` — pacote texto/JSON (PDF/DOCX na Etapa I)

## Histórico

Filtros server-side: título/transcrição, status, modo, idioma, intervalo de datas. Detalhe inclui player Spaces, geração/edição de resumo e ata, exportação prioritária (txt/JSON/copiar) e exclusão.

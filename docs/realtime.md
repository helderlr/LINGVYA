# Realtime — modelos e fluxo (Etapa E)

Consulta em 10 dez 2026. Fontes: [Realtime translation](https://developers.openai.com/api/docs/guides/realtime-translation), [Realtime transcription](https://developers.openai.com/api/docs/guides/realtime-transcription), [WebRTC](https://developers.openai.com/api/docs/guides/voice-webrtc).

## O que usamos

| Papel | Valor |
| --- | --- |
| Tradução ao vivo | `gpt-realtime-translate` |
| Transcrição de entrada na sessão de tradução | `gpt-realtime-whisper` |
| Segredo efêmero (tradução) | `POST https://api.openai.com/v1/realtime/translations/client_secrets` |
| SDP WebRTC (tradução) | `POST https://api.openai.com/v1/realtime/translations/calls` |
| Canal de eventos | data channel `oai-events` |

A chave permanente `OPENAI_API_KEY` fica só no servidor. O browser recebe `value` (ex.: `ek_…`) e `expires_at`.

## Eventos tratados

- `session.input_transcript.delta` — texto original parcial
- `session.output_transcript.delta` — tradução parcial
- `error`
- `session.closed`

A documentação de tradução enfatiza deltas contínuos (sem ciclo `response.create`). Segmentos finais no LINGVYA são fechados no cliente por silêncio (~2 s), pausa ou encerramento, e persistidos no PostgreSQL.

## Modo FIXED

Uma sessão WebRTC de tradução com `audio.output.language` = idioma de destino (código ISO mapeado a partir de pt-BR, en-US, etc.).

## Modo BIDIRECTIONAL

A OpenAI descreve tradução conversacional como **uma sessão por direção** (faixa de origem × idioma de destino do ouvinte), não como “auto-flip” nativo em um microfone misturado.

No LINGVYA (um microfone / mix local):

1. Sessão A→B: saída = idioma B  
2. Sessão B→A: saída = idioma A  

O modelo tende a não traduzir fala que já está no idioma de saída, mas as duas sessões ainda podem emitir transcrição. O cliente guarda o texto de cada sessão separado, descarta a saída que só repete o original e mostra apenas a sessão que traduziu. Se nenhuma tradução clara aparecer, marca incerteza e não inventa idioma.

## Fallback / limites

- Idiomas de saída suportados pelo modelo (13): en, es, pt, fr, ja, ru, zh, de, ko, hi, id, vi, it.  
- Diarização automática: **não** encontrada nestes guias; rótulos manuais “Locutor N”.  
- `gpt-transcribe` / `gpt-live-transcribe` ficam documentados para evolução (detecção explícita por turno); a V1 desta etapa usa as sessões de tradução acima.

## Segurança

- `OpenAI-Safety-Identifier`: hash estável do `userId` na criação do segredo.  
- Toda rota exige sessão LINGVYA e ownership da reunião.

import { NOT_IDENTIFIED } from "@/lib/validation/post-meeting";

export const POST_MEETING_SYSTEM = `Você é um assistente de atas do LINGVYA.
Regras obrigatórias:
- Use SOMENTE informações explícitas na transcrição fornecida.
- NÃO invente participantes, decisões, responsáveis, datas, prazos ou fatos.
- Se algo não estiver explícito, use exatamente: "${NOT_IDENTIFIED}" ou deixe a lista vazia conforme o schema.
- Diferencie fatos mencionados de inferências: em decisões, marque explicitInTranscript=false apenas se a formulação for claramente uma síntese cautelosa; prefira omitir o que não estiver dito.
- Responda em português do Brasil, no JSON pedido.
- Nunca invente nomes próprios de pessoas.`;

export function buildSummaryUserPrompt(input: {
  title: string;
  transcript: string;
}): string {
  return `Gere um resumo estruturado da reunião "${input.title}" a partir da transcrição final abaixo.

Transcrição:
"""
${input.transcript}
"""`;
}

export function buildMinutesUserPrompt(input: {
  title: string;
  startedAt: string | null;
  durationSeconds: number;
  transcript: string;
}): string {
  return `Gere uma ata estruturada da reunião "${input.title}".
Metadados conhecidos pelo sistema (podem ser usados se ajudarem; não invente além disso):
- startedAt: ${input.startedAt ?? NOT_IDENTIFIED}
- durationSeconds: ${input.durationSeconds}

Defina aiAssisted=true e needsHumanReview=true.
Para participantes sem identificação explícita na fala, use "${NOT_IDENTIFIED}".
owner/due nulos quando não citados.

Transcrição:
"""
${input.transcript}
"""`;
}

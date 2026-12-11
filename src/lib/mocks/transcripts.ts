import type { TranscriptSegment, TranslationMode } from "@/types/meeting";

const fixedSegments: TranscriptSegment[] = [
  {
    id: "fix-1",
    sequence: 1,
    speakerLabel: "Locutor 1",
    sourceLanguage: "pt-BR",
    targetLanguage: "en-US",
    sourceText: "Bom dia. Vamos revisar o cronograma da entrega.",
    translatedText: "Good morning. Let's review the delivery schedule.",
    confidence: null,
    uncertain: false,
    partial: false,
    startLabel: "00:12",
  },
  {
    id: "fix-2",
    sequence: 2,
    speakerLabel: "Locutor 2",
    sourceLanguage: "pt-BR",
    targetLanguage: "en-US",
    sourceText: "O prazo interno ainda não foi definido.",
    translatedText: "The internal deadline has not been defined yet.",
    confidence: null,
    uncertain: false,
    partial: false,
    startLabel: "00:28",
  },
  {
    id: "fix-3",
    sequence: 3,
    speakerLabel: "Locutor 1",
    sourceLanguage: "pt-BR",
    targetLanguage: "en-US",
    sourceText: "Precisamos confirmar com o",
    translatedText: "We need to confirm with the",
    confidence: null,
    uncertain: false,
    partial: true,
    startLabel: "00:41",
  },
];

const bidirectionalSegments: TranscriptSegment[] = [
  {
    id: "bi-1",
    sequence: 1,
    speakerLabel: "Locutor 1",
    sourceLanguage: "pt-BR",
    targetLanguage: "es-ES",
    sourceText: "Olá, podemos começar?",
    translatedText: "Hola, ¿podemos empezar?",
    confidence: 0.92,
    uncertain: false,
    partial: false,
    startLabel: "00:04",
  },
  {
    id: "bi-2",
    sequence: 2,
    speakerLabel: "Locutor 2",
    sourceLanguage: "es-ES",
    targetLanguage: "pt-BR",
    sourceText: "Sí, empecemos por el presupuesto.",
    translatedText: "Sim, vamos começar pelo orçamento.",
    confidence: 0.88,
    uncertain: false,
    partial: false,
    startLabel: "00:11",
  },
  {
    id: "bi-3",
    sequence: 3,
    speakerLabel: "Locutor 1",
    sourceLanguage: "pt-BR",
    targetLanguage: "es-ES",
    sourceText: "Talvez na sexta.",
    translatedText: "",
    confidence: 0.41,
    uncertain: true,
    partial: false,
    startLabel: "00:19",
  },
];

const byMeeting: Record<string, TranscriptSegment[]> = {
  "alinhamento-comercial": fixedSegments,
  "entrevista-fornecedor": bidirectionalSegments,
  onboarding: [
    {
      ...fixedSegments[0],
      id: "on-1",
      sourceLanguage: "en-US",
      targetLanguage: "pt-BR",
      sourceText: "Welcome. Today we walk through the first week.",
      translatedText: "Bem-vindos. Hoje percorremos a primeira semana.",
    },
  ],
};

export function transcriptForMeeting(id: string): TranscriptSegment[] {
  return byMeeting[id] ?? [];
}

export function transcriptForMode(mode: TranslationMode): TranscriptSegment[] {
  return mode === "BIDIRECTIONAL" ? bidirectionalSegments : fixedSegments;
}

import type { MockMeeting } from "@/types/meeting";

/**
 * Reuniões fictícias da Etapa B.
 * Não há áudio, transcrição real nem texto gerado por IA.
 */
export const MOCK_MEETINGS: MockMeeting[] = [
  {
    id: "alinhamento-comercial",
    title: "Alinhamento comercial",
    mode: "FIXED",
    sourceLanguage: "pt-BR",
    targetLanguage: "en-US",
    languageA: "pt-BR",
    languageB: "en-US",
    status: "completed",
    startedAt: "2026-12-08T17:30:00.000Z",
    durationSeconds: 2520,
    recordingEnabled: true,
    summary: {
      executive:
        "A conversa de exemplo revisa o cronograma de uma entrega e registra que o prazo interno não foi dito.",
      topics: ["Cronograma da entrega", "Materiais pendentes"],
      decisions: ["A revisão do material fica para a próxima conversa."],
      pending: ["Prazo interno da entrega."],
      actions: [
        {
          task: "Confirmar o prazo interno da entrega",
          owner: "Não identificado na transcrição",
          due: "Não identificado na transcrição",
          status: "Em aberto",
        },
      ],
      openQuestions: ["Qual é a data interna de entrega?"],
      risks: ["O prazo não aparece na transcrição de exemplo."],
    },
    minutes: {
      objective: "Revisar o andamento de uma entrega fictícia.",
      agenda: ["Abertura", "Cronograma", "Pendências"],
      decisions: ["A revisão do material fica para a próxima conversa."],
      actions: [
        {
          task: "Confirmar o prazo interno da entrega",
          owner: "Não identificado na transcrição",
          due: "Não identificado na transcrição",
          status: "Em aberto",
        },
      ],
      pending: ["Data interna de entrega."],
      closing: "A conversa de exemplo termina sem uma data definida.",
    },
  },
  {
    id: "entrevista-fornecedor",
    title: "Entrevista com fornecedor",
    mode: "BIDIRECTIONAL",
    sourceLanguage: "pt-BR",
    targetLanguage: "es-ES",
    languageA: "pt-BR",
    languageB: "es-ES",
    status: "completed",
    startedAt: "2026-12-07T13:00:00.000Z",
    durationSeconds: 1860,
    recordingEnabled: true,
    summary: {
      executive:
        "Texto fictício de uma conversa nos dois sentidos. O orçamento é citado, sem valor e sem responsável.",
      topics: ["Início da conversa", "Orçamento"],
      decisions: [],
      pending: ["Valor e responsável pelo orçamento."],
      actions: [],
      openQuestions: ["Qual valor foi mencionado? Não identificado na transcrição."],
      risks: ["Um trecho está marcado com idioma incerto."],
    },
    minutes: {
      objective: "Conversar com um fornecedor fictício em português e espanhol.",
      agenda: ["Apresentação", "Orçamento"],
      decisions: [],
      actions: [
        {
          task: "Registrar o valor do orçamento",
          owner: "Não identificado na transcrição",
          due: "Não identificado na transcrição",
          status: "Em aberto",
        },
      ],
      pending: ["Valor do orçamento."],
      closing: "Sem decisão registrada neste exemplo.",
    },
  },
  {
    id: "onboarding",
    title: "Aula de onboarding",
    mode: "FIXED",
    sourceLanguage: "en-US",
    targetLanguage: "pt-BR",
    languageA: "en-US",
    languageB: "pt-BR",
    status: "paused",
    startedAt: "2026-12-09T11:15:00.000Z",
    durationSeconds: 640,
    recordingEnabled: true,
    summary: null,
    minutes: null,
  },
  {
    id: "planejamento",
    title: "Planejamento do trimestre",
    mode: "FIXED",
    sourceLanguage: "pt-BR",
    targetLanguage: "fr-FR",
    languageA: "pt-BR",
    languageB: "fr-FR",
    status: "failed",
    startedAt: "2026-12-05T18:45:00.000Z",
    durationSeconds: 120,
    recordingEnabled: false,
    summary: null,
    minutes: null,
  },
];

export function getMockMeeting(id: string): MockMeeting | undefined {
  return MOCK_MEETINGS.find((meeting) => meeting.id === id);
}

export function recentMeetings(limit = 3): MockMeeting[] {
  return [...MOCK_MEETINGS]
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .slice(0, limit);
}

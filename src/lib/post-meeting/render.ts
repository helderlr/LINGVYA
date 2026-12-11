import type { MinutesPayload, SummaryPayload } from "@/lib/validation/post-meeting";
import { NOT_IDENTIFIED } from "@/lib/validation/post-meeting";

export function renderSummaryText(summary: SummaryPayload): string {
  const lines = [
    "Resumo executivo",
    summary.executiveSummary,
    "",
    "Principais assuntos",
    ...bullet(summary.topics),
    "",
    "Decisões",
    ...bullet(summary.decisions),
    "",
    "Pendências / próximas ações",
    ...bullet(summary.actionItems),
    "",
    "Dúvidas em aberto",
    ...bullet(summary.openQuestions),
    "",
    "Riscos e pontos de atenção",
    ...bullet(summary.risks),
  ];
  return lines.join("\n").trim() + "\n";
}

export function renderMinutesText(minutes: MinutesPayload): string {
  const participants =
    minutes.participants.length > 0 ? minutes.participants.map((p) => `- ${p}`) : [`- ${NOT_IDENTIFIED}`];

  const lines = [
    minutes.title,
    "",
    `Data: ${minutes.dateLabel || NOT_IDENTIFIED}`,
    `Horário: ${minutes.timeLabel || NOT_IDENTIFIED}`,
    `Duração: ${minutes.durationLabel || NOT_IDENTIFIED}`,
    "",
    "Participantes",
    ...participants,
    "",
    "Objetivo / contexto",
    minutes.objective || NOT_IDENTIFIED,
    "",
    "Pauta",
    ...bullet(minutes.agenda),
    "",
    "Assuntos",
    ...minutes.topics.flatMap((topic) => [`- ${topic.title}`, topic.summary ? `  ${topic.summary}` : ""]),
    "",
    "Decisões",
    ...minutes.decisions.map(
      (decision) =>
        `- ${decision.text}${decision.explicitInTranscript ? "" : " (inferência — revisar)"}`,
    ),
    "",
    "Plano de ação",
    ...minutes.actionItems.map((item) => {
      const owner = item.owner?.trim() || NOT_IDENTIFIED;
      const due = item.due?.trim() || NOT_IDENTIFIED;
      return `- ${item.task} | responsável: ${owner} | prazo: ${due} | status: ${item.status}`;
    }),
    "",
    "Pendências e pontos em aberto",
    ...bullet(minutes.openItems),
    "",
    "Encerramento",
    minutes.closing || NOT_IDENTIFIED,
    "",
    "— Documento gerado/assistido por IA. Revisão humana necessária antes de uso oficial.",
  ];

  return lines.filter((line, index, all) => !(line === "" && all[index - 1] === "")).join("\n").trim() + "\n";
}

export function renderTranscriptText(
  segments: Array<{
    speakerLabel: string | null;
    sourceText: string;
    translatedText: string;
    sourceLanguage: string;
    targetLanguage: string;
  }>,
): string {
  return (
    segments
      .map((segment, index) => {
        const speaker = segment.speakerLabel?.trim() || "Locutor";
        const parts = [
          `#${index + 1} ${speaker}`,
          `[${segment.sourceLanguage}] ${segment.sourceText}`,
        ];
        if (segment.translatedText.trim()) {
          parts.push(`[${segment.targetLanguage}] ${segment.translatedText}`);
        }
        return parts.join("\n");
      })
      .join("\n\n") + (segments.length ? "\n" : "")
  );
}

function bullet(items: string[]): string[] {
  const cleaned = items.map((item) => item.trim()).filter(Boolean);
  if (cleaned.length === 0) {
    return [`- ${NOT_IDENTIFIED}`];
  }
  return cleaned.map((item) => `- ${item}`);
}

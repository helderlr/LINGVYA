import { describe, expect, it } from "vitest";

import { renderMinutesText, renderSummaryText, renderTranscriptText } from "@/lib/post-meeting/render";
import { NOT_IDENTIFIED } from "@/lib/validation/post-meeting";

describe("post-meeting render", () => {
  it("renderiza resumo e usa placeholder quando listas vazias", () => {
    const text = renderSummaryText({
      executiveSummary: "Resumo curto.",
      topics: [],
      decisions: ["Decisão A"],
      actionItems: [],
      openQuestions: [],
      risks: [],
    });
    expect(text).toContain("Resumo curto.");
    expect(text).toContain("Decisão A");
    expect(text).toContain(NOT_IDENTIFIED);
  });

  it("marca ata como assistida por IA", () => {
    const text = renderMinutesText({
      title: "Ata teste",
      dateLabel: "11/12/2026",
      timeLabel: "",
      durationLabel: "10 min",
      participants: [],
      objective: "Alinhar entrega",
      agenda: ["Ponto 1"],
      topics: [{ title: "Tema", summary: "Detalhe" }],
      decisions: [{ text: "Seguir plano", explicitInTranscript: true }],
      actionItems: [{ task: "Enviar draft", owner: null, due: null, status: "aberta" }],
      openItems: [],
      closing: "",
      aiAssisted: true,
      needsHumanReview: true,
    });
    expect(text).toContain("Ata teste");
    expect(text).toContain(NOT_IDENTIFIED);
    expect(text).toContain("Revisão humana");
  });

  it("serializa transcrição bilingue", () => {
    const text = renderTranscriptText([
      {
        speakerLabel: "Locutor 1",
        sourceLanguage: "pt-BR",
        targetLanguage: "en-US",
        sourceText: "Olá",
        translatedText: "Hello",
      },
    ]);
    expect(text).toContain("Olá");
    expect(text).toContain("Hello");
  });
});

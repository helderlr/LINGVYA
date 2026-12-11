import { describe, expect, it } from "vitest";
import { formatClock, formatDuration, formatMeetingDate, languagePairLabel, modeLabel } from "@/lib/format";
import { meetingStatusLabel, roomStateLabel } from "@/lib/labels";
import { getMockMeeting } from "@/lib/mocks/meetings";

describe("formatDuration", () => {
  it("formata segundos, minutos e horas", () => {
    expect(formatDuration(0)).toBe("0 s");
    expect(formatDuration(45)).toBe("45 s");
    expect(formatDuration(90)).toBe("1 min");
    expect(formatDuration(3600)).toBe("1 h");
    expect(formatDuration(5400)).toBe("1 h 30 min");
  });
});

describe("formatClock", () => {
  it("mostra minutos e segundos com dois dígitos", () => {
    expect(formatClock(0)).toBe("00:00");
    expect(formatClock(75)).toBe("01:15");
  });
});

describe("formatMeetingDate", () => {
  it("usa o fuso de São Paulo", () => {
    expect(formatMeetingDate("2026-12-08T17:30:00.000Z")).toBe("08/12/2026, 14:30");
  });
});

describe("rótulos de reunião", () => {
  it("diferencia modo fixo e bidirecional", () => {
    expect(modeLabel("FIXED")).toBe("Idiomas fixos");
    expect(modeLabel("BIDIRECTIONAL")).toBe("Bidirecional");
    expect(
      languagePairLabel({
        mode: "FIXED",
        sourceLanguage: "pt-BR",
        targetLanguage: "en-US",
        languageA: "pt-BR",
        languageB: "en-US",
      }),
    ).toBe("Português (Brasil) → English (United States)");
    expect(
      languagePairLabel({
        mode: "BIDIRECTIONAL",
        sourceLanguage: "pt-BR",
        targetLanguage: "es-ES",
        languageA: "pt-BR",
        languageB: "es-ES",
      }),
    ).toBe("Português (Brasil) ⇄ Español");
  });

  it("nomeia estados sem depender só da cor", () => {
    expect(roomStateLabel("recording")).toBe("Gravando");
    expect(roomStateLabel("reconnecting")).toBe("Reconectando");
    expect(meetingStatusLabel("completed")).toBe("Concluída");
  });
});

describe("reuniões de demonstração", () => {
  it("encontra a reunião conhecida e recusa um id inexistente", () => {
    const meeting = getMockMeeting("entrevista-fornecedor");
    expect(meeting?.mode).toBe("BIDIRECTIONAL");
    expect(meeting?.languageA).not.toBe(meeting?.languageB);
    expect(getMockMeeting("nao-existe")).toBeUndefined();
  });
});

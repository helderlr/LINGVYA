import type { MeetingView, TranslationMode } from "@/types/meeting";
import { languageLabel } from "@/lib/mocks/catalog";

const DEFAULT_TIME_ZONE = "America/Sao_Paulo";

export function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);

  if (hours > 0 && minutes > 0) {
    return `${hours} h ${minutes} min`;
  }

  if (hours > 0) {
    return `${hours} h`;
  }

  if (minutes > 0) {
    return `${minutes} min`;
  }

  return `${seconds} s`;
}

export function formatMeetingDate(
  iso: string,
  timeZone = DEFAULT_TIME_ZONE,
): string {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone,
  }).format(new Date(iso));
}

export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

export function languagePairLabel(
  meeting: Pick<
    MeetingView,
    "mode" | "sourceLanguage" | "targetLanguage" | "languageA" | "languageB"
  >,
): string {
  if (meeting.mode === "BIDIRECTIONAL") {
    return `${languageLabel(meeting.languageA)} ⇄ ${languageLabel(meeting.languageB)}`;
  }

  return `${languageLabel(meeting.sourceLanguage)} → ${languageLabel(meeting.targetLanguage)}`;
}

export function modeLabel(mode: TranslationMode): string {
  return mode === "BIDIRECTIONAL" ? "Bidirecional" : "Idiomas fixos";
}

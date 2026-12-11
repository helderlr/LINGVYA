import type {
  AudioSource as DbAudioSource,
  Meeting,
  MeetingStatus,
  TranslationMode as DbTranslationMode,
} from "@prisma/client";

import type { AudioSource, MeetingListStatus, TranslationMode } from "@/types/meeting";

export type MeetingListItem = {
  id: string;
  title: string;
  mode: TranslationMode;
  sourceLanguage: string;
  targetLanguage: string;
  languageA: string;
  languageB: string;
  status: MeetingListStatus;
  startedAt: string;
  durationSeconds: number;
  recordingEnabled: boolean;
  hasSummary: boolean;
  hasMinutes: boolean;
  summary: null;
  minutes: null;
};

export function toUiMode(mode: DbTranslationMode): TranslationMode {
  return mode;
}

export function toDbMode(mode: TranslationMode): DbTranslationMode {
  return mode;
}

export function toDbAudioSource(source: AudioSource): DbAudioSource {
  switch (source) {
    case "microphone":
      return "MICROPHONE";
    case "shared":
      return "SHARED";
    case "mixed":
      return "MIXED";
  }
}

export function toUiAudioSource(source: DbAudioSource): AudioSource {
  switch (source) {
    case "MICROPHONE":
      return "microphone";
    case "SHARED":
      return "shared";
    case "MIXED":
      return "mixed";
  }
}

export function toListStatus(status: MeetingStatus): MeetingListStatus {
  switch (status) {
    case "RECORDING":
    case "CONNECTING":
    case "AWAITING_PERMISSION":
    case "RECONNECTING":
    case "FINISHING":
    case "PREPARING":
      return "recording";
    case "PAUSED":
      return "paused";
    case "COMPLETED":
      return "completed";
    case "RECOVERABLE_FAILURE":
    case "FATAL_FAILURE":
      return "failed";
  }
}

export function listStatusToDb(status: MeetingListStatus): MeetingStatus[] {
  switch (status) {
    case "recording":
      return [
        "PREPARING",
        "AWAITING_PERMISSION",
        "CONNECTING",
        "RECORDING",
        "RECONNECTING",
        "FINISHING",
      ];
    case "paused":
      return ["PAUSED"];
    case "completed":
      return ["COMPLETED"];
    case "failed":
      return ["RECOVERABLE_FAILURE", "FATAL_FAILURE"];
  }
}

export function mapMeetingToListItem(
  meeting: Meeting,
  flags: { hasSummary?: boolean; hasMinutes?: boolean } = {},
): MeetingListItem {
  const languageA = meeting.languageA ?? meeting.sourceLanguage ?? "";
  const languageB = meeting.languageB ?? meeting.targetLanguage ?? "";

  return {
    id: meeting.id,
    title: meeting.title,
    mode: toUiMode(meeting.sourceMode),
    sourceLanguage: meeting.sourceLanguage ?? languageA,
    targetLanguage: meeting.targetLanguage ?? languageB,
    languageA,
    languageB,
    status: toListStatus(meeting.status),
    startedAt: (meeting.startedAt ?? meeting.createdAt).toISOString(),
    durationSeconds: meeting.durationSeconds,
    recordingEnabled: meeting.recordingEnabled,
    hasSummary: flags.hasSummary ?? false,
    hasMinutes: flags.hasMinutes ?? false,
    summary: null,
    minutes: null,
  };
}

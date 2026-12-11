export const TRANSLATION_MODES = ["FIXED", "BIDIRECTIONAL"] as const;

export type TranslationMode = (typeof TRANSLATION_MODES)[number];

export const ROOM_STATES = [
  "preparing",
  "awaiting_permission",
  "connecting",
  "recording",
  "paused",
  "reconnecting",
  "finishing",
  "completed",
  "recoverable_failure",
  "fatal_failure",
] as const;

export type RoomState = (typeof ROOM_STATES)[number];

export const AUDIO_SOURCES = ["microphone", "shared", "mixed"] as const;

export type AudioSource = (typeof AUDIO_SOURCES)[number];

export const TRANSCRIPT_VIEWS = ["both", "original", "translation"] as const;

export type TranscriptView = (typeof TRANSCRIPT_VIEWS)[number];

export type MeetingListStatus = "recording" | "paused" | "completed" | "failed";

export type MockActionItem = {
  task: string;
  owner: string;
  due: string;
  status: string;
};

export type MockSummary = {
  executive: string;
  topics: string[];
  decisions: string[];
  pending: string[];
  actions: MockActionItem[];
  openQuestions: string[];
  risks: string[];
};

export type MockMinutes = {
  objective: string;
  agenda: string[];
  decisions: string[];
  actions: MockActionItem[];
  pending: string[];
  closing: string;
};

export type MeetingView = {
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
  hasSummary?: boolean;
  hasMinutes?: boolean;
  summary: MockSummary | null;
  minutes: MockMinutes | null;
};

/** @deprecated Prefer MeetingView — mantido para mocks da etapa B. */
export type MockMeeting = MeetingView;

export type TranscriptSegment = {
  id: string;
  sequence: number;
  speakerLabel: string;
  sourceLanguage: string;
  targetLanguage: string;
  sourceText: string;
  translatedText: string;
  confidence: number | null;
  uncertain: boolean;
  partial: boolean;
  startLabel: string;
};

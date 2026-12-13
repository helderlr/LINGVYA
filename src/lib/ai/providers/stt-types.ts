export type SttRequest = {
  audio: Buffer;
  mimeType: string;
  fileName: string;
  languageHint?: string;
  alternativeLanguage?: string;
  detectLanguage?: boolean;
  diarize?: boolean;
  model?: string | null;
  targetLanguage?: string;
};

export type SttResult = {
  text: string;
  language?: string | null;
  confidence?: number | null;
  speakerLabel?: string | null;
  translatedText?: string | null;
  durationSeconds?: number | null;
};

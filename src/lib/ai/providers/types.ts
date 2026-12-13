export type ProviderCapability = {
  audioCapture: boolean;
  transcription: boolean;
  realtimeTranscription: boolean;
  translation: boolean;
  languageId: boolean;
  speakerId: boolean;
  streaming: boolean;
  execution: "api_externa" | "processamento_proprio";
};

export type ConnectionTestResult = {
  ok: boolean;
  latencyMs: number;
  message: string;
};

export type FeatureName =
  | "TRANSCRIPTION"
  | "TRANSLATION"
  | "REALTIME_AUDIO"
  | "LANGUAGE_ID"
  | "SPEAKER_ID";

export interface AiProviderAdapter {
  readonly code: string;
  readonly name: string;
  readonly capabilities: ProviderCapability;
  readonly docsUrl: string;
  testConnection(apiKey: string | null): Promise<ConnectionTestResult>;
}

export const CAPABILITY_LABELS: Record<keyof ProviderCapability, string> = {
  audioCapture: "Captura/processamento de áudio",
  transcription: "Transcrição",
  realtimeTranscription: "Transcrição em tempo real",
  translation: "Tradução",
  languageId: "Identificação de idioma",
  speakerId: "Identificação de locutores",
  streaming: "Streaming",
  execution: "Modo de execução",
};

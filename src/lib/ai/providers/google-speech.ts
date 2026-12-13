import type { AiProviderAdapter, ConnectionTestResult } from "@/lib/ai/providers/types";

/** Docs: https://cloud.google.com/speech-to-text/docs */
export const GoogleSpeechProvider: AiProviderAdapter = {
  code: "google-speech",
  name: "Google Cloud Speech-to-Text",
  docsUrl: "https://cloud.google.com/speech-to-text/docs",
  capabilities: {
    audioCapture: true,
    transcription: true,
    realtimeTranscription: true,
    translation: false,
    languageId: true,
    speakerId: true,
    streaming: true,
    execution: "api_externa",
  },
  async testConnection(apiKey): Promise<ConnectionTestResult> {
    const started = Date.now();
    if (!apiKey) {
      return { ok: false, latencyMs: 0, message: "Informe uma API key do Google Cloud Speech." };
    }
    const url = `https://speech.googleapis.com/v1/operations?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(url);
    const latencyMs = Date.now() - started;
    if (!response.ok) {
      return { ok: false, latencyMs, message: `HTTP ${response.status} em GET speech.googleapis.com/v1/operations` };
    }
    return { ok: true, latencyMs, message: "Speech-to-Text API respondeu." };
  },
};

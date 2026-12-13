import type { AiProviderAdapter, ConnectionTestResult } from "@/lib/ai/providers/types";

/** Whisper hospedado via OpenAI: modelo whisper-1 em /v1/audio/transcriptions */
export const WhisperProvider: AiProviderAdapter = {
  code: "whisper",
  name: "Whisper",
  docsUrl: "https://platform.openai.com/docs/models/whisper-1",
  capabilities: {
    audioCapture: true,
    transcription: true,
    realtimeTranscription: false,
    translation: true,
    languageId: false,
    speakerId: false,
    streaming: false,
    execution: "api_externa",
  },
  async testConnection(apiKey): Promise<ConnectionTestResult> {
    const started = Date.now();
    if (!apiKey) {
      return { ok: false, latencyMs: 0, message: "Usa a mesma chave OpenAI (whisper-1)." };
    }
    const response = await fetch("https://api.openai.com/v1/models/whisper-1", {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    const latencyMs = Date.now() - started;
    if (!response.ok) {
      return { ok: false, latencyMs, message: `HTTP ${response.status} em GET /v1/models/whisper-1` };
    }
    return { ok: true, latencyMs, message: "Modelo whisper-1 visível na conta OpenAI." };
  },
};

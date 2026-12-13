import type { AiProviderAdapter, ConnectionTestResult } from "@/lib/ai/providers/types";

/** Docs: https://platform.openai.com/docs/api-reference/audio */
export const OpenAIAudioProvider: AiProviderAdapter = {
  code: "openai-audio",
  name: "OpenAI Audio API",
  docsUrl: "https://platform.openai.com/docs/api-reference/audio",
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
      return { ok: false, latencyMs: 0, message: "Credencial ausente." };
    }
    const response = await fetch("https://api.openai.com/v1/models", {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    const latencyMs = Date.now() - started;
    if (!response.ok) {
      return { ok: false, latencyMs, message: `HTTP ${response.status}` };
    }
    return {
      ok: true,
      latencyMs,
      message: "API acessível. Transcrição: POST /v1/audio/transcriptions; tradução: POST /v1/audio/translations.",
    };
  },
};

import type { AiProviderAdapter, ConnectionTestResult } from "@/lib/ai/providers/types";

/** Docs: https://developers.openai.com/api/docs/guides/realtime-translation */
export const OpenAIRealtimeProvider: AiProviderAdapter = {
  code: "openai-realtime",
  name: "OpenAI Realtime",
  docsUrl: "https://developers.openai.com/api/docs/guides/realtime-translation",
  capabilities: {
    audioCapture: true,
    transcription: true,
    realtimeTranscription: true,
    translation: true,
    languageId: false,
    speakerId: false,
    streaming: true,
    execution: "api_externa",
  },
  async testConnection(apiKey): Promise<ConnectionTestResult> {
    const started = Date.now();
    if (!apiKey) {
      return { ok: false, latencyMs: 0, message: "Credencial ausente (OPENAI_API_KEY ou chave guardada)." };
    }
    const response = await fetch("https://api.openai.com/v1/models", {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    const latencyMs = Date.now() - started;
    if (!response.ok) {
      return { ok: false, latencyMs, message: `HTTP ${response.status} em GET /v1/models` };
    }
    return { ok: true, latencyMs, message: "GET /v1/models ok (Realtime usa /v1/realtime/translations)." };
  },
};

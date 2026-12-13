import type { AiProviderAdapter, ConnectionTestResult } from "@/lib/ai/providers/types";

/** Docs: https://developers.deepgram.com/docs/stt */
export const DeepgramProvider: AiProviderAdapter = {
  code: "deepgram",
  name: "Deepgram",
  docsUrl: "https://developers.deepgram.com/docs/stt",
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
      return { ok: false, latencyMs: 0, message: "Informe o token Deepgram." };
    }
    const response = await fetch("https://api.deepgram.com/v1/projects", {
      headers: { Authorization: `Token ${apiKey}` },
    });
    const latencyMs = Date.now() - started;
    if (!response.ok) {
      return { ok: false, latencyMs, message: `HTTP ${response.status} em GET /v1/projects` };
    }
    return { ok: true, latencyMs, message: "GET /v1/projects ok." };
  },
};

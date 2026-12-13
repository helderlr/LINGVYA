import type { AiProviderAdapter, ConnectionTestResult } from "@/lib/ai/providers/types";

/**
 * Moonshine (Useful Sensors): STT local/próprio.
 * Não há tarifa de API oficial; custo = CPU/GPU e hospedagem.
 * Docs: https://github.com/usefulsensors/moonshine
 */
export const MoonshineProvider: AiProviderAdapter = {
  code: "moonshine",
  name: "Moonshine AI",
  docsUrl: "https://github.com/usefulsensors/moonshine",
  capabilities: {
    audioCapture: true,
    transcription: true,
    realtimeTranscription: true,
    translation: false,
    languageId: false,
    speakerId: false,
    streaming: true,
    execution: "processamento_proprio",
  },
  async testConnection(apiKey): Promise<ConnectionTestResult> {
    const started = Date.now();
    const endpoint = process.env.MOONSHINE_ENDPOINT?.trim() || apiKey;
    if (!endpoint) {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        message:
          "Sem endpoint próprio. Defina MOONSHINE_ENDPOINT (URL do worker) ou rode inferência local. Custo = infra, não lista de preços de API.",
      };
    }
    try {
      const response = await fetch(endpoint, { method: "GET" });
      return {
        ok: response.ok,
        latencyMs: Date.now() - started,
        message: response.ok ? "Endpoint Moonshine respondeu." : `HTTP ${response.status} no worker próprio`,
      };
    } catch (error) {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        message: error instanceof Error ? error.message : "Falha ao contactar o worker Moonshine.",
      };
    }
  },
};

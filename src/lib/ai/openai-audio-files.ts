import type { SttRequest, SttResult } from "@/lib/ai/providers/stt-types";

const OPENAI_BASE = "https://api.openai.com/v1";

function formFromRequest(input: SttRequest, model: string, extra?: Record<string, string>) {
  const blob = new Blob([new Uint8Array(input.audio)], { type: input.mimeType || "audio/webm" });
  const form = new FormData();
  form.append("file", blob, input.fileName || "chunk.webm");
  form.append("model", model);
  if (extra) {
    for (const [key, value] of Object.entries(extra)) {
      form.append(key, value);
    }
  }
  return form;
}

export async function openaiTranscribeFile(
  apiKey: string,
  input: SttRequest,
  model: string,
): Promise<SttResult> {
  const form = formFromRequest(input, model, {
    response_format: "verbose_json",
  });
  if (input.languageHint) {
    form.append("language", input.languageHint.split("-")[0] ?? input.languageHint);
  }
  const response = await fetch(`${OPENAI_BASE}/audio/transcriptions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });
  const payload = (await response.json()) as {
    text?: string;
    language?: string;
    duration?: number;
    error?: { message?: string };
  };
  if (!response.ok) {
    throw new Error(payload.error?.message ?? `OpenAI transcriptions HTTP ${response.status}`);
  }
  return {
    text: payload.text?.trim() ?? "",
    language: payload.language ?? null,
    durationSeconds: payload.duration ?? null,
  };
}

/** POST /v1/audio/translations — saída em inglês (documentação OpenAI). */
export async function openaiTranslateFile(
  apiKey: string,
  input: SttRequest,
  model: string,
): Promise<SttResult> {
  const form = formFromRequest(input, model);
  const response = await fetch(`${OPENAI_BASE}/audio/translations`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });
  const payload = (await response.json()) as {
    text?: string;
    error?: { message?: string };
  };
  if (!response.ok) {
    throw new Error(payload.error?.message ?? `OpenAI translations HTTP ${response.status}`);
  }
  return { text: payload.text?.trim() ?? "", translatedText: payload.text?.trim() ?? "", language: "en" };
}

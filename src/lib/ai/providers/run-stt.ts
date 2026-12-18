import { openaiTranscribeFile, openaiTranslateFile } from "@/lib/ai/openai-audio-files";
import { getApiKeyForProvider } from "@/lib/ai/providers/manager";
import type { SttRequest, SttResult } from "@/lib/ai/providers/stt-types";

function googleModel(model: string | null | undefined): string {
  if (!model || model === "latest_long" || model === "latest_short") {
    return "default";
  }
  return model;
}

export async function runTranscription(code: string, input: SttRequest): Promise<SttResult> {
  const apiKey = await getApiKeyForProvider(code);
  if (!apiKey) {
    throw new Error(`Credencial ausente para ${code}.`);
  }

  if (code === "openai-audio") {
    return openaiTranscribeFile(apiKey, input, input.model || "gpt-transcribe");
  }
  if (code === "whisper" || code === "openai-realtime") {
    return openaiTranscribeFile(apiKey, input, input.model || "whisper-1");
  }
  if (code === "deepgram") {
    return transcribeDeepgram(apiKey, input);
  }
  if (code === "google-speech") {
    return transcribeGoogle(apiKey, input);
  }
  if (code === "moonshine") {
    return transcribeMoonshine(apiKey, input);
  }
  throw new Error(`Transcrição não implementada para ${code}.`);
}

export async function runAudioTranslation(code: string, input: SttRequest): Promise<SttResult> {
  const apiKey = await getApiKeyForProvider(code === "openai-realtime" ? "openai-audio" : code);
  if (!apiKey) {
    throw new Error("Credencial OpenAI ausente para /v1/audio/translations.");
  }
  const model = code === "openai-audio" ? input.model || "whisper-1" : "whisper-1";
  return openaiTranslateFile(apiKey, input, model);
}

function cleanAudioMime(mimeType: string | undefined): string {
  const base = (mimeType || "audio/webm").split(";")[0]?.trim().toLowerCase() || "audio/webm";
  if (base.includes("webm")) return "audio/webm";
  if (base.includes("ogg")) return "audio/ogg";
  if (base.includes("mp4") || base.includes("m4a") || base.includes("aac")) return "audio/mp4";
  if (base.includes("mpeg") || base.includes("mp3")) return "audio/mpeg";
  if (base.includes("wav")) return "audio/wav";
  return base;
}

async function transcribeDeepgram(apiKey: string, input: SttRequest): Promise<SttResult> {
  const params = new URLSearchParams({ model: input.model || "nova-2" });
  if (input.detectLanguage) {
    params.set("detect_language", "true");
  } else if (input.languageHint) {
    // Deepgram espera código curto (en, pt, etc.).
    params.set("language", input.languageHint.split("-")[0]?.toLowerCase() || input.languageHint);
  }
  if (input.diarize) {
    params.set("diarize", "true");
  }
  const contentType = cleanAudioMime(input.mimeType);
  const response = await fetch(`https://api.deepgram.com/v1/listen?${params}`, {
    method: "POST",
    headers: {
      Authorization: `Token ${apiKey}`,
      "Content-Type": contentType,
    },
    body: new Uint8Array(input.audio),
  });
  const payload = (await response.json()) as {
    err_msg?: string;
    error?: string;
    results?: {
      channels?: Array<{
        detected_language?: string;
        alternatives?: Array<{
          transcript?: string;
          confidence?: number;
          words?: Array<{ speaker?: number }>;
        }>;
      }>;
    };
  };
  if (!response.ok) {
    throw new Error(payload.err_msg || payload.error || `Deepgram HTTP ${response.status}`);
  }
  const channel = payload.results?.channels?.[0];
  const alt = channel?.alternatives?.[0];
  const speaker = alt?.words?.find((word) => word.speaker != null)?.speaker;
  return {
    text: alt?.transcript?.trim() ?? "",
    language: channel?.detected_language ?? null,
    confidence: alt?.confidence ?? null,
    speakerLabel: speaker == null ? null : `Locutor ${speaker + 1}`,
  };
}

async function transcribeGoogle(apiKey: string, input: SttRequest): Promise<SttResult> {
  const languageCode = input.languageHint || "pt-BR";
  const config: Record<string, unknown> = {
    encoding: "WEBM_OPUS",
    sampleRateHertz: 48000,
    languageCode,
    model: googleModel(input.model),
    enableAutomaticPunctuation: true,
  };
  if (input.detectLanguage && input.alternativeLanguage) {
    config.alternativeLanguageCodes = [input.alternativeLanguage];
  }
  if (input.diarize) {
    config.diarizationConfig = {
      enableSpeakerDiarization: true,
      minSpeakerCount: 1,
      maxSpeakerCount: 6,
    };
  }
  const response = await fetch(
    `https://speech.googleapis.com/v1/speech:recognize?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        config,
        audio: { content: input.audio.toString("base64") },
      }),
    },
  );
  const payload = (await response.json()) as {
    error?: { message?: string };
    results?: Array<{
      languageCode?: string;
      alternatives?: Array<{
        transcript?: string;
        confidence?: number;
        words?: Array<{ speakerTag?: number }>;
      }>;
    }>;
  };
  if (!response.ok) {
    throw new Error(payload.error?.message ?? `Google Speech HTTP ${response.status}`);
  }
  const result = payload.results?.[0];
  const alt = result?.alternatives?.[0];
  const speaker = alt?.words?.find((word) => word.speakerTag)?.speakerTag;
  return {
    text: (payload.results ?? []).map((row) => row.alternatives?.[0]?.transcript ?? "").join(" ").trim(),
    language: result?.languageCode ?? null,
    confidence: alt?.confidence ?? null,
    speakerLabel: speaker == null ? null : `Locutor ${speaker}`,
  };
}

async function transcribeMoonshine(endpointOrKey: string, input: SttRequest): Promise<SttResult> {
  const endpoint = process.env.MOONSHINE_ENDPOINT?.trim() || endpointOrKey;
  const blob = new Blob([new Uint8Array(input.audio)], { type: input.mimeType || "audio/webm" });
  const form = new FormData();
  form.append("file", blob, input.fileName || "chunk.webm");
  const response = await fetch(endpoint, { method: "POST", body: form });
  const payload = (await response.json().catch(() => ({}))) as {
    text?: string;
    transcript?: string;
    error?: string;
  };
  if (!response.ok) {
    throw new Error(payload.error ?? `Moonshine worker HTTP ${response.status}`);
  }
  return { text: (payload.text || payload.transcript || "").trim() };
}

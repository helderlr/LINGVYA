import { getApiKeyForProvider, resolveProviderForFeature } from "@/lib/ai/providers/manager";

export type LiveEngine = "openai-webrtc" | "chunked-stt";

export type LivePipeline = {
  engine: LiveEngine;
  transcriptionCode: string;
  transcriptionName: string;
  translationCode: string | null;
  translationName: string | null;
  detectLanguage: boolean;
  diarize: boolean;
  translateAudio: boolean;
  translationNote: string | null;
};

function iso6391(code: string | undefined): string | null {
  if (!code) return null;
  const base = code.split("-")[0]?.toLowerCase();
  return base || null;
}

export async function resolveLivePipeline(input: {
  translationEnabled: boolean;
  targetLanguage?: string;
}): Promise<LivePipeline> {
  const transcription = await resolveProviderForFeature("TRANSCRIPTION");
  const translation = input.translationEnabled
    ? await resolveProviderForFeature("TRANSLATION")
    : null;
  const realtime = await resolveProviderForFeature("REALTIME_AUDIO");
  const languageId = await resolveProviderForFeature("LANGUAGE_ID");
  const speakerId = await resolveProviderForFeature("SPEAKER_ID");

  const liveCode = realtime?.adapter.code ?? transcription?.adapter.code ?? "openai-realtime";
  const liveName = realtime?.adapter.name ?? transcription?.adapter.name ?? "OpenAI Realtime";
  const realtimeKey = liveCode === "openai-realtime" ? await getApiKeyForProvider("openai-realtime") : null;

  const useWebrtc = liveCode === "openai-realtime" && Boolean(realtimeKey);

  const sttFromLive =
    realtime?.adapter.capabilities.transcription && liveCode !== "openai-realtime"
      ? { code: liveCode, name: liveName }
      : null;
  const sttCode = sttFromLive?.code ?? transcription?.adapter.code ?? liveCode;
  const sttName = sttFromLive?.name ?? transcription?.adapter.name ?? liveName;

  const detectLanguage = Boolean(
    languageId && (languageId.adapter.code === sttCode || languageId.adapter.capabilities.languageId),
  ) && (sttCode === "google-speech" || sttCode === "deepgram");

  const diarize =
    Boolean(speakerId && speakerId.adapter.code === sttCode) &&
    (sttCode === "google-speech" || sttCode === "deepgram");

  const translationCode = translation?.adapter.code ?? null;
  const canFileTranslate =
    translationCode === "openai-audio" ||
    translationCode === "whisper" ||
    (translationCode === "openai-realtime" && !useWebrtc);
  const targetEn = iso6391(input.targetLanguage) === "en";
  const translateAudio = Boolean(input.translationEnabled && canFileTranslate && (targetEn || translationCode !== "openai-realtime"));

  let translationNote: string | null = null;
  if (input.translationEnabled && !useWebrtc) {
    if (!translation || !translation.adapter.capabilities.translation) {
      translationNote = `${sttName} transcreve; este provedor não traduz. Ative um provedor de tradução (OpenAI Realtime ou Audio).`;
    } else if (translationCode === "openai-audio" || translationCode === "whisper") {
      if (!targetEn) {
        translationNote =
          "POST /v1/audio/translations (whisper) devolve inglês. Para outros idiomas de saída, use OpenAI Realtime.";
      }
    }
  }

  return {
    engine: useWebrtc ? "openai-webrtc" : "chunked-stt",
    transcriptionCode: useWebrtc ? "openai-realtime" : sttCode,
    transcriptionName: useWebrtc ? "OpenAI Realtime" : sttName,
    translationCode: useWebrtc ? "openai-realtime" : translationCode,
    translationName: useWebrtc ? "OpenAI Realtime" : translation?.adapter.name ?? null,
    detectLanguage,
    diarize,
    translateAudio: Boolean(translateAudio && targetEn),
    translationNote,
  };
}

/** Idiomas de saída documentados para gpt-realtime-translate (cookbook OpenAI). */
export const REALTIME_OUTPUT_LANGUAGES = [
  "en",
  "es",
  "pt",
  "fr",
  "ja",
  "ru",
  "zh",
  "de",
  "ko",
  "hi",
  "id",
  "vi",
  "it",
] as const;

export type RealtimeOutputLanguage = (typeof REALTIME_OUTPUT_LANGUAGES)[number];

const BCP47_TO_OUTPUT: Record<string, RealtimeOutputLanguage> = {
  "en-US": "en",
  "en-GB": "en",
  en: "en",
  "es-ES": "es",
  "es-MX": "es",
  es: "es",
  "pt-BR": "pt",
  "pt-PT": "pt",
  pt: "pt",
  "fr-FR": "fr",
  fr: "fr",
  "ja-JP": "ja",
  ja: "ja",
  "ru-RU": "ru",
  ru: "ru",
  "zh-CN": "zh",
  "zh-TW": "zh",
  zh: "zh",
  "de-DE": "de",
  de: "de",
  "ko-KR": "ko",
  ko: "ko",
  "hi-IN": "hi",
  hi: "hi",
  "id-ID": "id",
  id: "id",
  "vi-VN": "vi",
  vi: "vi",
  "it-IT": "it",
  it: "it",
};

export function toRealtimeOutputLanguage(code: string): RealtimeOutputLanguage | null {
  const normalized = code.trim();
  if ((REALTIME_OUTPUT_LANGUAGES as readonly string[]).includes(normalized)) {
    return normalized as RealtimeOutputLanguage;
  }
  const direct = BCP47_TO_OUTPUT[normalized];
  if (direct) {
    return direct;
  }
  const base = normalized.split("-")[0]?.toLowerCase();
  if (base && (REALTIME_OUTPUT_LANGUAGES as readonly string[]).includes(base)) {
    return base as RealtimeOutputLanguage;
  }
  return BCP47_TO_OUTPUT[base ?? ""] ?? null;
}

export function assertRealtimeOutputLanguage(code: string): RealtimeOutputLanguage {
  const mapped = toRealtimeOutputLanguage(code);
  if (!mapped) {
    throw new Error(
      `O idioma "${code}" não está entre os idiomas de saída do gpt-realtime-translate.`,
    );
  }
  return mapped;
}

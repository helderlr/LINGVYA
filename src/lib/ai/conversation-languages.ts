/** Idiomas da sala bidirecional: só saídas confirmadas do gpt-realtime-translate. */
export const CONVERSATION_LANGUAGES = [
  { code: "pt-BR", label: "Português (Brasil)", short: "Português", flag: "🇧🇷" },
  { code: "en-US", label: "English (United States)", short: "Inglês", flag: "🇺🇸" },
  { code: "es-ES", label: "Español", short: "Espanhol", flag: "🇪🇸" },
  { code: "fr-FR", label: "Français", short: "Francês", flag: "🇫🇷" },
  { code: "de-DE", label: "Deutsch", short: "Alemão", flag: "🇩🇪" },
  { code: "it-IT", label: "Italiano", short: "Italiano", flag: "🇮🇹" },
  { code: "ja-JP", label: "日本語", short: "Japonês", flag: "🇯🇵" },
  { code: "ko-KR", label: "한국어", short: "Coreano", flag: "🇰🇷" },
  { code: "zh-CN", label: "中文", short: "Chinês", flag: "🇨🇳" },
  { code: "ru-RU", label: "Русский", short: "Russo", flag: "🇷🇺" },
  { code: "hi-IN", label: "हिन्दी", short: "Hindi", flag: "🇮🇳" },
  { code: "id-ID", label: "Bahasa Indonesia", short: "Indonésio", flag: "🇮🇩" },
  { code: "vi-VN", label: "Tiếng Việt", short: "Vietnamita", flag: "🇻🇳" },
] as const;

export type ConversationLanguageCode = (typeof CONVERSATION_LANGUAGES)[number]["code"];

export function conversationLanguage(code: string) {
  return CONVERSATION_LANGUAGES.find((item) => item.code === code) ?? CONVERSATION_LANGUAGES[0];
}

export function languageWithFlag(code: string) {
  const item = conversationLanguage(code);
  return `${item.flag} ${item.label}`;
}

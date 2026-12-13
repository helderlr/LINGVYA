import { CONVERSATION_LANGUAGES } from "@/lib/ai/conversation-languages";

export const DEMO_NOTICE =
  "Demonstração. Estes dados são simulados. Microfone, tradução, gravação e conta ainda não estão ligados.";

export const LANGUAGE_LIST_NOTICE =
  "Idiomas da conversa ao vivo, com bandeira. Só saídas confirmadas do provedor de tradução.";

export const MOCK_LANGUAGES = CONVERSATION_LANGUAGES;

export type LanguageCode = (typeof MOCK_LANGUAGES)[number]["code"];

const labels = new Map<string, string>(
  MOCK_LANGUAGES.map((language) => [language.code, language.label]),
);

export function languageLabel(code: string): string {
  return labels.get(code) ?? code;
}

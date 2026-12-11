export const DEMO_NOTICE =
  "Demonstração. Estes dados são simulados. Microfone, tradução, gravação e conta ainda não estão ligados.";

export const LANGUAGE_LIST_NOTICE =
  "Lista ilustrativa. Os idiomas aceitos pelo provedor serão confirmados na integração, antes de qualquer sessão real.";

export const MOCK_LANGUAGES = [
  { code: "pt-BR", label: "Português (Brasil)" },
  { code: "en-US", label: "English (United States)" },
  { code: "es-ES", label: "Español" },
  { code: "ja-JP", label: "日本語" },
  { code: "fr-FR", label: "Français" },
  { code: "de-DE", label: "Deutsch" },
  { code: "zh-CN", label: "中文" },
  { code: "it-IT", label: "Italiano" },
] as const;

export type LanguageCode = (typeof MOCK_LANGUAGES)[number]["code"];

const labels = new Map<string, string>(
  MOCK_LANGUAGES.map((language) => [language.code, language.label]),
);

export function languageLabel(code: string): string {
  return labels.get(code) ?? code;
}

import languages from "../../../data/reference/languages.json" with { type: "json" };
import en from "./messages/en.json" with { type: "json" };
import hi from "./messages/hi.json" with { type: "json" };
import ta from "./messages/ta.json" with { type: "json" };

export type MessageKey = keyof typeof en;

/** Languages with a message catalogue. Add a JSON file here to translate another. */
const catalogues: Record<string, Partial<Record<MessageKey, string>>> = { en, hi, ta };

export const LANGUAGES = languages as { code: string; name: string; nativeName: string; dir: "ltr" | "rtl" }[];
export const DEFAULT_LOCALE = "en";

export const isLocale = (code: string) => LANGUAGES.some((l) => l.code === code);
export const isTranslated = (code: string) => code in catalogues;
export const language = (code: string) => LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0]!;

export function translator(locale: string) {
  return (key: MessageKey): string => catalogues[locale]?.[key] ?? en[key];
}

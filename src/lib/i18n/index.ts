import languages from "../../../data/reference/languages.json" with { type: "json" };
import en from "./messages/en.json" with { type: "json" };
import asm from "./messages/as.json" with { type: "json" };
import bn from "./messages/bn.json" with { type: "json" };
import doi from "./messages/doi.json" with { type: "json" };
import gom from "./messages/gom.json" with { type: "json" };
import gu from "./messages/gu.json" with { type: "json" };
import hi from "./messages/hi.json" with { type: "json" };
import kn from "./messages/kn.json" with { type: "json" };
import mai from "./messages/mai.json" with { type: "json" };
import ml from "./messages/ml.json" with { type: "json" };
import mr from "./messages/mr.json" with { type: "json" };
import ne from "./messages/ne.json" with { type: "json" };
import ory from "./messages/or.json" with { type: "json" };
import pa from "./messages/pa.json" with { type: "json" };
import sa from "./messages/sa.json" with { type: "json" };
import sd from "./messages/sd.json" with { type: "json" };
import ta from "./messages/ta.json" with { type: "json" };
import te from "./messages/te.json" with { type: "json" };
import ur from "./messages/ur.json" with { type: "json" };

export type MessageKey = keyof typeof en;

/** Languages with a message catalogue. Add a JSON file here to translate another. */
const catalogues: Record<string, Partial<Record<MessageKey, string>>> = { en, as: asm, bn, doi, gom, gu, hi, kn, mai, ml, mr, ne, or: ory, pa, sa, sd, ta, te, ur };

export const LANGUAGES = languages as { code: string; name: string; nativeName: string; dir: "ltr" | "rtl" }[];
export const DEFAULT_LOCALE = "en";

export const isLocale = (code: string) => LANGUAGES.some((l) => l.code === code);
export const isTranslated = (code: string) => code in catalogues;
export const language = (code: string) => LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0]!;

export function translator(locale: string) {
  return (key: MessageKey): string => catalogues[locale]?.[key] ?? en[key];
}

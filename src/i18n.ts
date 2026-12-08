import { useLocalStorage } from "@vueuse/core";
import { createI18n } from "vue-i18n";
import ja from "./locales/ja.json";
import zhCN from "./locales/zh-CN.json";

export const languages = { en: "English", "zh-CN": "简体中文", ja: "日本語" } as const;
export type Locale = keyof typeof languages;
export const languageStorageKey = "m5stack-product-shelf.language";

export function isLocale(value: string): value is Locale {
  return Object.hasOwn(languages, value);
}

export function preferredLocale(saved: string, browserLanguages = navigator.languages): Locale {
  if (isLocale(saved)) return saved;
  for (const tag of browserLanguages.length ? browserLanguages : [navigator.language]) {
    const language = tag.toLowerCase().split("-")[0];
    if (language === "zh") return "zh-CN";
    if (language === "en" || language === "ja") return language;
  }
  return "en";
}

export function useLanguagePreference() {
  return useLocalStorage(languageStorageKey, "", { writeDefaults: false });
}

export function createShelfI18n(locale: Locale = "en") {
  return createI18n({
    legacy: false,
    locale,
    fallbackLocale: "en",
    fallbackFormat: true,
    missingWarn: false,
    fallbackWarn: false,
    messages: { en: {}, "zh-CN": zhCN, ja },
  });
}

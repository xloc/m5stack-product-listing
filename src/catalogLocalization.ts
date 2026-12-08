import terms from "./data/catalog-terms.json";
import en from "./data/catalog-locales/en.json";
import ja from "./data/catalog-locales/ja.json";
import type { Product } from "./catalog";

const features: Record<string, string[]> = terms.features;
const specifications: Record<string, string[]> = terms.specifications;
type LocalizedProduct = {
  summary: string;
  source: { type: string; url: string };
};
const localizedProducts: Record<string, Record<string, LocalizedProduct>> = { en, ja };

export function featureLabel(feature: string, locale: string) {
  return features[feature]?.[locale === "en" ? 0 : locale === "ja" ? 1 : -1] ?? feature;
}

export function specificationLabel(label: string, locale: string) {
  const translated = specifications[label]?.[locale === "en" ? 0 : locale === "ja" ? 1 : -1];
  return translated ?? featureLabel(label, locale);
}

export function productSummary(product: Product, locale: string) {
  const localized = localizedProducts[locale]?.[product.id];
  if (localized) return { text: localized.summary, lang: locale };
  return { text: product.summary, lang: /\p{Script=Han}/u.test(product.summary) ? "zh-CN" : "en" };
}

export function productDocs(product: Product, locale: string) {
  const localized = localizedProducts[locale]?.[product.id];
  return localized?.source.type === "official-docs" ? localized.source.url : product.docs;
}

export function catalogSearchTerms(product: Product) {
  return [
    ...product.features.flatMap((feature) => features[feature] ?? []),
    localizedProducts.en[product.id]?.summary,
    localizedProducts.ja[product.id]?.summary,
  ];
}

import terms from "./data/catalog-terms.json";
import en from "./data/catalog-locales/en.json";
import ja from "./data/catalog-locales/ja.json";
import type { Product } from "./catalog";
import type { Locale } from "./i18n";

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

export type SpecificationTranslations = {
  labels: Readonly<Record<string, string>>;
  values: Readonly<Record<string, string>>;
  official?: ReadonlyMap<string, SpecificationOverrideRow>;
  contextual?: ReadonlyMap<string, SpecificationOverrideRow>;
  officialSource?: string;
};
type SpecificationOverrideRow = readonly [string, string, string | null, string | null];
type ProductSpecificationOverrides = {
  source?: string;
  rows?: SpecificationOverrideRow[];
  contextualRows?: SpecificationOverrideRow[];
};
const automaticSpecifications = import.meta.glob<{ default: SpecificationTranslations }>(
  "./data/catalog-locales/automatic-specifications/*.json",
);
const specificationOverrides = import.meta.glob<{
  default: Record<string, ProductSpecificationOverrides>;
}>("./data/catalog-locales/specification-overrides/*/*.json");

function indexSpecifications(rows?: SpecificationOverrideRow[]) {
  return rows && new Map(rows.map((row) => [JSON.stringify(row.slice(0, 2)), row]));
}

export async function loadSpecificationTranslations(
  locale: Locale,
  { id, category }: Pick<Product, "id" | "category">,
) {
  const [automaticResult, overridesResult] = await Promise.allSettled([
    automaticSpecifications[`./data/catalog-locales/automatic-specifications/${locale}.json`]?.(),
    specificationOverrides[
      `./data/catalog-locales/specification-overrides/${locale}/${category}.json`
    ]?.(),
  ]);
  const automatic = automaticResult.status === "fulfilled" ? automaticResult.value : undefined;
  const overrides = overridesResult.status === "fulfilled" ? overridesResult.value : undefined;
  const product = overrides?.default[id];
  if (!automatic && !product) return;
  return {
    labels: automatic?.default.labels ?? {},
    values: automatic?.default.values ?? {},
    official: indexSpecifications(product?.rows),
    contextual: indexSpecifications(product?.contextualRows),
    officialSource: product?.source,
  };
}

function lookup(original: string, dictionary?: Readonly<Record<string, string>>) {
  return dictionary && Object.hasOwn(dictionary, original) ? dictionary[original] : undefined;
}

export function localizeSpecification(
  row: Product["specs"][number],
  locale: Locale,
  translations?: SpecificationTranslations,
) {
  const [label, value] = row;
  const key = JSON.stringify(row);
  const official = translations?.official?.get(key);
  const contextual = translations?.contextual?.get(key);
  const column = locale === "en" ? 0 : locale === "ja" ? 1 : -1;
  const trustedLabel =
    official?.[2] ?? specifications[label]?.[column] ?? features[label]?.[column];
  const trustedValue = official?.[3] ?? undefined;
  const machineLabel = contextual?.[2] ?? lookup(label, translations?.labels);
  const machineValue = contextual?.[3] ?? lookup(value, translations?.values);
  return {
    label: trustedLabel ?? machineLabel ?? label,
    value: trustedValue ?? machineValue ?? value,
    machineLabel:
      trustedLabel === undefined && machineLabel !== undefined && machineLabel !== label,
    machineValue:
      trustedValue === undefined && machineValue !== undefined && machineValue !== value,
  };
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

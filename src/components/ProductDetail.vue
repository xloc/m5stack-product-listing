<script setup lang="ts">
import { computed, ref, shallowRef, watch } from "vue";
import { IconBook2, IconChevronLeft, IconExternalLink, IconPhotoOff } from "@tabler/icons-vue";
import { useI18n } from "vue-i18n";
import {
  categoryLabel,
  featureGroup,
  featureGroupColors,
  groupLabels,
  groups,
  imageClipPath,
  imageUrl,
  type Product,
} from "../catalog";
import {
  featureLabel,
  loadSpecificationTranslations,
  localizeSpecification,
  productDocs,
  productSummary,
  type SpecificationTranslations,
} from "../catalogLocalization";
import type { Locale } from "../i18n";
import { groupSpecifications, highlightSpecifications } from "../productSpecifications";
import AutomaticTranslationIcon from "./AutomaticTranslationIcon.vue";
import LanguageSelect from "./LanguageSelect.vue";
import ProductImageLabels from "./ProductImageLabels.vue";

const props = defineProps<{ product?: Product }>();
const emit = defineEmits<{ back: [] }>();
const language = defineModel<Locale>("language", { required: true });
const { t } = useI18n({ useScope: "global" });
const failed = ref(false);
const summary = computed(() => props.product && productSummary(props.product, language.value));
const releaseDate = computed(() => {
  const date = props.product?.releaseDate;
  if (!date) return;
  return new Intl.DateTimeFormat(language.value, { dateStyle: "medium", timeZone: "UTC" }).format(
    new Date(date),
  );
});
const translations = shallowRef<SpecificationTranslations>();
const documentation = computed(
  () =>
    translations.value?.officialSource ??
    (props.product && productDocs(props.product, language.value)),
);
watch(
  language,
  async (locale, _previous, onCleanup) => {
    translations.value = undefined;
    const product = props.product;
    if (locale === "zh-CN" || !product?.specs.length) return;
    let current = true;
    onCleanup(() => (current = false));
    const loaded = await loadSpecificationTranslations(locale, product).catch(() => undefined);
    if (current) translations.value = loaded;
  },
  { immediate: true },
);
const localize = (row: Product["specs"][number]) =>
  localizeSpecification(row, language.value, translations.value);
const specificationGroups = computed(() =>
  groupSpecifications(props.product?.specs ?? []).map(({ label, rows }) => ({
    label,
    rows: rows.map(localize),
  })),
);
const highlights = computed(() =>
  props.product
    ? highlightSpecifications(
        props.product,
        (message, values) => (values ? t(message, values) : t(message)),
        localize,
      )
    : [],
);
const featureGroupOrder = [
  "compute",
  ...groups.filter((id) => id !== "featured" && id !== "compute"),
] as const;
const featureSections = computed(() =>
  featureGroupOrder
    .map((id) => ({
      id,
      name: groupLabels[id],
      features: props.product?.features.filter((feature) => featureGroup(feature) === id) ?? [],
    }))
    .filter(({ features }) => features.length),
);
const actionClass =
  "inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-neutral-200 px-3 text-sm hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-accent";
</script>

<template>
  <main id="details" class="flex min-h-dvh flex-col bg-white">
    <header class="mx-auto flex h-14 w-full max-w-7xl items-center px-4 sm:h-16 sm:px-6 lg:px-8">
      <button type="button" class="h-11" :class="actionClass" @click="emit('back')">
        <IconChevronLeft :size="16" aria-hidden="true" />
        {{ t("Back to shelf") }}
      </button>
      <LanguageSelect v-model="language" class="ml-auto" />
    </header>
    <template v-if="product">
      <div class="mx-auto grid w-full max-w-7xl lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <figure
          class="relative isolate mx-auto aspect-[5/4] min-h-60 w-full min-w-0 max-w-[30rem] overflow-hidden lg:aspect-auto lg:min-h-[25rem]"
        >
          <ProductImageLabels :product="product" class="sm:px-4 sm:pt-4" />
          <div
            class="absolute inset-x-4 top-10 bottom-4 grid place-items-center sm:inset-x-8 sm:top-12 sm:bottom-8"
          >
            <img
              v-if="!failed"
              :class="!product.thumbnail && 'mix-blend-multiply'"
              :style="{ clipPath: imageClipPath(product) }"
              :src="imageUrl(product, 1000)"
              :alt="product.name"
              @error="failed = true"
              class="absolute inset-0 m-auto h-auto max-h-full w-auto max-w-full object-contain"
            />
            <IconPhotoOff
              v-else
              :size="48"
              class="text-muted"
              :aria-label="t('Image unavailable')"
            />
          </div>
        </figure>
        <section
          id="detail-intro"
          class="min-w-0 px-4 py-5 sm:px-6 lg:px-8 lg:py-7"
          aria-labelledby="detail-name"
        >
          <div class="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted">
            <span class="rounded bg-neutral-100 px-1.5 py-0.5">{{
              t(categoryLabel(product.category))
            }}</span>
            <time v-if="releaseDate" :datetime="product.releaseDate">
              {{ t("Released {date}", { date: releaseDate }) }}
            </time>
            <span v-if="product.eol" class="rounded bg-neutral-100 px-1.5 py-0.5">
              {{ t("Discontinued") }}
            </span>
          </div>
          <h1
            id="detail-name"
            tabindex="-1"
            class="text-3xl leading-tight font-semibold tracking-tight wrap-anywhere outline-none sm:text-4xl"
          >
            {{ product.name }}
          </h1>
          <p
            v-if="summary?.text"
            :lang="summary.lang"
            class="mt-2 max-w-prose text-sm leading-relaxed wrap-anywhere text-muted"
          >
            {{ summary.text }}
          </p>
          <div class="mt-4 flex flex-wrap gap-2">
            <a
              v-if="documentation"
              :href="documentation"
              target="_blank"
              rel="noopener noreferrer"
              :class="actionClass"
              class="text-accent"
            >
              <IconBook2 :size="16" aria-hidden="true" />
              {{ t("Product documentation") }}
            </a>
            <a :href="product.url" target="_blank" rel="noopener noreferrer" :class="actionClass">
              {{ t("Official product page") }}
              <IconExternalLink :size="15" aria-hidden="true" />
            </a>
          </div>
          <section
            v-if="featureSections.length"
            class="mt-5 grid grid-cols-[fit-content(45%)_minmax(0,1fr)] gap-2"
            aria-labelledby="detail-features"
          >
            <h2 id="detail-features" class="col-span-full text-base font-semibold">
              {{ t("Product features") }}
            </h2>
            <div
              v-for="section in featureSections"
              :key="section.id"
              class="col-span-full grid grid-cols-subgrid items-start"
            >
              <h3 class="py-1 text-xs leading-4 font-medium wrap-anywhere text-muted">
                {{ t(section.name) }}
              </h3>
              <div class="flex min-w-0 flex-wrap gap-1">
                <span
                  v-for="feature in section.features"
                  :key="feature"
                  class="max-w-full rounded px-1.5 py-1 text-xs leading-4 wrap-anywhere"
                  :class="featureGroupColors[section.id]"
                >
                  {{ featureLabel(feature, language) }}
                </span>
              </div>
            </div>
          </section>
        </section>
      </div>
      <section
        v-if="specificationGroups.length"
        class="grow bg-neutral-50"
        aria-labelledby="detail-specifications"
      >
        <div class="mx-auto max-w-7xl space-y-4 px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
          <h2 id="detail-specifications" class="text-lg font-semibold">
            {{ t("Specifications") }}
          </h2>
          <dl
            v-if="highlights.length"
            :aria-label="t('Key specifications')"
            class="grid gap-x-5 gap-y-4 py-1 sm:grid-cols-[repeat(var(--spec-count),minmax(0,1fr))]"
            :class="highlights.length === 1 ? 'grid-cols-1' : 'grid-cols-2'"
            :style="{ '--spec-count': highlights.length }"
          >
            <div v-for="(item, index) in highlights" :key="index" class="min-w-0 space-y-1">
              <dt class="text-xs text-muted">
                <span>{{ item.label }}</span>
                <AutomaticTranslationIcon v-if="item.machineLabel" />
              </dt>
              <dd class="flex items-baseline text-base leading-snug font-semibold sm:text-lg">
                <span :title="item.value" class="line-clamp-2 min-w-0 wrap-anywhere">
                  {{ item.value }}
                </span>
                <AutomaticTranslationIcon v-if="item.machineValue" />
              </dd>
              <dd v-if="item.detail" class="text-xs wrap-anywhere text-muted">
                <span>{{ item.detail }}</span>
                <AutomaticTranslationIcon v-if="item.machineDetail" />
              </dd>
            </div>
          </dl>
          <div class="grid gap-x-8 gap-y-6 pt-2 md:grid-cols-2">
            <section
              v-for="(section, index) in specificationGroups"
              :key="section.label"
              class="min-w-0 space-y-2"
              :aria-labelledby="'detail-spec-topic-' + index"
            >
              <h3 :id="'detail-spec-topic-' + index" class="text-sm font-semibold">
                {{ t(section.label) }}
              </h3>
              <dl class="space-y-1.5">
                <div
                  v-for="(row, rowIndex) in section.rows"
                  :key="rowIndex"
                  class="grid grid-cols-[minmax(0,36%)_minmax(0,1fr)] gap-3 text-sm"
                >
                  <dt class="wrap-anywhere text-muted">
                    <span>{{ row.label }}</span>
                    <AutomaticTranslationIcon v-if="row.machineLabel" />
                  </dt>
                  <dd class="wrap-anywhere">
                    <span class="whitespace-pre-line">{{ row.value }}</span>
                    <AutomaticTranslationIcon v-if="row.machineValue" align-end />
                  </dd>
                </div>
              </dl>
            </section>
          </div>
        </div>
      </section>
    </template>
    <div v-else class="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
      <h1 tabindex="-1" class="text-3xl font-bold">{{ t("Product not found") }}</h1>
      <p class="mt-3 text-muted">{{ t("Return to the shelf to search by name or model.") }}</p>
    </div>
  </main>
</template>

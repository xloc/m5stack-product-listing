<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import {
  categories,
  families,
  familyLabels,
  featureGroup,
  featureGroupColors,
  groupLabels,
  groups,
  productFamily,
  type Category,
  type Family,
  type Product,
} from "../catalog";
import { featureLabel } from "../catalogLocalization";
import ShelfFilterChip from "./ShelfFilterChip.vue";

const props = defineProps<{
  products: Product[];
}>();
const category = defineModel<Category>("category", { required: true });
const family = defineModel<Family>("family", { required: true });
const features = defineModel<string[]>("features", { required: true });
const { t, locale } = useI18n({ useScope: "global" });
const featureGroupOrder = [
  "compute",
  ...groups.filter((id) => id !== "featured" && id !== "compute"),
] as const;
const familyOptions = computed(() => {
  const available = new Set(props.products.map(productFamily));
  return families.filter((id) => id === "all" || available.has(id));
});
// Keep the options tied to the whole catalog so selections never move the controls.
const groupOptions = computed(() => {
  const frequencies = new Map<string, number>();
  for (const product of props.products) {
    for (const feature of product.features) {
      frequencies.set(feature, (frequencies.get(feature) ?? 0) + 1);
    }
  }
  const labels = [...frequencies]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "zh-CN", { numeric: true }))
    .map(([label]) => label);
  return featureGroupOrder
    .map((id) => ({
      id,
      features: labels.filter((label) => featureGroup(label) === id),
    }))
    .filter((group) => group.features.length);
});
const segmentRow =
  "flex gap-0.5 overflow-x-auto overscroll-x-contain rounded-lg bg-neutral-100 [scrollbar-width:thin]";
const segment =
  "flex min-h-8 cursor-pointer items-center whitespace-nowrap rounded-md px-2.5 py-1 text-sm leading-5 text-muted hover:brightness-95 peer-checked:bg-ink peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:-outline-offset-2 peer-focus-visible:outline-accent";
function toggleFeature(feature: string) {
  features.value = features.value.includes(feature)
    ? features.value.filter((value) => value !== feature)
    : [...features.value, feature];
}
</script>

<template>
  <section
    id="shelf-filters"
    :aria-label="t('Filter products')"
    tabindex="-1"
    class="flex max-h-[calc(100dvh-var(--shelf-toolbar-height))] w-full flex-col bg-white"
  >
    <div
      class="min-h-0 max-h-[min(64dvh,36rem)] space-y-4 overflow-x-hidden overflow-y-auto p-4 pb-5 sm:px-5"
    >
      <div class="flex flex-wrap gap-2">
        <fieldset class="w-max min-w-0 max-w-full">
          <legend class="sr-only">{{ t("Product Type") }}</legend>
          <div :class="segmentRow">
            <label v-for="item in categories" :key="item.id" class="relative shrink-0">
              <input
                v-model="category"
                type="radio"
                name="shelf-product-type"
                :value="item.id"
                class="peer sr-only"
              />
              <span :class="segment">{{ t(item.label) }}</span>
            </label>
          </div>
        </fieldset>
        <fieldset class="w-max min-w-0 max-w-full">
          <legend class="sr-only">{{ t("Product Series") }}</legend>
          <div :class="segmentRow">
            <label v-for="id in familyOptions" :key="id" class="relative shrink-0">
              <input
                v-model="family"
                type="radio"
                name="shelf-product-family"
                :value="id"
                class="peer sr-only"
              />
              <span :class="segment">{{ t(familyLabels[id]) }}</span>
            </label>
          </div>
        </fieldset>
      </div>
      <section v-if="groupOptions.length" class="@container" :aria-label="t('Features')">
        <div class="grid grid-cols-1 gap-3 @6xl:flex @6xl:items-start @6xl:gap-4">
          <div
            v-for="group in groupOptions"
            :key="group.id"
            role="group"
            :aria-labelledby="'shelf-feature-group-' + group.id"
            class="grid min-w-0 grid-cols-1 items-start gap-1.5 @2xl:grid-cols-[minmax(5rem,22%)_minmax(0,1fr)] @2xl:gap-x-2 @6xl:grid-cols-1"
            :class="
              group.id === 'connection' || group.id === 'other' ? '@6xl:flex-[1.5]' : '@6xl:flex-1'
            "
          >
            <h2
              :id="'shelf-feature-group-' + group.id"
              class="text-sm font-semibold wrap-anywhere @2xl:py-1.5 @6xl:py-0"
            >
              {{ t(groupLabels[group.id]) }}
            </h2>
            <div class="flex min-w-0 flex-wrap gap-1.5">
              <ShelfFilterChip
                v-for="feature in group.features"
                :key="feature"
                :active="features.includes(feature)"
                :tone="featureGroupColors[group.id]"
                @click="toggleFeature(feature)"
              >
                {{ featureLabel(feature, locale) }}
              </ShelfFilterChip>
            </div>
          </div>
        </div>
      </section>
    </div>
  </section>
</template>

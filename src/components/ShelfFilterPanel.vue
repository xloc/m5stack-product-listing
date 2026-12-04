<script setup lang="ts">
import { computed, ref } from "vue";
import { IconSearch, IconX } from "@tabler/icons-vue";
import {
  categories,
  families,
  familyLabels,
  featureGroup,
  featureGroupColors,
  groupLabels,
  groups,
  normalize,
  productFamily,
  type Category,
  type Family,
  type Product,
} from "../catalog";
import ShelfFilterChip from "./ShelfFilterChip.vue";

const props = defineProps<{
  products: Product[];
}>();
const category = defineModel<Category>("category", { required: true });
const family = defineModel<Family>("family", { required: true });
const features = defineModel<string[]>("features", { required: true });
const emit = defineEmits<{ close: [] }>();

const featureQuery = ref("");
const featureGroupOrder = [
  "compute",
  ...groups.filter((id) => id !== "featured" && id !== "compute"),
] as const;
const familyOptions = computed(() => {
  const available = new Set(props.products.map(productFamily));
  return families.filter((id) => id === "all" || available.has(id));
});
// Keep the options tied to the whole catalog so selections never move the controls.
const orderedFeatures = computed(() => {
  const frequencies = new Map<string, number>();
  for (const product of props.products) {
    for (const feature of product.features) {
      frequencies.set(feature, (frequencies.get(feature) ?? 0) + 1);
    }
  }
  return [...frequencies]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "zh-CN", { numeric: true }))
    .map(([label]) => label);
});
const groupOptions = computed(() => {
  const search = normalize(featureQuery.value);
  const labels = orderedFeatures.value.filter((label) => normalize(label).includes(search));
  return featureGroupOrder
    .map((id) => ({
      id,
      features: labels.filter((label) => featureGroup(label) === id),
    }))
    .filter((group) => group.features.length);
});
const hasSelection = computed(
  () => category.value !== "all" || family.value !== "all" || features.value.length > 0,
);
const segmentRow =
  "flex gap-0.5 overflow-x-auto overscroll-x-contain rounded-lg bg-neutral-100 [scrollbar-width:thin]";
const segment =
  "flex min-h-8 cursor-pointer items-center whitespace-nowrap rounded-md px-2.5 py-1 text-sm leading-5 text-muted hover:brightness-95 peer-checked:bg-ink peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:-outline-offset-2 peer-focus-visible:outline-accent";
function toggleFeature(feature: string) {
  features.value = features.value.includes(feature)
    ? features.value.filter((value) => value !== feature)
    : [...features.value, feature];
}
function reset() {
  category.value = "all";
  family.value = "all";
  features.value = [];
}
</script>

<template>
  <section
    id="shelf-filters"
    aria-labelledby="shelf-filter-heading"
    class="flex max-h-[calc(100dvh-var(--shelf-toolbar-height))] w-full flex-col border-b border-line bg-white"
  >
    <div class="flex shrink-0 items-center gap-2 border-b border-line px-4 py-2.5 sm:px-5">
      <h2 id="shelf-filter-heading" tabindex="-1" class="text-sm font-semibold">筛选产品</h2>
      <button
        type="button"
        :disabled="!hasSelection"
        class="ml-auto cursor-pointer rounded-md px-2 py-1.5 text-sm text-muted hover:bg-neutral-100 disabled:cursor-default disabled:opacity-40"
        @click="reset"
      >
        清除筛选
      </button>
      <button
        type="button"
        aria-label="关闭筛选"
        class="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-muted hover:bg-neutral-100 hover:text-ink"
        @click="emit('close')"
      >
        <IconX :size="18" />
      </button>
    </div>
    <div
      class="min-h-0 max-h-[min(64dvh,36rem)] space-y-3 overflow-x-hidden overflow-y-auto p-4 sm:px-5"
    >
      <div class="flex flex-wrap gap-2">
        <fieldset class="w-max min-w-0 max-w-full">
          <legend class="sr-only">产品类型</legend>
          <div :class="segmentRow">
            <label v-for="item in categories" :key="item.id" class="relative shrink-0">
              <input
                v-model="category"
                type="radio"
                name="shelf-product-type"
                :value="item.id"
                class="peer sr-only"
              />
              <span :class="segment">{{ item.label }}</span>
            </label>
          </div>
        </fieldset>
        <fieldset class="w-max min-w-0 max-w-full">
          <legend class="sr-only">产品系列</legend>
          <div :class="segmentRow">
            <label v-for="id in familyOptions" :key="id" class="relative shrink-0">
              <input
                v-model="family"
                type="radio"
                name="shelf-product-family"
                :value="id"
                class="peer sr-only"
              />
              <span :class="segment">{{ familyLabels[id] }}</span>
            </label>
          </div>
        </fieldset>
      </div>
      <section class="@container border-t border-line pt-4" aria-labelledby="shelf-feature-heading">
        <div class="mb-3 flex items-center justify-between gap-2">
          <h3 id="shelf-feature-heading" class="text-sm font-semibold">功能</h3>
          <label
            class="flex w-36 items-center gap-1.5 rounded-md bg-neutral-100 px-2.5 py-1.5 text-muted focus-within:outline-2 focus-within:outline-accent sm:w-44"
          >
            <IconSearch aria-hidden="true" :size="15" class="shrink-0" />
            <input
              v-model="featureQuery"
              type="search"
              aria-label="查找功能"
              placeholder="查找功能"
              class="min-w-0 flex-1 text-base text-ink outline-none sm:text-sm"
            />
          </label>
        </div>
        <div class="grid grid-cols-1 gap-3 @6xl:flex @6xl:items-start @6xl:gap-4">
          <div
            v-for="group in groupOptions"
            :key="group.id"
            role="group"
            :aria-labelledby="'shelf-feature-group-' + group.id"
            class="grid min-w-0 grid-cols-1 items-start gap-1.5 @2xl:grid-cols-[5rem_minmax(0,1fr)] @2xl:gap-x-2 @6xl:grid-cols-1"
            :class="
              group.id === 'connection' || group.id === 'other' ? '@6xl:flex-[1.5]' : '@6xl:flex-1'
            "
          >
            <h4
              :id="'shelf-feature-group-' + group.id"
              class="text-sm font-semibold @2xl:leading-8 @6xl:leading-5"
            >
              {{ groupLabels[group.id] }}
            </h4>
            <div class="flex min-w-0 flex-wrap gap-1.5">
              <ShelfFilterChip
                v-for="feature in group.features"
                :key="feature"
                :active="features.includes(feature)"
                :tone="featureGroupColors[group.id]"
                @click="toggleFeature(feature)"
              >
                {{ feature }}
              </ShelfFilterChip>
            </div>
          </div>
        </div>
        <p v-if="!groupOptions.length" class="text-sm text-muted">没有匹配的功能。</p>
      </section>
    </div>
  </section>
</template>

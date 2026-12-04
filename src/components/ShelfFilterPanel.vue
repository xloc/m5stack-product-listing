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
  type Category,
  type Family,
  type Product,
  type ProductFamily,
} from "../catalog";
import ShelfFilterChip from "./ShelfFilterChip.vue";

const props = defineProps<{
  candidates: Product[];
  availableFamilies: ReadonlySet<ProductFamily>;
  resultCount: number;
  expanded: boolean;
}>();
const category = defineModel<Category>("category", { required: true });
const family = defineModel<Family>("family", { required: true });
const features = defineModel<string[]>("features", { required: true });
const emit = defineEmits<{ close: [] }>();

const featureQuery = ref("");
const familyOptions = computed(() =>
  families.filter((id) => id === "all" || id === family.value || props.availableFamilies.has(id)),
);
const groupOptions = computed(() => {
  const frequencies = new Map(features.value.map((feature) => [feature, 0]));
  for (const product of props.candidates) {
    for (const feature of product.features) {
      frequencies.set(feature, (frequencies.get(feature) ?? 0) + 1);
    }
  }
  const search = normalize(featureQuery.value);
  const labels = [...frequencies].filter(([label]) => normalize(label).includes(search));
  labels.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "zh-CN", { numeric: true }));
  return groups
    .filter((id) => id !== "featured")
    .map((id) => ({
      id,
      features: labels.map(([label]) => label).filter((label) => featureGroup(label) === id),
    }))
    .filter((group) => group.features.length);
});
const hasSelection = computed(
  () => category.value !== "all" || family.value !== "all" || features.value.length > 0,
);
function toggleFeature(feature: string) {
  features.value = features.value.includes(feature)
    ? features.value.filter((value) => value !== feature)
    : [...features.value, feature];
}
function reset() {
  category.value = "all";
  family.value = "all";
  features.value = [];
  featureQuery.value = "";
}
</script>

<template>
  <section
    id="shelf-filters"
    aria-labelledby="shelf-filter-heading"
    class="overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-[0_14px_42px_rgba(30,40,33,0.16)]"
  >
    <div class="flex items-center gap-2 border-b border-line px-4 py-2.5 sm:px-5">
      <h2 id="shelf-filter-heading" class="text-sm font-semibold">筛选产品</h2>
      <output aria-live="polite" class="text-xs text-muted">{{ resultCount }} 款</output>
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
      class="space-y-5 overflow-auto overscroll-contain p-4 sm:px-5"
      :class="expanded ? 'max-h-[min(74dvh,40rem)]' : 'max-h-[min(62dvh,32rem)]'"
    >
      <div class="grid gap-4 sm:grid-cols-[1fr_1.35fr] sm:gap-6">
        <fieldset class="min-w-0">
          <legend class="mb-2 text-sm font-medium text-muted">产品类型</legend>
          <div class="flex flex-wrap gap-1.5">
            <ShelfFilterChip
              v-for="item in categories"
              :key="item.id"
              :active="category === item.id"
              @click="category = item.id"
            >
              {{ item.label }}
            </ShelfFilterChip>
          </div>
        </fieldset>
        <fieldset class="min-w-0">
          <legend class="mb-2 text-sm font-medium text-muted">产品系列</legend>
          <div class="flex flex-wrap gap-1.5">
            <ShelfFilterChip
              v-for="id in familyOptions"
              :key="id"
              :active="family === id"
              @click="family = id"
            >
              {{ familyLabels[id] }}
            </ShelfFilterChip>
          </div>
        </fieldset>
      </div>
      <section class="border-t border-line pt-4" aria-labelledby="shelf-feature-heading">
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
        <div class="grid gap-4 sm:grid-cols-2 sm:gap-x-6">
          <fieldset v-for="group in groupOptions" :key="group.id" class="min-w-0">
            <legend class="mb-2 text-sm font-medium text-muted">{{ groupLabels[group.id] }}</legend>
            <div class="flex flex-wrap gap-1.5">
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
          </fieldset>
        </div>
        <p v-if="!groupOptions.length" class="text-sm text-muted">没有匹配的功能。</p>
      </section>
    </div>
  </section>
</template>

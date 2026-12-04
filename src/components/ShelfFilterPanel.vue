<script setup lang="ts">
import { computed, ref, watch } from "vue";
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
import ShelfFilterChip from "./ShelfFilterChip.vue";

const props = defineProps<{
  products: Product[];
}>();
const category = defineModel<Category>("category", { required: true });
const family = defineModel<Family>("family", { required: true });
const features = defineModel<string[]>("features", { required: true });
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
const featureGroups = ref<HTMLElement | null>(null);

function alignFeatureTitles(container: HTMLElement) {
  if (getComputedStyle(container).display !== "flex") return;

  const positions: { title: HTMLElement; inset: number }[] = [];
  for (const group of container.children) {
    const title = group.querySelector("h2");
    const chips = Array.from(group.querySelectorAll("button"));
    const lastChip = chips.pop();
    if (!title || !lastChip?.parentElement) continue;

    const titleBounds = title.getBoundingClientRect();
    const groupBounds = group.getBoundingClientRect();
    const lastChipBounds = lastChip.getBoundingClientRect();
    const rightmostChip = Math.max(
      lastChipBounds.right,
      ...chips.map((chip) => chip.getBoundingClientRect().right),
    );
    const gap = Number.parseFloat(getComputedStyle(lastChip.parentElement).columnGap) || 0;
    // Shorter columns have no chips on the shared bottom row.
    const availableLeft =
      lastChipBounds.bottom > titleBounds.top ? lastChipBounds.right + gap : groupBounds.left;
    const titleEdge = Math.max(rightmostChip, availableLeft + titleBounds.width);
    const inset = Math.max(0, groupBounds.right - titleEdge);
    positions.push({ title, inset });
  }
  for (const { title, inset } of positions) {
    title.style.setProperty("--feature-title-inset", `${inset}px`);
  }
}

watch(
  [featureGroups, groupOptions],
  ([container], _, onCleanup) => {
    if (!container) return;
    const observer = new ResizeObserver(() => alignFeatureTitles(container));
    observer.observe(container);
    for (const element of container.querySelectorAll("button, h2")) observer.observe(element);
    alignFeatureTitles(container);
    onCleanup(() => observer.disconnect());
  },
  { flush: "post" },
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
</script>

<template>
  <section
    id="shelf-filters"
    aria-label="筛选产品"
    tabindex="-1"
    class="flex max-h-[calc(100dvh-var(--shelf-toolbar-height))] w-full flex-col bg-white"
  >
    <div
      class="min-h-0 max-h-[min(64dvh,36rem)] space-y-4 overflow-x-hidden overflow-y-auto p-4 pb-5 sm:px-5"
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
      <section v-if="groupOptions.length" class="@container" aria-label="功能">
        <div
          ref="featureGroups"
          class="grid grid-cols-1 gap-3 @6xl:flex @6xl:items-stretch @6xl:gap-4"
        >
          <div
            v-for="group in groupOptions"
            :key="group.id"
            role="group"
            :aria-labelledby="'shelf-feature-group-' + group.id"
            class="grid min-w-0 grid-cols-1 items-start gap-1.5 @2xl:grid-cols-[5rem_minmax(0,1fr)] @2xl:gap-x-2 @6xl:relative @6xl:block"
            :class="
              group.id === 'connection' || group.id === 'other' ? '@6xl:flex-[1.5]' : '@6xl:flex-1'
            "
          >
            <h2
              :id="'shelf-feature-group-' + group.id"
              class="text-sm font-semibold @2xl:leading-8 @6xl:absolute @6xl:right-0 @6xl:bottom-0 @6xl:flex @6xl:h-8 @6xl:-translate-x-[var(--feature-title-inset,0px)] @6xl:items-center @6xl:leading-5 @6xl:whitespace-nowrap"
            >
              {{ groupLabels[group.id] }}
            </h2>
            <div class="flex min-w-0 flex-wrap gap-1.5">
              <div
                v-for="(feature, index) in group.features"
                :key="feature"
                class="flex max-w-full items-center gap-1.5"
              >
                <ShelfFilterChip
                  :active="features.includes(feature)"
                  :tone="featureGroupColors[group.id]"
                  @click="toggleFeature(feature)"
                >
                  {{ feature }}
                </ShelfFilterChip>
                <span
                  v-if="index === group.features.length - 1"
                  aria-hidden="true"
                  class="invisible hidden shrink-0 text-sm font-semibold whitespace-nowrap @6xl:inline"
                >
                  {{ groupLabels[group.id] }}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  </section>
</template>

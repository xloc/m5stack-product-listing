<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from "vue";
import {
  IconAdjustmentsHorizontal,
  IconArrowsSort,
  IconCheck,
  IconChevronDown,
  IconSearch,
  IconX,
} from "@tabler/icons-vue";
import {
  categoryLabel,
  familyLabels,
  featureGroup,
  featureGroupColors,
  sortLabels,
  sorts,
  type Category,
  type Family,
  type Product,
  type Sort,
} from "../catalog";
import ShelfFilterPanel from "./ShelfFilterPanel.vue";

defineProps<{
  products: Product[];
  resultCount: number;
}>();
const query = defineModel<string>("query", { required: true });
const sort = defineModel<Sort>("sort", { required: true });
const category = defineModel<Category>("category", { required: true });
const family = defineModel<Family>("family", { required: true });
const features = defineModel<string[]>("features", { required: true });

const scrolled = ref(false);
const popup = ref<"filters" | "sort" | null>(null);
const inlineOpen = ref(false);
const inlineFilters = ref<HTMLElement | null>(null);
const filtersOpen = computed(() => inlineOpen.value || popup.value === "filters");
const input = ref<HTMLInputElement | null>(null);
const sortButton = ref<HTMLButtonElement | null>(null);
const sortMenu = ref<HTMLElement | null>(null);
const filterButton = ref<HTMLButtonElement | null>(null);
const filterGroup = ref<HTMLElement | null>(null);
const panel = ref<HTMLElement | null>(null);
const shortSortLabels: Record<Sort, string> = {
  name: "名称",
  sku: "型号",
  family: "系列",
  release: "最新发布",
  "release-asc": "最早发布",
};
const activeFilters = computed(() => {
  const filters = features.value.map((feature) => ({
    key: "feature:" + feature,
    label: feature,
    type: "功能",
    tone: featureGroupColors[featureGroup(feature)],
    remove: () => {
      features.value = features.value.filter((value) => value !== feature);
    },
  }));
  if (family.value !== "all") {
    filters.unshift({
      key: "family",
      label: familyLabels[family.value],
      type: "系列",
      tone: "bg-neutral-100 text-ink",
      remove: () => {
        family.value = "all";
      },
    });
  }
  if (category.value !== "all") {
    filters.unshift({
      key: "type",
      label: categoryLabel(category.value),
      type: "类型",
      tone: "bg-neutral-100 text-ink",
      remove: () => {
        category.value = "all";
      },
    });
  }
  return filters;
});
const island =
  "pointer-events-auto flex h-10 min-w-0 items-center rounded-full border border-neutral-200 bg-white text-sm shadow-sm sm:h-11";
let pullStart: { x: number; y: number } | undefined;
let overscrollDistance = 0;
let lastWheelTime = 0;

function updateScroll() {
  const region = inlineFilters.value;
  if (inlineOpen.value && region?.offsetHeight && window.scrollY >= region.offsetHeight) {
    collapseInline(region.contains(document.activeElement));
    return;
  }
  scrolled.value = shelfScrollY() > 0;
}
function shelfScrollY() {
  return Math.max(0, window.scrollY - (inlineFilters.value?.offsetHeight ?? 0));
}
defineExpose({ shelfScrollY });

function revealInline(focusPanel = false) {
  popup.value = null;
  inlineOpen.value = true;
  if (focusPanel) {
    void nextTick(() => inlineFilters.value?.querySelector("h2")?.focus({ preventScroll: true }));
  }
}
function collapseInline(restoreFocus = false) {
  const top = shelfScrollY();
  inlineOpen.value = false;
  // Keep the same part of the list visible after removing the above-header area.
  void nextTick(() => {
    if (!filterButton.value) return;
    window.scrollTo(0, top);
    scrolled.value = window.scrollY > 0;
    if (restoreFocus) filterButton.value.focus({ preventScroll: true });
  });
}
function dismissOutside(event: Event) {
  const target = event.target;
  if (!(target instanceof Node)) return;
  if (
    popup.value === "filters" &&
    !panel.value?.contains(target) &&
    !filterGroup.value?.contains(target)
  ) {
    popup.value = null;
  }
  if (
    popup.value === "sort" &&
    !sortMenu.value?.contains(target) &&
    !sortButton.value?.contains(target)
  ) {
    popup.value = null;
  }
}
function closePopup() {
  const trigger = popup.value === "sort" ? sortButton.value : filterButton.value;
  popup.value = null;
  trigger?.focus({ preventScroll: true });
}
function toggleFilters() {
  if (inlineOpen.value) collapseInline(true);
  else if (popup.value === "filters") closePopup();
  else if (window.scrollY <= 0) revealInline(true);
  else popup.value = "filters";
}
function escape(event: KeyboardEvent) {
  if (event.key !== "Escape" || event.defaultPrevented || (!popup.value && !inlineOpen.value))
    return;
  event.preventDefault();
  if (popup.value) closePopup();
  else collapseInline(true);
}
function showSort() {
  popup.value = "sort";
  void nextTick(() => {
    sortMenu.value
      ?.querySelector<HTMLElement>('[aria-checked="true"]')
      ?.focus({ preventScroll: true });
  });
}
function toggleSort() {
  if (popup.value === "sort") closePopup();
  else showSort();
}
function moveSortFocus(event: KeyboardEvent) {
  const items = Array.from(sortMenu.value?.querySelectorAll<HTMLButtonElement>("button") ?? []);
  const current = items.findIndex((item) => item === document.activeElement);
  let next: number;
  switch (event.key) {
    case "ArrowDown":
      next = (current + 1) % items.length;
      break;
    case "ArrowUp":
      next = (current + items.length - 1) % items.length;
      break;
    case "Home":
      next = 0;
      break;
    case "End":
      next = items.length - 1;
      break;
    default:
      return;
  }
  event.preventDefault();
  items[next]?.focus();
}
function selectSort(key: Sort) {
  sort.value = key;
  closePopup();
}
function pullDownStart(event: TouchEvent) {
  pullStart = undefined;
  if (popup.value || inlineOpen.value || window.scrollY > 0 || event.touches.length !== 1) return;
  if (event.target instanceof HTMLElement && event.target.closest("input, select, button")) return;
  const touch = event.touches[0];
  pullStart = { x: touch.clientX, y: touch.clientY };
}
function pullDownMove(event: TouchEvent) {
  if (!pullStart) return;
  if (event.touches.length !== 1 || window.scrollY > 0) {
    pullStart = undefined;
    return;
  }
  const touch = event.touches[0];
  const downward = touch.clientY - pullStart.y;
  if (downward <= Math.abs(touch.clientX - pullStart.x)) return;
  if (downward > 12 && event.cancelable) event.preventDefault();
  if (downward >= 80) {
    revealInline();
    pullStart = undefined;
  }
}
function wheelUpAtTop(event: WheelEvent) {
  if (
    popup.value ||
    inlineOpen.value ||
    window.scrollY > 0 ||
    event.ctrlKey ||
    event.deltaY >= 0 ||
    Math.abs(event.deltaX) > -event.deltaY
  ) {
    overscrollDistance = 0;
    return;
  }
  if (event.timeStamp - lastWheelTime > 200) overscrollDistance = 0;
  lastWheelTime = event.timeStamp;
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1;
  overscrollDistance -= event.deltaY * unit;
  if (overscrollDistance >= 150) {
    revealInline();
    overscrollDistance = 0;
  }
}
onMounted(() => {
  updateScroll();
  window.addEventListener("scroll", updateScroll, { passive: true });
  window.addEventListener("wheel", wheelUpAtTop, { passive: true });
  window.addEventListener("touchstart", pullDownStart, { passive: true });
  window.addEventListener("touchmove", pullDownMove, { passive: false });
  document.addEventListener("pointerdown", dismissOutside);
  document.addEventListener("focusin", dismissOutside);
  document.addEventListener("keydown", escape);
});
onUnmounted(() => {
  window.removeEventListener("scroll", updateScroll);
  window.removeEventListener("wheel", wheelUpAtTop);
  window.removeEventListener("touchstart", pullDownStart);
  window.removeEventListener("touchmove", pullDownMove);
  document.removeEventListener("pointerdown", dismissOutside);
  document.removeEventListener("focusin", dismissOutside);
  document.removeEventListener("keydown", escape);
});
</script>

<template>
  <div v-if="inlineOpen" ref="inlineFilters" class="border-b border-line bg-white px-2 sm:px-6">
    <ShelfFilterPanel
      v-model:category="category"
      v-model:family="family"
      v-model:features="features"
      :products="products"
      inline
      class="mx-auto max-w-[1160px]"
      @close="collapseInline(true)"
    />
  </div>
  <header
    aria-label="货架工具栏"
    class="pointer-events-none sticky top-0 z-30 h-[var(--shelf-toolbar-height)] border-b px-2 sm:px-6"
    :class="scrolled ? 'border-transparent bg-transparent' : 'border-line bg-white'"
  >
    <div
      class="relative mx-auto grid h-full max-w-[1160px] grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-1.5 sm:gap-3"
    >
      <div
        role="search"
        :class="island"
        class="w-[min(15rem,42vw)] gap-1.5 px-1.5 text-muted focus-within:border-accent sm:w-[min(24rem,45vw)] sm:px-3"
      >
        <IconSearch :size="16" stroke="1.8" aria-hidden="true" class="shrink-0" />
        <input
          ref="input"
          v-model="query"
          type="search"
          aria-label="搜索产品"
          placeholder="搜索"
          autocomplete="off"
          class="w-full min-w-0 text-base text-ink outline-none sm:text-sm [&::-webkit-search-cancel-button]:hidden"
        />
        <button
          type="button"
          aria-label="清空搜索"
          :disabled="!query"
          class="grid size-5 shrink-0 cursor-pointer place-items-center rounded-full hover:bg-neutral-100 disabled:invisible"
          @click="
            query = '';
            input?.focus();
          "
        >
          <IconX :size="13" />
        </button>
        <output
          class="w-8 shrink-0 whitespace-nowrap border-l border-neutral-200 pl-1.5 text-right text-xs tabular-nums sm:w-13"
          aria-live="polite"
        >
          {{ resultCount }} <span class="sr-only sm:not-sr-only">款</span>
        </output>
      </div>

      <div class="relative">
        <button
          ref="sortButton"
          type="button"
          :class="island"
          class="w-20 cursor-pointer justify-between gap-1 px-2 focus-visible:outline-2 focus-visible:outline-accent md:w-44 md:gap-1.5 md:px-3"
          :aria-label="'排序 · ' + sortLabels[sort]"
          aria-haspopup="menu"
          aria-controls="shelf-sort"
          :aria-expanded="popup === 'sort'"
          :title="'排序 · ' + sortLabels[sort]"
          @click="toggleSort"
          @keydown.down.prevent="showSort"
          @keydown.up.prevent="showSort"
        >
          <IconArrowsSort
            :size="16"
            stroke="1.8"
            aria-hidden="true"
            class="hidden shrink-0 md:block"
          />
          <span class="whitespace-nowrap text-xs md:hidden">{{ shortSortLabels[sort] }}</span>
          <span class="hidden min-w-0 flex-1 truncate text-left md:block">{{
            sortLabels[sort]
          }}</span>
          <IconChevronDown :size="13" aria-hidden="true" class="shrink-0 text-muted" />
        </button>
        <div
          v-if="popup === 'sort'"
          id="shelf-sort"
          ref="sortMenu"
          role="menu"
          aria-label="排序方式"
          class="pointer-events-auto absolute top-full right-0 mt-2 w-52 rounded-xl border border-neutral-200 bg-white p-1.5 shadow-[0_14px_42px_rgba(30,40,33,0.16)]"
          @keydown="moveSortFocus"
        >
          <button
            v-for="key in sorts"
            :key="key"
            type="button"
            role="menuitemradio"
            tabindex="-1"
            :aria-checked="sort === key"
            class="flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-neutral-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
            :class="sort === key && 'bg-neutral-100'"
            @click="selectSort(key)"
          >
            {{ sortLabels[key] }}
            <IconCheck
              :class="sort !== key && 'invisible'"
              :size="16"
              stroke="2"
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      <div
        ref="filterGroup"
        role="group"
        aria-label="产品筛选"
        :class="island"
        class="max-w-full justify-self-start"
      >
        <button
          ref="filterButton"
          type="button"
          class="flex h-full shrink-0 cursor-pointer items-center gap-2 rounded-full px-2.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent sm:px-3.5"
          :class="filtersOpen && 'bg-neutral-100'"
          aria-label="筛选"
          aria-controls="shelf-filters"
          :aria-expanded="filtersOpen"
          @click="toggleFilters"
        >
          <IconAdjustmentsHorizontal :size="17" stroke="1.8" aria-hidden="true" />
          <span class="hidden sm:inline">筛选</span>
        </button>
        <div
          v-if="activeFilters.length"
          role="group"
          aria-label="已选筛选项"
          class="flex min-w-0 items-center gap-1.5 overflow-x-auto rounded-r-full border-l border-neutral-200 px-2 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <button
            v-for="filter in activeFilters"
            :key="filter.key"
            type="button"
            :aria-label="'移除' + filter.type + '筛选 · ' + filter.label"
            class="inline-flex min-h-7 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2 py-1 text-xs focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
            :class="filter.tone"
            @click="filter.remove"
          >
            {{ filter.label }} <IconX :size="12" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div
        v-if="popup === 'filters'"
        ref="panel"
        class="pointer-events-auto absolute inset-x-0 top-full mt-2"
      >
        <ShelfFilterPanel
          v-model:category="category"
          v-model:family="family"
          v-model:features="features"
          :products="products"
          @close="closePopup"
        />
      </div>
    </div>
  </header>
</template>

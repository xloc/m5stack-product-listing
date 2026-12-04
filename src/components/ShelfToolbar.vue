<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import {
  IconAdjustmentsHorizontal,
  IconArrowsSort,
  IconCheck,
  IconChevronDown,
  IconSearch,
  IconX,
} from "@tabler/icons-vue";
import {
  categories,
  categoryLabel,
  familyLabels,
  featureGroup,
  featureGroupColors,
  sortLabels,
  sorts,
  type Category,
  type Family,
  type Product,
  type ProductFamily,
  type Sort,
} from "../catalog";
import ShelfFilterChip from "./ShelfFilterChip.vue";
import ShelfFilterPanel from "./ShelfFilterPanel.vue";

defineProps<{
  candidates: Product[];
  availableFamilies: ReadonlySet<ProductFamily>;
  resultCount: number;
}>();
const query = defineModel<string>("query", { required: true });
const sort = defineModel<Sort>("sort", { required: true });
const category = defineModel<Category>("category", { required: true });
const family = defineModel<Family>("family", { required: true });
const features = defineModel<string[]>("features", { required: true });

const scrolled = ref(false);
const popup = ref<"filters" | "sort" | null>(null);
const input = ref<HTMLInputElement | null>(null);
const rail = ref<HTMLElement | null>(null);
const sortButton = ref<HTMLButtonElement | null>(null);
const sortMenu = ref<HTMLElement | null>(null);
const filterButton = ref<HTMLButtonElement | null>(null);
const panel = ref<HTMLElement | null>(null);
const quickTypes = computed(() =>
  categories.filter((item) => item.id === "all" || item.id !== category.value),
);
const activeCount = computed(
  () => Number(category.value !== "all") + Number(family.value !== "all") + features.value.length,
);
const island =
  "pointer-events-auto flex h-10 min-w-0 items-center gap-2 rounded-full border border-neutral-200 bg-white text-sm shadow-sm sm:h-11";
let pullStart: { x: number; y: number } | undefined;
let overscrollDistance = 0;
let lastWheelTime = 0;

watch(
  [category, family, features],
  () => {
    if (rail.value) rail.value.scrollLeft = 0;
  },
  { flush: "post" },
);

function updateScroll() {
  scrolled.value = window.scrollY > 0;
}
function dismissOutside(event: Event) {
  const target = event.target;
  if (!(target instanceof Node)) return;
  if (
    popup.value === "filters" &&
    !panel.value?.contains(target) &&
    !filterButton.value?.contains(target)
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
function escape(event: KeyboardEvent) {
  if (event.key === "Escape" && popup.value && !event.defaultPrevented) {
    event.preventDefault();
    closePopup();
  }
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
  if (popup.value || window.scrollY > 0 || event.touches.length !== 1) return;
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
    popup.value = "filters";
    pullStart = undefined;
  }
}
function wheelUpAtTop(event: WheelEvent) {
  if (
    popup.value ||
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
    popup.value = "filters";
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
  <header
    aria-label="货架工具栏"
    class="pointer-events-none sticky top-0 z-30 border-b px-2 py-2 sm:px-6 sm:py-2.5"
    :class="scrolled ? 'border-transparent bg-transparent' : 'border-line bg-white'"
  >
    <div
      class="relative mx-auto grid max-w-[1160px] grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-1.5 sm:gap-3"
    >
      <label
        :class="island"
        class="w-30 gap-1.5 px-2 text-muted focus-within:w-38 focus-within:border-accent sm:w-48 sm:px-3 sm:focus-within:w-56"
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
          v-if="query"
          type="button"
          aria-label="清空搜索"
          class="grid size-5 shrink-0 cursor-pointer place-items-center rounded-full hover:bg-neutral-100"
          @click="
            query = '';
            input?.focus();
          "
        >
          <IconX :size="13" />
        </button>
        <output
          class="shrink-0 whitespace-nowrap border-l border-neutral-200 pl-1.5 text-xs tabular-nums"
          aria-live="polite"
        >
          {{ resultCount }} <span class="hidden sm:inline">款</span>
        </output>
      </label>

      <div
        ref="rail"
        role="group"
        aria-label="产品类型快捷筛选"
        class="pointer-events-auto flex min-w-0 items-center gap-1.5 overflow-x-auto px-0.5 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <ShelfFilterChip
          v-if="category !== 'all'"
          active
          :aria-label="'移除类型筛选 · ' + categoryLabel(category)"
          @click="category = 'all'"
        >
          {{ categoryLabel(category) }}
        </ShelfFilterChip>
        <button
          v-if="family !== 'all'"
          type="button"
          :aria-label="'移除系列筛选 · ' + familyLabels[family]"
          class="inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-md bg-neutral-200 px-2.5 py-1 text-sm focus-visible:outline-2 focus-visible:outline-accent"
          @click="family = 'all'"
        >
          {{ familyLabels[family] }} <IconX :size="13" />
        </button>
        <button
          v-for="feature in features"
          :key="feature"
          type="button"
          :aria-label="'移除功能筛选 · ' + feature"
          class="inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-sm focus-visible:outline-2 focus-visible:outline-accent"
          :class="featureGroupColors[featureGroup(feature)]"
          @click="features = features.filter((selected) => selected !== feature)"
        >
          {{ feature }} <IconX :size="13" />
        </button>
        <ShelfFilterChip
          v-for="item in quickTypes"
          :key="item.id"
          :active="category === item.id"
          @click="category = item.id"
        >
          {{ item.label }}
        </ShelfFilterChip>
      </div>

      <div class="relative">
        <button
          ref="sortButton"
          type="button"
          :class="island"
          class="cursor-pointer justify-center px-2.5 focus-visible:outline-2 focus-visible:outline-accent sm:px-3.5"
          aria-label="排序"
          aria-haspopup="menu"
          aria-controls="shelf-sort"
          :aria-expanded="popup === 'sort'"
          :title="'排序 · ' + sortLabels[sort]"
          @click="toggleSort"
          @keydown.down.prevent="showSort"
          @keydown.up.prevent="showSort"
        >
          <IconArrowsSort :size="17" stroke="1.8" aria-hidden="true" />
          <span class="hidden sm:inline">排序</span>
          <IconChevronDown :size="13" aria-hidden="true" class="hidden text-muted sm:block" />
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
            :class="sort === key && 'bg-neutral-100 font-medium'"
            @click="selectSort(key)"
          >
            {{ sortLabels[key] }}
            <IconCheck v-if="sort === key" :size="16" stroke="2" aria-hidden="true" />
          </button>
        </div>
      </div>

      <button
        ref="filterButton"
        type="button"
        :class="[island, popup === 'filters' || activeCount ? 'border-neutral-400' : '']"
        class="relative cursor-pointer px-2.5 focus-visible:outline-2 focus-visible:outline-accent sm:px-3.5"
        aria-label="筛选"
        aria-controls="shelf-filters"
        :aria-expanded="popup === 'filters'"
        @click="popup = popup === 'filters' ? null : 'filters'"
      >
        <IconAdjustmentsHorizontal :size="17" stroke="1.8" aria-hidden="true" class="shrink-0" />
        <span class="hidden sm:inline">筛选</span>
        <span
          v-if="activeCount"
          class="absolute -top-1 -right-1 min-w-4 rounded-full bg-ink px-1 text-center font-mono text-[10px] text-white tabular-nums sm:static sm:bg-neutral-100 sm:px-1.5 sm:text-xs sm:text-ink"
          >{{ activeCount }}</span
        >
      </button>

      <div
        v-if="popup === 'filters'"
        ref="panel"
        class="pointer-events-auto absolute inset-x-0 top-full mt-2"
      >
        <ShelfFilterPanel
          v-model:category="category"
          v-model:family="family"
          v-model:features="features"
          :candidates="candidates"
          :available-families="availableFamilies"
          :expanded="!scrolled"
          @close="closePopup"
        />
      </div>
    </div>
  </header>
</template>

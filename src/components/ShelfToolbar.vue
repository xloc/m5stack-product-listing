<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import {
  IconAdjustmentsHorizontal,
  IconArrowsSort,
  IconChevronDown,
  IconSearch,
  IconX,
} from "@tabler/icons-vue";
import {
  categories,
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
const open = ref(false);
const input = ref<HTMLInputElement | null>(null);
const filterButton = ref<HTMLButtonElement | null>(null);
const panel = ref<HTMLElement | null>(null);
const activeCount = computed(
  () => Number(category.value !== "all") + Number(family.value !== "all") + features.value.length,
);
const island =
  "pointer-events-auto flex h-10 min-w-0 items-center gap-2 rounded-full border border-neutral-200 bg-white text-sm shadow-sm sm:h-11";
let pullStart: { x: number; y: number } | undefined;
let overscrollDistance = 0;
let lastWheelTime = 0;

function updateScroll() {
  scrolled.value = window.scrollY > 0;
}
function outsideClick(event: PointerEvent) {
  const target = event.target as Node;
  if (open.value && !panel.value?.contains(target) && !filterButton.value?.contains(target)) {
    open.value = false;
  }
}
function closeFilters() {
  open.value = false;
  filterButton.value?.focus({ preventScroll: true });
}
function escape(event: KeyboardEvent) {
  if (event.key === "Escape" && open.value && !event.defaultPrevented) {
    event.preventDefault();
    closeFilters();
  }
}
function pullDownStart(event: TouchEvent) {
  pullStart = undefined;
  if (open.value || window.scrollY > 0 || event.touches.length !== 1) return;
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
    open.value = true;
    pullStart = undefined;
  }
}
function wheelUpAtTop(event: WheelEvent) {
  if (
    open.value ||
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
    open.value = true;
    overscrollDistance = 0;
  }
}
onMounted(() => {
  updateScroll();
  window.addEventListener("scroll", updateScroll, { passive: true });
  window.addEventListener("wheel", wheelUpAtTop, { passive: true });
  window.addEventListener("touchstart", pullDownStart, { passive: true });
  window.addEventListener("touchmove", pullDownMove, { passive: false });
  document.addEventListener("pointerdown", outsideClick);
  document.addEventListener("keydown", escape);
});
onUnmounted(() => {
  window.removeEventListener("scroll", updateScroll);
  window.removeEventListener("wheel", wheelUpAtTop);
  window.removeEventListener("touchstart", pullDownStart);
  window.removeEventListener("touchmove", pullDownMove);
  document.removeEventListener("pointerdown", outsideClick);
  document.removeEventListener("keydown", escape);
});
</script>

<template>
  <header
    aria-label="货架工具栏"
    class="pointer-events-none sticky top-0 z-30 px-3 pt-3 pb-2 sm:px-6 sm:pt-4 sm:pb-3"
    :class="scrolled ? 'bg-transparent' : 'bg-white'"
  >
    <div
      class="relative mx-auto grid max-w-[960px] grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 sm:gap-3"
    >
      <label :class="island" class="px-3 text-muted focus-within:border-accent sm:px-4">
        <IconSearch :size="18" stroke="1.8" aria-hidden="true" class="shrink-0" />
        <input
          ref="input"
          v-model="query"
          type="search"
          aria-label="搜索产品"
          placeholder="搜索产品、型号或功能"
          autocomplete="off"
          class="w-full min-w-0 text-base text-ink outline-none sm:text-sm [&::-webkit-search-cancel-button]:hidden"
        />
        <button
          v-if="query"
          type="button"
          aria-label="清空搜索"
          class="grid size-6 shrink-0 cursor-pointer place-items-center rounded-full hover:bg-neutral-100"
          @click="
            query = '';
            input?.focus();
          "
        >
          <IconX :size="15" />
        </button>
      </label>
      <label :class="island" class="relative text-muted focus-within:border-accent">
        <IconArrowsSort
          :size="17"
          stroke="1.8"
          aria-hidden="true"
          class="pointer-events-none absolute left-3 hidden sm:block"
        />
        <select
          v-model="sort"
          aria-label="排序"
          class="h-full max-w-[108px] cursor-pointer appearance-none rounded-full pr-6 pl-2.5 text-base text-ink outline-none sm:max-w-none sm:pr-8 sm:pl-9 sm:text-sm"
        >
          <option v-for="key in sorts" :key="key" :value="key">{{ sortLabels[key] }}</option>
        </select>
        <IconChevronDown
          :size="14"
          aria-hidden="true"
          class="pointer-events-none absolute right-2 sm:right-3"
        />
      </label>
      <button
        ref="filterButton"
        type="button"
        :class="[island, open || activeCount ? 'border-neutral-400' : '']"
        class="cursor-pointer gap-1.5 px-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:px-4"
        aria-controls="shelf-filters"
        :aria-expanded="open"
        @click="open = !open"
      >
        <IconAdjustmentsHorizontal :size="17" stroke="1.8" aria-hidden="true" class="shrink-0" />
        <span>筛选</span>
        <span
          v-if="activeCount"
          class="rounded-full bg-neutral-100 px-1.5 font-mono text-xs tabular-nums"
          >{{ activeCount }}</span
        >
      </button>
      <div v-if="open" ref="panel" class="pointer-events-auto absolute inset-x-0 top-full mt-2">
        <ShelfFilterPanel
          v-model:category="category"
          v-model:family="family"
          v-model:features="features"
          :candidates="candidates"
          :available-families="availableFamilies"
          :result-count="resultCount"
          :expanded="!scrolled"
          @close="closeFilters"
        />
      </div>
    </div>
  </header>
  <div class="border-b border-line bg-white px-3 pb-3 sm:px-6 sm:pb-4">
    <div class="mx-auto flex max-w-[960px] items-center justify-between gap-3">
      <div
        role="group"
        aria-label="产品类型快捷筛选"
        class="-mx-1 flex min-w-0 items-center gap-1.5 overflow-x-auto px-1 py-1"
      >
        <ShelfFilterChip
          v-for="item in categories"
          :key="item.id"
          :active="category === item.id"
          @click="category = item.id"
        >
          {{ item.label }}
        </ShelfFilterChip>
      </div>
      <span role="status" class="hidden shrink-0 text-sm text-muted sm:block"
        >{{ resultCount }} 款产品</span
      >
    </div>
  </div>
</template>

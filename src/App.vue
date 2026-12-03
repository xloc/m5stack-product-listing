<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import {
  IconArrowUpRight,
  IconBook2,
  IconChevronDown,
  IconLayoutGrid,
  IconMinus,
  IconPlus,
  IconSearch,
  IconTags,
  IconX,
  IconAdjustmentsHorizontal,
  IconFilterOff,
} from "@tabler/icons-vue";
import ShelfSidebar from "./components/ShelfSidebar.vue";
import ProductCard from "./components/ProductCard.vue";
import ProductDetail from "./components/ProductDetail.vue";
import {
  categories,
  categoryLabel,
  families,
  familyLabels,
  featureGroup,
  featureGroupColors,
  groups,
  groupLabels,
  productFamily,
  type Catalog,
  type Category,
  type Family,
  type Group,
  type Product,
} from "./catalog";
import { maxZoom, minZoom, useShelfZoom } from "./composables/useShelfZoom";

const { catalog } = defineProps<{ catalog: Catalog }>();
const { allFeatures, byId, matchingProducts, categoryCounts } = catalog;
const params = new URLSearchParams(location.search);
const query = ref(params.get("q") ?? "");
const category = ref<Category>(categories.find((c) => c.id === params.get("type"))?.id ?? "all");
const family = ref<Family>(families.find((id) => id === params.get("family")) ?? "all");
const selected = ref([...new Set(params.getAll("feature").filter((f) => allFeatures.has(f)))]);
const group = ref<Group>(groups.find((g) => g === params.get("labels")) ?? "featured");
const initialZoom = Number(params.get("zoom") ?? 100);
const zoom = ref(
  Number.isFinite(initialZoom) ? Math.max(minZoom, Math.min(maxZoom, initialZoom)) : 100,
);
const pageSize = 72;
const limit = ref<number>(Math.max(pageSize, Number(history.state?.shelfLimit) || 0));
const grid = ref<HTMLElement | null>(null);
const search = ref<HTMLInputElement | null>(null);
const more = ref<HTMLElement | null>(null);
const filters = ref<HTMLDialogElement | null>(null);
const route = ref(location.hash);
const inDetails = computed(() => route.value.startsWith("#/product/"));
const product = computed(() => {
  if (!inDetails.value) return undefined;
  try {
    return byId.get(decodeURIComponent(route.value.slice("#/product/".length)));
  } catch {
    return undefined;
  }
});
const typed = computed(() => matchingProducts(query.value, category.value));
const familyCounts = computed(() => {
  const counts = new Map<Family, number>();
  for (const product of typed.value) {
    const id = productFamily(product);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
});
const candidates = computed(() =>
  family.value === "all"
    ? typed.value
    : typed.value.filter((product) => productFamily(product) === family.value),
);
const results = computed(() =>
  candidates.value.filter((p) => selected.value.every((f) => p.features.includes(f))),
);
const visible = computed(() => results.value.slice(0, limit.value));
const { gap, columns, rowHeight, compact, setZoom, touchStart, touchMove, touchEnd, wheel } =
  useShelfZoom(grid, zoom);
const isFiltered = computed(() =>
  Boolean(
    query.value || selected.value.length || category.value !== "all" || family.value !== "all",
  ),
);
let observer: IntersectionObserver | undefined;
let priorScrollMode: ScrollRestoration;

function toggleFeature(f: string) {
  selected.value = selected.value.includes(f)
    ? selected.value.filter((value) => value !== f)
    : [...selected.value, f];
}
function resetFilters() {
  query.value = "";
  category.value = "all";
  family.value = "all";
  selected.value = [];
}
function loadMore() {
  limit.value = Math.min(limit.value + pageSize, results.value.length);
}
watch([query, category, family, selected], () => {
  limit.value = pageSize;
});
watch([query, category, family, selected, group, zoom], () => {
  if (inDetails.value) return;
  const url = new URL(location.href);
  for (const key of ["q", "type", "family", "feature", "labels", "zoom"])
    url.searchParams.delete(key);
  if (query.value.trim()) url.searchParams.set("q", query.value.trim());
  if (category.value !== "all") url.searchParams.set("type", category.value);
  if (family.value !== "all") url.searchParams.set("family", family.value);
  for (const f of selected.value) url.searchParams.append("feature", f);
  if (group.value !== "featured") url.searchParams.set("labels", group.value);
  if (zoom.value !== 100) url.searchParams.set("zoom", String(zoom.value));
  history.replaceState(history.state, "", url);
});
function openProduct(p: Product, event: MouseEvent) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
    return;
  event.preventDefault();
  history.replaceState(
    { ...history.state, shelfY: scrollY, shelfLimit: limit.value, focusId: p.id },
    "",
  );
  history.pushState({ fromShelf: true }, "", "#/product/" + encodeURIComponent(p.id));
  changeRoute();
}
function back() {
  if (history.state?.fromShelf) history.back();
  else {
    history.replaceState({}, "", location.pathname + location.search);
    changeRoute();
  }
}
function changeRoute() {
  if (route.value === location.hash) return;
  route.value = location.hash;
  const state = history.state;
  if (!inDetails.value && state?.shelfLimit) limit.value = Math.max(limit.value, state.shelfLimit);
  void nextTick(() => {
    if (inDetails.value) {
      window.scrollTo(0, 0);
      document.querySelector<HTMLElement>("#details h1")?.focus({ preventScroll: true });
    } else {
      window.scrollTo(0, state?.shelfY ?? 0);
      if (state?.focusId)
        grid.value
          ?.querySelector<HTMLElement>('[data-product="' + CSS.escape(state.focusId) + '"]')
          ?.focus({ preventScroll: true });
    }
  });
}
function shortcut(event: KeyboardEvent) {
  if (
    event.key !== "/" ||
    inDetails.value ||
    filters.value?.open ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey
  )
    return;
  if ((event.target as HTMLElement)?.closest("input, textarea, select, [contenteditable=true]"))
    return;
  event.preventDefault();
  search.value?.focus();
}
watch(
  [inDetails, product],
  () => {
    document.title =
      (inDetails.value ? (product.value?.name ?? "未找到产品") : "产品货架") + " · M5Stack";
  },
  { immediate: true },
);

onMounted(() => {
  priorScrollMode = history.scrollRestoration;
  history.scrollRestoration = "manual";
  window.addEventListener("hashchange", changeRoute);
  window.addEventListener("popstate", changeRoute);
  window.addEventListener("keydown", shortcut);
  if ("IntersectionObserver" in window && more.value) {
    observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !inDetails.value && limit.value < results.value.length)
          loadMore();
      },
      { rootMargin: "400px" },
    );
    observer.observe(more.value);
  }
});
onUnmounted(() => {
  observer?.disconnect();
  history.scrollRestoration = priorScrollMode;
  window.removeEventListener("hashchange", changeRoute);
  window.removeEventListener("popstate", changeRoute);
  window.removeEventListener("keydown", shortcut);
});
</script>

<template>
  <header class="border-b border-line bg-white">
    <div
      class="mx-auto flex h-16 max-w-[1920px] items-center justify-between gap-3 px-4 sm:px-7 lg:px-9"
    >
      <a
        href="./"
        class="inline-flex items-center gap-2.5 rounded-sm text-ink"
        aria-label="M5Stack 产品货架首页"
      >
        <img src="/favicon.svg" alt="" width="33" height="33" />
        <span lang="en" class="text-[23px] font-bold tracking-[-0.07em]">M5Stack</span>
        <span class="mx-1 hidden h-4 w-px bg-line sm:block"></span
        ><span class="hidden text-sm font-medium text-muted sm:block">硬件图鉴</span>
      </a>
      <a
        href="https://docs.m5stack.com/zh_CN/"
        target="_blank"
        rel="noopener noreferrer"
        class="flex items-center gap-2 rounded-md px-2 py-2 text-sm text-muted hover:bg-canvas hover:text-ink"
      >
        <IconBook2 :size="17" stroke="1.6" />官方文档<IconArrowUpRight :size="14" />
      </a>
    </div>
  </header>
  <div
    v-show="!inDetails"
    class="mx-auto grid max-w-[1920px] lg:grid-cols-[216px_minmax(0,1fr)] xl:grid-cols-[236px_minmax(0,1fr)]"
  >
    <aside
      aria-label="目录与筛选"
      class="hidden min-h-[calc(100svh-64px)] border-r border-line bg-[#f4f5f1] lg:block"
    >
      <div class="sticky top-0 max-h-screen overflow-y-auto px-4 py-7 xl:px-5">
        <ShelfSidebar
          :category-counts="categoryCounts"
          :category="category"
          v-model:family="family"
          :family-counts="familyCounts"
          :selected="selected"
          :candidates="candidates"
          @category="category = $event"
          @toggle="toggleFeature"
          @clear="selected = []"
        />
        <a
          class="mt-7 flex items-center gap-1.5 border-t border-line px-3 pt-5 text-xs text-muted hover:text-accent"
          href="https://shop.m5stack.com/collections/all"
          target="_blank"
          rel="noopener noreferrer"
          >来源 · M5Stack 官方商店<IconArrowUpRight :size="13"
        /></a>
      </div>
    </aside>
    <main class="min-w-0 px-3 pt-5 pb-10 sm:px-6 sm:pt-7 xl:px-8 xl:pt-8">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <h1 class="text-[30px] leading-tight font-bold tracking-tight sm:text-[36px]">产品货架</h1>
        <label
          class="flex w-full items-center gap-2.5 rounded-lg border border-line bg-white px-3.5 py-2.5 text-muted focus-within:border-accent focus-within:outline-1 focus-within:outline-accent sm:w-[min(40%,360px)]"
        >
          <IconSearch :size="18" stroke="1.8" /><input
            ref="search"
            v-model="query"
            type="search"
            placeholder="搜索产品、型号或功能"
            aria-label="搜索产品、型号或功能"
            class="min-w-0 flex-1 text-sm text-ink outline-none placeholder:text-[#737b74] [&::-webkit-search-cancel-button]:hidden"
          />
          <button
            v-if="query"
            type="button"
            aria-label="清空搜索"
            @click="
              query = '';
              search?.focus();
            "
            class="cursor-pointer"
          >
            <IconX :size="15" />
          </button>
          <kbd
            v-else
            aria-hidden="true"
            class="hidden rounded border border-line bg-canvas px-1.5 font-mono text-xs leading-5 sm:block"
            >/</kbd
          >
        </label>
      </div>
      <div
        class="sticky top-0 z-20 mt-5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-y border-line bg-canvas/95 py-2.5 backdrop-blur sm:mt-6"
      >
        <div class="flex items-center gap-2 text-sm font-medium">
          <IconLayoutGrid :size="17" stroke="1.8" class="text-accent" /><span>{{
            categoryLabel(category)
          }}</span>
          <span
            aria-live="polite"
            class="rounded bg-[#e9ece6] px-1.5 py-0.5 font-mono text-xs text-[#4e584e]"
            >{{ results.length }}</span
          >
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button
            class="flex cursor-pointer items-center gap-1.5 rounded-md border border-line bg-white px-2 py-1.5 text-xs lg:hidden"
            @click="filters?.showModal()"
          >
            <IconAdjustmentsHorizontal :size="15" />筛选
          </button>
          <label
            class="relative flex items-center gap-1.5 rounded-md border border-line bg-white pl-2 text-xs text-muted focus-within:outline-2 focus-within:outline-accent"
          >
            <IconTags :size="16" aria-hidden="true" />
            <select
              v-model="group"
              aria-label="卡片显示的功能类别"
              class="cursor-pointer appearance-none rounded py-1.5 pr-6 text-xs text-ink outline-none"
            >
              <option v-for="g in groups" :key="g" :value="g">{{ groupLabels[g] }}</option>
            </select>
            <IconChevronDown :size="13" class="pointer-events-none absolute right-1.5" />
          </label>
          <div
            role="group"
            aria-label="货架缩放"
            class="flex h-[30px] items-center gap-1 rounded-md border border-line bg-white px-1"
          >
            <button
              type="button"
              :disabled="zoom <= minZoom"
              aria-label="缩小卡片"
              title="缩小卡片"
              @click="setZoom(zoom - 10)"
              class="grid size-6 cursor-pointer place-items-center rounded hover:bg-canvas disabled:opacity-30"
            >
              <IconMinus :size="14" />
            </button>
            <input
              type="range"
              :min="minZoom"
              :max="maxZoom"
              :value="zoom"
              :aria-valuetext="zoom + '%'"
              aria-label="卡片缩放比例"
              @input="setZoom(Number(($event.target as HTMLInputElement).value))"
              class="h-1 w-10 cursor-pointer accent-accent sm:w-16"
            />
            <button
              type="button"
              :disabled="zoom >= maxZoom"
              aria-label="放大卡片"
              title="放大卡片"
              @click="setZoom(zoom + 10)"
              class="grid size-6 cursor-pointer place-items-center rounded hover:bg-canvas disabled:opacity-30"
            >
              <IconPlus :size="14" />
            </button>
          </div>
        </div>
      </div>
      <div v-if="selected.length || family !== 'all'" class="mt-3 flex flex-wrap gap-1.5">
        <button
          v-if="family !== 'all'"
          type="button"
          :aria-label="'移除系列筛选：' + familyLabels[family]"
          @click="family = 'all'"
          class="flex cursor-pointer items-center gap-1.5 rounded bg-[#e9ece6] px-2 py-1 text-xs"
        >
          {{ familyLabels[family] }}<IconX :size="13" />
        </button>
        <button
          v-for="f in selected"
          :key="f"
          @click="toggleFeature(f)"
          :aria-label="'移除筛选：' + f"
          class="flex cursor-pointer items-center gap-1.5 rounded px-2 py-1 text-xs"
          :class="featureGroupColors[featureGroup(f)]"
        >
          {{ f }}<IconX :size="13" />
        </button>
      </div>
      <div
        ref="grid"
        class="mt-4 grid touch-pan-y grid-flow-row-dense items-stretch"
        :style="{
          gridTemplateColumns: 'repeat(' + columns + ', minmax(0, 1fr))',
          gridAutoRows: rowHeight + 'px',
          gap: gap + 'px',
        }"
        @touchstart.passive="touchStart"
        @touchmove="touchMove"
        @touchend.passive="touchEnd"
        @touchcancel.passive="touchEnd"
        @wheel="wheel"
      >
        <ProductCard
          v-for="(p, index) in visible"
          :key="p.id"
          :product="p"
          :group="group"
          :selected="selected"
          :compact="compact"
          :columns="columns"
          :eager="index < 8"
          @open="openProduct"
        />
      </div>
      <section
        v-if="!results.length"
        class="grid justify-items-center gap-3 rounded-xl border border-dashed border-line bg-white p-8 text-center sm:p-14"
      >
        <IconFilterOff :size="30" stroke="1.5" class="text-muted" />
        <h2 class="text-xl font-semibold">没有找到匹配的产品</h2>
        <p class="text-sm text-muted">试试其他型号，或移除部分筛选条件。</p>
        <button
          v-if="isFiltered"
          @click="resetFilters"
          class="cursor-pointer rounded-md bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-accent"
        >
          清除搜索与筛选
        </button>
      </section>
      <div ref="more" class="mt-5 flex justify-center">
        <button
          v-if="visible.length < results.length"
          type="button"
          @click="loadMore"
          class="cursor-pointer rounded-md border border-line bg-white px-4 py-2 text-sm hover:border-ink"
        >
          显示更多产品
        </button>
      </div>
    </main>
  </div>
  <ProductDetail v-if="inDetails" :key="route" :product="product" @back="back" />
  <dialog
    ref="filters"
    aria-labelledby="filter-heading"
    class="fixed inset-0 m-auto max-h-[85svh] w-[min(92vw,380px)] overflow-auto rounded-xl border border-line bg-white p-5 text-ink shadow-xl backdrop:bg-black/35"
  >
    <div class="mb-5 flex items-center justify-between">
      <h2 id="filter-heading" class="text-lg font-semibold">筛选产品</h2>
      <button
        aria-label="关闭筛选"
        @click="filters?.close()"
        class="cursor-pointer rounded p-1 hover:bg-canvas"
      >
        <IconX :size="20" />
      </button>
    </div>
    <ShelfSidebar
      :category-counts="categoryCounts"
      :category="category"
      v-model:family="family"
      :family-counts="familyCounts"
      :selected="selected"
      :candidates="candidates"
      @category="category = $event"
      @toggle="toggleFeature"
      @clear="selected = []"
    />
    <button
      @click="filters?.close()"
      class="sticky bottom-0 mt-5 w-full cursor-pointer rounded-lg bg-ink px-3 py-2.5 text-sm font-medium text-white"
    >
      查看 {{ results.length }} 款产品
    </button>
  </dialog>
</template>

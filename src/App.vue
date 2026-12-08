<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { IconFilterOff } from "@tabler/icons-vue";
import { useI18n } from "vue-i18n";
import ProductCard from "./components/ProductCard.vue";
import ProductDetail from "./components/ProductDetail.vue";
import ShelfToolbar from "./components/ShelfToolbar.vue";
import {
  categories,
  families,
  groups,
  productFamily,
  sortProducts,
  sorts,
  type Catalog,
  type Category,
  type Family,
  type Group,
  type Product,
  type Sort,
} from "./catalog";
import { maxZoom, minZoom, useShelfZoom } from "./composables/useShelfZoom";
import { isLocale, preferredLocale, useLanguagePreference, type Locale } from "./i18n";

const { catalog } = defineProps<{ catalog: Catalog }>();
const { t, locale } = useI18n({ useScope: "global" });
const savedLanguage = useLanguagePreference();
const language = computed<Locale>({
  get: () => preferredLocale(savedLanguage.value),
  set: (value) => {
    if (isLocale(value)) savedLanguage.value = value;
  },
});
watch(
  language,
  (value) => {
    locale.value = value;
    document.documentElement.lang = value;
  },
  { immediate: true },
);
const { allFeatures, byId, matchingProducts } = catalog;
const params = new URLSearchParams(location.search);
const query = ref(params.get("q") ?? "");
const category = ref<Category>(categories.find((c) => c.id === params.get("type"))?.id ?? "all");
const family = ref<Family>(families.find((id) => id === params.get("family")) ?? "all");
const selected = ref([...new Set(params.getAll("feature").filter((f) => allFeatures.has(f)))]);
const group = ref<Group>(groups.find((g) => g === params.get("labels")) ?? "featured");
const sort = ref<Sort>(sorts.find((id) => id === params.get("sort")) ?? "name");
const initialZoom = Number(params.get("zoom") ?? 100);
const zoom = ref(
  Number.isFinite(initialZoom) ? Math.max(minZoom, Math.min(maxZoom, initialZoom)) : 100,
);
const pageSize = 72;
const limit = ref<number>(Math.max(pageSize, Number(history.state?.shelfLimit) || 0));
const grid = ref<HTMLElement | null>(null);
const more = ref<HTMLElement | null>(null);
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
const candidates = computed(() =>
  family.value === "all"
    ? typed.value
    : typed.value.filter((product) => productFamily(product) === family.value),
);
const results = computed(() =>
  sortProducts(
    candidates.value.filter((p) => selected.value.every((f) => p.features.includes(f))),
    sort.value,
  ),
);
const visible = computed(() => results.value.slice(0, limit.value));
const { columns, compact, touchStart, touchMove, touchEnd, wheel } = useShelfZoom(grid, zoom);
const isFiltered = computed(() =>
  Boolean(
    query.value || selected.value.length || category.value !== "all" || family.value !== "all",
  ),
);
let observer: IntersectionObserver | undefined;
let priorScrollMode: ScrollRestoration;

function resetFilters() {
  query.value = "";
  category.value = "all";
  family.value = "all";
  selected.value = [];
}
function loadMore() {
  limit.value = Math.min(limit.value + pageSize, results.value.length);
}
watch([query, category, family, selected, sort, group, zoom], () => {
  if (inDetails.value) return;
  const url = new URL(location.href);
  for (const key of ["q", "type", "family", "feature", "sort", "labels", "zoom"])
    url.searchParams.delete(key);
  if (query.value.trim()) url.searchParams.set("q", query.value.trim());
  if (category.value !== "all") url.searchParams.set("type", category.value);
  if (family.value !== "all") url.searchParams.set("family", family.value);
  for (const f of selected.value) url.searchParams.append("feature", f);
  if (sort.value !== "name") url.searchParams.set("sort", sort.value);
  if (group.value !== "featured") url.searchParams.set("labels", group.value);
  if (zoom.value !== 100) url.searchParams.set("zoom", String(zoom.value));
  history.replaceState(history.state, "", url);
});
function openProduct(p: Product, event: MouseEvent) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
    return;
  event.preventDefault();
  history.replaceState(
    {
      ...history.state,
      shelfY: scrollY,
      shelfLimit: limit.value,
      focusId: p.id,
    },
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
watch(
  [inDetails, product, locale],
  () => {
    document.title =
      (inDetails.value ? (product.value?.name ?? t("Product not found")) : t("Product shelf")) +
      " · M5Stack";
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute(
        "content",
        t(
          "Browse M5Stack development boards, units, modules, kits, and accessories by model and feature.",
        ),
      );
  },
  { immediate: true },
);

onMounted(() => {
  priorScrollMode = history.scrollRestoration;
  history.scrollRestoration = "manual";
  window.addEventListener("hashchange", changeRoute);
  window.addEventListener("popstate", changeRoute);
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
});
</script>

<template>
  <main
    v-show="!inDetails"
    :aria-label="t('M5Stack product shelf')"
    class="w-full [--shelf-toolbar-height:3.5rem] [overflow-anchor:none] sm:[--shelf-toolbar-height:4rem]"
  >
    <ShelfToolbar
      v-if="!inDetails"
      v-model:language="language"
      v-model:query="query"
      v-model:sort="sort"
      v-model:category="category"
      v-model:family="family"
      v-model:features="selected"
      :products="catalog.products"
      :result-count="results.length"
    />
    <div class="min-h-[calc(100dvh-var(--shelf-toolbar-height))]">
      <div
        ref="grid"
        class="grid touch-pan-y"
        :style="{
          gridTemplateColumns: 'repeat(' + columns + ', minmax(0, 1fr))',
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
          :eager="index < 8"
          @open="openProduct"
        />
      </div>
      <section
        v-if="!results.length"
        class="grid justify-items-center gap-3 bg-white p-8 text-center sm:p-14"
      >
        <IconFilterOff :size="30" stroke="1.5" class="text-muted" />
        <h2 class="text-xl font-semibold">{{ t("No matching products") }}</h2>
        <button
          v-if="isFiltered"
          @click="resetFilters"
          class="cursor-pointer rounded-md bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-accent"
        >
          {{ t("Clear search and filters") }}
        </button>
      </section>
      <div ref="more" class="flex justify-center">
        <button
          v-if="visible.length < results.length"
          type="button"
          @click="loadMore"
          class="my-5 cursor-pointer rounded-md border border-line bg-white px-4 py-2 text-sm hover:border-ink"
        >
          {{ t("Show more products") }}
        </button>
      </div>
    </div>
  </main>
  <ProductDetail
    v-if="inDetails"
    :key="route"
    v-model:language="language"
    :product="product"
    @back="back"
  />
</template>

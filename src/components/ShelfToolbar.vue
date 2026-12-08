<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import {
  IconAdjustmentsHorizontal,
  IconArrowsSort,
  IconCheck,
  IconChevronDown,
  IconFilterOff,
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
import { featureLabel } from "../catalogLocalization";
import { usePopoverDismiss } from "../composables/usePopoverDismiss";
import type { Locale } from "../i18n";
import LanguageSelect from "./LanguageSelect.vue";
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
const language = defineModel<Locale>("language", { required: true });
const { t, n } = useI18n({ useScope: "global" });

const scrolled = ref(false);
const sortOpen = ref(false);
const filtersOpen = ref(false);
const content = ref<HTMLElement | null>(null);
const input = ref<HTMLInputElement | null>(null);
const sortControl = ref<HTMLElement | null>(null);
const sortButton = ref<HTMLButtonElement | null>(null);
const sortMenu = ref<HTMLElement | null>(null);
const filterButton = ref<HTMLButtonElement | null>(null);
usePopoverDismiss(sortControl, sortOpen, closeSort);
const shortSortLabels: Record<Sort, string> = {
  name: "Name",
  sku: "SKU",
  family: "Series",
  release: "Newest",
  "release-asc": "Oldest",
};
const activeFilters = computed(() => {
  const filters = features.value.map((feature) => {
    const label = featureLabel(feature, language.value);
    return {
      key: "feature:" + feature,
      label,
      removeLabel: t("Remove feature filter · {label}", { label }),
      tone: featureGroupColors[featureGroup(feature)],
      remove: () => {
        features.value = features.value.filter((value) => value !== feature);
      },
    };
  });
  if (family.value !== "all") {
    const label = t(familyLabels[family.value]);
    filters.unshift({
      key: "family",
      label,
      removeLabel: t("Remove series filter · {label}", { label }),
      tone: "bg-neutral-100 text-ink",
      remove: () => {
        family.value = "all";
      },
    });
  }
  if (category.value !== "all") {
    const label = t(categoryLabel(category.value));
    filters.unshift({
      key: "type",
      label,
      removeLabel: t("Remove type filter · {label}", { label }),
      tone: "bg-neutral-100 text-ink",
      remove: () => {
        category.value = "all";
      },
    });
  }
  return filters;
});
const showClearFilters = computed(() => filtersOpen.value && activeFilters.value.length > 1);
const island = computed(() => [
  "pointer-events-auto flex h-10 min-w-0 items-center rounded-full border border-neutral-200 bg-white text-sm sm:h-11",
  !filtersOpen.value && "shadow-sm",
]);

function updateScroll() {
  scrolled.value = window.scrollY > 0;
}
function closeSort() {
  sortOpen.value = false;
  sortButton.value?.focus({ preventScroll: true });
}
function closeFilters() {
  filtersOpen.value = false;
  filterButton.value?.focus({ preventScroll: true });
}
function clearFilters() {
  category.value = "all";
  family.value = "all";
  features.value = [];
  filterButton.value?.focus({ preventScroll: true });
}
function toggleFilters() {
  if (filtersOpen.value) {
    closeFilters();
    return;
  }
  sortOpen.value = false;
  filtersOpen.value = true;
  void nextTick(() =>
    content.value?.querySelector<HTMLElement>("#shelf-filters")?.focus({ preventScroll: true }),
  );
}
function escape(event: KeyboardEvent) {
  if (event.key !== "Escape" || event.defaultPrevented || (!sortOpen.value && !filtersOpen.value))
    return;
  event.preventDefault();
  if (sortOpen.value) closeSort();
  else closeFilters();
}
function showSort() {
  sortOpen.value = true;
  void nextTick(() => {
    sortMenu.value
      ?.querySelector<HTMLElement>('[aria-checked="true"]')
      ?.focus({ preventScroll: true });
  });
}
function toggleSort() {
  if (sortOpen.value) closeSort();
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
  closeSort();
}
onMounted(() => {
  updateScroll();
  window.addEventListener("scroll", updateScroll, { passive: true });
  document.addEventListener("keydown", escape);
});
onUnmounted(() => {
  window.removeEventListener("scroll", updateScroll);
  document.removeEventListener("keydown", escape);
});
</script>

<template>
  <header :aria-label="t('Shelf toolbar')" class="pointer-events-none sticky top-0 z-30">
    <div
      class="h-[var(--shelf-toolbar-height)] border-b px-2 sm:px-6"
      :class="[
        filtersOpen || !scrolled ? 'bg-white' : 'bg-transparent',
        filtersOpen || scrolled ? 'border-transparent' : 'border-line',
      ]"
    >
      <div
        class="relative grid h-full items-center gap-1 sm:gap-3"
        :class="
          showClearFilters
            ? 'grid-cols-[auto_auto_minmax(0,1fr)_auto_auto]'
            : 'grid-cols-[auto_auto_minmax(0,1fr)_auto]'
        "
      >
        <div
          role="search"
          :class="island"
          class="group/search w-[min(15rem,42vw,calc(100vw-14rem))] gap-1 px-1.5 text-muted focus-within:border-accent sm:w-[min(24rem,45vw)] sm:gap-1.5 sm:px-3"
        >
          <IconSearch :size="16" stroke="1.8" aria-hidden="true" class="shrink-0" />
          <input
            ref="input"
            v-model="query"
            type="search"
            :aria-label="t('Search products')"
            :placeholder="t('Search')"
            autocomplete="off"
            class="w-full min-w-0 text-base text-ink outline-none sm:text-sm [&::-webkit-search-cancel-button]:hidden"
          />
          <output
            class="shrink-0 whitespace-nowrap text-right text-xs tabular-nums"
            aria-live="polite"
          >
            <span class="sm:hidden" aria-hidden="true">{{ n(resultCount) }}</span>
            <span class="sr-only sm:not-sr-only">
              {{ t("{count} product | {count} products", resultCount) }}
            </span>
          </output>
          <button
            type="button"
            :aria-label="t('Clear search')"
            :disabled="!query"
            class="grid size-5 shrink-0 cursor-pointer place-items-center rounded-full text-ink enabled:hover:bg-neutral-100 disabled:hidden disabled:cursor-default disabled:opacity-40 disabled:group-focus-within/search:grid"
            @click="
              query = '';
              input?.focus();
            "
          >
            <IconX :size="13" aria-hidden="true" />
          </button>
        </div>

        <div ref="sortControl" class="sm:relative">
          <button
            ref="sortButton"
            type="button"
            :class="island"
            class="cursor-pointer gap-1 px-2 focus-visible:outline-2 focus-visible:outline-accent lg:gap-1.5 lg:px-3"
            :aria-label="t('Sort by {order}', { order: t(sortLabels[sort]) })"
            aria-haspopup="menu"
            aria-controls="shelf-sort"
            :aria-expanded="sortOpen"
            :title="t('Sort by {order}', { order: t(sortLabels[sort]) })"
            @click="toggleSort"
            @keydown.down.prevent="showSort"
            @keydown.up.prevent="showSort"
          >
            <IconArrowsSort
              :size="16"
              stroke="1.8"
              aria-hidden="true"
              class="hidden shrink-0 lg:block"
            />
            <span aria-hidden="true" class="grid text-left whitespace-nowrap">
              <!-- The longest label sizes this cell even when another label is selected. -->
              <span
                v-for="key in sorts"
                :key="key"
                class="col-start-1 row-start-1"
                :class="key !== sort && 'invisible'"
              >
                <span class="block text-xs lg:hidden">{{ t(shortSortLabels[key]) }}</span>
                <span class="hidden lg:block">{{ t(sortLabels[key]) }}</span>
              </span>
            </span>
            <IconChevronDown :size="13" aria-hidden="true" class="shrink-0 text-muted" />
          </button>
          <div
            v-if="sortOpen"
            id="shelf-sort"
            ref="sortMenu"
            role="menu"
            :aria-label="t('Sort order')"
            class="pointer-events-auto absolute top-full left-0 z-10 mt-2 w-max max-w-full rounded-xl border border-neutral-200 bg-white p-1.5 shadow-[0_14px_42px_rgba(30,40,33,0.16)] sm:right-0 sm:left-auto sm:max-w-[calc(100vw-3rem)]"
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
              <span class="min-w-0 wrap-anywhere">{{ t(sortLabels[key]) }}</span>
              <IconCheck
                class="shrink-0"
                :class="sort !== key && 'invisible'"
                :size="16"
                stroke="2"
                aria-hidden="true"
              />
            </button>
          </div>
        </div>

        <div
          role="group"
          :aria-label="t('Product filters')"
          :class="island"
          class="max-w-full justify-self-start"
        >
          <button
            ref="filterButton"
            type="button"
            class="flex h-full shrink-0 cursor-pointer items-center gap-2 rounded-full px-2.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent sm:px-3.5"
            :class="filtersOpen && 'text-accent'"
            :aria-label="t('Filter')"
            aria-controls="shelf-filters"
            :aria-expanded="filtersOpen"
            @click="toggleFilters"
          >
            <IconAdjustmentsHorizontal :size="17" stroke="1.8" aria-hidden="true" />
            <span class="hidden sm:inline">{{ t("Filter") }}</span>
          </button>
          <div
            v-if="activeFilters.length"
            role="group"
            :aria-label="t('Active filters')"
            class="flex min-w-0 items-center gap-1.5 overflow-x-auto py-1 pr-0.5 [scrollbar-width:none] sm:pr-2 [&::-webkit-scrollbar]:hidden"
          >
            <button
              v-for="filter in activeFilters"
              :key="filter.key"
              type="button"
              :aria-label="filter.removeLabel"
              class="group/filter-chip relative inline-flex min-h-7 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2 py-1 text-xs focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
              :class="filter.tone"
              @click="filter.remove"
            >
              {{ filter.label }}
              <span
                aria-hidden="true"
                class="pointer-events-none flex shrink-0 items-center justify-center opacity-50 group-focus-visible/filter-chip:opacity-100 pointer-fine:absolute pointer-fine:inset-y-0 pointer-fine:right-0 pointer-fine:rounded-r-full pointer-fine:bg-inherit pointer-fine:mask-[linear-gradient(to_right,transparent,black_0.5rem)] pointer-fine:px-2 pointer-fine:opacity-0 pointer-fine:group-hover/filter-chip:opacity-100"
              >
                <IconX :size="12" />
              </span>
            </button>
          </div>
        </div>
        <button
          v-if="showClearFilters"
          type="button"
          :aria-label="t('Clear all filters')"
          :title="t('Clear all filters')"
          class="pointer-events-auto inline-flex h-8 cursor-pointer items-center justify-center whitespace-nowrap rounded-full px-1.5 text-xs text-muted hover:bg-neutral-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent lg:px-3"
          @click="clearFilters"
        >
          <IconFilterOff :size="15" aria-hidden="true" class="lg:hidden" />
          <span class="hidden lg:inline">{{ t("Clear all") }}</span>
        </button>
        <LanguageSelect v-model="language" :class="!filtersOpen && 'shadow-sm'" />
      </div>
    </div>
    <div
      class="grid grid-cols-1 transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none"
      :class="filtersOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'"
      :inert="filtersOpen ? undefined : true"
      :aria-hidden="!filtersOpen"
    >
      <div ref="content" class="pointer-events-auto min-h-0 overflow-clip">
        <ShelfFilterPanel
          v-model:category="category"
          v-model:family="family"
          v-model:features="features"
          :products="products"
        />
      </div>
    </div>
    <!-- Extend the shadow past both edges and clip it to the strip below the panel. -->
    <div
      aria-hidden="true"
      class="absolute inset-x-0 top-full h-2 overflow-hidden transition-opacity duration-200 ease-out motion-reduce:transition-none"
      :class="filtersOpen ? 'opacity-100' : 'opacity-0'"
    >
      <div class="absolute -inset-x-2 bottom-full h-2 shadow-sm"></div>
    </div>
  </header>
</template>

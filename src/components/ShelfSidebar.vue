<script setup lang="ts">
import { computed, ref } from "vue";
import {
  IconLayoutGrid,
  IconCpu,
  IconCircuitResistor,
  IconStack2,
  IconPackage,
  IconPlug,
  IconAdjustmentsHorizontal,
  IconChevronDown,
  IconCheck,
  IconSearch,
  IconX,
} from "@tabler/icons-vue";
import {
  categories,
  families,
  familyLabels,
  featureGroup,
  featureGroupColors,
  groups,
  groupLabels,
  type Category,
  type Family,
  type Product,
} from "../catalog";

const props = defineProps<{
  category: Category;
  categoryCounts: Record<Category, number>;
  familyCounts: ReadonlyMap<Family, number>;
  selected: string[];
  candidates: Product[];
}>();
const emit = defineEmits<{ category: [Category]; toggle: [string]; clear: [] }>();
const family = defineModel<Family>("family", { required: true });
const familyOptions = computed(() =>
  families.filter((id) => id === "all" || id === family.value || props.familyCounts.has(id)),
);
const icons = {
  all: IconLayoutGrid,
  boards: IconCpu,
  units: IconCircuitResistor,
  modules: IconStack2,
  kits: IconPackage,
  accessories: IconPlug,
};
const more = ref(false);
const featureQuery = ref("");
const counts = computed(() => {
  const result = new Map<string, number>();
  for (const p of props.candidates) {
    for (const f of p.features) result.set(f, (result.get(f) ?? 0) + 1);
  }
  return result;
});
const options = computed(() =>
  [...new Set([...counts.value.keys(), ...props.selected])].sort(
    (a, b) =>
      (counts.value.get(b) ?? 0) - (counts.value.get(a) ?? 0) || a.localeCompare(b, "zh-CN"),
  ),
);
const common = computed(() => {
  const preferred = ["Wi-Fi", "蓝牙", "触摸屏", "运动传感器", "摄像头", "Grove"];
  return [
    ...new Set([
      ...props.selected,
      ...preferred.filter((s) => counts.value.has(s)),
      ...options.value,
    ]),
  ].slice(0, Math.max(6, props.selected.length));
});
const grouped = computed(() =>
  groups
    .filter((g) => g !== "featured")
    .map((g) => ({
      id: g,
      title: groupLabels[g],
      items: options.value.filter(
        (f) =>
          featureGroup(f) === g &&
          f.toLowerCase().includes(featureQuery.value.trim().toLowerCase()),
      ),
    }))
    .filter((g) => g.items.length),
);
</script>

<template>
  <nav aria-label="产品分类" class="space-y-1">
    <h2 class="mb-3 px-3 text-xs font-semibold tracking-widest text-muted">产品分类</h2>
    <button
      v-for="c in categories"
      :key="c.id"
      type="button"
      class="flex w-full cursor-pointer items-center gap-3 rounded-md border px-3 py-2.5 text-left text-sm transition-colors"
      :class="
        category === c.id
          ? 'border-[#f2d3c3] bg-accent-soft font-semibold text-accent'
          : 'border-transparent text-[#424a44] hover:bg-black/5'
      "
      :aria-pressed="category === c.id"
      @click="emit('category', c.id)"
    >
      <component :is="icons[c.id]" :size="18" stroke="1.7" aria-hidden="true" />
      <span>{{ c.label }}</span>
      <span
        class="ml-auto font-mono text-xs tabular-nums"
        :class="category === c.id ? 'text-accent' : 'text-muted'"
        >{{ categoryCounts[c.id] }}</span
      >
    </button>
  </nav>

  <label class="mt-5 block border-t border-line px-3 pt-5">
    <span class="mb-2 block text-xs font-semibold tracking-widest text-muted">产品系列</span>
    <span class="relative block">
      <select
        v-model="family"
        aria-label="产品系列"
        class="w-full cursor-pointer appearance-none rounded-md border border-line bg-white px-2.5 py-2 pr-7 text-sm focus-visible:outline-2 focus-visible:outline-accent"
      >
        <option v-for="id in familyOptions" :key="id" :value="id">{{ familyLabels[id] }}</option>
      </select>
      <IconChevronDown
        :size="15"
        class="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-muted"
      />
    </span>
  </label>

  <section class="mt-5 border-t border-line pt-5">
    <div class="mb-3 flex items-center gap-2 px-3">
      <h2 class="text-xs font-semibold tracking-widest text-muted">功能筛选</h2>
      <button
        v-if="selected.length"
        class="ml-auto cursor-pointer text-xs text-accent hover:underline"
        @click="emit('clear')"
      >
        清除
      </button>
    </div>
    <div v-if="!more" class="space-y-0.5">
      <label
        v-for="feature in common"
        :key="feature"
        class="flex cursor-pointer items-center gap-2.5 rounded px-3 py-2 text-sm hover:bg-black/4"
      >
        <input
          type="checkbox"
          :checked="selected.includes(feature)"
          @change="emit('toggle', feature)"
          class="peer sr-only"
        />
        <span
          class="grid size-4 shrink-0 place-items-center rounded-[4px] border border-[#afb7b0] bg-white peer-checked:border-accent peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-accent"
        >
          <IconCheck v-if="selected.includes(feature)" :size="13" stroke="3" class="text-white" />
        </span>
        {{ feature }}
      </label>
    </div>
    <button
      type="button"
      :aria-expanded="more"
      @click="
        more = !more;
        featureQuery = '';
      "
      class="mt-2 flex w-full cursor-pointer items-center gap-2 rounded px-3 py-2 text-sm text-muted hover:bg-black/4 hover:text-ink"
    >
      <IconAdjustmentsHorizontal :size="16" stroke="1.7" />{{
        more ? "收起全部功能" : "查看全部功能"
      }}
      <IconChevronDown :size="14" class="ml-auto" :class="more && 'rotate-180'" />
    </button>
    <div v-if="more" class="mt-2 px-2">
      <label
        class="mb-4 flex items-center gap-2 rounded border border-line bg-white px-2 py-1.5 text-muted"
      >
        <IconSearch :size="15" /><input
          v-model="featureQuery"
          aria-label="查找功能"
          placeholder="查找功能"
          class="w-full text-sm text-ink outline-none"
        />
      </label>
      <div v-for="group in grouped" :key="group.title" class="mb-4">
        <h3 class="mb-1.5 text-xs font-semibold text-muted">{{ group.title }}</h3>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="feature in group.items"
            :key="feature"
            :aria-pressed="selected.includes(feature)"
            @click="emit('toggle', feature)"
            class="flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-xs hover:brightness-95"
            :class="[featureGroupColors[group.id], selected.includes(feature) && 'font-semibold']"
          >
            {{ feature }}<IconX v-if="selected.includes(feature)" :size="12" />
          </button>
        </div>
      </div>
      <p v-if="!grouped.length" class="py-2 text-sm text-muted">没有匹配的功能</p>
    </div>
  </section>
</template>

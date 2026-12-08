<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { featureGroup, featureGroupColors, groupLabels } from "../catalog";
import { featureLabel } from "../catalogLocalization";

const props = defineProps<{ features: string[]; selected: string[] }>();
const { t, locale } = useI18n({ useScope: "global" });
const row = ref<HTMLElement | null>(null);
const digit = ref<HTMLElement | null>(null);
const count = ref<number>();
const hidden = computed(() =>
  Math.max(0, props.features.length - (count.value ?? props.features.length)),
);

function fit() {
  if (!row.value || !digit.value) return;
  const width = row.value.getBoundingClientRect().width;
  if (width <= 0) return;

  const labels = row.value.querySelectorAll<HTMLElement>("[data-feature]");
  const gap = parseFloat(getComputedStyle(row.value).columnGap) || 0;
  const digitWidth = digit.value.getBoundingClientRect().width;
  let used = 0;
  let visible = 0;

  // Keep a prefix so that selected filters and preferred features stay first.
  for (const [index, label] of labels.entries()) {
    used += label.getBoundingClientRect().width + (index ? gap : 0);
    if (used > width) break;

    const remaining = labels.length - index - 1;
    const markerWidth = digitWidth * (String(remaining).length + 1);
    if (!remaining || used + gap + markerWidth <= width) {
      visible = index + 1;
    }
  }
  count.value = visible;
}

let observer: ResizeObserver | undefined;
watch(
  [row, () => props.features, locale],
  ([element]) => {
    if (!element) return;
    fit();
    if (!observer) {
      observer = new ResizeObserver(fit);
      observer.observe(element);
    }
  },
  { flush: "post" },
);
onUnmounted(() => observer?.disconnect());
</script>

<template>
  <div
    ref="row"
    class="relative mt-2 flex flex-nowrap items-center gap-1 overflow-hidden whitespace-nowrap"
  >
    <span ref="digit" aria-hidden="true" class="invisible absolute font-mono text-[11px] leading-4"
      >0</span
    >
    <span
      v-for="(feature, index) in features"
      :key="feature"
      :data-feature="feature"
      :title="t(groupLabels[featureGroup(feature)])"
      :aria-hidden="count !== undefined && index >= count"
      class="w-max max-w-full flex-none truncate rounded-[4px] px-1.5 py-0.5 text-[11px] leading-[15px]"
      :class="[
        count !== undefined && index >= count && 'invisible absolute',
        featureGroupColors[featureGroup(feature)],
        selected.includes(feature) && 'font-semibold',
      ]"
      >{{ featureLabel(feature, locale) }}</span
    >
    <span
      v-if="hidden"
      :aria-label="t('{count} more feature | {count} more features', hidden)"
      class="flex-none font-mono text-[11px] leading-4 text-muted"
      >+{{ hidden }}</span
    >
  </div>
</template>

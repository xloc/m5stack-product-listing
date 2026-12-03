<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from "vue";

const props = defineProps<{ features: string[]; selected: string[] }>();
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
  let line = 1;
  let used = 0;
  let visible = 0;

  // Keep a prefix so that selected filters and preferred features stay first.
  for (const [index, label] of labels.entries()) {
    const labelWidth = label.getBoundingClientRect().width;
    const start = used ? used + gap : 0;
    if (start + labelWidth > width) {
      line++;
      used = labelWidth;
    } else {
      used = start + labelWidth;
    }
    if (line > 2) break;

    const remaining = labels.length - index - 1;
    const markerWidth = digitWidth * (String(remaining).length + 1);
    if (!remaining || (markerWidth <= width && (line < 2 || used + gap + markerWidth <= width))) {
      visible = index + 1;
    }
  }
  count.value = visible;
}

let observer: ResizeObserver | undefined;
watch(
  [row, () => props.features],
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
    class="relative mt-2 flex max-h-[46px] flex-wrap items-center gap-1 overflow-hidden"
  >
    <span ref="digit" aria-hidden="true" class="invisible absolute font-mono text-[11px] leading-4"
      >0</span
    >
    <span
      v-for="(feature, index) in features"
      :key="feature"
      :data-feature="feature"
      :aria-hidden="count !== undefined && index >= count"
      class="w-max max-w-full flex-none truncate rounded-[4px] border px-1.5 py-0.5 text-[11px] leading-[15px]"
      :class="[
        count !== undefined && index >= count && 'invisible absolute',
        selected.includes(feature)
          ? 'border-[#ebbc9d] bg-accent-soft text-accent'
          : 'border-[#e5e7e1] bg-[#f5f6f2] text-[#525a53]',
      ]"
      >{{ feature }}</span
    >
    <span
      v-if="hidden"
      :aria-label="'另有 ' + hidden + ' 个功能标签'"
      class="flex-none font-mono text-[11px] leading-4 text-muted"
      >+{{ hidden }}</span
    >
  </div>
</template>

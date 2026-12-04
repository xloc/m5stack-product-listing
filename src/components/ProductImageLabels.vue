<script setup lang="ts">
import { computed } from "vue";
import { categoryLabel, familyLabels, productFamily, type Product } from "../catalog";

const props = defineProps<{ product: Product }>();
const family = computed(() => productFamily(props.product));
const label = computed(() =>
  family.value === "other" ? categoryLabel(props.product.category) : familyLabels[family.value],
);
</script>

<template>
  <div class="absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-1 px-3 pt-2.5">
    <span
      class="max-w-[65%] truncate rounded bg-neutral-100 px-1.5 py-0.5 text-[11px] leading-4 font-medium text-[#535b51]"
      :title="(family === 'other' ? '产品类型 · ' : '产品系列 · ') + label"
    >
      {{ label }}
    </span>
    <span
      class="truncate rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-[11px] leading-4 font-medium text-[#535b51]"
      :title="'型号 · ' + product.sku"
    >
      {{ product.sku }}
    </span>
  </div>
</template>

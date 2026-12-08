<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { categoryLabel, familyLabels, productFamily, type Product } from "../catalog";

const props = defineProps<{ product: Product }>();
const { t } = useI18n({ useScope: "global" });
const family = computed(() => productFamily(props.product));
const label = computed(() =>
  t(family.value === "other" ? categoryLabel(props.product.category) : familyLabels[family.value]),
);
</script>

<template>
  <div class="absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-1 px-3 pt-2.5">
    <span
      class="max-w-[65%] truncate rounded bg-neutral-100 px-1.5 py-0.5 text-[11px] leading-4 font-medium text-[#535b51]"
      :title="
        t(family === 'other' ? 'Product type · {label}' : 'Product series · {label}', { label })
      "
    >
      {{ label }}
    </span>
    <span
      class="truncate rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-[11px] leading-4 font-medium text-[#535b51]"
      :title="t('SKU · {sku}', { sku: product.sku })"
    >
      {{ product.sku }}
    </span>
  </div>
</template>

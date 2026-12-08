<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { IconPhotoOff } from "@tabler/icons-vue";
import {
  cardFeatures,
  categoryLabel,
  familyLabels,
  imageClipPath,
  imageUrl,
  productFamily,
  type Group,
  type Product,
} from "../catalog";
import ProductFeatures from "./ProductFeatures.vue";
import ProductImageLabels from "./ProductImageLabels.vue";

const props = defineProps<{
  product: Product;
  group: Group;
  selected: string[];
  compact: boolean;
  eager: boolean;
}>();
const failed = ref(false);
const { t } = useI18n({ useScope: "global" });
const chips = computed(() => cardFeatures(props.product, props.group, props.selected));
const label = computed(() => categoryLabel(props.product.category));
const family = computed(() => productFamily(props.product));
const emit = defineEmits<{ open: [Product, MouseEvent] }>();
</script>

<template>
  <a
    :href="'#/product/' + encodeURIComponent(product.id)"
    :data-product="product.id"
    :aria-label="
      [product.name, t(label), family !== 'other' && t(familyLabels[family]), t('View details')]
        .filter(Boolean)
        .join(', ')
    "
    @click="emit('open', product, $event)"
    class="relative isolate flex aspect-square w-full min-w-0 flex-col self-start overflow-hidden border-r border-b border-line bg-white text-left focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
  >
    <div class="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <ProductImageLabels v-if="!compact" :product="product" />
      <div
        class="absolute inset-x-1.5 bottom-1.5 grid place-items-center"
        :class="compact ? 'top-1.5' : 'top-7'"
      >
        <img
          v-if="!failed"
          :class="!product.thumbnail && 'mix-blend-multiply'"
          :style="{ clipPath: imageClipPath(product) }"
          :src="imageUrl(product)"
          alt=""
          :loading="eager ? 'eager' : 'lazy'"
          decoding="async"
          class="absolute inset-0 m-auto h-auto max-h-full w-auto max-w-full"
          @error="failed = true"
        />
        <IconPhotoOff
          v-else
          :size="30"
          class="text-[#8b9389]"
          :aria-label="t('Image unavailable')"
        />
      </div>
    </div>
    <div class="shrink-0" :class="compact ? 'px-2 py-1.5' : 'px-3 py-2.5'">
      <h3
        :title="product.name"
        class="truncate font-semibold leading-tight tracking-tight"
        :class="compact ? 'text-xs' : 'text-[15px] sm:text-base'"
      >
        {{ product.name }}
      </h3>
      <ProductFeatures v-if="!compact && chips.length" :features="chips" :selected="selected" />
    </div>
  </a>
</template>

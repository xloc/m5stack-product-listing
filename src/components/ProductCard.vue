<script setup lang="ts">
import { computed, ref } from "vue";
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
  columns: number;
  eager: boolean;
}>();
const failed = ref(false);
const large = computed(
  () => props.product.size === "large" && props.columns >= 3 && !props.compact,
);
const wide = computed(() => props.product.size === "wide" && props.columns > 2 && !props.compact);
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
      [product.name, label, family !== 'other' && familyLabels[family], '查看详情']
        .filter(Boolean)
        .join('，')
    "
    @click="emit('open', product, $event)"
    class="group relative isolate flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border bg-white text-left transition-[border-color,box-shadow] hover:border-[#bfb5a6] hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    :class="[
      large || wide ? 'col-span-2' : '',
      large ? 'row-span-2' : '',
      large ? 'border-[#d3d7ce]' : 'border-line',
    ]"
  >
    <div
      class="relative flex min-h-0 flex-1 flex-col overflow-hidden"
      :class="
        large
          ? 'bg-[#e9ede5] bg-[radial-gradient(#b9c2b4_0.8px,transparent_0.8px)] bg-size-[12px_12px]'
          : wide
            ? 'bg-[#eeefe9]'
            : 'bg-[#f2f3ef]'
      "
    >
      <ProductImageLabels v-if="!compact" :product="product" :class="large && 'sm:px-4 sm:pt-4'" />
      <div
        class="absolute inset-x-1.5 bottom-1.5 grid place-items-center"
        :class="compact ? 'top-1.5' : large ? 'top-9 sm:inset-x-4 sm:top-11 sm:bottom-3' : 'top-7'"
      >
        <img
          v-if="!failed"
          :class="!product.thumbnail && 'mix-blend-multiply'"
          :style="{ clipPath: imageClipPath(product) }"
          :src="imageUrl(product, large ? 800 : 480)"
          alt=""
          :loading="eager ? 'eager' : 'lazy'"
          decoding="async"
          class="absolute inset-0 m-auto h-auto max-h-full w-auto max-w-full transition-transform duration-300 motion-safe:group-hover:scale-[1.035]"
          @error="failed = true"
        />
        <IconPhotoOff v-else :size="30" class="text-[#8b9389]" aria-label="图片暂不可用" />
      </div>
    </div>
    <div
      class="shrink-0"
      :class="
        compact
          ? 'px-2 py-1.5'
          : large
            ? 'border-t border-black/5 px-4 py-3 sm:px-5 sm:py-4'
            : 'px-3 py-2.5'
      "
    >
      <h3
        :title="product.name"
        class="truncate font-semibold leading-tight tracking-tight"
        :class="compact ? 'text-xs' : large ? 'text-xl sm:text-3xl' : 'text-[15px] sm:text-base'"
      >
        {{ product.name }}
      </h3>
      <ProductFeatures v-if="!compact && chips.length" :features="chips" :selected="selected" />
    </div>
  </a>
</template>

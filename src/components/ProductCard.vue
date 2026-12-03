<script setup lang="ts">
import { computed, ref } from "vue";
import { IconCpu, IconMaximize, IconPhotoOff } from "@tabler/icons-vue";
import {
  cardFeatures,
  categoryLabel,
  imageClipPath,
  imageUrl,
  type Group,
  type Product,
} from "../catalog";

const props = defineProps<{
  product: Product;
  group: Group;
  selected: string[];
  compact: boolean;
  columns: number;
  zoom: number;
  eager: boolean;
}>();
const failed = ref(false);
const large = computed(
  () => props.product.size === "large" && props.columns >= 3 && !props.compact,
);
const wide = computed(() => props.product.size === "wide" && props.columns > 2 && !props.compact);
const chips = computed(() => cardFeatures(props.product, props.group, props.selected));
const count = computed(() => (large.value || wide.value ? 3 : 2));
const label = computed(() => categoryLabel(props.product.category));
const emit = defineEmits<{ open: [Product, MouseEvent] }>();
</script>

<template>
  <a
    :href="'#/product/' + encodeURIComponent(product.id)"
    :data-product="product.id"
    :aria-label="product.name + '，' + label + '，查看详情'"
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
      <div
        v-if="!compact"
        class="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-1 px-3 pt-2.5"
        :class="large && 'sm:px-4 sm:pt-4'"
      >
        <span
          class="inline-flex max-w-[65%] items-center gap-1.5 rounded border border-black/8 bg-white/90 px-1.5 py-0.5 text-[11px] font-medium leading-4 text-[#535b51]"
        >
          <IconCpu v-if="large" :size="13" class="text-accent" />
          {{ label }}
        </span>
        <span
          class="truncate rounded-sm bg-[#f3f4ef]/90 px-1 font-mono text-[11px] font-medium text-[#5c635a]"
          >{{ product.sku }}</span
        >
      </div>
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
      <div class="flex items-center gap-2">
        <h3
          :title="product.name"
          class="min-w-0 flex-1 truncate font-semibold leading-tight tracking-tight"
          :class="compact ? 'text-xs' : large ? 'text-xl sm:text-3xl' : 'text-[15px] sm:text-base'"
        >
          {{ product.name }}
        </h3>
        <span
          v-if="large"
          class="grid size-7 shrink-0 place-items-center rounded-full border border-line text-muted group-hover:border-accent group-hover:text-accent"
          aria-hidden="true"
          ><IconMaximize :size="15"
        /></span>
      </div>
      <p
        v-if="!compact && (large || zoom >= 120)"
        class="mt-1.5 truncate text-xs text-muted sm:text-sm"
      >
        {{ product.summary }}
      </p>
      <div
        v-if="!compact && chips.length"
        class="mt-2 flex max-h-[46px] flex-wrap items-center gap-1 overflow-hidden"
      >
        <span
          v-for="feature in chips.slice(0, count)"
          :key="feature"
          class="max-w-full truncate rounded-[4px] border px-1.5 py-0.5 text-[11px] leading-[15px]"
          :class="
            selected.includes(feature)
              ? 'border-[#ebbc9d] bg-accent-soft text-accent'
              : 'border-[#e5e7e1] bg-[#f5f6f2] text-[#525a53]'
          "
          >{{ feature }}</span
        >
        <span v-if="chips.length > count" class="font-mono text-[11px] leading-4 text-muted"
          >+{{ chips.length - count }}</span
        >
      </div>
    </div>
  </a>
</template>

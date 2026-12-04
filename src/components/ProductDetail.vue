<script setup lang="ts">
import { computed, ref } from "vue";
import { IconChevronLeft, IconBook2, IconExternalLink, IconPhotoOff } from "@tabler/icons-vue";
import {
  categoryLabel,
  featureGroup,
  featureGroupColors,
  groupLabels,
  groups,
  imageClipPath,
  imageUrl,
  productFamily,
  type Product,
} from "../catalog";
import ProductImageLabels from "./ProductImageLabels.vue";

const props = defineProps<{ product?: Product }>();
const emit = defineEmits<{ back: [] }>();
const failed = ref(false);
const family = computed(() => (props.product ? productFamily(props.product) : "other"));
const specifications = computed(() => {
  const product = props.product;
  if (!product) return [];
  const rows = [["产品型号", product.sku]];
  if (product.releaseDate) rows.push(["发布日期", product.releaseDate]);
  return [...rows, ...product.specs];
});
const sections = computed(() =>
  groups
    .filter((g) => g !== "featured")
    .map((g) => ({
      id: g,
      name: groupLabels[g],
      features: props.product?.features.filter((f) => featureGroup(f) === g) ?? [],
    }))
    .filter((g) => g.features.length),
);
</script>

<template>
  <main id="details" class="mx-auto max-w-[1300px] px-4 py-7 sm:px-8 lg:px-12">
    <button
      type="button"
      @click="emit('back')"
      class="mb-6 inline-flex cursor-pointer items-center gap-1 rounded-md py-1 pr-3 text-sm text-muted hover:text-accent"
    >
      <IconChevronLeft :size="17" />返回货架
    </button>
    <template v-if="product">
      <div class="grid gap-7 lg:grid-cols-[minmax(300px,0.95fr)_1.05fr] lg:gap-12">
        <figure
          class="relative isolate aspect-[5/4] min-h-60 w-full min-w-0 self-start overflow-hidden rounded-2xl border border-line bg-[#f2f3ef]"
        >
          <ProductImageLabels :product="product" class="sm:px-4 sm:pt-4" />
          <div
            class="absolute inset-x-5 top-10 bottom-5 grid place-items-center sm:inset-x-9 sm:top-12 sm:bottom-9"
          >
            <img
              v-if="!failed"
              :class="!product.thumbnail && 'mix-blend-multiply'"
              :style="{ clipPath: imageClipPath(product) }"
              :src="imageUrl(product, 1000)"
              :alt="product.name"
              @error="failed = true"
              class="absolute inset-0 m-auto h-auto max-h-full w-auto max-w-full object-contain"
            />
            <IconPhotoOff v-else :size="48" class="text-muted" aria-label="图片暂不可用" />
          </div>
        </figure>
        <section class="self-center">
          <div
            v-if="family !== 'other' || product.eol"
            class="mb-3 flex items-center gap-2 text-sm"
          >
            <span v-if="family !== 'other'" class="rounded bg-accent-soft px-2 py-1 text-accent">{{
              categoryLabel(product.category)
            }}</span
            ><span
              v-if="product.eol"
              class="rounded border border-line px-2 py-1 text-xs text-muted"
              >已停产</span
            >
          </div>
          <h1
            tabindex="-1"
            class="text-3xl leading-tight font-bold tracking-tight outline-none sm:text-5xl"
          >
            {{ product.name }}
          </h1>
          <p v-if="product.summary" class="mt-4 max-w-prose text-base leading-relaxed text-muted">
            {{ product.summary }}
          </p>
          <div class="mt-6 flex flex-wrap gap-2">
            <a
              v-if="product.docs"
              :href="product.docs"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center gap-2 rounded-lg bg-ink px-4 py-2.5 text-sm font-semibold text-white hover:bg-accent"
              ><IconBook2 :size="17" />产品文档</a
            >
            <a
              :href="product.url"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center gap-2 rounded-lg border border-line bg-white px-4 py-2.5 text-sm font-medium hover:border-ink"
              >官方产品页<IconExternalLink :size="15"
            /></a>
          </div>
        </section>
      </div>
      <div
        class="mt-9 grid items-start gap-7 border-t border-line pt-7 lg:grid-cols-[1fr_1.3fr] lg:gap-12"
      >
        <section v-if="sections.length">
          <h2 class="mb-4 text-xl font-semibold">功能特性</h2>
          <div v-for="section in sections" :key="section.name" class="mb-4">
            <h3 class="mb-2 text-sm font-medium text-muted">{{ section.name }}</h3>
            <div class="flex flex-wrap gap-1.5">
              <span
                v-for="f in section.features"
                :key="f"
                class="rounded px-2 py-1 text-sm"
                :class="featureGroupColors[section.id]"
                >{{ f }}</span
              >
            </div>
          </div>
        </section>
        <section class="min-w-0">
          <h2 class="mb-4 text-xl font-semibold">产品规格</h2>
          <dl class="overflow-hidden rounded-lg border border-line bg-white">
            <div
              v-for="([k, v], index) in specifications"
              :key="index"
              class="grid grid-cols-[minmax(88px,35%)_1fr] text-sm leading-relaxed even:bg-[#f4f6f2]"
            >
              <dt class="px-3 py-2.5 font-medium wrap-anywhere">{{ k }}</dt>
              <dd class="px-3 py-2.5 wrap-anywhere text-muted">{{ v }}</dd>
            </div>
          </dl>
        </section>
      </div>
    </template>
    <div v-else class="py-16">
      <h1 tabindex="-1" class="text-3xl font-bold">找不到这个产品</h1>
      <p class="mt-3 text-muted">可以返回货架，通过型号或名称查找。</p>
    </div>
  </main>
</template>

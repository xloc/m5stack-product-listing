<script setup lang="ts">
import { computed } from "vue";
import { IconLanguage } from "@tabler/icons-vue";
import { useI18n } from "vue-i18n";

const { t } = useI18n({ useScope: "global" });
const props = defineProps<{ alignEnd?: boolean }>();
const label = computed(() => t("Auto-translated"));
</script>

<template>
  <span
    role="img"
    :aria-label="label"
    class="group/translation relative ms-1 inline-flex shrink-0 align-[-0.175em] text-neutral-500"
  >
    <IconLanguage :size="16" stroke="2.25" aria-hidden="true" />
    <span
      aria-hidden="true"
      class="pointer-events-none absolute bottom-full z-10 mb-1 hidden w-max rounded-md border border-neutral-200 bg-white px-1.5 py-1 text-xs leading-4 font-medium text-ink shadow-sm group-hover/translation:block"
      :class="props.alignEnd ? 'end-0' : 'start-0'"
      >{{ label }}</span
    >
  </span>
</template>

<script setup lang="ts">
import { IconCheck } from "@tabler/icons-vue";

defineProps<{ active: boolean; tone?: string }>();
</script>

<template>
  <button
    type="button"
    :aria-pressed="active"
    class="inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-sm leading-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    :class="
      active
        ? 'bg-ink font-medium text-white'
        : [tone ?? 'bg-neutral-100 text-ink', 'hover:brightness-95']
    "
  >
    <IconCheck v-if="active" aria-hidden="true" :size="13" stroke="2" />
    <slot />
  </button>
</template>

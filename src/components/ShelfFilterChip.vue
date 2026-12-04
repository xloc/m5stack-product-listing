<script setup lang="ts">
defineProps<{ active: boolean; tone?: string }>();
</script>

<template>
  <button
    type="button"
    :aria-pressed="active"
    class="inline-flex min-h-8 max-w-full cursor-pointer items-center rounded-md px-2.5 py-1 text-left text-sm leading-5 wrap-anywhere focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent lg:min-h-7 lg:px-2"
    :class="
      active ? 'bg-ink text-white' : [tone ?? 'bg-neutral-100 text-ink', 'hover:brightness-95']
    "
  >
    <slot />
  </button>
</template>

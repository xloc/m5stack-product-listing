<script setup lang="ts">
import { nextTick, ref, useId } from "vue";
import { IconCheck, IconChevronDown, IconWorld } from "@tabler/icons-vue";
import { useI18n } from "vue-i18n";
import { usePopoverDismiss } from "../composables/usePopoverDismiss";
import { languages, type Locale } from "../i18n";

const language = defineModel<Locale>({ required: true });
const { t } = useI18n({ useScope: "global" });
const menuId = useId();
const root = ref<HTMLElement | null>(null);
const trigger = ref<HTMLButtonElement | null>(null);
const menu = ref<HTMLElement | null>(null);
const open = ref(false);
usePopoverDismiss(root, open, closeMenu);

function showMenu() {
  open.value = true;
  void nextTick(() =>
    menu.value?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus({
      preventScroll: true,
    }),
  );
}

function closeMenu() {
  open.value = false;
  trigger.value?.focus({ preventScroll: true });
}

function toggleMenu() {
  if (open.value) closeMenu();
  else showMenu();
}

function selectLanguage(code: Locale) {
  language.value = code;
  closeMenu();
}

function dismissOnEscape(event: KeyboardEvent) {
  if (!open.value) return;
  event.preventDefault();
  closeMenu();
}

function moveFocus(event: KeyboardEvent) {
  const items = Array.from(menu.value?.querySelectorAll("button") ?? []);
  const current = items.findIndex((item) => item === document.activeElement);
  let next: number;
  switch (event.key) {
    case "ArrowDown":
      next = (current + 1) % items.length;
      break;
    case "ArrowUp":
      next = (current + items.length - 1) % items.length;
      break;
    case "Home":
      next = 0;
      break;
    case "End":
      next = items.length - 1;
      break;
    case "Tab":
      closeMenu();
      return;
    default:
      return;
  }
  event.preventDefault();
  items[next]?.focus({ preventScroll: true });
}
</script>

<template>
  <div
    ref="root"
    class="pointer-events-auto relative shrink-0 rounded-full"
    @keydown.esc="dismissOnEscape"
  >
    <button
      ref="trigger"
      type="button"
      :aria-label="t('Language')"
      :aria-describedby="menuId + '-selection'"
      aria-haspopup="menu"
      :aria-controls="open ? menuId : undefined"
      :aria-expanded="open"
      class="flex h-9 w-9 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-neutral-200 bg-white text-sm focus-visible:outline-2 focus-visible:outline-accent sm:h-10 md:w-28 md:px-2.5"
      @click="toggleMenu"
      @keydown.down.prevent="showMenu"
      @keydown.up.prevent="showMenu"
    >
      <IconWorld :size="17" aria-hidden="true" class="shrink-0 text-muted" />
      <span
        :id="menuId + '-selection'"
        :lang="language"
        class="hidden flex-1 whitespace-nowrap md:block"
      >
        {{ languages[language] }}
      </span>
      <IconChevronDown :size="13" aria-hidden="true" class="hidden shrink-0 text-muted md:block" />
    </button>
    <div
      v-if="open"
      :id="menuId"
      ref="menu"
      role="menu"
      :aria-label="t('Language')"
      class="absolute top-full right-0 z-10 mt-2 w-40 rounded-xl border border-neutral-200 bg-white p-1.5 shadow-[0_14px_42px_rgba(30,40,33,0.16)]"
      @keydown="moveFocus"
    >
      <button
        v-for="(label, code) in languages"
        :key="code"
        type="button"
        role="menuitemradio"
        tabindex="-1"
        :lang="code"
        :aria-checked="language === code"
        class="flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-neutral-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
        :class="language === code && 'bg-neutral-100'"
        @click="selectLanguage(code)"
      >
        {{ label }}
        <IconCheck
          :size="16"
          stroke="2"
          aria-hidden="true"
          :class="language !== code && 'invisible'"
        />
      </button>
    </div>
  </div>
</template>

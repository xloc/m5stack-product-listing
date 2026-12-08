import { onMounted, onUnmounted, type Ref } from "vue";

export function usePopoverDismiss(
  root: Ref<HTMLElement | null>,
  open: Ref<boolean>,
  close: () => void,
) {
  function isOutside(event: Event) {
    return open.value && root.value !== null && !event.composedPath().includes(root.value);
  }

  function preventOutsideFocus(event: PointerEvent) {
    // Keep the menu open until the click can be intercepted, even over focusable controls.
    if (event.button <= 1 && isOutside(event)) event.preventDefault();
  }

  function dismissOnClick(event: MouseEvent) {
    if (event.button > 1 || !isOutside(event)) return;
    event.preventDefault();
    event.stopPropagation();
    close();
  }

  function dismissOnFocus(event: FocusEvent) {
    if (isOutside(event)) open.value = false;
  }

  onMounted(() => {
    document.addEventListener("pointerdown", preventOutsideFocus, true);
    document.addEventListener("click", dismissOnClick, true);
    document.addEventListener("auxclick", dismissOnClick, true);
    document.addEventListener("focusin", dismissOnFocus);
  });
  onUnmounted(() => {
    document.removeEventListener("pointerdown", preventOutsideFocus, true);
    document.removeEventListener("click", dismissOnClick, true);
    document.removeEventListener("auxclick", dismissOnClick, true);
    document.removeEventListener("focusin", dismissOnFocus);
  });
}

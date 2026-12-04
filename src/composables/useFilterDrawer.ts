import { computed, nextTick, onMounted, onUnmounted, ref } from "vue";

export function useFilterDrawer() {
  const drawer = ref<HTMLElement | null>(null);
  const content = ref<HTMLElement | null>(null);
  const height = ref(0);
  const animated = ref(false);
  const open = computed(() => height.value > 0);
  let measuredHeight = 0;
  let pageY = 0;
  let observer: ResizeObserver | undefined;
  let touch: { id: number; x: number; y: number; lastY: number; captured: boolean } | undefined;

  function measure() {
    const next = content.value?.offsetHeight ?? 0;
    if (height.value > 0) {
      height.value = height.value === measuredHeight ? next : Math.min(height.value, next);
    }
    measuredHeight = next;
  }

  function setOpen(value: boolean) {
    measure();
    animated.value = true;
    height.value = value ? measuredHeight : 0;
  }

  function scrollPage(distance: number) {
    if (!distance) return;
    void nextTick(() => {
      if (drawer.value) window.scrollBy(0, distance);
    });
  }

  function renderedHeight() {
    return animated.value
      ? (drawer.value?.getBoundingClientRect().height ?? height.value)
      : height.value;
  }

  function move(delta: number) {
    const current = renderedHeight();
    animated.value = false;
    height.value = Math.max(0, Math.min(measuredHeight, current - delta));
    scrollPage(delta + height.value - current);
  }

  function scroll() {
    const y = Math.max(0, window.scrollY);
    const delta = y - pageY;
    pageY = y;
    if (!open.value || delta <= 0) return;
    // Scrollbar and keyboard scrolling can also use their first pixels to fold the drawer.
    const current = renderedHeight();
    const consumed = Math.min(delta, current);
    if (!consumed) return;
    animated.value = false;
    height.value = current - consumed;
    pageY -= consumed;
    window.scrollTo(0, pageY);
  }

  function canMoveDrawer(delta: number) {
    if (!measuredHeight || !delta) return false;
    if (delta > 0) return open.value;
    return window.scrollY <= 0 || (open.value && height.value < measuredHeight);
  }

  function canScrollPanel(target: EventTarget | null, delta: number) {
    const area =
      target instanceof Element ? target.closest<HTMLElement>("[data-filter-scroll]") : null;
    if (!area) return false;
    return delta > 0
      ? area.scrollTop + area.clientHeight < area.scrollHeight - 1
      : area.scrollTop > 0;
  }

  function wheel(event: WheelEvent) {
    if (
      !event.cancelable ||
      event.defaultPrevented ||
      event.ctrlKey ||
      Math.abs(event.deltaX) >= Math.abs(event.deltaY)
    )
      return;
    if (!canMoveDrawer(event.deltaY) || canScrollPanel(event.target, event.deltaY)) return;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1;
    event.preventDefault();
    move(event.deltaY * unit);
  }

  function touchStart(event: TouchEvent) {
    touch = undefined;
    if (event.touches.length !== 1 || (!open.value && window.scrollY > 0)) return;
    if (event.target instanceof Element && event.target.closest("input, select, textarea")) return;
    const point = event.touches[0];
    touch = {
      id: point.identifier,
      x: point.clientX,
      y: point.clientY,
      lastY: point.clientY,
      captured: false,
    };
  }

  function touchMove(event: TouchEvent) {
    if (!touch || event.defaultPrevented || !event.cancelable) return;
    if (event.touches.length !== 1 || event.touches[0].identifier !== touch.id) {
      touch = undefined;
      return;
    }
    const point = event.touches[0];
    const delta = touch.lastY - point.clientY;
    touch.lastY = point.clientY;
    if (!touch.captured) {
      if (Math.abs(point.clientX - touch.x) >= Math.abs(point.clientY - touch.y)) return;
      if (!canMoveDrawer(delta) || canScrollPanel(event.target, delta)) return;
      touch.captured = true;
    }
    event.preventDefault();
    move(delta);
  }

  function touchEnd() {
    touch = undefined;
  }

  onMounted(() => {
    measure();
    pageY = Math.max(0, window.scrollY);
    if (content.value) {
      observer = new ResizeObserver(measure);
      observer.observe(content.value);
    }
    window.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("scroll", scroll, { passive: true });
    window.addEventListener("touchstart", touchStart, { passive: true });
    window.addEventListener("touchmove", touchMove, { passive: false });
    window.addEventListener("touchend", touchEnd);
    window.addEventListener("touchcancel", touchEnd);
  });
  onUnmounted(() => {
    observer?.disconnect();
    window.removeEventListener("wheel", wheel);
    window.removeEventListener("scroll", scroll);
    window.removeEventListener("touchstart", touchStart);
    window.removeEventListener("touchmove", touchMove);
    window.removeEventListener("touchend", touchEnd);
    window.removeEventListener("touchcancel", touchEnd);
  });

  return { drawer, content, height, animated, open, setOpen };
}

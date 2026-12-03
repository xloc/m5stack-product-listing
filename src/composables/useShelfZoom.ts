import { computed, nextTick, onMounted, onUnmounted, ref, type Ref } from "vue";

export const minZoom = 55;
export const maxZoom = 155;

export function useShelfZoom(grid: Ref<HTMLElement | null>, zoom: Ref<number>) {
  const width = ref(0);
  const gap = computed(() => (width.value < 600 ? 10 : 14));
  const columns = computed(() => {
    const unit = ((width.value < 600 ? 166 : 200) * zoom.value) / 100;
    return Math.max(1, Math.round((width.value + gap.value) / (unit + gap.value)));
  });
  const cellWidth = computed(() => (width.value - (columns.value - 1) * gap.value) / columns.value);
  const compact = computed(() => zoom.value < 80 || cellWidth.value < 140);
  const rowHeight = computed(() =>
    Math.round(Math.max(108, cellWidth.value * 0.88) + (compact.value ? 28 : 61)),
  );
  let observer: ResizeObserver | undefined;
  let revision = 0;

  function setZoom(value: number, x?: number, y?: number) {
    const level = Math.min(maxZoom, Math.max(minZoom, Math.round(value)));
    if (!Number.isFinite(level) || level === zoom.value || !grid.value) return;
    const rect = grid.value.getBoundingClientRect();
    const anchorX = x ?? rect.left + rect.width / 2;
    const anchorY = y ?? Math.max(rect.top + 10, innerHeight / 2);
    const anchor = document
      .elementFromPoint(anchorX, anchorY)
      ?.closest<HTMLElement>("[data-product]");
    const bounds = anchor?.getBoundingClientRect();
    const fraction = bounds?.height ? (anchorY - bounds.top) / bounds.height : 0;
    const version = ++revision;
    zoom.value = level;
    if (anchor && bounds)
      void nextTick(() => {
        if (version !== revision || !anchor.isConnected) return;
        const next = anchor.getBoundingClientRect();
        window.scrollBy(0, next.top + next.height * fraction - anchorY);
      });
  }

  let pinch: { distance: number; zoom: number } | undefined;
  const distance = (a: Touch, b: Touch) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  function touchStart(event: TouchEvent) {
    if (event.touches.length === 2) {
      pinch = { distance: distance(event.touches[0], event.touches[1]), zoom: zoom.value };
    }
  }
  function touchMove(event: TouchEvent) {
    if (!pinch || event.touches.length !== 2 || !pinch.distance) return;
    if (event.cancelable) event.preventDefault();
    const [a, b] = event.touches;
    setZoom(
      (pinch.zoom * distance(a, b)) / pinch.distance,
      (a.clientX + b.clientX) / 2,
      (a.clientY + b.clientY) / 2,
    );
  }
  function touchEnd(event: TouchEvent) {
    if (event.touches.length < 2) pinch = undefined;
  }
  function wheel(event: WheelEvent) {
    if (!event.ctrlKey) return;
    event.preventDefault();
    setZoom(zoom.value * Math.exp(-event.deltaY / 260), event.clientX, event.clientY);
  }
  onMounted(() => {
    if (!grid.value) return;
    width.value = grid.value.clientWidth;
    observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) width.value = entry.contentRect.width;
    });
    observer.observe(grid.value);
  });
  onUnmounted(() => observer?.disconnect());
  return { gap, columns, rowHeight, compact, setZoom, touchStart, touchMove, touchEnd, wheel };
}

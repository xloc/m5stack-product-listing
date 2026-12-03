// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { nextTick, createApp, type App as VueApp } from "vue";
import App from "../src/App.vue";
import ProductFeatures from "../src/components/ProductFeatures.vue";
import { createCatalog, type Product } from "../src/catalog";
import snapshot from "../src/data/catalog.json";

const catalog = createCatalog(snapshot as unknown as Product[]);
let app: VueApp | undefined;

async function mount(url = "/") {
  history.replaceState({}, "", url);
  document.body.innerHTML = '<div id="mount"></div>';
  app = createApp(App, { catalog });
  app.mount("#mount");
  await nextTick();
}

function element<T extends HTMLElement = HTMLElement>(selector: string) {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error("Missing element " + selector);
  return found;
}

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(980);
  // The DOM emulator doesn't perform layout. Simulate the shelf width and hit testing.
  vi.spyOn(document, "elementFromPoint").mockReturnValue(null);
});
afterEach(() => {
  app?.unmount();
  vi.restoreAllMocks();
});

describe("产品货架", () => {
  it("fills one row of colored feature labels and reserves space for the hidden count", async () => {
    const features = ["触摸屏", "Wi-Fi", "蓝牙", "摄像头", "RTC", "USB-C", "Grove", "microSD"];
    let width = 130;
    let resize: (() => void) | undefined;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
      function (this: HTMLElement) {
        if (this.hasAttribute("data-feature")) return new DOMRect(0, 0, 40, 21);
        if (this.tagName === "SPAN") return new DOMRect(0, 0, 6, 16);
        return new DOMRect(0, 0, width, 46);
      },
    );
    vi.spyOn(globalThis, "ResizeObserver").mockImplementation(function (
      callback: ResizeObserverCallback,
    ) {
      const observer = { observe() {}, disconnect() {}, unobserve() {} };
      resize = () => callback([], observer);
      return observer;
    });
    document.body.innerHTML = '<div id="mount"></div>';
    app = createApp(ProductFeatures, { features, selected: ["触摸屏"] });
    app.mount("#mount");
    const visibleFeatures = () =>
      Array.from(document.querySelectorAll('[data-feature][aria-hidden="false"]')).map(
        (label) => label.textContent,
      );

    await nextTick();
    expect(visibleFeatures()).toEqual(features.slice(0, 2));
    expect(element('[aria-label="另有 6 个功能标签"]').textContent).toBe("+6");
    const touch = element('[data-feature="触摸屏"]');
    expect(touch.classList.contains("bg-violet-100")).toBe(true);
    expect(touch.classList.contains("border")).toBe(false);
    expect(touch.classList.contains("font-semibold")).toBe(true);
    expect(element('[data-feature="Wi-Fi"]').classList.contains("bg-sky-100")).toBe(true);

    width = 90;
    resize!();
    await nextTick();
    expect(visibleFeatures()).toEqual(features.slice(0, 1));
    expect(element('[aria-label="另有 7 个功能标签"]').textContent).toBe("+7");

    width = 420;
    resize!();
    await nextTick();
    expect(visibleFeatures()).toEqual(features);
    expect(document.querySelector('[aria-label^="另有"]')).toBeNull();
  });

  it("keeps every source product addressable, including archived products", () => {
    expect(catalog.byId.size).toBe(snapshot.length);
    expect(
      Object.values(catalog.categoryCounts)
        .slice(1)
        .reduce((sum, n) => sum + n, 0),
    ).toBe(snapshot.length);
    expect(catalog.products.every((p) => p.image && p.sku && p.name)).toBe(true);
    expect(catalog.products.some((p) => p.eol)).toBe(true);
    expect(
      catalog.matchingProducts("K128", "boards", ["触摸屏"]).some((p) => p.sku === "K128"),
    ).toBe(true);
    expect(catalog.matchingProducts("Core S3", "boards").length).toBeGreaterThan(0);
  });

  it("combines search and feature filters; changing chip preferences keeps the same results", async () => {
    await mount("/?q=K128&type=boards&feature=" + encodeURIComponent("触摸屏"));
    const cards = () => Array.from(document.querySelectorAll<HTMLAnchorElement>("[data-product]"));
    const original = cards().map((c) => c.dataset.product);
    expect(original.length).toBeGreaterThan(0);
    const picker = element<HTMLSelectElement>('select[aria-label="卡片显示的功能类别"]');
    picker.value = "connection";
    picker.dispatchEvent(new Event("change"));
    await nextTick();
    expect(cards().map((c) => c.dataset.product)).toEqual(original);
    const core = cards().find((c) => c.textContent?.includes("CoreS3"))!;
    expect(core.textContent).toContain("Wi-Fi");
    expect(core.textContent).toContain("触摸屏");

    const input = element<HTMLInputElement>("input[type=search]");
    input.value = "nonexistent-product-zzzz";
    input.dispatchEvent(new Event("input"));
    await nextTick();
    expect(cards()).toHaveLength(0);
    expect(document.body.textContent).toContain("没有找到匹配的产品");
    element<HTMLButtonElement>("main section button").click();
    await nextTick();
    expect(cards().length).toBeGreaterThan(1);
  });

  it("combines series with product type and features and allows removing the series", async () => {
    await mount("/?type=boards&family=atom&feature=Wi-Fi");
    const series = element<HTMLSelectElement>('select[aria-label="产品系列"]');
    const cards = () =>
      Array.from(document.querySelectorAll<HTMLElement>("[data-product]")).map((card) =>
        catalog.byId.get(card.dataset.product!)!,
      );
    expect(series.value).toBe("atom");
    expect(cards().some((p) => p.sku === "C126")).toBe(true);
    expect(
      cards().every(
        (p) => p.family === "atom" && p.category === "boards" && p.features.includes("Wi-Fi"),
      ),
    ).toBe(true);
    expect(element('[title="产品系列 · Atom"]')).toBeTruthy();

    series.value = "core";
    series.dispatchEvent(new Event("change"));
    await nextTick();
    expect(location.search).toContain("family=core");
    expect(cards().some((p) => p.sku === "K128")).toBe(true);
    element<HTMLButtonElement>('[aria-label="移除系列筛选：Core"]').click();
    await nextTick();
    expect(location.search).not.toContain("family=");
    expect(cards().some((p) => p.sku === "K128")).toBe(true);
    expect(cards().some((p) => p.sku === "C126")).toBe(true);
  });

  it("changes grid density and restores the shelf entry, focus and filters after detail navigation", async () => {
    await mount("/?type=boards");
    const slider = element<HTMLInputElement>("input[type=range]");
    slider.value = "65";
    slider.dispatchEvent(new Event("input"));
    await nextTick();
    expect(location.search).toContain("zoom=65");
    const card = element<HTMLAnchorElement>("[data-product]");
    window.scrollTo(0, 650);
    card.click();
    await nextTick();
    expect(element("#details h1").textContent).toBe("CoreS3");
    expect(history.state.fromShelf).toBe(true);
    element<HTMLButtonElement>("#details button").click();
    await vi.waitFor(() => expect(document.querySelector("#details")).toBeNull());
    expect(location.search).toContain("type=boards");
    expect(slider.value).toBe("65");
    expect(document.activeElement).toBe(card);
    expect(scrollY).toBe(650);
  });

  it("uses a two-finger gesture to resize the regular grid while allowing single-finger scrolling", async () => {
    await mount();
    const grid = element("[data-product]").parentElement!;
    const cardputer = catalog.products.find((product) => product.sku === "K132-ADV")!;
    const wideCard = element(`[data-product="${cardputer.id}"]`);
    expect(wideCard.classList.contains("col-span-2")).toBe(true);
    expect(grid.querySelector('[class~="row-span-2"]')).toBeNull();
    const layout = grid.style.gridTemplateColumns;
    const gesture = (type: string, xs: number[]) => {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(event, "touches", {
        value: xs.map((clientX) => ({ clientX, clientY: 200 })),
      });
      grid.dispatchEvent(event);
      return event;
    };
    gesture("touchstart", [100, 300]);
    expect(gesture("touchmove", [140, 260]).defaultPrevented).toBe(true);
    await nextTick();
    expect(element<HTMLInputElement>("input[type=range]").value).toBe("60");
    expect(grid.style.gridTemplateColumns).not.toBe(layout);
    expect(wideCard.classList.contains("col-span-2")).toBe(false);
    gesture("touchend", [140]);
    expect(gesture("touchmove", [130]).defaultPrevented).toBe(false);
  });

  it("renders tightly cropped shop photos on cards and details and uses the local AtomS3R photo", async () => {
    await mount();
    const atom = catalog.products.find((product) => product.sku === "C126")!;
    expect(element<HTMLImageElement>(`[data-product="${atom.id}"] img`).getAttribute("src")).toBe(
      "/products/C126.webp",
    );

    const chain = catalog.products.find((product) => product.sku === "U236")!;
    const card = element<HTMLAnchorElement>(`[data-product="${chain.id}"]`);
    const cardPhoto = new URL(card.querySelector("img")!.src);
    expect(cardPhoto.searchParams.get("crop")).toBe("region");
    expect(cardPhoto.searchParams.get("width")).toBe("480");
    expect(cardPhoto.searchParams.get("v")).toBe(new URL(chain.image).searchParams.get("v"));
    const labels = (container: HTMLElement) =>
      Array.from(container.querySelectorAll('[title^="产品系列 · "], [title^="型号 · "]')).map(
        (label) => label.textContent?.trim(),
      );
    const cardLabels = labels(card);
    expect(cardLabels).toEqual(["Chain", "U236"]);

    card.click();
    await nextTick();
    expect(labels(element("#details figure"))).toEqual(cardLabels);
    const detailPhoto = new URL(element<HTMLImageElement>("#details figure img").src);
    expect(detailPhoto.searchParams.get("width")).toBe("1000");
    expect(detailPhoto.searchParams.get("crop_width")).toBe(
      cardPhoto.searchParams.get("crop_width"),
    );
  });

  it("opens shareable detail links and handles unknown product IDs", async () => {
    await mount("/#/product/not-a-real-model");
    expect(element("#details h1").textContent).toBe("找不到这个产品");
    element<HTMLButtonElement>("#details button").click();
    await nextTick();
    expect(location.hash).toBe("");
    expect(document.querySelector("#details")).toBeNull();
  });
});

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

  it("uses the full-width grid without navigation or filter controls and applies search URLs", async () => {
    await mount("/?q=K128&type=boards&labels=connection&feature=" + encodeURIComponent("触摸屏"));
    const main = element('main[aria-label="M5Stack 产品货架"]');
    const card = element("[data-product]");
    const grid = card.parentElement!;
    expect(main.firstElementChild).toBe(grid);
    expect(document.querySelector("header, nav, aside, dialog, input, select")).toBeNull();
    expect(grid.style.gap).toBe("");
    expect(card.classList.contains("border-r")).toBe(true);
    expect(card.classList.contains("border-b")).toBe(true);
    expect(card.textContent).toContain("CoreS3");
    expect(card.textContent).toContain("Wi-Fi");
    expect(card.textContent).toContain("触摸屏");
    expect(card.querySelector('[data-feature="摄像头"]')).toBeNull();
  });

  it("combines series with product type and features from the URL", async () => {
    await mount("/?type=boards&family=atom&feature=Wi-Fi");
    const cards = Array.from(document.querySelectorAll<HTMLElement>("[data-product]")).map((card) =>
      catalog.byId.get(card.dataset.product!)!,
    );
    expect(cards.some((p) => p.sku === "C126")).toBe(true);
    expect(
      cards.every(
        (p) => p.family === "atom" && p.category === "boards" && p.features.includes("Wi-Fi"),
      ),
    ).toBe(true);
    expect(element('[title="产品系列 · Atom"]')).toBeTruthy();
  });

  it("recovers from an empty result reached through a filtered link", async () => {
    await mount("/?q=nonexistent-product-zzzz&type=boards&family=atom&feature=Wi-Fi");
    expect(document.querySelector("[data-product]")).toBeNull();
    expect(document.body.textContent).toContain("没有找到匹配的产品");
    element<HTMLButtonElement>("main section button").click();
    await nextTick();
    expect(location.search).toBe("");
    expect(document.querySelectorAll("[data-product]").length).toBeGreaterThan(1);
  });

  it("changes grid density and restores the shelf entry, focus and filters after detail navigation", async () => {
    await mount("/?type=boards");
    const grid = element("[data-product]").parentElement!;
    const zoomWheel = new WheelEvent("wheel", { deltaY: 112, cancelable: true });
    Object.defineProperty(zoomWheel, "ctrlKey", { value: true });
    grid.dispatchEvent(zoomWheel);
    await nextTick();
    expect(location.search).toContain("zoom=65");
    const layout = grid.style.gridTemplateColumns;
    const card = element<HTMLAnchorElement>("[data-product]");
    window.scrollTo(0, 650);
    card.click();
    await nextTick();
    expect(element("#details h1").textContent).toBe("CoreS3");
    expect(history.state.fromShelf).toBe(true);
    element<HTMLButtonElement>("#details button").click();
    await vi.waitFor(() => expect(document.querySelector("#details")).toBeNull());
    expect(location.search).toContain("type=boards");
    expect(location.search).toContain("zoom=65");
    expect(grid.style.gridTemplateColumns).toBe(layout);
    expect(document.activeElement).toBe(card);
    expect(scrollY).toBe(650);
  });

  it("uses a two-finger gesture to resize the regular grid while allowing single-finger scrolling", async () => {
    await mount();
    const grid = element("[data-product]").parentElement!;
    const cardputer = catalog.products.find((product) => product.sku === "K132-ADV")!;
    const card = element(`[data-product="${cardputer.id}"]`);
    expect(card.classList.contains("aspect-square")).toBe(true);
    expect(grid.querySelector('[class~="col-span-2"], [class~="row-span-2"]')).toBeNull();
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
    expect(location.search).toContain("zoom=60");
    expect(grid.style.gridTemplateColumns).not.toBe(layout);
    expect(card.classList.contains("aspect-square")).toBe(true);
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

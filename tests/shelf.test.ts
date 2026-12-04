// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { nextTick, createApp, type App as VueApp } from "vue";
import App from "../src/App.vue";
import ProductFeatures from "../src/components/ProductFeatures.vue";
import { createCatalog, sortProducts, type Product } from "../src/catalog";
import snapshot from "../src/data/catalog.json";

const catalog = createCatalog(snapshot as unknown as Product[]);
let app: VueApp | undefined;

async function mount(url = "/") {
  history.replaceState({}, "", url);
  window.scrollTo(0, 0);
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
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(
    function (this: HTMLElement) {
      return this.firstElementChild?.id === "shelf-filters" ? 320 : 0;
    },
  );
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

  it("uses a full-width grid and initializes the search and filters from the URL", async () => {
    await mount("/?q=K128&type=boards&labels=connection&feature=" + encodeURIComponent("触摸屏"));
    const main = element('main[aria-label="M5Stack 产品货架"]');
    const card = element("[data-product]");
    const grid = card.parentElement!;
    expect(main.firstElementChild?.tagName).toBe("HEADER");
    expect(main.firstElementChild?.nextElementSibling).toBe(grid.parentElement);
    expect(element<HTMLInputElement>('input[aria-label="搜索产品"]').value).toBe("K128");
    expect(element('header [role="search"] output').textContent).toContain(
      String(catalog.matchingProducts("K128", "boards", ["触摸屏"]).length),
    );
    expect(grid.style.gap).toBe("");
    expect(card.classList.contains("border-r")).toBe(true);
    expect(card.classList.contains("border-b")).toBe(true);
    expect(card.textContent).toContain("CoreS3");
    expect(card.textContent).toContain("Wi-Fi");
    expect(card.textContent).toContain("触摸屏");
    expect(card.querySelector('[data-feature="摄像头"]')).toBeNull();
  });

  it("reveals and folds the above-toolbar filters progressively with wheel or touch", async () => {
    await mount();
    const filter = element<HTMLButtonElement>('[aria-controls="shelf-filters"]');
    const drawer = element("#shelf-filters").parentElement!.parentElement!;
    const row = element('header [role="search"]').parentElement!.parentElement!;
    expect(drawer.nextElementSibling).toBe(row);
    const wheel = (deltaY: number) => {
      const event = new WheelEvent("wheel", { deltaY, cancelable: true });
      window.dispatchEvent(event);
      return event;
    };
    window.scrollTo(0, 240);
    window.dispatchEvent(new Event("scroll"));
    expect(wheel(-30).defaultPrevented).toBe(false);
    await nextTick();
    expect(drawer.style.height).toBe("0px");
    expect(drawer.getAttribute("aria-hidden")).toBe("true");

    window.scrollTo(0, 0);
    window.dispatchEvent(new Event("scroll"));
    expect(wheel(-30).defaultPrevented).toBe(true);
    await nextTick();
    expect(drawer.style.height).toBe("30px");
    expect(filter.getAttribute("aria-expanded")).toBe("true");
    wheel(-50);
    await nextTick();
    expect(drawer.style.height).toBe("80px");
    wheel(40);
    await nextTick();
    expect(drawer.style.height).toBe("40px");
    expect(window.scrollY).toBe(0);
    wheel(65);
    await nextTick();
    expect(drawer.style.height).toBe("0px");
    expect(window.scrollY).toBe(25);
    expect(filter.getAttribute("aria-expanded")).toBe("false");

    window.scrollTo(0, 0);
    window.dispatchEvent(new Event("scroll"));
    const touch = (type: string, y: number) => {
      const event = new Event(type, { cancelable: true });
      Object.defineProperty(event, "touches", {
        value: [{ clientX: 50, clientY: y, identifier: 1 }],
      });
      window.dispatchEvent(event);
      return event;
    };
    touch("touchstart", 150);
    expect(touch("touchmove", 190).defaultPrevented).toBe(true);
    await nextTick();
    expect(drawer.style.height).toBe("40px");
    touch("touchmove", 170);
    await nextTick();
    expect(drawer.style.height).toBe("20px");
    touch("touchend", 170);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
    await nextTick();
    expect(drawer.style.height).toBe("0px");
    expect(document.activeElement).toBe(filter);
  });

  it("applies filters without moving their controls and shows only active chips beside the trigger", async () => {
    await mount();
    const button = (container: HTMLElement, label: string) =>
      Array.from(container.querySelectorAll("button")).find(
        (item) => item.textContent?.trim() === label,
      )!;
    const toolbarFilters = element('header [aria-label="产品筛选"]');
    const trigger = element<HTMLButtonElement>('[aria-controls="shelf-filters"]');
    expect(Array.from(toolbarFilters.querySelectorAll("button"))).toEqual([trigger]);
    window.scrollTo(0, 240);
    window.dispatchEvent(new Event("scroll"));
    trigger.click();
    await nextTick();
    const panel = element("#shelf-filters");
    const drawer = panel.parentElement!.parentElement!;
    const row = element('header [role="search"]').parentElement!.parentElement!;
    expect(drawer.nextElementSibling).toBe(row);
    expect(drawer.style.height).toBe("320px");
    expect(window.scrollY).toBe(240);
    const panelButtons = Array.from(panel.querySelectorAll("fieldset button"));
    button(panel, "开发板").click();
    await nextTick();
    expect(location.search).toContain("type=boards");
    button(panel, "Atom").click();
    await nextTick();
    const connection = Array.from(panel.querySelectorAll("fieldset")).find(
      (fieldset) => fieldset.querySelector("legend")?.textContent === "连接与接口",
    )!;
    const wifi = button(connection, "Wi-Fi");
    const beforeChildren = Array.from(wifi.children);
    wifi.click();
    await nextTick();
    expect(location.search).toContain("family=atom");
    expect(location.search).toContain("feature=Wi-Fi");
    expect(wifi.getAttribute("aria-pressed")).toBe("true");
    expect(wifi.classList.contains("bg-ink")).toBe(true);
    expect(Array.from(wifi.children)).toEqual(beforeChildren);
    expect(Array.from(panel.querySelectorAll("fieldset button"))).toEqual(panelButtons);
    expect(window.scrollY).toBe(240);
    expect(panel.isConnected).toBe(true);
    const cards = Array.from(document.querySelectorAll<HTMLElement>("[data-product]"));
    expect(cards.length).toBeGreaterThan(0);
    expect(
      cards.every((card) => catalog.byId.get(card.dataset.product!)?.features.includes("Wi-Fi")),
    ).toBe(true);
    const active = element('header [aria-label="已选筛选项"]');
    expect(active.parentElement).toBe(toolbarFilters);
    expect(
      Array.from(active.querySelectorAll("button")).map((item) => item.textContent?.trim()),
    ).toEqual(["开发板", "Atom", "Wi-Fi"]);
    button(active, "Wi-Fi").click();
    await nextTick();
    expect(location.search).toContain("family=atom");
    expect(location.search).not.toContain("feature=");

    vi.spyOn(drawer, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 980, 320));
    window.dispatchEvent(new WheelEvent("wheel", { deltaY: 70, cancelable: true }));
    await nextTick();
    expect(drawer.style.height).toBe("250px");
    expect(window.scrollY).toBe(240);
    window.dispatchEvent(new WheelEvent("wheel", { deltaY: 260, cancelable: true }));
    await nextTick();
    expect(drawer.style.height).toBe("0px");
    expect(window.scrollY).toBe(250);
  });

  it("returns from a product to the same position after using the drawer mid-list", async () => {
    await mount("/?type=boards&family=core");
    window.scrollTo(0, 280);
    window.dispatchEvent(new Event("scroll"));
    element<HTMLButtonElement>('[aria-controls="shelf-filters"]').click();
    await nextTick();
    expect(document.activeElement).toBe(element("#shelf-filter-heading"));
    const core = catalog.products.find((product) => product.sku === "K128")!;
    element<HTMLAnchorElement>(`[data-product="${core.id}"]`).click();
    await nextTick();
    expect(element("#details h1").textContent).toBe("CoreS3");
    element<HTMLButtonElement>("#details button").click();
    await vi.waitFor(() => expect(document.querySelector("#details")).toBeNull());
    expect(
      element("#shelf-filters").parentElement?.parentElement?.getAttribute("aria-hidden"),
    ).toBe("true");
    expect(window.scrollY).toBe(280);
  });

  it("offers both date orders in the custom sort menu with unknown dates at the end", async () => {
    await mount();
    const sortButton = element<HTMLButtonElement>('button[aria-controls="shelf-sort"]');
    const search = element('header [role="search"]');
    const toolbarFilters = element('header [aria-label="产品筛选"]');
    expect(search.nextElementSibling).toBe(sortButton.parentElement);
    expect(sortButton.parentElement?.nextElementSibling).toBe(toolbarFilters);
    expect(sortButton.textContent).toContain("产品名称");
    const sizeClasses = sortButton.className;
    sortButton.click();
    await nextTick();
    expect(document.querySelector("header select")).toBeNull();
    const menu = element('[role="menu"]');
    expect(menu.querySelector('[aria-checked="true"]')?.textContent?.trim()).toBe("产品名称");
    menu.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true }));
    const oldest = document.activeElement as HTMLButtonElement;
    expect(oldest.textContent?.trim()).toBe("发布日期 · 旧到新");
    oldest.click();
    await nextTick();
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(sortButton);
    expect(sortButton.textContent).toContain("发布日期 · 旧到新");
    expect(sortButton.className).toBe(sizeClasses);
    expect(location.search).toContain("sort=release-asc");
    const ascending = sortProducts(catalog.products, "release-asc");
    expect(element("[data-product]").dataset.product).toBe(ascending[0].id);
    const knownDates = ascending.flatMap((product) => product.releaseDate ?? []);
    expect(knownDates).toEqual([...knownDates].sort());
    expect(ascending.at(-1)?.releaseDate).toBeUndefined();

    sortButton.click();
    await nextTick();
    const newest = Array.from(element('[role="menu"]').querySelectorAll("button")).find(
      (item) => item.textContent?.trim() === "发布日期 · 新到旧",
    )!;
    newest.click();
    await nextTick();
    expect(location.search).toBe("?sort=release");
    expect(sortButton.textContent).toContain("发布日期 · 新到旧");
    expect(sortButton.className).toBe(sizeClasses);
    const descending = sortProducts(catalog.products, "release");
    expect(element("[data-product]").dataset.product).toBe(descending[0].id);
    expect(descending.flatMap((product) => product.releaseDate ?? [])).toEqual(
      knownDates.reverse(),
    );
    expect(descending.at(-1)?.releaseDate).toBeUndefined();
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
    element<HTMLButtonElement>("main > div > section button").click();
    await nextTick();
    expect(location.search).toBe("");
    expect(document.querySelectorAll("[data-product]").length).toBeGreaterThan(1);
  });

  it("changes grid density and restores the shelf entry, focus and filters after detail navigation", async () => {
    await mount("/?type=boards&family=core&sort=release");
    const grid = element("[data-product]").parentElement!;
    const zoomWheel = new WheelEvent("wheel", { deltaY: 112, cancelable: true });
    Object.defineProperty(zoomWheel, "ctrlKey", { value: true });
    grid.dispatchEvent(zoomWheel);
    await nextTick();
    expect(location.search).toContain("zoom=65");
    const layout = grid.style.gridTemplateColumns;
    const core = catalog.products.find((product) => product.sku === "K128")!;
    const card = element<HTMLAnchorElement>(`[data-product="${core.id}"]`);
    window.scrollTo(0, 650);
    card.click();
    await nextTick();
    expect(element("#details h1").textContent).toBe("CoreS3");
    expect(history.state.fromShelf).toBe(true);
    element<HTMLButtonElement>("#details button").click();
    await vi.waitFor(() => expect(document.querySelector("#details")).toBeNull());
    expect(location.search).toContain("type=boards");
    expect(location.search).toContain("family=core");
    expect(location.search).toContain("sort=release");
    expect(location.search).toContain("zoom=65");
    expect(grid.style.gridTemplateColumns).toBe(layout);
    expect(document.activeElement).toBe(card);
    expect(scrollY).toBe(650);
  });

  it("uses a two-finger gesture to resize the regular grid while allowing single-finger scrolling", async () => {
    await mount("/?q=K132-ADV");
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
    await mount("/?q=C126");
    const atom = catalog.products.find((product) => product.sku === "C126")!;
    expect(element<HTMLImageElement>(`[data-product="${atom.id}"] img`).getAttribute("src")).toBe(
      "/products/C126.webp",
    );

    const search = element<HTMLInputElement>('input[aria-label="搜索产品"]');
    search.value = "U236";
    search.dispatchEvent(new Event("input"));
    await nextTick();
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
    expect(element("#details dl").textContent).toContain("2026-11-27");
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

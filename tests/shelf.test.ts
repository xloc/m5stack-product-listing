// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { nextTick, createApp, type App as VueApp } from "vue";
import App from "../src/App.vue";
import ProductFeatures from "../src/components/ProductFeatures.vue";
import { createCatalog, sortProducts, type Product } from "../src/catalog";
import { localizeSpecification } from "../src/catalogLocalization";
import snapshot from "../src/data/catalog.json";
import { createShelfI18n, languageStorageKey } from "../src/i18n";

const catalog = createCatalog(snapshot as unknown as Product[]);
let app: VueApp | undefined;

async function mount(url = "/", products = catalog) {
  app?.unmount();
  history.replaceState({}, "", url);
  window.scrollTo(0, 0);
  document.body.innerHTML = '<div id="mount"></div>';
  app = createApp(App, { catalog: products }).use(createShelfI18n());
  app.mount("#mount");
  await nextTick();
}

function element<T extends HTMLElement = HTMLElement>(selector: string) {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error("Missing element " + selector);
  return found;
}

async function selectLanguage(label: string, code: string) {
  const trigger = element<HTMLButtonElement>(`header button[aria-label="${label}"]`);
  trigger.click();
  await nextTick();
  element<HTMLButtonElement>(`[role="menuitemradio"][lang="${code}"]`).click();
  await nextTick();
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(trigger);
}

beforeEach(() => {
  localStorage.removeItem(languageStorageKey);
  vi.spyOn(navigator, "languages", "get").mockReturnValue(["zh-CN"]);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(980);
  // The DOM emulator doesn't perform layout. Simulate the shelf width and hit testing.
  vi.spyOn(document, "elementFromPoint").mockReturnValue(null);
});
afterEach(() => {
  app?.unmount();
  app = undefined;
  vi.restoreAllMocks();
});

describe("产品货架", () => {
  it("matches the first supported browser language without saving an inferred preference", async () => {
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["fr-CA", "ja-JP", "en-US"]);
    await mount();
    expect(element('header button[aria-label="言語"]').textContent).toContain("日本語");
    expect(document.documentElement.lang).toBe("ja");
    expect(localStorage.getItem(languageStorageKey)).toBeNull();

    vi.spyOn(navigator, "languages", "get").mockReturnValue(["fr-CA"]);
    await mount("/?q=K128");
    expect(element('header button[aria-label="Language"]').textContent).toContain("English");
    expect(element('header [role="search"] output').textContent).toMatch(/\b\d+ products\b/);
    expect(element('header [role="search"] output span:first-child').textContent).toMatch(/^\d+$/);
    expect(document.documentElement.lang).toBe("en");
  });

  it("persists a manual selection across visits and keeps the current product and filters", async () => {
    const url = "/?q=K128&feature=" + encodeURIComponent("触摸屏");
    await mount(url);
    await selectLanguage("语言", "en");
    expect(element('[aria-label="Remove feature filter · Touchscreen"]').textContent).toContain(
      "Touchscreen",
    );
    expect(location.search).toBe(url.slice(1));
    expect(localStorage.getItem(languageStorageKey)).toBe("en");

    element<HTMLAnchorElement>("[data-product]").click();
    await nextTick();
    const productUrl = location.pathname + location.search + location.hash;
    expect(element("#detail-intro p").getAttribute("lang")).toBe("en");
    await selectLanguage("Language", "ja");
    expect(element("#detail-intro p").getAttribute("lang")).toBe("ja");
    expect(element("#detail-specifications").textContent).toBe("製品仕様");
    expect(element<HTMLAnchorElement>("#detail-intro a").href).toContain("/ja/core/CoreS3");
    expect(location.pathname + location.search + location.hash).toBe(productUrl);

    await mount(url);
    expect(element('header button[aria-label="言語"]').textContent).toContain("日本語");
    expect(document.documentElement.lang).toBe("ja");
  });

  it("marks a specification label or value only when its automatic translation changes the text", () => {
    const translations = {
      labels: { 湿度精度: "湿度精度", 天线类型: "アンテナの種類" },
      values: { "±5 %RH": "±5 %RH", "典型值 ±1 °C": "代表値 ±1 °C" },
    };
    expect(localizeSpecification(["湿度精度", "±5 %RH"], "ja", translations)).toEqual({
      label: "湿度精度",
      value: "±5 %RH",
      machineLabel: false,
      machineValue: false,
    });
    expect(localizeSpecification(["天线类型", "±5 %RH"], "ja", translations)).toMatchObject({
      machineLabel: true,
      machineValue: false,
    });
    expect(localizeSpecification(["湿度精度", "典型值 ±1 °C"], "ja", translations)).toMatchObject({
      machineLabel: false,
      machineValue: true,
    });
  });

  it("marks translated specification labels and values independently with localized tooltips", async () => {
    const product = catalog.products.find(({ sku }) => sku === "U230")!;
    const fixture = { ...product, id: "spec-translation-fixture" };
    await mount("/#/product/" + fixture.id, createCatalog([fixture]));
    const rows = () =>
      Array.from(
        document.querySelectorAll('#details [aria-labelledby^="detail-spec-topic-"] dl > div'),
      );
    const rowWithValue = (value: string) =>
      rows().find((row) => row.querySelector("dd")?.textContent?.includes(value));
    const englishMark = '[role="img"][aria-label="Auto-translated"]';
    const model = "BMI270 + BMM350 + SPA06-003";
    expect(rowWithValue(model)?.querySelector("dt")?.textContent).toBe("IC 型号");

    await selectLanguage("语言", "en");
    await vi.waitFor(() => {
      expect(rowWithValue(model)?.querySelector(`dt ${englishMark}`)).toBeTruthy();
      const marker = rowWithValue(model)?.querySelector(englishMark);
      expect(marker?.querySelector('span[aria-hidden="true"]')?.textContent).toBe(
        "Auto-translated",
      );
      expect(marker?.hasAttribute("title")).toBe(false);
      expect(rowWithValue(model)?.querySelector(`dd ${englishMark}`)).toBeNull();
      expect(rowWithValue(model)?.querySelector("dt")?.textContent).not.toContain("型号");
      expect(rowWithValue("±20 mg")?.querySelectorAll(englishMark)).toHaveLength(2);
      const magnetometer = rowWithValue("BMM350 three-axis magnetometer");
      expect(magnetometer?.querySelector(`dt ${englishMark}`)).toBeNull();
      expect(magnetometer?.querySelector(`dd ${englishMark}`)).toBeTruthy();
      const highlights = element('[aria-label="Key specifications"]');
      expect(highlights.querySelector(`dt ${englishMark}`)).toBeTruthy();
      expect(highlights.querySelector(`dd ${englishMark}`)).toBeTruthy();
    });
    const dimensions = rowWithValue("24.0 x 24.0 x 8.0mm");
    expect(dimensions?.querySelector("dt")?.textContent).toBe("Product dimensions");
    expect(dimensions?.querySelector("dd")?.textContent).toBe("24.0 x 24.0 x 8.0mm");
    expect(dimensions?.querySelector(englishMark)).toBeNull();

    await selectLanguage("Language", "ja");
    await vi.waitFor(() =>
      expect(rowWithValue(model)?.querySelector('dt [aria-label="自動翻訳"]')).toBeTruthy(),
    );

    await selectLanguage("言語", "zh-CN");
    expect(rowWithValue(model)?.querySelector("dt")?.textContent).toBe("IC 型号");
    expect(rowWithValue("±20 mg（典型）")?.querySelector('[role="img"]')).toBeNull();
  });

  it("uses same-model official terminology and protects the numbers in contextual lens specifications", async () => {
    const camera = catalog.products.find(({ sku }) => sku === "A178")!;
    const lensKit = catalog.products.find(({ sku }) => sku === "U109-X")!;
    const rows = () =>
      Array.from(
        document.querySelectorAll('#details [aria-labelledby^="detail-spec-topic-"] dl > div'),
      );
    const containing = (value: string) =>
      rows().find((row) => row.querySelector("dd")?.textContent?.includes(value));

    await mount("/#/product/" + camera.id);
    await selectLanguage("语言", "en");
    await vi.waitFor(() =>
      expect(containing("<1.0%")?.querySelector("dt")?.textContent).toBe("Distortion"),
    );
    expect(containing("<1.0%")?.querySelector('[role="img"]')).toBeNull();
    expect(element<HTMLAnchorElement>("#detail-intro a").href).toContain(
      "/en/stamp/Stamp-AddOn_Cam0308",
    );

    await selectLanguage("Language", "ja");
    await vi.waitFor(() =>
      expect(containing("<1.0%")?.querySelector("dt")?.textContent).toBe("歪み"),
    );
    expect(containing("<1.0%")?.querySelector('[role="img"]')).toBeNull();

    await mount("/#/product/" + lensKit.id);
    await selectLanguage("言語", "en");
    await vi.waitFor(() => {
      const lens = containing("Distortion: -135%");
      expect(lens?.querySelector("dt > span")?.textContent).toBe("Wide-angle fisheye lens");
      expect(lens?.textContent).toContain("OV2640");
      expect(lens?.querySelectorAll('[aria-label="Auto-translated"]')).toHaveLength(2);
    });
  });

  it("opens the language menu with the keyboard and dismisses it without altering filters", async () => {
    await mount("/?q=K128");
    const filters = element<HTMLButtonElement>('header button[aria-controls="shelf-filters"]');
    const trigger = element<HTMLButtonElement>('header button[aria-label="语言"]');
    filters.click();
    await nextTick();

    trigger.focus();
    trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    await nextTick();
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    const current = element('[role="menu"] [aria-checked="true"]');
    expect(current.getAttribute("lang")).toBe("zh-CN");
    expect(document.activeElement).toBe(current);
    current.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true }));
    expect(document.activeElement?.getAttribute("lang")).toBe("en");
    document.activeElement?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
    );
    await nextTick();
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(filters.getAttribute("aria-expanded")).toBe("true");
    expect(document.documentElement.lang).toBe("zh-CN");

    trigger.click();
    await nextTick();
    filters.click();
    await nextTick();
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(filters.getAttribute("aria-expanded")).toBe("true");
    expect(localStorage.getItem(languageStorageKey)).toBeNull();
  });

  it.each(['header button[aria-controls="shelf-sort"]', 'header button[aria-label="语言"]'])(
    "consumes the click that dismisses %s above a product tile",
    async (selector) => {
      await mount("/?q=K128");
      const trigger = element<HTMLButtonElement>(selector);
      const card = element<HTMLAnchorElement>("[data-product]");
      const action = vi.fn();
      card.addEventListener("click", action);

      trigger.click();
      await nextTick();
      const pointerDown = new PointerEvent("pointerdown", { bubbles: true, cancelable: true });
      expect(card.dispatchEvent(pointerDown)).toBe(false);
      expect(trigger.getAttribute("aria-expanded")).toBe("true");
      expect(card.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }))).toBe(
        false,
      );
      await nextTick();
      expect(trigger.getAttribute("aria-expanded")).toBe("false");
      expect(document.activeElement).toBe(trigger);
      expect(action).not.toHaveBeenCalled();
      expect(location.hash).toBe("");
      expect(document.querySelector("#details")).toBeNull();

      card.click();
      await nextTick();
      expect(action).toHaveBeenCalledOnce();
      expect(location.hash).toBe(card.hash);
      expect(document.querySelector("#details")).not.toBeNull();
    },
  );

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
    app = createApp(ProductFeatures, { features, selected: ["触摸屏"] }).use(
      createShelfI18n("zh-CN"),
    );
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
    const resultCount = element('header [role="search"] output');
    expect(resultCount.nextElementSibling).toBe(element('[aria-label="清空搜索"]'));
    expect(resultCount.textContent).toContain(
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

  it("opens below-toolbar filters on click and leaves their state alone while scrolling", async () => {
    await mount();
    const filter = element<HTMLButtonElement>('[aria-controls="shelf-filters"]');
    const drawer = element("#shelf-filters").parentElement!.parentElement!;
    const row = element('header [role="search"]').parentElement!.parentElement!;
    expect(row.nextElementSibling).toBe(drawer);
    const pull = new WheelEvent("wheel", { deltaY: -30, cancelable: true });
    window.dispatchEvent(pull);
    expect(pull.defaultPrevented).toBe(false);
    const touch = (type: string, y: number) => {
      const event = new Event(type, { cancelable: true });
      Object.defineProperty(event, "touches", {
        value: [{ clientX: 50, clientY: y, identifier: 1 }],
      });
      window.dispatchEvent(event);
      return event;
    };
    touch("touchstart", 150);
    expect(touch("touchmove", 190).defaultPrevented).toBe(false);
    touch("touchend", 190);
    await nextTick();
    expect(drawer.getAttribute("aria-hidden")).toBe("true");
    expect(drawer.hasAttribute("inert")).toBe(true);
    expect(filter.getAttribute("aria-expanded")).toBe("false");

    filter.click();
    await nextTick();
    expect(drawer.getAttribute("aria-hidden")).toBe("false");
    expect(drawer.hasAttribute("inert")).toBe(false);
    expect(filter.getAttribute("aria-expanded")).toBe("true");

    const scroll = new WheelEvent("wheel", { deltaY: 350, cancelable: true });
    window.dispatchEvent(scroll);
    expect(scroll.defaultPrevented).toBe(false);
    window.scrollTo(0, 350);
    window.dispatchEvent(new Event("scroll"));
    await nextTick();
    expect(filter.getAttribute("aria-expanded")).toBe("true");

    filter.click();
    await nextTick();
    expect(filter.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(filter);

    filter.click();
    await nextTick();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
    await nextTick();
    expect(filter.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(filter);
  });

  it("keeps filter controls in place and clears the active chips from the toolbar", async () => {
    await mount("/?q=atom&sort=release");
    const button = (container: HTMLElement, label: string) =>
      Array.from(container.querySelectorAll("button")).find(
        (item) => item.textContent?.trim() === label,
      )!;
    const toolbarFilters = element('header [aria-label="产品筛选"]');
    const trigger = element<HTMLButtonElement>('[aria-controls="shelf-filters"]');
    const clearSelector = 'header [aria-label="清除全部筛选"]';
    expect(Array.from(toolbarFilters.querySelectorAll("button"))).toEqual([trigger]);
    window.scrollTo(0, 240);
    window.dispatchEvent(new Event("scroll"));
    trigger.click();
    await nextTick();
    const panel = element("#shelf-filters");
    expect(panel.querySelector('input[type="search"]')).toBeNull();
    const drawer = panel.parentElement!.parentElement!;
    const row = element('header [role="search"]').parentElement!.parentElement!;
    expect(row.nextElementSibling).toBe(drawer);
    expect(drawer.getAttribute("aria-hidden")).toBe("false");
    expect(window.scrollY).toBe(240);
    const options = () =>
      Array.from(panel.querySelectorAll('fieldset input, [role="group"] button'));
    const panelOptions = options();
    const boards = element<HTMLInputElement>('input[name="shelf-product-type"][value="boards"]');
    const atom = element<HTMLInputElement>('input[name="shelf-product-family"][value="atom"]');
    boards.click();
    await nextTick();
    expect(location.search).toContain("type=boards");
    atom.click();
    await nextTick();
    const connection = element('[role="group"][aria-labelledby="shelf-feature-group-connection"]');
    const connectionTitle = element("#shelf-feature-group-connection");
    expect(connectionTitle.textContent?.trim()).toBe("连接与接口");
    expect(connection.firstElementChild).toBe(connectionTitle);
    const wifi = button(connection, "Wi-Fi");
    const beforeChildren = Array.from(wifi.children);
    wifi.click();
    await nextTick();
    expect(location.search).toContain("family=atom");
    expect(location.search).toContain("feature=Wi-Fi");
    expect(boards.checked).toBe(true);
    expect(atom.checked).toBe(true);
    expect(wifi.getAttribute("aria-pressed")).toBe("true");
    expect(wifi.classList.contains("bg-ink")).toBe(true);
    expect(Array.from(wifi.children)).toEqual(beforeChildren);
    expect(options()).toEqual(panelOptions);
    expect(window.scrollY).toBe(240);
    expect(panel.isConnected).toBe(true);
    const cards = Array.from(document.querySelectorAll<HTMLElement>("[data-product]"));
    expect(cards.length).toBeGreaterThan(0);
    expect(
      cards.every((card) => catalog.byId.get(card.dataset.product!)?.features.includes("Wi-Fi")),
    ).toBe(true);
    const active = element('header [aria-label="已选筛选项"]');
    expect(active.parentElement).toBe(toolbarFilters);
    expect(toolbarFilters.nextElementSibling).toBe(element(clearSelector));
    expect(
      Array.from(active.querySelectorAll("button")).map((item) => item.textContent?.trim()),
    ).toEqual(["开发板", "Atom", "Wi-Fi"]);
    button(active, "Wi-Fi").click();
    await nextTick();
    expect(location.search).toContain("family=atom");
    expect(location.search).not.toContain("feature=");

    element<HTMLInputElement>('input[name="shelf-product-type"][value="all"]').click();
    await nextTick();
    expect(boards.checked).toBe(false);
    expect(atom.checked).toBe(true);
    expect(location.search).not.toContain("type=");
    expect(location.search).toContain("family=atom");
    expect(document.querySelector(clearSelector)).toBeNull();

    boards.click();
    wifi.click();
    await nextTick();
    const clear = element<HTMLButtonElement>(clearSelector);
    clear.click();
    await nextTick();
    expect(location.search).toBe("?q=atom&sort=release");
    expect(boards.checked).toBe(false);
    expect(atom.checked).toBe(false);
    expect(wifi.getAttribute("aria-pressed")).toBe("false");
    expect(clear.isConnected).toBe(false);
    expect(document.activeElement).toBe(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");

    trigger.click();
    await nextTick();
    expect(drawer.getAttribute("aria-hidden")).toBe("true");
    expect(window.scrollY).toBe(240);
  });

  it("returns from a product to the same position after using the drawer mid-list", async () => {
    await mount("/?type=boards&family=core");
    expect(document.querySelector('header [aria-label="清除全部筛选"]')).toBeNull();
    window.scrollTo(0, 280);
    window.dispatchEvent(new Event("scroll"));
    element<HTMLButtonElement>('[aria-controls="shelf-filters"]').click();
    await nextTick();
    expect(document.activeElement).toBe(element("#shelf-filters"));
    const core = catalog.products.find((product) => product.sku === "K128")!;
    element<HTMLAnchorElement>(`[data-product="${core.id}"]`).click();
    await nextTick();
    expect(element("#details h1").textContent).toBe("CoreS3");
    const productInfo = element("#detail-intro");
    expect(productInfo.querySelector("#detail-features")?.textContent).toBe("功能特性");
    expect(productInfo.textContent).toContain("运动传感器");
    const highlights = element('#details [aria-label="重点规格"]');
    expect(Array.from(highlights.querySelectorAll("dt"), (label) => label.textContent)).toEqual([
      "主控",
      "屏幕",
      "存储",
      "无线",
    ]);
    expect(highlights.textContent).toContain("320 × 240");
    const specifications = element('#details [aria-labelledby="detail-specifications"]');
    expect(specifications.querySelector("details")).toBeNull();
    const groupedSpecs = Array.from(
      specifications.querySelectorAll(":scope section > dl > div"),
      (row) => Array.from(row.children, (cell) => cell.textContent?.trim()),
    );
    expect(groupedSpecs).toHaveLength(core.specs.length);
    expect(groupedSpecs).toEqual(expect.arrayContaining(core.specs));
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
    const visibleSortLabels = () =>
      Array.from(sortButton.querySelectorAll(".col-start-1:not(.invisible) > span"), (label) =>
        label.textContent?.trim(),
      );
    expect(search.nextElementSibling).toBe(sortButton.parentElement);
    expect(sortButton.parentElement?.nextElementSibling).toBe(toolbarFilters);
    expect(visibleSortLabels()).toEqual(["名称", "产品名称"]);
    const sizeClasses = sortButton.className;
    sortButton.click();
    await nextTick();
    const menu = element('[role="menu"]');
    expect(menu.querySelector("select")).toBeNull();
    expect(menu.querySelector('[aria-checked="true"]')?.textContent?.trim()).toBe("产品名称");
    menu.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true }));
    const oldest = document.activeElement as HTMLButtonElement;
    expect(oldest.textContent?.trim()).toBe("发布日期 · 旧到新");
    oldest.click();
    await nextTick();
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(sortButton);
    expect(visibleSortLabels()).toEqual(["最早发布", "发布日期 · 旧到新"]);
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
    expect(visibleSortLabels()).toEqual(["最新发布", "发布日期 · 新到旧"]);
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
    expect(element("#details time").getAttribute("datetime")).toBe("2026-11-27");
    expect(element('#details [aria-label="重点规格"]').textContent).toContain("照度输出范围");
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

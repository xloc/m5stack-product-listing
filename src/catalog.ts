import featured from "./data/featured.json";

export const categories = [
  { id: "all", label: "全部产品" },
  { id: "boards", label: "开发板" },
  { id: "units", label: "功能单元" },
  { id: "modules", label: "扩展模块" },
  { id: "kits", label: "套件" },
  { id: "accessories", label: "配件" },
] as const;

export type Category = (typeof categories)[number]["id"];
export type ProductCategory = Exclude<Category, "all">;

export const familyLabels = {
  all: "全部系列",
  core: "Core",
  atom: "Atom",
  stick: "Stick",
  stamp: "Stamp",
  cardputer: "Cardputer",
  paper: "Paper / CoreInk",
  tab5: "Tab5",
  stamplc: "StamPLC",
  chain: "Chain",
  unit: "Unit",
  stack: "Stack",
  stackchan: "StackChan",
  ai: "AI Hardware",
  other: "其他",
} as const;
export type Family = keyof typeof familyLabels;
export type ProductFamily = Exclude<Family, "all">;
export const families = Object.keys(familyLabels) as Family[];

export const sortLabels = {
  name: "产品名称",
  sku: "产品型号",
  family: "产品系列",
  release: "发布日期 · 新到旧",
  "release-asc": "发布日期 · 旧到新",
} as const;
export type Sort = keyof typeof sortLabels;
export const sorts = Object.keys(sortLabels) as Sort[];

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: ProductCategory;
  family?: ProductFamily;
  releaseDate?: string;
  image: string;
  features: string[];
  summary: string;
  specs: [string, string][];
  docs?: string;
  url: string;
  keywords?: string;
  eol?: boolean;
  thumbnail?: string;
  displayImage?: string;
  imageCrop?: [left: number, top: number, width: number, height: number];
  imageClip?: [left: number, bottom: number];
}

export const groupLabels = {
  featured: "精选功能",
  connection: "连接与接口",
  interaction: "显示与交互",
  sensor: "传感器",
  compute: "主控与存储",
  other: "其他功能",
} as const;
export type Group = keyof typeof groupLabels;
export type FeatureGroup = Exclude<Group, "featured">;
export const groups = Object.keys(groupLabels) as Group[];

export const featureGroupColors: Record<FeatureGroup, string> = {
  connection: "bg-sky-100 text-sky-800",
  interaction: "bg-violet-100 text-violet-800",
  sensor: "bg-teal-100 text-teal-800",
  compute: "bg-amber-100 text-amber-900",
  other: "bg-slate-100 text-slate-700",
};

export function featureGroup(feature: string): FeatureGroup {
  if (
    /Wi-?Fi|蓝牙|以太网|LoRa|Zigbee|Thread|RS-?\d|\bCAN\b|I[²2][CS]|ADC|DAC|SPI|UART|USB|Grove|HDMI|NFC|GPS|GNSS|LTE|NB-IoT|PoE|GPIO|红外|接口|通信|MQTT|UWB|RFID/i.test(
      feature,
    )
  )
    return "connection";
  if (
    /屏|LCD|OLED|TFT|E-?Ink|键盘|按键|旋钮|LED|麦克风|扬声器|摄像|触摸|显示|电子纸|摇杆|蜂鸣器|按钮|编码器/i.test(
      feature,
    )
  )
    return "interaction";
  if (
    /温度|湿度|温湿度|气压|运动|惯性|磁力|光照|距离|空气|电流|电压检测|指纹|IMU|传感器|测距|六轴|九轴|加速度|陀螺|称重|心率|雷达|二氧化碳|气体检测|CO₂/i.test(
      feature,
    )
  )
    return "sensor";
  if (/FPGA|ESP32|STM32|RP20|RP23|microSD|TF 卡|RTC|PSRAM|Flash|处理器|存储|主控/i.test(feature))
    return "compute";
  return "other";
}

const curated = new Map(featured.map((item) => [item.sku, item]));
export const categoryLabel = (id: Category) => categories.find((c) => c.id === id)?.label ?? id;
export const productFamily = (p: Product): ProductFamily => p.family ?? "other";

const sortCollator = new Intl.Collator("zh-CN", { numeric: true, sensitivity: "base" });

export function sortProducts(products: Product[], sort: Sort) {
  if (sort === "release" || sort === "release-asc") {
    const direction = sort === "release" ? -1 : 1;
    return [...products].sort((a, b) => {
      const missing = Number(!a.releaseDate) - Number(!b.releaseDate);
      if (missing) return missing;
      const date = a.releaseDate && b.releaseDate ? a.releaseDate.localeCompare(b.releaseDate) : 0;
      return direction * date || sortCollator.compare(a.name, b.name);
    });
  }
  if (sort === "family") {
    return [...products].sort(
      (a, b) =>
        sortCollator.compare(familyLabels[productFamily(a)], familyLabels[productFamily(b)]) ||
        sortCollator.compare(a.name, b.name),
    );
  }
  return [...products].sort((a, b) => sortCollator.compare(a[sort], b[sort]));
}

export function normalize(text: string) {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\p{Pd}_]+/gu, "");
}

export function createCatalog(raw: Product[]) {
  const products: Product[] = raw.map((product) => {
    const cover = curated.get(product.sku);
    if (!cover) return product;
    return {
      ...product,
      name: cover.name,
      summary: cover.summary,
      keywords: [product.name, product.keywords ?? ""].join(" "),
      features: [...new Set([...cover.features, ...product.features])],
      thumbnail: cover.image,
    };
  });
  const byId = new Map(products.map((p) => [p.id, p]));
  const allFeatures = new Set(products.flatMap((p) => p.features));
  const categoryCounts = Object.fromEntries(
    categories.map(({ id }) => [
      id,
      id === "all" ? products.length : products.filter((p) => p.category === id).length,
    ]),
  ) as Record<Category, number>;
  const searchIndex = new Map(
    products.map((p) => [
      p.id,
      normalize(
        [
          p.name,
          p.sku,
          p.keywords,
          p.summary,
          p.category,
          categoryLabel(p.category),
          p.family && p.family !== "other" ? familyLabels[p.family] : "",
          ...p.features,
        ].join(" "),
      ),
    ]),
  );

  function matchingProducts(query: string, category: Category, selected: string[] = []) {
    const terms = query.trim().split(/\s+/).map(normalize).filter(Boolean);
    return products.filter(
      (p) =>
        (category === "all" || p.category === category) &&
        selected.every((f) => p.features.includes(f)) &&
        terms.every((t) => searchIndex.get(p.id)!.includes(t)),
    );
  }
  return { products, byId, allFeatures, categoryCounts, matchingProducts };
}

export type Catalog = ReturnType<typeof createCatalog>;

export function cardFeatures(product: Product, group: Group, selected: string[]) {
  const matches = selected.filter((f) => product.features.includes(f));
  const relevant = product.features.filter(
    (f) => group === "featured" || featureGroup(f) === group,
  );
  return [...new Set([...matches, ...relevant])];
}

export function imageUrl(product: Product, width = 480) {
  if (product.thumbnail) return product.thumbnail;
  const url = new URL(product.displayImage ?? product.image);
  if (product.imageCrop) {
    const [left, top, cropWidth, cropHeight] = product.imageCrop;
    url.searchParams.set("crop", "region");
    url.searchParams.set("crop_left", String(left));
    url.searchParams.set("crop_top", String(top));
    url.searchParams.set("crop_width", String(cropWidth));
    url.searchParams.set("crop_height", String(cropHeight));
  }
  url.searchParams.set("width", String(width));
  return url.href;
}

export function imageClipPath(product: Product) {
  if (product.thumbnail || !product.imageClip) return;
  const [left, bottom] = product.imageClip.map((value) => value + "%");
  return `polygon(0 0, ${left} 0, ${left} ${bottom}, 100% ${bottom}, 100% 100%, 0 100%)`;
}

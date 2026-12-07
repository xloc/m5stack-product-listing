import type { Product, ProductCategory } from "./catalog";

type Specification = Product["specs"][number];
type Highlight = { label: string; value: string; detail?: string };

const highlightFields = {
  processor: /^(?:SoC|MCU|CPU|主控(?:芯片)?|处理器)$/i,
  display: /屏幕|显示屏|^(?:LCD|OLED|TFT)$/i,
  memory: /^(?:Flash|PSRAM|SRAM|RAM|存储容量|内存)$/i,
  wireless: /^Wi[ -]?Fi$|无线连接|无线通信/i,
  range: /量程|(?:测量|检测|输出)范围|工作频段|支持频段/,
  interface: /通信接口|通讯接口|通信方式|通讯方式|连接方式|接口规格|接口类型|^接口$/,
  sensor: /传感器$|^摄像头$|分辨率/,
  power: /输入(?:电压|电源)|供电电压|工作电压|^供电$/,
  size: /^(?:产品尺寸|尺寸|长度|间距|规格)$/,
  weight: /^(?:产品重量|净重|重量)$/,
};

type HighlightField = keyof typeof highlightFields;

const priorities: Record<ProductCategory, HighlightField[]> = {
  boards: ["processor", "display", "memory", "wireless", "interface", "power"],
  kits: ["processor", "display", "memory", "wireless", "interface", "power"],
  units: ["range", "interface", "sensor", "power", "processor", "size"],
  modules: ["range", "interface", "power", "processor", "wireless", "size"],
  accessories: ["size", "interface", "power", "weight", "sensor"],
};

function formatHighlight(
  field: HighlightField,
  [label, value]: Specification,
  extra?: Specification,
): Highlight {
  if (field === "processor") {
    const model = value.split(/\s+@\s+|[；;]/, 1)[0].trim();
    const clock = value.match(/(\d+(?:\.\d+)?)\s*([MG]Hz)/i);
    const detail = clock
      ? [value.includes("双核") && "双核", `${clock[1]} ${clock[2]}`].filter(Boolean).join(" · ")
      : undefined;
    return { label: "主控", value: model || value, detail };
  }
  if (field === "display") {
    const inches = value.match(/(\d+(?:\.\d+)?)\s*(?:英寸|["″])/);
    if (inches) {
      const resolution = value.match(/(\d{2,4})\s*(?:[x×]|\\?\*)\s*(\d{2,4})/i);
      return {
        label: "屏幕",
        value: `${Number(inches[1])} 英寸`,
        detail: resolution ? `${resolution[1]} × ${resolution[2]}` : undefined,
      };
    }
  }
  if (field === "memory" && extra) {
    const capacity = ([name, amount]: Specification) =>
      amount.toLowerCase().includes(name.toLowerCase()) ? amount : `${amount} ${name}`;
    return { label: "存储", value: capacity([label, value]), detail: capacity(extra) };
  }
  return { label: field === "wireless" ? "无线" : label, value };
}

export function highlightSpecifications(product: Product): Highlight[] {
  const rows = product.specs.filter(([label, value]) => value.trim() && !/包装|毛重/.test(label));
  const used = new Set<Specification>();
  const highlights: Highlight[] = [];

  for (const field of priorities[product.category]) {
    const matches = rows.filter(
      (row) => !used.has(row) && highlightFields[field].test(row[0].trim()),
    );
    const first = matches[0];
    if (!first) continue;
    const extra = field === "memory" ? matches.find((row) => row[0] !== first[0]) : undefined;
    highlights.push(formatHighlight(field, first, extra));
    used.add(first);
    if (extra) used.add(extra);
    if (highlights.length === 4) return highlights;
  }

  const remaining = rows.filter((row) => !used.has(row)).slice(0, 4 - highlights.length);
  return [...highlights, ...remaining.map(([label, value]) => ({ label, value }))];
}

const specificationTopics = [
  {
    label: "主控、存储与显示",
    matches: /SoC|MCU|CPU|主控|处理器|Flash|PSRAM|SRAM|存储|内存|屏幕|显示屏|LCD|OLED|TFT/i,
  },
  {
    label: "供电与接口",
    matches:
      /电源|供电|电压|电流|功耗|电池|接口|通讯|通信|连接|Wi[ -]?Fi|蓝牙|天线|频段|灵敏度|调制|USB/i,
  },
  {
    label: "传感器与音频",
    matches: /传感器|测量|量程|摄像头|麦克风|扬声器|音频|磁力计|IMU|照度|蜂鸣器|^MIC$/i,
  },
  { label: "尺寸与重量", matches: /^(?:产品|包装|整机|主体|外壳)?尺寸|产品重量|毛重|净重|^重量$/ },
  { label: "其他规格" },
];

export function groupSpecifications(specs: Product["specs"]) {
  const sections = specificationTopics.map(({ label }) => ({ label, rows: [] as Specification[] }));
  for (const row of specs) {
    const index = specificationTopics.findIndex(({ matches }) => matches?.test(row[0]) ?? true);
    sections[index].rows.push(row);
  }
  return sections.filter(({ rows }) => rows.length);
}

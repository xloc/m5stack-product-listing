#!/usr/bin/env python3
"""Refresh the local shelf from the public M5Stack store and documentation index."""
import argparse
import json
import re
import tempfile
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from html import unescape
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import quote, unquote, urlsplit
from time import sleep
from urllib.request import Request, urlopen

SHOP = "https://shop.m5stack.com"
DOCS = "https://docs.m5stack.com"
DESTINATION = Path(__file__).resolve().parents[1] / "src/data/catalog.json"
PAGE_SIZE = 250
STORE_SUMMARIES_ZH = json.loads(Path(__file__).with_name("summary-zh.json").read_text(encoding="utf-8"))


def fetch(url, resolve=False, binary=False):
    request = Request(quote(url, safe=":/%?=&"), method="HEAD" if resolve else "GET",
                      headers={"User-Agent": "M5ProductShelf/1.0"})
    for attempt in range(3):
        try:
            with urlopen(request, timeout=30) as response:
                if resolve:
                    return response.geturl()
                data = response.read()
                return data if binary else data.decode("utf-8")
        except (OSError, URLError) as error:
            if isinstance(error, HTTPError) and error.code not in (429, 500, 502, 503, 504):
                raise
            if attempt == 2:
                raise
            sleep(1 + attempt)


def clean(markup):
    markup = re.sub(r"<(?:br\s*/?|/p|/li|/div)>", " ", markup, flags=re.I)
    return " ".join(unescape(re.sub(r"<[^>]+>", "", markup)).split())


def read_release_dates(state):
    """Read the public history's Nuxt data without running its JavaScript."""
    packed = re.fullmatch(
        r"window\.__NUXT__=\(function\(([\w,$]+)\)\{(.*)\}\((.*)\)\);",
        state.strip(),
        re.S,
    )
    if not packed:
        raise ValueError("Unrecognized M5Stack release history data.")
    names, body, arguments = packed.groups()
    values = dict(zip(names.split(","), json.loads("[" + arguments + "]")))
    token = r'("(?:[^"\\]|\\.)*"|[\w$]+)'
    sku_field = re.compile(r",sku:" + token)
    date_field = re.compile(r",release_date:" + token)

    def decode(value):
        return json.loads(value) if value.startswith('"') else values.get(value)

    dates = {}
    for row in re.findall(r"\{category:[^{}]+?\}", body):
        sku = sku_field.search(row)
        release = date_field.search(row)
        if not sku or not release:
            continue
        raw_sku, raw_date = decode(sku[1]), decode(release[1])
        if not isinstance(raw_sku, str) or not isinstance(raw_date, str):
            continue
        parts = re.fullmatch(r"(\d{4})-?(\d{2})-?(\d{2})", raw_date)
        if not parts:
            continue
        try:
            release_date = date(*map(int, parts.groups())).isoformat()
        except ValueError:
            continue
        for code in re.findall(r"[A-Z][A-Z0-9]*(?:[-.][A-Z0-9]+)*", raw_sku.upper()):
            dates.setdefault(code, set()).add(release_date)
    if not dates:
        raise ValueError("M5Stack release history contains no dated products.")
    return {sku: next(iter(options)) for sku, options in dates.items() if len(options) == 1}


def download_release_dates():
    page = fetch(DOCS + "/zh_CN/history")
    data = re.search(r'src="(/_nuxt/static/\d+/zh_CN/history/state\.js)"', page)
    if not data:
        raise ValueError("M5Stack release history has no state file.")
    return read_release_dates(fetch(DOCS + data[1]))


def read_docs(markup):
    """Join on the official product card's shop link, never on a fuzzy name."""
    index = {}
    for item in re.split(r'<div\b[^>]*class="ProductItem"', markup)[1:]:
        anchors = re.findall(r'<a\b([^>]*)>', item, re.I)
        links = {}
        for anchor in anchors:
            css = re.search(r'\bclass="([^"]*)"', anchor)
            href = re.search(r'\bhref="([^"]*)"', anchor)
            if css and href:
                links.setdefault(css[1], unescape(href[1]))
        shop = urlsplit(links.get("product-icon-shop", ""))
        path = links.get("product-main-link", "")
        name = re.search(r'class="ProductName"[^>]*>(.*?)</h2>', item, re.S)
        desc = re.search(r'class="ProductDesc"[^>]*>(.*?)</p>', item, re.S)
        if shop.hostname == "shop.m5stack.com" and name and path.startswith("/zh_CN/"):
            handle = unquote(shop.path.rstrip("/").split("/")[-1])
            index[handle] = (clean(name[1]), clean(desc[1]) if desc else "", DOCS + path)
    if not index:
        raise ValueError("The documentation index contains no recognizable product cards.")
    return index


def sections(markup):
    without_styles = re.sub(r"<(style|script|video)\b[^>]*>.*?</\1>", "", markup, flags=re.I | re.S)
    chunks = re.split(r"<h[12]\b[^>]*>(.*?)</h[12]>", without_styles, flags=re.I | re.S)
    result = {clean(title).lower(): content for title, content in zip(chunks[1::2], chunks[2::2])}
    description = result.get("description", result.get("product description", chunks[0]))
    specifications = next((v for k, v in result.items() if "specification" in k), "")
    return description, specifications


def spec_rows(markup):
    rows = []
    table = re.search(r"<table\b[^>]*>(.*?)</table>", markup, re.I | re.S)
    if table:
        for row in re.findall(r"<tr\b[^>]*>(.*?)</tr>", table[1], re.I | re.S):
            cells = [clean(v) for v in re.findall(r"<td\b[^>]*>(.*?)</td>", row, re.I | re.S)]
            if len(cells) == 2 and all(cells) and cells[1].lower() not in ("parameter", "parameters", "specification") and cells not in rows:
                rows.append(cells)
    return rows


def category_for(product, sku):
    kind = product["product_type"].lower()
    tags = [tag.upper() for tag in product["tags"]]
    name = product["title"]
    if kind in ("accessory", "clothing") or any(t.startswith(("ACCESSORIES-", "FOR-CHAIN-CONNECTOR")) for t in tags):
        return "accessories"
    if "AI-ACCELERATOR-CARD" in tags or kind == "ai-accelerator-card":
        return "kits" if re.search(r"\bkit\b", name, re.I) else "modules"
    if kind == "application" or any(t in ("ROBOT", "DRONE", "ATOM-KIT") for t in tags) or re.search(
        r"\b(?:starter|assembly|mesh|complete|air quality|chatbot|robot|education|watch|units? pack|I/O unit|IO unit|HMI unit) kit\b", name, re.I
    ):
        return "kits"
    if kind in ("module", "hat", "base", "ai-accelerator-card") or any(
        t.startswith(("MODULE", "BASE", "ATOMIC-", "ATOM-BASE", "ATOM-DTU", "FOR-STAMP-", "FOR-STICK-", "FOR-STAMPLC-", "FOR-TAB5-", "FOR-CARDPUTER-", "FACES")) for t in tags
    ) or re.search(r"\b(?:base|bottom|cap|dtu)\b", re.split(r"\b(?:without|with)\b", name, flags=re.I)[0], re.I):
        return "modules"
    if kind in ("unit", "camera") or sku.startswith("U") or any(t.startswith("UNIT-") for t in tags):
        return "units"
    if sku.startswith("M") or (sku.startswith("S") and not any("ESP32" in t for t in tags) and re.search(r"UWB|LoRa|Power", name, re.I)):
        return "modules"
    if kind in ("core", "atom", "stamp") or sku.startswith(("C", "K", "S", "AI", "TP-")):
        return "boards"
    return "accessories"


# Use the shop's series and ecosystem tags, with model prefixes for legacy listings.
# More specific families precede broader ones such as Core and Stamp.
FAMILY_RULES = (
    ("chain", r"FOR-CHAIN", r"Chain[ -]"),
    ("stackchan", r"STACKCHAN", r"(?:M5)?StackChan\b"),
    ("cardputer", r"CARDPUTER|FOR-CARDPUTER", r"Cardputer(?:Zero)?\b"),
    ("tab5", r"FOR-TAB5", r"Tab5\b"),
    ("paper", r"E-PAPER", r"(?:M5)?Paper(?:\b|S3|Color|Mono|DIY)|CoreInk\b"),
    ("stamplc", r"FOR-STAMPLC", r"StamPLC\b"),
    ("ai", r"AI-PC|AI-DEV-BOARD|AI-ACCELERATOR-CARD", r"AI Pyramid\b|LLM[\s‑-]?(?:630|8850)\b"),
    ("atom", r"ATOM|ATOMIC-BASE", r"(?:M5)?Atom(?:ic\b|S3|U\b|[\s-])|Tail\b"),
    ("stick", r"STICK|FOR-STICK|HAT", r"(?:M5)?Stick[CTSUV0-9-]|Hat\b"),
    ("stamp", r"STAMP|FOR-STAMP", r"(?:M5)?Stamp[\s-]|StampFly\b|Capsule\b|DinMeter\b|Air Quality\b|VAMeter\b|Dial\b"),
    ("core", r"CORE", r"Core(?:\b|2|S3|MP135|Matrix)|(?:M5)?(?:Basic|Gray|Fire|M5GO|Tough|CM4Stack)\b"),
)


def family_for(product, name, category):
    kind = product["product_type"].upper()
    tags = [tag.upper() for tag in product["tags"]]
    if kind != "CORE" or not {"CONTROLLERS-OTHERS", "SMART-HOME"}.intersection(tags):
        tags.append(kind)
    title = re.sub(r"^\[EOL\]\s*|^M5Stack\s+", "", product["title"], flags=re.I)
    if category in ("accessories", "modules") and re.search(r"\bfor Cardputer\b", title, re.I):
        return "cardputer"
    for family, tag_pattern, name_pattern in FAMILY_RULES:
        if any(re.match(rf"(?:{tag_pattern})(?:-|$)", tag) for tag in tags) or any(
            re.match(name_pattern, model, re.I) for model in (name, title)
        ):
            return family
    if category == "units" or any(re.match(r"(?:Unit\b|(?:IO|HMI) Unit Kit|Environment Units Pack Kit)", model, re.I) for model in (name, title)):
        return "unit"
    if kind in ("MODULE", "BASE") or any(tag in ("MODULE", "MODULE-13-2", "BASE", "FACES") for tag in tags):
        return "stack"
    return "other"


# Patterns match the official feature index, plus selected primary specification rows.
FEATURES = {
    "触摸屏": r"touch\s*(?:screen|panel|IPS|LCD)|(?:capacitive|multi)[ -]touch",
    "键盘": r"keyboard", "电子墨水屏": r"e[ -]?(?:ink|paper)", "LCD": r"LCD", "OLED": r"(?:AM)?OLED",
    "Wi-Fi": r"wi[ -]?fi", "蓝牙": r"bluetooth|BLE", "LoRaWAN": r"LoRaWAN", "LoRa": r"LoRa",
    "以太网": r"ethernet", "Zigbee": r"zigbee", "Thread": r"thread", "NFC": r"NFC",
    "摄像头": r"camera", "运动传感器": r"IMU|gyroscope|accelerometer",
    "温度": r"temperature", "湿度": r"humidity", "气压": r"(?:air |barometric |atmospheric )?pressure",
    "光照": r"ambient light|light intensity|illuminance", "磁力计": r"magnetometer",
    "距离": r"distance|time[ -]of[ -]flight|ToF", "空气质量": r"air quality|TVOC|CO2|PM2\.5",
    "指纹": r"fingerprint", "电流检测": r"current monitor|current sensor|current detection",
    "麦克风": r"microphones?", "扬声器": r"speakers?", "旋钮": r"rotary encoder|rotary knob",
    "按键": r"buttons?", "RGB LED": r"RGB LEDs?", "GPS": r"GPS|GNSS", "RS485": r"RS[ -]?485",
    "CAN": r"CAN(?:[ -]Bus)?", "I²C": r"I[2²]C", "SPI": r"SPI", "UART": r"UART",
    "USB-C": r"USB[ -]?(?:type[ -]?)?C|type[ -]C", "Grove": r"Grove", "HDMI": r"HDMI",
    "microSD": r"micro[ -]?SD|TF[ -]Card", "RTC": r"RTC|real[ -]time clock",
    "电池": r"(?:lithium )?battery", "继电器": r"relay", "电机驱动": r"(?:DC|BLDC|stepper) motor|motor driver",
    "舵机": r"servo", "摇杆": r"joystick", "蜂鸣器": r"buzzer", "红外": r"IR (?:transmitter|receiver)|infrared",
    "RS232": r"RS[ -]?232", "原型扩展": r"proto(?:type|typing)?", "导轨安装": r"DIN rail",
    "称重": r"weight (?:sensor|measurement)|load cell|digital scale", "散热": r"heat[ -]?sink|cooling fan|fan module",
    "FPGA": r"FPGA", "I²S": r"I[2²]S", "GPIO": r"GPIO", "LTE": r"LTE",
    "ADC": r"ADC", "DAC": r"DAC", "电位器": r"potentiometer", "USB Host": r"USB host",
    "视频输出": r"composite video|RCA", "蜂窝通信": r"LTE|GSM|GPRS",
    "人体感应": r"PIR", "热成像": r"thermal imag(?:ing|er)|thermal camera", "限位开关": r"limit switch",
    "土壤湿度": r"soil moisture", "电源转换": r"AC[/-]DC|DC[/-]DC", "无线射频": r"RF433[TR]?|433MHz",
    "螺纹固定": r"nuts?|screws?", "可穿戴": r"watch (?:strap|accessor(?:y|ies)|dev(?:elopment)? kit)|headbands?",
    "维修配件": r"repair kit", "结构配件": r"alumin(?:i)?um extrusions?|panel frame|mounting bracket",
    "线缆": r"cables?", "连接器": r"connectors?", "AI 加速": r"AI accelerator|LLM accelerat(?:or|ion)",
    "PoE": r"PoE", "RFID": r"RFID", "NB-IoT": r"NB[ -]IoT", "PWM": r"PWM",
}
PATTERNS = [(label, re.compile(r"(?<![\w])(?:" + expr + r")(?![\w])", re.I)) for label, expr in FEATURES.items()]
SPEC_FIELDS = re.compile(
    r"SoC|MCU|CPU|chipset|(?:main )?controller|(?:communication|wireless|peripheral|external|grove|usb|host)(?: (?:interface|protocol|method|connectivity|mode|port)s?)?"
    r"|(?:external )?(?:interfaces?|protocols?|storage)|(?:proximity )?sensor|display|(?:touch )?(?:IPS )?LCD(?: screen)?|camera|(?:mems )?microphones?|speakers?|battery(?: capacity)?"
    r"|(?:[369][ -]axis )?(?:imu|magnetometer)|rtc|buttons?|RGB LEDs?|USB|NFC|Wi-Fi|protocol support|audio codec|screen protocol|power method|keyboard|buzzer|IR|encoder|touch screen",
    re.I,
)
EXCLUSION = re.compile(r"\b(?:without|w/o|not included|excluded|unsupported|optional|compatible with)\b|不含|未配备|移除|选配", re.I)
SOC = re.compile(r"\bESP32(?:[- ]?(C61|C[2356]|S[23]|H2|P4))?", re.I)


def features_for(product, name, index_terms, specs):
    raw_title = re.sub(r"\[EOL\]", "", product["title"], flags=re.I)
    own_title = re.split(r"\s(?:for|without|w/o|excluding)\s|[(](?:excluding|without) ", raw_title, maxsplit=1, flags=re.I)[0]
    own_name = re.split(r"\s(?:for|without|w/o|excluding)\s", name, maxsplit=1, flags=re.I)[0]
    primary = [" ".join(product["tags"]), index_terms, own_title, own_name]
    for key, value in specs:
        if SPEC_FIELDS.fullmatch(key) and not EXCLUSION.search(value) and value.lower() not in ("-", "/", "n/a", "none", "no", "×", "❌"):
            primary.append(key + " " + value)
    terms = " | ".join(primary)
    socs = list(dict.fromkeys("ESP32" + ("-" + m[1].upper() if m[1] else "") for m in SOC.finditer(terms)))
    if len(socs) > 1 and "ESP32" in socs:
        socs.remove("ESP32")
    return socs + [name for name, pattern in PATTERNS if pattern.search(terms)]


ZH_KEYS = {
    "product size": "产品尺寸", "product weight": "产品重量", "net weight": "净重", "gross weight": "毛重",
    "package size": "包装尺寸", "package weight": "包装重量", "display": "显示屏", "resolution": "分辨率",
    "cpu": "处理器", "mcu": "微控制器", "soc": "主控芯片", "microphone": "麦克风", "speaker": "扬声器",
    "camera": "摄像头", "imu": "惯性传感器", "interface": "接口", "battery": "电池", "battery capacity": "电池容量",
    "communication": "通信方式", "communication interface": "通信接口", "sensor": "传感器",
    "input voltage": "输入电压", "output voltage": "输出电压", "operating temperature": "工作温度",
    "power supply": "供电", "material": "材质", "case material": "外壳材质", "antenna": "天线",
}


def convert(product, docs):
    sku = product["variants"][0]["sku"].strip()
    handle = product["handle"]
    doc_name, terms, docs_url = docs.get(handle, ("", "", ""))
    body = product.get("body_html") or ""
    description, spec_html = sections(body)
    paragraphs = [clean(p) for p in re.findall(r"<p\b[^>]*>(.*?)</p>", description, re.I | re.S)]
    intro = next((p for p in paragraphs if len(p) > 20 and not p.lower().startswith(("note:", "click ", "sku:"))), "")
    summary = re.split(r'(?<=[.!?])\s+(?=[A-Z])', intro, maxsplit=1)[0]
    if not summary:
        summary = product["title"]
    title = re.sub(r"^\[EOL\]\s*|^M5Stack\s+", "", product["title"], flags=re.I).strip()
    # The first bold name of a description is often the canonical short model name.
    lead = re.search(r'<p\b[^>]*>\s*(?:The\s+)?<strong\b[^>]*>([^<>]+)</strong>\s+(?:is|are)\b', description, re.I)
    name = doc_name or (clean(lead[1]) if lead and intro.removeprefix("The ").startswith(clean(lead[1])) and len(clean(lead[1])) <= 60 else title)
    if name == "Connector":
        name = title
    if not docs_url:
        match = re.search(r'href=["\'](https://docs\.m5stack\.com/(?:en|zh_CN)/(?:products/sku|core|unit|module|accessory|base|hat|atom|stamp)/[^"\'#?]+)', body, re.I)
        if match:
            docs_url = unescape(match[1]).replace("/en/", "/zh_CN/", 1)
    rows = spec_rows(spec_html)
    features = features_for(product, name, terms, rows)
    image = product["images"][0]["src"]
    if not image.startswith("https://") or not all((handle, name, sku)):
        raise ValueError("Invalid image, identifier, name or SKU for " + str(handle))
    keywords = " ".join(dict.fromkeys([product["title"], *(v["sku"] for v in product["variants"]), terms]))
    category = category_for(product, sku)
    record = dict(id=handle, sku=sku, name=name, category=category, family=family_for(product, name, category), image=image,
                  features=features, summary=STORE_SUMMARIES_ZH.get(sku, summary), specs=[[ZH_KEYS.get(k.lower(), k), v] for k, v in rows],
                  url=SHOP + "/products/" + handle, keywords=keywords.strip())
    if docs_url:
        record["docs"] = docs_url
    if "EOL" in product["tags"] or "[EOL]" in product["title"].upper():
        record["eol"] = True
    return record


def markdown_text(text):
    text = re.sub(r"!\[[^\]]*\]\([^)]*\)", "", text)
    text = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", text)
    return clean(text.replace("**", "").replace("`", "").replace("<br/>", "；").replace("<br>", "；"))


def short_chinese_intro(section):
    lines = [markdown_text(line) for line in section.splitlines()
             if line.strip() and not line.lstrip().startswith(("<", "#", "?>", "!>", "|", "-", "!["))]
    first = next((line for line in lines if re.search(r"[一-龥]", line)), "")
    sentence = re.split(r"[。！？]", first, maxsplit=1)[0].strip()
    if len(sentence) > 120:
        clauses = re.split(r"[，；]", sentence)
        selected = clauses[:1]
        for clause in clauses[1:]:
            if len("，".join(selected + [clause])) > 104:
                break
            selected.append(clause)
        sentence = "，".join(selected)
    return sentence.rstrip("。，；") + "。" if sentence else ""


def chinese_specs(section):
    rows = []
    for line in section.splitlines():
        if not line.strip().startswith("|"):
            if rows:
                break
            continue
        cells = [markdown_text(cell.strip()) for cell in line.strip().strip("|").split("|")]
        if len(cells) == 2 and all(cells) and not set(cells[0]) <= set(":- ") and cells[0] not in ("规格", "项目", "参数", "Specification"):
            rows.append(cells)
    return rows


def with_chinese_docs(record):
    url = record.get("docs")
    if not url:
        return record
    try:
        if "/products/sku/" in url:
            url = fetch(url, resolve=True)
        parsed = urlsplit(url)
        if parsed.hostname != "docs.m5stack.com" or not parsed.path.startswith("/zh_CN/") or "/products/sku/" in parsed.path:
            return record
        markdown = fetch(DOCS + parsed.path.rstrip("/") + ".md")
    except HTTPError as error:
        if error.code in (403, 404, 410):
            return record
        raise
    # A discontinued listing sometimes redirects to its successor or a family page.
    # Keep the original store specifications unless the official page names this SKU.
    sku = re.search(r'SKU\s*[:：]([^<\n]*)', markdown, re.I)
    if not sku or record["sku"].upper() not in re.findall(r"[A-Z0-9]+(?:[-_.][A-Z0-9]+)*", sku[1].upper()):
        return record
    record["docs"] = url
    parts = re.split(r"(?m)^## +([^\n]+)\s*$", markdown)
    sections = {title.strip(): text for title, text in zip(parts[1::2], parts[2::2])}
    intro = short_chinese_intro(sections.get("描述", sections.get("产品描述", "")))
    if intro:
        record["summary"] = intro
    specs = chinese_specs(sections.get("规格参数", sections.get("规格", "")))
    if specs:
        record["specs"] = specs
    # Only the product's own feature list contributes additional radios and interfaces.
    feature_lines = [line for line in sections.get("产品特性", "").splitlines()
                     if not re.search(r"可选|选配|兼容|外接|不(?:含|带|支持)|移除|相比|对比|去除", line)]
    if intro and not EXCLUSION.search(intro) and not re.search(r"移除|取消|不带|不支持|去除|选配|搭配|兼容|适配|外接|不含", intro):
        feature_lines.append(intro)
    raw = " ".join(feature_lines)
    groups = {"Wi-Fi": r"Wi-?Fi", "蓝牙": r"蓝牙|Bluetooth|\bBLE\b", "运动传感器": r"六轴姿态|陀螺仪",
              "触摸屏": r"(?:电容|多点|IPS)?触[摸控](?:屏|面板| ?IPS)", "LCD": r"\bLCD\b|IPS 屏",
              "扬声器": r"扬声器", "麦克风": r"麦克风", "摄像头": r"摄像头", "microSD": r"micro[ -]?SD|TF[- ]?Card",
              "USB-C": r"(?:USB[- ]*)?Type[- ]?C|USB[- ]?C\b", "以太网": r"以太网", "I²C": r"I[²2]C",
              "SPI": r"\bSPI\b", "UART": r"\bUART\b", "Grove": r"\bGrove\b",
              "CAN": r"\bCAN 总线", "旋钮": r"旋钮", "指纹": r"指纹识别", "土壤湿度": r"土壤湿度",
              "继电器": r"继电器", "光照": r"光照度|环境光照",
              "电流检测": r"电流检测|电流监测|电流测量", "气压": r"气压传感器", "湿度": r"温湿度传感器",
              "温度": r"温湿度传感器|温度传感器", "电机驱动": r"直流电机驱动", "红外": r"红外(?:发射|接收)"}
    for key, pattern in groups.items():
        if key not in record["features"] and re.search(pattern, raw, re.I):
            record["features"].append(key)
    return record


def shop_products():
    page = 1
    seen = set()
    while True:
        products = json.loads(fetch(f"{SHOP}/products.json?limit={PAGE_SIZE}&page={page}"))["products"]
        if not isinstance(products, list):
            raise ValueError(f"Unexpected product feed for page {page}")
        for product in products:
            handle = product["handle"]
            if handle in seen:
                raise ValueError("Store pages overlap; rerun the sync: " + handle)
            seen.add(handle)
            yield product
        if len(products) < PAGE_SIZE:
            break
        page += 1
    if not seen:
        raise ValueError("The shop returned an empty catalog.")


IMAGE_FIELDS = ("imageCrop", "imageClip", "displayImage")


def download_catalog():
    previous = {p["id"]: p for p in json.loads(DESTINATION.read_text(encoding="utf-8"))} if DESTINATION.exists() else {}
    docs = read_docs(fetch(DOCS + "/zh_CN/products"))
    release_dates = download_release_dates()
    records = []
    for product in shop_products():
        record = convert(product, docs)
        release_date = release_dates.get(record["sku"].upper())
        if release_date:
            record["releaseDate"] = release_date
        old = previous.get(record["id"], {})
        if old.get("image") == record["image"]:
            record.update({field: old[field] for field in IMAGE_FIELDS if field in old})
        records.append(record)
    with ThreadPoolExecutor(max_workers=6) as workers:
        return list(workers.map(with_chinese_docs, records))


def crop_catalog_images():
    from cover_crops import crop_fields, thumbnail_url

    records = json.loads(DESTINATION.read_text(encoding="utf-8"))
    store = {product["handle"]: product["images"] for product in shop_products()}
    featured = json.loads(DESTINATION.with_name("featured.json").read_text(encoding="utf-8"))
    local_covers = {item["sku"] for item in featured}
    overrides = json.loads(Path(__file__).with_name("cover-overrides.json").read_text(encoding="utf-8"))

    def refresh(record):
        images = store.get(record["id"])
        if record["sku"] in local_covers or not images or images[0]["src"] != record["image"]:
            return record
        override = overrides.get(record["id"], {})
        if override.get("source") != record["image"]:
            override = {}
        image = images[0]
        if "alternate" in override:
            alternative = next((item for item in images if item["src"] == override["alternate"]), None)
            if alternative is None:
                override = {}
            else:
                image = alternative
        source = image["src"]
        if urlsplit(source).hostname != "cdn.shopify.com":
            raise ValueError("Unexpected product image host: " + source)
        data = fetch(thumbnail_url(source), binary=True)
        fields = crop_fields(source, (image["width"], image["height"]), data, override)
        return {**{key: value for key, value in record.items() if key not in IMAGE_FIELDS}, **fields}

    with ThreadPoolExecutor(max_workers=8) as workers:
        return list(workers.map(refresh, records))


def save(records):
    DESTINATION.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile("w", dir=DESTINATION.parent, encoding="utf-8", delete=False) as out:
        temporary = Path(out.name)
        try:
            out.write("[\n")
            for n, record in enumerate(records):
                if n:
                    out.write(",\n")
                json.dump(record, out, ensure_ascii=False, separators=(",", ":"))
            out.write("\n]\n")
            out.flush()
            temporary.chmod(0o644)
            temporary.replace(DESTINATION)
        finally:
            temporary.unlink(missing_ok=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--crop-images", action="store_true", help="Refresh photo crop metadata for the current snapshot (requires Pillow).")
    mode.add_argument("--localize-specifications", action="store_true", help="Refresh verified official and contextual specification translations.")
    parser.add_argument("--docs-cache", type=Path, help="Reuse downloaded documentation when localizing specifications.")
    args = parser.parse_args()
    if args.localize_specifications:
        from spec_localization import download_documents, write_spec_translations

        records = json.loads(DESTINATION.read_text(encoding="utf-8"))
        with tempfile.TemporaryDirectory(prefix="m5stack-specs-") as temporary:
            cache = args.docs_cache or Path(temporary)
            download_documents(records, cache, fetch)
            write_spec_translations(records, cache, DESTINATION.parent, markdown_text)
        raise SystemExit(0)
    catalog = crop_catalog_images() if args.crop_images else download_catalog()
    save(catalog)
    if args.crop_images:
        print(f"{sum('imageCrop' in product for product in catalog)} photos with display crops.")
    else:
        print(f"{len(catalog)} products: {dict(Counter(p['category'] for p in catalog))}")

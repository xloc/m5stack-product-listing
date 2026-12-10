"""Import product-specific specification translations from M5Stack documentation."""

import hashlib
import json
import re
import unicodedata
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from difflib import SequenceMatcher
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlsplit, urlunsplit


LOCALES = ("en", "ja")
CATEGORIES = ("boards", "units", "modules", "kits", "accessories")
SPEC_HEADINGS = {
    "en": ("specifications", "specification", "product specifications", "specs"),
    "ja": ("仕様", "製品仕様", "規格", "スペック", "仕様パラメータ", "仕様・パラメータ"),
}
SKU = re.compile(r"\bSKU\s*[:：]\s*([^<\n]*)", re.IGNORECASE)
SKU_CODE = re.compile(r"[A-Z0-9]+(?:[-_.][A-Z0-9]+)*")
HAN = re.compile(r"[\u3400-\u9fff]")
NUMERIC = re.compile(r"[+\-±<>≤≥~]?(?:\d[\d,]*(?:\.\d+)?|\.\d+)(?:[-+]\d+)?")
IDENTIFIER = re.compile(r"(?<![a-z0-9])[a-z][a-z0-9]*(?:[-_./][a-z0-9]+)*", re.I)
MEASUREMENT_UNIT = re.compile(
    r"(?<=\d)\s*(GHz|MHz|kHz|Hz|mAh|[μµm]?[AVW]|[μµ]m|cm|km|mm|m|"
    r"ms|[μµ]s|s|kg|mg|g|dBm|dBi|Ω|°C|%|"
    r"GB|MB|KB|[GMk]?bps|bits?|fps|MP|lx|hPa)(?![A-Za-z])"
)


def localized_url(url, locale):
    parsed = urlsplit(url)
    if parsed.netloc != "docs.m5stack.com" or not parsed.path.startswith("/zh_CN/"):
        return None
    if parsed.path.startswith("/zh_CN/products/sku/"):
        return None
    path = parsed.path.removeprefix("/zh_CN").rstrip("/")
    return urlunsplit(("https", parsed.netloc, f"/{locale}{path}", "", ""))


def document_urls(products):
    return sorted({
        url for product in products if product.get("docs") and product["specs"]
        for locale in LOCALES if (url := localized_url(product["docs"], locale))
    })


def cache_path(cache, url):
    return cache / (hashlib.sha256(url.encode()).hexdigest() + ".md")


def download_documents(products, cache, fetch):
    cache.mkdir(parents=True, exist_ok=True)
    urls = document_urls(products)

    def download(url):
        path = cache_path(cache, url)
        if not path.exists():
            try:
                text = fetch(url + ".md")
            except HTTPError as error:
                if error.code not in (403, 404, 410):
                    raise
                text = ""
            path.write_text(text, encoding="utf-8")

    with ThreadPoolExecutor(max_workers=6) as workers:
        for count, _ in enumerate(workers.map(download, urls), 1):
            if count % 100 == 0 or count == len(urls):
                print(f"{count}/{len(urls)} localized documentation pages checked", flush=True)


def spec_table_rows(section, markdown_text):
    table = []
    for line in section.splitlines():
        if line.strip().startswith("|"):
            cells = re.split(r"(?<!\\)\|", line.strip().strip("|"))
            table.append([markdown_text(re.sub(r"<(?=[\s=+\-\d])", "&lt;", cell.strip()))
                          for cell in cells])
        elif table:
            break
    if len(table) < 3 or not all(re.fullmatch(r"[: -]+", cell) for cell in table[1]):
        return []
    return [row for row in table[2:] if len(row) == 2 and all(row)]


def read_document(markdown, sku, locale, markdown_text):
    sku_line = SKU.search(markdown)
    if not sku_line or sku.upper() not in SKU_CODE.findall(sku_line[1].upper()):
        return []
    parts = re.split(r"(?m)^## +([^\n]+)\s*$", markdown)
    for title, content in zip(parts[1::2], parts[2::2]):
        if title.strip().lower() in SPEC_HEADINGS[locale]:
            return spec_table_rows(content, markdown_text)
    return []


def canonical(text):
    return re.sub(r"\s+", "", unicodedata.normalize("NFKC", text)).casefold()


def technical_signature(text):
    """Compare models, signed numbers and units before accepting a different value."""
    text = unicodedata.normalize("NFKC", text).translate(str.maketrans("−–～", "-~~"))
    text = re.sub(r"(?<=[+\-±<>≤≥])\s+(?=\d)", "", text)
    # Numeric comparisons are order-independent because clauses may move in translation.
    numbers = Counter(token.replace(",", "") for token in NUMERIC.findall(text))
    identifiers = Counter(token.casefold() for token in IDENTIFIER.findall(text)
                          if any(char.isdigit() for char in token))
    units = Counter(MEASUREMENT_UNIT.findall(text))
    return numbers, identifiers, units


def match_rows(source, target, aliases):
    """Find matching rows without assuming translated tables always share row order."""
    source_keys = [canonical(value) for _, value in source]
    target_keys = [canonical(value) for _, value in target]
    unique_source, unique_target = Counter(source_keys), Counter(target_keys)
    # Shared values anchor the same spec table only when they uniquely identify a row.
    anchors = {}
    for block in SequenceMatcher(None, source_keys, target_keys, autojunk=False).get_matching_blocks():
        for offset in range(block.size):
            i, j = block.a + offset, block.b + offset
            key = source_keys[i]
            if unique_source[key] == unique_target[key] == 1 and re.search(r"[a-z0-9]", key):
                anchors[i] = j
    matches = {}
    target_labels = [canonical(label) for label, _ in target]
    for i, (name, value) in enumerate(source):
        names = {canonical(label) for label in aliases(name) if label}
        candidates = [j for j, label in enumerate(target_labels) if label in names]
        if len(candidates) == 1:
            j = candidates[0]
            if (source_keys[i] == target_keys[j]
                    or technical_signature(value) == technical_signature(target[j][1])):
                matches[i] = j
    if len(anchors) >= 2:
        matches.update({i: j for i, j in anchors.items() if i not in matches})
        boundaries = [(-1, -1), *anchors.items(), (len(source), len(target))]
        for (i, j), (next_i, next_j) in zip(boundaries, boundaries[1:]):
            if next_i - i != next_j - j:
                continue
            source_signatures = [technical_signature(value) for _, value in source[i + 1:next_i]]
            target_signatures = [technical_signature(value) for _, value in target[j + 1:next_j]]
            for offset, signature in enumerate(source_signatures):
                if (any(signature) and signature == target_signatures[offset]
                        and source_signatures.count(signature) == target_signatures.count(signature) == 1):
                    matches.setdefault(i + 1 + offset, j + 1 + offset)
    # Competing source rows indicate an ambiguous match.
    used = Counter(matches.values())
    return {i: j for i, j in matches.items() if used[j] == 1}


def choose_rows(source, target, aliases, locale):
    rows = []
    for i, j in sorted(match_rows(source, target, aliases).items()):
        label, value = source[i]
        official_label, official_value = target[j]
        label_signature = technical_signature(label)
        if ((locale == "en" and HAN.search(official_label))
                or (any(label_signature) and label_signature != technical_signature(official_label))):
            official_label = None
        if not HAN.search(value) or technical_signature(value) != technical_signature(official_value):
            official_value = None
        elif locale == "en" and HAN.search(official_value):
            official_value = None
        if ((official_label and official_label != label)
                or (official_value and official_value != value)):
            rows.append([label, value, official_label, official_value])
    return rows


def build_official_sources(products, cache, terms, translations_by_locale, markdown_text):
    for column, locale in enumerate(LOCALES):
        records = {}
        machine_labels = translations_by_locale[locale]["labels"]

        def aliases(label):
            return [label, machine_labels.get(label), *(
                terms[group].get(label, [None, None])[column]
                for group in ("specifications", "features")
            )]

        for product in products:
            source = product["specs"]
            url = localized_url(product.get("docs", ""), locale)
            if not source or not url:
                continue
            path = cache_path(cache, url)
            if not path.exists():
                continue
            target = read_document(path.read_text(encoding="utf-8"), product["sku"], locale, markdown_text)
            if not target:
                continue
            rows = choose_rows(source, target, aliases, locale)
            if rows:
                records[product["id"]] = {"source": url, "rows": rows}
        yield locale, records


def product_context(product, optical_terms):
    name = product["name"]
    labels = {label for label, _ in product["specs"]}
    if (re.search(r"\bcamera\b|\blens\b|\bcam\d+|摄像头|镜头|相机", name, re.I)
            or len(labels.intersection(optical_terms)) >= 2):
        return "optics"
    return product["category"]


def translate_structured_value(value, vocabulary):
    clauses = re.split(r"[；;]", value)
    if len(clauses) < 2:
        return None
    translated = []
    for clause in clauses:
        clause = clause.strip()
        if not HAN.search(clause):
            translated.append(clause)
            continue
        match = re.fullmatch(r"([^\x00-\x7f]+?)(?:\s+|[:：]\s*)(.*)", clause)
        if not match or match[1] not in vocabulary or not match[2] or HAN.search(match[2]):
            return None
        translated.append(f"{vocabulary[match[1]]}: {match[2]}")
    result = "; ".join(translated)
    if result != value and technical_signature(result) == technical_signature(value):
        return result
    return None


def add_contextual_translations(products, records, terms, glossary, column):
    scopes = {
        product["id"]: product_context(product, glossary["optics"]["terms"]) for product in products
    }
    labels = defaultdict(lambda: defaultdict(set))
    values = defaultdict(lambda: defaultdict(set))
    for product_id, record in records.items():
        scope = scopes[product_id]
        for label, value, translated_label, translated_value in record["rows"]:
            if HAN.search(label) and translated_label:
                labels[(scope, label)][translated_label].add(record["source"])
            if translated_value:
                values[(scope, label, value)][translated_value].add(record["source"])

    for product in products:
        product_id = product["id"]
        scope = scopes[product_id]
        reviewed = {key: translations[column]
                    for key, translations in glossary.get(scope, {}).get("terms", {}).items()}
        record = records.get(product_id)
        official = {(label, value): (target_label, target_value)
                    for label, value, target_label, target_value in (record["rows"] if record else [])}
        contextual = []

        for label, value in product["specs"]:
            target_label, target_value = official.get((label, value), (None, None))
            candidate_label = reviewed.get(label)
            if candidate_label is None and not any(label in terms[group] for group in terms):
                candidate_label = consensus(labels.get((scope, label), {}))
            candidate_value = None
            if not target_value:
                candidate_value = (consensus(values.get((scope, label, value), {}))
                                   or translate_structured_value(value, reviewed))
            signature = technical_signature(label)
            if (target_label or candidate_label == label
                    or (candidate_label and any(signature) and signature != technical_signature(candidate_label))):
                candidate_label = None
            if candidate_label or candidate_value:
                contextual.append([label, value, candidate_label, candidate_value])

        if contextual:
            records.setdefault(product_id, {})["contextualRows"] = contextual


def consensus(variants):
    if len(variants) == 1:
        translation, sources = next(iter(variants.items()))
        if len(sources) >= 2:
            return translation
    return None


def write_spec_translations(products, cache, data_dir, markdown_text):
    root = data_dir / "catalog-locales"
    automatic = {locale: json.loads((root / "automatic-specifications" / f"{locale}.json").read_text())
                 for locale in LOCALES}
    terms = json.loads((data_dir / "catalog-terms.json").read_text())
    glossary = json.loads(Path(__file__).with_name("spec-glossary.json").read_text())
    if any(not cache_path(cache, url).exists() for url in document_urls(products)):
        raise ValueError("Finish downloading localized documents before generating the snapshot.")
    destination = root / "specification-overrides"
    categories = {product["id"]: product["category"] for product in products}

    for column, (locale, records) in enumerate(build_official_sources(products, cache, terms, automatic, markdown_text)):
        add_contextual_translations(products, records, terms, glossary, column)
        locale_dir = destination / locale
        locale_dir.mkdir(parents=True, exist_ok=True)
        for category in CATEGORIES:
            subset = {product: record for product, record in records.items()
                      if categories[product] == category}
            (locale_dir / f"{category}.json").write_text(
                json.dumps(subset, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
                encoding="utf-8",
            )
        official = sum(len(record.get("rows", [])) for record in records.values())
        contextual = sum(len(record.get("contextualRows", [])) for record in records.values())
        print(f"{locale}: {official} official rows and {contextual} contextual fallbacks")

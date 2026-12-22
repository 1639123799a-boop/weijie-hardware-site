from pathlib import Path
import re
from html.parser import HTMLParser
from lxml import html

ROOT = Path(__file__).resolve().parents[1]
source = (ROOT / "index.html").read_text(encoding="utf-8")
doc = html.fromstring(source)
errors = []
warnings = []


class AttributeAudit(HTMLParser):
    def __init__(self):
        super().__init__()
        self.duplicates = []

    def handle_starttag(self, tag, attrs):
        names = [name for name, _ in attrs]
        repeated = sorted({name for name in names if names.count(name) > 1})
        if repeated:
            self.duplicates.append((tag, repeated))


attr_audit = AttributeAudit()
attr_audit.feed(source)
for tag, repeated in attr_audit.duplicates:
    errors.append(f"duplicate attribute on <{tag}>: {', '.join(repeated)}")

ids = doc.xpath("//@id")
for item in sorted(set(ids)):
    if ids.count(item) > 1:
        errors.append(f"duplicate id: {item}")

for img in doc.xpath("//img"):
    if "alt" not in img.attrib or not img.attrib["alt"].strip():
        errors.append(f"image missing alt: {img.get('src')}")
    src = img.get("src", "")
    if src and not src.startswith(("http", "data:")) and not (ROOT / src).exists():
        errors.append(f"missing image: {src}")

for element in doc.xpath("//*[@src or @href]"):
    for attr in ("src", "href"):
        value = element.get(attr)
        if not value or value.startswith(("#", "http", "mailto:", "tel:", "data:", "javascript:")):
            continue
        if not (ROOT / value).exists():
            errors.append(f"missing {attr}: {value}")

for attr in ("aria-labelledby", "aria-describedby", "aria-controls"):
    for element in doc.xpath(f"//*[@{attr}]"):
        for ref in element.get(attr).split():
            if ref not in ids:
                errors.append(f"missing {attr} target: {ref}")

for label in doc.xpath("//label[@for]"):
    if label.get("for") not in ids and not label.get("for").startswith("product-"):
        errors.append(f"label for missing control: {label.get('for')}")

filters = set(doc.xpath("//*[@data-filter]/@data-filter")) - {"all"}
cats = set(doc.xpath("//*[@data-category]/@data-category"))
for missing in filters - cats:
    errors.append(f"filter has no products: {missing}")

# Local CSS url(...) references.
for css in [ROOT / "assets/css/style.css", ROOT / "assets/fonts/noto-sans-sc.css"]:
    text = css.read_text(encoding="utf-8")
    for url in re.findall(r"url\(['\"]?([^'\")]+)['\"]?\)", text):
        if url.startswith(("data:", "http", "#")):
            continue
        clean = url.split("#")[0].split("?")[0]
        if not (css.parent / clean).resolve().exists():
            errors.append(f"missing CSS asset in {css.name}: {url}")

# Basic content checks.
if "东莞市伟杰五金配件厂" not in source:
    errors.append("company name missing")
for text in ("待补充",):
    if text not in source:
        warnings.append(f"placeholder marker not present in initial HTML: {text}")

print(f"IDs: {len(ids)} | Images: {len(doc.xpath('//img'))} | Links: {len(doc.xpath('//a'))} | Buttons: {len(doc.xpath('//button'))}")
if warnings:
    print("WARNINGS")
    for warning in warnings:
        print(" -", warning)
if errors:
    print("ERRORS")
    for error in errors:
        print(" -", error)
    raise SystemExit(1)
print("HTML integrity: OK")

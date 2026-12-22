"""Build the clean delivery archive (dev caches and review artifacts excluded)."""
from pathlib import Path
import zipfile

ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT.parent / "weijie-hardware-site.zip"
EXCLUDE_DIRS = {"_review", "_deps", "_fontpkg", "_fonts", "__pycache__", ".git", "node_modules"}
EXCLUDE_FILES = {
    "contact_sheet.py", "test_cutout.py", "cdp_check.js", "cdp_probe.js", "cdp_shot.js",
    "make_zip.py", ".DS_Store", "Thumbs.db",
}

files = []
for path in sorted(ROOT.rglob("*")):
    if not path.is_file():
        continue
    relative = path.relative_to(ROOT)
    if any(part in EXCLUDE_DIRS for part in relative.parts):
        continue
    if path.name in EXCLUDE_FILES or path.suffix in {".pyc", ".log"}:
        continue
    files.append(path)

with zipfile.ZipFile(TARGET, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
    for path in files:
        archive.write(path, Path(ROOT.name) / path.relative_to(ROOT))

with zipfile.ZipFile(TARGET) as archive:
    bad = archive.testzip()
    names = archive.namelist()
print("ZIP", TARGET, f"{TARGET.stat().st_size / 1024 / 1024:.2f} MB", "files", len(names), "testzip", bad)
print("TOP LEVEL", sorted({name.split("/")[1] for name in names if len(name.split("/")) > 1}))
print("SAMPLE", names[:8])

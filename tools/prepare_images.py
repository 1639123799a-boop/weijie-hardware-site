"""Prepare product photography for the Weijie website.

The factory photos carry a camera date stamp in the lower-left corner.
Every deliverable crop is taken above that stamp. Originals are never modified.
"""
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "assets/images/source"
OUT = ROOT / "assets/images/products"
OUT.mkdir(parents=True, exist_ok=True)

# Crop windows (left, top, right, bottom) in the 1280 x 1706 source photo.
CROPS = {
    "p01": ((0, 160, 1280, 1270), 1180, 84),
    "p02": ((130, 90, 1100, 1360), 920, 85),
    "p03": ((300, 470, 980, 1130), 680, 87),
    "p04": ((300, 310, 880, 1050), 580, 87),
    "p05": ((60, 350, 1180, 1220), 1100, 85),
    "p06": ((100, 340, 1160, 1300), 1060, 86),
}


def fit_width(im: Image.Image, max_width: int) -> Image.Image:
    if im.width <= max_width:
        return im
    ratio = max_width / im.width
    return im.resize((max_width, round(im.height * ratio)), Image.Resampling.LANCZOS)


for key, (box, max_width, quality) in CROPS.items():
    matches = sorted(SRC.glob(f"{int(key[-2:]):02d}*.jpg"))
    if not matches:
        raise FileNotFoundError(f"No source photo for {key}")
    src = Image.open(matches[0]).convert("RGB")
    processed = fit_width(src.crop(box), max_width)
    processed = ImageEnhance.Contrast(processed).enhance(1.03)
    processed = ImageEnhance.Color(processed).enhance(0.96)
    processed.save(OUT / f"{key}.jpg", quality=quality, optimize=True, progressive=True)
    print(f"{key}.jpg", processed.size, (OUT / f"{key}.jpg").stat().st_size)

# Isolate the black hinge from photo 06 for the hero composition.
hinge_src = Image.open(sorted(SRC.glob("06*.jpg"))[0]).convert("RGB")
crop = hinge_src.crop((110, 360, 1150, 1290))
arr = np.asarray(crop).astype(np.float32)
r, b = arr[..., 0], arr[..., 2]
mx, mn = arr.max(axis=2), arr.min(axis=2)
v = mx / 255.0
sat = (mx - mn) / np.maximum(mx, 1)
warm = r - b
mask = (((warm < 22) & (v < 0.60)) | ((sat < 0.22) & (v < 0.62) & (warm < 18))) & (v < 0.72)
h, w = mask.shape
seen = np.zeros((h, w), dtype=bool)
keep = np.zeros((h, w), dtype=bool)
for y in range(h):
    for x in range(w):
        if not mask[y, x] or seen[y, x]:
            continue
        q = deque([(y, x)])
        seen[y, x] = True
        comp = []
        while q:
            cy, cx = q.popleft()
            comp.append((cy, cx))
            for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True
                    q.append((ny, nx))
        if len(comp) > 2500:
            ys, xs = zip(*comp)
            keep[ys, xs] = True

mask_im = Image.fromarray((keep * 255).astype("uint8"))
mask_im = mask_im.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.6))
rgba = ImageEnhance.Brightness(crop.convert("RGBA")).enhance(1.12)
rgba = ImageEnhance.Contrast(rgba).enhance(1.06)
rgba.putalpha(mask_im)
rgba = rgba.crop(rgba.getbbox())
rgba = fit_width(rgba, 760)
rgba.save(OUT / "hero-hinge.png", optimize=True)
print("hero-hinge.png", rgba.size, (OUT / "hero-hinge.png").stat().st_size)

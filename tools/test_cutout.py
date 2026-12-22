from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
src = sorted((ROOT / "assets/images/source").glob("06*.jpg"))[0]
im = Image.open(src).convert("RGB")
crop_box = (110, 360, 1150, 1290)
crop = im.crop(crop_box)
arr = np.asarray(crop).astype(np.float32)
r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
v = arr.max(axis=2) / 255.0
warm = r - b
# Black coated hinge: neutral/cool and dark; include bright specular edges via low saturation.
mx = arr.max(axis=2)
mn = arr.min(axis=2)
sat = (mx - mn) / np.maximum(mx, 1)
mask = (((warm < 22) & (v < 0.60)) | ((sat < 0.22) & (v < 0.62) & (warm < 18))) & (v < 0.72)
# remove tiny specks; keep substantial connected components, selecting everything large.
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
mask_im = Image.fromarray((keep * 255).astype("uint8")).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(0.7))
rgba = crop.convert("RGBA")
rgba.putalpha(mask_im)
out = ROOT / "_review"
rgba.save(out / "hinge-cutout.png")
# preview on dark/orange
bg = Image.new("RGB", crop.size, (10, 12, 14))
bg.paste(rgba, (0, 0), rgba)
bg.thumbnail((900, 900))
bg.save(out / "hinge-cutout-preview.jpg", quality=90)
print(crop.size, int(keep.sum()))

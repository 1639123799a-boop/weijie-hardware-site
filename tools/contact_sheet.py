from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
files = sorted((ROOT / "assets/images/source").glob("*.jpg"))
w, h = 400, 420
sheet = Image.new("RGB", (w * 3, h * 2), (20, 22, 24))
draw = ImageDraw.Draw(sheet)
for i, path in enumerate(files):
    im = Image.open(path).convert("RGB")
    im = im.crop((0, 120, 1280, 1480)).resize((w - 16, int((w - 16) * 1360 / 1280)))
    im.thumbnail((w - 16, h - 40))
    x = (i % 3) * w + (w - im.width) // 2
    y = (i // 3) * h + 20
    sheet.paste(im, (x, y))
    draw.text(((i % 3) * w + 14, (i // 3) * h + 7), f"P0{i + 1}", fill=(255, 92, 31))
out = ROOT / "_review"
out.mkdir(exist_ok=True)
sheet.save(out / "contact-sheet.jpg", quality=90)
print(sheet.size)

"""Assemble the final preview images from the browser-audit screenshots."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
REVIEW = ROOT / "_review"
OUT = ROOT / "preview"
OUT.mkdir(exist_ok=True)

for source, name in [
    ("desktop-hero.png", "desktop-home.jpg"),
    ("desktop-full.jpg", "desktop-full.jpg"),
    ("mobile-hero.png", "mobile-home.jpg"),
    ("mobile-full.jpg", "mobile-full.jpg"),
    ("desktop-lightbox.png", "product-detail.jpg"),
    ("mobile-menu.png", "mobile-menu.jpg"),
    ("desktop-contact.png", "contact-form.jpg"),
    ("desktop-rfq-result.png", "email-result.jpg"),
    ("mobile-contact.png", "mobile-contact.jpg"),
    ("mobile-rfq-result.png", "mobile-email-result.jpg"),
]:
    path = REVIEW / source
    if not path.exists():
        print("missing", source)
        continue
    image = Image.open(path).convert("RGB")
    if name.endswith(".jpg") and source.endswith(".png"):
        image.save(OUT / name, quality=88, optimize=True, progressive=True)
    else:
        image.save(OUT / name, quality=85, optimize=True, progressive=True)
    print(name, image.size, (OUT / name).stat().st_size)

# One overview image: desktop + mobile side by side on a graphite board.
desktop = Image.open(REVIEW / "desktop-hero.png").convert("RGB")
mobile = Image.open(REVIEW / "mobile-hero.png").convert("RGB")
W, H = 1920, 1160
board = Image.new("RGB", (W, H), (10, 14, 17))
d = ImageDraw.Draw(board)

font_path = "C:/Windows/Fonts/HarmonyOS_Sans_SC_Bold.ttf"
if not Path(font_path).exists():
    font_path = "C:/Windows/Fonts/msyhbd.ttc"
regular_path = "C:/Windows/Fonts/HarmonyOS_Sans_SC_Regular.ttf"
if not Path(regular_path).exists():
    regular_path = "C:/Windows/Fonts/msyh.ttc"
mono_path = "C:/Windows/Fonts/consola.ttf"

d.text((48, 31), "伟杰五金官网", font=ImageFont.truetype(font_path, 34), fill=(240, 243, 243))
d.text((298, 44), "首版视觉预览  /  WEIJIE HARDWARE FACTORY", font=ImageFont.truetype(regular_path, 17), fill=(139, 154, 163))
d.text((W - 48, 45), "东莞 · 非标定制五金制造", font=ImageFont.truetype(regular_path, 16), fill=(255, 109, 56), anchor="ra")
d.line((48, 92, W - 48, 92), fill=(38, 48, 56), width=1)

d.text((48, 107), "DESKTOP  /  1440 × 1000", font=ImageFont.truetype(mono_path, 13), fill=(130, 148, 158))
d.text((1470, 107), "MOBILE  /  390 × 844", font=ImageFont.truetype(mono_path, 13), fill=(130, 148, 158))

# Frames.
desk = desktop.resize((1390, 965), Image.Resampling.LANCZOS)
mob = mobile.resize((400, 866), Image.Resampling.LANCZOS)
board.paste(desk, (48, 136))
board.paste(mob, (1472, 136))
d.rectangle((47, 135, 48 + 1390, 136 + 965), outline=(44, 57, 66), width=1)
d.rectangle((1471, 135, 1472 + 400, 136 + 866), outline=(44, 57, 66), width=1)
d.rectangle((48, 136, 48 + 4, 136 + 78), fill=(255, 90, 31))
d.rectangle((1472, 136, 1472 + 400, 136 + 4), fill=(255, 90, 31))

board.save(OUT / "overview.jpg", quality=89, optimize=True, progressive=True)
print("overview.jpg", board.size, (OUT / "overview.jpg").stat().st_size)

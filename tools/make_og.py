"""Create a 1200 x 630 social-share cover from the factory's own product photos."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets/images/og-cover.jpg"
W, H = 1200, 630
INK = (8, 11, 13)
WHITE = (242, 244, 242)
MUTED = (166, 180, 188)
ORANGE = (255, 90, 31)

FONT_CN_BOLD = "C:/Windows/Fonts/HarmonyOS_Sans_SC_Bold.ttf"
if not Path(FONT_CN_BOLD).exists():
    FONT_CN_BOLD = "C:/Windows/Fonts/msyhbd.ttc"
FONT_CN = "C:/Windows/Fonts/HarmonyOS_Sans_SC_Regular.ttf"
if not Path(FONT_CN).exists():
    FONT_CN = "C:/Windows/Fonts/msyh.ttc"
FONT_EN = "C:/Windows/Fonts/bahnschrift.ttf"
if not Path(FONT_EN).exists():
    FONT_EN = "C:/Windows/Fonts/arialbd.ttf"


def font(path, size):
    return ImageFont.truetype(path, size)


base = Image.new("RGBA", (W, H), INK + (255,))

# Soft industrial heat in the right half: a smooth, edge-safe radial falloff.
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
wide = np.clip(1 - np.sqrt(((xx - 990) / 465) ** 2 + ((yy - 300) / 390) ** 2), 0, 1) ** 2.0 * 0.5
hot = np.clip(1 - np.sqrt(((xx - 895) / 235) ** 2 + ((yy - 388) / 265) ** 2), 0, 1) ** 2.0 * 0.38
alpha = 1 - (1 - wide) * (1 - hot)
arr = np.asarray(base.convert("RGB")).astype(np.float32)
arr = arr * (1 - alpha[..., None]) + np.array(ORANGE, dtype=np.float32) * alpha[..., None]
base = Image.fromarray(np.clip(arr, 0, 255).astype("uint8")).convert("RGBA")

# Engineering grid.
grid = Image.new("RGBA", (W, H), (0, 0, 0, 0))
gdr = ImageDraw.Draw(grid)
for x in range(0, W, 60):
    gdr.line((x, 0, x, H), fill=(255, 255, 255, 12), width=1)
for y in range(0, H, 60):
    gdr.line((0, y, W, y), fill=(255, 255, 255, 12), width=1)
base = Image.alpha_composite(base, grid)

# ----------------------------- product collage -----------------------------
canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))

# p02 photo in a dark viewfinder frame.
card = Image.new("RGBA", (316, 402), (18, 24, 28, 255))
cd = ImageDraw.Draw(card)
cd.rectangle((0, 0, 315, 401), outline=(90, 108, 118, 255), width=1)
photo = Image.open(ROOT / "assets/images/products/p02.jpg").convert("RGB")
photo = photo.resize((296, 338), Image.Resampling.LANCZOS)
photo = ImageEnhance.Color(photo).enhance(0.72)
photo = ImageEnhance.Contrast(photo).enhance(1.12)
photo = ImageEnhance.Brightness(photo).enhance(0.82)
card.paste(photo, (10, 40))
cd.rectangle((10, 40, 305, 377), outline=(255, 255, 255, 35), width=1)
cd.text((13, 15), "ARCHIVE / P.02", font=font(FONT_EN, 12), fill=(184, 196, 203, 255))
cd.text((305, 15), "工厂实拍", font=font(FONT_CN, 12), fill=(212, 220, 224, 255), anchor="ra")
# caption shade
shade = Image.new("RGBA", (316, 110), (0, 0, 0, 0))
for i in range(110):
    alpha = int(210 * (i / 109) ** 1.4)
    ImageDraw.Draw(shade).line((0, i, 316, i), fill=(6, 9, 11, alpha))
card.alpha_composite(shade, (0, 292))

card_rot = card.rotate(3.2, expand=True, resample=Image.Resampling.BICUBIC)
card_shadow = Image.new("RGBA", card_rot.size, (0, 0, 0, 0))
card_shadow.paste((0, 0, 0, 150), (0, 0), card_rot.getchannel("A"))
card_shadow = card_shadow.filter(ImageFilter.GaussianBlur(18))
card_pos = (808, 94)
canvas.alpha_composite(card_shadow, (card_pos[0] + 8, card_pos[1] + 24))
canvas.alpha_composite(card_rot, card_pos)

# Isolated hinge cutout overlapping the photo.
hinge = Image.open(ROOT / "assets/images/products/hero-hinge.png").convert("RGBA")
hinge = hinge.resize((382, int(hinge.height * 382 / hinge.width)), Image.Resampling.LANCZOS)
rgb = hinge.convert("RGB")
rgb = ImageEnhance.Brightness(rgb).enhance(1.16)
rgb = ImageEnhance.Contrast(rgb).enhance(1.08)
hinge = rgb.convert("RGBA")
hinge.putalpha(Image.open(ROOT / "assets/images/products/hero-hinge.png").convert("RGBA").resize(hinge.size, Image.Resampling.LANCZOS).getchannel("A"))
hinge_rot = hinge.rotate(-8, expand=True, resample=Image.Resampling.BICUBIC)
hshadow = Image.new("RGBA", hinge_rot.size, (0, 0, 0, 0))
hshadow.paste((0, 0, 0, 190), (0, 0), hinge_rot.getchannel("A"))
hshadow = hshadow.filter(ImageFilter.GaussianBlur(14))
hinge_pos = (714, 276)
canvas.alpha_composite(hshadow, (hinge_pos[0] + 6, hinge_pos[1] + 16))
# orange rim glow behind the hinge
rim = Image.new("RGBA", hinge_rot.size, (0, 0, 0, 0))
rim.paste((255, 92, 32, 120), (0, 0), hinge_rot.getchannel("A"))
rim = rim.filter(ImageFilter.GaussianBlur(17))
canvas.alpha_composite(rim, (hinge_pos[0] - 4, hinge_pos[1] - 2))
canvas.alpha_composite(hinge_rot, hinge_pos)

# small orange label
ld = ImageDraw.Draw(canvas)
ld.line((1110, 70, 1150, 70), fill=ORANGE + (255,), width=2)
ld.text((1150, 58), "P.06 / 实拍样本", font=font(FONT_CN, 12), fill=(221, 229, 232, 255), anchor="ra")

base = Image.alpha_composite(base, canvas)

# Slight left-edge darkening to keep type crisp.
vignette = Image.new("RGBA", (W, H), (0, 0, 0, 0))
vd = ImageDraw.Draw(vignette)
for i in range(420):
    vd.line((i, 0, i, H), fill=(5, 8, 10, int(165 * (1 - i / 420) ** 1.6)))
base = Image.alpha_composite(base, vignette)
d = ImageDraw.Draw(base)

# ------------------------------- brand lockup ------------------------------
def draw_logo(draw, x, y, size=44):
    s = size / 48
    points = [(x + 3 * s, y + 3 * s), (x + 32 * s, y + 3 * s), (x + 45 * s, y + 16 * s),
              (x + 45 * s, y + 45 * s), (x + 16 * s, y + 45 * s), (x + 3 * s, y + 32 * s)]
    draw.polygon(points, fill=ORANGE + (255,))
    w = [(13, 15), (18.3, 32), (24, 21), (29.7, 32), (35, 15)]
    draw.line([(x + px * s, y + py * s) for px, py in w], fill=INK + (255,), width=max(2, int(3.2 * s)), joint="curve")


draw_logo(d, 72, 52, 44)
d.text((130, 55), "伟杰五金", font=font(FONT_CN_BOLD, 25), fill=WHITE + (255,))
d.text((131, 86), "WEIJIE HARDWARE FACTORY", font=font(FONT_EN, 11), fill=(154, 168, 176, 255))

# --------------------------------- headline --------------------------------
f_big = font(FONT_CN_BOLD, 94)
d.text((72, 176), "不为", font=f_big, fill=WHITE + (255,))

# Outline "标准件" on an RGBA layer.
outline = Image.new("RGBA", (W, H), (0, 0, 0, 0))
od = ImageDraw.Draw(outline)
x_after = 72 + d.textlength("不为", font=f_big)
od.text((x_after - 5, 176), "标准件", font=f_big, fill=(0, 0, 0, 0), stroke_width=2, stroke_fill=WHITE + (255,))
base = Image.alpha_composite(base, outline)
d = ImageDraw.Draw(base)

f_huge = font(FONT_CN_BOLD, 135)
d.text((155, 271), "而生", font=f_huge, fill=WHITE + (255,))
end_x = 155 + d.textlength("而生", font=f_huge)
d.ellipse((end_x + 15, 366, end_x + 45, 396), fill=ORANGE + (255,))

# ---------------------------------- copy -----------------------------------
d.text((75, 450), "东莞市伟杰五金配件厂", font=font(FONT_CN_BOLD, 24), fill=WHITE + (255,))
d.text((75, 490), "非标定制化五金制品制造 · 按图按样沟通", font=font(FONT_CN, 16), fill=MUTED + (255,))

d.line((75, 548, 112, 548), fill=ORANGE + (255,), width=3)
d.text((124, 537), "CUSTOM METAL PARTS / DONGGUAN, CHINA", font=font(FONT_EN, 13), fill=(204, 215, 220, 255))

# Save on rgb.
OUT.parent.mkdir(parents=True, exist_ok=True)
base.convert("RGB").save(OUT, quality=92, optimize=True, progressive=True)
print("og cover", OUT, base.size, OUT.stat().st_size)

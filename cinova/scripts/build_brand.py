#!/usr/bin/env python3
"""Create cropped brand assets and the social share image from the supplied CINOVA artwork."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "files" / "CINOVA_ Your World of Cinema.png"
OUT = ROOT / "public"
OUT.mkdir(exist_ok=True)
FONT_DIR = Path("/tmp/cinova-fonts")


def alpha_crop(image, threshold=12, pad=8):
    alpha = image.getchannel("A").point(lambda value: 255 if value > threshold else 0)
    box = alpha.getbbox()
    if not box:
        return image
    left, top, right, bottom = box
    left, top = max(left - pad, 0), max(top - pad, 0)
    right, bottom = min(right + pad, image.width), min(bottom + pad, image.height)
    return image.crop((left, top, right, bottom))


im = Image.open(SRC).convert("RGBA")

# Full lockup: emblem + wordmark + tagline. The source already has a clean alpha channel.
full = alpha_crop(im.crop((60, 40, 1500, 840)), threshold=24, pad=10)
full.save(OUT / "logo-full.png", optimize=True)

# Emblem only, padded to a square for the navigation bar and favicon.
mark = alpha_crop(im.crop((460, 40, 1040, 565)), threshold=24, pad=6)
side = int(max(mark.size) * 1.06)
sq = Image.new("RGBA", (side, side), (0, 0, 0, 0))
sq.alpha_composite(mark, ((side - mark.width) // 2, (side - mark.height) // 2))
sq = sq.resize((512, 512), Image.LANCZOS)
sq.save(OUT / "logo-mark.png", optimize=True)
sq.resize((64, 64), Image.LANCZOS).save(OUT / "favicon.png", optimize=True)

# Fetch an open display font for the share image (not shipped with the app).
FONT_DIR.mkdir(exist_ok=True)
BEBAS = FONT_DIR / "BebasNeue-Regular.ttf"
MANROPE = FONT_DIR / "Manrope-Bold.ttf"
if not BEBAS.exists():
    import urllib.request

    for url, dest in [
        ("https://raw.githubusercontent.com/google/fonts/main/ofl/bebasneue/BebasNeue-Regular.ttf", BEBAS),
        ("https://raw.githubusercontent.com/google/fonts/main/ofl/manrope/static/Manrope-Bold.ttf", MANROPE),
    ]:
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "CINOVA-build/1.0"})
            dest.write_bytes(urllib.request.urlopen(req, timeout=30).read())
        except Exception as exc:  # noqa: BLE001
            print("font download failed:", dest.name, exc)


def font(path, size, fallback_size=None):
    try:
        return ImageFont.truetype(str(path), size)
    except OSError:
        try:
            return ImageFont.load_default(size=size)
        except TypeError:
            return ImageFont.load_default()


W, H = 1200, 630
bg = Image.open(ROOT / "public/images/seed/night-of-the-living-dead-backdrop.jpg").convert("RGB")
bg = ImageEnhance.Brightness(bg).enhance(0.62)
scale = max(W / bg.width, H / bg.height)
bg = bg.resize((int(bg.width * scale), int(bg.height * scale)), Image.LANCZOS)
left, top = (bg.width - W) // 2, (bg.height - H) // 2
bg = bg.crop((left, top, left + W, top + H)).convert("RGBA")
ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
d = ImageDraw.Draw(ov)
for x in range(W):
    al = min(int(245 * (1 - x / W) ** 1.1 + 55), 248)
    d.line([(x, 0), (x, H)], fill=(8, 8, 8, al))
for y in range(H):
    al = int(160 * (y / H) ** 2)
    d.line([(0, y), (W, y)], fill=(8, 8, 8, al))
bg = Image.alpha_composite(bg, ov)

bg.alpha_composite(Image.open(OUT / "logo-mark.png").convert("RGBA").resize((150, 150), Image.LANCZOS), (70, 66))
d = ImageDraw.Draw(bg)
display = font(BEBAS, 150)
sub = font(MANROPE, 27)
tiny = font(MANROPE, 18)
d.text((68, 222), "CINOVA", font=display, fill=(248, 248, 248))
d.rectangle([72, 386, 178, 392], fill=(229, 9, 36))
d.text((72, 414), "YOUR WORLD OF CINEMA.", font=sub, fill=(232, 232, 232))
d.text((72, 548), "TIMELESS FILMS  ·  STREAMING IN STUNNING QUALITY", font=tiny, fill=(229, 9, 36))
bg.convert("RGB").save(OUT / "og-image.jpg", "JPEG", quality=90, optimize=True)
print("Brand assets written:", full.size, sq.size)

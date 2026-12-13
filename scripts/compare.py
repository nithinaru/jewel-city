# side by side: our frame next to the period reference, same height. usage:
#   uv run --with pillow python scripts/compare.py <tag>   (reads shots/<tag>-{golden,night}-desktop.png)
import sys
from PIL import Image, ImageDraw, ImageFont

tag = sys.argv[1] if len(sys.argv) > 1 else "look"
H = 720
pairs = {
    "golden": ("refs/ref-colortype-tower-day.jpg", "refs/ref-tower-worden-1915.jpg"),
    "night": ("refs/ref-colortype-tower-night.jpg", "refs/ref-tower-night-commons.jpg"),
}
try:
    font = ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", 22)
except OSError:
    font = ImageFont.load_default()

def fit(path):
    im = Image.open(path).convert("RGB")
    return im.resize((round(im.width * H / im.height), H), Image.LANCZOS)

for t, refs in pairs.items():
    ims = [(f"ours ({t}, 2026 render)", fit(f"shots/{tag}-{t}-desktop.png"))]
    ims += [(f"1915 ref: {r.split('/')[-1]}", fit(r)) for r in refs]
    W = sum(im.width for _, im in ims) + 16 * (len(ims) - 1)
    out = Image.new("RGB", (W, H + 40), (18, 18, 22))
    x = 0
    d = ImageDraw.Draw(out)
    for label, im in ims:
        out.paste(im, (x, 40))
        d.text((x + 8, 9), label, fill=(235, 235, 235), font=font)
        x += im.width + 16
    out.save(f"shots/compare-{t}.png")
    print(f"shots/compare-{t}.png", out.size)

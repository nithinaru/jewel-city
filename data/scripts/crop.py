# zoomed crop of the map with a labeled pixel grid, for picking control points
import sys
from PIL import Image, ImageDraw
x0, y0, x1, y1, scale, step = map(int, sys.argv[1:7]); out = sys.argv[7]
src = sys.argv[8] if len(sys.argv) > 8 else 'raw/ppie_map.jpg'
c = Image.open(src).convert('RGB').crop((x0, y0, x1, y1)).resize(((x1 - x0) * scale, (y1 - y0) * scale), Image.LANCZOS)
d = ImageDraw.Draw(c)
for x in range((x0 // step + 1) * step, x1, step):
    d.line([((x - x0) * scale, 0), ((x - x0) * scale, c.height)], fill=(255, 0, 0)); d.text(((x - x0) * scale + 2, 2), str(x), fill=(255, 0, 0))
for y in range((y0 // step + 1) * step, y1, step):
    d.line([(0, (y - y0) * scale), (c.width, (y - y0) * scale)], fill=(255, 0, 0)); d.text((2, (y - y0) * scale + 2), str(y), fill=(255, 0, 0))
c.save(out)

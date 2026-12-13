# draws today's streets on the 1915 map using a saved inverse transform (meters -> pixels)
import sys, json, numpy as np
from PIL import Image, ImageDraw
from georef import to_m, HERE
Hinv = np.load(sys.argv[1]); out = sys.argv[2]
def ap(x, y):
    p = Hinv @ np.array([x, y, 1.0]); return p[0] / p[2], p[1] / p[2]
im = Image.open(f'{HERE}/raw/ppie_map.jpg').convert('RGB'); d = ImageDraw.Draw(im)
seg = json.load(open(f'{HERE}/raw/overture_segments.geojson'))
for f in seg['features']:
    if f['geometry']['type'] == 'LineString' and f['properties'].get('subtype') == 'road':
        d.line([ap(*to_m(c[1], c[0])) for c in f['geometry']['coordinates']], fill=(230, 20, 20), width=1)
for extra in sys.argv[3:]:
    g = json.load(open(extra))
    for f in g['features']:
        gm = f['geometry']; polys = [gm['coordinates']] if gm['type'] == 'Polygon' else gm['coordinates']
        for poly in polys:
            d.line([ap(*to_m(c[1], c[0])) for c in poly[0]], fill=(20, 60, 230), width=2)
im.save(out)

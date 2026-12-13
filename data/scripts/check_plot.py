# draws 2026 buildings (gray), 1915 traced footprints (orange), book-size rectangles (red) and streets on one map
import json, math
from PIL import Image, ImageDraw
from georef import to_m
HERE = __file__.rsplit('/', 2)[0]
W, Hh = 2000, 1000; X0, Y0 = to_m(37.797, -122.455); X1, Y1 = to_m(37.810, -122.425)
def P(lon, lat):
    x, y = to_m(lat, lon); return ((x - X0) / (X1 - X0) * W, Hh - (y - Y0) / (Y1 - Y0) * Hh)
im = Image.new('RGB', (W, Hh), (246, 243, 236)); d = ImageDraw.Draw(im)
def rings(g): return [g['coordinates'][0]] if g['type'] == 'Polygon' else [p[0] for p in g['coordinates']]
for f in json.load(open(f'{HERE}/raw/overture_water.geojson'))['features']:
    if f['geometry']['type'] in ('Polygon', 'MultiPolygon'):
        for r in rings(f['geometry']): d.polygon([P(*c[:2]) for c in r], fill=(200, 220, 235))
for f in json.load(open(f'{HERE}/marina_2026.geojson'))['features']:
    for r in rings(f['geometry']): d.polygon([P(*c[:2]) for c in r], fill=(175, 175, 180))
for f in json.load(open(f'{HERE}/raw/overture_segments.geojson'))['features']:
    if f['geometry']['type'] == 'LineString' and f['properties'].get('subtype') == 'road':
        d.line([P(*c[:2]) for c in f['geometry']['coordinates']], fill=(120, 120, 120), width=1)
for f in json.load(open(f'{HERE}/ppie_footprints.geojson'))['features']:
    p = f['properties']
    d.polygon([P(*c) for c in f['geometry']['coordinates'][0]], outline=(230, 120, 20), width=2)
    rb = p.get('rect_book_m')
    if rb:
        lat, lon = rb['center_ll']; cx, cy = P(lon, lat); s = W / (X1 - X0); a = math.radians(-rb['angle_deg'])
        pts = [(cx + (dx * math.cos(a) - dy * math.sin(a)) * s, cy + (dx * math.sin(a) + dy * math.cos(a)) * s)
               for dx, dy in [(-rb['w'] / 2, -rb['h'] / 2), (rb['w'] / 2, -rb['h'] / 2), (rb['w'] / 2, rb['h'] / 2), (-rb['w'] / 2, rb['h'] / 2)]]
        d.polygon(pts, outline=(200, 20, 20), width=2)
    if p.get('identified'):
        lat, lon = (p.get('rect_m') or {}).get('center_ll') or p['center_ll']; x, y = P(lon, lat); d.text((x - 30, y), p['name'][:22], fill=(90, 20, 0))
im.save(f'{HERE}/check_overlay.png')

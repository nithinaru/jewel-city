# today's streets + the 1915 map warped onto them (same homography the world uses), for the "pinned" beat
import sys, json, numpy as np
sys.path.insert(0, 'data/scripts')
from PIL import Image, ImageDraw
from georef import to_m
OUT = 'launch/video/assets/rebuild'
fit = json.load(open('data/georef_fit.json')); M = np.array(fit['matrix_px_to_m'])
SS = 2; W, H = 1920 * SS, 1080 * SS
X0, X1 = -1000, 2900                      # meters east of the rotunda
PX = W / (X1 - X0); YC = -120            # frame center north/south
def scr(x, y): return ((x - X0) * PX, H / 2 - (y - YC) * PX)
S = np.array([[PX, 0, -X0 * PX], [0, -PX, H / 2 + YC * PX], [0, 0, 1]])
base = Image.new('RGB', (W, H), (243, 238, 226)); d = ImageDraw.Draw(base)
def polys(path, fill, outline=None):
    for f in json.load(open(path))['features']:
        g = f['geometry']; ps = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates'] if g['type'] == 'MultiPolygon' else []
        for p in ps:
            pts = [scr(*to_m(c[1], c[0])) for c in p[0]]
            if len(pts) > 2: d.polygon(pts, fill=fill, outline=outline)
polys('data/raw/overture_water.geojson', (196, 216, 228))
polys('data/raw/overture_buildings.geojson', (178, 174, 168))
for f in json.load(open('data/raw/overture_segments.geojson'))['features']:
    g = f['geometry']
    if g['type'] == 'LineString' and f['properties'].get('subtype') == 'road':
        d.line([scr(*to_m(c[1], c[0])) for c in g['coordinates']], fill=(255, 255, 255), width=5 * SS // 2)
base.resize((1920, 1080), Image.LANCZOS).save(f'{OUT}/streets.jpg', quality=92)
# warp the 1915 map into screen space
mp = Image.open('data/raw/ppie_map.jpg').convert('RGB')
Hs = S @ M; Hi = np.linalg.inv(Hs); Hi = Hi / Hi[2, 2]
coef = Hi.flatten()[:8].tolist()
warped = mp.transform((W, H), Image.PERSPECTIVE, coef, Image.BICUBIC)
mask = Image.new('L', mp.size, 255).transform((W, H), Image.PERSPECTIVE, coef, Image.BILINEAR)
clip = Image.new('L', (W, H), 0); (lambda a, b: ImageDraw.Draw(clip).rounded_rectangle([a, b], radius=12 * SS, fill=255))(scr(-520, 420), scr(2380, -720))
from PIL import ImageChops; mask = ImageChops.multiply(mask, clip)
warped.putalpha(mask)
warped.resize((1920, 1080), Image.LANCZOS).save(f'{OUT}/map1915.png')
# control points in screen px (1080p)
cps = json.load(open('data/control_points.json'))['points']
pts = [{'name': p['name'], 'x': round(scr(*to_m(*p['latlon']))[0] / SS, 1), 'y': round(scr(*to_m(*p['latlon']))[1] / SS, 1)} for p in cps]
json.dump(pts, open(f'{OUT}/points.json', 'w'))
box = [round(v / SS, 1) for v in scr(-520, 420) + scr(2380, -720)]; json.dump({'points': pts, 'box': box}, open(f'{OUT}/points.json', 'w'))
print(len(pts), 'points', pts[:2])

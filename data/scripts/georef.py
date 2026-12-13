# fits the 1915 map photo to real coordinates from control points, reports the error,
# and draws today's streets over the old map so you can eyeball the fit
# usage: uv run --with numpy --with pillow python scripts/georef.py [overlay.png]
import json, math, sys
import numpy as np
from PIL import Image, ImageDraw

HERE = __file__.rsplit('/', 2)[0]
cp = json.load(open(f'{HERE}/control_points.json'))
LAT0, LON0 = 37.80292, -122.4484  # palace of fine arts rotunda, the anchor
MLAT = 111132.0
MLON = 111320.0 * math.cos(math.radians(LAT0))

def to_m(lat, lon): return ((lon - LON0) * MLON, (lat - LAT0) * MLAT)
def to_ll(x, y): return (LAT0 + y / MLAT, LON0 + x / MLON)

def fit(src, dst):
    # projective transform (homography), least squares; the map is a phone photo so affine isn't enough
    A, b = [], []
    for (u, v), (x, y) in zip(src, dst):
        A.append([u, v, 1, 0, 0, 0, -u * x, -v * x]); b.append(x)
        A.append([0, 0, 0, u, v, 1, -u * y, -v * y]); b.append(y)
    h, *_ = np.linalg.lstsq(np.array(A, float), np.array(b, float), rcond=None)
    return np.append(h, 1).reshape(3, 3)

def apply(H, u, v):
    p = H @ np.array([u, v, 1.0]); return p[0] / p[2], p[1] / p[2]

def main():
    pts = cp['points']
    src = [p['px'] for p in pts]
    dst = [to_m(*p['latlon']) for p in pts]
    H = fit(src, dst)
    Hinv = np.linalg.inv(H)

    res = []
    for p, s, d in zip(pts, src, dst):
        x, y = apply(H, *s); res.append(math.hypot(x - d[0], y - d[1]))
    loo = []
    if len(pts) > 5:
        for i in range(len(pts)):
            Hi = fit(src[:i] + src[i + 1:], dst[:i] + dst[i + 1:])
            x, y = apply(Hi, *src[i]); loo.append(math.hypot(x - dst[i][0], y - dst[i][1]))

    report = {
        'transform': 'projective (homography) from map pixels to local meters around the PoFA rotunda',
        'anchor': {'lat': LAT0, 'lon': LON0},
        'matrix_px_to_m': H.tolist(),
        'rms_m': math.sqrt(sum(r * r for r in res) / len(res)),
        'max_m': max(res),
        'leave_one_out_rms_m': math.sqrt(sum(r * r for r in loo) / len(loo)) if loo else None,
        'points': [{'name': p['name'], 'residual_m': round(r, 1), 'loo_m': round(loo[i], 1) if loo else None} for i, (p, r) in enumerate(zip(pts, res))],
    }
    json.dump(report, open(f'{HERE}/georef_fit.json', 'w'), indent=1)
    print(f"rms {report['rms_m']:.1f} m, max {report['max_m']:.1f} m, loo rms {report['leave_one_out_rms_m']}")
    for q in report['points']: print(f"  {q['name']:<40} {q['residual_m']:>6} m  loo {q['loo_m']}")

    if len(sys.argv) > 1:
        im = Image.open(f'{HERE}/raw/ppie_map.jpg').convert('RGB')
        d = ImageDraw.Draw(im)
        seg = json.load(open(f'{HERE}/raw/overture_segments.geojson'))
        for f in seg['features']:
            if f['geometry']['type'] != 'LineString': continue
            if f['properties'].get('subtype') != 'road': continue
            xy = [apply(Hinv, *to_m(c[1], c[0])) for c in f['geometry']['coordinates']]
            d.line(xy, fill=(230, 20, 20), width=2)
        for p in pts:
            u, v = p['px']; d.ellipse([u - 6, v - 6, u + 6, v + 6], outline=(0, 160, 0), width=3)
            u2, v2 = apply(Hinv, *to_m(*p['latlon'])); d.line([(u, v), (u2, v2)], fill=(0, 160, 0), width=2)
        im.save(sys.argv[1])


if __name__ == '__main__':
    main()

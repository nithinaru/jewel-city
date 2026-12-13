# refines the map->world transform by sliding today's street centerlines until they sit in the
# white street channels of the 1915 city grid (streets are drawn as two dark lines on that map).
# then it snaps each control point intersection to the best local spot and prints the pixels.
# usage: uv run --with numpy --with scipy --with pillow --with opencv-python-headless python scripts/grid_snap.py
import json, math
import numpy as np, cv2
from scipy.optimize import minimize
from georef import to_m, fit, apply, HERE, cp

img = cv2.imread(f'{HERE}/raw/ppie_map.jpg', cv2.IMREAD_GRAYSCALE).astype(np.float32)
dark = cv2.GaussianBlur((img < 110).astype(np.float32), (0, 0), 1.6)
H_img, W_img = dark.shape

def samp(a, x, y):
    x = np.clip(x, 0, W_img - 2); y = np.clip(y, 0, H_img - 2)
    x0 = x.astype(int); y0 = y.astype(int); fx = x - x0; fy = y - y0
    return (a[y0, x0] * (1 - fx) * (1 - fy) + a[y0, x0 + 1] * fx * (1 - fy) + a[y0 + 1, x0] * (1 - fx) * fy + a[y0 + 1, x0 + 1] * fx * fy)

GRID = {'Lyon Street', 'Baker Street', 'Broderick Street', 'Divisadero Street', 'Scott Street', 'Pierce Street', 'Steiner Street',
        'Fillmore Street', 'Webster Street', 'Buchanan Street', 'Laguna Street', 'Octavia Street', 'Gough Street', 'Franklin Street',
        'Van Ness Avenue', 'Lombard Street', 'Greenwich Street', 'Filbert Street', 'Union Street', 'Green Street', 'Chestnut Street', 'Francisco Street'}
seg = json.load(open(f'{HERE}/raw/overture_segments.geojson'))
P, N = [], []  # sample points (m) and unit normals (m)
def south_of_fair(lat, lon):
    # 1915 city grid only: south of lombard west of fillmore, south of chestnut to laguna, south of francisco east
    if lon < -122.4475 or lon > -122.4243 or lat < 37.7955: return False
    lomb = 37.798468 + (lon + 122.447344) * (37.801338 - 37.798468) / (-122.424767 + 122.447344)
    lim = lomb + (0.00092 if lon > -122.4362 else 0) + (0.00092 if lon > -122.4313 else 0)
    return lat <= lim + 0.00003
for f in seg['features']:
    nm = (f['properties'].get('names') or {}).get('primary')
    if nm not in GRID or f['geometry']['type'] != 'LineString': continue
    c = [to_m(lat, lon) for lon, lat in f['geometry']['coordinates'] if south_of_fair(lat, lon)]
    for (x0, y0), (x1, y1) in zip(c, c[1:]):
        L = math.hypot(x1 - x0, y1 - y0)
        if L < 1 or L > 400: continue
        nx, ny = -(y1 - y0) / L, (x1 - x0) / L
        for t in np.arange(6, L - 6, 5):  # skip near intersections
            P.append((x0 + (x1 - x0) * t / L, y0 + (y1 - y0) * t / L)); N.append((nx, ny))
P = np.array(P); N = np.array(N)
print('street samples', len(P))

def proj(Hinv, pts):
    h = np.c_[pts, np.ones(len(pts))] @ Hinv.T
    return h[:, 0] / h[:, 2], h[:, 1] / h[:, 2]

def score(Hinv, w=7.0):
    u, v = proj(Hinv, P)
    u2, v2 = proj(Hinv, P + N * 3.0)
    du, dv = u2 - u, v2 - v; l = np.hypot(du, dv) + 1e-9; du /= l; dv /= l
    side = 0.5 * (samp(dark, u + du * w, v + dv * w) + samp(dark, u - du * w, v - dv * w))
    mid = samp(dark, u, v)
    return float(np.mean(side) - 1.5 * np.mean(mid))

src = [p['px'] for p in cp['points']]; dst = [to_m(*p['latlon']) for p in cp['points']]
H0 = fit(src, dst); Hinv0 = np.linalg.inv(H0); Hinv0 /= Hinv0[2, 2]
x0 = Hinv0.flatten()[:8]
scale = np.abs(x0) * 0.02 + 1e-6
def obj(z): return -score(np.append(x0 + z * scale, 1).reshape(3, 3))
print('start score', -obj(np.zeros(8)))
best = None
for w in (9.0, 7.0):
    r = minimize(lambda z: -score(np.append(x0 + z * scale, 1).reshape(3, 3), w), np.zeros(8) if best is None else best, method='Nelder-Mead',
                 options={'maxiter': 6000, 'xatol': 1e-4, 'fatol': 1e-6, 'adaptive': True})
    best = r.x; print('w', w, 'score', -r.fun)
Hinv = np.append(x0 + best * scale, 1).reshape(3, 3)
np.save(f'{HERE}/raw/grid_hinv.npy', Hinv)
H = np.linalg.inv(Hinv)

# predicted pixel for each control point, snapped to the local intersection of white channels
light = cv2.GaussianBlur(1 - dark, (0, 0), 3)
out = {}
for p in cp['points']:
    u, v = proj(Hinv, np.array([to_m(*p['latlon'])]))
    out[p['name']] = [round(float(u[0]), 1), round(float(v[0]), 1)]
print(json.dumps(out, indent=1))

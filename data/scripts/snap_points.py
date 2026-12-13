# measures grid intersection pixels on the 1915 map: starts at the grid-fit prediction, then searches
# nearby for the spot where both white street channels line up best. writes control_points.json
import json, math, sys
import numpy as np, cv2
from georef import to_m, HERE
sys.path.insert(0, HERE + '/scripts')
from intersections import inter, lines  # noqa: E402  (reads segments on import)

img = cv2.imread(f'{HERE}/raw/ppie_map.jpg', cv2.IMREAD_GRAYSCALE).astype(np.float32)
dark = cv2.GaussianBlur((img < 110).astype(np.float32), (0, 0), 1.2)
Hinv = np.load(f'{HERE}/raw/grid_hinv.npy')

def px(xm, ym):
    p = Hinv @ np.array([xm, ym, 1.0]); return np.array([p[0] / p[2], p[1] / p[2]])

def samp(x, y):
    xi, yi = int(round(x)), int(round(y))
    return dark[min(max(yi, 0), dark.shape[0] - 1), min(max(xi, 0), dark.shape[1] - 1)]

GRID_PAIRS = ['Lyon Street&Greenwich Street', 'Divisadero Street&Greenwich Street', 'Fillmore Street&Greenwich Street',
              'Laguna Street&Greenwich Street', 'Van Ness Avenue&Greenwich Street', 'Scott Street&Lombard Street',
              'Laguna Street&Chestnut Street', 'Van Ness Avenue&Francisco Street', 'Baker Street&Union Street',
              'Steiner Street&Union Street', 'Gough Street&Union Street', 'Fillmore Street&Lombard Street']
pts = []
for pair in GRID_PAIRS:
    a, b = pair.split('&')
    (lon, lat), gap = inter(a, b)
    xm, ym = to_m(lat, lon)
    c = px(xm, ym)
    # street directions in pixel space from nearby points on each street
    dirs = []
    for nm in (a, b):
        q = min((tuple(p) for l in lines[nm] for p in l if math.hypot(*(np.array(to_m(p[1], p[0])) - (xm, ym))) > 40),
                key=lambda p: math.hypot(*(np.array(to_m(p[1], p[0])) - (xm, ym))))
        d = px(*to_m(q[1], q[0])) - c; dirs.append(d / np.linalg.norm(d))
    best = None
    for dx in range(-12, 13):
        for dy in range(-12, 13):
            o = c + (dx, dy); s = 0.0
            for d in dirs:
                for t in list(range(-34, -9, 3)) + list(range(10, 35, 3)):
                    s += samp(*(o + d * t))
            if best is None or s < best[0]: best = (s, o)
    u, v = best[1]
    print(f'{pair:<40} predicted {c.round(1)} snapped {np.round(best[1], 1)}')
    pts.append({'name': pair.replace(' Street', ' St').replace(' Avenue', ' Ave'), 'px': [round(float(u), 1), round(float(v), 1)],
                'latlon': [round(lat, 6), round(lon, 6)], 'how': 'street grid fit, then local snap to the intersection'})

# northern anchors measured by eye on zoomed crops (see data/README.md)
pts += [
    {'name': 'PoFA rotunda', 'px': [1108, 728], 'latlon': [37.80292, -122.4484], 'how': 'by eye: rotunda sits between the curved gallery and the lagoon'},
    {'name': 'Fort Mason Pier 1', 'px': [1931, 435], 'latlon': [37.807927, -122.432412], 'how': 'by eye: pier centerline midpoint'},
    {'name': 'Fort Mason Pier 2', 'px': [1980, 422], 'latlon': [37.808264, -122.431346], 'how': 'by eye: pier shed midpoint'},
    {'name': 'Fort Mason Pier 3', 'px': [2030, 422], 'latlon': [37.808198, -122.43023], 'how': 'by eye: pier centerline midpoint'},
]
json.dump({'points': pts}, open(f'{HERE}/control_points.json', 'w'), indent=1)

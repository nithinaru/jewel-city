# turns the traced 1915 map shapes into georeferenced footprints (data/ppie_footprints.geojson),
# names the ones we can identify, attaches sourced heights, and checks sizes against Macomber's 1915 table
import json, math
import numpy as np, cv2
from georef import to_ll, HERE

fit = json.load(open(f'{HERE}/georef_fit.json'))
H = np.array(fit['matrix_px_to_m'])
facts = json.load(open(f'{HERE}/facts.json'))
blobs = json.load(open(f'{HERE}/raw/blobs_px.json'))
FT = 0.3048

def px2m(pts):
    p = np.c_[np.array(pts, float), np.ones(len(pts))] @ H.T
    return p[:, :2] / p[:, 2:]

# which traced shape is which, from the layout statements in facts.json (landmarks.palaces.facts.layout)
NAMES = {
    33: ('tower_of_jewels', 'Tower of Jewels'), 26: ('palace_of_fine_arts', 'Palace of Fine Arts (gallery)'),
    49: ('palace_of_horticulture', 'Palace of Horticulture'), 40: ('festival_hall', 'Festival Hall'),
    15: ('palace_of_food_products', 'Palace of Food Products'), 32: ('palace_of_education', 'Palace of Education'),
    11: ('palace_of_agriculture', 'Palace of Agriculture'), 31: ('palace_of_liberal_arts', 'Palace of Liberal Arts'),
    6: ('palace_of_transportation', 'Palace of Transportation'), 28: ('palace_of_manufactures', 'Palace of Manufactures'),
    1: ('palace_of_mines', 'Palace of Mines and Metallurgy'), 27: ('palace_of_varied_industries', 'Palace of Varied Industries'),
    8: ('palace_of_machinery', 'Palace of Machinery'),
}
BOOK = {  # Macomber's statistics table, feet
    'palace_of_mines': (451, 579), 'palace_of_transportation': (579, 614), 'palace_of_agriculture': (579, 639),
    'palace_of_food_products': (424, 579), 'palace_of_varied_industries': (414, 541), 'palace_of_manufactures': (475, 552),
    'palace_of_liberal_arts': (475, 585), 'palace_of_education': (394, 526), 'palace_of_machinery': (972, 372),
    'palace_of_fine_arts': (1100, 186), 'palace_of_horticulture': (672, 329),
}
pal = facts['landmarks']['palaces']['facts']['common_heights']['value']
HEIGHTS = {  # meters: (wall/cornice, peak) with the fact path that backs it
    'tower_of_jewels': (110 * FT, 435 * FT, 'landmarks.tower_of_jewels.facts.height (+ arch_height for the base block)'),
    'palace_of_horticulture': (None, 185 * FT, 'landmarks.palace_of_horticulture.facts.dome_height'),
    'festival_hall': (None, 221 * FT, 'landmarks.festival_hall.facts.height_to_lantern_top'),
    'palace_of_fine_arts': (None, 160.5 * FT, 'landmarks.palace_of_fine_arts.facts.rotunda_dome_height (rotunda; gallery height not found in sources)'),
}
for k in NAMES.values():
    if k[0].startswith('palace_of_') and k[0] not in HEIGHTS:
        HEIGHTS[k[0]] = (pal['cornice_ft'] * FT, pal['domes_ft'] * FT, 'landmarks.palaces.facts.common_heights (70 ft cornice, 113 gables, 160 domes)')
HEIGHTS['palace_of_machinery'] = (pal['cornice_ft'] * FT, 110 * FT, 'landmarks.palaces.facts.machinery_naves (110 ft naves)')

feats, checks, by_key = [], [], {}
for b in blobs:
    m = px2m(b['poly_px'])
    ring = [list(map(lambda v: round(v, 7), to_ll(x, y)[::-1])) for x, y in m]
    ring.append(ring[0])
    (cx, cy), (w, h), ang = cv2.minAreaRect(m.astype(np.float32))
    key, name = NAMES.get(b['id'], (f'unidentified_{b["id"]}', 'Unidentified 1915 building'))
    props = {'id': key, 'name': name, 'map_blob_id': b['id'], 'identified': b['id'] in NAMES,
             'area_m2': round(float(cv2.contourArea(m.astype(np.float32))), 0),
             'rect_m': {'center_ll': list(to_ll(cx, cy)), 'w': round(float(w), 1), 'h': round(float(h), 1), 'angle_deg': round(float(ang), 1)},
             'source': 'usgs_map traced + georeferenced (data/README.md)', 'position_error_m': round(fit['rms_m'], 0)}
    if key in HEIGHTS:
        wall, peak, src = HEIGHTS[key]
        props.update({'height_wall_m': round(wall, 1) if wall else None, 'height_peak_m': round(peak, 1), 'height_source': f'facts.json {src}'})
    else:
        props.update({'height_wall_m': None, 'height_peak_m': None, 'height_source': 'none: not identified, no sourced height'})
    if key in BOOK and key != 'palace_of_fine_arts':
        # clean massing: book size, map center + orientation (long side matched)
        long_is_w = w >= h; bl, bs = max(BOOK[key]) * FT, min(BOOK[key]) * FT
        props['rect_book_m'] = {'center_ll': list(to_ll(cx, cy)), 'w': round(bl if long_is_w else bs, 1), 'h': round(bs if long_is_w else bl, 1),
                                'angle_deg': round(float(ang), 1), 'note': 'Macomber 1915 size at the traced position; use this for building massing'}
    if key in BOOK:
        bw, bh = sorted(BOOK[key]); mw, mh = sorted((w / FT, h / FT))
        props['book_size_ft'] = list(BOOK[key]); props['map_size_ft'] = [round(mw), round(mh)]
        checks.append((name, f'{bw}x{bh}', f'{mw:.0f}x{mh:.0f}', f'{100 * (mw * mh / (bw * bh) - 1):+.0f}% area'))
    feats.append({'type': 'Feature', 'properties': props, 'geometry': {'type': 'Polygon', 'coordinates': [ring]}})
    by_key[key] = (m, props)

# one shared axis for the main group: the map photo wobbles a few degrees per building, the real fair was a grid
main = [k for k in by_key if 'rect_book_m' in by_key[k][1]]
angs = sorted(((by_key[k][1]['rect_book_m']['angle_deg'] + 45) % 90) - 45 for k in main)
axis_deg = angs[len(angs) // 2]
for k in main:
    rb = by_key[k][1]['rect_book_m']
    turn = round((rb['angle_deg'] - axis_deg) / 90)
    if turn % 2: rb['w'], rb['h'] = rb['h'], rb['w']
    rb['angle_deg'] = round(axis_deg, 1)
print('fair axis', round(axis_deg, 1), 'deg (spread', round(angs[0], 1), 'to', round(angs[-1], 1), ')')

def book_corners(k):
    rb = by_key[k][1]['rect_book_m']; lat, lon = rb['center_ll']
    from georef import to_m as tm
    cx, cy = tm(lat, lon); a = math.radians(rb['angle_deg'])
    ux, uy = np.array([math.cos(a), math.sin(a)]), np.array([-math.sin(a), math.cos(a)])
    return np.array([[cx, cy] + ux * sx * rb['w'] / 2 + uy * sy * rb['h'] / 2 for sx in (-1, 1) for sy in (-1, 1)])

# court of the universe: open space between agriculture/liberal arts (west) and transportation/manufactures (east)
W = np.vstack([book_corners('palace_of_agriculture'), book_corners('palace_of_liberal_arts')])
E = np.vstack([book_corners('palace_of_transportation'), book_corners('palace_of_manufactures')])
c = (W.mean(0) + E.mean(0)) / 2
axis = np.array([math.cos(math.radians(axis_deg)), math.sin(math.radians(axis_deg))])
if axis @ (E.mean(0) - W.mean(0)) < 0: axis = -axis
perp = np.array([-axis[1], axis[0]])
def extent(pts, d): return (pts - c) @ d
# the four palaces have curved notches facing the court on the map: fit a circle to those traced edge points
near = []
for k in ('palace_of_agriculture', 'palace_of_liberal_arts', 'palace_of_transportation', 'palace_of_manufactures'):
    blob = next(bl for bl in blobs if NAMES.get(bl['id'], ('',))[0] == k)
    cs = px2m(cv2.approxPolyDP(np.array(blob['poly_px'], np.int32).reshape(-1, 1, 2), 0.5, True)[:, 0, :])
    # densify edges, keep points facing the court
    for p0, p1 in zip(cs, np.roll(cs, -1, 0)):
        for t in np.linspace(0, 1, 8, endpoint=False):
            q = p0 + (p1 - p0) * t
            if np.linalg.norm(q - c) < 150: near.append(q)
near = np.array(near)
for _ in range(3):  # kasa circle fit, then drop far outliers
    A = np.c_[2 * near, np.ones(len(near))]; bb = (near ** 2).sum(1)
    (ccx, ccy, k0), *_ = np.linalg.lstsq(A, bb, rcond=None)
    r = math.sqrt(k0 + ccx ** 2 + ccy ** 2)
    d = np.abs(np.linalg.norm(near - (ccx, ccy), axis=1) - r)
    near = near[d < max(8, np.percentile(d, 70))]
c = np.array([ccx, ccy]); rx = ry = r
oval = [c + axis * rx * math.cos(t) + perp * ry * math.sin(t) for t in np.linspace(0, 2 * math.pi, 49)]
print(f'court of the universe: circle r={r:.0f} m ({2 * r / FT:.0f} ft across) from {len(near)} notch points')
feats.append({'type': 'Feature', 'properties': {
    'id': 'court_of_the_universe', 'name': 'Court of the Universe', 'identified': True, 'derived': True,
    'note': 'Open court, not a building. Circle fitted to the curved notches of the four palaces around it, as traced on the georeferenced map; no overall size found in sources.',
    'half_axes_m': [round(float(rx), 1), round(float(ry), 1)], 'center_ll': list(to_ll(*c)),
    'source': 'derived from usgs_map footprints', 'position_error_m': round(fit['rms_m'], 0)},
    'geometry': {'type': 'Polygon', 'coordinates': [[list(map(lambda v: round(v, 7), to_ll(x, y)[::-1])) for x, y in oval]]}})

gj = {'type': 'FeatureCollection', 'name': 'ppie_footprints_1915',
      'properties': {'fair_axis_deg': round(axis_deg, 2), 'crs': 'EPSG:4326', 'note': 'Traced from the 1915 USGS map photo. Shapes are as drawn on a small-scale map: good massing, not architectural detail.'},
      'features': feats}
json.dump(gj, open(f'{HERE}/ppie_footprints.geojson', 'w'))
json.dump([dict(zip(['name', 'book_ft', 'map_ft', 'area_diff'], r)) for r in checks], open(f'{HERE}/raw/size_check.json', 'w'), indent=1)
print(f'{len(feats)} features ({sum(1 for f in feats if f["properties"].get("identified"))} named)')
for r in checks: print('  %-32s book %-9s map %-9s %s' % r)
tj = by_key['tower_of_jewels'][1]['rect_m']['center_ll']
print('tower of jewels at', [round(v, 6) for v in tj], '(sfmuseum: about Scott St & Capra Way = 37.802514, -122.441666)')

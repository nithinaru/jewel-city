# today's marina buildings from overture, clipped to the brief's bbox, with heights (data/marina_2026.geojson)
# buildings with no height get one from floors (3.2 m each) or are flagged as estimated
import json
from shapely.geometry import shape, box, mapping
from shapely import set_precision

HERE = __file__.rsplit('/', 2)[0]
BBOX = box(-122.455, 37.797, -122.425, 37.810)
src = json.load(open(f'{HERE}/raw/overture_buildings.geojson'))
feats, stats = [], {'overture': 0, 'floors': 0, 'estimated': 0}
for f in src['features']:
    g = shape(f['geometry'])
    if not g.intersects(BBOX): continue
    g = set_precision(g.intersection(BBOX).simplify(0.000004), 0.0000001)
    if g.is_empty or g.area == 0: continue
    p = f['properties']
    h, floors = p.get('height'), p.get('num_floors')
    if h: how = 'overture'
    elif floors: h, how = floors * 3.2, 'floors'
    else: h, how = 8.0, 'estimated'  # most marina blocks are 2-3 story; flagged so the app knows it's a guess
    stats[how] += 1
    feats.append({'type': 'Feature', 'geometry': mapping(g), 'properties': {
        'id': p.get('id'), 'name': (p.get('names') or {}).get('primary'), 'class': p.get('class') or p.get('subtype'),
        'height_m': round(float(h), 1), 'height_from': how, 'floors': floors}})
gj = {'type': 'FeatureCollection', 'name': 'marina_2026', 'properties': {
    'source': 'Overture Maps Foundation buildings theme via overturemaps-py (includes OpenStreetMap data, ODbL)',
    'bbox': [-122.455, 37.797, -122.425, 37.810], 'height_counts': stats}, 'features': feats}
json.dump(gj, open(f'{HERE}/marina_2026.geojson', 'w'), separators=(',', ':'))
print(len(feats), 'buildings', stats)

# finds lat/lon of named street intersections from overture road segments
import json, sys, itertools
from collections import defaultdict
import os
seg = json.load(open(sys.argv[1] if __name__ == '__main__' else os.path.join(os.path.dirname(__file__), '..', 'raw', 'overture_segments.geojson')))
lines = defaultdict(list)
for f in seg['features']:
    p = f['properties']
    nm = (p.get('names') or {}).get('primary')
    if not nm or f['geometry']['type'] != 'LineString': continue
    lines[nm].append(f['geometry']['coordinates'])

def pts(name): return [tuple(c) for l in lines[name] for c in l]
def inter(a, b):
    # shared vertex, else closest pair
    A, B = set(pts(a)), set(pts(b))
    s = A & B
    if s: return sorted(s)[0], 0
    best = min(((p, q) for p in A for q in B), key=lambda pq: (pq[0][0]-pq[1][0])**2 + (pq[0][1]-pq[1][1])**2)
    d = (((best[0][0]-best[1][0])*88000)**2 + ((best[0][1]-best[1][1])*111000)**2) ** .5
    return ((best[0][0]+best[1][0])/2, (best[0][1]+best[1][1])/2), d

def main():
    if len(sys.argv) > 2 and sys.argv[2] == 'names':
        print(sorted(n for n in lines if 'Street' in n or 'Avenue' in n or 'Boulevard' in n or 'Way' in n)); return
    for pair in sys.argv[2:]:
        a, b = pair.split('&')
        if a not in lines or b not in lines: print(pair, 'missing'); continue
        (lon, lat), d = inter(a, b)
        print(f'{pair}: {lat:.6f}, {lon:.6f}  (gap {d:.0f} m)')


if __name__ == '__main__':
    main()

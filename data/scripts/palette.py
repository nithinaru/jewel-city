# samples median colors from fixed regions of the 1915 colortypes plates (hand-tinted, so treat as a guide, not a measurement)
import json, sys
import numpy as np
from PIL import Image
HERE = __file__.rsplit('/', 2)[0]
REGIONS = {  # name: (plate page, x0, y0, x1, y1) in the 1437x967 page scans
    'travertine_tower_of_jewels': ('n03', 1110, 530, 1208, 592),
    'red_tile_roof': ('n03', 808, 639, 906, 651),
    'sky_day': ('n03', 308, 148, 616, 246),
    'pofa_dome_burnt_orange': ('n04', 586, 185, 869, 246),
    'pofa_columns_ochre_red': ('n04', 520, 420, 534, 560),
    'pofa_entablature_travertine': ('n04', 512, 345, 956, 376),
    'horticulture_dome_glass_green': ('n06', 555, 193, 801, 316),
    'horticulture_wall_travertine': ('n06', 308, 513, 493, 550),
    'festival_hall_dome_green': ('n08', 734, 340, 906, 402),
    'festival_hall_tower_pink': ('n08', 210, 624, 234, 686),
    'festival_hall_wall_travertine': ('n08', 327, 562, 401, 599),
    'lagoon_water': ('n04', 660, 690, 906, 789),
}
out = {}
for k, (p, x0, y0, x1, y1) in REGIONS.items():
    a = np.asarray(Image.open(f'{HERE}/raw/colortypes/{p}.jpg').convert('RGB'))[y0:y1, x0:x1].reshape(-1, 3)
    m = np.median(a, axis=0).astype(int)
    out[k] = {'hex': '#%02x%02x%02x' % tuple(m), 'plate': p, 'region_px': [x0, y0, x1, y1]}
    print(f'{k:<34} {out[k]["hex"]}')
json.dump(out, open(f'{HERE}/raw/palette_samples.json', 'w'), indent=1)

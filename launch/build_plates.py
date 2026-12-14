# full-res 1915 plates off their pages (same plate_box as data/scripts/archive_images.py) + the pofa swatch geometry
import json, numpy as np
from PIL import Image
OUT = 'launch/video/assets/plates'
import os; os.makedirs(OUT, exist_ok=True)
def plate_box(im):
    a = np.asarray(im.convert('RGB')).astype(int)
    paper = np.median(a[:30].reshape(-1, 3), axis=0)
    diff = np.abs(a - paper).sum(2) > 60
    rows = np.where(diff.mean(1) > 0.45)[0]; cols = np.where(diff.mean(0) > 0.45)[0]
    return (cols.min() + 4, rows.min() + 4, cols.max() - 4, rows.max() - 4)
info = {}
for pg in ['n03', 'n04', 'n06', 'n07', 'n08', 'n09']:
    im = Image.open(f'data/raw/colortypes/{pg}.jpg').convert('RGB'); b = plate_box(im)
    im.crop(b).save(f'{OUT}/{pg}.jpg', quality=94); info[pg] = {'box': [int(v) for v in b]}
pal = json.load(open('data/raw/palette_samples.json'))
info['n04']['samples'] = [{'name': k, 'hex': v['hex'], 'region': v['region_px']} for k, v in pal.items() if v['plate'] == 'n04']
json.dump(info, open(f'{OUT}/plates.json', 'w'), indent=1); print(json.dumps(info)[:600])

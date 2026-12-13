# crops the 1915 colortypes plates off their cream pages: small thumbnails for the in-game info cards
# (public/archive) and bigger copies for look references (refs/). writes public/archive/CREDITS.md
import json
import numpy as np
from PIL import Image

HERE = __file__.rsplit('/', 2)[0]
ROOT = HERE.rsplit('/', 1)[0]
PLATES = {  # page: (caption printed on the plate, card file, ref file)
    'n03': ('The Tower of Jewels and the Great South Gardens', 'tower-of-jewels.jpg', 'ref-colortype-tower-day.jpg'),
    'n04': ('The Palace of Fine Arts', 'palace-of-fine-arts.jpg', None),
    'n06': ('The Palace of Horticulture', 'palace-of-horticulture.jpg', None),
    'n07': ('Arch of the Rising Sun, Court of the Universe', 'court-of-the-universe.jpg', None),
    'n08': ('Festival Hall', 'festival-hall.jpg', None),
    'n09': ('The Tower of Jewels Illuminated', None, 'ref-colortype-tower-night.jpg'),
    'n31': ("Calder's Fountain of Energy Illuminated", None, 'ref-colortype-beams-night.jpg'),
}

def plate_box(im):
    a = np.asarray(im.convert('RGB')).astype(int)
    paper = np.median(a[:30].reshape(-1, 3), axis=0)
    diff = np.abs(a - paper).sum(2) > 60
    rows = np.where(diff.mean(1) > 0.45)[0]; cols = np.where(diff.mean(0) > 0.45)[0]
    return (cols.min() + 4, rows.min() + 4, cols.max() - 4, rows.max() - 4)

credits = []
for page, (cap, card, ref) in PLATES.items():
    im = Image.open(f'{HERE}/raw/colortypes/{page}.jpg').convert('RGB')
    box = plate_box(im); ph = im.crop(box)
    if card:
        t = ph.copy(); t.thumbnail((480, 480)); t.save(f'{ROOT}/public/archive/{card}', quality=80, optimize=True)
        credits.append((card, cap, page))
    if ref:
        ph.save(f'{ROOT}/refs/{ref}', quality=88)
    print(page, box, ph.size)

with open(f'{ROOT}/public/archive/CREDITS.md', 'w') as f:
    f.write('# Archive image credits\n\nAll thumbnails are cropped from *Colortypes of the Panama-Pacific International Exposition at San Francisco, 1915* '
            '(official publication, Robert A. Reid, publisher). Hand-tinted photographs. Not in copyright.\n'
            'Scan: Internet Archive, https://archive.org/details/colortypesofpana00pana\n\n| file | plate caption | scan page |\n|---|---|---|\n')
    for card, cap, page in credits:
        f.write(f'| {card} | {cap} | {page} |\n')

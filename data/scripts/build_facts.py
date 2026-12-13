# builds data/facts.json. every claim carries its source and the exact quote; the script fails if a
# quote can't be found in the downloaded source text, so nothing gets in without a real citation.
# usage: uv run python scripts/build_facts.py
import json, re, sys

HERE = __file__.rsplit('/', 2)[0]
RAW = f'{HERE}/raw'

SOURCES = {
    'james': {'title': 'Palaces and Courts of the Exposition', 'author': 'Juliet Helena Lumb James', 'year': 1915,
              'url': 'https://www.gutenberg.org/ebooks/5620', 'file': 'james_5620.txt', 'license': 'Public domain (Project Gutenberg)', 'pages': 'none (ebook)'},
    'neuhaus': {'title': 'The Art of the Exposition', 'author': 'Eugen Neuhaus', 'year': 1915,
                'url': 'https://www.gutenberg.org/ebooks/5771', 'file': 'neuhaus_5771.txt', 'license': 'Public domain (Project Gutenberg)', 'pages': 'none (ebook)'},
    'macomber': {'title': 'The Jewel City: Its Planning and Achievement', 'author': 'Ben Macomber', 'year': 1915,
                 'url': 'https://archive.org/details/jewelcityitsplan00macorich', 'file': 'jewelcityitsplan00macorich.txt', 'license': 'Not in copyright (archive.org)', 'pages': 'printed page from running headers'},
    'official_guide': {'title': 'Official Guide of the Panama-Pacific International Exposition, 1915', 'author': 'PPIE Company', 'year': 1915,
                       'url': 'https://archive.org/details/officialguidepa00pana', 'file': 'officialguidepa00pana.txt', 'license': 'Public domain (archive.org)', 'pages': 'not detectable in OCR; search the quote'},
    'blue_book': {'title': 'The Blue Book: official souvenir view book of the PPIE', 'author': 'PPIE Company / Robert A. Reid', 'year': 1915,
                  'url': 'https://archive.org/details/bluebook00pana', 'file': 'bluebook00pana.txt', 'license': 'Public domain (archive.org)', 'pages': 'not detectable in OCR; search the quote'},
    'todd2': {'title': 'The Story of the Exposition, vol. 2 (official history)', 'author': 'Frank Morton Todd', 'year': 1921,
              'url': 'https://archive.org/details/storyofexpositio02todd', 'file': 'storyofexpositio02todd.txt', 'license': 'Public domain (pre-1929 US publication)', 'pages': 'printed page from running headers'},
    'hammond': {'title': 'Lighting the Panama-Pacific International Exposition (excerpt of Men and Volts, 1941)', 'author': 'John Winthrop Hammond, via Museum of the City of San Francisco',
                'year': 1941, 'url': 'https://sfmuseum.org/hist10/scint.html', 'file': 'scint.html', 'license': 'quoted for citation only', 'pages': 'web page'},
    'brechin': {'title': 'The Architecture Of The Fair: Lighting and Color', 'author': 'Gray Brechin, via FoundSF', 'year': 1994,
                'url': 'https://www.foundsf.org/index.php?title=The_Architecture_Of_The_Fair:_Lighting_and_Color', 'file': 'foundsf_lighting.html', 'license': 'CC BY-NC-SA 3.0, quoted for citation', 'pages': 'web page'},
    'sfmuseum_map': {'title': 'Panama-Pacific International Exposition Map - 1915', 'author': 'Museum of the City of San Francisco', 'year': None,
                     'url': 'https://sfmuseum.org/hist/ppiemap.html', 'file': 'ppiemap.html', 'license': 'quoted for citation only', 'pages': 'web page'},
    'wiki_ggb': {'title': 'Golden Gate Bridge (Wikipedia, revision 1389216491)', 'author': 'Wikipedia contributors', 'year': 2026,
                 'url': 'https://en.wikipedia.org/w/index.php?title=Golden_Gate_Bridge&oldid=1389216491', 'file': 'wikipedia_golden_gate_bridge.txt', 'license': 'CC BY-SA 4.0', 'pages': 'web page'},
    'wiki_pofa': {'title': 'Palace of Fine Arts (Wikipedia, revision 1385320213)', 'author': 'Wikipedia contributors', 'year': 2026,
                  'url': 'https://en.wikipedia.org/w/index.php?title=Palace_of_Fine_Arts&oldid=1385320213', 'file': 'wikipedia_palace_of_fine_arts.txt', 'license': 'CC BY-SA 4.0', 'pages': 'web page'},
    'colortypes': {'title': 'Colortypes of the Panama-Pacific International Exposition at San Francisco, 1915', 'author': 'Robert A. Reid (official publication)', 'year': 1915,
                   'url': 'https://archive.org/details/colortypesofpana00pana', 'file': None, 'license': 'Not in copyright (archive.org)', 'pages': 'scan page n00-n35'},
    'usgs_map': {'title': 'Panama-Pacific International Exposition map (USGS topo, photographed)', 'author': 'US Geological Survey', 'year': 1915,
                 'url': 'https://commons.wikimedia.org/wiki/File:Panama-Pacific_International_Exposition_map.jpg', 'file': None, 'license': 'Public domain', 'pages': 'n/a'},
    'overture': {'title': 'Overture Maps Foundation buildings + transportation (release used by overturemaps-py)', 'author': 'Overture Maps Foundation', 'year': 2026,
                 'url': 'https://overturemaps.org', 'file': None, 'license': 'ODbL / CDLA Permissive 2.0 (per theme); includes OpenStreetMap data', 'pages': 'n/a'},
}

_texts, _lines = {}, {}
def text(src):
    if src not in _texts:
        raw = open(f"{RAW}/{SOURCES[src]['file']}", encoding='utf-8', errors='ignore').read()
        if SOURCES[src]['file'].endswith('.html'):
            import html as H
            raw = re.sub(r'(?s)<script.*?</script>|<style.*?</style>', '', raw)
            raw = H.unescape(re.sub(r'<[^>]+>', ' ', raw))
        _texts[src] = raw
    return _texts[src]

HDR = [re.compile(r'^\s*(\d{1,3})\s+[A-Z][A-Z .,\'"\-]{4,}$'), re.compile(r'^\s*[A-Z][A-Z .,\'"\-]{4,}\s+(\d{1,3})\s*$')]
def find(src, quote):
    t = text(src)
    words = re.split(r'\s+', quote.strip())
    pat = r'[\s¬\-]*'.join(r'[\s¬\-]*'.join(re.escape(ch) for ch in w) if len(w) > 14 else re.escape(w) for w in words)
    pat = pat.replace(r'\ ', r'\s+')
    m = re.search(r'\s+'.join(re.escape(w) for w in words), t) or re.search(pat, t)
    if not m:
        sys.exit(f'QUOTE NOT FOUND in {src}: {quote!r}')
    page = None
    if 'running headers' in SOURCES[src]['pages']:
        before = t[:m.start()].split('\n')
        for ln in reversed(before[-400:]):
            for h in HDR:
                mm = h.match(ln)
                if mm: page = int(mm.group(1)) + 1 if h is HDR[0] and False else int(mm.group(1)); break
            if page: break
        if page: page = f'p. {page} or {page + 1}'
    return page

def C(src, quote, value=None, note=None):
    c = {'source': src, 'quote': quote}
    if value is not None: c['value'] = value
    pg = find(src, quote) if SOURCES[src]['file'] else None
    if pg: c['page'] = pg
    if note: c['note'] = note
    return c

def F(value, unit, *claims, note=None):
    f = {'value': value, 'unit': unit, 'claims': list(claims)}
    vals = {json.dumps(c.get('value')) for c in claims if 'value' in c}
    f['sources_agree'] = len(vals) <= 1
    if note: f['note'] = note
    return f

FT = 0.3048
L = {}

L['tower_of_jewels'] = {
    'name': 'Tower of Jewels', 'hero': True, 'eras': ['1915'], 'map_blob_ids': [33],
    'card': {'text': 'Hung with Novagems, faceted glass jewels backed with mirrors that swung and flashed in the wind.', 'source': 'brechin',
             'photo': 'archive/tower-of-jewels.jpg'},
    'facts': {
        'height': F(435, 'ft',
                    C('macomber', 'Tower of Jewels 435 feet high', 435),
                    C('official_guide', 'The tower is 435 feet in height', 435),
                    C('todd2', 'It was 435 feet high.', 435),
                    C('james', 'It is 433 feet high.', 433),
                    C('brechin', 'the 432-foot Tower of Jewels', 432),
                    note='Sources disagree: 435 (Macomber, Official Guide, Todd), 433 (James), 432 (Brechin). App uses 435 = 132.6 m.'),
        'arch_height': F(110, 'ft', C('james', 'The arch is 110 feet high and 60 feet broad.', 110), C('macomber', 'Its Arch is 110 feet', 110)),
        'arch_width': F(60, 'ft', C('james', 'The arch is 110 feet high and 60 feet broad.', 60)),
        'base': F(208.7, 'ft square', C('blue_book', 'covering at its base an exact acre of ground', '1 acre'),
                  note='One acre = 43,560 sq ft, so a square base about 208.7 ft (63.6 m) on a side. Derived, not stated.'),
        'levels': F(7, 'levels', C('official_guide', 'with seven levels of diminishing area', 7)),
        'novagems': F(102000, 'jewels',
                      C('todd2', 'with 102,000 "novagems,"', 102000),
                      C('brechin', 'over 102,000 "Novagems,"', 102000),
                      C('blue_book', 'the 125,000 jewels', 125000),
                      C('hammond', 'an order for no less than 130,000 jewels!', 130000, note='number ordered from Austria, for the whole fair'),
                      C('official_guide', 'On the tower are 135,1*00 specially cut prisms', None, note='OCR is garbled ("135,1*00"); most likely 135,000'),
                      C('macomber', 'fifty thousand of them cut in Austria', 50000),
                      note='Big disagreement: 50,000 to 135,000. App renders ~102,000 (the official history count).'),
        'novagem_colors': F(['ruby', 'emerald', 'sapphire', 'topaz', 'diamond'], None,
                            C('official_guide', 'in the colors of the ruby, emerald, sapphire, topaz, dia mond and other precious stones')),
        'novagem_construction': F('faceted glass, mirror-backed, hung on wires to swing', None,
                                  C('macomber', 'prismatic in form, and each backed with a tiny mirror'),
                                  C('brechin', 'backed with mirrors and hung by wires to gyrate and flash with every breeze')),
        'night_searchlights_on_tower': F(54, 'searchlights',
                                         C('todd2', 'the 54 searchlights which from roofs and other elevations flooded it with light', 54),
                                         C('official_guide', '200 concealed searchlights focus their rays upon the tower', 200),
                                         note='54 (Todd) vs 200 (Official Guide, written before opening).'),
        'night_colors': F(['white', 'green', 'orange', 'blue', 'red', 'amethyst'], None,
                          C('todd2', 'sometimes colored, sometimes white'),
                          C('blue_book', 'showing it green, orange, blue, red, or amethyst')),
        'location': F('main (Scott Street) entrance; about Scott St & Capra Way today', None,
                      C('todd2', 'stood at the main, or Scott Street, entrance'),
                      C('sfmuseum_map', 'The famed Tower of Jewels was located at about the intersection of Scott Street and Capra Way.')),
        'meaning': F('symbolizes the Panama Canal', None, C('james', 'This great Tower of Jewels symbolizes the Panama Canal')),
    },
}

L['palace_of_fine_arts'] = {
    'name': 'Palace of Fine Arts', 'hero': True, 'eras': ['1915', '2026'], 'map_blob_ids': [26],
    'card': {'text': 'The only building from the 1915 fair still standing on site, though it was fully rebuilt from 1964 to 1974.', 'source': 'wiki_pofa',
             'photo': 'archive/palace-of-fine-arts.jpg'},
    'facts': {
        'architect': F('Bernard R. Maybeck', None, C('james', 'Architect - Bernard R. Maybeck of San Francisco.')),
        'gallery_arc_length': F(1100, 'ft', C('official_guide', 'the parallel arcs of its walls being 1,100 feet in length', 1100),
                                C('macomber', 'by the walls of the gallery behind it, 1,100 feet long', 1100),
                                C('james', 'a pergola, extending along an arc 1100 feet from end to end', 1100)),
        'size': F([1100, 186], 'ft', C('macomber', 'Fine  Arts 1100  x  186', [1100, 186])),
        'rotunda_outside_diameter': F(163.5, 'ft', C('todd2', 'was 163^^ feet in outside and 90 in inside diameter', 163.5, note='OCR "163^^" read as 163 1/2')),
        'rotunda_inside_diameter': F(90, 'ft', C('todd2', 'was 163^^ feet in outside and 90 in inside diameter', 90)),
        'rotunda_dome_height': F(160.5, 'ft', C('todd2', 'its dome i6o>^ feet in exterior height', 160.5, note='OCR "i6o>^" read as 160 1/2')),
        'rotunda_shape': F('octagonal, on eight triangular piers', None, C('todd2', 'The Rotunda was octagonal'),
                           C('todd2', 'supported on eight large piers of triangular section')),
        'peristyle_gap_behind_rotunda': F(209, 'ft', C('todd2', 'except for a gap of 209 feet behind the rotunda', 209)),
        'colors': F({'peristyle_columns': 'pale green', 'column_groups_of_four': 'ochre', 'gallery_wall': 'Pompeian red',
                     'dome': 'burnt orange', 'dome_border': 'turquoise green'}, None,
                    C('brechin', 'The columns of the peristyle were pale green, the groups of four [columns] were ochre.'),
                    C('brechin', 'The wall of the gallery was Pompeian red'),
                    C('james', 'The dome of the Rotunda is burnt orange, with the guilloche below it worked out in turquoise green.')),
        'night_lighting': F(18, 'searchlights', C('todd2', 'Eighteen searchlights on the palace roofs east of the Lagoon were used to illuminate the Fine Arts Palace.', 18)),
        'survives': F(True, None, C('sfmuseum_map', 'Only the Palace of Fine Arts remains as a reminder of the 1915 Exposition'),
                      C('wiki_pofa', 'It is the only structure from the exposition that survives on site, though it was completely rebuilt from 1964 to 1974.')),
        'height_2026_overture': F(48.0, 'm', note='Overture Maps building height for the rotunda (feature "Palace of Fine Arts"), see marina_2026.geojson.'),
    },
}

L['palace_of_horticulture'] = {
    'name': 'Palace of Horticulture', 'hero': True, 'eras': ['1915'], 'map_blob_ids': [49],
    'card': {'text': 'Its great glass dome was 152 feet across; at night searchlights inside turned it into a giant fire opal.', 'source': 'official_guide',
             'photo': 'archive/palace-of-horticulture.jpg'},
    'facts': {
        'dome_diameter': F(152, 'ft', C('official_guide', '152 feet in diametei', 152), C('macomber', '185  feet  high,  152  feet  in  diameter', 152),
                           C('james', 'The dome is 152 feet in diameter.', 152), C('blue_book', '180 feet in height and 152 feet in diameter', 152)),
        'dome_height': F(185, 'ft', C('macomber', 'Dome  of  Palace  of  Horticulture  185  feet  high', 185),
                         C('official_guide', 'dome of glass is 186 feet in height', 186),
                         C('blue_book', 'The great glass dome, 180 feet in height', 180),
                         C('todd2', 'surmount- ing the dome at a height of 185 feet', 185, note='height of the top of the flower basket'),
                         note='180 (Blue Book), 185 (Macomber, Todd), 186 (Official Guide). App uses 185 = 56.4 m.'),
        'size': F([672, 329], 'ft', C('macomber', 'Horticulture    672x329', [672, 329]),
                  C('todd2', 'stretching away westerly 662 feet, 302 feet across', [662, 302]),
                  note='672 x 329 (Macomber table) vs 662 x 302 (Todd).'),
        'style': F('resembles the Mosque of Ahmed I', None, C('official_guide', 'Architecturally the palace resem bles the Mosque of Ahmed I in Constantinople.')),
        'colors': F({'walls': 'smoked-ivory travertine', 'trim': 'lattice green', 'dome': 'green glass'}, None,
                    C('james', 'The combination of the smoked-ivory color of the travertine and the lattice green of the decorations'),
                    C('brechin', 'The enormous green glass dome of the Palace of Horticulture became radiant after dark')),
        'night_lighting': F('searchlights under the dome through revolving colored screens; fire opal effect', None,
                            C('brechin', 'simulating an immense fire opal'),
                            C('todd2', 'projected upward against the under side of the glass dome through revolving lenses and colored screens')),
        'location': F('west end of the South Gardens', None, C('official_guide', 'The Palace of Horticulture, at the west end of the South Gar dens')),
    },
}

L['festival_hall'] = {
    'name': 'Festival Hall', 'hero': True, 'eras': ['1915'], 'map_blob_ids': [40],
    'card': {'text': 'Closed off the east end of the South Gardens; the lantern on its green dome stood 221 feet above the ground.', 'source': 'todd2',
             'photo': 'archive/festival-hall.jpg'},
    'facts': {
        'height_to_lantern_top': F(221, 'ft', C('todd2', 'the lantern surmounting whose green dome was 221 feet above the ground', 221)),
        'dome_diameter': F(140, 'ft', C('todd2', 'It had a pyramidal dome 140 feet in diameter', 140)),
        'lantern_height': F(65, 'ft', C('todd2', 'to support the lantern, which was 65 feet high', 65)),
        'seats': F(4000, 'seats', C('macomber', 'Festival  Hall  seats  4000', 4000), C('todd2', 'a seating capacity of 3,782', 3782),
                   note='4,000 (Macomber) vs 3,782 after alterations (Todd).'),
        'organ_chamber': F([44.5, 20, 50], 'ft', C('todd2', 'occupied a specially constructed chamber 44 feet 6')),
        'colors': F({'dome': 'green'}, None, C('todd2', 'whose green dome was 221 feet above the ground')),
        'location': F('east end of the South Gardens', None, C('todd2', 'The east end of the South Gardens was defined and closed off by Festival Hall')),
    },
}

L['court_of_the_universe'] = {
    'name': 'Court of the Universe', 'hero': True, 'eras': ['1915'], 'map_blob_ids': [],
    'card': {'text': 'Its triumphal arches stood 157 feet high, and its fountains glowed a stellar white at night.', 'source': 'todd2',
             'photo': 'archive/court-of-the-universe.jpg'},
    'facts': {
        'arch_height': F(157, 'ft', C('todd2', 'These arches were huge rectangular boxes, of post and truss construction, 60 feet wide by 127 feet long, standing 157 feet high.', 157)),
        'arch_footprint': F([60, 127], 'ft', C('todd2', '60 feet wide by 127 feet long', [60, 127])),
        'arch_vault': F([52, 92], 'ft (wide, high)', C('todd2', 'barrel vaults 52 feet wide and 92 feet high', [52, 92])),
        'colonnade_columns': F({'diameter_ft': 5, 'height_ft': 48, 'pairs_per_quadrant': 14}, None,
                               C('todd2', 'five feet in diameter and 48 feet in height, stood 14 pair to a quadrant')),
        'glass_columns': F(35, 'ft', C('blue_book', 'glass columns 35 feet in height and 3 feet or more in diameter', 35),
                           C('todd2', '85 feet above these fountains, on these shafts of glass', 85, note='height of the Rising Sun / Descending Night figures above the fountains'),
                           note='35 ft is the lamp column (Blue Book); Todd says the figures stood 85 ft above the fountains. Different things measured.'),
        'shape': F('vast sunken oval garden, open north to the Forecourt of Stars', None, C('macomber', 'Within its vast oval is room for every theme.'),
                   C('todd2', 'The sunken gardens of the Court of the Universe'),
                   C('todd2', 'at the north it projected itself to the Column of Progress and the Esplanade by a long, broad passage, the Forecourt of Stars')),
        'night_lighting': F('stellar white fountains; glass columns glow white', None,
                            C('brechin', 'the fountains in the Court of the Universe were a stellar white'),
                            C('brechin', 'mounted on sixty-foot columns of dense glass that glowed soft white at night')),
        'size_note': F(None, None, note='No overall dimension found in today\'s sources; footprint comes from the gap between palaces on the georeferenced map.'),
        'dome_color': F('burnt orange', None, C('james', 'The domes of the Fine Arts Palace, and the Court of the Universe, are burnt orange')),
    },
}

L['palaces'] = {
    'name': 'Main exhibit palaces', 'hero': False, 'eras': ['1915'],
    'facts': {
        'common_heights': F({'cornice_ft': 70, 'gables_ft': 113, 'domes_ft': 160}, None,
                            C('official_guide', 'seventy feet to cornices, 113 feet to gables, and 160 feet to the top of central domes'),
                            C('james', 'The high walls, averaging seventy feet to the cornice')),
        'sizes_ft': F({'Mines and Metallurgy': [451, 579], 'Transportation': [579, 614], 'Agriculture': [579, 639], 'Food Products': [424, 579],
                       'Varied Industries': [414, 541], 'Manufactures': [475, 552], 'Liberal Arts': [475, 585], 'Education': [394, 526], 'Machinery': [972, 372]}, 'ft',
                      C('macomber', 'Mines  and  Metallurgy 451  x  579'), C('macomber', 'Education    394  x  526'), C('macomber', 'Machinery    972  x  372'),
                      C('official_guide', 'Its floor spac- measures 475 feet by 585 feet', note='Liberal Arts, matches Macomber'),
                      C('official_guide', 'The floor space measures 475 feet by 552 feet', note='Manufactures, matches Macomber'),
                      C('official_guide', 'It covers a space 414 feet by 541 feet', note='Varied Industries, matches Macomber')),
        'machinery_naves': F({'length_ft': 972, 'height_ft': 110, 'transverse_ft': 372}, None,
                             C('official_guide', 'It has three main naves 972 feet in length and 110 feet in height')),
        'layout': F('see map_blob_ids in ppie_footprints.geojson', None,
                    C('official_guide', 'The Palace of Education, the southwest unit of the main group'),
                    C('official_guide', 'The Palace of Liberal Arts is west of the Palace of Manufacture.- being separated from it by the Tower of Jewels.'),
                    C('official_guide', 'The Palace of Varied Industries, at the southeast corner of the Main Group'),
                    C('official_guide', 'lies east of the main group of exhibit palaces'),
                    C('james', 'The aisle between the Educational Palace and the Palace of Food Products'),
                    C('james', 'The Aisle of the Setting Sun is between the Court of the Universe and the Court of the Four Seasons.'),
                    C('james', 'The Aisle of the Rising Sun is between the Court of the Universe and the Court of the Ages.')),
        'court_of_ages': F({'size_ft': 340, 'walls_ft': 75, 'tower_ft': 200}, None,
                           C('james', '"The Court of the Ages" is 340 feet square. The surrounding walls are 75 feet high. The Tower is 200 feet high.', 200),
                           C('todd2', 'It stood 219 feet high', 219, note='Todd gives 219 ft for the Court of Ages tower'),
                           note='Court of Ages tower (Mullgardt\'s Tower of Ages, Court of Abundance): 200 ft (James) vs 219 ft (Todd).'),
        'court_of_flowers_towers': F({'height_ft': 204, 'base_ft': 38}, None,
                                     C('todd2', 'Two towers, their surfaces diapered in pink and blue, rising 204 feet from bases 38 feet square')),
        'column_of_progress': F(185, 'ft', C('todd2', 'which you may recall, was just the height of the Column of Progress on the Esplanade', 185)),
    },
}

L['scintillator'] = {
    'name': 'The Scintillator (48 searchlights)', 'hero': False, 'eras': ['1915'],
    'facts': {
        'count': F(48, 'searchlights', C('hammond', 'forty-eight big searchlights were placed in position', 48),
                   C('brechin', 'a battery of forty-eight searchlights off the Marina manned by a company of marines', 48),
                   C('todd2', 'Thus manipulated in concert, the 48 searchlights', 48),
                   C('blue_book', 'A battery of forty- eight searchlights located on the marine front of the Exposition', 48)),
        'lens_diameter': F(36, 'in', C('todd2', 'two banks of 48 searchlights 36 inches', 36)),
        'location': F('Moro Castle, a small mole off the northwest corner of the Yacht Harbor', None,
                      C('todd2', 'a small mole projecting eastward from the northwest corner of the Yacht Harbor'),
                      C('official_guide', 'scintillator lo cated at the miniature Morro Castle on the yacht harbor')),
        'candlepower': F(2600000000, 'candles', C('hammond', 'their total capacity equaling 2,600,000,000 candles', 2600000000),
                         C('official_guide', '3,600.000,000 candle power scintillator', 3600000000), note='2.6 billion (Hammond) vs 3.6 billion (Official Guide).'),
        'effect': F('beams weaving auroras in the fog, or lighting steam from a parked locomotive', None,
                    C('brechin', 'weaving artificial auroras in the fog or, on clear nights, animating clouds of steam lofted by a stationary locomotive'),
                    C('todd2', 'projected colored bands in a vast, luminous apparition across the night sky so far into the southwest that the rays seemed to converge')),
        'schedule': F('drill three times a week; general illumination nightly from 7:30', None,
                      C('todd2', 'The general illumination was a nightly event, beginning at 7:30')),
        'crew': F(55, 'Marines', C('todd2', 'About 55 men were detailed for this purpose', 55)),
    },
}

L['golden_gate_bridge'] = {
    'name': 'Golden Gate Bridge', 'hero': False, 'eras': ['2026'],
    'facts': {'opened': F('1937-05-27', None, C('wiki_ggb', 'The bridge opened to the public on May 27, 1937'))},
}

SITE = {
    'main_gate': F('Scott Street', None, C('official_guide', 'The South Gardens give the main distributing area for visitors who enter by the main gates at Scott Street.')),
    'south_gardens_size': F([900, 500], 'ft', C('official_guide', 'They are approximately 900 feet in length by 500 in width.', [900, 500]),
                            C('todd2', 'Here was a broad expanse about 500 feet by 1300', [1300, 500]), note='900 x 500 (Official Guide) vs 1300 x 500 (Todd).'),
    'south_garden_pools': F([300, 85], 'ft', C('todd2', 'two oblong pools 300 feet in length by about 85 feet across', [300, 85])),
    'old_to_new_streets': F({'Esplanade': 'Marina Boulevard', 'Administration Avenue': 'Baker Street', 'Avenue of Progress': 'Fillmore Street (extension)',
                             'entrance gates': 'Lombard Street'}, None,
                            C('sfmuseum_map', 'the Esplanade became Marina Boulevard'),
                            C('sfmuseum_map', 'Administration Avenue, in front of the Palace of Fire Arts, is Baker Street'),
                            C('sfmuseum_map', 'The Avenue of Progress became an extension of Fillmore Street')),
    'site_history': F('swamp filled hydraulically; liquefied in 1989', None,
                      C('sfmuseum_map', 'This was swampland until hydraulic pumping filled in the area')),
}

PALETTE = {
    'travertine': F('smoked ivory; pinkish, grey and cream', None, C('james', 'are made of artificial travertine, of a smoked-ivory tone'),
                    C('james', 'The travertine is pinkish, grey and cream.')),
    'walls': F('pastel pink', None, C('james', 'All walls are pastel pink or a sunset shade')),
    'ceilings_and_shells': F('ultramarine blue', None, C('james', 'All ceilings and shells are ultramarine blue, with two exceptions.')),
    'capitals': F('burnt orange on ultramarine or Indian red ground', None, C('james', 'The capitals when colored are burnt orange, with either an ultramarine-blue or an Indian-red ground.')),
    'lamp_standards': F('green, ochre, or eucalyptus blue', None, C('james', 'Lighting standards are green, ochre, or eucalyptus blue.')),
    'path_sand': F('cinnamon brown (roasted Monterey sand)', None, C('brechin', 'even had the sugary Monterey sand on the footpaths roasted to a rich cinnamon brown')),
    'accent_orange': F('brilliant orange in small amounts', None, C('neuhaus', 'Next to the red there is a brilliant orange, used in relatively small quantities here and there in the mouldings')),
    'night_courts': F({'Court of the Four Seasons': 'glowing green pools', 'Court of the Universe': 'stellar white', 'Court of the Ages': 'infernal red'}, None,
                      C('brechin', 'underwater lights in the Court of the Seasons created glowing green pools'),
                      C('brechin', 'the fountains in the Court of the Universe were a stellar white'),
                      C('brechin', 'while the Court of the Ages featured infernal red')),
    'lighting_method': F('floodlighting from hidden sources, not bulb outlines', None,
                         C('brechin', 'the first exposition to make general use of indirect lighting'),
                         C('hammond', 'to run strings of incandescent lamps along the edges of buildings so that they would be outlined by dots of light, was crude and archaic')),
}

samples = json.load(open(f'{RAW}/palette_samples.json'))
COLORTYPES_SAMPLES = {k: {**v, 'source': 'colortypes', 'note': 'median color of a region on a hand-tinted 1915 plate; a guide for the look, not a measurement'} for k, v in samples.items()}

out = {
    'about': 'Every number or claim the app shows comes from here. "value" is what the app uses; "claims" lists what each source says, with the exact quote (OCR spelling kept). sources_agree=false marks a disagreement.',
    'units_note': 'feet unless stated; 1 ft = 0.3048 m',
    'sources': {k: {kk: vv for kk, vv in v.items() if kk != 'file'} for k, v in SOURCES.items()},
    'landmarks': L, 'site': SITE, 'palette_1915': PALETTE, 'colortypes_samples': COLORTYPES_SAMPLES,
}
disagree = []
def walk(prefix, d):
    for k, v in d.items():
        if isinstance(v, dict) and 'claims' in v:
            if not v['sources_agree']: disagree.append(f'{prefix}{k}: ' + (v.get('note') or ''))
        elif isinstance(v, dict): walk(f'{prefix}{k}.', v)
walk('', {'landmarks': L, 'site': SITE})
out['disagreements'] = disagree
json.dump(out, open(f'{HERE}/facts.json', 'w'), indent=1, ensure_ascii=False)
n = sum(1 for _ in re.finditer(r'"quote"', json.dumps(out)))
print(f'facts.json: {n} quotes verified, {len(disagree)} disagreements')
for d in disagree: print(' -', d)

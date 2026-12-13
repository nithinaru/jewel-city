# Data

Everything the app knows about 1915 and 2026 lives here. Raw downloads (books, map, Overture dumps) go in `data/raw/`, which is gitignored. Scripts in `data/scripts/` rebuild everything from those.

## Files

| file | what it is |
|---|---|
| `facts.json` | Every landmark fact with its source, exact quote and page. 134 quotes, each one checked against the downloaded source text by `build_facts.py` (the script fails if a quote isn't found). |
| `ppie_footprints.geojson` | 1915 buildings traced off the USGS map and georeferenced. 56 features, 14 named (8 main palaces, Machinery, Fine Arts, Horticulture, Festival Hall, Tower of Jewels, Court of the Universe). |
| `marina_2026.geojson` | 3,915 modern buildings from Overture Maps with heights (3,797 real heights, 4 from floor count, 114 guessed at 8 m and flagged `height_from: "estimated"`). |
| `control_points.json`, `georef_fit.json` | Georeferencing inputs and the fitted transform + errors. |
| `check_overlay.png` | Sanity map: 2026 buildings (gray), traced 1915 shapes (orange), book-size palace rectangles (red). |
| `../public/archive/` | 5 small public-domain Colortypes thumbnails for the info cards, credits in `CREDITS.md`. |

## Sources (all checked)

- **1915 map**: USGS topo of the exposition site, photographed (Wikimedia Commons, public domain). It's a phone photo of a small-scale map, which limits accuracy (see below).
- **Old-to-new street key**: sfmuseum.org/hist/ppiemap.html. Verified; gives the Tower of Jewels at about Scott St & Capra Way.
- **Books**: James, *Palaces and Courts* (Gutenberg 5620); Neuhaus, *Art of the Exposition* (Gutenberg 5771). Both verified, but they have almost no dimensions. So I added: Macomber, *The Jewel City* (1915, has a full statistics table); the *Official Guide* (1915); the *Blue Book* (1915); Todd, *Story of the Exposition* vol. 2 (1921 official history). All public domain on archive.org.
- **Colors**: *Colortypes of the PPIE* (archive.org, 1915) for sampled swatches; Guérin's palette as described by James and Neuhaus; Brechin on FoundSF.
- **Lighting**: sfmuseum.org/hist10/scint.html (Hammond, *Men and Volts*) and FoundSF (Brechin). Both verified. Todd vol. 2 has the most detail (Scintillator location, 54 searchlights on the tower).
- **2026**: Overture Maps buildings + road segments (overturemaps-py, bbox lat 37.797–37.810, lon −122.455 to −122.425). The OpenStreetMap Overpass server was at capacity, so OSM is only in here through Overture.
- **Two Wikipedia pages** (pinned revisions) for 1937 Golden Gate Bridge opening and the 1964–74 Palace of Fine Arts rebuild.

## Georeferencing

Method: the old map has the city street grid south of the fair, and those streets haven't moved. So:

1. `grid_snap.py` slides today's Overture street centerlines over the old map until they sit in the white street channels (a projective fit, optimized over thousands of street samples).
2. `snap_points.py` takes 12 street intersections from that fit and snaps each to the exact crossing on the map. Four northern anchors (the PoFA rotunda and the three Fort Mason piers, all still standing) were measured by eye on zoomed crops.
3. `georef.py` fits one projective transform (homography) to all 16 points and reports the error.

**Error: RMS 19.4 m, max 44.3 m, leave-one-out RMS 32.3 m.** For scale: one pixel on this photo is about 1.8 m, and a single printed street line is 6–8 px (11–15 m) wide, so this is close to what the map itself can give. A 2nd-order polynomial fit was tried (leave-one-out 26.8 m) but it bends straight walls, so the homography is kept.

Anchor: Palace of Fine Arts rotunda, 37.80292, −122.4484 (Overture's rotunda footprint, 48 m tall).

| control point | map px | lat, lon | residual m | leave-one-out m | how |
|---|---|---|---|---|---|
| Lyon St & Greenwich St | 1190, 1026 | 37.797526, -122.447177 | 13.0 | 17.5 | grid fit + snap |
| Divisadero St & Greenwich St | 1402, 1011 | 37.798122, -122.442488 | 23.9 | 27.7 | grid fit + snap |
| Fillmore St & Greenwich St | 1736, 973 | 37.798961, -122.435886 | 11.1 | 12.6 | grid fit + snap |
| Laguna St & Greenwich St | 1982, 954 | 37.799588, -122.430952 | 6.1 | 6.9 | grid fit + snap |
| Van Ness Ave & Greenwich St | 2325, 926 | 37.800399, -122.424574 | 12.1 | 17.7 | grid fit + snap |
| Scott St & Lombard St | 1477, 940 | 37.799268, -122.441009 | 11.0 | 12.3 | grid fit + snap |
| Laguna St & Chestnut St | 1967, 845 | 37.801447, -122.431327 | 9.4 | 10.6 | grid fit + snap |
| Van Ness Ave & Francisco St | 2306, 783 | 37.803278, -122.425157 | 44.3 | 59.5 | grid fit + snap (fair edge, weakest point) |
| Baker St & Union St | 1278, 1110 | 37.795835, -122.445422 | 7.9 | 10.2 | grid fit + snap |
| Steiner St & Union St | 1665, 1076 | 37.796886, -122.437152 | 22.0 | 26.3 | grid fit + snap |
| Gough St & Union St | 2168, 1054 | 37.798140, -122.427288 | 10.6 | 15.2 | grid fit + snap |
| Fillmore St & Lombard St | 1730, 917 | 37.799896, -122.436075 | 21.0 | 24.2 | grid fit + snap |
| PoFA rotunda (anchor) | 1108, 728 | 37.802920, -122.448400 | 26.3 | 87.2 | by eye, between gallery arc and lagoon |
| Fort Mason Pier 1 | 1931, 435 | 37.807927, -122.432412 | 18.0 | 25.7 | by eye |
| Fort Mason Pier 2 | 1980, 422 | 37.808264, -122.431346 | 4.3 | 6.3 | by eye |
| Fort Mason Pier 3 | 2030, 422 | 37.808198, -122.430230 | 25.9 | 37.2 | by eye |

The rotunda's leave-one-out is big (87 m) because it's the only point in the far west; with it in, the traced gallery lands right on today's gallery (see `check_overlay.png`).

**Independent checks** (not used in the fit):
- Tower of Jewels lands at 37.802457, −122.441167, 44 m from Scott St & Capra Way where sfmuseum puts it.
- Traced palace sizes vs. Macomber's 1915 table: Machinery −5%, Mines 0%, Transportation +6% by area. That also confirms which shape is which.

## Footprints: what to use for 3D

The map's ink spreads, so most traced shapes come out ~30% bigger than the 1915 book sizes:

| palace | book ft | traced ft | area |
|---|---|---|---|
| Mines and Metallurgy | 451x579 | 415x630 | +0% |
| Transportation | 579x614 | 597x631 | +6% |
| Machinery | 372x972 | 359x953 | −5% |
| Agriculture | 579x639 | 633x751 | +29% |
| Food Products | 424x579 | 453x692 | +28% |
| Varied Industries | 414x541 | 493x591 | +30% |
| Manufactures | 475x552 | 523x653 | +30% |
| Liberal Arts | 475x585 | 505x723 | +31% |
| Education | 394x526 | 497x663 | +59% |
| Horticulture | 329x672 | 422x784 | +50% |
| Fine Arts gallery (curved) | 186x1100 | 327x937 | +50% |

So each named palace also has `rect_book_m`: the book size, at the traced center, on one shared fair axis (**7.3°**, the median of the traced shapes, which wobble 1–12° because the map is a photo). **Use `rect_book_m` for massing**, and cut the Court of the Universe circle out of the four palaces around it (they had curved corners there).

- **Court of the Universe**: a circle fitted to the curved notches of the four palaces around it: center 37.803862, −122.441252, radius 117 m (~765 ft across). Derived from the map; no source gives its overall size. Marked `derived: true`.
- **Palace of Fine Arts gallery**: use the traced arc (it matches today's building), 186 ft deep per Macomber.
- **Heights** come from `facts.json` (`height_source` on each feature). Main palaces: 70 ft cornice, 113 ft gables, 160 ft domes (Official Guide). The PoFA gallery wall height isn't in any source; only the rotunda (160.5 ft) is.
- 42 traced shapes are left `Unidentified 1915 building` (state and foreign pavilions west of the PoFA, small structures). They have no height on purpose; naming them would be guessing.

## Where sources disagree

Kept in `facts.json` under `disagreements`, with every value and who says it:

- **Tower of Jewels height**: 435 ft (Macomber, Official Guide, Todd), 433 (James), 432 (Brechin). App uses 435.
- **Novagem count**: 50,000 (Macomber), 102,000 (Todd, Brechin), 125,000 (Blue Book), 130,000 ordered (Hammond), "135,1*00" garbled OCR (Official Guide). App uses ~102,000.
- **Searchlights on the tower**: 54 (Todd) vs 200 (Official Guide, written before opening).
- **Horticulture dome height**: 180 (Blue Book), 185 (Macomber, Todd), 186 (Official Guide). Size: 672x329 (Macomber) vs 662x302 (Todd).
- **Festival Hall seats**: 4,000 (Macomber) vs 3,782 after alterations (Todd).
- **Court of Ages tower**: 200 ft (James) vs 219 ft (Todd).
- **Scintillator candlepower**: 2.6 billion (Hammond) vs 3.6 billion (Official Guide).
- **South Gardens**: 900x500 ft (Official Guide) vs 1300x500 (Todd).
- The 48 Scintillator searchlights: all four sources agree.

## Colors

`facts.json > palette_1915` has Guérin's scheme from the texts (smoked-ivory travertine, pastel pink walls, ultramarine ceilings, burnt-orange domes and capitals, cinnamon-roasted path sand). `colortypes_samples` has median colors from regions on the 1915 hand-tinted plates (`scripts/palette.py` lists the exact page + pixel box). They're a guide for the look, not measurements: hand tinting is approximate.

## Rebuild

```bash
cd data
uvx overturemaps download --bbox=-122.460,37.795,-122.420,37.812 -f geojson --type=building -o raw/overture_buildings.geojson   # + --type=segment, --type=water
uv run --with numpy --with scipy --with pillow --with opencv-python-headless python scripts/grid_snap.py
uv run --with numpy --with pillow --with opencv-python-headless python scripts/snap_points.py
uv run --with numpy --with pillow python scripts/georef.py raw/crops/overlay.png
uv run --with numpy --with pillow --with opencv-python-headless python scripts/extract_blobs.py
uv run --with numpy --with pillow python scripts/palette.py
python3 scripts/build_facts.py
uv run --with numpy --with pillow --with opencv-python-headless python scripts/footprints.py
uv run --with shapely python scripts/marina_2026.py
uv run --with numpy --with pillow python scripts/archive_images.py
uv run --with numpy --with pillow python scripts/check_plot.py
```

The raw downloads are listed in `facts.json > sources` with URLs.

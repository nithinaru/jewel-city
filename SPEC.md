# Jewel City, 1915

## The wow moment
You stand at street level at golden hour under the 435-ft Tower of Jewels, glass jewels glinting, press one key and the whole 1915 fair melts into today's Marina District around you, then back. Then night falls and 48 searchlight beams fan out into the fog.

## Who it's for
People on X who love history, cities, maps and pretty 3D. No install, works on a phone.

## Acceptance criteria
Each one is a feature in `features.json` with a real browser test in `tests/`.

1. **Title + drop-in.** Opening `/` shows a short title screen ("Jewel City, 1915" + a Play button) within 5 s. Pressing Play drops you at street level in front of the Tower of Jewels within 5 s on desktop. No console errors.
2. **Walk + camera.** WASD/arrows walk, Shift runs (clearly faster), mouse drag looks around. A third-person camera follows smoothly and never ends up inside a building.
3. **Solid world + soft border.** You can't walk through buildings. You can't walk off the world either: past the fair the world fades into haze, movement slows and you're gently steered back toward the center. No visible wall, you never stop dead.
4. **Time of day.** T (or the time button) cycles golden hour → blue hour → night. The sun, shadows, sky and lights all change together, and the corner label says which. Night has to look like the 1915 night photos:
   - the tower glows bright white with a soft halo (not matte cream);
   - the Novagems visibly shimmer;
   - the sky is near-black, not saturated blue, with a purple haze down at the beam bases.
5. **Night beams + gems.** At night in 1915, 48 searchlight beams are visible in the fog, and the Tower of Jewels' Novagems (10,000+) shimmer.
6. **Era morph.** E (or the era button) morphs the whole world between 1915 and 2026 in about 2-3 s with no loading pause. Modern Marina buildings dissolve, the palaces rise, and the Golden Gate Bridge fades out in 1915. The Palace of Fine Arts stays in both eras.
7. **Shareable URLs.** `?era=1915|2026`, `?time=golden|blue|night` and `?spot=<landmark>` load that state directly (no title screen).
8. **Landmark cards.** Walking within ~25 m of a hero landmark (Tower of Jewels, Palace of Fine Arts, Palace of Horticulture, Festival Hall, Court of the Universe) shows its card: name, one sourced sentence from facts.json, an archival photo + credit. It hides when you walk away.
9. **Phones.** On a phone there's an on-screen joystick to walk and drag to look. Aim for 30+ fps on a recent iPhone. The test checks the controls work; frame rate is measured as a proxy on the M3 GPU at the phone's viewport, and checked by hand on a real iPhone.
10. **Film mode.** `?film=1` plays a fixed 20-25 s camera move with no character, frame-for-frame the same every run:
    - starts at street level at golden hour in 2026;
    - morphs to 1915;
    - stays low the whole way (eye height to ~4 m, no aerial), a walking-pace push up the garden toward the Tower of Jewels;
    - night falls;
    - ends on the beams and the lit tower, tilting up to the crown.
11. **Fast + light.** 50+ fps on an M3 MacBook at 1440p while walking. Total download under 25 MB.
12. **Sources.** A small corner link opens a sources page listing every source and image credit from facts.json.

## Test hooks
Tests read state from `window.__jc`. It's read-only state plus `teleport` and `project` for setup. It never fakes rendering. Pixel checks use real screenshots.
- `era` "1915"|"2026"
- `eraT` (1 = fully 1915)
- `time`
- `player` {x, y, z}
- `yaw`
- `camera` {x, y, z}
- `card` (landmark id or null)
- `beams` (visible beam count)
- `gems` (instance count)
- `inside(x, z)` (inside a building collider?)
- `teleport(x, z, yaw)`
- `project(x, y, z)` (to screen px)
- `film` {t, duration}
- `character` (is the walker drawn?)
- `sun` {elevation, intensity}
- `lamps` (0..1)
- `layers` {palaces, marina, bridge, fineArts}, each 0..1 visible
- `border` {x, z, r0, r1}: the fade starts at r0, and r1 is the most you can ever reach

Yaw: forward = (-sin yaw, 0, -cos yaw), so yaw 0 faces north toward the bay.

Tests run on the real GPU (Metal) against a production build on port 3101.

## Out of scope (today)
Building interiors, the Art Smith biplane, the Aeroscope, address search, share cards, multiplayer, sound, the Zone, character customization.

## Look
Approved on 2026-12-13: `shots/look-{golden,night}-{desktop,mobile}.png`, compared against the refs in `shots/compare-*.png`. The refs and what we take from each are in `refs/README.md`. Stylized geometry, realistic light. Warm 1915 (ivory travertine, Guérin palette, amber + fire-opal light) vs cool 2026 (blue-gray concrete, sodium streetlights). Never bloom soup, neon, rainbow, starfield, lens flares, or fake history.

## Stack
- Next.js + React Three Fiber + drei + three, postprocessing.
- Own capsule-vs-footprint collision.
- Custom shaders for beams, gem glint, era dissolve and border fade.
- Deployed on Vercel (`*.vercel.app`).

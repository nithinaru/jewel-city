# Jewel City, 1915

## The wow moment
You stand at street level at golden hour under the 435-ft Tower of Jewels, glass jewels glinting, press one key and the whole 1915 fair melts into today's Marina District around you, then back. Then night falls and 48 searchlight beams fan out into the fog.

## Who it's for
People on X who love history, cities, maps and pretty 3D. No install, works on a phone.

## Acceptance criteria
Each one is a feature in `features.json` with a real browser test in `tests/`. v2 (launch build) rewrote 2, 3, 6, 9, 10, 11, 12 and added 13-16.

1. **Title + drop-in.** Opening `/` shows a short title screen ("Jewel City, 1915" + a Play button) within 5 s. Pressing Play drops you at street level by the main (Scott St) gate, facing the Tower of Jewels, within 5 s on desktop. No console errors.
2. **Minecraft-feel walking.** Click the view to lock the pointer (mouse looks around, a sensitivity setting, Esc lets go); no drag-to-look on desktop. WASD/arrows walk briskly (4+ m/s), Shift is a real sprint (~2x), you're up to speed in a fraction of a second and stop without sliding. The third-person camera follows smoothly and never ends up inside a building.
3. **Solid world + soft border.** Collision comes from the real geometry of every building, per era: you can't walk through walls, but the Tower of Jewels' arch is open at ground level and walkable. You can't walk off the world either: past the fair it fades into haze, movement slows and you're steered back. No visible wall.
4. **Time of day.** T (or the time button) cycles golden hour → blue hour → night. The sun, shadows, sky and lights all change together, and the corner label says which. Night has to look like the 1915 night photos:
   - the tower glows bright white with a soft halo (not matte cream);
   - the Novagems visibly shimmer;
   - the sky is near-black, not saturated blue, with a purple haze down at the beam bases.
5. **Night beams + gems.** At night in 1915, 48 searchlight beams are visible in the fog, and the Tower of Jewels' Novagems (10,000+) shimmer.
6. **Era morph.** E (or the clear "1915 ⇄ 2026" switch, current year big) morphs the whole world between 1915 and 2026 in about 2-3 s, as a wave out from where you stand, and you keep control throughout. No hitch: no frame over 100 ms during an era or time switch (shaders + both eras are prebuilt, env maps baked once). Collision swaps with the era, and if the new era puts a wall where you stand you're moved to the nearest safe spot. Modern Marina buildings dissolve, the palaces rise, the Golden Gate Bridge is 2026 only, the Palace of Fine Arts stays in both.
7. **Shareable URLs.** `?era=1915|2026`, `?time=golden|blue|night` and `?spot=<landmark>` load that state directly (no title screen).
8. **Landmark cards.** Walking within ~25 m of a hero landmark (Tower of Jewels, Palace of Fine Arts, Palace of Horticulture, Festival Hall, Court of the Universe) shows its card: name, one sourced sentence from facts.json, an archival photo + credit. It hides when you walk away.
9. **Phones.** On-screen joystick to walk, drag to look, a fly button (tap to take off, tap to land). Aim for 30+ fps on a recent iPhone; measured as a proxy on the M3 GPU at the phone's viewport, and checked by hand on a real iPhone.
10. **Film mode.** `?film=1` plays a fixed 20-25 s shot, frame-for-frame the same every run:
    - opens low across the Palace of Fine Arts lagoon in the 2026 Marina at golden hour (the one building still standing);
    - the same shot morphs to 1915: weathered concrete turns to fresh paint, the grown trees shrink back to the fair's plantings;
    - the fairgoer walks to the water and takes off, and the camera chases the glide up over the lagoon and east over the palaces;
    - night falls;
    - ends on the floodlit tower and the beams, with the bay and the Golden Gate strait behind it.
11. **Fast + light.** 60+ fps on the M3 walking and flying at the default 1440×900 window, 50+ at 1440p. Total download under 40 MB.
12. **Sources.** A small corner link opens a sources page listing every source and image credit from facts.json, plus every 3D asset and texture with its license.
13. **Glide.** Elytra-style flight: F (or a double jump) takes off, looking down dives and gains speed, pulling up climbs and loses it, F again or touching the ground lands you.
14. **Map.** A round minimap (top-left) that turns with your heading: building footprints, paths, the bay, landmark pins, your arrow. M (or a tap) opens a full map; clicking a landmark fast-travels there. Works in both eras.
15. **Character.** A real rigged, animated human (X Bot from the three.js examples, Mixamo rig) dressed for 1915 in code: idle, walk, run and a glide pose. At night a lantern in their hand lights the ground around them.
16. **Detail + realism.** CC0 PBR textures (Poly Haven) shipped as KTX2: travertine/plaster on the buildings (triplanar albedo detail, normal, roughness), grass, cinnamon sand, paving, asphalt, sidewalk on the ground. Beaux-arts kit pieces (ribbed domes on windowed drums with lanterns, engaged columns, keystones, stepped cornices, urns). 2026 streets from the real road centerlines with lane paint, crosswalks, curbs, streetlights and parked cars. The bay moves (swell + chop), with boats per era (2026 sailboats + ferries, 1915 steamers + schooners), fog rolling over the Marin Headlands and through the Gate, the Palace of Fine Arts lagoon in both eras, and the city behind: Pacific Heights, Russian/Nob/Telegraph Hill, the Presidio, and in 2026 the downtown skyline.

17. **Keys on the buttons.** Each bottom-right button shows its key: [E] 1915/2026, [T] Time, [F] Fly, [M] Map, [H] Help. The keys work anytime, even with the mouse locked; clicking works when it isn't. A controls card shows on first spawn, fades after a few seconds, and [H] brings it back.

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
- `mode` "walk"|"air"|"glide", `speed` (m/s), `pitch` (rad, + up), `locked` (pointer lock on?)
- `model` "procedural"|"rigged", `pose` (idle/walk/run/air/glide), `lantern` (light intensity)
- `world` {tex (KTX2 maps loaded), houses, boats {1915, 2026}, lamps, cars, fog, lagoon}: counts of what was actually built

Yaw: forward = (-sin yaw, 0, -cos yaw), so yaw 0 faces north toward the bay.

Tests run on the real GPU (Metal) against a production build on port 3101.

## Out of scope (today)
Building interiors, the Art Smith biplane, the Aeroscope, address search, share cards, multiplayer, sound, the Zone, character customization, walking in the backdrop city (it's past the world border).

## Look
Approved on 2026-12-13: `shots/look-{golden,night}-{desktop,mobile}.png`, compared against the refs in `shots/compare-*.png`. The refs and what we take from each are in `refs/README.md`. Stylized geometry, realistic light. Warm 1915 (ivory travertine, Guérin palette, amber + fire-opal light) vs cool 2026 (blue-gray concrete, sodium streetlights). Never bloom soup, neon, rainbow, starfield, lens flares, or fake history.

## Stack
- Next.js + React Three Fiber + drei + three, postprocessing.
- Own collision: a 0.5 m grid per era rasterized from the real triangles, flood-filled so walled-in space counts as inside, plus a height map for flight.
- Custom shaders for beams, gem glint, era dissolve and border fade.
- Deployed on Vercel (`*.vercel.app`).

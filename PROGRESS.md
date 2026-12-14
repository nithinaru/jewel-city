# Progress

## v3 (2026-12-14): the fair running
Order from Nithin's inbox: B ambient life, A.1 interiors, A.2 sculpture, A.4-A.6 people/events/cards, A.3 the Zone last.

- **B, ambient life** (`Life.tsx`): trees and palms sway, clouds, gulls, pigeons that scatter, Fountain of Energy jets, ferry smoke, dust motes, moths, puddles.
- **A.1, interiors you can walk into**:
  - Palace of Transportation (`Halls.tsx`), `?spot=ford-line`: a working Ford line with Model Ts gaining parts as they go and driving out the shipping door, the 4-4-0 next to a Mallet, an electric, a Pullman, two aeroplanes hung up, ~400 workers and visitors.
  - Fine Arts galleries (`Gallery.tsx`), `?spot=fine-arts-galleries`: the one-man rooms (Sargent, Whistler, Hassam, Chase, Duveneck, Melchers, Mathews, Monet) with 15 public-domain canvases in one atlas. Doors are shut in 2026.
  - Horticulture dome (`Conservatory.tsx`), `?spot=horticulture-dome`: palms, tree ferns, beds round a pool, visitors. This also fixed Horticulture being drawn as a standard palace box with its dome buried inside.
  - Every other palace portal shows a lit, busy hall through one shader panel per portal (booths, skylights, crowd at three depths). It glows at night.
- **A.2, sculpture** (`Sculpture.tsx`): Nations of the East (horse, camel, elephant with howdah, camel, horse) and of the West (prairie schooner, oxen, Spirit of Enterprise), the Column of Progress (Konti frieze, Adventurous Bowman), End of the Trail, Pioneer Mother, El Dorado.
- **A.4/A.5, people and events**: Sousa's bandstand in the Court of Abundance with band and audience, the Liberty Bell in the Pennsylvania building with a line, Art Smith looping over the bay (smoke by day, fire trail at night) with the crowd on the esplanade, guides with parties, photographers aiming at the tower.
- **A.6, cards**: Ford line, Liberty Bell, Column of Progress, Fountain of Energy, each with a cited fact. The Zone card (text + Aeroscope photo in facts.json) has no spot yet because the Zone isn't built.
- **A.3, the Zone: not shipped.** A first pass is written: gate, facades with concession signs, the Aeroscope arm, the scenic railway, the Grand Canyon pueblo, the Canal building and Toyland. But the Zone ran 3,000 ft east of Fillmore, which is past our ground and walk border (x ~606). Out there it floats on bare haze and reads dark at night. Doing it right means extending the 1915 ground, the 2026 city and the border east. Held back to keep launch day stable. No source found for a Ferris wheel, so it isn't in the draft.

Launch-day fixes (Nithin's notes):
- **Flying pose**: laid out flat like a wingsuit flyer. Arms swept back like wings, chest and head up, legs together with soft knees, toes pointed, a little wind flutter. Nose up on a climb, down in a dive.
- **Jumping**: knees tuck on the way up, legs reach for the ground on the way down, and a quick knee bend soaks up the landing.
- **Stuck cards** (the "1915 cards in 2026" bug): the card's slide-in animation held it at full opacity, so it never faded or unmounted. Fixed in CSS plus a 450 ms unmount fallback. Cards also check the current era.
- **Help vs card**: [H] hides the card and brings help in after it. Closing help brings the card back. The spawn hint steps aside when a card arrives.
- **Map**: click anywhere to teleport to the nearest clear ground. Pins without a framed spot (column, bell) now travel too.
- **Buttons**: the bottom-right buttons are a vertical stack.
- **2026**: 102 green SF street blades from Overture road names (`scripts/street-names.mjs`, `lib/streetnames.json`). New Wikipedia-cited cards for the Marina District, Marina Green and Marina Boulevard. The Wave Organ and Golden Gate Yacht Club were dropped: they're on the harbor jetty, which isn't walkable here.

Honest notes:
- The Ford line runs faster than real life. Macomber says "one every ten minutes", the Blue Book says "one each hour"; both are logged in facts.json as a disagreement.
- Gallery numbers and artists are from the guides, but the room layout inside the curve is ours.
- The Column of Progress height (~49 m) is my estimate; the sources only give its distance from the tower.
- Liberty Bell placement is approximate (with the state buildings, west of the Fine Arts).
- Court of Abundance, El Dorado and Court of Palms spots are placed by the guides' descriptions on our palace grid, not surveyed.
- Fps tests couldn't run for a few hours overnight. The Mac screen was locked, which throttles the GPU to ~4 fps. Unlocked numbers after A.4: 57.5-60.2 fps in every perf view (table below).

| view (prod, 1512x945 @2x) | fps | calls | tris |
|---|---|---|---|
| spawn 1915 | 59.2 | 694 | 2509k |
| avenue walk 1915 | 58.8 | 1092 | 3694k |
| fly 1915 | 58.6 | 444 | 2136k |
| night 1915 | 60.1 | 692 | 2509k |
| ford hall 1915 | 57.5 | 244 | 838k |
| 2026 street | 60.2 | 196 | 623k |
| fly 2026 | 60.1 | 244 | 965k |

## v2 (2026-12-13): where it stands
Live: https://jewel-city.vercel.app (every push to master deploys).

Shipped in this order (add-on brief): perf → living expo + Palace of Fine Arts → film moment → flying → buttons.
- **Perf**: see the table below. After the expo + PoFA went in it's still 58.8-60 fps in every view.
- **Living expo (1915 only)** (`components/world/Expo.tsx`): ~3,100 fairgoers in period clothes (standing, seated on benches, ~520 walking loops, animated in the vertex shader so it costs nothing on the CPU), benches, striped kiosks, carts, urns, flower beds, red flagpoles with ochre/cadmium banners (colors from Ben Macomber's book via facts.json), bunting, 12 signs in 1915 lettering, the Court of the Universe colonnade with Calder's 90 Jeweled Star figures and Weinman's two Sun fountains, the Fadgl auto train (one parked, one running the avenue). All instanced, tiled and distance-culled.
- **Palace of Fine Arts** (`components/world/FineArts.tsx`): the second hero. Arched rotunda + ribbed dome to 160.5 ft, paired columns, Zimm's attic reliefs, the colonnade with Ulric Ellerhusen's weeping women on the flower boxes, the Pompeian-red curved gallery, lagoon with a real mirror. 2026 ages it in the shader (rain streaks, grime, moss) and swaps in grown-up cypress/willow/eucalyptus. Info card has a "then vs now" line. `?spot=palace-of-fine-arts` is a framed shot from across the lagoon. New facts in facts.json (Maybeck, the 1964-74 concrete recast, 2009 retrofit, 160.5 vs 162 ft logged as a disagreement).
- **Film** (`?film=1`, 24 s): opens on the PoFA across the lagoon in 2026, the same shot morphs to 1915, the fairgoer takes off at 7 s, the camera chases the glide east over the palaces, night at 18.5 s, ends on the floodlit tower + beams with the bay behind.
- **Flying**: A/D bank-turn, W dives (speeds up), S climbs (slows), eases back to a shallow glide when you let go, walker + horizon roll into turns, camera trails and drops back with speed, fov widens up to +18°, wind streaks over ~22 m/s, landing dip into walking.
- **Buttons**: bottom-right buttons wear their keys ([E] 2026/1915, [T] Time, [F] Fly, [M] Map, [H] Help). Keys work while the mouse is locked. Buttons don't keep focus, so Space won't re-click them. A controls card shows on spawn, fades after 7 s, [H] toggles it.

Weird stuff / honest notes:
- Subagents: `Agent` calls were blocked in auto mode because the context-mode plugin rewrites them, so it was all done in one thread.
- Cars in 2026 are procedural merged meshes, not CC0 models (one draw call per tile was worth more than the look).
- The Sun fountains' 18 m shaft height is my estimate from photos, nothing in the sources gives a number.
- No KTX2 yet: textures are generated on the GPU from canvas noise at load (a few MB), so there's nothing big to compress. If real photo textures go in later, they should be KTX2.

## Performance pass (v2 add-on brief, top priority)
Measured with `node scripts/dev/perf.mjs` on a prod build, M3 Pro, real Metal GPU, 1512×945 @2x (a MacBook screen). fps is rAF rate (capped at 60).

| view | before fps | before draws | before tris | after fps | after draws | after tris | render scale |
|---|---|---|---|---|---|---|---|
| spawn 1915 | 31.3 | 285 | 4.39M | 60 | 518 | 1.73M | 1.67x |
| walking the avenue 1915 | 29.1 | 274 | 4.38M | 57.8 | 809 | 2.30M | 1.53x |
| flying 1915 | 34.9 | 271 | 4.33M | 57.6 | 324 | 1.48M | 1.54x |
| night 1915 | 42.3 | 224 | 3.66M | 60 | 516 | 1.73M | 1.67x |
| 2026 street | 36.5 | 128 | 6.96M | 60 | 166 | 0.51M | 1.67x |
| flying 2026 | 40.4 | 133 | 6.73M | 60 | 225 | 0.93M | 1.8x |

After the living expo + Palace of Fine Arts went in (same machine, same views):

| view | fps | draws | tris |
|---|---|---|---|
| spawn 1915 | 60 | 644 | 2.42M |
| walking the avenue 1915 | 58.8 | 1061 | 3.65M |
| flying 1915 | 60 | 763 | 3.20M |
| night 1915 | 60 | 642 | 2.42M |
| 2026 street | 60 | 183 | 0.61M |
| flying 2026 | 60 | 454 | 1.43M |

Phone proxy (390×844 @3x): 60 fps in all six, 129-899 draws, 0.48-3.34M tris.

Phone viewport (390×844 @3x, M3 as proxy): 60 fps everywhere at 2x scale, 0.45-2.1M tris.
Before, the canvas rendered at a fixed 2x (3024×1890). After, auto quality picks the scale.

What it was, biggest first:
- **N8AO drew the whole scene 2 more times every frame.** It turns on "transparency aware" by itself when it sees any transparent material. Turned that off (Scene.tsx Post).
- **The sun's shadow map (4096²) redrew every frame**, re-rendering the world. Now it only redraws when you cross a 20 m cell, the sun moves, or an era morph runs. The walker gets a soft contact shadow instead (Player.tsx).
- **2026 casters**: 3,700 parked cars × 3 meshes and 2,300 street trees cast shadows and drew at any distance. Cars are now one merged mesh, tiled, hidden past 260 m; lamps past 420 m; street trees tiled, hidden past 600 m (`lib/chunks.ts`).
- **The pool mirror re-rendered everything at 1024².** Now 512² and it skips the backdrop layer (`lib/layers.ts`: far city, forest, boats, fog, gems, street props).
- **102k Novagems were 8 triangles each and never culled.** Now 4 facets (double sided), culled as one blob.
- **Palaces were one merged mesh per material across the whole fair**, so nothing was ever culled. `lib/builder.ts` now buckets parts into 160 m tiles.
- Forest crowns are 20 tris, not 80. Backdrop houses are tiled. The character doesn't cast into the big map.

New:
- **Auto quality** (`lib/perf.ts`): start at a render scale that fits about 3.4 MP. Every 1.2 s it drops the scale if under ~55 fps and creeps back up after 3 s at 60. AO goes half-res once the scale drops. `?q=hi` / `?q=lo` pin it.
- **[P]** toggles an fps readout: fps, ms, draws, triangles, render scale.
- `window.__jc.perf` exposes the same numbers for tests.

## Status
Session 0 (repo + data) done. Session 1 (look) done and waiting for Nithin's approval: one still hero frame, golden + night, both 8/10 from the reviewer. No features yet; SPEC.md / features.json are still the template on purpose (session 2).

## Done
- Private repo `nithinaru/jewel-city`, pushed.
- Data step: `data/facts.json` (134 quotes, every one checked against the source text, 10 disagreements logged), `data/ppie_footprints.geojson` (georeferenced 1915 map, 16 control points, rms 19 m), `data/marina_2026.geojson` (3,915 buildings), `public/archive/` (5 PD colortype plates + credits). Details in `data/README.md`.
- refs/ with 6 public-domain refs + `refs/README.md`.
- Look step scene: Tower of Jewels (sourced sizes), 102,000 instanced Novagems (count from facts.json, each its own swing phase, flat-faceted glints), south row of palaces, Horticulture, Festival Hall, Court of the Universe arches, South Gardens (canvas-painted ground: lawn / cinnamon sand / asphalt / paving), two reflecting pools (three's Reflector, HDR, fresnel + faint ripple), palms / cypresses / lamps / masts, distant hills, sky dome with thin cloud, height fog effect, 48-light Scintillator fan + roof searchlights + tower-top beams, hidden-flood night lighting, N8AO, bloom (high threshold), ACES, grade, vignette, SMAA.
- `?time=golden|night` picks the look. Camera stands on the west pool terrace so the tower reflects in the water.
- `scripts/shoot.mjs` takes the fixed desktop + mobile shots for the critic loop.

## Critic loop (look step)
Scores are mine unless marked reviewer. Each line: score, then the fix for the worst thing.
- v1 3/10: flat grey, no ground in frame. Rebalanced sun vs ambient, pulled camera back.
- v2 4/10: still no sun. Debugged: light fine, sun too weak vs ambient. Moved camera to the pool terrace.
- v3 4/10: overexposed, pool not reflecting. Added exposure before tone mapping, sky gain, fixed reflector plane.
- v4 5.5/10: tried AgX vs ACES side by side, ACES warmer and richer, switched. Sky was on the far plane so the reflector's clip plane cut it.
- v5 4/10 (regression): env capture's 1 km range missed the sky (black shadows), drei reflector multiplied to black. Raised env range, wrote own water shader on three's Reflector.
- v6 6/10: reflection works. Gems confetti + rainbow, ripple zigzag. Gems mostly clear glass, ripple down, 3-stop sky.
- v7 golden 6.5 / night 5: night walls flat bright. Found env captured the golden sky at night (uniforms set after capture). Moved look uniforms into render.
- v9-v13 golden 7 / night 6-6.5: hidden-flood falloff with scallops, gems brighter than the stone (were darker = black specks), Scintillator re-aimed into an upright fan, roof beams dimmed.
- r1 (reviewer) golden 6.5 / night 6: sky too saturated CG, gem tiers navy holes, palms stamped, water too mirror, beams thin teal, crown black, pink too hot.
- r2 (reviewer) golden 7 / night 6.5: beams evenly spaced hard stripes, tower flat at night, gems frosty. Rebuilt beams with an analytic soft profile (distance from view ray to beam axis), per-beam width/strength, steeper tower falloff.
- r3 (reviewer) golden 7.5 / night 7: water a clean mirror, arch interior violet, no night horizon glow. Water sheen + less mirror, warm arch, violet haze band, Scintillator source glow, splayed tower-top beams.
- r4 (reviewer) golden 8 / night 7.5: beams still one uniform family. Seven hero cones, the other 41 barely there; stronger AO.
- r5 (reviewer) golden 8 / night 8. Saved `shots/look-{golden,night}-{desktop,mobile}.png`. Nits left (not blocking): faint criss-cross lines over the tower on mobile night, right half of the night sky emptier, lower tower still fairly even cream, gems a little frosty from far away, palms dark at night.

## Next
- Waiting on Nithin: "look approved" (or notes).
- Session 2 after "look approved": fill SPEC.md + features.json from the brief's 12 criteria, lock, build one at a time.

## Notes / weird stuff
- Port 3000 is taken by another local project (hello-glass), so this app runs on 3100 (`package.json`, `init.sh`, `playwright.config.ts`).
- Overpass API was down (502) during data, so 2026 buildings come from Overture Maps (includes OSM, credited).
- 1915 map ink spreads ~30% on building outlines; sized footprints from Macomber's book dimensions on the traced centers instead (see data/README.md).
- Novagem color shares (64% clear) are an art call; facts.json only lists which colors existed. Not shown on screen as a claim.
- Gems need >= 102,000 anchor spots or `gemPoints` throws, so the count can't silently duplicate.
- Dev-only `window.__r3f` / `window.__U` hooks exist for probing the scene in the critic loop.
- `next.config.ts` turns off the dev badge so it doesn't show in screenshots.

## Look fix pass (Nithin's notes after r5), 2026-12-13
Notes: tower silhouette, gems in openings/cornices, night palace color + windows + beam haze + no grain, palms.
- tower: square podium + tall square colonnade + octagonal drum + 2 octagonal colonnades + lantern, corner kiosks with red domes, horse-and-rider sculpture groups, red/green bay panels
- gems: festoon curtains in the colonnade/octagon/lantern openings, swags on cornice lips, arch rim. per-gem glint strength so it's not uniform glitter
- night: tower flood warm at base → white at top, green/red palace domes, lit arched windows (palace niches, clerestories, colonnade back walls), violet haze sprite at the Scintillator, grain removed
- palms: 3 kinds x 2 shapes with bent trunks, per-tree height/lean/scale, uneven spacing, fewer
- roof searchlights stopped 22 m short of the tower (they piled up into a hot spot)
Critic: c1 golden 7.5 / night 7.5, c2 golden 8 / night 8. Stopped at 2 of max 3 rounds.
Side by side with refs: shots/compare-golden.png, shots/compare-night.png (scripts/compare.py).
Still open (not blocking): arch block a bit tall vs refs (~40% of height), sculpture groups tiny at hero distance, day glints faint, right palace dimmer than the colortype's glowing mass, water fills ~25% of desktop frame.
Gotcha: Gardens' rnd() is 0..1, Tower's is centered. mixing them up crashed the palm picker.

## Session 2: features (look approved 2026-12-13)
- Spec + 12 features locked (`7b4fbad`). Tests run on the real gpu (metal) against a prod build on :3101. Software gl was ~1 fps, useless for timing tests. `SWGL=1` falls back.
- Nithin's night notes are part of f4: bright white tower + halo, gems shimmer, near-black sky with purple haze at the beam bases.
- f1 done: title screen over the hero frame (scene preloads behind it), Play drops you on the west pool terrace behind a small fairgoer (boater, long coat). State lives in `lib/game.ts`; `window.__jc` is the test hook.
- `scripts/snap.mjs` = one gpu screenshot of any url (dev server).
- f2 done: WASD/arrows + Shift run + drag look (`lib/input.ts`), controller + chase camera in `components/Player.tsx`. Colliders in `lib/colliders.ts` mirror what the world components build (palaces, tower piers + colonnades, court arches, fine arts crescent + rotunda piers, pools, fountains). Camera marches out from the player and stops before any collider taller than it; jammed close, it rises and the walker hides.
- f3 done: soft border = circle around the fair (`BORDER` in colliders.ts: center -60,-80, haze from r0 690 m, hard limit r1 830 m). Past r0 the walker slows, outward motion bends sideways + a current pulls you back in; never a dead stop. The fog pass hazes everything past r0 except tall far things (headlands, alcatraz) and the first ~30 m around the camera. Palm/tree/mast/lamp trunks are solid now; bay shoreline (z -440) blocks walking, not the camera. Walk 2.6 m/s, run 6.
- Ground fill past the fair is dusty grass/sand now, not saturated cinnamon (that's kept for the garden paths).
- f4 built but NOT passing. T/button cycles golden → blue → night with a ~2.2 s blend (`TimeDirector` in Scene.tsx blends every Look number + color; lights, fog, bloom, AO, grade follow; env map recaptured when a blend settles). Night: tower flood whiter (stone pushed toward white under the flood), soft halo + violet beam-base haze are light scattered in the fog (`glows()` in effects.ts, a gaussian integrated along each view ray), sky near-black (dropped the blue lift at night). Probe (`scripts/probe-f4.mjs`) passes every f4 check but one.
  - BLOCKER (my test bug, locked): the purple-haze check samples the screen at the Scintillator's base, 40 m up. Raycasts (`scripts/probe-sight.mjs`) show that point is behind the tower's colonnade wing / palace roofs from every garden spot within 200 m of the tower, so the crop is lit colonnade, never sky. Grid search (every 10 m, z 20-200, cam y 3.2): zero spots see it. The haze is visible just above the skyline (~70-100 m up). Needs Nithin's OK to change that one height in tests/f4-time.spec.ts.
- f5 done: beams + 102k gems already there; exposed the gem count.
- f6 done: E / the era button morphs 1915 ↔ 2026 in 2.4 s. `lib/era.ts`: one shared progress uniform; every era-tagged mesh (`tagEra`) sinks or rises in its vertex shader as a wave spreading out from where you pressed E, shadows included (custom depth material). Pools just switch off once the wave passes them (a mirror can't sink). Both eras are built at load and drawn for the first 4 frames, so no shader compiles or downloads mid-morph.
  - 2026 = `components/world/Marina.tsx`: ~3,900 Overture footprints (`lib/marina.json`, made by build-world.mjs; PoFA's own modern footprint is skipped) extruded to mapped heights, pastel stucco + windows, lit windows + sodium street-light wash at night. Their colliders switch on halfway through the morph.
  - `components/world/Bridge.tsx`: Golden Gate at its real spot (tower bases in world.json), 227 m towers, 1,280 m span, deck lights at night. Reads as a hazy silhouette over the headlands from Marina Green.
  - Palace of Fine Arts split out of Palaces (`FineArts`), never morphs. Tower halo, beam haze and garden lamps fade with the tower.
  - Gotcha: `half` is a reserved word in GLSL. Cost me a test run.
- f7 done: `?era=`, `?time=`, `?spot=<landmark>` are read in `lib/game.ts` at load and skip the title. Spots (`lib/spots.ts`) walk round each landmark from a nice side until there's open ground in whichever era is solid. Marina colliders moved into `lib/colliders.ts` so spots can check them before anything renders.
  - Gotcha: url state made the server html (title screen) differ from the client (hud) → React hydration error #418. `useGame` now hands React the server defaults during hydration.
- f8 done: landmark cards (`lib/cards.ts` + `Card` in Hud.tsx). Each hero landmark has a footprint; within 25 m shows its card, past 32 m hides (no flicker at the edge). Only landmarks that exist in the current era (facts.json `eras`), so 2026 only shows Fine Arts. Text + photo from facts.json; credit from `public/archive/CREDITS.md`, parsed into `lib/credits.json` by build-world.mjs. Phones get a compact side-by-side card.
  - Still open (not blocking): the court's arches are plain blocks next to the plate's sculpted arch + colonnades.
- f9 done: thumb stick bottom left on touch screens (`Joystick` in Hud.tsx, writes `input.stick`; past 92% runs). Drag anywhere else on the view looks. Era label moves above the stick, cards move to the top on phones. iPhone 15 viewport: 60 fps on this machine.
- f10 done: `?film=1` = a 22 s shot (`lib/film.ts`): 2026 street at golden hour → fair rises at 3 s → glide over the west pool → climb past the tower → blue hour at 12 s, night at 15 s → wide over the bay with the beams. Camera, era, look blend and the shader clock (gems, water, beams) are all pure functions of the film clock; `&t=N` pins it, so frames match run to run. No hud, no walker.
  - The morph wave now always runs outward from you, both directions (it used to run far→near on the way back to 1915).
  - Camera path near the ground was raycast-checked against palms + lamps (shifted 3 m west to clear one).
- f11 done: 1440p walking was 48.8 fps; the ao pass now runs at half res when the canvas is over ~2.6 MP (no visible difference at that density) → 60 fps (vsync). Total download 0.8 MB (everything is procedural; the biggest data is marina.json in the js bundle).
- f12 done: "Sources" link top right → `/sources`: every facts.json source (title, author, year, license, link) plus what each one is used for (read from the claims), the 5 archive plates with captions from CREDITS.md, and the Overture/OSM attribution.
- Status: 11 of 12 pass. f4 is blocked only by its haze check (see above), waiting on Nithin.
- Night polish from the gate: halo tightened (it washed the upper sky grey), phones keep ≥48° horizontal view (portrait used to show a ~27° sliver with the tower's top cut off), hint wraps on narrow screens instead of running under the Sources link.
- f4 now fails ONLY the beam-base haze check (both projects). Probe: sampling at 90 m instead of 40 m passes it on desktop + phone (purple, brighter than sky). Needs Nithin's OK to change that one number in the locked test.

## Final pass (2026-12-13, Nithin's launch notes)
- f4 passes: Nithin okayed moving the haze sample from 40 m to 90 m (40 m is behind the colonnade from every garden spot).
- 2026 Marina rebuilt (`components/world/Marina.tsx`): every footprint is a marina house now: garage + arched entry at street level, 1-3 floors above with angled bay windows, white cornice or spanish tile parapet, 12 pastel stuccos, glassy windows that light up at night. Street fronts + ~2,300 sidewalk trees come from real overture road centerlines (`scripts/marina-streets.mjs`, run after build-world.mjs; writes `f` + `t` into lib/marina.json).
- `?era=2026` with no spot now lands on Marina Blvd by the green (`START_2026` in game.ts): houses left, golden gate ahead. From the old start (or anywhere inside the district) real house heights hide the bridge: raycast search over the whole map, only the waterfront sees it at eye height.
- Bridge: brighter international orange with a little self-glow (it's seen into the low sun), cuts through the distance haze at half strength, and the border haze no longer eats far silhouettes below 70 m.
- Film re-cut, low the whole way (eye 1.7 → 4 m): 2026 street → fair rises at 3 s → walking-pace push up the garden → blue 9 s, night 12 s → beams + lit tower → slow tilt up to the crown.
  - BLOCKED: the locked f10 test still wants the old aerial ending (camera > 60 m at the end, > 40 m mid-film). Nithin's notes say no high aerial, so f10 fails until he okays changing that test + the SPEC bullets. f10 marked false.
- Trees: shared shapes in `lib/trees.ts`. Cypresses = rooted flames (short trunk, fullest a third up, tufted). Round trees = clusters of lumpy lobes, lighter greens, soft normals + clump shading. Builder used to transform a shared geometry in place and drop vertex colors: fixed (cypresses were flying off).
- Walker has a face: eyes, brows, nose, moustache, ears, hair under the hat.
- Perf: first try at the crowns cost 10 fps (48 at 1440p). Cut lobe detail: 57.7 fps in 1915, 60 in 2026.
- Reviewer pass: nothing broken, zero console errors. Fixed its main note (weak 2026 default): START_2026 moved onto the Marina Blvd sidewalk, bay-window houses left, bridge right of the walker. Its "film freezes after 14 s" note was wrong (14 s and 21 s frames differ).
- Deployed: https://jewel-city.vercel.app (vercel --prod; `.vercelignore` keeps data/raw and the screenshots out of the upload). README written, "why I built it" left as a placeholder for Nithin.
- f10 passes: Nithin okayed matching the test + SPEC film bullets + f10 criteria to the low film (camera stays under 6 m, ends closer to the tower with the crown in frame, night, 48 beams). features.json relocked.
- 12 of 12 pass, check.sh green. Heads up: f11 desktop walked at 50.2 fps on this run, right at the 50 line.
- Still open: repo still private.

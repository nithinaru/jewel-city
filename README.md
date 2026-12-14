# Jewel City, 1915

**Live: https://jewel-city.vercel.app**

Walk around San Francisco's 1915 world's fair at full size in your browser. Press E and the fair sinks into the ground while today's Marina district rises in its place.

![Film mode: a 2026 Marina street, the fair rising, nightfall at the Tower of Jewels](shots/final/film-15.png)

## Why I built it

[Nithin: 2-3 sentences on why. What made you want to stand in this place?]

In 1915 the Panama-Pacific Exposition filled the land that is now the Marina. It had a 435-foot tower hung with 102,000 cut-glass jewels and 48 searchlights painting the fog at night. Almost all of it was torn down within a year. The only big piece left is the Palace of Fine Arts.

## Try it

- **WASD** or arrow keys to walk, **Shift** to run, drag to look around
- **E** to switch between 1915 and 2026
- **T** to go from golden hour to blue hour to night
- On a phone, use the thumb stick in the bottom left
- Walk up to a landmark to see its card, with a 1915 color plate

Links that open straight into a scene:

- `/?time=night`: the fair at night, with the searchlights on
- `/?era=2026`: Marina Blvd today, with the Golden Gate Bridge ahead
- `/?spot=palace_of_fine_arts`: also works with `tower_of_jewels`, `palace_of_horticulture`, `festival_hall` and `court_of_the_universe`
- `/?film=1`: a fixed 22 second shot for video. Add `&t=12` to freeze it at second 12

## Run it locally

```
git clone https://github.com/nithinaru/jewel-city
cd jewel-city
npm install
npm run dev
```

Then open http://localhost:3100.

## How it works

- **The layout comes from the 1915 maps.** Palace footprints were traced off the official exposition map and a USGS topo map, then rotated onto the real ground. Then I lined up the Tower of Jewels and the Palace of Fine Arts with where they actually stood.
- **Every number on screen has a source.** Heights, the gem count and card text all come from `data/facts.json`. Each fact there quotes its book and page. When the books disagree, the file says so: the tower is 432, 433 or 435 feet depending on who you read, and the app uses 435.
- **Colors are from the 1915 color plates.** The palette was sampled from the official *Colortypes* book: travertine walls, pink, burnt orange, green domes.
- **2026 is real data.** About 3,100 building footprints and the street centerlines come from Overture Maps. Each footprint becomes a Marina house with a garage, bay windows and a tile or white parapet. Street trees go along the real streets.
- **Nothing is downloaded but code.** Every model is built in the browser from numbers, so the whole site is about 1 MB.
- **The switch is one wave.** Every building's shader knows how far it is from where you pressed E. A ring spreads out from you, sinking one era and raising the other in about 2.4 seconds.

Built with Next.js, React Three Fiber, three.js and postprocessing.

## Known gaps

- Buildings are simplified on purpose. The arches in the Court of the Universe are still plain blocks, not the sculpted ones from the plates.
- Inside the 2026 district, real house heights hide the Golden Gate Bridge. You only see it from the waterfront, which is where `/?era=2026` puts you.
- Phone frame rate was measured at an iPhone-sized window on a laptop. I still need to check it on a real iPhone.

## Credits

- Books and plates: Juliet James, *Palaces and Courts of the Exposition*. Eugen Neuhaus, *The Art of the Exposition*. Ben Macomber, *The Jewel City*. Frank Morton Todd, *The Story of the Exposition*. The PPIE Company's *Official Guide*, *Blue Book* and *Colortypes*. All via the Internet Archive and Project Gutenberg.
- Card photos: five hand-tinted plates cropped from *Colortypes of the Panama-Pacific International Exposition* (Robert A. Reid, 1915), scanned by the Internet Archive. Not in copyright.
- Lighting history: John Winthrop Hammond (*Men and Volts*, 1941, via the Museum of the City of San Francisco), and Gray Brechin on FoundSF (CC BY-NC-SA 3.0).
- Golden Gate Bridge and Palace of Fine Arts facts: Wikipedia contributors, CC BY-SA 4.0.
- Maps: the Museum of the City of San Francisco and the US Geological Survey.
- 2026 buildings and streets: © Overture Maps Foundation (includes OpenStreetMap data, ODbL).
- The full list, with what each source was used for, is on the `/sources` page.

# Jewel City

**A city that stood for ten months in 1915, rebuilt from the records it left behind.**

**Live: https://jewelcity.nithinaruswamy.com**

## From the record

Every building was matched against what survives on paper. On the left, a 1915 color plate. On the right, the rebuild, framed from the same spot and angle the 1915 camera stood.

![Tower of Jewels: 1915 color plate vs the rebuild, same view](docs/img/record-tower.jpg)

![Palace of Horticulture: 1915 color plate vs the rebuild](docs/img/record-horticulture.jpg)

![Tower of Jewels at night: 1915 plate vs the rebuild](docs/img/record-night.jpg)

![Palace of Fine Arts across the lagoon: 1915 plate vs the rebuild](docs/img/record-pofa.jpg)

Where the plates and the books disagree, the books win. The plates were tinted by hand after the photo was taken, so the Fine Arts dome here is the burnt orange the written sources describe, not the plate's gold.

## The lost city

![The Palace of Fine Arts in 1915 and in 2026, from the same spot](docs/img/then-now-pofa.jpg)

In 1915 San Francisco built a city of palaces on the mud flats by the Golden Gate. It had a 435-foot tower hung with 102,000 cut-glass jewels, a glass dome 152 feet across, and 48 searchlights that painted the fog every night. Almost 19 million people walked through it.

Then it was torn down. The palaces were wood and plaster, built to last one year. Houses went up where they stood, and the Marina District grew over all of it. One building survived.

What's left is paper: maps, guidebooks, color plates, an official history in five volumes. Jewel City puts the fair back on its own ground from those records. You can walk it, fly over it, and press **E** to watch it sink into today's Marina while the houses rise in its place.

## How it came back

![A 1915 map, pinned to today's streets, raised into 3D](docs/img/process.jpg)

1. **Find the city.** The official 1915 exposition map and a USGS topo map show where every palace stood. Their footprints were traced by hand, then rotated and scaled onto real coordinates using street corners that still exist.
2. **Read everything.** Twenty-four sources: Juliet James, Eugen Neuhaus, Ben Macomber, Frank Morton Todd's official history, the *Official Guide*, the *Blue Book*, the *Colortypes* plates, the sculpture guides. Every number on screen traces back to a quote with a page. That's 110 facts and 180 quotes in `data/facts.json`.
3. **Settle the arguments.** The books don't always agree. The tower is 432, 433 or 435 feet depending on who you read. Ten facts have sources that disagree, and the file keeps every version and says which one the app uses.
4. **Match the color.** The 1915 palette was sampled straight off the *Colortypes* plates: travertine walls, burnt-orange domes, lattice green, Pompeian red.
5. **Raise it.** Every palace, arch, column and fountain is built in the browser from those numbers. No downloaded 3D models of the buildings.

## The fair, alive again

![Inside the Palace of Transportation, the Fine Arts galleries and the Horticulture dome](docs/img/interiors.jpg)

![Nations of the West on the Arch of the Setting Sun, and the Fountain of Energy](docs/img/sculpture.jpg)

- **Walk inside.** The Ford assembly line in the Palace of Transportation, the Fine Arts galleries, palms under the Horticulture dome.
- **The sculpture.** The Nations of the East and West on their arches, the Column of Progress, End of the Trail, the Pioneer Mother.
- **The people.** Crowds in 1915 clothes, Sousa's band at the bandstand, a line to see the Liberty Bell, Art Smith looping his biplane over the bay.
- **Night.** The searchlights come on and the tower's jewels catch them.
- **Cards.** Walk up to a landmark and a card shows its 1915 color plate and a fact with its source.

## The one that survived

![The fair in 1915 and the Marina District on the same ground in 2026](docs/img/then-now-aerial.jpg)

Bernard Maybeck's Palace of Fine Arts was meant to come down with the rest. San Francisco wouldn't let it. It stood as a crumbling plaster shell until 1964. Then it was torn down to its steel and recast in poured concrete, a job that ran until 1974.

It's the only building you can stand in front of in both eras. In 1915 it's fresh paint on an open fairground. In 2026 it's weathered stone inside a ring of Marina houses, with the Golden Gate Bridge behind. Press **E** and watch one turn into the other.

## Try it

- **WASD** or arrow keys to walk, **Shift** to sprint, drag or click to look around
- **F**, or **Space** twice, to fly. Dive to speed up, climb to slow down
- **E** to switch between 1915 and 2026
- **T** to go from golden hour to blue hour to night
- **M** for the map. Click anywhere on it to go there
- **H** for all the controls
- On a phone, use the thumb stick in the bottom left

Links that open straight into a scene:

- `/?spot=palace-of-fine-arts`, also `tower_of_jewels`, `palace_of_horticulture`, `festival_hall`, `court_of_the_universe`
- `/?time=night`: the fair at night, searchlights on
- `/?era=2026`: Marina Blvd today, the Golden Gate Bridge ahead
- `/?film=1`: a fixed shot for video. Add `&t=12` to freeze it at second 12

## Run it locally

```
git clone https://github.com/nithinaru/jewel-city
cd jewel-city
npm install
npm run dev
```

Then open http://localhost:3100.

## Under the hood

- **2026 is real data.** About 3,100 building footprints and the street centerlines come from Overture Maps. Each footprint becomes a Marina house. Street trees and 102 street signs follow the real streets.
- **The switch is one wave.** Every building's shader knows how far it is from where you pressed E. A ring spreads out from you, sinking one era and raising the other in about 2.4 seconds.
- **Built to run on a laptop.** Repeated pieces (columns, lamps, trees, people) are drawn as one batch each, far things get simpler, and quality drops on its own on slow devices. Press **P** for an fps readout.

Built with Next.js, React Three Fiber, three.js and postprocessing.

## Still missing

- The Zone, the fair's amusement strip, sat east of what's built here. It isn't rebuilt yet.
- Buildings are simplified. The palaces read right from the plates, but the carved detail is mostly suggested, not modeled.
- Phone frame rate was measured at an iPhone-sized window on a laptop, not yet on a real iPhone.

## Credits

- Books and plates: Juliet James, *Palaces and Courts of the Exposition*. Eugen Neuhaus, *The Art of the Exposition*. Ben Macomber, *The Jewel City*. Frank Morton Todd, *The Story of the Exposition*. The PPIE Company's *Official Guide*, *Blue Book* and *Colortypes*. All via the Internet Archive and Project Gutenberg.
- Card photos: hand-tinted plates from *Colortypes of the Panama-Pacific International Exposition* (Robert A. Reid, 1915), scanned by the Internet Archive, plus public domain images from Wikimedia Commons. Full list in `public/archive/CREDITS.md`.
- Lighting history: John Winthrop Hammond (*Men and Volts*, 1941, via the Museum of the City of San Francisco), and Gray Brechin on FoundSF (CC BY-NC-SA 3.0).
- Golden Gate Bridge, Palace of Fine Arts and Marina facts: Wikipedia contributors, CC BY-SA 4.0.
- Maps: the Museum of the City of San Francisco and the US Geological Survey.
- 2026 buildings and streets: © Overture Maps Foundation (includes OpenStreetMap data, ODbL).
- Every source, with what it was used for, is on the `/sources` page.

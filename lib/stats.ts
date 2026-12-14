// counts + states that modules report about what they actually built or loaded, read by the test hooks
// (window.__jc). nothing here drives rendering
export const STATS = {
  model: "procedural" as "procedural" | "rigged",
  pose: "idle",
  lantern: 0,
  tex: 0,
  houses: 0,
  boats: { "1915": 0, "2026": 0 },
  lamps: 0,
  cars: 0,
  fog: 0,
  lagoon: false,
  crowd: 0, // 1915 fairgoers placed (standing + seated + strolling)
  life: { gulls: 0, pigeons: 0 }, // Life.tsx: birds placed
  props: 0, // benches, kiosks, carts, planters, beds, flagpoles
  hall: { people: 0, cars: 0 }, // Halls.tsx: the palace of transportation interior
  gallery: { rooms: 0, paintings: 0, people: 0 }, // Gallery.tsx: the fine arts galleries
  conservatory: { palms: 0, people: 0 }, // Conservatory.tsx: under the horticulture dome
};

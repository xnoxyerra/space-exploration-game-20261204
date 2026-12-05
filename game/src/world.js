// The Ember Reach sector: every planet, anomaly, belt, star and nebula.
// buildSector(seed) is deterministic — the same seed always returns the
// same sector, so a play-through can be reproduced exactly.
import { mulberry32, shuffle, intIn, floatIn, weightedPick } from './random.js';

export const PLANET_KINDS = {
  rocky: { label: 'Rocky World', colors: ['#9a8f7a', '#5e564a'], ore: [14, 26], ice: [0, 0], bio: [0, 0] },
  ice: { label: 'Ice World', colors: ['#bfe3f2', '#6fa8c4'], ore: [2, 6], ice: [18, 30], bio: [0, 0] },
  desert: { label: 'Desert World', colors: ['#e0b070', '#a67c3d'], ore: [8, 16], ice: [0, 0], bio: [0, 0] },
  gas: { label: 'Gas Giant', colors: ['#d8a35f', '#8a5a2e'], ore: [0, 0], ice: [0, 0], bio: [0, 0] },
  volcanic: { label: 'Volcanic World', colors: ['#e2583a', '#5c1f10'], ore: [16, 28], ice: [0, 0], bio: [0, 0] },
  ocean: { label: 'Ocean World', colors: ['#3f8fd2', '#144a7a'], ore: [0, 0], ice: [6, 12], bio: [10, 20] },
  jungle: { label: 'Jungle World', colors: ['#4fae5f', '#1e5c2e'], ore: [0, 0], ice: [0, 0], bio: [16, 28] },
  barren: { label: 'Barren Rock', colors: ['#8d8d94', '#4c4c55'], ore: [6, 12], ice: [0, 0], bio: [0, 0] },
  crystal: { label: 'Crystal World', colors: ['#c77dff', '#5b2a86'], ore: [10, 18], ice: [0, 0], bio: [0, 0] },
};

// Every body hides one find, revealed when its survey reaches 100%.
// The bonus is what the survey pays on top of the log entry.
export const FINDS = [
  { id: 'ruins', weight: 3, label: 'Ancient Ruins', text: 'Broken arches hum with old starlight.', bonus: { relic: 1 } },
  { id: 'derelict', weight: 2, label: 'Derelict Freighter', text: 'Her cargo pods are still sealed — and still full.', bonus: { credits: 35 } },
  { id: 'geyser', weight: 2, label: 'Ice Geyser', text: 'Bright plumes vent from a frozen fault line.', bonus: { ice: 12 } },
  { id: 'vein', weight: 3, label: 'Rich Ore Vein', text: 'A seam of bright metal runs the length of the ridge.', bonus: { ore: 12 } },
  { id: 'bloom', weight: 2, label: 'Spore Bloom', text: 'Glowing spores drift in slow, patient clouds.', bonus: { bio: 10 } },
  { id: 'cache', weight: 2, label: 'Fuel Cache', text: 'A survey beacon guards buried propellant tanks.', bonus: { fuel: 30 } },
  { id: 'signal', weight: 2, label: 'Buried Signal', text: 'Something below is still broadcasting. It pays to listen.', bonus: { credits: 35 } },
  { id: 'garden', weight: 2, label: 'Hydro Garden', text: 'Wild kelp forests sway under a thin green sun.', bonus: { bio: 10 } },
];

const NAME_POOL = ['Veyra', 'Keth', 'Osra', 'Taln', 'Mire', 'Solm', 'Ilyra', 'Dren', 'Halcyon', 'Brekka', 'Noma', 'Zeph'];

// Fixed planet slots: kind and home position. The seed jitters each
// planet up to 140 units from its slot and shuffles the names over them.
const PLANET_SLOTS = [
  { kind: 'gas', x: 1150, y: 900 },
  { kind: 'rocky', x: 1750, y: 1750 },
  { kind: 'ice', x: 1250, y: 2900 },
  { kind: 'desert', x: 2600, y: 800 },
  { kind: 'ocean', x: 3100, y: 2100 },
  { kind: 'volcanic', x: 2450, y: 3300 },
  { kind: 'jungle', x: 4100, y: 1150 },
  { kind: 'crystal', x: 4600, y: 2600 },
  { kind: 'barren', x: 5400, y: 1800 },
];

const ANOMALY_SPOTS = [
  { name: 'The Hollow Signal', x: 2050, y: 3900 },
  { name: 'Wreck of the Meridian', x: 5050, y: 700 },
  { name: 'The Pale Bloom', x: 5650, y: 3600 },
];

const BELT_SPOTS = [
  { cx: 2900, cy: 1500, rx: 620, ry: 260, rocks: 46 },
  { cx: 4700, cy: 3300, rx: 540, ry: 240, rocks: 38 },
];

const NEBULA_COLOURS = ['#2a1a4a', '#12294a', '#0f3a3a', '#3a1a2a', '#1a2a4a', '#2a2a1a', '#331a33'];

function rollYields(rng, kind) {
  const spec = PLANET_KINDS[kind];
  const roll = (range) => (range[1] <= 0 ? 0 : intIn(rng, range[0], range[1]));
  return { ore: roll(spec.ore), ice: roll(spec.ice), bio: roll(spec.bio) };
}

function makeCraters(rng, radius) {
  const count = intIn(rng, 3, 7);
  const craters = [];
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2;
    const d = rng() * radius * 0.55;
    craters.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, r: radius * (0.1 + rng() * 0.14) });
  }
  return craters;
}

export function buildSector(seed) {
  const rng = mulberry32(seed);
  const names = shuffle(rng, NAME_POOL);

  // Six of the nine planets are chart targets, drawn from the same
  // stream right after the names so the choice is stable.
  const targetOrder = shuffle(rng, PLANET_SLOTS.map((_, i) => i));
  const targetSet = new Set(targetOrder.slice(0, 6));

  const planets = PLANET_SLOTS.map((slot, i) => {
    const kind = slot.kind;
    const isGas = kind === 'gas';
    const radius = isGas ? intIn(rng, 120, 145) : intIn(rng, 58, 92);
    const planet = {
      id: `planet-${i}`,
      kind,
      bodyKind: 'planet',
      name: names[i],
      label: PLANET_KINDS[kind].label,
      x: Math.round(slot.x + floatIn(rng, -140, 140)),
      y: Math.round(slot.y + floatIn(rng, -140, 140)),
      r: radius,
      chart: targetSet.has(i),
      surveyed: 0,
      progress: 0,
      harvested: false,
      find: weightedPick(rng, FINDS),
      findRevealed: false,
      yields: rollYields(rng, kind),
      craters: isGas ? [] : makeCraters(rng, radius),
      bands: isGas,
      rings: isGas || (kind === 'crystal' && rng() < 0.5),
      storm: isGas ? { x: radius * 0.3, y: -radius * 0.25, rx: radius * 0.34, ry: radius * 0.2 } : null,
    };
    return planet;
  });

  const anomalies = ANOMALY_SPOTS.map((spot, i) => ({
    id: `anomaly-${i}`,
    kind: 'anomaly',
    name: spot.name,
    label: 'Anomaly',
    bodyKind: 'anomaly',
    x: spot.x,
    y: spot.y,
    r: 46,
    chart: false,
    surveyed: 0,
    progress: 0,
    harvested: false,
    find: weightedPick(rng, FINDS),
    findRevealed: false,
    yields: { ore: 0, ice: 0, bio: 0 },
    craters: [],
    bands: false,
    rings: false,
    storm: null,
  }));

  const belts = BELT_SPOTS.map((belt) => {
    const rocks = [];
    for (let i = 0; i < belt.rocks; i++) {
      const angle = rng() * Math.PI * 2;
      const u = Math.sqrt(rng());
      rocks.push({
        angle,
        u,
        r: intIn(rng, 7, 20),
        drift: floatIn(rng, -0.02, 0.02),
        x: belt.cx + Math.cos(angle) * belt.rx * u,
        y: belt.cy + Math.sin(angle) * belt.ry * u,
      });
    }
    return { ...belt, rocks };
  });

  const stars = [];
  const layerSizes = [170, 120, 70];
  const layerParallax = [0.15, 0.35, 0.6];
  layerSizes.forEach((count, layer) => {
    for (let i = 0; i < count; i++) {
      stars.push({
        x: rng() * 1320,
        y: rng() * 840,
        layer,
        parallax: layerParallax[layer],
        size: layer === 0 ? 1 : layer === 1 ? 1.5 : 2,
        bright: 0.35 + rng() * 0.65,
        phase: rng() * Math.PI * 2,
      });
    }
  });

  const nebulae = [];
  for (let i = 0; i < 7; i++) {
    nebulae.push({
      x: rng() * 1680,
      y: rng() * 1200,
      r: 130 + rng() * 200,
      color: NEBULA_COLOURS[i % NEBULA_COLOURS.length],
    });
  }

  return {
    seed,
    station: { id: 'station', kind: 'station', bodyKind: 'station', name: 'Harborlight Station', label: 'Station', x: 420, y: 2200, r: 52 },
    planets,
    anomalies,
    belts,
    stars,
    nebulae,
  };
}

export function allBodies(sector) {
  return [...sector.planets, ...sector.anomalies];
}

export function chartTargets(sector) {
  return sector.planets.filter((p) => p.chart);
}

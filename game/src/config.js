// Verge Survey — shared tuning numbers for the whole game.
// Every magic number the game runs on lives here so a balance pass
// touches one file. All values are in game units (u) and seconds.
export const CONFIG = {
  viewW: 1280,
  viewH: 800,
  sectorW: 6200,
  sectorH: 4400,
  missionSeconds: 600,

  // Ship flight
  thrust: 150, // u/s^2 at full thrust
  maxSpeed: 330, // u/s
  brake: 220, // u/s^2 while holding Space
  drag: 0.12, // /s exponential velocity decay
  shipRadius: 14,

  // Ship resources
  fuelMax: 120,
  fuelBurnThrust: 2.0, // /s at full thrust
  fuelBurnIdle: 0.12, // /s while coasting
  hullMax: 100,
  trailLength: 26,

  // Scanning
  scanBaseRange: 260,
  scanRangePerLevel: 90,
  scanBaseRate: 26, // % per second
  scanRatePerLevel: 12,

  // Harvesting
  harvestSeconds: 2.5,
  harvestRange: 90, // edge-to-edge
  gasScoopFuel: 60,

  // Docking + shop
  dockRange: 150, // edge-to-edge from the station
  fuelPrice: 2, // credits per unit
  repairPrice: 1, // credits per hull point
  sellPrices: { ore: 6, ice: 4, bio: 9, relic: 40 },
  upgrades: [
    { id: 'tank', name: 'Fuel Tank', desc: '+40 max fuel', cost: 60 },
    { id: 'scanner', name: 'Scanner Array', desc: '+90 scan range, faster scan', cost: 80 },
    { id: 'engine', name: 'Engine Tuning', desc: '+25% thrust', cost: 90 },
    { id: 'shield', name: 'Shield Plate', desc: 'asteroid damage halved', cost: 70 },
  ],

  // Solar flares
  flareFirstAt: 70, // seconds into the mission
  flareGapMin: 75,
  flareGapMax: 110,
  flareWarnSeconds: 10,
  flareActiveSeconds: 15,
  flareScanFactor: 0.5, // scan rate while a flare burns
  flareBurnFactor: 2.2, // fuel burn while a flare burns

  // Asteroids
  asteroidDamage: 9,
  asteroidCooldown: 0.9, // seconds between hits
  asteroidKnockback: 160, // u/s shove away from the rock

  // Losing the ship
  strandedSeconds: 5, // fuel at 0 while undocked before the mission ends

  // Autopilot
  autopilotMaxFactor: 0.8, // desired speed cap as a share of max speed
  autopilotMinSpeed: 50,
  autopilotStopDist: 30,
  autopilotStopSpeed: 80,
  autopilotBrakeDist: 140,
  autopilotBrakeSpeed: 90,
};

export const STARTING_CREDITS = 25;

export const COLOURS = {
  bg: '#04070f',
  panel: 'rgba(8,20,36,0.86)',
  panelEdge: '#1e3a52',
  text: '#dfe9f2',
  dim: '#8fa8bd',
  accent: '#57d8ff',
  gold: '#e8c15a',
  good: '#7ee081',
  warn: '#ff9a3c',
  danger: '#ff5a4e',
  purple: '#c77dff',
};

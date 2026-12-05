// The survey ship: position, velocity, tanks, cargo and upgrades, plus
// the flight model (thrust, brake, drag, soft bounce at the sector edge).
import { CONFIG } from './config.js';

export function newShip(sector) {
  return {
    x: sector.station.x + 130,
    y: sector.station.y + 40,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    fuel: CONFIG.fuelMax,
    hull: CONFIG.hullMax,
    ore: 0,
    ice: 0,
    bio: 0,
    relic: 0,
    thrusting: false,
    upgrades: { tank: 0, scanner: 0, engine: 0, shield: 0 },
    trail: [],
  };
}

export function fuelMax(ship) {
  return CONFIG.fuelMax + 40 * ship.upgrades.tank;
}

export function engineMultiplier(ship) {
  return 1 + 0.25 * ship.upgrades.engine;
}

export function scanRange(ship) {
  return CONFIG.scanBaseRange + CONFIG.scanRangePerLevel * ship.upgrades.scanner;
}

export function scanRate(ship) {
  return CONFIG.scanBaseRate + CONFIG.scanRatePerLevel * ship.upgrades.scanner;
}

// Edge-to-edge distance between two circular bodies; 0 when touching.
export function distanceTo(ax, ay, ar, bx, by, br) {
  return Math.max(0, Math.hypot(ax - bx, ay - by) - ar - br);
}

export function speedOf(ship) {
  return Math.hypot(ship.vx, ship.vy);
}

// One physics step. thrust is a unit vector (or {x:0,y:0}); braking
// decelerates along the velocity. flareActive doubles fuel burn.
// A ship with no fuel cannot thrust.
export function stepShip(ship, thrust, braking, dt, flareActive) {
  const burnFactor = flareActive ? CONFIG.flareBurnFactor : 1;
  const thrusting = (thrust.x !== 0 || thrust.y !== 0) && ship.fuel > 0;
  ship.thrusting = thrusting;
  if (thrusting) {
    const accel = CONFIG.thrust * engineMultiplier(ship);
    ship.vx += thrust.x * accel * dt;
    ship.vy += thrust.y * accel * dt;
    ship.fuel = Math.max(0, ship.fuel - CONFIG.fuelBurnThrust * dt * burnFactor);
  } else {
    ship.fuel = Math.max(0, ship.fuel - CONFIG.fuelBurnIdle * dt * burnFactor);
  }

  let speed = speedOf(ship);
  if (braking && speed > 0) {
    const next = Math.max(0, speed - CONFIG.brake * dt);
    ship.vx *= next / speed;
    ship.vy *= next / speed;
    speed = next;
  }

  // Drag, then clamp to max speed.
  const dragScale = Math.exp(-CONFIG.drag * dt);
  ship.vx *= dragScale;
  ship.vy *= dragScale;
  speed = speedOf(ship);
  if (speed > CONFIG.maxSpeed) {
    ship.vx *= CONFIG.maxSpeed / speed;
    ship.vy *= CONFIG.maxSpeed / speed;
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // Soft bounce at the sector bounds.
  const r = CONFIG.shipRadius;
  if (ship.x < r) { ship.x = r; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > CONFIG.sectorW - r) { ship.x = CONFIG.sectorW - r; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < r) { ship.y = r; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > CONFIG.sectorH - r) { ship.y = CONFIG.sectorH - r; ship.vy = -Math.abs(ship.vy) * 0.5; }

  // The nose follows the velocity; the trail remembers the last positions.
  if (speedOf(ship) > 20) ship.angle = Math.atan2(ship.vy, ship.vx);
  ship.trail.unshift({ x: ship.x, y: ship.y });
  if (ship.trail.length > CONFIG.trailLength) ship.trail.length = CONFIG.trailLength;
}

export function damageHull(ship, amount) {
  const taken = ship.upgrades.shield > 0 ? amount / 2 : amount;
  ship.hull = Math.max(0, ship.hull - taken);
  return taken;
}

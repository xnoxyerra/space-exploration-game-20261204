// Scripted play: drives the REAL game in fixed 1/60 steps through the
// real inputs (onWorldClick, keys in input.keys, onKeyAction), so the
// screenshots are honest renders of actual play. Shot kinds:
//   start    — the title screen, untouched.
//   play     — survey Mire + Ilyra, harvest Mire, scan Taln to 55%, E held.
//   discover — survey the first anomaly to 100% (banner visible).
//   end      — a full-mission policy: survey every chart target, refuel
//              at the gas giant or the station, harvest when flush, then
//              dock home for the complete screen.
import { createGame, startGame, updateGame, surveyPercent, totalScore, snapshot, onWorldClick, onKeyAction } from './game.js';
import { chartTargets } from './world.js';
import { speedOf } from './ship.js';

let updateFn = updateGame;

export function bindUpdate(fn) {
  updateFn = fn;
}

function step(game, n = 1) {
  for (let i = 0; i < n; i++) updateFn(game, 1 / 60);
}

function holdKey(game, code, on = true) {
  game.input.keys[code] = on;
}

function pressKey(game, code) {
  onKeyAction(game, code);
}

// Fly to a world point and wait until the autopilot has stopped there
// (or the ship is within `within` units and slow). Returns steps taken.
export function flyTo(game, x, y, within = 200, guard = 12000) {
  onWorldClick(game, x, y);
  let steps = 0;
  while (steps < guard && game.screen === 'playing') {
    step(game, 1);
    steps++;
    const d = Math.hypot(game.ship.x - x, game.ship.y - y);
    const speed = speedOf(game.ship);
    if (!game.waypoint && speed < 100) break;
    if (d < within && speed < 100) break;
  }
  return steps;
}

// Hold E until a body reaches `pct` surveyed (progress banks on the body).
export function scanBodyUntil(game, body, pct, leaveHeld = false) {
  holdKey(game, 'KeyE', true);
  let steps = 0;
  while (steps < 20000 && body.surveyed < pct && game.screen === 'playing') {
    step(game, 1);
    steps++;
  }
  if (!leaveHeld) holdKey(game, 'KeyE', false);
  return steps;
}

export function scanBody(game, body, pct = 100) {
  flyTo(game, body.x, body.y, 200);
  return scanBodyUntil(game, body, pct);
}

// Hold F until a surveyed body is harvested (gas giants scoop fuel).
export function harvestBody(game, body) {
  holdKey(game, 'KeyF', true);
  let steps = 0;
  while (steps < 600 && !body.harvested && game.screen === 'playing') {
    step(game, 1);
    steps++;
  }
  holdKey(game, 'KeyF', false);
  return steps;
}

// Fly home, dock, sell everything, fill the tanks, patch the hull.
// When stayDocked is true the ship stays docked (the win check runs on
// the next steps, which is how a finished mission ends).
export function serviceAtStation(game, stayDocked = false) {
  const station = game.sector.station;
  flyTo(game, station.x, station.y, 110);
  pressKey(game, 'KeyF');
  step(game, 5);
  if (game.screen !== 'playing') return;
  if (game.docked) {
    pressKey(game, 'KeyV');
    pressKey(game, 'KeyB');
    pressKey(game, 'KeyG');
    if (!stayDocked) {
      pressKey(game, 'KeyF');
      step(game, 2);
    }
  }
}

function surveyTarget(game, body) {
  flyTo(game, body.x, body.y, 200);
  scanBodyUntil(game, body, 100);
  if (game.screen === 'playing' && game.ship.fuel > 45 && !body.harvested) {
    harvestBody(game, body);
  }
}

// The full-mission policy. Survey the nearest unsurveyed chart target;
// refuel at the gas giant while it can still scoop, else at the
// station; service the hull when it gets thin; then dock home.
export function playFullMission(game) {
  const gas = game.sector.planets.find((p) => p.kind === 'gas');
  let iterations = 0;
  let refuelStreak = 0;
  while (game.screen === 'playing' && game.elapsed < 595 && iterations < 200) {
    iterations++;
    const targets = chartTargets(game.sector).filter((t) => t.surveyed < 100);
    if (targets.length === 0) {
      serviceAtStation(game, true);
      break;
    }
    if (game.ship.fuel < 55 && refuelStreak < 2) {
      refuelStreak++;
      if (gas.surveyed >= 100 && !gas.harvested) {
        flyTo(game, gas.x, gas.y, 200);
        harvestBody(game, gas);
      } else if (gas.surveyed < 100) {
        surveyTarget(game, gas);
      } else {
        serviceAtStation(game);
      }
      continue;
    }
    if (game.ship.hull < 40) {
      serviceAtStation(game);
      continue;
    }
    refuelStreak = 0;
    let best = null;
    let bestD = Infinity;
    for (const t of targets) {
      const d = Math.hypot(t.x - game.ship.x, t.y - game.ship.y);
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }
    surveyTarget(game, best);
  }
  return snapshot(game);
}

function describe(game) {
  const s = snapshot(game);
  const done = chartTargets(game.sector).filter((t) => t.surveyed >= 100).map((t) => t.name).join('+');
  return `screen=${s.screen} score=${s.score} survey=${s.survey}% done=[${done}] discoveries=${s.discoveries} elapsed=${s.elapsed}s fuel=${s.ship.fuel} hull=${s.ship.hull} credits=${s.credits}`;
}

export function buildShotState(game, kind) {
  if (kind === 'start') {
    return 'title screen (press ENTER to launch)';
  }
  startGame(game);
  if (kind === 'play') {
    const byName = (name) => game.sector.planets.find((p) => p.name === name);
    const mire = byName('Mire');
    const ilyra = byName('Ilyra');
    const taln = byName('Taln');
    surveyTarget(game, mire);
    flyTo(game, ilyra.x, ilyra.y, 200);
    scanBodyUntil(game, ilyra, 100);
    flyTo(game, taln.x, taln.y, 200);
    scanBodyUntil(game, taln, 55, true); // leave E held for the frame
    return `play: ${describe(game)} (Taln ${taln.surveyed}%, E held)`;
  }
  if (kind === 'discover') {
    const anomaly = game.sector.anomalies[0];
    flyTo(game, anomaly.x, anomaly.y, 200);
    scanBodyUntil(game, anomaly, 100);
    return `discover: ${describe(game)} (banner: ${game.bannerText})`;
  }
  if (kind === 'end') {
    playFullMission(game);
    return `end: ${describe(game)}`;
  }
  throw new Error(`unknown shot kind: ${kind}`);
}

export { createGame };

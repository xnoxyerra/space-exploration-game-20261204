// Verge Survey — the game itself: mission state, loop, economy, hazards,
// autopilot, scanning, harvesting, docking and the win/lose rules.
// Rendering lives in render.js; scripted play lives in shots.js.
import { CONFIG, STARTING_CREDITS } from './config.js';
import { mulberry32 } from './random.js';
import { buildSector, allBodies, chartTargets } from './world.js';
import { newShip, fuelMax, scanRange, scanRate, stepShip, damageHull, distanceTo, speedOf } from './ship.js';
import { newInput, thrustVector, keyHeld, clearKeys } from './input.js';
import { newAudio, unlockAudio, playBlip, playScanTick, playDiscovery, playHarvest, playDock, playAlarm, playThud, playWin } from './audio.js';

export function createGame(seed = 1) {
  const sector = buildSector(seed);
  const ship = newShip(sector);
  return {
    seed,
    sector,
    ship,
    camera: {
      x: Math.max(0, Math.min(CONFIG.sectorW - CONFIG.viewW, ship.x - CONFIG.viewW / 2)),
      y: Math.max(0, Math.min(CONFIG.sectorH - CONFIG.viewH, ship.y - CONFIG.viewH / 2)),
    },
    screen: 'title', // title | playing | paused | end
    elapsed: 0,
    credits: STARTING_CREDITS,
    discoveries: 0,
    target: null,
    waypoint: null,
    settling: false, // autopilot easing the ship to a full stop after arrival
    scanning: null,
    harvest: null,
    docked: false,
    log: [],
    bannerText: '',
    bannerUntil: 0,
    flare: { nextAt: CONFIG.flareFirstAt, state: 'idle', warnUntil: 0, activeUntil: 0 },
    flareRng: mulberry32((seed * 7919 + 13) >>> 0),
    asteroidCooldown: 0,
    strandedTimer: 0,
    scanTickTimer: 0,
    endState: null,
    showHelp: false,
    showMinimap: true,
    navAssist: true,
    input: newInput(),
    audio: newAudio(),
  };
}

// Rebuild the game in place (same object identity for the debug handle).
// The input and audio objects are kept: the input listener writes into
// the input object it was given, so replacing it would silently drop
// every key after the first launch.
export function restartGame(game) {
  const oldInput = game.input;
  const oldAudio = game.audio;
  const fresh = createGame(game.seed);
  for (const key of Object.keys(fresh)) game[key] = fresh[key];
  game.input = oldInput;
  game.audio = oldAudio;
  clearKeys(game.input);
}

export function startGame(game) {
  restartGame(game);
  game.screen = 'playing';
  addLog(game, 'Mission started — survey all 6 chart targets, then dock at Harborlight Station.', 'info');
  addLog(game, 'Click a planet to set a target. Hold E to scan, F to harvest.', 'info');
}

export function missionClock(game) {
  const s = Math.max(0, Math.floor(game.elapsed));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

// Mean survey over the six chart targets, 0–100.
export function surveyPercent(game) {
  const targets = chartTargets(game.sector);
  if (targets.length === 0) return 0;
  return Math.floor(targets.reduce((sum, b) => sum + b.surveyed, 0) / targets.length);
}

// 2 x surveyed points over every body + credits + 3 x seconds left (win only).
export function totalScore(game) {
  let sum = 0;
  for (const b of allBodies(game.sector)) sum += b.surveyed;
  let score = 2 * sum + game.credits;
  if (game.endState && game.endState.won) {
    score += 3 * Math.max(0, Math.floor(CONFIG.missionSeconds - game.elapsed));
  }
  return score;
}

export function addLog(game, text, kind = 'info') {
  game.log.push({ t: missionClock(game), text, kind });
  while (game.log.length > 40) game.log.shift();
}

export function showBanner(game, text) {
  game.bannerText = text;
  game.bannerUntil = game.elapsed + 4;
}

export function bannerActive(game) {
  return game.bannerText !== '' && game.elapsed < game.bannerUntil;
}

export function flareActive(game) {
  return game.flare.state === 'active';
}

function applyFindBonus(game, body) {
  const find = body.find;
  const bonus = find.bonus;
  const ship = game.ship;
  const parts = [];
  if (bonus.credits) { game.credits += bonus.credits; parts.push(`+${bonus.credits} cr`); }
  if (bonus.ore) { ship.ore += bonus.ore; parts.push(`+${bonus.ore} ore`); }
  if (bonus.ice) { ship.ice += bonus.ice; parts.push(`+${bonus.ice} ice`); }
  if (bonus.bio) { ship.bio += bonus.bio; parts.push(`+${bonus.bio} bio`); }
  if (bonus.fuel) { ship.fuel = Math.min(fuelMax(ship), ship.fuel + bonus.fuel); parts.push(`+${bonus.fuel} fuel`); }
  if (bonus.relic) { ship.relic += bonus.relic; parts.push(`+${bonus.relic} relic`); }
  game.discoveries += 1;
  addLog(game, `Surveyed ${body.name}: ${find.label} — ${find.text} (${parts.join(', ')})`, 'find');
  showBanner(game, `${body.name}: ${find.label} found! (${parts.join(', ')})`);
  playDiscovery(game.audio);
}

export function finishSurvey(game, body) {
  body.surveyed = 100;
  body.progress = 100;
  body.findRevealed = true;
  applyFindBonus(game, body);
}

// The body E is scanning right now: the targeted one if it is in range,
// else the nearest body in range. Null when nothing is scannable.
export function nearestBodyInRange(game) {
  const ship = game.ship;
  const range = scanRange(ship);
  if (game.target) {
    const d = distanceTo(ship.x, ship.y, CONFIG.shipRadius, game.target.x, game.target.y, game.target.r);
    if (d <= range) return game.target;
  }
  let best = null;
  let bestD = Infinity;
  for (const body of allBodies(game.sector)) {
    const d = distanceTo(ship.x, ship.y, CONFIG.shipRadius, body.x, body.y, body.r);
    if (d <= range && d < bestD) {
      bestD = d;
      best = body;
    }
  }
  return best;
}

export function updateScanning(game, dt) {
  if (game.docked) { game.scanning = null; return; }
  if (!keyHeld(game.input, 'KeyE')) { game.scanning = null; return; }
  const body = nearestBodyInRange(game);
  if (!body || body.surveyed >= 100) { game.scanning = null; return; }
  game.scanning = body;
  const rate = scanRate(game.ship) * (flareActive(game) ? CONFIG.flareScanFactor : 1);
  body.progress += rate * dt;
  // Partial progress is banked on the body and resumes — never reset.
  body.surveyed = Math.min(99, Math.floor(body.progress));
  game.scanTickTimer += dt;
  if (game.scanTickTimer >= 0.25) {
    game.scanTickTimer = 0;
    playScanTick(game.audio);
  }
  if (body.progress >= 100) {
    finishSurvey(game, body);
    game.scanning = null;
  }
}

function completeHarvest(game, body) {
  body.harvested = true;
  const ship = game.ship;
  if (body.kind === 'gas') {
    ship.fuel = Math.min(fuelMax(ship), ship.fuel + CONFIG.gasScoopFuel);
    addLog(game, `Scooped +${CONFIG.gasScoopFuel} fuel from ${body.name}.`, 'good');
    showBanner(game, `Scooped +${CONFIG.gasScoopFuel} fuel from ${body.name}`);
  } else {
    const parts = [];
    if (body.yields.ore) { ship.ore += body.yields.ore; parts.push(`+${body.yields.ore} ore`); }
    if (body.yields.ice) { ship.ice += body.yields.ice; parts.push(`+${body.yields.ice} ice`); }
    if (body.yields.bio) { ship.bio += body.yields.bio; parts.push(`+${body.yields.bio} bio`); }
    addLog(game, `Harvested ${body.name} (${parts.join(', ')}).`, 'good');
    showBanner(game, `Harvested ${body.name} (${parts.join(', ')})`);
  }
  playHarvest(game.audio);
}

export function updateHarvest(game, dt) {
  if (game.docked) { game.harvest = null; return; }
  if (!keyHeld(game.input, 'KeyF')) { game.harvest = null; return; }
  const ship = game.ship;
  let best = null;
  let bestD = Infinity;
  for (const planet of game.sector.planets) {
    if (planet.surveyed < 100 || planet.harvested) continue;
    const d = distanceTo(ship.x, ship.y, CONFIG.shipRadius, planet.x, planet.y, planet.r);
    if (d <= CONFIG.harvestRange && d < bestD) {
      bestD = d;
      best = planet;
    }
  }
  if (!best) { game.harvest = null; return; }
  const prev = game.harvest;
  const progress = (prev && prev.body === best ? prev.progress : 0) + dt / CONFIG.harvestSeconds;
  game.harvest = { body: best, progress };
  if (progress >= 1) {
    completeHarvest(game, best);
    game.harvest = null;
  }
}

export function nearStation(game) {
  const st = game.sector.station;
  return distanceTo(game.ship.x, game.ship.y, CONFIG.shipRadius, st.x, st.y, st.r) <= CONFIG.dockRange;
}

// F is a keypress, never a hold: holding F is harvest, and a held key
// would re-dock the frame after undocking.
export function tryDock(game) {
  if (game.docked) {
    game.docked = false;
    addLog(game, 'Undocked from Harborlight Station.', 'info');
    playBlip(game.audio);
    return;
  }
  if (!nearStation(game)) return;
  game.docked = true;
  game.waypoint = null;
  game.settling = false;
  game.ship.vx = 0;
  game.ship.vy = 0;
  addLog(game, 'Docked at Harborlight Station. B fuel · G repair · V sell · 1-4 upgrades · F undock.', 'good');
  showBanner(game, 'Docked at Harborlight Station');
  playDock(game.audio);
}

export function buyFuel(game) {
  if (!game.docked) return;
  const ship = game.ship;
  const room = Math.floor(fuelMax(ship) - ship.fuel);
  const afford = Math.floor(game.credits / CONFIG.fuelPrice);
  const amount = Math.min(room, afford);
  if (amount <= 0) {
    addLog(game, room <= 0 ? 'Fuel tanks already full.' : 'Not enough credits for fuel.', 'warn');
    return;
  }
  ship.fuel += amount;
  game.credits -= amount * CONFIG.fuelPrice;
  addLog(game, `Bought ${amount} fuel for ${amount * CONFIG.fuelPrice} cr.`, 'info');
  playBlip(game.audio);
}

export function repairHull(game) {
  if (!game.docked) return;
  const ship = game.ship;
  const amount = Math.min(Math.floor(CONFIG.hullMax - ship.hull), game.credits);
  if (amount <= 0) {
    addLog(game, ship.hull >= CONFIG.hullMax ? 'Hull already at full strength.' : 'Not enough credits for repairs.', 'warn');
    return;
  }
  ship.hull += amount;
  game.credits -= amount * CONFIG.repairPrice;
  addLog(game, `Repaired ${amount} hull for ${amount * CONFIG.repairPrice} cr.`, 'info');
  playBlip(game.audio);
}

export function sellCargo(game) {
  if (!game.docked) return;
  const ship = game.ship;
  const p = CONFIG.sellPrices;
  const total = ship.ore * p.ore + ship.ice * p.ice + ship.bio * p.bio + ship.relic * p.relic;
  if (total <= 0) {
    addLog(game, 'Cargo hold is empty — nothing to sell.', 'warn');
    return;
  }
  game.credits += total;
  ship.ore = 0;
  ship.ice = 0;
  ship.bio = 0;
  ship.relic = 0;
  addLog(game, `Sold all cargo for +${total} cr.`, 'good');
  playBlip(game.audio);
}

export function buyUpgrade(game, index) {
  if (!game.docked) return;
  const def = CONFIG.upgrades[index];
  if (!def) return;
  const ship = game.ship;
  if (def.id === 'shield' && ship.upgrades.shield >= 1) {
    addLog(game, 'Shield plate already installed.', 'warn');
    return;
  }
  if (game.credits < def.cost) {
    addLog(game, `Not enough credits for ${def.name} (${def.cost} cr).`, 'warn');
    return;
  }
  game.credits -= def.cost;
  ship.upgrades[def.id] += 1;
  addLog(game, `Installed ${def.name} (${def.desc}) for ${def.cost} cr.`, 'good');
  playBlip(game.audio);
}

export function onKeyAction(game, code) {
  unlockAudio(game.audio);
  if (game.screen === 'title') {
    if (code === 'Enter' || code === 'Space') startGame(game);
    return;
  }
  if (game.screen === 'end') {
    if (code === 'KeyR') startGame(game);
    return;
  }
  if (game.screen === 'paused') {
    if (code === 'KeyP' || code === 'Escape') game.screen = 'playing';
    else if (code === 'KeyR') startGame(game);
    return;
  }
  // Playing.
  switch (code) {
    case 'KeyP':
    case 'Escape':
      game.screen = 'paused';
      break;
    case 'KeyH':
      game.showHelp = !game.showHelp;
      break;
    case 'KeyM':
      game.showMinimap = !game.showMinimap;
      break;
    case 'KeyN':
      game.navAssist = !game.navAssist;
      addLog(game, `Nav assist ${game.navAssist ? 'on' : 'off'}.`, 'info');
      break;
    case 'KeyO':
      game.audio.muted = !game.audio.muted;
      addLog(game, `Sound ${game.audio.muted ? 'muted' : 'on'}.`, 'info');
      break;
    case 'KeyR':
      startGame(game);
      break;
    case 'KeyF':
      tryDock(game);
      break;
    case 'KeyB':
      if (game.docked) buyFuel(game);
      break;
    case 'KeyG':
      if (game.docked) repairHull(game);
      break;
    case 'KeyV':
      if (game.docked) sellCargo(game);
      break;
    case 'Digit1':
    case 'Digit2':
    case 'Digit3':
    case 'Digit4':
      if (game.docked) buyUpgrade(game, Number(code.slice(5)) - 1);
      break;
    default:
      break;
  }
}

// Click a body to target it (waypoint at its edge + 70); click empty
// space to set a bare waypoint. Screen coordinates are already world
// coordinates when this is called (main.js maps them).
export function onWorldClick(game, wx, wy) {
  unlockAudio(game.audio);
  if (game.screen !== 'playing' || game.docked) return;
  const sector = game.sector;
  const candidates = [sector.station, ...sector.planets, ...sector.anomalies];
  let best = null;
  let bestD = Infinity;
  for (const body of candidates) {
    const d = Math.hypot(wx - body.x, wy - body.y);
    if (d < body.r + 24 && d < bestD) {
      bestD = d;
      best = body;
    }
  }
  if (best) {
    game.target = best;
    const dx = best.x - game.ship.x;
    const dy = best.y - game.ship.y;
    const len = Math.hypot(dx, dy) || 1;
    const stop = best.r + 70;
    game.waypoint = { x: best.x - (dx / len) * stop, y: best.y - (dy / len) * stop };
    game.settling = false;
    addLog(game, `Target: ${best.name} — ${best.label}.`, 'info');
    playBlip(game.audio);
  } else {
    game.waypoint = { x: wx, y: wy };
    game.settling = false;
  }
}

export function updateFlare(game) {
  const fl = game.flare;
  if (fl.state === 'idle') {
    if (game.elapsed >= fl.nextAt) {
      fl.state = 'warn';
      fl.warnUntil = game.elapsed + CONFIG.flareWarnSeconds;
      addLog(game, 'Solar flare warning — 10 s to impact. Scans slow, fuel burn doubles.', 'warn');
      playAlarm(game.audio);
    }
  } else if (fl.state === 'warn') {
    if (game.elapsed >= fl.warnUntil) {
      fl.state = 'active';
      fl.activeUntil = game.elapsed + CONFIG.flareActiveSeconds;
      addLog(game, 'Solar flare active! Scan rate halved, fuel burn x2.2.', 'warn');
    }
  } else if (fl.state === 'active') {
    if (game.elapsed >= fl.activeUntil) {
      fl.state = 'idle';
      fl.nextAt = game.elapsed + CONFIG.flareGapMin + game.flareRng() * (CONFIG.flareGapMax - CONFIG.flareGapMin);
      addLog(game, 'Solar flare passed. Skies clear.', 'info');
    }
  }
}

export function updateAsteroids(game, dt) {
  const ship = game.ship;
  for (const belt of game.sector.belts) {
    for (const rock of belt.rocks) {
      rock.angle += rock.drift * dt;
      rock.x = belt.cx + Math.cos(rock.angle) * belt.rx * rock.u;
      rock.y = belt.cy + Math.sin(rock.angle) * belt.ry * rock.u;
    }
  }
  if (game.asteroidCooldown > 0) game.asteroidCooldown -= dt;
  if (game.asteroidCooldown > 0 || game.docked) return;
  for (const belt of game.sector.belts) {
    for (const rock of belt.rocks) {
      const dx = ship.x - rock.x;
      const dy = ship.y - rock.y;
      const d = Math.hypot(dx, dy);
      if (d < CONFIG.shipRadius + rock.r) {
        const taken = damageHull(ship, CONFIG.asteroidDamage);
        const nx = d > 0.001 ? dx / d : 1;
        const ny = d > 0.001 ? dy / d : 0;
        ship.vx += nx * CONFIG.asteroidKnockback;
        ship.vy += ny * CONFIG.asteroidKnockback;
        game.asteroidCooldown = CONFIG.asteroidCooldown;
        addLog(game, `Asteroid strike! Hull -${taken}.`, 'warn');
        showBanner(game, `Asteroid strike! Hull -${taken}`);
        playThud(game.audio);
        return;
      }
    }
  }
}

// Nav assist: thrust toward the waypoint at a speed that falls as the
// ship closes in, coast when fast enough and on course, brake when
// arriving hot or flying past. STOP only when close AND slow — clearing
// the waypoint on proximity alone would let the ship coast past its
// target at 300 u/s.
export function autopilotThrust(game) {
  const wp = game.waypoint;
  if (!wp) return null;
  const ship = game.ship;
  const dx = wp.x - ship.x;
  const dy = wp.y - ship.y;
  const dist = Math.hypot(dx, dy);
  const speed = speedOf(ship);
  const dirx = dist > 0.001 ? dx / dist : 0;
  const diry = dist > 0.001 ? dy / dist : 0;
  const speedAlong = ship.vx * dirx + ship.vy * diry;
  if (dist < CONFIG.autopilotStopDist && speed < CONFIG.autopilotStopSpeed) {
    game.waypoint = null;
    game.settling = true;
    return null;
  }
  if (dist < CONFIG.autopilotBrakeDist && speed > CONFIG.autopilotBrakeSpeed) return { brake: true };
  if (dist < 60 && speed > 30) return { brake: true }; // ease in close so the ship stops at the waypoint instead of coasting past it
  if (speedAlong < -20 && dist < 500) return { brake: true };
  const desired = Math.min(
    CONFIG.autopilotMaxFactor * CONFIG.maxSpeed,
    Math.max(CONFIG.autopilotMinSpeed, dist / 3),
  );
  const onCourse = speed < 5 || speedAlong / speed > 0.97;
  if (speedAlong >= desired * 0.95 && onCourse) return null; // coast
  if (speedAlong > desired * 1.05) return { brake: true };
  return { thrust: { x: dirx, y: diry } };
}

function endGame(game, won, reason) {
  game.endState = { won, reason };
  game.screen = 'end';
  addLog(game, won ? `Mission complete — ${reason}` : `Mission lost — ${reason}`, won ? 'good' : 'warn');
  if (won) playWin(game.audio);
  else playAlarm(game.audio);
}

export function checkEnd(game) {
  if (game.endState) return;
  const allDone = chartTargets(game.sector).every((t) => t.surveyed >= 100);
  if (allDone && game.docked) {
    endGame(game, true, 'All six chart targets surveyed — the Ember Reach is charted.');
    return;
  }
  if (game.ship.hull <= 0) {
    endGame(game, false, 'Hull destroyed.');
    return;
  }
  if (game.elapsed >= CONFIG.missionSeconds) {
    endGame(game, false, 'Mission window closed.');
    return;
  }
  if (game.strandedTimer >= CONFIG.strandedSeconds) {
    endGame(game, false, 'Stranded — fuel exhausted.');
  }
}

export function updateGame(game, dt) {
  if (game.screen !== 'playing') return;
  game.elapsed += dt;
  updateFlare(game);
  const input = game.input;
  const ship = game.ship;
  const active = flareActive(game);
  if (game.docked) {
    // Parked at the station: the clock and flares run, nothing else does.
    checkEnd(game);
    return;
  }
  const tv = thrustVector(input);
  const braking = keyHeld(input, 'Space');
  // Manual thrust cancels the waypoint.
  if (tv.active) {
    game.waypoint = null;
    game.settling = false;
  }
  let thrust = { x: 0, y: 0 };
  let brake = braking;
  if (tv.active) {
    thrust = { x: tv.x, y: tv.y };
  } else if (game.waypoint && game.navAssist) {
    const ap = autopilotThrust(game);
    if (ap) {
      if (ap.thrust) thrust = ap.thrust;
      if (ap.brake) brake = true;
    }
  } else if (game.settling) {
    if (speedOf(ship) > 8) brake = true;
    else game.settling = false;
  }
  stepShip(ship, thrust, brake, dt, active);
  game.camera.x = Math.max(0, Math.min(CONFIG.sectorW - CONFIG.viewW, ship.x - CONFIG.viewW / 2));
  game.camera.y = Math.max(0, Math.min(CONFIG.sectorH - CONFIG.viewH, ship.y - CONFIG.viewH / 2));
  updateScanning(game, dt);
  updateHarvest(game, dt);
  updateAsteroids(game, dt);
  if (ship.fuel <= 0) game.strandedTimer += dt;
  else game.strandedTimer = 0;
  checkEnd(game);
}

// A small, stable view of the game for tests and the debug handle.
export function snapshot(game) {
  const ship = game.ship;
  return {
    screen: game.screen,
    target: game.target ? game.target.name : null,
    waypoint: game.waypoint ? { x: Math.round(game.waypoint.x), y: Math.round(game.waypoint.y) } : null,
    ship: {
      x: Math.round(ship.x),
      y: Math.round(ship.y),
      speed: Math.round(speedOf(ship)),
      fuel: Math.round(ship.fuel * 10) / 10,
      hull: Math.round(ship.hull),
      ore: ship.ore,
      ice: ship.ice,
      bio: ship.bio,
      relic: ship.relic,
    },
    credits: game.credits,
    survey: surveyPercent(game),
    discoveries: game.discoveries,
    elapsed: Math.round(game.elapsed * 10) / 10,
    timeLeft: Math.max(0, Math.floor(CONFIG.missionSeconds - game.elapsed)),
    score: totalScore(game),
    docked: game.docked,
    logCount: game.log.length,
    lastLog: game.log.length > 0 ? game.log[game.log.length - 1].text : '',
    end: game.endState,
  };
}

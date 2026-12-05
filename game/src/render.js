// Verge Survey — all canvas drawing. One 1280x800 canvas, no images,
// no fonts, no libraries: every planet, ship and panel is drawn here.
// render(ctx, game, now) is a pure function of the game state and the
// render clock, so a fixed `now` always paints the same frame.
import { CONFIG, COLOURS } from './config.js';
import { chartTargets } from './world.js';
import { distanceTo, speedOf } from './ship.js';
import { missionClock, surveyPercent, totalScore, bannerActive, flareActive } from './game.js';

const W = CONFIG.viewW;
const H = CONFIG.viewH;

function mod(v, m) {
  return ((v % m) + m) % m;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, border = COLOURS.panelEdge) {
  rr(ctx, x, y, w, h, 8);
  ctx.fillStyle = COLOURS.panel;
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 1;
  ctx.stroke();
}

function text(ctx, str, x, y, size = 13, color = COLOURS.text, align = 'left', bold = false) {
  ctx.font = `${bold ? 'bold ' : ''}${size}px system-ui, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

function bar(ctx, x, y, w, h, frac, fill, bg = '#0d1c2c') {
  rr(ctx, x, y, w, h, 3);
  ctx.fillStyle = bg;
  ctx.fill();
  const f = Math.max(0, Math.min(1, frac));
  if (f > 0) {
    rr(ctx, x, y, Math.max(4, w * f), h, 3);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.strokeStyle = COLOURS.panelEdge;
  ctx.lineWidth = 1;
  rr(ctx, x, y, w, h, 3);
  ctx.stroke();
}

function wrapLines(ctx, str, maxWidth) {
  const words = str.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line === '' ? word : `${line} ${word}`;
    if (ctx.measureText(next).width > maxWidth && line !== '') {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line !== '') lines.push(line);
  return lines;
}

// ---------------------------------------------------------------- background

function drawBackground(ctx, game, now) {
  ctx.fillStyle = COLOURS.bg;
  ctx.fillRect(0, 0, W, H);
  const cam = game.camera;
  for (const neb of game.sector.nebulae) {
    const sx = mod(neb.x - cam.x * 0.12, 1680) - 200;
    const sy = mod(neb.y - cam.y * 0.12, 1200) - 200;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, neb.r);
    g.addColorStop(0, neb.color);
    g.addColorStop(1, 'rgba(4,7,15,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, neb.r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const star of game.sector.stars) {
    const sx = mod(star.x - cam.x * star.parallax, 1320) - 20;
    const sy = mod(star.y - cam.y * star.parallax, 840) - 20;
    const twinkle = 0.75 + 0.25 * Math.sin(now / 300 + star.phase);
    ctx.globalAlpha = star.bright * twinkle;
    ctx.fillStyle = star.layer === 2 ? '#ffffff' : '#cfe4f5';
    ctx.fillRect(sx, sy, star.size, star.size);
  }
  ctx.globalAlpha = 1;
}

// ------------------------------------------------------------------- bodies

function drawPlanet(ctx, body, sx, sy, now) {
  const kind = body.kind;
  const colors = { rocky: ['#9a8f7a', '#5e564a'], ice: ['#bfe3f2', '#6fa8c4'], desert: ['#e0b070', '#a67c3d'], gas: ['#d8a35f', '#8a5a2e'], volcanic: ['#e2583a', '#5c1f10'], ocean: ['#3f8fd2', '#144a7a'], jungle: ['#4fae5f', '#1e5c2e'], barren: ['#8d8d94', '#4c4c55'], crystal: ['#c77dff', '#5b2a86'] }[kind];
  const r = body.r;
  ctx.save();
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.clip();
  const g = ctx.createRadialGradient(sx - r * 0.35, sy - r * 0.4, r * 0.1, sx, sy, r);
  g.addColorStop(0, colors[0]);
  g.addColorStop(1, colors[1]);
  ctx.fillStyle = g;
  ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
  if (body.bands) {
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#ffffff';
    for (let i = -2; i <= 2; i++) {
      ctx.fillRect(sx - r, sy + i * r * 0.34 - r * 0.07, r * 2, r * 0.14);
    }
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = '#7a3a1a';
    ctx.beginPath();
    ctx.ellipse(sx + body.storm.x, sy + body.storm.y, body.storm.rx, body.storm.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  for (const c of body.craters) {
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(sx + c.x, sy + c.y, c.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  // Rim light.
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.stroke();
  if (body.rings) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-0.32);
    ctx.scale(1, 0.3);
    ctx.strokeStyle = 'rgba(232,193,90,0.55)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  // Survey progress arc; a full green ring when done.
  if (body.surveyed >= 100) {
    ctx.strokeStyle = COLOURS.good;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, r + 6, 0, Math.PI * 2);
    ctx.stroke();
  } else if (body.surveyed > 0) {
    ctx.strokeStyle = COLOURS.gold;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, r + 6, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * body.surveyed) / 100);
    ctx.stroke();
  }
  if (body.chart) {
    const dy = sy - r - 18;
    const pulse = 1 + 0.12 * Math.sin(now / 350);
    ctx.fillStyle = COLOURS.gold;
    ctx.beginPath();
    ctx.moveTo(sx, dy - 8 * pulse);
    ctx.lineTo(sx + 6 * pulse, dy);
    ctx.lineTo(sx, dy + 8 * pulse);
    ctx.lineTo(sx - 6 * pulse, dy);
    ctx.closePath();
    ctx.fill();
  }
  text(ctx, body.name, sx, sy + r + 18, 13, COLOURS.text, 'center', true);
}

function drawAnomaly(ctx, body, sx, sy, now) {
  const pulse = 1 + 0.14 * Math.sin(now / 400);
  const outer = body.r * pulse;
  const inner = outer * 0.32;
  ctx.fillStyle = COLOURS.purple;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 4;
    const rad = i % 2 === 0 ? outer : inner;
    const px = sx + Math.cos(a) * rad;
    const py = sy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(sx, sy, 5, 0, Math.PI * 2);
  ctx.fill();
  if (body.surveyed >= 100) {
    ctx.strokeStyle = COLOURS.good;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, body.r + 6, 0, Math.PI * 2);
    ctx.stroke();
  } else if (body.surveyed > 0) {
    ctx.strokeStyle = COLOURS.gold;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, body.r + 6, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * body.surveyed) / 100);
    ctx.stroke();
  }
  text(ctx, body.name, sx, sy + body.r + 18, 12, COLOURS.purple, 'center', true);
}

function drawStation(ctx, station, sx, sy, now) {
  const r = station.r;
  ctx.strokeStyle = 'rgba(232,193,90,0.5)';
  ctx.setLineDash([6, 6]);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(sx, sy, r + 18, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#3a2f14';
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = COLOURS.gold;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.stroke();
  // Rotating spokes.
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(now / 4000);
  ctx.strokeStyle = COLOURS.gold;
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.3, Math.sin(a) * r * 0.3);
    ctx.lineTo(Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = COLOURS.gold;
  ctx.beginPath();
  ctx.arc(sx, sy, 9, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, 'HARBORLIGHT STATION', sx, sy - r - 26, 12, COLOURS.gold, 'center', true);
}

function drawAsteroids(ctx, game) {
  const cam = game.camera;
  for (const belt of game.sector.belts) {
    ctx.strokeStyle = 'rgba(143,168,189,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(belt.cx - cam.x, belt.cy - cam.y, belt.rx, belt.ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    for (const rock of belt.rocks) {
      const sx = rock.x - cam.x;
      const sy = rock.y - cam.y;
      if (sx < -30 || sx > W + 30 || sy < -30 || sy > H + 30) continue;
      ctx.fillStyle = '#6d7a88';
      ctx.beginPath();
      ctx.arc(sx, sy, rock.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4a545f';
      ctx.beginPath();
      ctx.arc(sx - rock.r * 0.25, sy - rock.r * 0.25, rock.r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawShip(ctx, game, now) {
  const cam = game.camera;
  const ship = game.ship;
  const sx = ship.x - cam.x;
  const sy = ship.y - cam.y;
  // Engine trail.
  if (ship.trail.length > 1) {
    ctx.strokeStyle = COLOURS.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ship.trail.forEach((p, i) => {
      const px = p.x - cam.x;
      const py = p.y - cam.y;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.globalAlpha = 0.5;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle);
  if (ship.thrusting) {
    const flicker = 0.7 + 0.3 * Math.sin(now / 45 + ship.x * 0.05);
    ctx.fillStyle = '#ff9a3c';
    ctx.beginPath();
    ctx.moveTo(-10, 5);
    ctx.lineTo(-10 - 16 * flicker, 0);
    ctx.lineTo(-10, -5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#dfe9f2';
  ctx.beginPath();
  ctx.moveTo(17, 0);
  ctx.lineTo(-11, 10);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-11, -10);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = COLOURS.accent;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = COLOURS.gold;
  ctx.beginPath();
  ctx.arc(6, 0, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawScanFx(ctx, game, now) {
  const cam = game.camera;
  const ship = game.ship;
  const sx = ship.x - cam.x;
  const sy = ship.y - cam.y;
  if (game.waypoint) {
    ctx.strokeStyle = 'rgba(87,216,255,0.65)';
    ctx.setLineDash([5, 6]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(game.waypoint.x - cam.x, game.waypoint.y - cam.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = COLOURS.accent;
    ctx.beginPath();
    ctx.arc(game.waypoint.x - cam.x, game.waypoint.y - cam.y, 7, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (game.target) {
    ctx.strokeStyle = 'rgba(232,193,90,0.8)';
    ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = -now / 40;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(game.target.x - cam.x, game.target.y - cam.y, game.target.r + 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
  }
  const active = game.scanning ? { body: game.scanning, label: 'SCANNING', color: COLOURS.accent } : null;
  const harvest = game.harvest ? { body: game.harvest.body, label: 'HARVESTING', color: COLOURS.good } : null;
  for (const fx of [active, harvest]) {
    if (!fx) continue;
    const body = fx.body;
    const bx = body.x - cam.x;
    const by = body.y - cam.y;
    const pct = fx.label === 'SCANNING' ? Math.floor(body.progress) : Math.floor(game.harvest.progress * 100);
    const ring = body.r + 10 + mod(now / 40, 22);
    ctx.strokeStyle = fx.color;
    ctx.globalAlpha = 0.8;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(bx, by, ring, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = fx.color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(bx, by, body.r + 8, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * Math.min(100, pct)) / 100);
    ctx.stroke();
    // The label sits on the far side of the body from the ship, so it
    // never lands on top of the ship mid-scan.
    const lx = body.x - ship.x;
    const ly = body.y - ship.y;
    const llen = Math.hypot(lx, ly) || 1;
    const labelX = bx + (lx / llen) * (body.r + 34);
    const labelY = by + (ly / llen) * (body.r + 34);
    text(ctx, `${fx.label} ${Math.min(100, pct)}%`, labelX, labelY, 14, fx.color, 'center', true);
  }
}

// ---------------------------------------------------------------------- HUD

function drawTopBar(ctx, game) {
  const ship = game.ship;
  panel(ctx, 12, 10, 1256, 54);
  text(ctx, 'FUEL', 26, 26, 11, COLOURS.dim, 'left', true);
  bar(ctx, 26, 32, 150, 12, ship.fuel / (CONFIG.fuelMax + 40 * ship.upgrades.tank), ship.fuel < 25 ? COLOURS.danger : COLOURS.accent);
  text(ctx, `${ship.fuel.toFixed(1)}/${CONFIG.fuelMax + 40 * ship.upgrades.tank}`, 182, 43, 12, COLOURS.text, 'left', true);
  text(ctx, 'HULL', 246, 26, 11, COLOURS.dim, 'left', true);
  bar(ctx, 246, 32, 140, 12, ship.hull / CONFIG.hullMax, ship.hull < 30 ? COLOURS.danger : COLOURS.good);
  text(ctx, `${Math.round(ship.hull)}/${CONFIG.hullMax}`, 392, 43, 12, COLOURS.text, 'left', true);
  const clock = missionClock(game);
  const done = chartTargets(game.sector).filter((t) => t.surveyed >= 100).length;
  const centre = `MISSION ${clock}  ·  SURVEY ${surveyPercent(game)}%  ·  ${done}/6  ·  ${game.discoveries} DISCOVERIES`;
  text(ctx, centre, 640, 33, 14, COLOURS.text, 'center', true);
  if (flareActive(game)) text(ctx, 'SOLAR FLARE ACTIVE', 640, 52, 11, COLOURS.danger, 'center', true);
  else if (game.flare.state === 'warn') text(ctx, `FLARE IN ${Math.max(0, Math.ceil(game.flare.warnUntil - game.elapsed))} s`, 640, 52, 11, COLOURS.warn, 'center', true);
  const res = `CR ${game.credits}   ORE ${ship.ore}   ICE ${ship.ice}   BIO ${ship.bio}   RELIC ${ship.relic}`;
  text(ctx, res, 1256, 30, 13, COLOURS.gold, 'right', true);
  text(ctx, 'WASD thrust · SPACE brake · E scan · F harvest/dock · H help', 1256, 50, 10, COLOURS.dim, 'right');
}

function drawObjectives(ctx, game) {
  panel(ctx, 12, 76, 218, 240);
  text(ctx, 'OBJECTIVES', 24, 100, 13, COLOURS.gold, 'left', true);
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = COLOURS.text;
  ctx.textAlign = 'left';
  const lines = wrapLines(ctx, 'Survey all 6 chart targets, then dock at Harborlight Station.', 194);
  lines.forEach((line, i) => text(ctx, line, 24, 120 + i * 15, 12, COLOURS.text));
  let y = 120 + lines.length * 15 + 12;
  for (const target of chartTargets(game.sector)) {
    const done = target.surveyed >= 100;
    ctx.fillStyle = done ? COLOURS.good : COLOURS.dim;
    ctx.beginPath();
    ctx.moveTo(29, y - 4);
    ctx.lineTo(33, y);
    ctx.lineTo(29, y + 4);
    ctx.lineTo(25, y);
    ctx.closePath();
    ctx.fill();
    text(ctx, target.name, 42, y, 12, done ? COLOURS.good : COLOURS.text, 'left', true);
    text(ctx, `${target.surveyed}%`, 218, y, 12, done ? COLOURS.good : COLOURS.dim, 'right', true);
    y += 19;
  }
  if (game.flare.state === 'warn') {
    text(ctx, `FLARE WARNING: ${Math.max(0, Math.ceil(game.flare.warnUntil - game.elapsed))} s`, 24, y + 8, 11, COLOURS.warn, 'left', true);
  } else if (game.flare.state === 'active') {
    text(ctx, 'SOLAR FLARE ACTIVE', 24, y + 8, 11, COLOURS.danger, 'left', true);
    text(ctx, 'scan halved · burn x2.2', 24, y + 24, 11, COLOURS.warn, 'left');
  }
}

function drawLog(ctx, game) {
  panel(ctx, 1038, 76, 230, 340);
  text(ctx, 'LOG', 1050, 100, 13, COLOURS.gold, 'left', true);
  ctx.save();
  ctx.beginPath();
  ctx.rect(1038, 104, 230, 302);
  ctx.clip();
  ctx.font = '12px system-ui, sans-serif';
  const entries = game.log.slice(-7);
  const lines = [];
  for (const entry of entries) {
    const kindColor = entry.kind === 'find' ? COLOURS.gold : entry.kind === 'good' ? COLOURS.good : entry.kind === 'warn' ? COLOURS.warn : COLOURS.text;
    const wrapped = wrapLines(ctx, `[${entry.t}] ${entry.text}`, 202);
    for (const line of wrapped) lines.push({ line, color: kindColor });
  }
  const maxLines = 20;
  const shown = lines.slice(-maxLines);
  shown.forEach((item, i) => text(ctx, item.line, 1050, 122 + i * 15, 12, item.color));
  ctx.restore();
}

function drawTargetPanel(ctx, game) {
  panel(ctx, 12, 616, 340, 150);
  const target = game.target;
  if (!target) {
    text(ctx, 'NO TARGET', 24, 640, 14, COLOURS.dim, 'left', true);
    text(ctx, 'Click a planet, anomaly or station', 24, 662, 12, COLOURS.text);
    text(ctx, 'to set it as your target.', 24, 678, 12, COLOURS.text);
    text(ctx, 'Click empty space to set a waypoint.', 24, 700, 12, COLOURS.dim);
    return;
  }
  const ship = game.ship;
  const dist = distanceTo(ship.x, ship.y, CONFIG.shipRadius, target.x, target.y, target.r);
  text(ctx, target.name.toUpperCase(), 24, 640, 15, COLOURS.text, 'left', true);
  const tag = target.bodyKind === 'station' ? 'STATION' : target.bodyKind === 'anomaly' ? 'ANOMALY' : `${target.label.toUpperCase()}${target.chart ? ' · CHART TARGET' : ''}`;
  text(ctx, `${tag}   ·   DIST ${Math.round(dist).toLocaleString('en-US')} u`, 24, 660, 12, COLOURS.dim);
  if (target.kind !== 'station') {
    text(ctx, `SURVEY ${target.surveyed}%`, 24, 682, 12, COLOURS.text, 'left', true);
    bar(ctx, 110, 672, 180, 10, target.surveyed / 100, target.surveyed >= 100 ? COLOURS.good : COLOURS.gold);
    let y = 704;
    if (target.findRevealed) {
      text(ctx, `Find: ${target.find.label} — ${target.find.text}`, 24, y, 12, COLOURS.gold);
      y += 18;
    }
    if (target.bodyKind === 'planet') {
      const yld = target.yields;
      const parts = [];
      if (target.kind === 'gas') parts.push('scoops +60 fuel');
      else {
        if (yld.ore) parts.push(`ore ${yld.ore}`);
        if (yld.ice) parts.push(`ice ${yld.ice}`);
        if (yld.bio) parts.push(`bio ${yld.bio}`);
      }
      if (parts.length > 0) {
        text(ctx, `Harvest: ${parts.join(' · ')}`, 24, y, 12, COLOURS.text);
        y += 18;
      }
    }
    if (target.surveyed < 100) text(ctx, 'Hold E to scan (range 260)', 24, y, 12, COLOURS.accent);
    else if (target.bodyKind === 'planet' && !target.harvested) text(ctx, 'Hold F to harvest', 24, y, 12, COLOURS.accent);
    else if (target.harvested) text(ctx, 'Harvested — nothing left here', 24, y, 12, COLOURS.dim);
    else text(ctx, 'Fully surveyed', 24, y, 12, COLOURS.good);
  } else {
    text(ctx, 'Home port of the survey. Dock to refuel,', 24, 682, 12, COLOURS.text);
    text(ctx, 'repair, sell cargo and buy upgrades.', 24, 700, 12, COLOURS.text);
    if (game.docked) text(ctx, 'Docked — press F to undock', 24, 726, 12, COLOURS.accent);
    else text(ctx, dist <= CONFIG.dockRange ? 'Press F to dock' : 'Fly within 150 u and press F to dock', 24, 726, 12, COLOURS.accent);
  }
}

function drawMinimap(ctx, game) {
  panel(ctx, 1038, 602, 230, 164);
  const scale = 230 / CONFIG.sectorW;
  const ox = 1038;
  const oy = 602;
  const px = (x) => ox + x * scale;
  const py = (y) => oy + y * scale;
  for (const planet of game.sector.planets) {
    ctx.fillStyle = planet.chart ? COLOURS.gold : '#9fb8cc';
    ctx.beginPath();
    ctx.arc(px(planet.x), py(planet.y), planet.chart ? 4 : 2.5, 0, Math.PI * 2);
    ctx.fill();
    if (planet.chart) {
      ctx.strokeStyle = COLOURS.gold;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(px(planet.x), py(planet.y), 6.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  for (const anomaly of game.sector.anomalies) {
    ctx.fillStyle = COLOURS.purple;
    const ax = px(anomaly.x);
    const ay = py(anomaly.y);
    ctx.beginPath();
    ctx.moveTo(ax, ay - 4);
    ctx.lineTo(ax + 3, ay);
    ctx.lineTo(ax, ay + 4);
    ctx.lineTo(ax - 3, ay);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = COLOURS.gold;
  ctx.beginPath();
  ctx.arc(px(game.sector.station.x), py(game.sector.station.y), 4, 0, Math.PI * 2);
  ctx.fill();
  // Viewport rectangle.
  ctx.strokeStyle = 'rgba(223,233,242,0.7)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px(game.camera.x), py(game.camera.y), CONFIG.viewW * scale, CONFIG.viewH * scale);
  // Ship triangle.
  const sx = px(game.ship.x);
  const sy = py(game.ship.y);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(sx + 5, sy);
  ctx.lineTo(sx - 4, sy + 3.5);
  ctx.lineTo(sx - 4, sy - 3.5);
  ctx.closePath();
  ctx.fill();
  text(ctx, 'GOLD station · RING chart · WHITE ship', 1153, 762, 9, COLOURS.dim, 'center');
}

function drawBanner(ctx, game) {
  if (!bannerActive(game)) return;
  panel(ctx, 320, 84, 640, 64, COLOURS.gold);
  text(ctx, game.bannerText, 640, 122, 16, COLOURS.gold, 'center', true);
}

function drawDockPanel(ctx, game) {
  if (!game.docked) return;
  const ship = game.ship;
  panel(ctx, 360, 210, 560, 380, COLOURS.gold);
  text(ctx, 'HARBORLIGHT STATION', 640, 242, 18, COLOURS.gold, 'center', true);
  text(ctx, 'DOCKED — refuel, repair, trade, upgrade', 640, 264, 12, COLOURS.dim, 'center');
  const row = (y, label, value) => {
    text(ctx, label, 400, y, 13, COLOURS.dim, 'left', true);
    text(ctx, value, 880, y, 13, COLOURS.text, 'right', true);
  };
  row(296, 'CREDITS', `${game.credits} cr`);
  row(318, 'FUEL', `${Math.round(ship.fuel)} / ${CONFIG.fuelMax + 40 * ship.upgrades.tank}`);
  row(340, 'HULL', `${Math.round(ship.hull)} / ${CONFIG.hullMax}`);
  row(362, 'CARGO', `ore ${ship.ore} · ice ${ship.ice} · bio ${ship.bio} · relic ${ship.relic}`);
  text(ctx, '[B] Buy fuel — 2 cr/unit', 400, 400, 13, COLOURS.text, 'left', true);
  text(ctx, '[G] Repair hull — 1 cr/hull', 400, 422, 13, COLOURS.text, 'left', true);
  text(ctx, '[V] Sell all cargo', 400, 444, 13, COLOURS.text, 'left', true);
  CONFIG.upgrades.forEach((up, i) => {
    const owned = ship.upgrades[up.id];
    const line = `[${i + 1}] ${up.name} — ${up.desc} — ${up.cost} cr${owned > 0 ? ` (owned ${owned})` : ''}`;
    text(ctx, line, 400, 476 + i * 20, 13, owned > 0 ? COLOURS.good : COLOURS.text, 'left', true);
  });
  text(ctx, 'Press F to undock', 640, 572, 13, COLOURS.accent, 'center', true);
}

function drawHelp(ctx, game) {
  if (!game.showHelp) return;
  panel(ctx, 390, 150, 500, 500, COLOURS.accent);
  text(ctx, 'HOW TO PLAY', 640, 190, 18, COLOURS.accent, 'center', true);
  const lines = [
    'Survey all 6 chart targets (gold diamonds),',
    'then dock at Harborlight Station to complete',
    'the mission before the 10:00 window closes.',
    '',
    'WASD / ARROWS — thrust      SPACE — brake',
    'CLICK — target a body / set a waypoint',
    'E (hold) — scan the target in range',
    'F (hold) — harvest a surveyed planet',
    'F (press) — dock / undock at the station',
    'B — buy fuel   G — repair   V — sell cargo',
    '1–4 — buy upgrades while docked',
    'N — nav assist   M — map   P — pause',
    'O — mute   R — restart   H — close help',
    '',
    'Fuel burns while you thrust. Solar flares',
    'halve your scan rate and double fuel burn.',
    'Asteroid belts hurt — mind the rocks.',
  ];
  lines.forEach((line, i) => text(ctx, line, 640, 224 + i * 20, 13, COLOURS.text, 'center'));
}

function drawTitle(ctx, game, now) {
  drawBackground(ctx, { ...game, camera: { x: 0, y: 0 } }, now);
  ctx.fillStyle = 'rgba(4,7,15,0.55)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'VERGE SURVEY', 640, 232, 64, COLOURS.text, 'center', true);
  text(ctx, 'CHART THE EMBER REACH', 640, 278, 24, COLOURS.gold, 'center', true);
  text(ctx, 'The Ember Reach is uncharted. Six worlds wait for their names to be written.', 640, 330, 15, COLOURS.text, 'center');
  text(ctx, 'Survey them all, bring the survey home, and dock at Harborlight before the window closes.', 640, 356, 15, COLOURS.text, 'center');
  text(ctx, 'Fuel is finite. Flares are coming. The rocks do not care.', 640, 382, 15, COLOURS.dim, 'center');
  text(ctx, 'WASD / ARROWS thrust  ·  SPACE brake  ·  E scan  ·  F harvest / dock', 640, 436, 14, COLOURS.text, 'center');
  text(ctx, 'CLICK target or waypoint  ·  N nav assist  ·  P pause  ·  M map  ·  H help  ·  O mute  ·  R restart', 640, 462, 14, COLOURS.text, 'center');
  if (Math.floor(now / 500) % 2 === 0) {
    text(ctx, 'PRESS ENTER TO LAUNCH', 640, 540, 20, COLOURS.gold, 'center', true);
  }
  text(ctx, `An original game  ·  Sector seed ${game.seed}  ·  No network, no libraries, no copied art`, 640, 748, 12, COLOURS.dim, 'center');
}

function drawEndScreen(ctx, game) {
  ctx.fillStyle = 'rgba(4,7,15,0.78)';
  ctx.fillRect(0, 0, W, H);
  const end = game.endState;
  panel(ctx, 330, 185, 620, 430, end.won ? COLOURS.good : COLOURS.danger);
  text(ctx, end.won ? 'MISSION COMPLETE' : 'MISSION LOST', 640, 238, 32, end.won ? COLOURS.good : COLOURS.danger, 'center', true);
  text(ctx, end.reason, 640, 270, 14, COLOURS.text, 'center');
  const done = chartTargets(game.sector).filter((t) => t.surveyed >= 100).length;
  const timeLeft = Math.max(0, Math.floor(CONFIG.missionSeconds - game.elapsed));
  const surveyPoints = 2 * game.sector.planets.concat(game.sector.anomalies).reduce((s, b) => s + b.surveyed, 0);
  const rows = [
    ['Chart targets', `${done} / 6`],
    ['Survey points', `${surveyPoints}`],
    ['Credits', `${game.credits} cr`],
    ['Time bonus', end.won ? `+${3 * timeLeft}  (${timeLeft} s left)` : '—'],
    ['Discoveries', `${game.discoveries}`],
  ];
  rows.forEach(([label, value], i) => {
    const y = 312 + i * 28;
    text(ctx, label, 380, y, 14, COLOURS.dim, 'left', true);
    text(ctx, value, 900, y, 14, COLOURS.text, 'right', true);
  });
  text(ctx, 'FINAL SCORE', 380, 478, 16, COLOURS.gold, 'left', true);
  text(ctx, `${totalScore(game)}`, 900, 478, 20, COLOURS.gold, 'right', true);
  text(ctx, `Survey ${surveyPercent(game)}%  ·  Mission time ${missionClock(game)}`, 640, 516, 13, COLOURS.dim, 'center');
  text(ctx, 'Press R to fly the sector again.', 640, 560, 14, COLOURS.accent, 'center', true);
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(4,7,15,0.6)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'PAUSED', 640, 380, 36, COLOURS.text, 'center', true);
  text(ctx, 'Press P to resume  ·  R to restart', 640, 416, 14, COLOURS.dim, 'center');
}

// --------------------------------------------------------------------- render

export function render(ctx, game, now) {
  if (game.screen === 'title') {
    drawTitle(ctx, game, now);
    return;
  }
  const cam = game.camera;
  drawBackground(ctx, game, now);
  drawAsteroids(ctx, game);
  for (const planet of game.sector.planets) {
    drawPlanet(ctx, planet, planet.x - cam.x, planet.y - cam.y, now);
  }
  for (const anomaly of game.sector.anomalies) {
    drawAnomaly(ctx, anomaly, anomaly.x - cam.x, anomaly.y - cam.y, now);
  }
  drawStation(ctx, game.sector.station, game.sector.station.x - cam.x, game.sector.station.y - cam.y, now);
  drawShip(ctx, game, now);
  drawScanFx(ctx, game, now);
  drawTopBar(ctx, game);
  drawObjectives(ctx, game);
  drawLog(ctx, game);
  drawTargetPanel(ctx, game);
  if (game.showMinimap) drawMinimap(ctx, game);
  if (game.screen === 'playing') {
    drawBanner(ctx, game);
    drawDockPanel(ctx, game);
    drawHelp(ctx, game);
  }
  if (game.screen === 'paused') drawPaused(ctx);
  if (game.screen === 'end') drawEndScreen(ctx, game);
}

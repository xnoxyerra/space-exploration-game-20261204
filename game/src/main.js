// Verge Survey — boot. Sets up the canvas, wires input to the game,
// runs the fixed-step loop, and renders one deterministic frame in
// shot mode (?shot=play|start|discover|end&seed=1) for screenshots.
import { createGame, updateGame, snapshot, onKeyAction, onWorldClick } from './game.js';
import { render } from './render.js';
import { buildShotState, bindUpdate } from './shots.js';
import { attachInput, newInput } from './input.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || 1);
const shot = params.get('shot');

const game = createGame(seed);
game.input = newInput();
bindUpdate(updateGame);
window.VERGE = { game, snapshot: () => snapshot(game), seed };

// Clicks arrive in screen pixels; the world is the camera offset away.
function toWorld(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const sx = (clientX - rect.left) * (canvas.width / rect.width);
  const sy = (clientY - rect.top) * (canvas.height / rect.height);
  return { x: sx + game.camera.x, y: sy + game.camera.y };
}

attachInput(canvas, game.input, {
  onKey: (code) => onKeyAction(game, code),
  onClick: (clientX, clientY) => {
    const world = toWorld(clientX, clientY);
    onWorldClick(game, world.x, world.y);
  },
});

if (shot) {
  // Screenshot mode: build the shot state, render exactly one frame at
  // a fixed render clock, no loop — the same URL always paints the
  // same pixels.
  buildShotState(game, shot);
  render(ctx, game, 121000);
} else {
  // Live play: fixed 1/60 steps, at most 5 per frame.
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    acc += dt;
    let steps = 0;
    while (acc >= 1 / 60 && steps < 5) {
      updateGame(game, 1 / 60);
      acc -= 1 / 60;
      steps++;
    }
    if (steps === 5) acc = 0;
    render(ctx, game, now);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

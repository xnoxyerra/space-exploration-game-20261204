// Keyboard + mouse input. The game polls keyHeld for held keys (thrust,
// scan, harvest) and reacts to single presses through hooks.onKey
// (launch, pause, dock, shop). No state lives outside this module.
export function newInput() {
  return { keys: {}, mouse: { x: 0, y: 0 } };
}

export function keyDown(input, code) {
  input.keys[code] = true;
}

export function keyUp(input, code) {
  input.keys[code] = false;
}

export function keyHeld(input, code) {
  return !!input.keys[code];
}

export function clearKeys(input) {
  input.keys = {};
}

// WASD / arrows as a normalised thrust vector.
export function thrustVector(input) {
  let x = 0;
  let y = 0;
  if (keyHeld(input, 'KeyW') || keyHeld(input, 'ArrowUp')) y -= 1;
  if (keyHeld(input, 'KeyS') || keyHeld(input, 'ArrowDown')) y += 1;
  if (keyHeld(input, 'KeyA') || keyHeld(input, 'ArrowLeft')) x -= 1;
  if (keyHeld(input, 'KeyD') || keyHeld(input, 'ArrowRight')) x += 1;
  const len = Math.hypot(x, y);
  if (len > 0) {
    x /= len;
    y /= len;
  }
  return { x, y, active: len > 0 };
}

const GAME_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyF', 'KeyP', 'KeyM',
  'KeyH', 'KeyN', 'KeyO', 'KeyR', 'KeyB', 'KeyG', 'KeyV',
  'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Enter', 'Escape',
]);

export function attachInput(canvas, input, hooks) {
  const onKeyDown = (ev) => {
    if (!GAME_KEYS.has(ev.code)) return;
    ev.preventDefault();
    const wasHeld = !!input.keys[ev.code];
    keyDown(input, ev.code);
    if (!wasHeld && !ev.repeat && hooks.onKey) hooks.onKey(ev.code);
  };
  const onKeyUp = (ev) => {
    if (!GAME_KEYS.has(ev.code)) return;
    keyUp(input, ev.code);
  };
  const onMouseDown = (ev) => {
    input.mouse.x = ev.clientX;
    input.mouse.y = ev.clientY;
    if (hooks.onClick) hooks.onClick(ev.clientX, ev.clientY);
  };
  const onBlur = () => clearKeys(input);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('blur', onBlur);
  return () => {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    canvas.removeEventListener('mousedown', onMouseDown);
    window.removeEventListener('blur', onBlur);
  };
}

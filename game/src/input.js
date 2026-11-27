// input.js — SNOWPEAK RUN input: held-key state, one-shot key presses and a
// click queue in the HUD's fixed 1280×720 coordinate space.

const keys = new Set();
const fresh = new Set();
const clicks = [];
let attached = false;

export function initInput(canvas) {
  if (attached) return;
  attached = true;
  window.addEventListener('keydown', (e) => {
    if (!e.repeat) fresh.add(e.code);
    keys.add(e.code);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => { keys.clear(); fresh.clear(); });
  canvas.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect();
    clicks.push({
      x: (e.clientX - r.left) / r.width * 1280,
      y: (e.clientY - r.top) / r.height * 720,
    });
  });
}

export function isDown(code) {
  return keys.has(code);
}

// True exactly once per physical press of the given code.
export function take(code) {
  if (fresh.has(code)) {
    fresh.delete(code);
    return true;
  }
  return false;
}

export function pollClick() {
  return clicks.length ? clicks.shift() : null;
}

// Called once at the end of every frame so a press can never leak into a
// later frame and fire twice.
export function endFrame() {
  fresh.clear();
}

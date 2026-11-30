// Keyboard and pointer input. Held keys give a movement vector; one-shot presses
// (gather, swing, eat, build, pause) are queued as bit flags and taken once by the loop,
// so a press between two frames is never lost and never counted twice. The pointer
// reports its world position (after the camera) and click events for gathering,
// swinging and placing builds.

export const ACTION_GATHER = 1;
export const ACTION_SWING = 2;
export const ACTION_EAT = 4;
export const ACTION_PAUSE = 8;
export const ACTION_CONFIRM = 16;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);

export function createInput(canvas) {
  let keys = { up: false, down: false, left: false, right: false };
  let actions = 0;
  let gatherKey = false;
  const pointer = { x: 0, y: 0, worldX: 0, worldY: 0, clicked: false, clickX: 0, clickY: 0, down: false };
  let buildKey = null;
  let cancelBuild = false;

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) keys.up = true;
    else if (DOWN.has(event.code)) keys.down = true;
    else if (LEFT.has(event.code)) keys.left = true;
    else if (RIGHT.has(event.code)) keys.right = true;
    else if (event.code === 'KeyE') { gatherKey = true; if (!event.repeat) actions |= ACTION_GATHER; }
    else if (event.code === 'Space') { if (!event.repeat) actions |= ACTION_SWING; event.preventDefault(); }
    else if (event.code === 'KeyQ') { if (!event.repeat) actions |= ACTION_EAT; }
    else if (event.code === 'KeyP' || event.code === 'Escape') {
      if (!event.repeat) {
        if (event.code === 'Escape') cancelBuild = true;
        actions |= ACTION_PAUSE;
      }
    } else if (event.code === 'Enter') { if (!event.repeat) actions |= ACTION_CONFIRM; }
    else if (event.code === 'Digit1') buildKey = 'fire';
    else if (event.code === 'Digit2') buildKey = 'shelter';
    else if (event.code === 'Digit3') buildKey = 'fence';
    else if (event.code === 'Digit4') buildKey = 'torch';
    else if (event.code === 'KeyM') buildKey = 'mute';
    else return;
    if (UP.has(event.code) || DOWN.has(event.code) || LEFT.has(event.code) || RIGHT.has(event.code)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (event.code === 'KeyE') gatherKey = false;
    else if (UP.has(event.code)) keys.up = false;
    else if (DOWN.has(event.code)) keys.down = false;
    else if (LEFT.has(event.code)) keys.left = false;
    else if (RIGHT.has(event.code)) keys.right = false;
  });
  window.addEventListener('blur', () => {
    keys.up = keys.down = keys.left = keys.right = false;
  });

  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = event.clientX - rect.left;
    pointer.y = event.clientY - rect.top;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = event.clientX - rect.left;
    pointer.y = event.clientY - rect.top;
    pointer.down = true;
    pointer.clicked = true;
    pointer.clickX = pointer.x;
    pointer.clickY = pointer.y;
  });
  window.addEventListener('pointerup', () => { pointer.down = false; });

  return {
    pointer,
    /** True while the gather key (E) is held down. */
    gatherHeld() {
      return gatherKey;
    },
    /** Normalised movement vector from held keys, {x, y} or null when idle. */
    moveVector() {
      const x = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      const y = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
      if (x === 0 && y === 0) return null;
      const len = Math.hypot(x, y);
      return { x: x / len, y: y / len };
    },
    hasKeys() {
      return keys.up || keys.down || keys.left || keys.right;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    takeBuildKey() {
      const taken = buildKey;
      buildKey = null;
      return taken;
    },
    takeCancelBuild() {
      const taken = cancelBuild;
      cancelBuild = false;
      return taken;
    },
    takeClick() {
      const taken = pointer.clicked;
      pointer.clicked = false;
      return taken;
    },
  };
}

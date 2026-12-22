// Keyboard and mouse state with one-frame edge detection. Keys map to driving controls and
// menu actions; clicks arrive in canvas coordinates so the HUD can hit-test its buttons.

export const KEYS = {
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  drift: ['ShiftLeft', 'ShiftRight', 'Space'],
  item: ['KeyE'],
  restart: ['KeyR'],
  pause: ['KeyP', 'Escape'],
  confirm: ['Enter', 'Space'],
};

const PREVENT = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab']);

export function createInput(canvas) {
  const held = new Set();
  const pressedEdges = new Set();
  let clicks = [];
  let mouse = { x: 0, y: 0, inside: false };

  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = 1280 / (rect.width || 1280);
    const scaleY = 720 / (rect.height || 720);
    return { x: (event.clientX - rect.left) * scaleX, y: (event.clientY - rect.top) * scaleY };
  }

  window.addEventListener('keydown', (event) => {
    if (PREVENT.has(event.code)) event.preventDefault();
    if (!held.has(event.code)) pressedEdges.add(event.code);
    held.add(event.code);
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  window.addEventListener('blur', () => {
    held.clear();
  });
  canvas.addEventListener('mousemove', (event) => {
    mouse = { ...toCanvas(event), inside: true };
  });
  canvas.addEventListener('mousedown', (event) => {
    const p = toCanvas(event);
    mouse = { ...p, inside: true };
    clicks.push(p);
  });

  function any(codes) {
    for (const code of codes) if (held.has(code)) return true;
    return false;
  }

  function anyPressed(codes) {
    for (const code of codes) if (pressedEdges.has(code)) return true;
    return false;
  }

  return {
    get mouse() {
      return mouse;
    },
    held,
    anyPressed,
    down: (codes) => any(codes),
    takeClicks() {
      const out = clicks;
      clicks = [];
      return out;
    },
    controls() {
      const left = any(KEYS.left) ? 1 : 0;
      const right = any(KEYS.right) ? 1 : 0;
      return {
        steer: right - left,
        throttle: any(KEYS.up) ? 1 : 0,
        brake: any(KEYS.down) ? 1 : 0,
        drift: any(KEYS.drift),
        itemUse: false,
      };
    },
    endFrame() {
      pressedEdges.clear();
    },
  };
}

export function pointInRect(point, rect) {
  return point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h;
}

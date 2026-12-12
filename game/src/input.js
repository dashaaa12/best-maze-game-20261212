// input.js — keyboard and mouse, translated into game intents.
// The game supplies callbacks; this module owns the DOM listeners.

const KEY_DIRS = {
  ArrowUp: 'north', KeyW: 'north',
  ArrowRight: 'east', KeyD: 'east',
  ArrowDown: 'south', KeyS: 'south',
  ArrowLeft: 'west', KeyA: 'west',
};

const ACTION_KEYS = {
  KeyR: 'restart',
  KeyN: 'next',
  KeyP: 'pause',
  Escape: 'pause',
  KeyM: 'mute',
  KeyH: 'hint',
  KeyL: 'dark',
  Enter: 'confirm',
  Space: 'confirm',
};

export function bindInput(canvas, handlers) {
  const held = new Set(); // direction names currently held down

  window.addEventListener('keydown', (ev) => {
    const dir = KEY_DIRS[ev.code];
    if (dir) {
      ev.preventDefault();
      if (!ev.repeat) {
        held.add(dir);
        handlers.step(dir); // one queued step per fresh press
      }
      return;
    }
    const action = ACTION_KEYS[ev.code];
    if (action && !ev.repeat) {
      if (action === 'confirm') ev.preventDefault();
      handlers.action(action);
    }
  });

  window.addEventListener('keyup', (ev) => {
    const dir = KEY_DIRS[ev.code];
    if (dir) held.delete(dir);
  });

  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('pointerdown', (ev) => {
    const rect = canvas.getBoundingClientRect();
    const x = (ev.clientX - rect.left) * (canvas.width / rect.width);
    const y = (ev.clientY - rect.top) * (canvas.height / rect.height);
    handlers.click(x, y);
  });

  return {
    /** The most recently held direction, or null. Used for smooth holding. */
    heldDirection() {
      let last = null;
      for (const dir of held) last = dir;
      return last;
    },
    clearHeld() {
      held.clear();
    },
  };
}

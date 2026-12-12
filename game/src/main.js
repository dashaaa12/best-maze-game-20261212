// main.js — Lantern Deep: game state, movement, pickups, gates, win/lose
// flow, and the animation loop. Drawing lives in render.js, the labyrinth
// itself in maze.js, sound in audio.js, input translation in input.js.

import { LEVELS, DIRS, buildLevel, findPath, edgeKey } from './maze.js';
import { draw, layoutFor, cellAt, cellCenter, formatTime } from './render.js';
import { Particles } from './particles.js';
import { LanternAudio } from './audio.js';
import { bindInput } from './input.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const els = {
  title: document.getElementById('title'),
  win: document.getElementById('win'),
  pause: document.getElementById('pause'),
  winTitle: document.getElementById('winTitle'),
  winStars: document.getElementById('winStars'),
  winStats: document.getElementById('winStats'),
  nextBtn: document.getElementById('nextBtn'),
  levelRow: document.getElementById('levelRow'),
};

const audio = new LanternAudio();
const STEP_SECONDS = 0.115; // one cell of walking

const state = {
  mode: 'title', // title | playing | paused | won
  level: null,
  selected: 0,
  player: { x: 0, y: 0, px: 0, py: 0, facing: 1, moving: false },
  anim: null,
  queue: [],
  steps: 0,
  keysHeld: 0,
  gemsGot: 0,
  hintsUsed: 0,
  elapsed: 0,
  started: false,
  explored: new Set(),
  trail: [],
  dark: false,
  muted: false,
  message: null,
  hintPath: null,
  hintUntil: 0,
  shake: null,
  time: 0,
  particles: new Particles(),
  lastBumpAt: -1,
};

function say(text, seconds = 2.4) {
  state.message = { text, until: state.time + seconds };
}

/** Reveal every cell within lantern reach of (x, y) on the minimap. */
function reveal(x, y) {
  const { cols, rows } = state.level.maze;
  const radius = state.dark ? 1.9 : 2.5;
  for (let cy = Math.max(0, y - 4); cy <= Math.min(rows - 1, y + 4); cy++) {
    for (let cx = Math.max(0, x - 4); cx <= Math.min(cols - 1, x + 4); cx++) {
      if (Math.hypot(cx - x, cy - y) <= radius) state.explored.add(`${cx},${cy}`);
    }
  }
}

/** Load a fresh copy of a level and (optionally) start playing it. */
function loadLevel(index, play) {
  state.selected = index;
  state.level = buildLevel(index);
  const { start, spec } = state.level;
  state.player = { x: start.x, y: start.y, px: start.x, py: start.y, facing: 1, moving: false };
  state.anim = null;
  state.queue = [];
  state.steps = 0;
  state.keysHeld = 0;
  state.gemsGot = 0;
  state.hintsUsed = 0;
  state.elapsed = 0;
  state.started = false;
  state.explored = new Set();
  state.trail = [{ ...start }];
  state.dark = spec.dark;
  state.message = null;
  state.hintPath = null;
  state.shake = null;
  state.particles.clear();
  reveal(start.x, start.y);
  state.mode = play ? 'playing' : 'title';
  els.title.classList.toggle('hidden', play);
  els.win.classList.add('hidden');
  els.pause.classList.add('hidden');
  markSelectedButton();
  if (play) {
    say(`Level ${index + 1} · ${spec.name} — find the teal EXIT`, 3);
  }
}

function markSelectedButton() {
  [...els.levelRow.children].forEach((btn, i) =>
    btn.classList.toggle('sel', i === state.selected));
}

/** Edge keys of gates that are still shut. */
function lockedEdges() {
  return new Set(state.level.gates.filter((g) => !g.open).map((g) => g.edge));
}

/**
 * Path for click-to-move / hints. Locked gates block the way unless you are
 * carrying a key for them; with a key in hand the route may pass a gate and
 * the key is spent as you cross it.
 */
function routeTo(tx, ty) {
  const locked = lockedEdges();
  const blocked = state.keysHeld > 0 ? new Set() : locked;
  return findPath(state.level.maze, state.player.x, state.player.y, tx, ty, blocked);
}

/** Where should the hint point? A key first, if a gate bars the exit. */
function hintTarget() {
  const { exit, keys } = state.level;
  const direct = routeTo(exit.x, exit.y);
  if (direct) return { path: direct, what: 'exit' };
  let best = null;
  for (const k of keys) {
    if (k.taken) continue;
    const path = routeTo(k.x, k.y);
    if (path && (!best || path.length < best.path.length)) best = { path, what: 'key' };
  }
  return best;
}

/** Try to walk one cell. Walls bump; locked gates want a key. */
function attemptStep(dirName) {
  if (state.mode !== 'playing' || state.anim) return false;
  const dir = DIRS.find((d) => d.name === dirName);
  const { maze, gates } = state.level;
  const cell = maze.cells[state.player.y * maze.cols + state.player.x];
  const nx = state.player.x + dir.dx;
  const ny = state.player.y + dir.dy;
  if (dir.dx !== 0) state.player.facing = dir.dx;

  const bump = (locked) => {
    if (state.time - state.lastBumpAt > 0.22) {
      state.lastBumpAt = state.time;
      if (locked) audio.locked(); else audio.bump();
      state.shake = { dx: dir.dx, dy: dir.dy, until: state.time + 0.18 };
      if (locked) say('🔒 Locked gate — find a gold key first');
    }
    state.queue = [];
    return false;
  };

  if (cell.walls[dir.wall]) return bump(false);
  const gate = gates.find((g) => !g.open && g.edge === edgeKey(state.player.x, state.player.y, dirName));
  if (gate) {
    if (state.keysHeld <= 0) return bump(true);
    state.keysHeld--;
    gate.open = true;
    audio.unlockGate();
    say('🔓 The gate swings open!');
    const layout = layoutFor(maze);
    const mid = cellCenter(layout, (state.player.x + nx) / 2, (state.player.y + ny) / 2);
    state.particles.burst(mid.x, mid.y, { count: 22, color: '#ffc460', speed: 120 });
  }

  state.anim = {
    fromX: state.player.x, fromY: state.player.y,
    toX: nx, toY: ny, t: 0,
  };
  state.player.moving = true;
  state.started = true;
  state.steps++;
  audio.step();
  return true;
}

/** Queue a direction from a key press (processed as cells free up). */
function queueStep(dirName) {
  audio.unlock();
  if (state.mode !== 'playing') return;
  if (!state.anim && state.queue.length === 0) attemptStep(dirName);
  else if (state.queue.length < 96) state.queue.push(dirName);
}

/** Click-to-move: BFS a route, then walk it cell by cell. */
function clickMove(px, py) {
  audio.unlock();
  if (state.mode !== 'playing') return;
  const layout = layoutFor(state.level.maze);
  const target = cellAt(layout, state.level.maze, px, py);
  if (!target) return;
  if (target.x === state.player.x && target.y === state.player.y) return;
  // Route from where the current step will land, if mid-stride.
  const from = state.anim ? { x: state.anim.toX, y: state.anim.toY } : state.player;
  const blocked = state.keysHeld > 0 ? new Set() : lockedEdges();
  const path = findPath(state.level.maze, from.x, from.y, target.x, target.y, blocked);
  if (!path) {
    say(state.level.gates.some((g) => !g.open)
      ? 'No way there yet — a locked gate bars the path'
      : 'No way there from here');
    audio.bump();
    return;
  }
  const dirs = [];
  let cx = from.x, cy = from.y;
  for (const step of path) {
    dirs.push(DIRS.find((d) => cx + d.dx === step.x && cy + d.dy === step.y).name);
    cx = step.x; cy = step.y;
  }
  state.queue = dirs;
  if (!state.anim && state.queue.length) attemptStep(state.queue.shift());
}

/** The player has landed on a new cell: trail, map, pickups, exit. */
function arrive(x, y) {
  state.player.x = x;
  state.player.y = y;
  state.player.px = x;
  state.player.py = y;
  state.player.moving = false;
  state.trail.push({ x, y });
  if (state.trail.length > 220) state.trail.splice(0, state.trail.length - 220);
  reveal(x, y);

  const layout = layoutFor(state.level.maze);
  const centre = cellCenter(layout, x, y);
  for (const gem of state.level.gems) {
    if (!gem.taken && gem.x === x && gem.y === y) {
      gem.taken = true;
      state.gemsGot++;
      audio.gem();
      state.particles.burst(centre.x, centre.y, { count: 20, color: '#ff7eb6', speed: 140 });
      say(`💎 Gem gathered — ${state.gemsGot} of ${state.level.gems.length}`, 1.8);
    }
  }
  for (const k of state.level.keys) {
    if (!k.taken && k.x === x && k.y === y) {
      k.taken = true;
      state.keysHeld++;
      audio.key();
      state.particles.burst(centre.x, centre.y, { count: 26, color: '#ffd98a', speed: 150 });
      say('🗝 You found a gold key!');
    }
  }
  if (x === state.level.exit.x && y === state.level.exit.y) winLevel(centre);
}

function winLevel(centre) {
  state.mode = 'won';
  state.queue = [];
  audio.win();
  const layout = layoutFor(state.level.maze);
  const colours = ['#57e6c9', '#ffc460', '#ff7eb6', '#b79bff'];
  colours.forEach((color, i) => {
    state.particles.burst(centre.x, centre.y - layout.cell * 0.4,
      { count: 30, color, speed: 190 + i * 45, life: 1.3, size: 3.4 });
  });

  const { level } = state;
  const ratio = state.steps / Math.max(1, level.solutionLength);
  const gemFrac = level.gems.length ? state.gemsGot / level.gems.length : 1;
  let stars = 1;
  if (ratio <= 2.6) stars = 2;
  if (ratio <= 1.55 && gemFrac >= 0.4) stars = 3;
  if (state.hintsUsed > 2) stars = Math.min(stars, 2);
  const score = Math.max(100,
    1000 + state.gemsGot * 150 - state.steps * 2 - Math.floor(state.elapsed) * 3 - state.hintsUsed * 40);

  const last = level.index === LEVELS.length - 1;
  els.winTitle.textContent = last
    ? '🏆 You lit the Heart of the Deep!'
    : `You escaped ${level.spec.name}!`;
  els.winStars.textContent = '★★★'.slice(0, stars) + '☆☆☆'.slice(0, 3 - stars);
  els.winStats.innerHTML =
    `⏱ ${formatTime(state.elapsed)} &nbsp;·&nbsp; 👣 ${state.steps} steps ` +
    `(shortest ${level.solutionLength})<br>` +
    `💎 ${state.gemsGot}/${level.gems.length} gems &nbsp;·&nbsp; ` +
    `🗺 ${Math.round((state.explored.size / (level.maze.cols * level.maze.rows)) * 100)}% explored` +
    `<br>Score <b>${score}</b>`;
  els.nextBtn.textContent = last ? '↺ Back to Ember Steps' : `Next depth: ${LEVELS[level.index + 1].name} ▸`;
  els.win.classList.remove('hidden');
}

function nextLevel() {
  const next = (state.level.index + 1) % LEVELS.length;
  audio.unlock();
  audio.start();
  loadLevel(next, true);
}

/** Non-movement keys: restart, next, pause, mute, hint, dark, confirm. */
function handleAction(action) {
  audio.unlock();
  switch (action) {
    case 'restart':
      if (state.mode === 'playing' || state.mode === 'paused' || state.mode === 'won') {
        loadLevel(state.level.index, true);
        say('↺ Back to the entrance — lantern relit');
      }
      break;
    case 'next':
      if (state.mode === 'won') nextLevel();
      break;
    case 'pause':
      if (state.mode === 'playing') {
        state.mode = 'paused';
        els.pause.classList.remove('hidden');
      } else if (state.mode === 'paused') {
        state.mode = 'playing';
        els.pause.classList.add('hidden');
      }
      break;
    case 'mute':
      state.muted = audio.toggleMute();
      say(state.muted ? '🔇 Sound off' : '🔊 Sound on', 1.4);
      break;
    case 'dark':
      state.dark = !state.dark;
      reveal(state.player.x, state.player.y);
      say(state.dark ? '🌑 Lantern dimmed — the deep closes in' : '🌕 Lantern bright again', 1.8);
      break;
    case 'hint': {
      if (state.mode !== 'playing') break;
      const target = hintTarget();
      if (!target || !target.path.length) { say('You are already where you need to be'); break; }
      state.hintsUsed++;
      state.hintPath = target.path;
      state.hintUntil = state.time + 2.8;
      audio.hint();
      say(target.what === 'key'
        ? '✦ The lantern flickers toward a gold key…'
        : '✦ The lantern flickers toward the exit…', 2.2);
      break;
    }
    case 'confirm':
      if (state.mode === 'title') { audio.start(); loadLevel(state.selected, true); }
      else if (state.mode === 'won') nextLevel();
      else if (state.mode === 'paused') handleAction('pause');
      break;
  }
}

const input = bindInput(canvas, {
  step: queueStep,
  click: clickMove,
  action: handleAction,
});

/** Advance animation, timers and particles by dt seconds. */
function update(dt) {
  state.time += dt;
  if (state.mode === 'playing' && state.started) state.elapsed += dt;

  if (state.mode === 'playing') {
    if (state.anim) {
      const a = state.anim;
      a.t += dt / STEP_SECONDS;
      const t = Math.min(1, a.t);
      const ease = t * t * (3 - 2 * t); // smoothstep stride
      state.player.px = a.fromX + (a.toX - a.fromX) * ease;
      state.player.py = a.fromY + (a.toY - a.fromY) * ease;
      if (Math.random() < 0.5) {
        const layout = layoutFor(state.level.maze);
        const p = cellCenter(layout, state.player.px, state.player.py);
        state.particles.ember(p.x, p.y - layout.cell * 0.2);
      }
      if (t >= 1) {
        state.anim = null;
        arrive(a.toX, a.toY);
      }
    }
    if (state.mode === 'playing' && !state.anim) {
      if (state.queue.length) attemptStep(state.queue.shift());
      else {
        const held = input.heldDirection();
        if (held) attemptStep(held);
      }
    }
  }

  // Exit portal motes drift up whether you are watching or not.
  if (Math.random() < 0.55) {
    const layout = layoutFor(state.level.maze);
    const p = cellCenter(layout, state.level.exit.x, state.level.exit.y);
    state.particles.mote(p.x, p.y, layout.cell * 0.7);
  }
  state.particles.update(dt);
}

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  if (state.mode !== 'paused') update(dt);
  else state.time += dt * 0.15; // a held breath: flames barely move
  draw(ctx, state);
  requestAnimationFrame(frame);
}

// ---- DOM wiring: title / win / pause overlays ---------------------------
LEVELS.forEach((spec, i) => {
  const btn = document.createElement('button');
  btn.textContent = `${i + 1} · ${spec.name}`;
  btn.title = spec.blurb;
  btn.addEventListener('click', () => {
    audio.unlock();
    audio.start();
    loadLevel(i, true);
  });
  els.levelRow.appendChild(btn);
});
document.getElementById('startBtn').addEventListener('click', () => {
  audio.unlock();
  audio.start();
  loadLevel(state.selected, true);
});
els.nextBtn.addEventListener('click', nextLevel);
document.getElementById('againBtn').addEventListener('click', () =>
  loadLevel(state.level.index, true));
document.getElementById('menuBtn').addEventListener('click', () =>
  loadLevel(state.level.index, false));
document.getElementById('resumeBtn').addEventListener('click', () => handleAction('pause'));

loadLevel(0, false);
requestAnimationFrame(frame);

// A small handle for automated play-testing: read the state, ask for the
// route out, and convert cells to pixels. Playing itself still goes through
// real keyboard and mouse events.
window.__lantern = {
  state() {
    const { level, player } = state;
    return {
      mode: state.mode,
      level: level.index,
      levelName: level.spec.name,
      cols: level.maze.cols,
      rows: level.maze.rows,
      player: { x: player.x, y: player.y },
      exit: { ...level.exit },
      steps: state.steps,
      keysHeld: state.keysHeld,
      gemsGot: state.gemsGot,
      gemsTotal: level.gems.length,
      elapsed: state.elapsed,
      explored: state.explored.size,
      dark: state.dark,
      gates: level.gates.map((g) => ({ ...g })),
      keys: level.keys.map((k) => ({ ...k })),
      gems: level.gems.map((g) => ({ ...g })),
      solutionLength: level.solutionLength,
    };
  },
  /** Direction names from the player to the exit (via a key if needed). */
  pathToExit() {
    const target = hintTarget();
    if (!target) return null;
    const dirs = [];
    let cx = state.player.x, cy = state.player.y;
    for (const step of target.path) {
      dirs.push(DIRS.find((d) => cx + d.dx === step.x && cy + d.dy === step.y).name);
      cx = step.x; cy = step.y;
    }
    return dirs;
  },
  start(index = 0) { loadLevel(index, true); },
  cellPx(x, y) {
    const layout = layoutFor(state.level.maze);
    return { ...cellCenter(layout, x, y), cell: layout.cell };
  },
};

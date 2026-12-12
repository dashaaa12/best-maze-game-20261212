// render.js — all canvas drawing: stone walls with bevelled edges, the warm
// lantern glow, fog, the exit portal, HUD, minimap and side panels.
// The game state comes in; nothing here mutates it.

import { cellHash } from './rng.js';

export const VIEW = { w: 1280, h: 800 };
const MAZE_BOX = { x: 20, y: 80, w: 908, h: 704 };
const SIDE_X = 948;
const SIDE_W = 312;

const INK = '#f3ead2';
const AMBER = '#ffc460';
const TEAL = '#57e6c9';
const MUTED = '#a79fd0';
const GEM_COLORS = ['#ff7eb6', '#57e6c9', '#b79bff'];

/** Where the maze sits on canvas for a given grid size. */
export function layoutFor(maze) {
  const cell = Math.floor(Math.min(MAZE_BOX.w / maze.cols, MAZE_BOX.h / maze.rows));
  const w = cell * maze.cols;
  const h = cell * maze.rows;
  return {
    cell, w, h,
    ox: MAZE_BOX.x + Math.floor((MAZE_BOX.w - w) / 2),
    oy: MAZE_BOX.y + Math.floor((MAZE_BOX.h - h) / 2),
  };
}

export const cellCenter = (layout, x, y) => ({
  x: layout.ox + (x + 0.5) * layout.cell,
  y: layout.oy + (y + 0.5) * layout.cell,
});

/** Canvas point -> maze cell, or null when outside the maze. */
export function cellAt(layout, maze, px, py) {
  const x = Math.floor((px - layout.ox) / layout.cell);
  const y = Math.floor((py - layout.oy) / layout.cell);
  if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return null;
  return { x, y };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill = 'rgba(16,19,46,0.88)') {
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,196,96,0.28)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** Background: deep indigo night with faint stars and a warm centre glow. */
function drawBackdrop(ctx, time) {
  const g = ctx.createRadialGradient(470, 420, 80, 470, 420, 900);
  g.addColorStop(0, '#1d2350');
  g.addColorStop(0.55, '#101336');
  g.addColorStop(1, '#070922');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.save();
  for (let i = 0; i < 90; i++) {
    const x = cellHash(i, 7, 3) * VIEW.w;
    const y = cellHash(i, 13, 5) * VIEW.h;
    const tw = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(time * 1.7 + i * 1.93));
    ctx.globalAlpha = tw * 0.5;
    ctx.fillStyle = '#cfd6ff';
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.restore();
}

/** A tiny gold key icon centred at (x, y), scaled by s. */
function drawKeyIcon(ctx, x, y, s, glow = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.6);
  if (glow) { ctx.shadowColor = AMBER; ctx.shadowBlur = 14; }
  ctx.strokeStyle = '#ffd98a';
  ctx.fillStyle = '#ffb84d';
  ctx.lineWidth = Math.max(2, s * 0.16);
  ctx.beginPath();
  ctx.arc(-s * 0.32, 0, s * 0.3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-s * 0.05, 0);
  ctx.lineTo(s * 0.55, 0);
  ctx.stroke();
  ctx.fillRect(s * 0.34, 0, s * 0.13, s * 0.34);
  ctx.fillRect(s * 0.52, 0, s * 0.13, s * 0.26);
  ctx.restore();
}

/** A faceted gem diamond centred at (x, y). */
function drawGem(ctx, x, y, s, color, bob = 0) {
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.shadowColor = color;
  ctx.shadowBlur = 12;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.lineTo(s * 0.72, -s * 0.15);
  ctx.lineTo(0, s);
  ctx.lineTo(-s * 0.72, -s * 0.15);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.lineTo(s * 0.72, -s * 0.15);
  ctx.lineTo(-s * 0.72, -s * 0.15);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Top bar: title, level, timer, steps, keys, gems, sound state. */
function drawHud(ctx, state) {
  const { level } = state;
  panel(ctx, 20, 14, 1240, 54);
  ctx.textBaseline = 'middle';

  // Lantern mark + wordmark.
  const flick = 0.85 + 0.15 * Math.sin(state.time * 9);
  ctx.save();
  ctx.shadowColor = AMBER;
  ctx.shadowBlur = 16 * flick;
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.arc(52, 41, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#8a5a1d';
  ctx.lineWidth = 2;
  ctx.strokeRect(44, 29, 16, 24);
  ctx.fillStyle = INK;
  ctx.font = 'bold 21px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('LANTERN DEEP', 72, 42);

  ctx.fillStyle = TEAL;
  ctx.font = 'italic 19px Georgia, serif';
  ctx.fillText(`Level ${level.index + 1} · ${level.spec.name}`, 262, 42);

  ctx.fillStyle = INK;
  ctx.font = 'bold 21px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(`⏱ ${formatTime(state.elapsed)}`, 640, 42);
  ctx.fillText(`👣 ${state.steps}`, 745, 42);

  // Keys held / needed, gems gathered / total.
  drawKeyIcon(ctx, 845, 41, 17);
  ctx.textAlign = 'left';
  ctx.fillText(`${state.keysHeld}`, 868, 42);
  drawGem(ctx, 925, 41, 11, GEM_COLORS[0]);
  ctx.fillText(`${state.gemsGot}/${level.gems.length}`, 944, 42);

  ctx.fillStyle = MUTED;
  ctx.font = '17px Georgia, serif';
  ctx.textAlign = 'right';
  ctx.fillText(state.muted ? '🔇 M' : '🔊 M', 1035, 42);
  ctx.fillText(state.dark ? '🌑 dim · L' : '🌕 lit · L', 1185, 42);
  ctx.textAlign = 'left';
}

/** Stone floor tiles, varied per cell so the ground feels hand-laid. */
function drawFloors(ctx, state, layout) {
  const { maze } = state.level;
  const { cell, ox, oy } = layout;
  for (const c of maze.cells) {
    const v = cellHash(c.x, c.y, state.level.index);
    const light = 15 + v * 7 + ((c.x + c.y) % 2) * 2.5;
    ctx.fillStyle = `hsl(${232 + v * 14}, 42%, ${light}%)`;
    ctx.fillRect(ox + c.x * cell, oy + c.y * cell, cell, cell);
    // A worn inner slab with a hairline of grout.
    ctx.fillStyle = `hsla(${238 + v * 10}, 45%, ${light + 6}%, 0.55)`;
    const inset = Math.max(2, cell * 0.07);
    ctx.fillRect(ox + c.x * cell + inset, oy + c.y * cell + inset, cell - inset * 2, cell - inset * 2);
    if (v > 0.86) { // the odd crack / pebble
      ctx.fillStyle = 'rgba(10,12,34,0.5)';
      ctx.beginPath();
      ctx.arc(ox + (c.x + 0.3 + v * 0.4) * cell, oy + (c.y + 0.65) * cell, Math.max(1.5, cell * 0.045), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Glowing breadcrumb dots along the cells you have walked. */
function drawTrail(ctx, state, layout) {
  const trail = state.trail;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  trail.forEach((c, i) => {
    const age = trail.length - i;
    const alpha = Math.max(0.08, 0.55 - age * 0.012);
    const p = cellCenter(layout, c.x, c.y);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(2, layout.cell * 0.09), 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

/** The teal hint path, shown briefly after pressing H. */
function drawHint(ctx, state, layout) {
  if (!state.hintPath || state.time > state.hintUntil) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  state.hintPath.forEach((c, i) => {
    const p = cellCenter(layout, c.x, c.y);
    const pulse = 0.5 + 0.5 * Math.sin(state.time * 6 - i * 0.55);
    ctx.globalAlpha = 0.35 + pulse * 0.55;
    ctx.fillStyle = TEAL;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(2.5, layout.cell * 0.11), 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

/** Keys and gems waiting in the maze. */
function drawPickups(ctx, state, layout) {
  const { level } = state;
  level.gems.forEach((gem, i) => {
    if (gem.taken) return;
    const p = cellCenter(layout, gem.x, gem.y);
    const bob = Math.sin(state.time * 2.6 + i * 1.7) * layout.cell * 0.06;
    drawGem(ctx, p.x, p.y, layout.cell * 0.24, GEM_COLORS[gem.hue], bob);
  });
  level.keys.forEach((k, i) => {
    if (k.taken) return;
    const p = cellCenter(layout, k.x, k.y);
    const bob = Math.sin(state.time * 3 + i * 2.1) * layout.cell * 0.05;
    // A soft halo so a key reads from across the room.
    const halo = ctx.createRadialGradient(p.x, p.y + bob, 2, p.x, p.y + bob, layout.cell * 0.55);
    halo.addColorStop(0, 'rgba(255,196,96,0.4)');
    halo.addColorStop(1, 'rgba(255,196,96,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(p.x - layout.cell * 0.55, p.y + bob - layout.cell * 0.55, layout.cell * 1.1, layout.cell * 1.1);
    drawKeyIcon(ctx, p.x, p.y + bob, layout.cell * 0.42, true);
  });
}

/**
 * Walls as chunky bevelled stone: a dark drop-shadow, an indigo body, and a
 * pale top edge that catches the lantern light. Corner posts cap the joints.
 */
function drawWalls(ctx, state, layout) {
  const { maze } = state.level;
  const { cell, ox, oy } = layout;
  const t = Math.max(6, cell * 0.29); // wall thickness
  const segments = [];
  for (const c of maze.cells) {
    if (c.walls.n) segments.push({ x: ox + c.x * cell, y: oy + c.y * cell, horiz: true });
    if (c.walls.w) segments.push({ x: ox + c.x * cell, y: oy + c.y * cell, horiz: false });
    if (c.x === maze.cols - 1 && c.walls.e) segments.push({ x: ox + (c.x + 1) * cell, y: oy + c.y * cell, horiz: false });
    if (c.y === maze.rows - 1 && c.walls.s) segments.push({ x: ox + c.x * cell, y: oy + (c.y + 1) * cell, horiz: true });
  }
  const rectOf = (s) => s.horiz
    ? { x: s.x - t / 2, y: s.y - t / 2, w: cell + t, h: t }
    : { x: s.x - t / 2, y: s.y - t / 2, w: t, h: cell + t };

  ctx.fillStyle = 'rgba(4,5,18,0.55)'; // drop shadow, offset down-right
  for (const s of segments) {
    const r = rectOf(s);
    roundRect(ctx, r.x + 2.5, r.y + 3.5, r.w, r.h, t * 0.4);
    ctx.fill();
  }
  for (const s of segments) {
    const r = rectOf(s);
    const g = s.horiz
      ? ctx.createLinearGradient(0, r.y, 0, r.y + r.h)
      : ctx.createLinearGradient(r.x, 0, r.x + r.w, 0);
    g.addColorStop(0, '#4e579e');
    g.addColorStop(0.35, '#343b74');
    g.addColorStop(1, '#1f2450');
    roundRect(ctx, r.x, r.y, r.w, r.h, t * 0.4);
    ctx.fillStyle = g;
    ctx.fill();
    // Pale bevel line along the lit edge.
    ctx.strokeStyle = 'rgba(190,200,255,0.55)';
    ctx.lineWidth = Math.max(1.2, t * 0.16);
    ctx.beginPath();
    if (s.horiz) { ctx.moveTo(r.x + 2, r.y + t * 0.22); ctx.lineTo(r.x + r.w - 2, r.y + t * 0.22); }
    else { ctx.moveTo(r.x + t * 0.22, r.y + 2); ctx.lineTo(r.x + t * 0.22, r.y + r.h - 2); }
    ctx.stroke();
  }
  // Corner posts where walls meet.
  for (let gy = 0; gy <= maze.rows; gy++) {
    for (let gx = 0; gx <= maze.cols; gx++) {
      const px = ox + gx * cell, py = oy + gy * cell;
      ctx.fillStyle = '#4a5296';
      ctx.beginPath();
      ctx.arc(px, py, t * 0.58, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(210,218,255,0.8)';
      ctx.beginPath();
      ctx.arc(px - t * 0.16, py - t * 0.18, t * 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Locked gates: bronze bars and a padlock sitting on the carved edge. */
function drawGates(ctx, state, layout) {
  const { cell, ox, oy } = layout;
  for (const gate of state.level.gates) {
    if (gate.open) continue;
    const horiz = gate.dir === 'north' || gate.dir === 'south';
    const cx = ox + (gate.x + (gate.dir === 'east' ? 1 : gate.dir === 'west' ? 0 : 0.5)) * cell;
    const cy = oy + (gate.y + (gate.dir === 'south' ? 1 : gate.dir === 'north' ? 0 : 0.5)) * cell;
    const len = cell * 0.94, thick = Math.max(7, cell * 0.3);
    ctx.save();
    ctx.translate(cx, cy);
    if (!horiz) ctx.rotate(Math.PI / 2);
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 6;
    ctx.fillStyle = '#6e4517';
    roundRect(ctx, -len / 2, -thick / 2, len, thick, 4);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#c98a3a'; // vertical bars
    const bars = 5;
    for (let i = 0; i < bars; i++) {
      const bx = -len / 2 + (i + 0.5) * (len / bars);
      ctx.fillRect(bx - 2, -thick / 2 + 2, 4, thick - 4);
    }
    ctx.fillStyle = '#8a5a1d';
    ctx.fillRect(-len / 2, -2.5, len, 5);
    // Padlock in the middle.
    ctx.strokeStyle = '#ffd98a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, -thick * 0.32, thick * 0.3, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#ffb84d';
    roundRect(ctx, -thick * 0.42, -thick * 0.34, thick * 0.84, thick * 0.72, 3);
    ctx.fill();
    ctx.fillStyle = '#5a3608';
    ctx.beginPath();
    ctx.arc(0, 0, thick * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/** The exit: a pulsing teal portal ring with a clear EXIT label. */
function drawExit(ctx, state, layout) {
  const { exit } = state.level;
  const p = cellCenter(layout, exit.x, exit.y);
  const cell = layout.cell;
  const pulse = 0.5 + 0.5 * Math.sin(state.time * 3.2);
  ctx.save();
  // Halo that stays visible through the fog — your north star.
  const halo = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, cell * 1.15);
  halo.addColorStop(0, `rgba(87,230,201,${0.34 + pulse * 0.18})`);
  halo.addColorStop(1, 'rgba(87,230,201,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(p.x - cell * 1.15, p.y - cell * 1.15, cell * 2.3, cell * 2.3);
  // Portal disc + rings.
  ctx.fillStyle = '#0b3d36';
  ctx.beginPath();
  ctx.arc(p.x, p.y, cell * 0.34, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = TEAL;
  ctx.lineWidth = Math.max(2.5, cell * 0.07);
  ctx.shadowColor = TEAL;
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.arc(p.x, p.y, cell * (0.34 + pulse * 0.035), 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(184,255,240,0.85)';
  ctx.lineWidth = Math.max(1.5, cell * 0.035);
  ctx.beginPath();
  ctx.arc(p.x, p.y, cell * 0.22, state.time * 1.4, state.time * 1.4 + Math.PI * 1.45);
  ctx.stroke();
  // Little door glyph in the middle.
  ctx.fillStyle = '#d8fff4';
  const dw = cell * 0.17, dh = cell * 0.3;
  roundRect(ctx, p.x - dw / 2, p.y - dh / 2, dw, dh, dw * 0.5);
  ctx.fill();
  ctx.fillStyle = '#0b3d36';
  ctx.beginPath();
  ctx.arc(p.x + dw * 0.22, p.y, Math.max(1.4, cell * 0.03), 0, Math.PI * 2);
  ctx.fill();
  // EXIT label on a small plaque.
  ctx.font = `bold ${Math.max(11, cell * 0.3)}px Georgia, serif`;
  const tw = ctx.measureText('EXIT').width;
  // Keep the plaque inside the maze when the exit hugs the top wall.
  const ly = Math.max(p.y - cell * 0.52, layout.oy + cell * 0.24);
  ctx.fillStyle = 'rgba(6,40,36,0.92)';
  roundRect(ctx, p.x - tw / 2 - 7, ly - cell * 0.2, tw + 14, cell * 0.4, 6);
  ctx.fill();
  ctx.strokeStyle = TEAL;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = '#d8fff4';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EXIT', p.x, ly + 1);
  ctx.restore();
}

/** The lantern-bearer: hooded cloak, warm face, swinging lantern. */
function drawPlayer(ctx, state, layout) {
  const cell = layout.cell;
  const px = layout.ox + (state.player.px + 0.5) * cell;
  const py = layout.oy + (state.player.py + 0.5) * cell;
  const s = cell * 0.36;
  const moving = state.player.moving;
  const bob = moving ? Math.abs(Math.sin(state.time * 16)) * s * 0.14 : Math.sin(state.time * 2.4) * s * 0.05;
  const face = state.player.facing; // -1 left, 1 right
  const swing = Math.sin(state.time * (moving ? 11 : 2.6)) * 0.35;

  ctx.save();
  ctx.translate(px, py - bob);
  // Soft shadow.
  ctx.fillStyle = 'rgba(3,4,14,0.5)';
  ctx.beginPath();
  ctx.ellipse(0, s * 0.95 + bob, s * 0.72, s * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak.
  const cloak = ctx.createLinearGradient(0, -s, 0, s);
  cloak.addColorStop(0, '#d9573b');
  cloak.addColorStop(1, '#93301d');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(0, -s * 1.02);
  ctx.quadraticCurveTo(s * 0.78, -s * 0.55, s * 0.66, s * 0.88);
  ctx.quadraticCurveTo(0, s * 1.08, -s * 0.66, s * 0.88);
  ctx.quadraticCurveTo(-s * 0.78, -s * 0.55, 0, -s * 1.02);
  ctx.fill();
  ctx.strokeStyle = 'rgba(70,20,8,0.65)';
  ctx.lineWidth = Math.max(1.2, s * 0.06);
  ctx.stroke();
  // Hood opening + face.
  ctx.fillStyle = '#7c2817';
  ctx.beginPath();
  ctx.arc(face * s * 0.06, -s * 0.52, s * 0.44, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd9b0';
  ctx.beginPath();
  ctx.arc(face * s * 0.1, -s * 0.48, s * 0.33, 0, Math.PI * 2);
  ctx.fill();
  // Eyes looking the way you walk.
  ctx.fillStyle = '#2a1608';
  for (const off of [-0.13, 0.13]) {
    ctx.beginPath();
    ctx.arc(face * s * 0.1 + off * s + face * s * 0.06, -s * 0.52, Math.max(1.4, s * 0.055), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#a85b32'; // small smile
  ctx.lineWidth = Math.max(1.1, s * 0.045);
  ctx.beginPath();
  ctx.arc(face * s * 0.1, -s * 0.4, s * 0.13, 0.25, Math.PI - 0.25);
  ctx.stroke();
  // Scarf knot.
  ctx.fillStyle = '#ffc460';
  ctx.beginPath();
  ctx.arc(0, -s * 0.08, s * 0.16, 0, Math.PI * 2);
  ctx.fill();
  // Arm + swinging lantern, held out front.
  const hx = face * s * 0.78 + Math.sin(swing) * s * 0.18;
  const hy = s * 0.12 + Math.cos(swing) * s * 0.1;
  ctx.strokeStyle = '#93301d';
  ctx.lineWidth = Math.max(2.5, s * 0.2);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(face * s * 0.3, -s * 0.05);
  ctx.lineTo(hx, hy - s * 0.3);
  ctx.stroke();
  const flick = 0.85 + 0.15 * Math.sin(state.time * 11) + 0.06 * Math.sin(state.time * 23);
  ctx.save();
  ctx.translate(hx, hy);
  ctx.shadowColor = AMBER;
  ctx.shadowBlur = 22 * flick;
  ctx.fillStyle = '#ffe2a0';
  roundRect(ctx, -s * 0.2, -s * 0.3, s * 0.4, s * 0.52, s * 0.1);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#5a3608';
  ctx.lineWidth = Math.max(1.4, s * 0.07);
  ctx.stroke();
  ctx.beginPath(); // handle
  ctx.arc(0, -s * 0.3, s * 0.16, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = '#fff6da'; // flame heart
  ctx.beginPath();
  ctx.ellipse(0, -s * 0.02, s * 0.09, s * 0.16 * flick, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.restore();
  return { x: px, y: py };
}

/**
 * Fog + lantern light. A radial shade darkens cells far from the flame
 * (deeper in dark mode, but never so deep the maze stops being readable),
 * then a warm additive glow is laid back over the centre.
 */
function drawLight(ctx, state, layout, playerPx) {
  const cell = layout.cell;
  const radius = cell * (state.dark ? 3.4 : 5.2);
  const shade = ctx.createRadialGradient(playerPx.x, playerPx.y, cell * 0.7, playerPx.x, playerPx.y, radius * 1.9);
  shade.addColorStop(0, 'rgba(5,6,22,0)');
  shade.addColorStop(0.45, `rgba(5,6,22,${state.dark ? 0.28 : 0.1})`);
  shade.addColorStop(1, `rgba(4,5,20,${state.dark ? 0.74 : 0.46})`);
  ctx.save();
  roundRect(ctx, MAZE_BOX.x, MAZE_BOX.y, MAZE_BOX.w, MAZE_BOX.h, 14);
  ctx.clip();
  ctx.fillStyle = shade;
  ctx.fillRect(MAZE_BOX.x, MAZE_BOX.y, MAZE_BOX.w, MAZE_BOX.h);
  const flick = 0.92 + 0.08 * Math.sin(state.time * 9.3);
  const glow = ctx.createRadialGradient(playerPx.x, playerPx.y, 4, playerPx.x, playerPx.y, radius * flick);
  glow.addColorStop(0, 'rgba(255,190,90,0.34)');
  glow.addColorStop(0.5, 'rgba(255,160,60,0.14)');
  glow.addColorStop(1, 'rgba(255,150,50,0)');
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = glow;
  ctx.fillRect(MAZE_BOX.x, MAZE_BOX.y, MAZE_BOX.w, MAZE_BOX.h);
  ctx.restore();
}

/** Minimap: only the cells your lantern has revealed, plus the exit beacon. */
function drawMinimap(ctx, state) {
  const { maze, exit } = state.level;
  panel(ctx, SIDE_X, 80, SIDE_W, 372);
  ctx.fillStyle = AMBER;
  ctx.font = 'bold 16px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('🗺  MAP', SIDE_X + 18, 104);
  const total = maze.cols * maze.rows;
  const pct = Math.round((state.explored.size / total) * 100);
  ctx.fillStyle = MUTED;
  ctx.font = '15px Georgia, serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${pct}% explored`, SIDE_X + SIDE_W - 18, 104);

  const scale = Math.min((SIDE_W - 36) / maze.cols, 316 / maze.rows);
  const mw = scale * maze.cols, mh = scale * maze.rows;
  const ox = SIDE_X + (SIDE_W - mw) / 2;
  const oy = 124 + (316 - mh) / 2;
  ctx.fillStyle = 'rgba(8,10,30,0.9)';
  roundRect(ctx, ox - 6, oy - 6, mw + 12, mh + 12, 8);
  ctx.fill();

  for (const c of maze.cells) {
    const seen = state.explored.has(`${c.x},${c.y}`);
    ctx.fillStyle = seen ? 'rgba(87,230,201,0.2)' : 'rgba(70,78,140,0.14)';
    ctx.fillRect(ox + c.x * scale, oy + c.y * scale, scale, scale);
  }
  ctx.strokeStyle = 'rgba(150,162,230,0.85)';
  ctx.lineWidth = Math.max(1, scale * 0.14);
  ctx.beginPath();
  for (const c of maze.cells) {
    if (!state.explored.has(`${c.x},${c.y}`)) continue;
    const x = ox + c.x * scale, y = oy + c.y * scale;
    if (c.walls.n) { ctx.moveTo(x, y); ctx.lineTo(x + scale, y); }
    if (c.walls.w) { ctx.moveTo(x, y); ctx.lineTo(x, y + scale); }
    if (c.x === maze.cols - 1 && c.walls.e) { ctx.moveTo(x + scale, y); ctx.lineTo(x + scale, y + scale); }
    if (c.y === maze.rows - 1 && c.walls.s) { ctx.moveTo(x, y + scale); ctx.lineTo(x + scale, y + scale); }
  }
  ctx.stroke();
  // Keys & gems you have spotted, the exit, and you.
  for (const k of state.level.keys) {
    if (!k.taken && state.explored.has(`${k.x},${k.y}`)) {
      ctx.fillStyle = AMBER;
      ctx.beginPath();
      ctx.arc(ox + (k.x + 0.5) * scale, oy + (k.y + 0.5) * scale, Math.max(2.4, scale * 0.26), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = TEAL;
  ctx.shadowColor = TEAL;
  ctx.shadowBlur = 8;
  ctx.fillRect(ox + exit.x * scale + 1, oy + exit.y * scale + 1, scale - 2, scale - 2);
  ctx.shadowBlur = 0;
  const px = ox + (state.player.px + 0.5) * scale;
  const py = oy + (state.player.py + 0.5) * scale;
  ctx.fillStyle = '#ffd98a';
  ctx.shadowColor = AMBER;
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.arc(px, py, Math.max(3, scale * 0.34), 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
}

/** Side panels under the minimap: the quest, then the controls. */
function drawSidePanels(ctx, state) {
  const { level } = state;
  panel(ctx, SIDE_X, 466, SIDE_W, 150);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = AMBER;
  ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText('✦  THE QUEST', SIDE_X + 18, 490);
  ctx.fillStyle = INK;
  ctx.font = 'italic 16.5px Georgia, serif';
  ctx.fillText(level.spec.blurb, SIDE_X + 18, 518);
  ctx.font = '16px Georgia, serif';
  const gatesLeft = level.gates.filter((g) => !g.open).length;
  const lines = [
    `Reach the teal EXIT door.`,
    level.gates.length
      ? `Gates shut: ${gatesLeft} of ${level.gates.length} · keys in hand: ${state.keysHeld}`
      : 'No gates on this depth — just stone.',
    `Gems gathered: ${state.gemsGot} of ${level.gems.length} (optional, for stars)`,
    `Shortest way out: ${level.solutionLength} steps`,
  ];
  ctx.fillStyle = '#d9d2f2';
  lines.forEach((line, i) => ctx.fillText(line, SIDE_X + 18, 546 + i * 22));

  panel(ctx, SIDE_X, 630, SIDE_W, 154);
  ctx.fillStyle = AMBER;
  ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText('⌨  CONTROLS', SIDE_X + 18, 654);
  ctx.fillStyle = '#d9d2f2';
  ctx.font = '16px Georgia, serif';
  const controls = [
    'W A S D / arrows — walk',
    'Click a corridor — stroll there',
    'H hint · R restart · P pause',
    'M mute · L dim the lantern',
  ];
  controls.forEach((line, i) => ctx.fillText(line, SIDE_X + 18, 684 + i * 25));
}

/** A fading toast along the bottom of the maze ("You found a key!"). */
function drawMessage(ctx, state) {
  if (!state.message || state.time > state.message.until) return;
  const left = state.message.until - state.time;
  ctx.save();
  ctx.globalAlpha = Math.min(1, left / 0.45);
  ctx.font = 'bold 21px Georgia, serif';
  const tw = ctx.measureText(state.message.text).width;
  const x = MAZE_BOX.x + MAZE_BOX.w / 2;
  const y = MAZE_BOX.y + MAZE_BOX.h - 34;
  ctx.fillStyle = 'rgba(10,12,36,0.9)';
  roundRect(ctx, x - tw / 2 - 20, y - 24, tw + 40, 48, 24);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,196,96,0.65)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#ffe9bb';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(state.message.text, x, y + 1);
  ctx.restore();
}

/** Draw one whole frame from the game state. */
export function draw(ctx, state) {
  const layout = layoutFor(state.level.maze);
  drawBackdrop(ctx, state.time);
  panel(ctx, MAZE_BOX.x, MAZE_BOX.y, MAZE_BOX.w, MAZE_BOX.h, 'rgba(13,16,42,0.92)');
  ctx.save();
  roundRect(ctx, MAZE_BOX.x, MAZE_BOX.y, MAZE_BOX.w, MAZE_BOX.h, 14);
  ctx.clip();
  if (state.shake && state.time < state.shake.until) {
    const k = (state.shake.until - state.time) / 0.18;
    ctx.translate(state.shake.dx * 5 * k, state.shake.dy * 5 * k);
  }
  drawFloors(ctx, state, layout);
  drawTrail(ctx, state, layout);
  drawHint(ctx, state, layout);
  drawPickups(ctx, state, layout);
  drawWalls(ctx, state, layout);
  drawGates(ctx, state, layout);
  ctx.restore();

  const playerPx = {
    x: layout.ox + (state.player.px + 0.5) * layout.cell,
    y: layout.oy + (state.player.py + 0.5) * layout.cell,
  };
  drawLight(ctx, state, layout, playerPx);
  drawExit(ctx, state, layout); // after fog: the beacon always shines
  drawPlayer(ctx, state, layout);
  state.particles.draw(ctx);
  drawHud(ctx, state);
  drawMinimap(ctx, state);
  drawSidePanels(ctx, state);
  drawMessage(ctx, state);
  return layout;
}

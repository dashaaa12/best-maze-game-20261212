// maze.js — procedural labyrinths: recursive-backtracker carving, BFS
// pathfinding, and fair placement of the exit, keys, gates and gems.
//
// A maze is a grid of cells. Each cell knows which of its four walls stand.
// A gate is a locked door sitting on one carved edge; it needs a key, and
// the key is always placed somewhere reachable before that gate.

import { makeRng, pick, shuffle } from './rng.js';

export const DIRS = [
  { name: 'north', dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { name: 'east', dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { name: 'south', dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { name: 'west', dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

// Seeds are hand-tuned so each depth's shortest route grows gently:
// roughly 39, 36, 63, 64 and 85 steps, plus key detours on gated levels.
export const LEVELS = [
  { name: 'Ember Steps', cols: 13, rows: 10, gates: 0, gems: 4, dark: false,
    seed: 'lantern-deep-v11-0', blurb: 'A gentle first descent.' },
  { name: 'The Stone Garden', cols: 16, rows: 12, gates: 0, gems: 5, dark: false,
    seed: 'lantern-deep-v0-1', blurb: 'Dead ends bloom here.' },
  { name: 'The Locked Arch', cols: 19, rows: 14, gates: 1, gems: 6, dark: false,
    seed: 'lantern-deep-v3-2', blurb: 'One gate. One key. No shortcuts.' },
  { name: 'Deep Lantern', cols: 22, rows: 16, gates: 2, gems: 8, dark: false,
    seed: 'lantern-deep-v3-3', blurb: 'Two gates guard the dark.' },
  { name: 'Heart of the Deep', cols: 26, rows: 19, gates: 2, gems: 10, dark: true,
    seed: 'lantern-deep-v2-4', blurb: 'Your flame is the only map.' },
];

const key = (x, y) => `${x},${y}`;
export const edgeKey = (x, y, dirName) => {
  // One canonical name per undirected edge, whichever side you stand on.
  if (dirName === 'east') return `v${x + 1},${y}`;
  if (dirName === 'west') return `v${x},${y}`;
  if (dirName === 'south') return `h${x},${y + 1}`;
  return `h${x},${y}`;
};

/** Carve a perfect maze with the recursive backtracker (iterative form). */
function carve(cols, rows, rng) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, seen: false });
    }
  }
  const at = (x, y) => cells[y * cols + x];
  const stack = [at(0, rows - 1)];
  stack[0].seen = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS
      .map((d) => ({ d, nx: cur.x + d.dx, ny: cur.y + d.dy }))
      .filter(({ nx, ny }) => nx >= 0 && ny >= 0 && nx < cols && ny < rows && !at(nx, ny).seen);
    if (!options.length) { stack.pop(); continue; }
    const { d, nx, ny } = pick(rng, options);
    cur.walls[d.wall] = false;
    at(nx, ny).walls[d.opposite] = false;
    at(nx, ny).seen = true;
    stack.push(at(nx, ny));
  }
  return cells;
}

/**
 * Braid the maze: knock out extra walls so there are loops and shortcuts,
 * and the shortest way out stays a stroll rather than a pilgrimage. The
 * optional guard is consulted after each knock; returning false re-walls it.
 * That is how locked gates stay mandatory — no loop may bypass them.
 */
function braid(maze, rng, guard = null) {
  const { cols, rows, cells } = maze;
  const at = (x, y) => cells[y * cols + x];
  const attempts = Math.floor(cols * rows * 0.3);
  let knocked = 0;
  const wanted = Math.floor(cols * rows * 0.22);
  for (let i = 0; i < attempts && knocked < wanted; i++) {
    const x = Math.floor(rng() * cols);
    const y = Math.floor(rng() * rows);
    const d = pick(rng, DIRS);
    const nx = x + d.dx, ny = y + d.dy;
    if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
    if (!at(x, y).walls[d.wall]) continue;
    at(x, y).walls[d.wall] = false;
    at(nx, ny).walls[d.opposite] = false;
    if (guard && !guard()) {
      at(x, y).walls[d.wall] = true;
      at(nx, ny).walls[d.opposite] = true;
      continue;
    }
    knocked++;
  }
}

/**
 * Breadth-first distances from (sx, sy). `blocked` is a Set of edgeKeys that
 * cannot be crossed (locked gates). Returns a Map "x,y" -> {dist, px, py}.
 */
export function bfs(maze, sx, sy, blocked = new Set()) {
  const { cols, rows, cells } = maze;
  const info = new Map([[key(sx, sy), { dist: 0, px: -1, py: -1 }]]);
  const queue = [{ x: sx, y: sy }];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const cell = cells[cur.y * cols + cur.x];
    const dist = info.get(key(cur.x, cur.y)).dist;
    for (const d of DIRS) {
      const nx = cur.x + d.dx, ny = cur.y + d.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (cell.walls[d.wall]) continue;
      if (blocked.has(edgeKey(cur.x, cur.y, d.name))) continue;
      if (info.has(key(nx, ny))) continue;
      info.set(key(nx, ny), { dist: dist + 1, px: cur.x, py: cur.y });
      queue.push({ x: nx, y: ny });
    }
  }
  return info;
}

/** Shortest path (list of cells, start excluded) or null when unreachable. */
export function findPath(maze, sx, sy, tx, ty, blocked = new Set()) {
  if (sx === tx && sy === ty) return [];
  const info = bfs(maze, sx, sy, blocked);
  if (!info.has(key(tx, ty))) return null;
  const path = [];
  let x = tx, y = ty;
  while (!(x === sx && y === sy)) {
    path.push({ x, y });
    const step = info.get(key(x, y));
    x = step.px; y = step.py;
  }
  return path.reverse();
}

/** Cells with exactly one opening — the maze's quiet cul-de-sacs. */
function deadEnds(maze) {
  return maze.cells.filter((c) => DIRS.filter((d) => !c.walls[d.wall]).length === 1);
}

/**
 * Build one level: carve the maze, put the exit at the farthest cell from the
 * start, hang gates on the solution path, and hide each key in the region
 * reachable before its gate (earlier gates assumed open, later ones shut) —
 * so the level is always solvable in order. Gems favour far dead ends.
 */
export function buildLevel(index) {
  const spec = LEVELS[index];
  const rng = makeRng(spec.seed);
  const cells = carve(spec.cols, spec.rows, rng);
  const maze = { cols: spec.cols, rows: spec.rows, cells };
  const start = { x: 0, y: spec.rows - 1 };

  let fromStart = bfs(maze, start.x, start.y);
  // The exit is far to walk to AND far across the board, so it never sits
  // teasingly beside the entrance at the end of a winding corridor.
  let exit = start, best = -1;
  for (const [k, v] of fromStart) {
    const [x, y] = k.split(',').map(Number);
    const score = v.dist + Math.hypot(x - start.x, y - start.y) * 1.6;
    if (score > best) { best = score; exit = { x, y }; }
  }
  let solution = [start, ...findPath(maze, start.x, start.y, exit.x, exit.y)];

  // Gates sit on the solution path, spread along its length.
  const gates = [];
  for (let g = 0; g < spec.gates; g++) {
    const at = Math.floor(solution.length * (0.42 + 0.26 * g));
    const a = solution[Math.min(at, solution.length - 2)];
    const b = solution[Math.min(at + 1, solution.length - 1)];
    const dir = DIRS.find((d) => a.x + d.dx === b.x && a.y + d.dy === b.y);
    gates.push({ id: g, x: a.x, y: a.y, dir: dir.name, edge: edgeKey(a.x, a.y, dir.name), open: false });
  }

  // Braid in the loops, but never one that lets you slip around a shut gate:
  // with every gate blocked, the exit must stay unreachable.
  const gateEdges = new Set(gates.map((g) => g.edge));
  braid(maze, rng, gates.length
    ? () => findPath(maze, start.x, start.y, exit.x, exit.y, gateEdges) === null
    : null);
  solution = [start, ...findPath(maze, start.x, start.y, exit.x, exit.y)];
  fromStart = bfs(maze, start.x, start.y);

  // Keys: reachable with earlier gates open and this one shut, off the
  // solution path when possible, and a good walk from the start.
  const taken = new Set([key(start.x, start.y), key(exit.x, exit.y)]);
  const onSolution = new Set(solution.map((c) => key(c.x, c.y)));
  const keys = [];
  gates.forEach((gate, gi) => {
    const blocked = new Set(gates.slice(gi).map((g) => g.edge));
    const reach = bfs(maze, start.x, start.y, blocked);
    const candidates = [...reach.entries()]
      .map(([k, v]) => { const [x, y] = k.split(',').map(Number); return { x, y, dist: v.dist }; })
      .filter((c) => !taken.has(key(c.x, c.y)) && c.dist >= 6);
    const offPath = candidates.filter((c) => !onSolution.has(key(c.x, c.y)));
    const pool = (offPath.length ? offPath : candidates)
      .sort((a, b) => b.dist - a.dist)
      .slice(0, Math.max(3, Math.floor(candidates.length / 6)));
    const spot = pick(rng, pool.length ? pool : candidates);
    keys.push({ x: spot.x, y: spot.y, taken: false });
    taken.add(key(spot.x, spot.y));
  });

  // Gems: shuffled far dead ends first, then any far cell.
  const far = (c) => (fromStart.get(key(c.x, c.y))?.dist ?? 0) >= 5;
  const gemPool = shuffle(rng, deadEnds(maze).filter((c) => far(c) && !taken.has(key(c.x, c.y))));
  const spare = shuffle(rng, cells.filter((c) => far(c) && !taken.has(key(c.x, c.y))));
  const gems = [];
  for (const c of [...gemPool, ...spare]) {
    if (gems.length >= spec.gems) break;
    if (taken.has(key(c.x, c.y))) continue;
    gems.push({ x: c.x, y: c.y, taken: false, hue: gems.length % 3 });
    taken.add(key(c.x, c.y));
  }

  return {
    index, spec, maze, start, exit, solution, gates, keys, gems,
    solutionLength: solution.length - 1,
  };
}

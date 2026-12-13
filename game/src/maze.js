// Maze generation and placement of everything inside it:
// recursive-backtracker maze, Ember Key, exit portal, embers, spikes,
// locked doors, door keys and patrolling wisps. All placement is seeded,
// so the same seed always builds the same maze.
import { CONFIG } from './config.js';
import { makeRng } from './random.js';

export const TILE = {
  WALL: 1,
  FLOOR: 0,
  // A locked door sits on a floor tile and blocks movement until opened.
  DOOR: 2,
};

// Four neighbour steps, in tile units.
const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export function tileKey(x, y) {
  return `${x},${y}`;
}

// Breadth-first distances from (sx, sy) over walkable tiles (floor and door).
// Returns a Map of tileKey -> distance, and the farthest tile reached.
export function bfsDistances(maze, sx, sy) {
  const dist = new Map();
  const queue = [[sx, sy]];
  dist.set(tileKey(sx, sy), 0);
  let farthest = { x: sx, y: sy, d: 0 };
  while (queue.length > 0) {
    const [x, y] = queue.shift();
    const d = dist.get(tileKey(x, y));
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= maze.width || ny >= maze.height) continue;
      if (maze.tiles[ny][nx] === TILE.WALL) continue;
      if (dist.has(tileKey(nx, ny))) continue;
      dist.set(tileKey(nx, ny), d + 1);
      queue.push([nx, ny]);
      if (d + 1 > farthest.d) farthest = { x: nx, y: ny, d: d + 1 };
    }
  }
  return { dist, farthest };
}

// Breadth-first path from (sx, sy) to (tx, ty). Returns a list of tiles
// [{x, y}, ...] including both ends, or [] when no path exists.
export function bfsPath(maze, sx, sy, tx, ty) {
  if (sx === tx && sy === ty) return [{ x: sx, y: sy }];
  const prev = new Map();
  const queue = [[sx, sy]];
  prev.set(tileKey(sx, sy), null);
  while (queue.length > 0) {
    const [x, y] = queue.shift();
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= maze.width || ny >= maze.height) continue;
      if (maze.tiles[ny][nx] === TILE.WALL) continue;
      const key = tileKey(nx, ny);
      if (prev.has(key)) continue;
      prev.set(key, { x, y });
      if (nx === tx && ny === ty) {
        const path = [{ x: tx, y: ty }];
        let cur = { x, y };
        while (cur) {
          path.unshift(cur);
          cur = prev.get(tileKey(cur.x, cur.y));
        }
        return path;
      }
      queue.push([nx, ny]);
    }
  }
  return [];
}

// A wisp patrols back and forth along a straight corridor run of floor tiles.
function buildWispPatrol(maze, rng, startTile, taken) {
  const candidates = [];
  for (const [dx, dy] of DIRS) {
    const run = [startTile];
    let x = startTile.x;
    let y = startTile.y;
    for (let step = 0; step < 6; step++) {
      x += dx;
      y += dy;
      if (x < 1 || y < 1 || x >= maze.width - 1 || y >= maze.height - 1) break;
      if (maze.tiles[y][x] !== TILE.FLOOR) break;
      if (taken.has(tileKey(x, y))) break;
      run.push({ x, y });
    }
    if (run.length >= 3) candidates.push(run);
  }
  if (candidates.length === 0) return null;
  const run = candidates[rng.int(0, candidates.length)];
  return {
    path: run,
    // Position along the path in tile units (fractional while moving).
    at: 0,
    dir: 1,
    speed: 1.1 + rng.next() * 0.5,
    phase: rng.next() * Math.PI * 2,
  };
}

export function generateMaze(level, seed) {
  const rng = makeRng(seed * 1000 + level * 77 + 13);
  const [width, height] = CONFIG.levelSizes[Math.min(level - 1, CONFIG.levelSizes.length - 1)];
  const tiles = [];
  for (let y = 0; y < height; y++) tiles.push(new Array(width).fill(TILE.WALL));

  // Recursive backtracker over the odd-coordinate cells.
  const stack = [[1, 1]];
  tiles[1][1] = TILE.FLOOR;
  while (stack.length > 0) {
    const [cx, cy] = stack[stack.length - 1];
    const options = [];
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx * 2;
      const ny = cy + dy * 2;
      if (nx < 1 || ny < 1 || nx >= width - 1 || ny >= height - 1) continue;
      if (tiles[ny][nx] === TILE.FLOOR) continue;
      options.push([dx, dy, nx, ny]);
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const [dx, dy, nx, ny] = options[rng.int(0, options.length)];
    tiles[cy + dy][cx + dx] = TILE.FLOOR;
    tiles[ny][nx] = TILE.FLOOR;
    stack.push([nx, ny]);
  }

  const maze = { width, height, tiles, level, seed };
  const start = { x: 1, y: 1 };

  // The exit is the floor tile farthest from the start, so the run is long.
  const { dist, farthest } = bfsDistances(maze, start.x, start.y);
  const exit = { x: farthest.x, y: farthest.y };

  // The Ember Key sits far from the start but away from the exit, so the
  // player must detour to fetch it before the portal will open.
  const floorTiles = [];
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      if (tiles[y][x] === TILE.FLOOR) floorTiles.push({ x, y });
    }
  }
  const byDistance = [...floorTiles].sort(
    (a, b) => (dist.get(tileKey(b.x, b.y)) ?? 0) - (dist.get(tileKey(a.x, a.y)) ?? 0),
  );
  let keyTile = null;
  for (const tile of byDistance) {
    if (tile.x === exit.x && tile.y === exit.y) continue;
    const exitDist = Math.abs(tile.x - exit.x) + Math.abs(tile.y - exit.y);
    if (exitDist >= 4) {
      keyTile = tile;
      break;
    }
  }
  if (!keyTile) keyTile = byDistance[1] ?? { x: 1, y: 3 };

  // Tiles already spoken for: start, exit, key.
  const taken = new Set([tileKey(start.x, start.y), tileKey(exit.x, exit.y), tileKey(keyTile.x, keyTile.y)]);
  const startDist = (t) => dist.get(tileKey(t.x, t.y)) ?? 0;

  // Locked doors: floor tiles on the start-to-exit route, a few steps apart,
  // so they guard shortcuts instead of sealing the only way through.
  const route = bfsPath(maze, start.x, start.y, exit.x, exit.y);
  const doors = [];
  const doorCount = CONFIG.levelDoors[Math.min(level - 1, CONFIG.levelDoors.length - 1)];
  const doorSlots = route.filter(
    (t, i) => i >= 6 && i < route.length - 3 && !taken.has(tileKey(t.x, t.y)),
  );
  rng.shuffle(doorSlots);
  for (const t of doorSlots) {
    if (doors.length >= doorCount) break;
    if (doors.some((d) => Math.abs(d.x - t.x) + Math.abs(d.y - t.y) < 4)) continue;
    doors.push({ x: t.x, y: t.y, open: false });
    tiles[t.y][t.x] = TILE.DOOR;
    taken.add(tileKey(t.x, t.y));
  }

  // Embers: scattered on floor tiles away from the start.
  const emberCount = CONFIG.levelEmbers[Math.min(level - 1, CONFIG.levelEmbers.length - 1)];
  const embers = [];
  const emberSlots = rng.shuffle(
    floorTiles.filter((t) => !taken.has(tileKey(t.x, t.y)) && startDist(t) >= 3),
  );
  for (const t of emberSlots.slice(0, emberCount)) {
    embers.push({ x: t.x, y: t.y, got: false, phase: rng.next() * Math.PI * 2 });
    taken.add(tileKey(t.x, t.y));
  }

  // Spikes: floor tiles a careless runner can blunder onto (+5s each).
  const spikeCount = CONFIG.levelSpikes[Math.min(level - 1, CONFIG.levelSpikes.length - 1)];
  const spikes = [];
  const spikeSlots = rng.shuffle(
    floorTiles.filter((t) => !taken.has(tileKey(t.x, t.y)) && startDist(t) >= 4),
  );
  for (const t of spikeSlots.slice(0, spikeCount)) {
    spikes.push({ x: t.x, y: t.y, armed: true, phase: rng.next() * Math.PI * 2 });
    taken.add(tileKey(t.x, t.y));
  }

  // Door keys: small gold keys that open one locked door each.
  const doorKeyCount = CONFIG.levelDoorKeys[Math.min(level - 1, CONFIG.levelDoorKeys.length - 1)];
  const doorKeys = [];
  const doorKeySlots = rng.shuffle(
    floorTiles.filter((t) => !taken.has(tileKey(t.x, t.y)) && startDist(t) >= 3),
  );
  for (const t of doorKeySlots.slice(0, doorKeyCount)) {
    doorKeys.push({ x: t.x, y: t.y, got: false, phase: rng.next() * Math.PI * 2 });
    taken.add(tileKey(t.x, t.y));
  }

  // Wisps: patrol straight corridor runs, away from the start.
  const wispCount = CONFIG.levelWisps[Math.min(level - 1, CONFIG.levelWisps.length - 1)];
  const wisps = [];
  const wispSlots = rng.shuffle(
    floorTiles.filter((t) => !taken.has(tileKey(t.x, t.y)) && startDist(t) >= 6),
  );
  for (const t of wispSlots) {
    if (wisps.length >= wispCount) break;
    const patrol = buildWispPatrol(maze, rng, t, taken);
    if (patrol) {
      wisps.push(patrol);
      taken.add(tileKey(t.x, t.y));
    }
  }

  return {
    ...maze,
    start,
    exit,
    keyTile,
    doors,
    embers,
    spikes,
    doorKeys,
    wisps,
    // Longest route length, for par-time display.
    routeLength: route.length,
  };
}

// Is (x, y) a tile the player can stand on right now? Doors count only
// once opened; the caller passes the live door list.
export function isWalkable(maze, x, y) {
  if (x < 0 || y < 0 || x >= maze.width || y >= maze.height) return false;
  const tile = maze.tiles[y][x];
  if (tile === TILE.WALL) return false;
  if (tile === TILE.DOOR) {
    const door = maze.doors.find((d) => d.x === x && d.y === y);
    return door ? door.open : false;
  }
  return true;
}

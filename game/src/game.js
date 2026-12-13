// Game state: the state machine, the update loop, the timer, moves,
// pickups, hazards and wisps. Rendering lives in render.js, input in
// input.js, sound in audio.js — this file only decides what happens.
import { CONFIG } from './config.js';
import { generateMaze, bfsPath, isWalkable, tileKey } from './maze.js';

export const SCREENS = ['title', 'playing', 'levelComplete', 'gameComplete'];

// The player's recent trail, so a wisp can bump them back several tiles.
const TRAIL_MAX = 40;

export function createGame(seed) {
  const game = {
    seed,
    level: 1,
    screen: 'title',
    maze: generateMaze(1, seed),
    // Player position in tile units; the centre of tile (1,1) is (1.5, 1.5).
    player: { x: 1.5, y: 1.5 },
    facing: { x: 1, y: 0 },
    // Tiles the lantern has lit, as "x,y" keys — the map fills as you go.
    visited: new Set(),
    // Tiles the player has stepped on, in order, for wisp knock-back.
    trail: [],
    lastTile: { x: 1, y: 1 },
    // Click-to-move: a queue of tile centres to walk through, or null.
    movePath: null,
    // Run stats.
    timeSeconds: 0,
    moves: 0,
    embersGot: 0,
    keysGot: 0,
    score: 0,
    totalEmbersGot: 0,
    totalTimeSeconds: 0,
    // Ember Key: unlocks the exit portal.
    hasEmberKey: false,
    // Wisp hit cooldown and stun timers, in seconds.
    wispCooldown: 0,
    stunSeconds: 0,
    // Last event, shown as a short toast ("+5s — spikes!").
    toast: '',
    toastSeconds: 0,
    // Level-complete summary, filled when a level ends.
    levelResult: null,
    // Seconds since the level started, for the wisp shimmer.
    animSeconds: 0,
    muted: false,
  };
  markVisited(game, 1, 1, 2);
  return game;
}

export function startLevel(game, level) {
  game.level = level;
  game.maze = generateMaze(level, game.seed);
  game.player = { x: game.maze.start.x + 0.5, y: game.maze.start.y + 0.5 };
  game.facing = { x: 1, y: 0 };
  game.visited = new Set();
  game.trail = [];
  game.lastTile = { x: game.maze.start.x, y: game.maze.start.y };
  game.movePath = null;
  game.timeSeconds = 0;
  game.moves = 0;
  game.embersGot = 0;
  game.keysGot = 0;
  game.hasEmberKey = false;
  game.wispCooldown = 0;
  game.stunSeconds = 0;
  game.toast = '';
  game.toastSeconds = 0;
  game.levelResult = null;
  game.screen = 'playing';
  markVisited(game, game.maze.start.x, game.maze.start.y, 2);
}

export function startGame(game) {
  game.score = 0;
  game.totalEmbersGot = 0;
  game.totalTimeSeconds = 0;
  startLevel(game, 1);
}

export function nextLevel(game) {
  const maxLevel = CONFIG.levelSizes.length;
  if (game.level >= maxLevel) {
    game.screen = 'gameComplete';
    return;
  }
  startLevel(game, game.level + 1);
}

// Mark every tile within `radius` of (cx, cy) as visited.
export function markVisited(game, cx, cy, radius) {
  const r = Math.ceil(radius);
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      if (x < 0 || y < 0 || x >= game.maze.width || y >= game.maze.height) continue;
      const dx = x + 0.5 - (cx + 0.5);
      const dy = y + 0.5 - (cy + 0.5);
      if (dx * dx + dy * dy <= radius * radius) game.visited.add(tileKey(x, y));
    }
  }
}

export function hasVisited(game, x, y) {
  return game.visited.has(tileKey(x, y));
}

// Queue a click-to-move path from the player's tile to (tx, ty).
export function setMoveTarget(game, tx, ty) {
  if (game.screen !== 'playing') return;
  const px = Math.floor(game.player.x);
  const py = Math.floor(game.player.y);
  if (tx < 0 || ty < 0 || tx >= game.maze.width || ty >= game.maze.height) return;
  if (!isWalkable(game.maze, tx, ty)) return;
  const path = bfsPath(game.maze, px, py, tx, ty);
  if (path.length > 1) game.movePath = path.slice(1);
}

// Stars from the level time against par: 3 under par, 2 under 1.6x par.
export function starsForTime(level, seconds) {
  const par = CONFIG.levelParSeconds[Math.min(level - 1, CONFIG.levelParSeconds.length - 1)];
  if (seconds <= par) return 3;
  if (seconds <= par * 1.6) return 2;
  return 1;
}

function finishLevel(game) {
  const par = CONFIG.levelParSeconds[Math.min(game.level - 1, CONFIG.levelParSeconds.length - 1)];
  const stars = starsForTime(game.level, game.timeSeconds);
  const timeBonus = Math.max(0, Math.round(par - game.timeSeconds)) * CONFIG.timeBonusPerSecond;
  const emberPoints = game.embersGot * CONFIG.emberScore;
  game.levelResult = {
    level: game.level,
    timeSeconds: game.timeSeconds,
    moves: game.moves,
    embersGot: game.embersGot,
    embersTotal: game.maze.embers.length,
    stars,
    timeBonus,
    emberPoints,
    levelScore: emberPoints + timeBonus,
  };
  game.score += emberPoints + timeBonus;
  game.totalEmbersGot += game.embersGot;
  game.totalTimeSeconds += game.timeSeconds;
  game.screen = 'levelComplete';
  game.movePath = null;
}

// Push the player back along their trail by `steps` tiles (wisp hit).
function knockBack(game, steps) {
  const trail = game.trail;
  const back = trail[Math.max(0, trail.length - 1 - steps)] ?? { x: game.maze.start.x, y: game.maze.start.y };
  game.player.x = back.x + 0.5;
  game.player.y = back.y + 0.5;
  game.trail = trail.slice(0, Math.max(0, trail.length - steps));
  game.lastTile = { x: back.x, y: back.y };
  game.movePath = null;
}

// Circle-vs-tile collision: try moving along one axis, stop at walls.
function tryMove(game, dx, dy) {
  const p = game.player;
  const r = CONFIG.playerRadius;
  const nx = p.x + dx;
  if (dx !== 0) {
    const top = Math.floor(p.y - r);
    const bottom = Math.floor(p.y + r);
    const edge = dx > 0 ? Math.floor(nx + r) : Math.floor(nx - r);
    let blocked = false;
    for (let y = top; y <= bottom; y++) {
      if (!isWalkable(game.maze, edge, y)) {
        blocked = true;
        break;
      }
    }
    if (!blocked) p.x = nx;
    else p.x = dx > 0 ? edge - r - 0.001 : edge + 1 + r + 0.001;
  }
  const ny = p.y + dy;
  if (dy !== 0) {
    const left = Math.floor(p.x - r);
    const right = Math.floor(p.x + r);
    const edge = dy > 0 ? Math.floor(ny + r) : Math.floor(ny - r);
    let blocked = false;
    for (let x = left; x <= right; x++) {
      if (!isWalkable(game.maze, x, edge)) {
        blocked = true;
        break;
      }
    }
    if (!blocked) p.y = ny;
    else p.y = dy > 0 ? edge - r - 0.001 : edge + 1 + r + 0.001;
  }
}

function stepOnTile(game, tx, ty, sfx) {
  const maze = game.maze;
  // Ember pickup.
  for (const ember of maze.embers) {
    if (!ember.got && ember.x === tx && ember.y === ty) {
      ember.got = true;
      game.embersGot++;
      sfx('pickup');
    }
  }
  // The Ember Key: unlocks the exit portal.
  if (!game.hasEmberKey && maze.keyTile.x === tx && maze.keyTile.y === ty) {
    game.hasEmberKey = true;
    game.toast = 'Ember Key found — the portal is open!';
    game.toastSeconds = 3;
    sfx('key');
  }
  // A door key: opens one locked door.
  for (const key of maze.doorKeys) {
    if (!key.got && key.x === tx && key.y === ty) {
      key.got = true;
      game.keysGot++;
      game.toast = 'Door key found — a locked door can open.';
      game.toastSeconds = 3;
      sfx('key');
    }
  }
  // Spikes: +5s, then they re-arm after a while.
  for (const spike of maze.spikes) {
    if (spike.armed && spike.x === tx && spike.y === ty) {
      spike.armed = false;
      spike.rearmIn = 8;
      game.timeSeconds += CONFIG.spikePenaltySeconds;
      game.toast = `Spikes! +${CONFIG.spikePenaltySeconds}s`;
      game.toastSeconds = 2.5;
      sfx('hurt');
    }
  }
  // Exit portal: only open once the Ember Key is held.
  if (maze.exit.x === tx && maze.exit.y === ty && game.hasEmberKey) {
    sfx('win');
    finishLevel(game);
  }
}

// Try to open a locked door next to the player when they push into it.
function tryOpenDoor(game, sfx) {
  const maze = game.maze;
  const px = Math.floor(game.player.x);
  const py = Math.floor(game.player.y);
  for (const door of maze.doors) {
    if (door.open) continue;
    if (Math.abs(door.x - px) + Math.abs(door.y - py) !== 1) continue;
    if (game.keysGot <= 0) {
      game.toast = 'Locked door — find a door key first.';
      game.toastSeconds = 2;
      return;
    }
    game.keysGot--;
    door.open = true;
    game.toast = 'Door unlocked!';
    game.toastSeconds = 2;
    sfx('door');
    return;
  }
}

function updateWisps(game, dt) {
  const maze = game.maze;
  for (const wisp of maze.wisps) {
    wisp.at += wisp.dir * wisp.speed * dt;
    const last = wisp.path.length - 1;
    if (wisp.at >= last) {
      wisp.at = last;
      wisp.dir = -1;
    } else if (wisp.at <= 0) {
      wisp.at = 0;
      wisp.dir = 1;
    }
  }
  if (game.wispCooldown > 0) game.wispCooldown -= dt;
}

function wispPosition(wisp) {
  const i = Math.floor(wisp.at);
  const f = wisp.at - i;
  const a = wisp.path[i];
  const b = wisp.path[Math.min(i + 1, wisp.path.length - 1)];
  return { x: a.x + 0.5 + (b.x - a.x) * f, y: a.y + 0.5 + (b.y - a.y) * f };
}

export function update(game, dt, input, sfx) {
  game.animSeconds += dt;
  if (game.toastSeconds > 0) game.toastSeconds -= dt;
  if (game.screen !== 'playing') return;

  // Spike re-arm timers.
  for (const spike of game.maze.spikes) {
    if (!spike.armed && spike.rearmIn !== undefined) {
      spike.rearmIn -= dt;
      if (spike.rearmIn <= 0) spike.armed = true;
    }
  }
  updateWisps(game, dt);

  if (game.stunSeconds > 0) {
    game.stunSeconds -= dt;
    return;
  }
  game.timeSeconds += dt;

  // Movement: arrow keys / WASD win over a click-to-move path.
  let mx = 0;
  let my = 0;
  if (input.left) mx -= 1;
  if (input.right) mx += 1;
  if (input.up) my -= 1;
  if (input.down) my += 1;
  if (mx !== 0 || my !== 0) {
    game.movePath = null;
    const len = Math.hypot(mx, my);
    mx /= len;
    my /= len;
    game.facing = { x: mx, y: my };
    const step = CONFIG.playerSpeed * dt;
    tryMove(game, mx * step, my * step);
  } else if (game.movePath && game.movePath.length > 0) {
    const target = game.movePath[0];
    const tx = target.x + 0.5;
    const ty = target.y + 0.5;
    const dx = tx - game.player.x;
    const dy = ty - game.player.y;
    const dist = Math.hypot(dx, dy);
    const step = CONFIG.playerSpeed * dt;
    if (dist <= step) {
      game.player.x = tx;
      game.player.y = ty;
      game.movePath.shift();
    } else {
      game.facing = { x: dx / dist, y: dy / dist };
      tryMove(game, (dx / dist) * step, (dy / dist) * step);
    }
  } else {
    game.movePath = null;
  }

  // Pushing into a locked door while holding a key opens it.
  if ((mx !== 0 || my !== 0) && game.keysGot > 0) tryOpenDoor(game, sfx);

  // Tile tracking: moves, visited map, pickups.
  const tx = Math.floor(game.player.x);
  const ty = Math.floor(game.player.y);
  if (tx !== game.lastTile.x || ty !== game.lastTile.y) {
    game.moves++;
    game.lastTile = { x: tx, y: ty };
    game.trail.push({ x: tx, y: ty });
    if (game.trail.length > TRAIL_MAX) game.trail.shift();
  }
  markVisited(game, tx, ty, CONFIG.lanternRadius);
  stepOnTile(game, tx, ty, sfx);
  if (game.screen !== 'playing') return;

  // Wisp touch: bumped back several tiles, +3s, brief stun.
  if (game.wispCooldown <= 0) {
    for (const wisp of game.maze.wisps) {
      const wp = wispPosition(wisp);
      const d = Math.hypot(wp.x - game.player.x, wp.y - game.player.y);
      if (d < 0.65) {
        game.timeSeconds += CONFIG.wispPenaltySeconds;
        game.wispCooldown = 2;
        game.stunSeconds = CONFIG.wispStunSeconds;
        game.toast = `A wisp shoved you back! +${CONFIG.wispPenaltySeconds}s`;
        game.toastSeconds = 2.5;
        sfx('hurt');
        knockBack(game, 4);
        break;
      }
    }
  }
}

// The wisp's current position, for the renderer.
export function getWispPositions(game) {
  return game.maze.wisps.map((wisp) => wispPosition(wisp));
}

// Format seconds as M:SS.
export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}

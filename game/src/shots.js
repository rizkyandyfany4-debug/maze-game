// Screenshot modes (?shot=start|play|end&seed=7): deterministic staged
// states for the dossier screenshots. start shows the title over a fresh
// maze, play shows a mid-level run with the map half filled in, and end
// shows the level-complete screen. Same seed, same picture.
import { CONFIG } from './config.js';
import { bfsPath, tileKey } from './maze.js';
import { markVisited, starsForTime } from './game.js';

function revealRoute(game, fraction) {
  const maze = game.maze;
  const route = bfsPath(maze, maze.start.x, maze.start.y, maze.exit.x, maze.exit.y);
  const upto = Math.max(1, Math.floor(route.length * fraction));
  const reached = new Set();
  for (let i = 0; i < upto; i++) {
    const t = route[i];
    markVisited(game, t.x, t.y, CONFIG.lanternRadius);
    reached.add(tileKey(t.x, t.y));
  }
  return { route, upto, reached };
}

function collectEmbersAlong(game, reached) {
  let got = 0;
  for (const ember of game.maze.embers) {
    if (!ember.got && reached.has(tileKey(ember.x, ember.y))) {
      ember.got = true;
      got++;
    }
  }
  return got;
}

function applyStart(game) {
  // Title over a fresh maze: a small lit patch around the start, the rest
  // still dark behind the panel.
  game.screen = 'title';
  markVisited(game, game.maze.start.x, game.maze.start.y, 3);
}

function applyPlay(game) {
  game.screen = 'playing';
  const { route, upto, reached } = revealRoute(game, 0.45);
  const at = route[upto - 1];
  game.player.x = at.x + 0.5;
  game.player.y = at.y + 0.5;
  game.lastTile = { x: at.x, y: at.y };
  game.trail = route.slice(0, upto);
  game.embersGot = collectEmbersAlong(game, reached);
  // The Ember Key is already in hand in this staged run, so the portal
  // glows open and the minimap shows its marker.
  game.hasEmberKey = true;
  markVisited(game, game.maze.keyTile.x, game.maze.keyTile.y, 2);
  markVisited(game, game.maze.exit.x, game.maze.exit.y, 1);
  game.timeSeconds = 47.3;
  game.moves = 83;
  game.score = game.embersGot * CONFIG.emberScore;
  game.animSeconds = 12.4;
}

function applyEnd(game) {
  const { route, reached } = revealRoute(game, 1);
  const at = game.maze.exit;
  game.player.x = at.x + 0.5;
  game.player.y = at.y + 0.5;
  game.lastTile = { x: at.x, y: at.y };
  game.trail = route;
  game.embersGot = collectEmbersAlong(game, reached);
  game.hasEmberKey = true;
  game.timeSeconds = 68.2;
  game.moves = 142;
  const par = CONFIG.levelParSeconds[0];
  const stars = starsForTime(1, game.timeSeconds);
  const timeBonus = Math.max(0, Math.round(par - game.timeSeconds)) * CONFIG.timeBonusPerSecond;
  const emberPoints = game.embersGot * CONFIG.emberScore;
  game.levelResult = {
    level: 1,
    timeSeconds: game.timeSeconds,
    moves: game.moves,
    embersGot: game.embersGot,
    embersTotal: game.maze.embers.length,
    stars,
    timeBonus,
    emberPoints,
    levelScore: emberPoints + timeBonus,
  };
  game.score = emberPoints + timeBonus;
  game.totalEmbersGot = game.embersGot;
  game.totalTimeSeconds = game.timeSeconds;
  game.animSeconds = 4.2;
  game.screen = 'levelComplete';
}

// Read ?shot= and ?seed= from the page URL. Returns the seed to use.
export function shotFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const seed = Number.parseInt(params.get('seed') ?? '', 10);
  return {
    seed: Number.isFinite(seed) ? seed : CONFIG.defaultSeed,
    shot: params.get('shot') ?? '',
  };
}

// Stage the game for a screenshot. Returns true when a shot was applied.
export function applyShot(game, shot) {
  if (shot === 'start') applyStart(game);
  else if (shot === 'play') applyPlay(game);
  else if (shot === 'end') applyEnd(game);
  else return false;
  return true;
}

// Bootstrap: build the canvas, wire input to the game, run the loop.
// No build step, no network — the page loads this module and plays.
import { CONFIG } from './config.js';
import { createGame, startGame, nextLevel, startLevel, update, setMoveTarget } from './game.js';
import { render, mazeLayout } from './render.js';
import { createInput } from './input.js';
import { playSound, toggleMute } from './audio.js';
import { shotFromUrl, applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = CONFIG.canvasWidth;
canvas.height = CONFIG.canvasHeight;

const { seed, shot } = shotFromUrl();
const game = createGame(seed);
applyShot(game, shot);

const input = createInput(canvas);

function sfx(name) {
  playSound(name);
}

function confirm() {
  if (game.screen === 'title') {
    sfx('key');
    startGame(game);
  } else if (game.screen === 'levelComplete') {
    sfx('key');
    nextLevel(game);
  } else if (game.screen === 'gameComplete') {
    sfx('key');
    startGame(game);
  }
}

input.onConfirm = confirm;
input.onMute = () => {
  game.muted = toggleMute();
};
input.onRestart = () => {
  if (game.screen === 'playing' || game.screen === 'levelComplete') {
    startLevel(game, game.level);
  }
};
input.onCanvasClick = (x, y) => {
  if (game.screen === 'title' || game.screen === 'levelComplete' || game.screen === 'gameComplete') {
    confirm();
    return;
  }
  if (game.screen !== 'playing') return;
  // Convert the click to a maze tile and walk there.
  const layout = mazeLayout(game.maze);
  const tx = Math.floor((x - layout.x) / layout.tile);
  const ty = Math.floor((y - layout.y) / layout.tile);
  setMoveTarget(game, tx, ty);
};

// The loop: fixed clamp on dt so a backgrounded tab never jumps the run.
let last = performance.now();
function frame(nowMs) {
  const now = nowMs / 1000;
  const dt = Math.min(0.05, Math.max(0, (nowMs - last) / 1000));
  last = nowMs;
  update(game, dt, input, sfx);
  render(ctx, game, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

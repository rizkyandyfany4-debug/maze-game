// Keyboard and mouse input: WASD / arrows to walk, click a tile to walk
// there, Enter to advance screens, M to mute, R to restart the level.
// The game reads the `keys` object each frame; this file only fills it.
import { CONFIG } from './config.js';

const KEYMAP = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
};

export function createInput(canvas) {
  const input = {
    up: false,
    down: false,
    left: false,
    right: false,
    // Callbacks the bootstrap wires up.
    onConfirm: null,
    onMute: null,
    onRestart: null,
    onCanvasClick: null,
  };

  window.addEventListener('keydown', (event) => {
    if (event.code === 'Enter' || event.code === 'Space') {
      if (input.onConfirm) input.onConfirm();
      event.preventDefault();
      return;
    }
    if (event.code === 'KeyM') {
      if (input.onMute) input.onMute();
      return;
    }
    if (event.code === 'KeyR') {
      if (input.onRestart) input.onRestart();
      return;
    }
    const dir = KEYMAP[event.code];
    if (dir) {
      input[dir] = true;
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    const dir = KEYMAP[event.code];
    if (dir) input[dir] = false;
  });
  // Losing the window must not leave a key stuck down.
  window.addEventListener('blur', () => {
    input.up = input.down = input.left = input.right = false;
  });

  canvas.addEventListener('click', (event) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = CONFIG.canvasWidth / rect.width;
    const scaleY = CONFIG.canvasHeight / rect.height;
    const x = (event.clientX - rect.left) * scaleX;
    const y = (event.clientY - rect.top) * scaleY;
    if (input.onCanvasClick) input.onCanvasClick(x, y);
  });

  return input;
}

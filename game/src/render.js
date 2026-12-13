// All drawing: the maze, fog of war, lantern light, player, minimap,
// HUD and the title / level-complete / game-complete screens. Canvas 2D
// only, every shape drawn by hand — no images, no outside assets.
import { CONFIG, PALETTE } from './config.js';
import { TILE, tileKey } from './maze.js';
import { formatTime, getWispPositions, hasVisited } from './game.js';

// Where the maze sits on the canvas, for a given maze size.
// A strip under the HUD bar carries the current objective line.
const OBJECTIVE_STRIP = 24;

export function mazeLayout(maze) {
  const areaX = CONFIG.mazeMargin;
  const areaY = CONFIG.hudHeight + CONFIG.mazeMargin + OBJECTIVE_STRIP;
  const areaW = CONFIG.sidebarX - CONFIG.mazeMargin * 2;
  const areaH = CONFIG.canvasHeight - CONFIG.hudHeight - CONFIG.mazeMargin * 2 - OBJECTIVE_STRIP;
  const tile = Math.floor(Math.min(areaW / maze.width, areaH / maze.height));
  const w = tile * maze.width;
  const h = tile * maze.height;
  return {
    tile,
    x: areaX + Math.floor((areaW - w) / 2),
    y: areaY + Math.floor((areaH - h) / 2),
    w,
    h,
  };
}

// Pixel centre of a tile, for drawing entities.
function tileCentre(layout, x, y) {
  return { x: layout.x + (x + 0.5) * layout.tile, y: layout.y + (y + 0.5) * layout.tile };
}

function drawFloor(ctx, layout, maze) {
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      const px = layout.x + x * layout.tile;
      const py = layout.y + y * layout.tile;
      if (maze.tiles[y][x] === TILE.WALL) continue;
      ctx.fillStyle = (x + y) % 2 === 0 ? PALETTE.floor : PALETTE.floorAlt;
      ctx.fillRect(px, py, layout.tile, layout.tile);
    }
  }
}

function drawWalls(ctx, layout, maze) {
  const t = layout.tile;
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      if (maze.tiles[y][x] !== TILE.WALL) continue;
      const px = layout.x + x * t;
      const py = layout.y + y * t;
      ctx.fillStyle = PALETTE.wall;
      ctx.fillRect(px, py, t, t);
      // A lighter top edge where the wall meets open floor, so walls read
      // at a glance.
      if (y + 1 < maze.height && maze.tiles[y + 1][x] !== TILE.WALL) {
        ctx.fillStyle = PALETTE.wallTop;
        ctx.fillRect(px, py + t - Math.max(2, Math.floor(t * 0.08)), t, Math.max(2, Math.floor(t * 0.08)));
      }
      if (x + 1 < maze.width && maze.tiles[y][x + 1] !== TILE.WALL) {
        ctx.fillStyle = PALETTE.wallEdge;
        ctx.fillRect(px + t - 1, py, 1, t);
      }
    }
  }
}

function drawExit(ctx, layout, maze, game, now) {
  const c = tileCentre(layout, maze.exit.x, maze.exit.y);
  const t = layout.tile;
  const pulse = 0.75 + 0.25 * Math.sin(now * 3);
  const open = game.hasEmberKey;
  const ring = open ? PALETTE.exitGreen : PALETTE.textDim;
  const core = open ? PALETTE.exitGold : '#3a415f';

  const glow = ctx.createRadialGradient(c.x, c.y, 2, c.x, c.y, t * 1.1);
  glow.addColorStop(0, open ? `rgba(74, 222, 128, ${0.55 * pulse})` : 'rgba(120, 130, 170, 0.25)');
  glow.addColorStop(1, 'rgba(74, 222, 128, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(c.x, c.y, t * 1.1, 0, Math.PI * 2);
  ctx.fill();

  // Portal ring with a slow swirl.
  ctx.strokeStyle = ring;
  ctx.lineWidth = Math.max(2, t * 0.07);
  ctx.beginPath();
  ctx.arc(c.x, c.y, t * 0.34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(c.x, c.y, t * 0.2 * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = open ? PALETTE.exitGold : PALETTE.textDim;
  ctx.lineWidth = Math.max(1, t * 0.04);
  ctx.beginPath();
  ctx.arc(c.x, c.y, t * 0.27, now * 1.5, now * 1.5 + Math.PI * 1.3);
  ctx.stroke();

  if (!open) {
    // A small padlock: the portal is locked until the Ember Key is found.
    const lw = t * 0.2;
    ctx.fillStyle = PALETTE.keyGold;
    ctx.fillRect(c.x - lw / 2, c.y - lw * 0.1, lw, lw * 0.7);
    ctx.strokeStyle = PALETTE.keyGold;
    ctx.lineWidth = Math.max(2, t * 0.05);
    ctx.beginPath();
    ctx.arc(c.x, c.y - lw * 0.1, lw * 0.32, Math.PI, 0);
    ctx.stroke();
    // A LOCKED label under the portal, so the locked state reads at a glance.
    ctx.fillStyle = PALETTE.textDim;
    ctx.font = `bold ${Math.max(9, Math.floor(t * 0.18))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('LOCKED', c.x, c.y + t * 0.58);
    ctx.textAlign = 'left';
  }
}

function drawEmbers(ctx, layout, maze, now) {
  const t = layout.tile;
  for (const ember of maze.embers) {
    if (ember.got) continue;
    const c = tileCentre(layout, ember.x, ember.y);
    const flicker = 0.7 + 0.3 * Math.sin(now * 4 + ember.phase);
    const glow = ctx.createRadialGradient(c.x, c.y, 1, c.x, c.y, t * 0.55);
    glow.addColorStop(0, `rgba(255, 157, 46, ${0.6 * flicker})`);
    glow.addColorStop(1, 'rgba(255, 157, 46, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(c.x, c.y, t * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.ember;
    ctx.beginPath();
    ctx.arc(c.x, c.y, Math.max(2.5, t * 0.11), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.emberGlow;
    ctx.beginPath();
    ctx.arc(c.x - t * 0.03, c.y - t * 0.03, Math.max(1.5, t * 0.05), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawKeyShape(ctx, x, y, size, colour) {
  // A small gold key: ring bow, stem, two teeth.
  ctx.strokeStyle = colour;
  ctx.fillStyle = colour;
  ctx.lineWidth = Math.max(2, size * 0.18);
  ctx.beginPath();
  ctx.arc(x - size * 0.28, y, size * 0.26, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - size * 0.05, y);
  ctx.lineTo(x + size * 0.55, y);
  ctx.stroke();
  ctx.fillRect(x + size * 0.3, y, size * 0.1, size * 0.28);
  ctx.fillRect(x + size * 0.48, y, size * 0.1, size * 0.2);
}

function drawKeys(ctx, layout, maze, game, now) {
  const t = layout.tile;
  if (!game.hasEmberKey) {
    const c = tileCentre(layout, maze.keyTile.x, maze.keyTile.y);
    const bob = Math.sin(now * 2.5) * t * 0.05;
    const glow = ctx.createRadialGradient(c.x, c.y + bob, 1, c.x, c.y + bob, t * 0.8);
    glow.addColorStop(0, 'rgba(255, 217, 77, 0.55)');
    glow.addColorStop(1, 'rgba(255, 217, 77, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(c.x, c.y + bob, t * 0.8, 0, Math.PI * 2);
    ctx.fill();
    drawKeyShape(ctx, c.x, c.y + bob, t * 0.42, PALETTE.keyGold);
  }
  for (const key of maze.doorKeys) {
    if (key.got) continue;
    const c = tileCentre(layout, key.x, key.y);
    const bob = Math.sin(now * 2.5 + key.phase) * t * 0.04;
    drawKeyShape(ctx, c.x, c.y + bob, t * 0.3, '#e8c25a');
  }
}

function drawSpikes(ctx, layout, maze, now) {
  const t = layout.tile;
  for (const spike of maze.spikes) {
    const c = tileCentre(layout, spike.x, spike.y);
    const px = layout.x + spike.x * t;
    const py = layout.y + spike.y * t;
    ctx.fillStyle = PALETTE.spikeBase;
    ctx.fillRect(px + t * 0.12, py + t * 0.62, t * 0.76, t * 0.2);
    if (!spike.armed) continue;
    const glint = 0.7 + 0.3 * Math.sin(now * 3 + spike.phase);
    ctx.fillStyle = `rgba(200, 210, 232, ${glint})`;
    for (let i = 0; i < 3; i++) {
      const sx = px + t * (0.2 + i * 0.3);
      ctx.beginPath();
      ctx.moveTo(sx - t * 0.09, py + t * 0.66);
      ctx.lineTo(sx, py + t * 0.22);
      ctx.lineTo(sx + t * 0.09, py + t * 0.66);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawDoors(ctx, layout, maze) {
  const t = layout.tile;
  for (const door of maze.doors) {
    if (door.open) continue;
    const px = layout.x + door.x * t;
    const py = layout.y + door.y * t;
    ctx.fillStyle = PALETTE.doorWood;
    ctx.fillRect(px + t * 0.08, py + t * 0.08, t * 0.84, t * 0.84);
    ctx.fillStyle = PALETTE.doorGold;
    ctx.fillRect(px + t * 0.08, py + t * 0.45, t * 0.84, t * 0.1);
    ctx.fillRect(px + t * 0.45, py + t * 0.08, t * 0.1, t * 0.84);
    ctx.beginPath();
    ctx.arc(px + t * 0.5, py + t * 0.5, Math.max(2, t * 0.07), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWisps(ctx, layout, game, now) {
  const t = layout.tile;
  const positions = getWispPositions(game);
  for (let i = 0; i < positions.length; i++) {
    const wisp = game.maze.wisps[i];
    const px = layout.x + positions[i].x * t;
    const py = layout.y + positions[i].y * t;
    const bob = Math.sin(now * 3 + wisp.phase) * t * 0.06;
    const glow = ctx.createRadialGradient(px, py + bob, 1, px, py + bob, t * 0.9);
    glow.addColorStop(0, 'rgba(165, 216, 255, 0.5)');
    glow.addColorStop(1, 'rgba(165, 216, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(px, py + bob, t * 0.9, 0, Math.PI * 2);
    ctx.fill();
    // A little ghost: round head, wavy tail.
    ctx.fillStyle = PALETTE.wisp;
    ctx.beginPath();
    ctx.arc(px, py + bob - t * 0.05, t * 0.24, Math.PI, 0);
    ctx.lineTo(px + t * 0.24, py + bob + t * 0.22);
    ctx.lineTo(px + t * 0.12, py + bob + t * 0.1);
    ctx.lineTo(px, py + bob + t * 0.22);
    ctx.lineTo(px - t * 0.12, py + bob + t * 0.1);
    ctx.lineTo(px - t * 0.24, py + bob + t * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#0b0e1a';
    ctx.beginPath();
    ctx.arc(px - t * 0.08, py + bob - t * 0.07, t * 0.045, 0, Math.PI * 2);
    ctx.arc(px + t * 0.08, py + bob - t * 0.07, t * 0.045, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayer(ctx, layout, game, now) {
  const t = layout.tile;
  const px = layout.x + game.player.x * t;
  const py = layout.y + game.player.y * t;
  const flicker = 0.85 + 0.15 * Math.sin(now * 7) * Math.sin(now * 3.3);
  // Lantern halo.
  const halo = ctx.createRadialGradient(px, py, 2, px, py, t * 1.6);
  halo.addColorStop(0, `rgba(255, 179, 71, ${0.5 * flicker})`);
  halo.addColorStop(1, 'rgba(255, 179, 71, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(px, py, t * 1.6, 0, Math.PI * 2);
  ctx.fill();
  // Cloak: a little hooded bearer.
  ctx.fillStyle = PALETTE.playerCloak;
  ctx.beginPath();
  ctx.arc(px, py + t * 0.05, t * 0.26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.player;
  ctx.beginPath();
  ctx.arc(px, py - t * 0.1, t * 0.16, 0, Math.PI * 2);
  ctx.fill();
  // The lantern, held out in front.
  const lx = px + game.facing.x * t * 0.34;
  const ly = py + game.facing.y * t * 0.34;
  ctx.fillStyle = '#3a2a12';
  ctx.fillRect(lx - t * 0.07, ly - t * 0.12, t * 0.14, t * 0.24);
  ctx.fillStyle = PALETTE.lantern;
  ctx.beginPath();
  ctx.arc(lx, ly, t * 0.11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.lanternSoft;
  ctx.beginPath();
  ctx.arc(lx, ly, t * 0.05, 0, Math.PI * 2);
  ctx.fill();
}

function drawFog(ctx, layout, maze, game) {
  const t = layout.tile;
  const px = game.player.x;
  const py = game.player.y;
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      const key = tileKey(x, y);
      if (!game.visited.has(key)) {
        ctx.fillStyle = PALETTE.unseen;
        ctx.fillRect(layout.x + x * t, layout.y + y * t, t, t);
        continue;
      }
      const dx = x + 0.5 - px;
      const dy = y + 0.5 - py;
      const d = Math.hypot(dx, dy);
      if (d > CONFIG.lanternRadius) {
        ctx.fillStyle = PALETTE.dim;
        ctx.fillRect(layout.x + x * t, layout.y + y * t, t, t);
      } else if (d > CONFIG.lanternRadius - 1.2) {
        // A soft edge at the lantern's rim.
        const a = 0.55 * ((d - (CONFIG.lanternRadius - 1.2)) / 1.2);
        ctx.fillStyle = `rgba(5, 6, 13, ${a.toFixed(3)})`;
        ctx.fillRect(layout.x + x * t, layout.y + y * t, t, t);
      }
    }
  }
  // A warm pool of light around the bearer.
  const cx = layout.x + px * t;
  const cy = layout.y + py * t;
  const light = ctx.createRadialGradient(cx, cy, t * 0.5, cx, cy, CONFIG.lanternRadius * t);
  light.addColorStop(0, 'rgba(255, 190, 90, 0.10)');
  light.addColorStop(1, 'rgba(255, 190, 90, 0)');
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.arc(cx, cy, CONFIG.lanternRadius * t, 0, Math.PI * 2);
  ctx.fill();
  // The exit beckons even through the dark, once it has been seen.
  if (hasVisited(game, maze.exit.x, maze.exit.y)) {
    const ex = tileCentre(layout, maze.exit.x, maze.exit.y);
    const d = Math.hypot(maze.exit.x + 0.5 - px, maze.exit.y + 0.5 - py);
    if (d > CONFIG.lanternRadius) {
      const pulse = 0.5 + 0.5 * Math.sin(game.animSeconds * 2.5);
      ctx.fillStyle = `rgba(74, 222, 128, ${(0.35 * pulse).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(ex.x, ex.y, t * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawMaze(ctx, game, now) {
  const layout = mazeLayout(game.maze);
  drawFloor(ctx, layout, game.maze);
  drawExit(ctx, layout, game.maze, game, now);
  drawEmbers(ctx, layout, game.maze, now);
  drawKeys(ctx, layout, game.maze, game, now);
  drawSpikes(ctx, layout, game.maze, now);
  drawDoors(ctx, layout, game.maze);
  drawWisps(ctx, layout, game, now);
  drawPlayer(ctx, layout, game, now);
  drawFog(ctx, layout, game.maze, game);
  return layout;
}

function drawHud(ctx, game) {
  const W = CONFIG.canvasWidth;
  ctx.fillStyle = PALETTE.hud;
  ctx.fillRect(0, 0, W, CONFIG.hudHeight);
  ctx.fillStyle = PALETTE.hudBorder;
  ctx.fillRect(0, CONFIG.hudHeight - 1, W, 1);
  ctx.fillStyle = PALETTE.textGold;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('🏮 Lantern Maze', 16, CONFIG.hudHeight / 2 + 1);
  const items = [
    ['LEVEL', `${game.level} / ${CONFIG.levelSizes.length}`],
    ['TIME', formatTime(game.timeSeconds)],
    ['MOVES', String(game.moves)],
    ['EMBERS', `${game.embersGot} / ${game.maze.embers.length}`],
    ['KEYS', String(game.keysGot)],
    ['SCORE', String(game.score)],
  ];
  ctx.font = '13px system-ui, sans-serif';
  let x = 250;
  for (const [label, value] of items) {
    ctx.fillStyle = PALETTE.textDim;
    ctx.fillText(label, x, CONFIG.hudHeight / 2 - 9);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText(value, x, CONFIG.hudHeight / 2 + 10);
    ctx.font = '13px system-ui, sans-serif';
    x += label === 'TIME' ? 110 : 96;
  }
  ctx.textAlign = 'right';
  ctx.fillStyle = game.hasEmberKey ? PALETTE.textGreen : PALETTE.textGold;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(
    game.hasEmberKey ? '◆ Portal open — reach the exit!' : '◆ Find the Ember Key',
    W - 16,
    CONFIG.hudHeight / 2,
  );
  ctx.textAlign = 'left';
}

// The current objective, in its own strip under the HUD bar: a small
// key icon while the Ember Key is still out there, a green portal ring
// once it is collected and the exit is open.
function drawObjectiveLine(ctx, game) {
  if (game.screen !== 'playing') return;
  const open = game.hasEmberKey;
  const text = open
    ? 'Exit unlocked — reach the glowing portal!'
    : 'Find the Ember Key to unlock the exit';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const y = CONFIG.hudHeight + CONFIG.mazeMargin + OBJECTIVE_STRIP / 2;
  const iconSize = 15;
  const gap = 8;
  const totalW = iconSize + gap + ctx.measureText(text).width;
  const x0 = (CONFIG.mazeMargin + CONFIG.sidebarX) / 2 - totalW / 2;
  if (open) {
    ctx.strokeStyle = PALETTE.exitGreen;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x0 + iconSize / 2, y, iconSize * 0.32, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.exitGold;
    ctx.beginPath();
    ctx.arc(x0 + iconSize / 2, y, iconSize * 0.14, 0, Math.PI * 2);
    ctx.fill();
  } else {
    drawKeyShape(ctx, x0 + iconSize / 2, y, iconSize, PALETTE.keyGold);
  }
  ctx.fillStyle = open ? PALETTE.textGreen : PALETTE.textGold;
  ctx.fillText(text, x0 + iconSize + gap, y);
}

function drawMinimap(ctx, game) {
  const x0 = CONFIG.sidebarX + 16;
  const y0 = CONFIG.hudHeight + CONFIG.mazeMargin;
  const w = CONFIG.sidebarWidth - 32;
  const maze = game.maze;
  const cell = Math.min(w / maze.width, 190 / maze.height);
  const mw = cell * maze.width;
  const mh = cell * maze.height;
  const panelH = mh + 52;
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(x0 - 8, y0 - 8, w + 16, panelH + 16);
  ctx.strokeStyle = PALETTE.panelBorder;
  ctx.lineWidth = 1;
  ctx.strokeRect(x0 - 8, y0 - 8, w + 16, panelH + 16);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('MAP — fills as you explore', x0, y0 + 14);
  const ox = x0 + (w - mw) / 2;
  const oy = y0 + 26;
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      if (!game.visited.has(tileKey(x, y))) continue;
      ctx.fillStyle = maze.tiles[y][x] === TILE.WALL ? '#39406b' : '#4a5a8a';
      ctx.fillRect(ox + x * cell, oy + y * cell, Math.max(1, cell - 0.5), Math.max(1, cell - 0.5));
    }
  }
  // Exit marker, once seen.
  if (hasVisited(game, maze.exit.x, maze.exit.y)) {
    ctx.fillStyle = PALETTE.exitGreen;
    ctx.beginPath();
    ctx.arc(ox + (maze.exit.x + 0.5) * cell, oy + (maze.exit.y + 0.5) * cell, Math.max(3, cell * 0.6), 0, Math.PI * 2);
    ctx.fill();
  }
  // Key marker, once seen.
  if (!game.hasEmberKey && hasVisited(game, maze.keyTile.x, maze.keyTile.y)) {
    ctx.fillStyle = PALETTE.keyGold;
    ctx.fillRect(
      ox + maze.keyTile.x * cell + cell * 0.2,
      oy + maze.keyTile.y * cell + cell * 0.2,
      Math.max(2, cell * 0.6),
      Math.max(2, cell * 0.6),
    );
  }
  // Player dot.
  ctx.fillStyle = PALETTE.lantern;
  ctx.beginPath();
  ctx.arc(ox + game.player.x * cell, oy + game.player.y * cell, Math.max(3, cell * 0.55), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(ox + game.player.x * cell, oy + game.player.y * cell, Math.max(3, cell * 0.55), 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = PALETTE.textDim;
  ctx.font = '12px system-ui, sans-serif';
  const seen = game.visited.size;
  const total = maze.width * maze.height;
  ctx.fillText(`Explored ${seen} / ${total} tiles`, x0, oy + mh + 18);
}

function drawObjectives(ctx, game) {
  const x0 = CONFIG.sidebarX + 16;
  const maze = game.maze;
  const y0 = CONFIG.hudHeight + CONFIG.mazeMargin + 290;
  const w = CONFIG.sidebarWidth - 32;
  const h = 200;
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(x0 - 8, y0 - 8, w + 16, h + 16);
  ctx.strokeStyle = PALETTE.panelBorder;
  ctx.lineWidth = 1;
  ctx.strokeRect(x0 - 8, y0 - 8, w + 16, h + 16);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('HOW TO PLAY', x0, y0 + 14);
  ctx.fillStyle = PALETTE.textDim;
  ctx.font = '13px system-ui, sans-serif';
  const lines = [
    'WASD / arrows — walk',
    'Click a tile — walk there',
    '◆ Ember Key opens the portal',
    '● Embers are points',
    '▲ Spikes cost +5s',
    '▣ Locked doors need a key',
    '👻 Wisps shove you back (+3s)',
    'M — mute · R — restart level',
  ];
  lines.forEach((line, i) => ctx.fillText(line, x0, y0 + 38 + i * 19));
  ctx.fillStyle = game.hasEmberKey ? PALETTE.textGreen : PALETTE.textGold;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(
    game.hasEmberKey ? 'Portal open — go to the green ring!' : `Portal locked — key is ${maze.keyTile.x},${maze.keyTile.y} away in the dark`,
    x0,
    y0 + h - 6,
  );
}

function drawToast(ctx, game) {
  if (game.toastSeconds <= 0 || !game.toast) return;
  ctx.font = 'bold 17px system-ui, sans-serif';
  const w = ctx.measureText(game.toast).width + 32;
  const x = (CONFIG.canvasWidth - w) / 2;
  const y = CONFIG.canvasHeight - 24;
  ctx.fillStyle = 'rgba(10, 13, 28, 0.9)';
  ctx.fillRect(x, y - 26, w, 34);
  ctx.strokeStyle = PALETTE.textGold;
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y - 26, w, 34);
  ctx.fillStyle = PALETTE.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(game.toast, CONFIG.canvasWidth / 2, y - 8);
  ctx.textAlign = 'left';
}

function centredPanel(ctx, w, h) {
  const x = (CONFIG.canvasWidth - w) / 2;
  const y = (CONFIG.canvasHeight - h) / 2;
  ctx.fillStyle = 'rgba(9, 12, 26, 0.92)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = PALETTE.textGold;
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
  return { x, y };
}

function drawTitle(ctx, game, now) {
  ctx.fillStyle = 'rgba(5, 6, 13, 0.72)';
  ctx.fillRect(0, 0, CONFIG.canvasWidth, CONFIG.canvasHeight);
  const { x, y } = centredPanel(ctx, 640, 420);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PALETTE.lantern;
  ctx.font = '44px system-ui, sans-serif';
  ctx.fillText('🏮', CONFIG.canvasWidth / 2, y + 72);
  ctx.fillStyle = PALETTE.textGold;
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText('Lantern Maze', CONFIG.canvasWidth / 2, y + 122);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('The Ember Labyrinth', CONFIG.canvasWidth / 2, y + 152);
  ctx.fillStyle = PALETTE.textDim;
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('Carry your lantern through the dark. Find the Ember Key,', CONFIG.canvasWidth / 2, y + 196);
  ctx.fillText('dodge the wisps, and reach the glowing portal.', CONFIG.canvasWidth / 2, y + 218);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('WASD / arrows to walk · click a tile to walk there', CONFIG.canvasWidth / 2, y + 258);
  ctx.fillText('M mute · R restart level · Enter to start', CONFIG.canvasWidth / 2, y + 282);
  const blink = 0.55 + 0.45 * Math.sin(now * 3);
  ctx.fillStyle = `rgba(255, 217, 77, ${blink.toFixed(3)})`;
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText('— press Enter or click to start —', CONFIG.canvasWidth / 2, y + 332);
  ctx.fillStyle = PALETTE.textDim;
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(`4 levels · seed ${game.seed} · mazes grow as you escape`, CONFIG.canvasWidth / 2, y + 372);
  ctx.textAlign = 'left';
}

function drawStars(ctx, cx, y, stars) {
  ctx.font = '30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  let line = '';
  for (let i = 0; i < 3; i++) line += i < stars ? '★' : '☆';
  ctx.fillStyle = PALETTE.textGold;
  ctx.fillText(line, cx, y);
  ctx.textAlign = 'left';
}

function drawLevelComplete(ctx, game) {
  const r = game.levelResult;
  ctx.fillStyle = 'rgba(5, 6, 13, 0.66)';
  ctx.fillRect(0, 0, CONFIG.canvasWidth, CONFIG.canvasHeight);
  const { x, y } = centredPanel(ctx, 560, 400);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.textGreen;
  ctx.font = 'bold 32px system-ui, sans-serif';
  ctx.fillText(`Level ${r.level} complete!`, CONFIG.canvasWidth / 2, y + 62);
  drawStars(ctx, CONFIG.canvasWidth / 2, y + 112, r.stars);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '18px system-ui, sans-serif';
  const rows = [
    ['Time', formatTime(r.timeSeconds)],
    ['Moves', String(r.moves)],
    ['Embers', `${r.embersGot} / ${r.embersTotal}  (+${r.emberPoints})`],
    ['Time bonus', `+${r.timeBonus}`],
    ['Level score', String(r.levelScore)],
    ['Total score', String(game.score)],
  ];
  rows.forEach(([label, value], i) => {
    const ry = y + 152 + i * 30;
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.textDim;
    ctx.fillText(label, CONFIG.canvasWidth / 2 - 12, ry);
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(value, CONFIG.canvasWidth / 2 + 12, ry);
  });
  const blink = 0.55 + 0.45 * Math.sin(game.animSeconds * 3);
  ctx.fillStyle = `rgba(255, 217, 77, ${blink.toFixed(3)})`;
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    game.level >= CONFIG.levelSizes.length ? '— press Enter for the finale —' : '— press Enter for the next level —',
    CONFIG.canvasWidth / 2,
    y + 356,
  );
  ctx.textAlign = 'left';
}

function drawGameComplete(ctx, game) {
  ctx.fillStyle = 'rgba(5, 6, 13, 0.7)';
  ctx.fillRect(0, 0, CONFIG.canvasWidth, CONFIG.canvasHeight);
  const { x, y } = centredPanel(ctx, 600, 380);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.textGold;
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText('You escaped the Labyrinth!', CONFIG.canvasWidth / 2, y + 66);
  drawStars(ctx, CONFIG.canvasWidth / 2, y + 116, 3);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '18px system-ui, sans-serif';
  const rows = [
    ['Total time', formatTime(game.totalTimeSeconds)],
    ['Embers collected', `${game.totalEmbersGot}`],
    ['Final score', String(game.score)],
  ];
  rows.forEach(([label, value], i) => {
    const ry = y + 158 + i * 30;
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.textDim;
    ctx.fillText(label, CONFIG.canvasWidth / 2 - 12, ry);
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(value, CONFIG.canvasWidth / 2 + 12, ry);
  });
  ctx.fillStyle = PALETTE.textDim;
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('The lantern stays lit. Play again with a new seed (?seed=42).', CONFIG.canvasWidth / 2, y + 262);
  const blink = 0.55 + 0.45 * Math.sin(game.animSeconds * 3);
  ctx.fillStyle = `rgba(255, 217, 77, ${blink.toFixed(3)})`;
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText('— press Enter to play again —', CONFIG.canvasWidth / 2, y + 306);
  ctx.textAlign = 'left';
}

// The one entry point: draw the whole frame for the current screen.
export function render(ctx, game, now) {
  ctx.fillStyle = PALETTE.page;
  ctx.fillRect(0, 0, CONFIG.canvasWidth, CONFIG.canvasHeight);
  drawMaze(ctx, game, now);
  drawHud(ctx, game);
  drawObjectiveLine(ctx, game);
  drawMinimap(ctx, game);
  drawObjectives(ctx, game);
  if (game.screen === 'title') drawTitle(ctx, game, now);
  else if (game.screen === 'levelComplete') drawLevelComplete(ctx, game);
  else if (game.screen === 'gameComplete') drawGameComplete(ctx, game);
  else drawToast(ctx, game);
}

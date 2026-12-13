// Lantern Maze: The Ember Labyrinth — constants, palette and level sizes.
// Every number the game balances on lives here, so tuning never touches logic.

export const CONFIG = {
  title: 'Lantern Maze: The Ember Labyrinth',
  canvasWidth: 1280,
  canvasHeight: 720,

  // HUD bar across the top and the sidebar on the right.
  hudHeight: 56,
  sidebarX: 968,
  sidebarWidth: 296,
  mazeMargin: 16,

  // Player movement, in tiles per second, and the collision radius in tiles.
  playerSpeed: 3.4,
  playerRadius: 0.30,
  // How far the lantern light reaches, in tiles.
  lanternRadius: 4.6,
  // How long the player is stunned after a wisp bumps them, in seconds.
  wispStunSeconds: 0.9,
  // Time penalties, in seconds.
  spikePenaltySeconds: 5,
  wispPenaltySeconds: 3,

  // Levels grow: [width, height] in tiles, always odd so the maze grid works.
  levelSizes: [
    [15, 11],
    [19, 13],
    [23, 15],
    [27, 17],
  ],
  // Par times (seconds) per level for the star rating: 3 stars under par,
  // 2 stars under 1.6x par, otherwise 1 star.
  levelParSeconds: [75, 120, 170, 240],
  // Embers, spikes, doors and wisps per level.
  levelEmbers: [12, 16, 20, 24],
  levelSpikes: [5, 7, 9, 11],
  levelDoors: [1, 2, 2, 3],
  levelWisps: [2, 2, 3, 3],
  // Keys lying in the maze that open locked doors (one key per door).
  levelDoorKeys: [2, 3, 3, 4],

  // Points per ember, plus a time bonus on level completion.
  emberScore: 10,
  timeBonusPerSecond: 5,

  defaultSeed: 7,
};

export const PALETTE = {
  // Backgrounds.
  page: '#0b0e1a',
  hud: '#12162a',
  hudBorder: '#2b3358',
  panel: '#141a30',
  panelBorder: '#2b3358',
  // Maze.
  floor: '#1d2340',
  floorAlt: '#1a1f38',
  floorVisited: '#232a4a',
  wall: '#3b4570',
  wallTop: '#5a66a0',
  wallEdge: '#232a4a',
  unseen: '#05060d',
  dim: 'rgba(5, 6, 13, 0.78)',
  // Light and pickups.
  lantern: '#ffb347',
  lanternSoft: '#ffcf7d',
  ember: '#ff9d2e',
  emberGlow: '#ffc46b',
  keyGold: '#ffd94d',
  doorWood: '#7a5230',
  doorGold: '#e8b73a',
  spike: '#c8d2e8',
  spikeBase: '#5b6478',
  exitGreen: '#4ade80',
  exitGold: '#facc15',
  wisp: '#a5d8ff',
  wispCore: '#eaf6ff',
  player: '#ffe9b0',
  playerCloak: '#8a5a2b',
  // Text.
  text: '#eef1ff',
  textDim: '#9aa3c7',
  textGold: '#ffd94d',
  textGreen: '#4ade80',
  textRed: '#ff6b6b',
};

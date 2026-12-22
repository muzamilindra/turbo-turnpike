// All tunable facts about Turbo Turnpike: world size, physics, colours, the eight-kart roster
// and the race rules (laps, item tables, AI skill range).

export const GAME_TITLE = 'Turbo Turnpike';
export const SUBTITLE = 'Sunbelt Country Grand Prix';

export const CANVAS_W = 1280;
export const CANVAS_H = 720;
export const STEP = 1 / 60;

export const LAPS = 3;
export const KART_COUNT = 8;
export const GRID_SLOTS = 8;
export const PLAYER_GRID_SLOT = 4; // fifth on the grid

export const TRACK_WIDTH = 108;
export const HALF_WIDTH = TRACK_WIDTH / 2;
export const SHORTCUT_WIDTH = 54;
export const SAND_WIDTH = 58;

export const PHYSICS = {
  topSpeed: 318,
  reverseSpeed: 110,
  accel: 300,
  brake: 480,
  coastDrag: 1.15,
  throttleDrag: 0.18,
  turnRate: 2.65,
  driftTurnRate: 4.0,
  gripNormal: 0.8,
  gripDrift: 0.958,
  driftMinSpeed: 150,
  driftChargeRate: 0.62,
  driftChargeMin: 0.22,
  miniTurboBlue: 0.42,
  miniTurboOrange: 0.78,
  miniTurboMinTime: 0.45,
  miniTurboMaxTime: 1.25,
  boostSpeedMul: 1.42,
  boostAccel: 560,
  rocketTime: 2.0,
  spinTime: 1.15,
  spinInvuln: 0.75,
  offroadSpeedMul: 0.5,
  offroadAccelMul: 0.45,
  dirtSpeedMul: 0.7,
  dirtAccelMul: 0.65,
  sandSpeedMul: 0.34,
  sandAccelMul: 0.28,
  bumpRate: 15,
  kmhFactor: 0.455,
};

export const ITEM_BOX_RADIUS = 14;
export const ITEM_BOX_RESPAWN = 4.2;
export const ITEM_BOX_ROWS = [0.13, 0.36, 0.55, 0.81];
export const ITEM_BOX_LATERALS = [-41, -14, 14, 41];
export const ITEM_TYPES = ['rocket', 'oil', 'bolt'];
export const ITEM_NAMES = { rocket: 'Rocket', oil: 'Oil Slick', bolt: 'Rubber Bolt' };

export const ITEM_WEIGHTS = [
  { type: 'rocket', weight: 0.36 },
  { type: 'oil', weight: 0.34 },
  { type: 'bolt', weight: 0.3 },
];

export const OIL_RADIUS = 24;
export const OIL_LIFETIME = 16;
export const OIL_ARM_DELAY = 0.45;
export const BOLT_SPEED = 560;
export const BOLT_TURN_RATE = 4.6;
export const BOLT_LIFETIME = 4.2;
export const BOLT_HIT_RADIUS = 22;

export const COLOR = {
  grassLight: '#7cc35a',
  grassDark: '#66b04b',
  grassStripe: '#73ba52',
  asphalt: '#4b515b',
  asphaltLight: '#565d68',
  curbRed: '#e2453a',
  curbWhite: '#f5f2ea',
  dirt: '#b07b43',
  dirtDark: '#8d5d2d',
  sand: '#e8d193',
  sandDark: '#cdb273',
  ink: '#1d2430',
  panel: 'rgba(22, 30, 42, 0.82)',
  panelLight: 'rgba(255, 255, 255, 0.12)',
  gold: '#ffc63d',
  good: '#42d17a',
};

// Each driver is a distinct colour + number + helmet colour so karts read apart at a glance.
export const ROSTER = [
  { id: 0, name: 'You', driver: 'Ace', number: 7, color: '#ff9a2e', accent: '#fff6e8', helmet: '#ffffff', visor: '#2c5fa8', isPlayer: true, ai: { skill: 0.97, lineOffset: 0, lookahead: 118, aggression: 0.9 } },
  { id: 1, name: 'Mint', driver: 'Pip', number: 12, color: '#20c7a4', accent: '#e9fff9', helmet: '#f5fff9', visor: '#0c6a5a', ai: { skill: 0.9, lineOffset: 10, lookahead: 108, aggression: 0.7 } },
  { id: 2, name: 'Cobalt', driver: 'Bolt', number: 23, color: '#2f6fed', accent: '#e8f0ff', helmet: '#ffffff', visor: '#173a8a', ai: { skill: 0.94, lineOffset: -10, lookahead: 115, aggression: 0.85 } },
  { id: 3, name: 'Cherry', driver: 'Rosa', number: 4, color: '#e23b53', accent: '#ffe9ec', helmet: '#fff3f3', visor: '#7d1826', ai: { skill: 0.88, lineOffset: 12, lookahead: 102, aggression: 0.6 } },
  { id: 4, name: 'Lime', driver: 'Zest', number: 15, color: '#7ac943', accent: '#f3ffe8', helmet: '#ffffff', visor: '#356d17', ai: { skill: 0.92, lineOffset: -12, lookahead: 110, aggression: 0.75 } },
  { id: 5, name: 'Grape', driver: 'Vee', number: 31, color: '#8b4fda', accent: '#f2e9ff', helmet: '#f8f2ff', visor: '#3f1c7a', ai: { skill: 0.86, lineOffset: 8, lookahead: 100, aggression: 0.55 } },
  { id: 6, name: 'Sunny', driver: 'Jay', number: 9, color: '#ffd23f', accent: '#fffbe6', helmet: '#ffffff', visor: '#7a5d05', ai: { skill: 0.91, lineOffset: -8, lookahead: 106, aggression: 0.65 } },
  { id: 7, name: 'Bubblegum', driver: 'Mia', number: 66, color: '#ff5fa2', accent: '#ffe9f3', helmet: '#fff0f7', visor: '#7a1244', ai: { skill: 0.84, lineOffset: 10, lookahead: 98, aggression: 0.5 } },
];

export const AI_LINES = [-12, -6, 0, 6, 12];

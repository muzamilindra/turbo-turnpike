// The four staged screenshot scenes (and the title-screen diorama), each built deterministically
// from the fixed seed so a screenshot URL always paints the exact same settled frame.

import { ITEM_BOX_ROWS, LAPS, OIL_LIFETIME, OIL_RADIUS } from './config.js';
import { computeRanks, createRace } from './race.js';
import { pointAtDistance, surfaceAt, TRACK } from './track.js';

function findCornerProgress(minP, maxP) {
  let bestP = minP;
  let bestCurve = -1;
  const count = TRACK.pts.length;
  for (let i = 0; i < count; i++) {
    const p = TRACK.cum[i] / TRACK.length;
    if (p < minP || p > maxP) continue;
    const c = Math.abs(TRACK.curvature[i]);
    if (c > bestCurve) {
      bestCurve = c;
      bestP = p;
    }
  }
  return bestP;
}

function placeKart(kart, progress, lateral, speed = 0, angleOffset = 0) {
  const p = pointAtDistance(progress * TRACK.length, lateral);
  kart.x = p.x;
  kart.y = p.y;
  kart.angle = p.angle + angleOffset;
  kart.vx = Math.cos(p.angle) * speed;
  kart.vy = Math.sin(p.angle) * speed;
  kart.progress = p.progress;
  kart.prevProgress = p.progress;
  kart.surface = surfaceAt(p.x, p.y);
  kart.drift.active = false;
  kart.drift.charge = 0;
  kart.spinTimer = 0;
  kart.boostTimer = 0;
  kart.boostKind = '';
  kart.item = null;
  kart.itemFresh = 0;
}

function setupGrid(race) {
  race.state = 'countdown';
  race.countdown = 2.35;
  race.clock = 0;
  race.goFlash = 0;
  race.finishAnim = 0;
  race.slicks = [];
  race.bolts = [];
  for (const box of race.boxes) {
    box.active = true;
    box.burst = 0;
    box.respawn = 0;
  }
  computeRanks(race);
}

function setupDrift(race) {
  race.state = 'racing';
  race.countdown = 0;
  race.goFlash = 0;
  race.clock = 64.2;
  race.finishAnim = 0;
  race.slicks = [];
  race.bolts = [];
  const p = findCornerProgress(0.14, 0.33);
  const idx = Math.max(0, Math.min(TRACK.pts.length - 1, Math.round(p * TRACK.pts.length)));
  const curve = TRACK.curvature[idx] || 0;
  const dir = Math.sign(curve) || -1;
  const player = race.player;

  // Player mid-drift, angled into the corner with sparks and a partly filled charge.
  placeKart(player, p, -16, 290);
  player.angle += dir * 0.4;
  player.lap = 2;
  player.completedLaps = 1;
  player.drift = { active: true, dir, charge: 0.58, timer: 1.1 };
  player.item = 'rocket';
  player.itemFresh = 0.7;
  player.boostTimer = 0;
  player.boostKind = '';

  // One rival well ahead with big boost flames.
  const ahead = race.karts[2];
  placeKart(ahead, p + 0.075, -24, 328);
  ahead.lap = 2;
  ahead.completedLaps = 1;
  ahead.boostTimer = 0.9;
  ahead.boostKind = 'orange';
  ahead.item = null;

  const others = race.karts.filter((k) => k !== player && k !== ahead);
  const offsets = [-0.028, -0.052, -0.078, -0.104, -0.13, -0.156];
  const lats = [24, -30, 8, -20, 30, -6];
  others.forEach((k, i) => {
    placeKart(k, p + offsets[i], lats[i], 276 + (i % 3) * 8);
    k.lap = 2;
    k.completedLaps = 1;
  });
  // A couple of karts hold items for visual variety.
  others[0].item = 'bolt';
  others[0].itemFresh = 0.4;
  others[1].item = 'oil';
  others[1].itemFresh = 0.4;
  computeRanks(race);
}

function setupItems(race) {
  race.state = 'racing';
  race.countdown = 0;
  race.goFlash = 0;
  race.clock = 9.8;
  race.finishAnim = 0;
  race.slicks = [];
  race.bolts = [];
  for (const box of race.boxes) {
    box.active = true;
    box.burst = 0;
    box.respawn = 0;
  }
  const rowP = ITEM_BOX_ROWS[0];
  const p = rowP + 0.015;
  const player = race.player;
  placeKart(player, p, -14, 250);
  player.lap = 1;
  player.completedLaps = 0;
  player.checkpoints = 0;
  player.item = 'oil';
  player.itemFresh = 1.15;

  // Burst the box the player just clipped on the left of the row.
  const burstBox = race.boxes[0];
  burstBox.active = false;
  burstBox.respawn = 3.9;
  burstBox.burst = 0.25;

  // Two rivals ahead and two close behind in distinct colours.
  const ahead1 = race.karts[2];
  const ahead2 = race.karts[4];
  placeKart(ahead1, p + 0.026, -26, 262);
  placeKart(ahead2, p + 0.048, -8, 268);
  const behind1 = race.karts[1];
  const behind2 = race.karts[3];
  placeKart(behind1, p - 0.028, 18, 258);
  placeKart(behind2, p - 0.04, -24, 255);
  const rest = race.karts.filter((k) => ![player, ahead1, ahead2, behind1, behind2].includes(k));
  placeKart(rest[0], p - 0.06, 4, 250);
  placeKart(rest[1], p - 0.085, -16, 248);
  placeKart(rest[2], p - 0.11, 22, 245);
  for (const k of race.karts) {
    k.lap = 1;
    k.completedLaps = 0;
  }
  // Oil slick on the track as a preview of the held item.
  const slickP = pointAtDistance((p + 0.028) * TRACK.length, 24);
  race.slicks.push({
    x: slickP.x, y: slickP.y, ownerId: player.id, age: 2, life: OIL_LIFETIME - 2,
    radius: OIL_RADIUS, wobble: 0.6, triggeredBy: -1,
  });
  computeRanks(race);
}

function setupFinish(race) {
  race.state = 'finished';
  race.countdown = 0;
  race.goFlash = 0;
  race.clock = 78.4;
  race.finishAnim = 1.15;
  race.slicks = [];
  race.bolts = [];
  const player = race.player;
  placeKart(player, 0.014, -4, 280);
  player.lap = LAPS;
  player.completedLaps = LAPS;
  player.checkpoints = 0;
  player.finished = true;
  player.finishTime = 78.4;
  player.item = null;
  player.itemFresh = 0;
  const rivals = race.karts.filter((k) => k !== player);
  const behind = [
    [0.975, 20], [0.962, -22], [0.949, 6], [0.93, -14], [0.915, 24], [0.9, -4], [0.885, 16],
  ];
  rivals.forEach((k, i) => {
    placeKart(k, behind[i][0], behind[i][1], 260);
    k.lap = LAPS;
    k.completedLaps = LAPS - 1;
    k.finished = false;
    k.finishTime = null;
  });
  computeRanks(race);
  player.rank = 1;
  const scores = [78.4, 79.1, 80.3, 81.0];
  const top = [player, rivals[0], rivals[1], rivals[2]];
  top.forEach((k, i) => {
    k.rank = i + 1;
    k.finished = true;
    k.finishTime = scores[i];
  });
  race.finishStandings = top.map((k, i) => ({
    id: k.id, name: k.name, number: k.number, color: k.color,
    isPlayer: k.isPlayer, finished: true, finishTime: scores[i], rank: i + 1,
  }));
  race.finishOrder = top.slice();
}

const BUILDERS = { grid: setupGrid, drift: setupDrift, items: setupItems, finish: setupFinish };

export function stageShot(name, seed = 7) {
  const race = createRace(seed);
  const builder = BUILDERS[name] ?? setupGrid;
  builder(race);
  race.shotName = name;
  race.shotTime = name === 'grid' ? 0.6 : name === 'drift' ? 1.4 : name === 'items' ? 0.95 : 1.6;
  return race;
}

export function stageTitleScene(seed = 7) {
  const race = createRace(seed);
  setupDrift(race);
  race.shotName = 'title';
  race.shotTime = 1.2;
  return race;
}

export const SHOT_NAMES = Object.keys(BUILDERS);

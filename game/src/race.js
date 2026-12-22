// One race: countdown lights, fixed-step simulation, checkpoints and lap counting, positions,
// race clock, crossing the finish line, and the final result standings.

import { LAPS, STEP } from './config.js';
import { createRandom } from './math.js';
import { controlsForKart } from './ai.js';
import { createField, resolveKartContacts, updateKart } from './kart.js';
import { createItemBoxes, updateBolts, updateItemBoxes, updateSlicks, useItem } from './items.js';
import { nearestSample, SHORTCUT, TRACK } from './track.js';

const CHECKPOINTS = [0.2, 0.4, 0.6, 0.8];

export function formatTime(seconds) {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe * 10) % 10);
  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function createRace(seed) {
  const random = createRandom(seed);
  const karts = createField();
  const race = {
    seed,
    random,
    karts,
    player: karts.find((k) => k.isPlayer) ?? karts[0],
    boxes: createItemBoxes(),
    slicks: [],
    bolts: [],
    state: 'countdown',
    countdown: 3.2,
    goFlash: 0,
    clock: 0,
    finishAnim: 0,
    finishOrder: [],
    finishStandings: null,
    events: [],
    shortcutPlan: karts.map(() => random()),
    shortcutPointA: { x: SHORTCUT.ax, y: SHORTCUT.ay },
    shortcutPointB: { x: SHORTCUT.bx, y: SHORTCUT.by },
    totalLength: TRACK.length,
  };
  computeRanks(race);
  return race;
}

export function computeRanks(race) {
  const sorted = race.karts.slice().sort((a, b) => {
    if (a.finished && b.finished) return (a.finishTime ?? 0) - (b.finishTime ?? 0);
    if (a.finished) return -1;
    if (b.finished) return 1;
    const pa = a.lap + a.progress;
    const pb = b.lap + b.progress;
    if (pb !== pa) return pb - pa;
    return a.id - b.id;
  });
  sorted.forEach((kart, i) => {
    kart.rank = i + 1;
  });
  race.sorted = sorted;
  return sorted;
}

function updateProgress(kart, race, events) {
  const near = nearestSample(kart.x, kart.y);
  const cur = TRACK.cum[near.index] / TRACK.length;
  const prev = kart.prevProgress;
  kart.progress = cur;
  while (kart.checkpoints < CHECKPOINTS.length && cur >= CHECKPOINTS[kart.checkpoints]) {
    kart.checkpoints += 1;
  }
  if (prev > 0.7 && cur < 0.3) {
    if (kart.checkpoints >= CHECKPOINTS.length) {
      kart.completedLaps += 1;
      kart.checkpoints = 0;
      if (kart.completedLaps >= LAPS) {
        if (!kart.finished) {
          kart.finished = true;
          kart.lap = LAPS;
          kart.finishTime = race.clock;
          race.finishOrder.push(kart);
          events.push({ type: 'kartFinish', kart });
        }
      } else {
        kart.lap = kart.completedLaps + 1;
        events.push({ type: 'lap', kart, lap: kart.lap });
      }
    } else {
      kart.checkpoints = 0;
    }
  } else if (prev < 0.3 && cur > 0.7) {
    // Going backwards over the line does not count.
    kart.checkpoints = 0;
  }
  kart.prevProgress = cur;
}

function applyKartPhysics(race, kart, controls, dt, events) {
  if (controls.itemUse) useItem(kart, race, events);
  updateKart(kart, controls, dt, events);
  if (!kart.finished) updateProgress(kart, race, events);
}

export function stepRace(race, playerControls, dt = STEP) {
  const events = [];
  if (race.state === 'finished') {
    race.finishAnim += dt;
    return events;
  }
  if (race.state === 'countdown') {
    race.countdown -= dt;
    if (race.countdown <= 0) {
      race.countdown = 0;
      race.state = 'racing';
      race.goFlash = 0.95;
      events.push({ type: 'go' });
    }
    computeRanks(race);
    return events;
  }

  race.clock += dt;
  if (race.goFlash > 0) race.goFlash = Math.max(0, race.goFlash - dt);

  for (const kart of race.karts) {
    if (kart.finished) {
      continue;
    }
    const controls = kart.isPlayer ? playerControls : controlsForKart(kart, race, dt);
    applyKartPhysics(race, kart, controls, dt, events);
  }
  resolveKartContacts(race.karts);
  updateItemBoxes(race, dt, events);
  updateSlicks(race, dt, events);
  updateBolts(race, dt, events);
  computeRanks(race);

  if (race.player.finished) {
    race.state = 'finished';
    race.finishAnim = 0;
    race.finishStandings = race.sorted.map((k) => ({
      id: k.id,
      name: k.name,
      number: k.number,
      color: k.color,
      isPlayer: k.isPlayer,
      finished: k.finished,
      finishTime: k.finishTime,
      rank: k.rank,
    }));
    events.push({ type: 'raceFinished', race });
  }
  return events;
}

export function beginRacingNow(race) {
  race.state = 'racing';
  race.countdown = 0;
  race.goFlash = 0.95;
  race.clock = 0;
}

export function standingGap(race, kart) {
  if (kart.finished && kart.finishTime != null) return null;
  const leader = race.sorted?.[0] ?? kart;
  const lead = (leader.finished ? LAPS : leader.lap) + leader.progress;
  const me = kart.lap + kart.progress;
  return Math.max(0, (lead - me)) * (TRACK.length / 318);
}

export function checkpointFractions() {
  return CHECKPOINTS.slice();
}

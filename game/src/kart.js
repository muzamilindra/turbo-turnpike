// Kart state and arcade physics: acceleration, steering, grip, drift with a mini-turbo charge,
// boost, spin-outs with one-hit protection, surface slowdowns and grid placement.

import { HALF_WIDTH, LAPS, PHYSICS, ROSTER } from './config.js';
import { buildGridSlots, surfaceAt, surfaceSpeedFactor } from './track.js';
import { clamp, distance, wrapAngle } from './math.js';

export function createKart(spec, gridSlot) {
  const kart = {
    id: spec.id,
    roster: spec,
    name: spec.name,
    driver: spec.driver,
    number: spec.number,
    color: spec.color,
    accent: spec.accent,
    helmet: spec.helmet,
    visor: spec.visor,
    isPlayer: !!spec.isPlayer,
    ai: { ...spec.ai },
    x: 0, y: 0, angle: 0,
    vx: 0, vy: 0,
    surface: 'asphalt',
    lap: 1,
    completedLaps: 0,
    checkpoints: 0,
    prevProgress: 0,
    progress: 0,
    rank: 1,
    finished: false,
    finishTime: null,
    drift: { active: false, dir: 0, charge: 0, timer: 0 },
    boostTimer: 0,
    boostKind: '',
    spinTimer: 0,
    spinDir: 1,
    spinCount: 0,
    invuln: 0,
    item: null,
    itemFresh: 0,
    itemUseDelay: 0.6 + (spec.ai?.aggression ?? 0.5) * 0.8,
    aiDriftCooldown: 0,
    bumpTimer: 0,
    wheelSpin: 0,
    offroadTrail: 0,
    shielded: 0,
  };
  placeOnGrid(kart, gridSlot);
  return kart;
}

export function placeOnGrid(kart, gridSlot) {
  const slots = buildGridSlots();
  const slot = slots[clamp(gridSlot, 0, slots.length - 1)];
  kart.x = slot.x;
  kart.y = slot.y;
  kart.angle = slot.angle;
  kart.vx = 0;
  kart.vy = 0;
  kart.progress = slot.progress;
  kart.prevProgress = slot.progress;
  kart.lap = 1;
  kart.completedLaps = 0;
  kart.checkpoints = 0;
  kart.finished = false;
  kart.finishTime = null;
  kart.drift = { active: false, dir: 0, charge: 0, timer: 0 };
  kart.boostTimer = 0;
  kart.boostKind = '';
  kart.spinTimer = 0;
  kart.invuln = 0;
  kart.item = null;
  kart.itemFresh = 0;
  kart.surface = surfaceAt(kart.x, kart.y);
}

export function speedOf(kart) {
  return Math.hypot(kart.vx, kart.vy);
}

export function speedKmh(kart) {
  return Math.round(speedOf(kart) * PHYSICS.kmhFactor);
}

export function boostKart(kart, time, kind = 'rocket') {
  kart.boostTimer = Math.max(kart.boostTimer, time);
  kart.boostKind = kind;
}

export function cancelDrift(kart) {
  kart.drift.active = false;
  kart.drift.charge = 0;
  kart.drift.dir = 0;
}

/** Start a spin-out. Ignores the hit while already spinning or briefly invulnerable, so a
 * kart spins exactly once per hit. Returns true when the spin actually started. */
export function spinKart(kart, events) {
  if (kart.finished) return false;
  if (kart.spinTimer > 0 || kart.invuln > 0) return false;
  kart.spinTimer = PHYSICS.spinTime;
  kart.invuln = PHYSICS.spinTime + PHYSICS.spinInvuln;
  kart.spinDir = kart.id % 2 === 0 ? 1 : -1;
  kart.spinCount += 1;
  kart.vx *= 0.22;
  kart.vy *= 0.22;
  cancelDrift(kart);
  if (events) events.push({ type: 'spin', kart });
  return true;
}

export function finishDrift(kart, events, giveBoost = true) {
  const drift = kart.drift;
  if (!drift.active) return;
  const charge = drift.charge;
  drift.active = false;
  drift.dir = 0;
  drift.charge = 0;
  if (!giveBoost || charge < PHYSICS.driftChargeMin) return;
  const span = clamp(charge, 0, 1);
  const time = PHYSICS.miniTurboMinTime + span * (PHYSICS.miniTurboMaxTime - PHYSICS.miniTurboMinTime);
  const kind = charge >= PHYSICS.miniTurboOrange ? 'orange' : 'blue';
  boostKart(kart, time, kind);
  if (events) events.push({ type: 'miniTurbo', kart, kind });
}

function stepKartTimers(kart, dt) {
  if (kart.invuln > 0) kart.invuln = Math.max(0, kart.invuln - dt);
  if (kart.boosterFlash > 0) kart.boosterFlash -= dt;
  if (kart.itemFresh > 0) kart.itemFresh = Math.max(0, kart.itemFresh - dt);
  if (kart.aiDriftCooldown > 0) kart.aiDriftCooldown = Math.max(0, kart.aiDriftCooldown - dt);
  if (kart.bumpTimer > 0) kart.bumpTimer = Math.max(0, kart.bumpTimer - dt);
  if (kart.boostTimer > 0) {
    kart.boostTimer -= dt;
    if (kart.boostTimer <= 0) {
      kart.boostTimer = 0;
      kart.boostKind = '';
    }
  }
}

export function updateKart(kart, controls, dt, events) {
  stepKartTimers(kart, dt);
  const p = PHYSICS;

  // A spinning kart rotates on the spot, loses most speed and takes no steering.
  if (kart.spinTimer > 0) {
    kart.spinTimer -= dt;
    kart.angle += kart.spinDir * 15 * dt;
    const damp = Math.pow(0.93, dt * 60);
    kart.vx *= damp;
    kart.vy *= damp;
    kart.x += kart.vx * dt;
    kart.y += kart.vy * dt;
    kart.speed = Math.hypot(kart.vx, kart.vy);
    if (kart.spinTimer <= 0) {
      kart.spinTimer = 0;
      if (events) events.push({ type: 'spinEnd', kart });
    }
    return;
  }

  const steer = clamp(controls.steer ?? 0, -1, 1);
  const throttle = clamp(controls.throttle ?? 0, 0, 1);
  const brake = clamp(controls.brake ?? 0, 0, 1);
  const driftHeld = !!controls.drift;
  const speed = Math.hypot(kart.vx, kart.vy);
  const forwardSpeed = kart.vx * Math.cos(kart.angle) + kart.vy * Math.sin(kart.angle);

  // ---- Drift state machine --------------------------------------------------------------
  let turning = 0;
  if (kart.drift.active) {
    if (!driftHeld || speed < 85) {
      finishDrift(kart, events, true);
    } else {
      kart.drift.timer += dt;
      kart.drift.charge = clamp(kart.drift.charge + p.driftChargeRate * dt, 0, 1);
      // Faster, tighter rotation while drifting; steering nudges the rotation a little.
      const tighten = 0.72 + 0.28 * clamp(steer * kart.drift.dir, 0, 1);
      turning = kart.drift.dir * p.driftTurnRate * tighten;
      kart.wheelSpin += dt * 18;
    }
  } else {
    if (driftHeld && Math.abs(steer) > 0.3 && speed > p.driftMinSpeed && kart.surface === 'asphalt') {
      kart.drift.active = true;
      kart.drift.dir = Math.sign(steer);
      kart.drift.charge = 0;
      kart.drift.timer = 0;
      if (events) events.push({ type: 'driftStart', kart });
    } else {
      const steerFactor = clamp(speed / 55, 0, 1);
      turning = steer * p.turnRate * steerFactor * (forwardSpeed < -5 ? -1 : 1);
      if (throttle < 0.1 && speed < 20) turning *= 0.4;
    }
  }
  kart.angle = wrapAngle(kart.angle + turning * dt);

  // ---- Longitudinal + lateral velocity ------------------------------------------------
  const fx = Math.cos(kart.angle);
  const fy = Math.sin(kart.angle);
  const rx = -fy;
  const ry = fx;
  let vF = kart.vx * fx + kart.vy * fy;
  let vR = kart.vx * rx + kart.vy * ry;

  const sf = surfaceSpeedFactor(kart.surface);
  const boosting = kart.boostTimer > 0;
  let maxSpeed = p.topSpeed * sf.speed * (boosting ? p.boostSpeedMul : 1);
  if (kart.drift.active) maxSpeed *= 0.97;

  if (throttle > 0) {
    const accel = p.accel * sf.accel + (boosting ? p.boostAccel : 0);
    if (vF < maxSpeed) vF = Math.min(maxSpeed, vF + accel * throttle * dt);
    vF *= 1 - p.throttleDrag * dt;
  }
  if (brake > 0) {
    if (vF > 2) vF -= p.brake * brake * dt;
    else if (vF > -p.reverseSpeed) vF -= p.accel * 0.65 * brake * dt;
  }
  if (throttle === 0 && brake === 0) {
    vF *= Math.max(0, 1 - p.coastDrag * dt);
  }
  if (vF > maxSpeed) vF = Math.max(maxSpeed, vF - 520 * dt);
  if (vF < -p.reverseSpeed) vF = -p.reverseSpeed;

  const grip = kart.drift.active ? p.gripDrift : p.gripNormal;
  vR *= Math.pow(grip, dt * 60);
  if (kart.surface !== 'asphalt') vR *= Math.pow(0.8, dt * 60);

  kart.vx = fx * vF + rx * vR;
  kart.vy = fy * vF + ry * vR;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;

  // Soft world bounds keep everything inside the framed country scene.
  kart.x = clamp(kart.x, -590, 590);
  kart.y = clamp(kart.y, -400, 420);

  kart.surface = surfaceAt(kart.x, kart.y);
  kart.speed = Math.hypot(kart.vx, kart.vy);
  if (kart.surface === 'sand' || kart.surface === 'grass' || kart.surface === 'dirt') {
    kart.bumpTimer += dt * (kart.surface === 'dirt' ? 16 : 8);
    kart.offroadTrail += dt;
  } else {
    kart.offroadTrail = Math.max(0, kart.offroadTrail - dt);
  }
  kart.wheelSpin += dt * kart.speed * 0.05;
}

/** Gentle kart-to-kart separation so eight racers can rub shoulders without overlapping. */
export function resolveKartContacts(karts) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i];
      const b = karts[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const minD = 27;
      if (d > 0.001 && d < minD) {
        const push = (minD - d) * 0.5;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          const impulse = rel * 0.4;
          a.vx += nx * impulse;
          a.vy += ny * impulse;
          b.vx -= nx * impulse;
          b.vy -= ny * impulse;
        }
      }
    }
  }
}

export function createField() {
  const playerSlot = 4;
  const rivalSlots = [0, 1, 2, 3, 5, 6, 7];
  let ri = 0;
  return ROSTER.map((spec) => {
    const slot = spec.isPlayer ? playerSlot : rivalSlots[ri++];
    return createKart(spec, slot);
  });
}

export { HALF_WIDTH, LAPS, distance };

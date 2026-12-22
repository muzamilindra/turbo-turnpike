// Rival drivers: follow a personal racing line with lookahead steering, brake for corners,
// drift on sharp turns, dodge oil slicks, take the dirt shortcut when it suits them, and use
// rockets, oil slicks and rubber bolts with personality-based timing.

import { PHYSICS } from './config.js';
import { angleDiff, clamp, distance } from './math.js';
import { racingPointAhead, TRACK } from './track.js';

function aiState(kart) {
  if (!kart.aiState) {
    kart.aiState = {
      itemTimer: 0,
      driftHold: 0,
      shortcutCooldown: 0,
      wobblePhase: kart.id * 1.73 + 0.4,
      stuckTimer: 0,
    };
  }
  return kart.aiState;
}

function nearbyHazard(kart, race) {
  let steerAvoid = 0;
  const fx = Math.cos(kart.angle);
  const fy = Math.sin(kart.angle);
  const rx = -fy;
  const ry = fx;
  for (const slick of race.slicks) {
    const dx = slick.x - kart.x;
    const dy = slick.y - kart.y;
    const ahead = dx * fx + dy * fy;
    const side = dx * rx + dy * ry;
    if (ahead > -5 && ahead < 130 && Math.abs(side) < 54) {
      steerAvoid += side >= 0 ? -0.85 : 0.85;
    }
  }
  for (const bolt of race.bolts) {
    const dx = bolt.x - kart.x;
    const dy = bolt.y - kart.y;
    const ahead = dx * fx + dy * fy;
    const side = dx * rx + dy * ry;
    if (ahead > -10 && ahead < 150 && Math.abs(side) < 46) {
      steerAvoid += side >= 0 ? -0.55 : 0.55;
    }
  }
  return clamp(steerAvoid, -1, 1);
}

export function controlsForKart(kart, race, dt) {
  const neutral = { steer: 0, throttle: 0, brake: 0, drift: false, itemUse: false };
  if (race.state !== 'racing' || kart.finished) return neutral;
  const st = aiState(kart);
  if (st.driftHold > 0) st.driftHold = Math.max(0, st.driftHold - dt);
  if (st.shortcutCooldown > 0) st.shortcutCooldown -= dt;

  const ai = kart.ai;
  const skill = ai.skill;
  const speed = Math.hypot(kart.vx, kart.vy);
  const lookahead = ai.lookahead + clamp(speed * 0.16, 0, 52);
  const wobble = Math.sin(race.clock * 0.6 + st.wobblePhase) * 5;
  let lateral = ai.lineOffset + wobble;

  // Occasional shortcut: the bold, skilled drivers cut the hairpin dirt lane.
  let useShortcut = false;
  if (skill > 0.9 && st.shortcutCooldown <= 0 && kart.progress > 0.52 && kart.progress < 0.59 && kart.surface === 'asphalt') {
    const r = race.shortcutPlan[kart.id] ?? 0;
    if (r > 0.5 || race.clock < 33) useShortcut = true;
  }

  let target;
  if (useShortcut) {
    // Aim at the dirt lane's far end.
    const a = race.shortcutPointA;
    const b = race.shortcutPointB;
    const onEntry = kart.progress < 0.555 || distance(kart.x, kart.y, a.x, a.y) < 120;
    target = onEntry ? a : b;
  } else {
    target = racingPointAhead(kart.progress, lookahead, lateral);
  }

  const desired = Math.atan2(target.y - kart.y, target.x - kart.x);
  let diff = angleDiff(kart.angle, desired);
  let steer = clamp(diff * 2.3, -1, 1);
  steer = clamp(steer + nearbyHazard(kart, race), -1, 1);

  // Brake for upcoming curvature on the centerline.
  const scanIdx = (TRACK.pts.length + Math.round((kart.progress * TRACK.length + speed * 0.35) / (TRACK.length / TRACK.pts.length))) % TRACK.pts.length;
  const curveNow = Math.abs(TRACK.curvature[scanIdx] || 0);
  const curveHere = Math.abs(TRACK.curvature[Math.floor(kart.progress * TRACK.pts.length) % TRACK.pts.length] || 0);
  const curv = Math.max(curveNow, curveHere * 0.85);
  const slowFactor = clamp(curv * 0.26, 0, 0.32);
  let targetSpeed = PHYSICS.topSpeed * skill * (1 - slowFactor);

  // Keep the pack close with gentle rubber-banding around the player.
  const player = race.player;
  if (player && !kart.isPlayer && !player.finished) {
    const gap = kart.lap * 1 + kart.progress - (player.lap + player.progress);
    if (gap < -0.015) targetSpeed *= 1.045;
    else if (gap > 0.05) targetSpeed *= 0.965;
  }
  if (kart.surface === 'dirt') targetSpeed *= 0.9;
  if (useShortcut) targetSpeed = Math.max(targetSpeed, PHYSICS.topSpeed * 0.78);

  let throttle = 1;
  let brake = 0;
  if (speed > targetSpeed * 1.03) {
    throttle = 0;
    if (speed > targetSpeed * 1.13) brake = 0.65;
  }
  if (Math.abs(diff) > 1.1 && speed > 170) {
    throttle = 0.45;
    brake = 0.25;
  }

  // Drift through tighter bends, hold it while charge builds, then release for the mini-turbo.
  let drift = false;
  if (kart.drift.active) {
    drift = true;
    steer = kart.drift.dir * 1;
  } else if (
    Math.abs(diff) > 0.3 && speed > PHYSICS.driftMinSpeed && kart.surface === 'asphalt' &&
    st.driftHold <= 0 && skill > 0.76 && Math.abs(steer) > 0.45
  ) {
    drift = true;
    st.driftHold = 0.55;
  }

  // Stuck recovery: turn hard and reverse briefly if the kart pins itself off-road.
  if (speed < 28 && race.state === 'racing' && race.clock > 1) {
    st.stuckTimer += dt;
  } else if (st.stuckTimer > 0) {
    st.stuckTimer = Math.max(0, st.stuckTimer - dt * 2);
  }
  if (st.stuckTimer > 1.1) {
    throttle = 0;
    brake = 1;
    steer = (kart.id % 2 === 0 ? 1 : -1);
    if (st.stuckTimer > 2.2) st.stuckTimer = 0;
  }

  // Item timing: rockets on straights, oil when someone is close behind, bolts when a rival is ahead.
  let itemUse = false;
  if (kart.item) {
    st.itemTimer += dt;
    const delay = kart.itemUseDelay;
    if (st.itemTimer > delay) {
      if (kart.item === 'rocket') {
        itemUse = curveNow < 0.55 || speed < 150;
      } else if (kart.item === 'oil') {
        let chasing = false;
        const behindDist = kart.progress - 0.02;
        for (const other of race.karts) {
          if (other.id === kart.id || other.finished) continue;
          const d = other.lap + other.progress - (kart.lap + kart.progress);
          if (d < 0 && d > -0.035) chasing = true;
        }
        itemUse = chasing || st.itemTimer > delay + 2.5 || behindDist < 0;
      } else if (kart.item === 'bolt') {
        const ahead = race.karts.find((k) => k.rank === kart.rank - 1);
        itemUse = !!ahead && distance(kart.x, kart.y, ahead.x, ahead.y) > 35;
      }
    }
  } else {
    st.itemTimer = 0;
  }

  return { steer, throttle, brake, drift, itemUse };
}

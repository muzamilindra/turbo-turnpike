// Item boxes, the single-slot inventory, and the three items: Rocket (speed boost), Oil Slick
// (dropped hazard that spins one kart once) and Rubber Bolt (homing shot at the kart ahead).

import {
  BOLT_HIT_RADIUS, BOLT_LIFETIME, BOLT_SPEED, BOLT_TURN_RATE, ITEM_BOX_RADIUS, ITEM_BOX_RESPAWN,
  ITEM_NAMES, OIL_ARM_DELAY, OIL_LIFETIME, OIL_RADIUS, PHYSICS,
} from './config.js';
import { angleDiff, clamp, distance, wrapAngle } from './math.js';
import { boostKart, spinKart } from './kart.js';
import { buildItemBoxSpots, TRACK } from './track.js';

export function createItemBoxes() {
  return buildItemBoxSpots().map((spot, i) => ({
    id: i,
    x: spot.x,
    y: spot.y,
    homeX: spot.x,
    homeY: spot.y,
    active: true,
    respawn: 0,
    spin: i * 0.7,
    bob: 0,
    burst: 0,
    burstSeed: i * 13.7 + 1.3,
  }));
}

/** Weighted roll that favors comeback items for karts running further back. */
function rollItem(rank, total, random) {
  const behind = clamp((rank - 1) / Math.max(1, total - 1), 0, 1);
  const rocketW = 0.3 + behind * 0.22;
  const oilW = 0.42 - behind * 0.22;
  const boltW = 0.28 + behind * 0.12;
  const sum = rocketW + oilW + boltW;
  let roll = random() * sum;
  if (roll < rocketW) return 'rocket';
  roll -= rocketW;
  if (roll < oilW) return 'oil';
  return 'bolt';
}

export function grantItem(kart, race) {
  kart.item = rollItem(kart.rank, race.karts.length, race.random);
  kart.itemFresh = 1.2;
  return kart.item;
}

export function updateItemBoxes(race, dt, events) {
  for (const box of race.boxes) {
    box.spin += dt * 2.4;
    box.bob += dt * 3;
    if (box.burst > 0) box.burst = Math.max(0, box.burst - dt);
    if (!box.active) {
      box.respawn -= dt;
      if (box.respawn <= 0) {
        box.active = true;
        box.respawn = 0;
        box.burst = 0;
      }
    }
  }
  for (const kart of race.karts) {
    if (kart.finished || kart.spinTimer > 0) continue;
    for (const box of race.boxes) {
      if (!box.active) continue;
      const d = distance(kart.x, kart.y, box.x, box.y);
      if (d < ITEM_BOX_RADIUS + 12) {
        box.active = false;
        box.respawn = ITEM_BOX_RESPAWN;
        box.burst = 0.5;
        events.push({ type: 'boxBreak', box, kart });
        if (!kart.item) {
          grantItem(kart, race);
          events.push({ type: 'pickup', kart, item: kart.item });
        }
      }
    }
  }
}

export function useItem(kart, race, events) {
  if (!kart.item || kart.finished || kart.spinTimer > 0) return false;
  const item = kart.item;
  kart.item = null;
  kart.itemFresh = 0;
  if (item === 'rocket') {
    boostKart(kart, PHYSICS.rocketTime, 'rocket');
    kart.boosterFlash = 0.4;
    events.push({ type: 'rocket', kart });
  } else if (item === 'oil') {
    const bx = kart.x - Math.cos(kart.angle) * 36;
    const by = kart.y - Math.sin(kart.angle) * 36;
    race.slicks.push({
      x: bx, y: by, ownerId: kart.id, age: 0, life: OIL_LIFETIME,
      radius: OIL_RADIUS, wobble: race.random() * 6.28, triggeredBy: -1,
    });
    events.push({ type: 'oilDrop', kart });
  } else if (item === 'bolt') {
    // Target the kart immediately ahead in the running order; if first, fly straight ahead.
    let target = null;
    for (const other of race.karts) {
      if (other.id === kart.id || other.finished) continue;
      if (other.rank === kart.rank - 1) target = other;
    }
    const sp = Math.max(260, Math.hypot(kart.vx, kart.vy) + 60);
    race.bolts.push({
      x: kart.x + Math.cos(kart.angle) * 30,
      y: kart.y + Math.sin(kart.angle) * 30,
      angle: kart.angle,
      vx: Math.cos(kart.angle) * sp,
      vy: Math.sin(kart.angle) * sp,
      targetId: target ? target.id : -1,
      ownerId: kart.id,
      life: BOLT_LIFETIME,
      trail: [],
    });
    events.push({ type: 'bolt', kart, target });
  }
  events.push({ type: 'itemUse', kart, item });
  return true;
}

export function updateSlicks(race, dt, events) {
  for (const slick of race.slicks) {
    slick.age += dt;
    slick.life -= dt;
    for (const kart of race.karts) {
      if (kart.finished || kart.spinTimer > 0) continue;
      if (slick.age < OIL_ARM_DELAY && kart.id === slick.ownerId) continue;
      if (distance(kart.x, kart.y, slick.x, slick.y) < slick.radius + 9) {
        if (spinKart(kart, events)) {
          slick.triggeredBy = kart.id;
          events.push({ type: 'oilHit', kart, slick });
        }
      }
    }
  }
  race.slicks = race.slicks.filter((s) => s.life > 0);
}

export function updateBolts(race, dt, events) {
  for (const bolt of race.bolts) {
    bolt.life -= dt;
    const target = bolt.targetId >= 0 ? race.karts.find((k) => k.id === bolt.targetId && !k.finished) : null;
    if (target) {
      const want = Math.atan2(target.y - bolt.y, target.x - bolt.x);
      const diff = angleDiff(bolt.angle, want);
      bolt.angle = wrapAngle(bolt.angle + clamp(diff, -BOLT_TURN_RATE * dt, BOLT_TURN_RATE * dt));
      const sp = Math.hypot(bolt.vx, bolt.vy) || BOLT_SPEED;
      bolt.vx = Math.cos(bolt.angle) * BOLT_SPEED;
      bolt.vy = Math.sin(bolt.angle) * BOLT_SPEED;
      if (sp < 1) bolt.life = 0;
    }
    bolt.x += bolt.vx * dt;
    bolt.y += bolt.vy * dt;
    bolt.trail.push({ x: bolt.x, y: bolt.y });
    if (bolt.trail.length > 8) bolt.trail.shift();
    let hit = false;
    for (const kart of race.karts) {
      if (kart.id === bolt.ownerId || kart.finished) continue;
      if (distance(kart.x, kart.y, bolt.x, bolt.y) < BOLT_HIT_RADIUS) {
        if (spinKart(kart, events)) events.push({ type: 'boltHit', kart, bolt });
        hit = true;
        break;
      }
    }
    if (hit) bolt.life = 0;
    // Drop bolts that leave the circuit or expire.
    if (Math.abs(bolt.x) > 620 || Math.abs(bolt.y) > 430) bolt.life = 0;
  }
  race.bolts = race.bolts.filter((b) => b.life > 0);
}

export function itemLabel(type) {
  return type ? ITEM_NAMES[type] ?? type : '';
}

export { TRACK };

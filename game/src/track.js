// The country circuit: a hand-authored closed centerline sampled into dense waypoints, with
// tangents, racing line, road edges, a dirt shortcut across the hairpin, a sand trap, item-box
// rows and world-to-progress helpers used by physics, AI, lap counting and the renderer.

import { HALF_WIDTH, ITEM_BOX_LATERALS, ITEM_BOX_ROWS, SHORTCUT_WIDTH, TRACK_WIDTH } from './config.js';
import { angleDiff, clamp, distance, pointSegmentDistance, wrapAngle } from './math.js';

// Clockwise-in-controls loop: bottom straight east, right sweep, top straight west, then the
// left hairpin before swinging back onto the bottom straight.
const CONTROL_POINTS = [
  [-340, 232], [-160, 238], [40, 236], [230, 232],
  [380, 205], [470, 120], [488, 10], [460, -110],
  [380, -205], [250, -246], [80, -252], [-90, -242],
  [-240, -212], [-360, -192],
  [-440, -160], [-492, -105], [-505, -35], [-478, 17], [-410, 35],
  [-320, 36], [-236, 30],
  [-160, 48], [-128, 108], [-144, 168], [-210, 208], [-280, 228],
];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
  const y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
  return { x, y };
}

function sampleCenterline(points, perSegment) {
  const out = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let k = 0; k < perSegment; k++) {
      out.push(catmull(p0, p1, p2, p3, k / perSegment));
    }
  }
  return out;
}

function rotateToStart(points, anchorX, anchorY) {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < points.length; i++) {
    const d = (points[i].x - anchorX) ** 2 + (points[i].y - anchorY) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return points.slice(best).concat(points.slice(0, best));
}

function buildGeometry() {
  let pts = sampleCenterline(CONTROL_POINTS, 10);
  pts = rotateToStart(pts, 0, 236);
  const count = pts.length;
  const cum = new Float64Array(count + 1);
  for (let i = 0; i < count; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % count];
    cum[i + 1] = cum[i] + Math.hypot(b.x - a.x, b.y - a.y);
  }
  const length = cum[count];
  const tangent = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const a = pts[(i - 1 + count) % count];
    const b = pts[(i + 1) % count];
    tangent[i] = Math.atan2(b.y - a.y, b.x - a.x);
  }
  const curvature = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const prev = tangent[(i - 1 + count) % count];
    const next = tangent[(i + 1) % count];
    const ds = Math.max(1, (cum[(i + 1) % count] - cum[i] + length) % length);
    curvature[i] = wrapAngle(next - prev) / (2 * ds) * TRACK_WIDTH * 2.2;
  }
  const racingLine = pts.map((p, i) => {
    const a = tangent[i];
    const nx = -Math.sin(a);
    const ny = Math.cos(a);
    const offset = clamp(curvature[i] * 420, -HALF_WIDTH + 20, HALF_WIDTH - 20);
    return { x: p.x + nx * offset, y: p.y + ny * offset };
  });
  const normals = pts.map((_, i) => ({ x: -Math.sin(tangent[i]), y: Math.cos(tangent[i]) }));
  return { pts, cum, length, tangent, curvature, racingLine, normals, count };
}

const geo = buildGeometry();
export const TRACK = { ...geo, width: TRACK_WIDTH, halfWidth: HALF_WIDTH };

// Find the sample nearest a world point.
export function nearestSample(x, y) {
  let best = 0;
  let bestD = Infinity;
  const pts = TRACK.pts;
  for (let i = 0; i < pts.length; i++) {
    const dx = pts[i].x - x;
    const dy = pts[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return { index: best, distance: Math.sqrt(bestD) };
}

export function progressAtPoint(x, y) {
  const { index } = nearestSample(x, y);
  return TRACK.cum[index] / TRACK.length;
}

export function sampleAtProgress(progress) {
  const p = ((progress % 1) + 1) % 1;
  const target = p * TRACK.length;
  let lo = 0;
  let hi = TRACK.count;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (TRACK.cum[mid] <= target) lo = mid;
    else hi = mid;
  }
  const idx = lo % TRACK.count;
  return {
    index: idx,
    x: TRACK.pts[idx].x,
    y: TRACK.pts[idx].y,
    angle: TRACK.tangent[idx],
    progress: p,
  };
}

/** A point on the centerline a distance `along` (world units) from the start, shifted sideways. */
export function pointAtDistance(along, lateral = 0) {
  const total = TRACK.length;
  const d = ((along % total) + total) % total;
  let lo = 0;
  let hi = TRACK.count;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (TRACK.cum[mid] <= d) lo = mid;
    else hi = mid;
  }
  const i = lo % TRACK.count;
  const j = (i + 1) % TRACK.count;
  const segLen = Math.max(1e-4, TRACK.cum[lo + 1] - TRACK.cum[lo]);
  const t = clamp((d - TRACK.cum[lo]) / segLen, 0, 1);
  const ax = TRACK.pts[i].x;
  const ay = TRACK.pts[i].y;
  const bx = TRACK.pts[j].x;
  const by = TRACK.pts[j].y;
  const cx = ax + (bx - ax) * t;
  const cy = ay + (by - ay) * t;
  const angle = TRACK.tangent[i];
  const nx = -Math.sin(angle);
  const ny = Math.cos(angle);
  return { x: cx + nx * lateral, y: cy + ny * lateral, angle, progress: d / total, index: i };
}

/** The racing line point ahead of a progress value, offset sideways for a personal line. */
export function racingPointAhead(progress, aheadDistance, lateralOffset = 0) {
  const p = pointAtDistance(progress * TRACK.length + aheadDistance, lateralOffset);
  const near = TRACK.racingLine[p.index];
  const n = TRACK.normals[p.index];
  return { x: near.x + n.x * lateralOffset, y: near.y + n.y * lateralOffset, progress: p.progress, index: p.index };
}

// The shortcut is a dirt lane cutting straight across the hairpin interior, joining two points
// of the centerline: from the top approach to the hairpin exit.
function buildShortcut() {
  const aIdx = nearestSample(-320, -194).index;
  const bIdx = nearestSample(-250, 32).index;
  const a = TRACK.pts[aIdx];
  const b = TRACK.pts[bIdx];
  return {
    ax: a.x, ay: a.y, bx: b.x, by: b.y,
    aIndex: aIdx, bIndex: bIdx,
    width: SHORTCUT_WIDTH,
    halfWidth: SHORTCUT_WIDTH / 2,
    length: distance(a.x, a.y, b.x, b.y),
  };
}
export const SHORTCUT = buildShortcut();

// Two sand traps sit outside the fast corners as forgiving runoff that still costs speed.
export const SAND_TRAPS = [
  { x: 500, y: -250, rx: 50, ry: 48 },
  { x: -520, y: -286, rx: 70, ry: 46 },
  { x: 210, y: 345, rx: 64, ry: 36 },
];

/** Returns 'asphalt' | 'dirt' | 'sand' | 'grass' from a world position. */
export function surfaceAt(x, y) {
  const near = nearestSample(x, y);
  if (near.distance <= HALF_WIDTH) return 'asphalt';
  const seg = pointSegmentDistance(x, y, SHORTCUT.ax, SHORTCUT.ay, SHORTCUT.bx, SHORTCUT.by);
  if (seg.dist <= SHORTCUT.halfWidth) return 'dirt';
  for (const trap of SAND_TRAPS) {
    const dx = (x - trap.x) / trap.rx;
    const dy = (y - trap.y) / trap.ry;
    if (dx * dx + dy * dy <= 1) return 'sand';
  }
  return 'grass';
}

export function distanceToShortcut(x, y) {
  return pointSegmentDistance(x, y, SHORTCUT.ax, SHORTCUT.ay, SHORTCUT.bx, SHORTCUT.by).dist;
}

export function isOutsideRoad(x, y) {
  return nearestSample(x, y).distance > HALF_WIDTH;
}

export function surfaceSpeedFactor(surface) {
  if (surface === 'grass') return { speed: 0.5, accel: 0.45 };
  if (surface === 'sand') return { speed: 0.34, accel: 0.28 };
  if (surface === 'dirt') return { speed: 0.7, accel: 0.65 };
  return { speed: 1, accel: 1 };
}

/** Starting grid slots (world positions), front row first, staggered left/right. */
export function buildGridSlots() {
  const slots = [];
  const behind = [150, 208, 266, 324];
  const laterals = [-27, 27];
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 2; col++) {
      const dist = TRACK.length - behind[row];
      const p = pointAtDistance(dist, laterals[col]);
      slots.push({ x: p.x, y: p.y, angle: p.angle, progress: p.progress });
    }
  }
  return slots;
}

/** The four item-box rows spaced around the circuit. */
export function buildItemBoxSpots() {
  const spots = [];
  for (const rowProgress of ITEM_BOX_ROWS) {
    for (const lateral of ITEM_BOX_LATERALS) {
      const p = pointAtDistance(rowProgress * TRACK.length, lateral);
      spots.push({ x: p.x, y: p.y, progress: rowProgress, lateral });
    }
  }
  return spots;
}

export function checkpointProgress(distanceAlong) {
  return distanceAlong / TRACK.length;
}

export function angleBetweenPoints(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}

export function trackAngleDelta(a, b) {
  return angleDiff(a, b);
}

export function trackInfo(x, y) {
  const near = nearestSample(x, y);
  return { index: near.index, dist: near.distance, progress: TRACK.cum[near.index] / TRACK.length };
}

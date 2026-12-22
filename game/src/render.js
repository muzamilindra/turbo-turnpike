// Canvas 2D world renderer: bright daytime country circuit (grass, trees, fences, sand, curbs,
// dirt shortcut, checkered start gantry), spinning item boxes, oil slicks, bolts and detailed
// top-down karts with drift sparks and boost flames. HUD lives in hud.js.

import { COLOR, HALF_WIDTH } from './config.js';
import { clamp, createRandom, shade } from './math.js';
import { distanceToShortcut, nearestSample, SAND_TRAPS, SHORTCUT, surfaceAt, TRACK } from './track.js';

export const VIEW = { sx: 1, sy: 0.74, cx: 640, cy: 368 };

export function project(x, y) {
  return { x: VIEW.cx + x * VIEW.sx, y: VIEW.cy + y * VIEW.sy };
}

const decor = buildDecor();

function buildDecor() {
  const random = createRandom(20261222);
  const trees = [];
  const bushes = [];
  const flowers = [];
  const speckles = [];
  const goodGround = (x, y, margin) => {
    if (Math.abs(x) > 600 || y < -400 || y > 410) return false;
    if (surfaceAt(x, y) !== 'grass') return false;
    if (nearestSample(x, y).distance < margin) return false;
    if (distanceToShortcut(x, y) < margin * 0.72) return false;
    return true;
  };
  let guard = 0;
  while (trees.length < 30 && guard++ < 900) {
    const x = (random() * 2 - 1) * 590;
    const y = -390 + random() * 800;
    if (!goodGround(x, y, 82)) continue;
    if (trees.some((t) => Math.hypot(t.x - x, t.y - y) < 72)) continue;
    const r = 20 + random() * 14;
    trees.push({ x, y, r, tone: random(), shape: random() });
  }
  guard = 0;
  while (bushes.length < 26 && guard++ < 900) {
    const x = (random() * 2 - 1) * 590;
    const y = -390 + random() * 800;
    if (!goodGround(x, y, 66)) continue;
    bushes.push({ x, y, r: 12 + random() * 12, tone: random() });
  }
  for (let i = 0; i < 160; i++) {
    const x = (random() * 2 - 1) * 590;
    const y = -390 + random() * 800;
    if (!goodGround(x, y, 34)) continue;
    flowers.push({ x, y, color: ['#fff5c2', '#ffd1e8', '#ffffff', '#ffe066'][i % 4], size: 2 + random() * 1.5 });
  }
  for (let i = 0; i < 420; i++) {
    const d = random() * TRACK.length;
    const lat = (random() * 2 - 1) * (HALF_WIDTH - 6);
    const p = TRACK.pts[Math.floor((d / TRACK.length) * TRACK.count) % TRACK.count];
    const a = TRACK.tangent[Math.floor((d / TRACK.length) * TRACK.count) % TRACK.count];
    speckles.push({
      x: p.x - Math.sin(a) * lat, y: p.y + Math.cos(a) * lat,
      r: 1 + random() * 1.8, dark: random() > 0.55,
    });
  }
  return { trees, bushes, flowers, speckles };
}

function drawBackground(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, 720);
  g.addColorStop(0, '#86cf62');
  g.addColorStop(0.55, '#72bd53');
  g.addColorStop(1, '#5da648');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1280, 720);
  ctx.save();
  ctx.globalAlpha = 0.16;
  for (let i = -8; i < 22; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#a5dd7e' : '#4f9a40';
    ctx.beginPath();
    const x = i * 86;
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 43, 0);
    ctx.lineTo(x + 43 - 220, 720);
    ctx.lineTo(x - 220, 720);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // Soft golden sunlight wash from the top-left.
  const sun = ctx.createRadialGradient(160, 40, 30, 160, 40, 760);
  sun.addColorStop(0, 'rgba(255,247,200,0.22)');
  sun.addColorStop(1, 'rgba(255,247,200,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, 1280, 720);
}

function ribbonPath(ctx, ctxTrack, width, offsetX = 0, offsetY = 0) {
  const pts = ctxTrack.pts;
  const nrm = ctxTrack.normals;
  const half = width / 2;
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const x = pts[i].x - nrm[i].x * half + offsetX;
    const y = pts[i].y - nrm[i].y * half + offsetY;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  for (let i = pts.length - 1; i >= 0; i--) {
    const x = pts[i].x + nrm[i].x * half + offsetX;
    const y = pts[i].y + nrm[i].y * half + offsetY;
    ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawTrack(ctx, time) {
  const pts = TRACK.pts;
  const nrm = TRACK.normals;
  const count = pts.length;
  const half = HALF_WIDTH;

  // Grass-side dirt shoulder + drop shadow gives the road a raised 2.5D lip.
  ctx.save();
  ctx.translate(0, 13);
  ribbonPath(ctx, TRACK, half * 2 + 26, 0, 0);
  ctx.fillStyle = 'rgba(28, 62, 28, 0.35)';
  ctx.fill();
  ctx.restore();
  ribbonPath(ctx, TRACK, half * 2 + 16);
  ctx.fillStyle = '#d8d2c4';
  ctx.fill();

  // Alternating red/white curb quads around both edges.
  const red = new Path2D();
  const white = new Path2D();
  const curbOut = half + 10;
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    for (const side of [-1, 1]) {
      const target = i % 2 === 0 ? red : white;
      const ax = pts[i].x + nrm[i].x * half * side;
      const ay = pts[i].y + nrm[i].y * half * side;
      const bx = pts[j].x + nrm[j].x * half * side;
      const by = pts[j].y + nrm[j].y * half * side;
      const cx = pts[j].x + nrm[j].x * curbOut * side;
      const cy = pts[j].y + nrm[j].y * curbOut * side;
      const dx = pts[i].x + nrm[i].x * curbOut * side;
      const dy = pts[i].y + nrm[i].y * curbOut * side;
      target.moveTo(ax, ay);
      target.lineTo(bx, by);
      target.lineTo(cx, cy);
      target.lineTo(dx, dy);
      target.closePath();
    }
  }
  ctx.fillStyle = COLOR.curbRed;
  ctx.fill(red);
  ctx.fillStyle = COLOR.curbWhite;
  ctx.fill(white);

  // Asphalt surface.
  ribbonPath(ctx, TRACK, half * 2);
  const asphalt = ctx.createLinearGradient(-500, -300, 500, 300);
  asphalt.addColorStop(0, '#565d68');
  asphalt.addColorStop(0.5, '#4b515b');
  asphalt.addColorStop(1, '#434952');
  ctx.fillStyle = asphalt;
  ctx.fill();

  // Subtle racing groove + speckles.
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = '#3e444d';
  ctx.lineWidth = 26;
  ribbonPath(ctx, TRACK, half * 1.25);
  ctx.stroke();
  ctx.restore();
  for (const s of decor.speckles) {
    ctx.fillStyle = s.dark ? 'rgba(20,24,30,0.16)' : 'rgba(255,255,255,0.10)';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Lane dashes down the middle.
  ctx.save();
  ctx.setLineDash([16, 26]);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255, 246, 210, 0.24)';
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
    else ctx.lineTo(pts[i].x, pts[i].y);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();

  // Crisp white edge lines.
  ctx.strokeStyle = 'rgba(248, 245, 235, 0.75)';
  ctx.lineWidth = 3;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const x = pts[i].x + nrm[i].x * (half - 3) * side;
      const y = pts[i].y + nrm[i].y * (half - 3) * side;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  }

  drawSandTraps(ctx);
  drawShortcut(ctx);

  // Checkered start/finish line across the road at progress 0.
  const start = pts[0];
  const angle = TRACK.tangent[0];
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(angle);
  const cols = 8;
  const rows = 2;
  const cellW = (half * 2 - 4) / cols;
  const cellH = 9;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f6f3ea' : '#1d232d';
      ctx.fillRect(-half + 2 + c * cellW, -rows * cellH, cellW + 0.5, cellH + 0.5);
    }
  }
  ctx.restore();
}

function drawShortcut(ctx) {
  const a = SHORTCUT;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#6f8f4a';
  ctx.lineWidth = a.width + 20;
  ctx.beginPath();
  ctx.moveTo(a.ax, a.ay);
  ctx.lineTo(a.bx, a.by);
  ctx.stroke();
  ctx.strokeStyle = '#8a5c2c';
  ctx.lineWidth = a.width + 8;
  ctx.beginPath();
  ctx.moveTo(a.ax, a.ay);
  ctx.lineTo(a.bx, a.by);
  ctx.stroke();
  ctx.strokeStyle = COLOR.dirt;
  ctx.lineWidth = a.width;
  ctx.beginPath();
  ctx.moveTo(a.ax, a.ay);
  ctx.lineTo(a.bx, a.by);
  ctx.stroke();
  // Two worn tyre tracks and a bumpy edge.
  const len = Math.hypot(a.bx - a.ax, a.by - a.ay);
  const ux = (a.bx - a.ax) / len;
  const uy = (a.by - a.ay) / len;
  const nx = -uy;
  const ny = ux;
  ctx.strokeStyle = 'rgba(105, 68, 28, 0.58)';
  ctx.lineWidth = 6;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(a.ax + nx * 13 * side, a.ay + ny * 13 * side);
    ctx.lineTo(a.bx + nx * 13 * side, a.by + ny * 13 * side);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(230, 196, 128, 0.45)';
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 14]);
  ctx.beginPath();
  ctx.moveTo(a.ax, a.ay);
  ctx.lineTo(a.bx, a.by);
  ctx.stroke();
  ctx.setLineDash([]);
  const random = createRandom(77);
  for (let i = 0; i < 46; i++) {
    const t = random();
    const lat = (random() * 2 - 1) * 25;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(230, 188, 120, 0.6)' : 'rgba(90, 58, 24, 0.5)';
    ctx.beginPath();
    ctx.ellipse(a.ax + ux * len * t + nx * lat, a.ay + uy * len * t + ny * lat, 2.6, 1.7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Orange arrow boards at both ends point along the dirt lane.
  for (const [px, py, sign] of [[a.ax, a.ay, 1], [a.bx, a.by, -1]]) {
    const ox = px - ux * sign * 4 + nx * 34;
    const oy = py - uy * sign * 4 + ny * 34;
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(Math.atan2(uy, ux) + (sign > 0 ? 0 : Math.PI));
    ctx.fillStyle = '#ff9a2e';
    ctx.strokeStyle = '#3d2404';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(-6, -8);
    ctx.lineTo(-6, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawSandTraps(ctx) {
  for (const trap of SAND_TRAPS) {
    const g = ctx.createRadialGradient(trap.x - trap.rx * 0.2, trap.y - trap.ry * 0.2, 5, trap.x, trap.y, Math.max(trap.rx, trap.ry));
    g.addColorStop(0, '#f3dfa8');
    g.addColorStop(1, '#d6b97a');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(trap.x, trap.y, trap.rx, trap.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120, 95, 45, 0.5)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = '#b8975a';
    ctx.lineWidth = 2;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.ellipse(trap.x, trap.y + i * trap.ry * 0.26, trap.rx * 0.8, trap.ry * 0.16, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawScenery(ctx, time) {
  // Fence along the top straight.
  ctx.save();
  ctx.strokeStyle = '#f1e9d8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-40, -328);
  ctx.lineTo(330, -328);
  ctx.moveTo(-40, -318);
  ctx.lineTo(330, -318);
  ctx.stroke();
  for (let x = -40; x <= 330; x += 34) {
    ctx.fillStyle = '#fbf7ee';
    ctx.fillRect(x - 2, -338, 4, 24);
    ctx.fillStyle = 'rgba(60, 45, 25, 0.25)';
    ctx.fillRect(x + 2, -338, 3, 24);
  }
  ctx.restore();

  for (const f of decor.flowers) {
    ctx.fillStyle = f.color;
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 190, 60, 0.9)';
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.size * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const b of decor.bushes) {
    const sx = b.x;
    const sy = b.y;
    ctx.fillStyle = 'rgba(26,55,24,0.25)';
    ctx.beginPath();
    ctx.ellipse(sx + 5, sy + 5, b.r * 1.1, b.r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = b.tone > 0.5 ? '#3d8c3a' : '#4a9b40';
    ctx.beginPath();
    ctx.arc(sx - b.r * 0.45, sy, b.r * 0.62, 0, Math.PI * 2);
    ctx.arc(sx + b.r * 0.4, sy + 1, b.r * 0.58, 0, Math.PI * 2);
    ctx.arc(sx, sy - b.r * 0.35, b.r * 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,220,0.18)';
    ctx.beginPath();
    ctx.arc(sx - b.r * 0.2, sy - b.r * 0.45, b.r * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const t of decor.trees) {
    const { x, y, r } = t;
    ctx.fillStyle = 'rgba(20, 46, 18, 0.28)';
    ctx.beginPath();
    ctx.ellipse(x + 9, y + 10, r * 1.05, r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7a5331';
    ctx.fillRect(x - 3.5, y - 2, 7, r * 0.85);
    const dark = t.tone > 0.5 ? '#2f7a34' : '#357f37';
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.arc(x - r * 0.45, y - 4, r * 0.66, 0, Math.PI * 2);
    ctx.arc(x + r * 0.42, y - 2, r * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3f9740';
    ctx.beginPath();
    ctx.arc(x, y - r * 0.55, r * 0.82, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(168, 224, 112, 0.36)';
    ctx.beginPath();
    ctx.arc(x - r * 0.26, y - r * 0.8, r * 0.36, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawItemBoxes(ctx, race, time) {
  for (const box of race.boxes) {
    const p = project(box.x, box.y);
    if (!box.active) {
      ctx.save();
      ctx.globalAlpha = 0.24;
      ctx.strokeStyle = '#ffffff';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y - 8, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else {
      const bob = Math.sin(box.bob + time * 3) * 3;
      const stretch = 0.55 + Math.abs(Math.cos(box.spin)) * 0.45;
      const glow = ctx.createRadialGradient(p.x, p.y - 10 + bob, 2, p.x, p.y - 10 + bob, 28);
      glow.addColorStop(0, 'rgba(255, 240, 140, 0.55)');
      glow.addColorStop(1, 'rgba(255, 240, 140, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(p.x, p.y - 10 + bob, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(p.x, p.y - 10 + bob);
      ctx.scale(stretch, 1);
      const grad = ctx.createLinearGradient(-12, -12, 12, 12);
      grad.addColorStop(0, '#ff6fae');
      grad.addColorStop(0.5, '#a06bff');
      grad.addColorStop(1, '#3fd8ff');
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-12, -12, 24, 24, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 16px "Trebuchet MS", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', 0, 1);
      ctx.restore();
    }
  }
}

function drawBoxBursts(ctx, race) {
  for (const box of race.boxes) {
    if (box.burst <= 0) continue;
    const p = project(box.x, box.y - 8);
    const life = 1 - box.burst / 0.5;
    const random = createRandom(Math.floor(box.burstSeed * 1000));
    ctx.save();
    ctx.globalAlpha = clamp(1.15 - life, 0, 1);
    for (let i = 0; i < 18; i++) {
      const ang = random() * Math.PI * 2;
      const speed = 34 + random() * 70;
      const px = p.x + Math.cos(ang) * speed * life;
      const py = p.y - 8 + Math.sin(ang) * speed * life * 0.72 + life * life * 22;
      const size = 6 + random() * 6;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang + life * 6);
      ctx.fillStyle = ['#ffe066', '#ff7fbf', '#6fe0ff', '#ffffff', '#ff9a2e'][i % 5];
      ctx.strokeStyle = 'rgba(40, 20, 60, 0.5)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.rect(-size / 2, -size / 2, size, size);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }
}

function drawSlicks(ctx, race, time) {
  for (const slick of race.slicks) {
    const p = project(slick.x, slick.y);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(slick.wobble + Math.sin(time * 0.7) * 0.08);
    ctx.fillStyle = 'rgba(10, 10, 18, 0.94)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 28, 18, 0, 0, Math.PI * 2);
    ctx.ellipse(14, 5, 15, 11, 0.4, 0, Math.PI * 2);
    ctx.ellipse(-14, 6, 14, 9, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#b57bff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(-5, -3, 15, 7.5, 0.2, 0.2, Math.PI * 1.15);
    ctx.stroke();
    ctx.strokeStyle = '#5fe4ff';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(7, 3, 11, 5.5, -0.3, 0, Math.PI);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(-7, -5, 7, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Bobbing hazard triangle so the slick reads from afar.
    const bob = Math.sin(time * 4 + slick.wobble) * 2;
    ctx.save();
    ctx.translate(p.x, p.y - 30 + bob);
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = '#2a1e00';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(10, 8);
    ctx.lineTo(-10, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2a1e00';
    ctx.font = '900 12px "Trebuchet MS", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, 1);
    ctx.restore();
  }
}

function drawBolts(ctx, race) {
  for (const bolt of race.bolts) {
    const p = project(bolt.x, bolt.y);
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 230, 90, 0.55)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    bolt.trail.forEach((tp, i) => {
      const q = project(tp.x, tp.y);
      if (i === 0) ctx.moveTo(q.x, q.y);
      else ctx.lineTo(q.x, q.y);
    });
    ctx.stroke();
    const ang = Math.atan2(Math.sin(bolt.angle) * VIEW.sy, Math.cos(bolt.angle));
    ctx.translate(p.x, p.y);
    ctx.rotate(ang);
    ctx.fillStyle = '#fff08a';
    ctx.strokeStyle = '#ff9d2e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(15, 0);
    ctx.lineTo(4, -8);
    ctx.lineTo(-4, -4);
    ctx.lineTo(-10, -9);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-10, 9);
    ctx.lineTo(-4, 4);
    ctx.lineTo(4, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawKart(ctx, kart, race, time) {
  const p = project(kart.x, kart.y);
  const speed = Math.hypot(kart.vx, kart.vy);
  const visAngle = Math.atan2(Math.sin(kart.angle) * VIEW.sy, Math.cos(kart.angle));

  // Shadow stays flat under the kart.
  ctx.save();
  ctx.fillStyle = 'rgba(15, 30, 18, 0.34)';
  ctx.beginPath();
  ctx.ellipse(p.x + 3, p.y + 9, 25, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(visAngle);
  ctx.scale(1.16, 1.16);

  // Off-road dust puffs.
  if (kart.surface !== 'asphalt' && speed > 55) {
    const dust = kart.surface === 'sand' ? '#f0dcab' : kart.surface === 'dirt' ? '#c69258' : '#9ac778';
    for (let i = 0; i < 3; i++) {
      const life = ((time * 6 + i * 0.37 + kart.id * 0.11) % 1);
      const r = 3 + life * 7;
      ctx.fillStyle = dust;
      ctx.globalAlpha = (1 - life) * 0.5;
      ctx.beginPath();
      ctx.arc(-20 - life * 12, (i - 1) * 7, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Boost flames from the exhausts.
  if (kart.boostTimer > 0) {
    const flicker = 0.8 + Math.sin(time * 38 + kart.id) * 0.2;
    const len = (30 + (kart.boostKind === 'rocket' ? 20 : 8)) * flicker;
    for (const side of [-4.5, 4.5]) {
      const grad = ctx.createLinearGradient(-18, side, -19 - len, side);
      const core = kart.boostKind === 'orange' ? '#fff3a8' : kart.boostKind === 'blue' ? '#e6fbff' : '#fff8cc';
      const mid = kart.boostKind === 'orange' ? '#ffb02e' : kart.boostKind === 'blue' ? '#58c8ff' : '#ffd04a';
      const outer = kart.boostKind === 'orange' ? '#ff4a18' : kart.boostKind === 'blue' ? '#2f6fff' : '#ff8a2e';
      grad.addColorStop(0, core);
      grad.addColorStop(0.35, mid);
      grad.addColorStop(0.7, outer);
      grad.addColorStop(1, 'rgba(255, 90, 30, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-17, side - 4.6);
      ctx.quadraticCurveTo(-24, side - 2, -19 - len, side);
      ctx.quadraticCurveTo(-24, side + 2, -17, side + 4.6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.ellipse(-22, side, 5, 2.4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Wheels.
  ctx.fillStyle = '#1b2029';
  for (const [wx, wy, rw, rh] of [[12, -11.5, 8, 5.5], [12, 11.5, 8, 5.5], [-11, -12, 9, 6], [-11, 12, 9, 6]]) {
    ctx.beginPath();
    ctx.roundRect(wx - rw / 2, wy - rh / 2, rw, rh, 2);
    ctx.fill();
  }
  // Rear spoiler.
  ctx.fillStyle = shade(kart.color, 0.72);
  ctx.strokeStyle = '#1c212b';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(-20, -10, 5, 20, 2);
  ctx.fill();
  ctx.stroke();
  // Main body shell.
  const bodyGrad = ctx.createLinearGradient(-16, -10, 16, 10);
  bodyGrad.addColorStop(0, shade(kart.color, 0.86));
  bodyGrad.addColorStop(0.5, kart.color);
  bodyGrad.addColorStop(1, shade(kart.color, 1.12));
  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = '#1c212b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(19, 0);
  ctx.lineTo(12, -8);
  ctx.lineTo(-12, -9.5);
  ctx.lineTo(-17, -6);
  ctx.lineTo(-17, 6);
  ctx.lineTo(-12, 9.5);
  ctx.lineTo(12, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Accent stripe.
  ctx.fillStyle = kart.accent;
  ctx.globalAlpha = 0.75;
  ctx.beginPath();
  ctx.moveTo(14, -2.2);
  ctx.lineTo(4, -3.2);
  ctx.lineTo(4, 3.2);
  ctx.lineTo(14, 2.2);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
  // Rear number roundel.
  ctx.fillStyle = '#fffdf7';
  ctx.strokeStyle = '#1c212b';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(-10, 0, 7.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1b2029';
  ctx.font = `900 ${kart.number > 9 ? 7.4 : 9.5}px "Trebuchet MS", Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(kart.number), -10, 0.4);
  // Driver helmet + visor.
  ctx.fillStyle = kart.helmet;
  ctx.strokeStyle = '#1c212b';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(1.5, 0, 7.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = kart.visor;
  ctx.beginPath();
  ctx.arc(4.2, 0, 4.6, -1.05, 1.05);
  ctx.lineTo(1.6, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.arc(-0.8, -3.6, 2.1, 0, Math.PI * 2);
  ctx.fill();

  // Drift sparks at the rear wheels, colored by charge tier.
  if (kart.drift.active) {
    const tier = kart.drift.charge >= 0.78 ? 2 : kart.drift.charge >= 0.42 ? 1 : 0;
    const sparkColor = tier === 2 ? '#ffb02e' : tier === 1 ? '#4fd2ff' : '#ffe08a';
    for (let side = -1; side <= 1; side += 2) {
      const wheelX = -13;
      const wheelY = side * 13;
      ctx.save();
      const glow = ctx.createRadialGradient(wheelX, wheelY, 1, wheelX, wheelY, 13);
      glow.addColorStop(0, '#ffffff');
      glow.addColorStop(0.35, sparkColor);
      glow.addColorStop(1, 'rgba(255, 180, 40, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(wheelX, wheelY, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      for (let i = 0; i < 10; i++) {
        const phase = ((time * 4.2 + i * 0.17 + kart.id * 0.13 + side * 0.11) % 1);
        const streak = 8 + phase * 46;
        const jitter = Math.sin(i * 2.1 + kart.id + side) * 7;
        const sx = wheelX - streak * 0.9;
        const sy = wheelY + jitter * (0.35 + phase);
        ctx.save();
        ctx.globalAlpha = 0.95 * (1 - phase * 0.65);
        ctx.strokeStyle = i % 3 === 0 ? '#ffffff' : sparkColor;
        ctx.lineWidth = 3.4 * (1 - phase * 0.45);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sx + 12, sy - 2);
        ctx.lineTo(sx, sy + (jitter >= 0 ? 1 : -1) * (2 + phase * 3));
        ctx.stroke();
        ctx.fillStyle = i % 3 === 0 ? '#ffffff' : '#ffe066';
        ctx.beginPath();
        ctx.ellipse(sx, sy, 2.4, 1.7, 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      // A few hot flecks read as sparks rather than pure jet trails.
      for (let i = 0; i < 5; i++) {
        const phase = ((time * 3.1 + i * 0.23 + side * 0.37 + kart.id * 0.07) % 1);
        const ang = side * 0.9 + (i - 2) * 0.32;
        const dist = 7 + phase * 22;
        const fx = wheelX + Math.cos(ang) * dist * 0.3 - phase * 8;
        const fy = wheelY + Math.sin(ang) * dist * 0.55;
        ctx.save();
        ctx.globalAlpha = 1 - phase * 0.8;
        ctx.fillStyle = i % 2 === 0 ? '#fff8d0' : '#ffb02e';
        ctx.beginPath();
        ctx.arc(fx, fy, 2.1 - phase * 0.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }
  ctx.restore();

  // Spin stars above a kart that has been hit.
  if (kart.spinTimer > 0) {
    ctx.save();
    ctx.translate(p.x, p.y - 26);
    ctx.rotate(time * 7);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      ctx.fillStyle = '#ffe066';
      ctx.strokeStyle = '#8a5a00';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 16, Math.sin(a) * 6, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // Player marker arrow and name tag.
  if (kart.isPlayer) {
    const bob = Math.sin(time * 4) * 2;
    const ax = p.x;
    const ay = p.y - 42 + bob;
    ctx.save();
    ctx.fillStyle = '#ffe066';
    ctx.strokeStyle = '#3a2a00';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ax, ay + 10);
    ctx.lineTo(ax - 9, ay - 2);
    ctx.lineTo(ax - 3.5, ay - 2);
    ctx.lineTo(ax - 3.5, ay - 8);
    ctx.lineTo(ax + 3.5, ay - 8);
    ctx.lineTo(ax + 3.5, ay - 2);
    ctx.lineTo(ax + 9, ay - 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.font = '900 11px "Trebuchet MS", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(18, 22, 30, 0.8)';
    ctx.beginPath();
    ctx.roundRect(ax - 19, ay - 27, 38, 16, 6);
    ctx.fill();
    ctx.fillStyle = '#ffe066';
    ctx.fillText('YOU', ax, ay - 15);
    ctx.restore();
  }
}

function drawStartGantry(ctx, time) {
  const start = TRACK.pts[0];
  const nrm = TRACK.normals[0];
  const left = project(start.x - nrm.x * (HALF_WIDTH + 30), start.y - nrm.y * (HALF_WIDTH + 30));
  const right = project(start.x + nrm.x * (HALF_WIDTH + 30), start.y + nrm.y * (HALF_WIDTH + 30));
  const center = project(start.x, start.y);
  const bannerY = center.y - 122;
  const bannerH = 34;
  const bannerX = center.x - 126;
  const bannerW = 252;

  // Checkered posts reaching from the ground up to the banner.
  for (const base of [left, right]) {
    const topY = bannerY + bannerH - 2;
    const steps = 12;
    const stepH = (base.y - topY) / steps;
    for (let i = 0; i < steps; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#f7f4eb' : '#1d232d';
      ctx.fillRect(base.x - 6, topY + i * stepH, 12, stepH + 0.5);
    }
    ctx.strokeStyle = '#161b22';
    ctx.lineWidth = 2;
    ctx.strokeRect(base.x - 6, topY, 12, base.y - topY);
  }

  // Banner with checkered trim.
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = '#20262f';
  ctx.beginPath();
  ctx.roundRect(bannerX, bannerY, bannerW, bannerH, 6);
  ctx.fill();
  ctx.restore();
  for (let r = 0; r < 1; r++) {
    for (let c = 0; c < bannerW / 12; c++) {
      ctx.fillStyle = c % 2 === 0 ? '#f7f4eb' : '#1b2029';
      ctx.fillRect(bannerX + c * 12 + 3, bannerY + 3, 12, 6);
      ctx.fillStyle = c % 2 === 0 ? '#1b2029' : '#f7f4eb';
      ctx.fillRect(bannerX + c * 12 + 3, bannerY + bannerH - 9, 12, 6);
    }
  }
  ctx.fillStyle = '#ffd24a';
  ctx.font = '900 16px "Trebuchet MS", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TURBO TURNPIKE', center.x, bannerY + bannerH / 2 + 0.5);

  // Waving flags on top of each post.
  for (const [side, base] of [[-1, left], [1, right]]) {
    const fx = base.x + side * 4;
    const fy = bannerY + 4;
    const wave = Math.sin(time * 5 + side) * 3;
    const flagW = 28;
    const flagH = 20;
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 6; c++) {
        const px = fx + side * (c * flagW / 6 + c * 1.2);
        const py = fy - flagH + r * (flagH / 4) + Math.sin(time * 5 + c * 0.8) * 2 * (c / 6) + wave * (c / 6);
        ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#e23b53';
        ctx.fillRect(px, py, flagW / 6 + 0.5, flagH / 4 + 0.5);
      }
    }
  }
}

export function drawWorld(ctx, race, time) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, 1280, 720);
  drawBackground(ctx);

  // World layer (slightly compressed vertically for the tilted 2.5D camera).
  ctx.setTransform(1, 0, 0, VIEW.sy, VIEW.cx, VIEW.cy);
  drawScenery(ctx, time);
  drawTrack(ctx, time);
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  drawItemBoxes(ctx, race, time);
  drawSlicks(ctx, race, time);

  // Sort karts and bolts by screen Y for natural overlap.
  const drawList = race.karts.map((kart) => ({ kart, y: project(kart.x, kart.y).y })).sort((a, b) => a.y - b.y);
  for (const entry of drawList) drawKart(ctx, entry.kart, race, time);
  drawBolts(ctx, race);
  drawBoxBursts(ctx, race);

  drawStartGantry(ctx, time);
}

export function drawFinishConfetti(ctx, race, time) {
  const t = race.finishAnim;
  const random = createRandom(424242);
  const colors = ['#ffd23f', '#ff5fa2', '#3fd8ff', '#7ac943', '#ff9a2e', '#ffffff', '#8b4fda'];
  for (let i = 0; i < 130; i++) {
    const startX = random() * 1280;
    const speed = 70 + random() * 120;
    const drift = (random() - 0.5) * 120;
    const delay = random() * 0.5;
    const localT = Math.max(0, t - delay);
    const y = -30 + localT * speed * 1.6;
    if (y > 740) continue;
    const x = startX + Math.sin(localT * 3 + i) * 22 + drift * localT * 0.35;
    const w = 7 + random() * 5;
    const h = 4 + random() * 4;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(localT * (3 + random() * 4) + i);
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.restore();
  }
}

export { SAND_TRAPS };

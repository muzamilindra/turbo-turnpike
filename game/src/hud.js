// Screen-space HUD: lap counter, race clock, position, countdown lights, item slot with drawn
// icons, minimap, speedometer with drift-charge bar, pause button, plus the title, pause and
// finish-result overlays (waving checkered flags and top-four standings).

import { COLOR, GAME_TITLE, ITEM_NAMES, LAPS, PHYSICS, SUBTITLE } from './config.js';
import { clamp, easeOutBack, easeOutCubic } from './math.js';
import { formatTime, standingGap } from './race.js';
import { speedKmh } from './kart.js';
import { TRACK } from './track.js';

export const UI = {
  titleStart: { x: 640 - 175, y: 486, w: 350, h: 78 },
  resultAgain: { x: 640 - 160, y: 604, w: 320, h: 62 },
  pauseButton: { x: 1210, y: 114, w: 46, h: 46 },
  itemSlot: { x: 24, y: 598, w: 252, h: 102 },
  itemIcon: { x: 36, y: 611, w: 78, h: 78 },
};

function panel(ctx, x, y, w, h, radius = 14, fill = COLOR.panel, stroke = 'rgba(255,255,255,0.14)') {
  ctx.save();
  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function text(ctx, str, x, y, size, color = '#ffffff', align = 'left', weight = '800', stroke = null) {
  ctx.save();
  ctx.font = `${weight} ${size}px "Trebuchet MS", "Segoe UI", Arial, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (stroke) {
    ctx.lineWidth = Math.max(2, size * 0.14);
    ctx.strokeStyle = stroke;
    ctx.lineJoin = 'round';
    ctx.strokeText(str, x, y);
  }
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  ctx.restore();
}

function drawIcon(ctx, type, cx, cy, size = 44) {
  ctx.save();
  ctx.translate(cx, cy);
  const s = size / 44;
  ctx.scale(s, s);
  if (type === 'rocket') {
    ctx.fillStyle = '#ffd24a';
    ctx.beginPath();
    ctx.moveTo(-16, -7);
    ctx.lineTo(-30, 0);
    ctx.lineTo(-16, 7);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff8a2e';
    ctx.beginPath();
    ctx.moveTo(-17, -4);
    ctx.lineTo(-24, 0);
    ctx.lineTo(-17, 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff4b3e';
    ctx.strokeStyle = '#3a1212';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-15, -8);
    ctx.quadraticCurveTo(4, -12, 19, 0);
    ctx.quadraticCurveTo(4, 12, -15, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff4e4';
    ctx.beginPath();
    ctx.moveTo(13, -4);
    ctx.quadraticCurveTo(22, 0, 13, 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd24a';
    ctx.beginPath();
    ctx.moveTo(-10, -8);
    ctx.lineTo(-20, -18);
    ctx.lineTo(-5, -11);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-10, 8);
    ctx.lineTo(-20, 18);
    ctx.lineTo(-5, 11);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8ed8ff';
    ctx.strokeStyle = '#3a1212';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(3, 0, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (type === 'oil') {
    ctx.fillStyle = '#17171f';
    ctx.beginPath();
    ctx.ellipse(0, 4, 21, 13, 0, 0, Math.PI * 2);
    ctx.ellipse(12, 8, 11, 8, 0.4, 0, Math.PI * 2);
    ctx.ellipse(-12, 8, 10, 7, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8b5cf6';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(-3, 0, 13, 7, 0.1, 0.2, Math.PI * 1.15);
    ctx.stroke();
    ctx.strokeStyle = '#3fd8ff';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(5, 4, 10, 5, -0.2, 0, Math.PI);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(-7, -4, 5, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd24a';
    ctx.beginPath();
    ctx.moveTo(10, -18);
    ctx.lineTo(17, -9);
    ctx.lineTo(12, -8);
    ctx.lineTo(16, -1);
    ctx.lineTo(6, -11);
    ctx.lineTo(11, -12);
    ctx.closePath();
    ctx.fill();
  } else if (type === 'bolt') {
    ctx.fillStyle = '#ffe066';
    ctx.strokeStyle = '#5c3d00';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(6, -22);
    ctx.lineTo(-13, 1);
    ctx.lineTo(-1, 2);
    ctx.lineTo(-8, 22);
    ctx.lineTo(15, -4);
    ctx.lineTo(2, -5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.moveTo(3, -15);
    ctx.lineTo(-6, -1);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
  } else {
    text(ctx, '?', 0, 2, 32, 'rgba(255,255,255,0.35)', 'center', '900');
  }
  ctx.restore();
}

function drawMinimap(ctx, race) {
  const px = 1034;
  const py = 540;
  const pw = 226;
  const ph = 166;
  panel(ctx, px, py, pw, ph, 14);
  text(ctx, 'CIRCUIT', px + 14, py + 18, 11, COLOR.gold, 'left', '800');

  const pts = TRACK.pts;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const mapX = (x) => px + 16 + ((x - minX) / (maxX - minX)) * (pw - 32);
  const mapY = (y) => py + 30 + ((y - minY) / (maxY - minY)) * (ph - 42);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  pts.forEach((p, i) => {
    const x = mapX(p.x);
    const y = mapY(p.y);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = '#5b6472';
  ctx.lineWidth = 6;
  ctx.stroke();
  // Shortcut on the minimap.
  ctx.strokeStyle = '#c08c4c';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(mapX(race.shortcutPointA.x), mapY(race.shortcutPointA.y));
  ctx.lineTo(mapX(race.shortcutPointB.x), mapY(race.shortcutPointB.y));
  ctx.stroke();
  // Start line marker.
  const sp = pts[0];
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(mapX(sp.x) - 2, mapY(sp.y) - 4, 4, 8);
  // Karts, player last and largest.
  const ordered = race.karts.slice().sort((a, b) => Number(a.isPlayer) - Number(b.isPlayer));
  for (const kart of ordered) {
    const x = mapX(kart.x);
    const y = mapY(kart.y);
    ctx.beginPath();
    ctx.arc(x, y, kart.isPlayer ? 5.5 : 3.6, 0, Math.PI * 2);
    ctx.fillStyle = kart.color;
    ctx.fill();
    ctx.lineWidth = kart.isPlayer ? 2 : 1.4;
    ctx.strokeStyle = kart.isPlayer ? '#ffe066' : 'rgba(10,14,20,0.85)';
    ctx.stroke();
  }
  ctx.restore();
}

function drawItemSlot(ctx, race, time) {
  const kart = race.player;
  const { x, y, w, h } = UI.itemSlot;
  const fresh = kart.item && kart.itemFresh > 0;
  const pulse = 0.5 + Math.sin(time * 10) * 0.5;
  panel(ctx, x, y, w, h, 16, COLOR.panel, fresh ? `rgba(255, 210, 80, ${0.55 + pulse * 0.45})` : 'rgba(255,255,255,0.14)');
  const ix = UI.itemIcon.x;
  const iy = UI.itemIcon.y;
  ctx.save();
  if (fresh) {
    ctx.shadowColor = 'rgba(255, 220, 100, 0.85)';
    ctx.shadowBlur = 18;
  }
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.strokeStyle = kart.item ? 'rgba(255,225,140,0.85)' : 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(ix, iy, UI.itemIcon.w, UI.itemIcon.h, 12);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  if (kart.item) {
    drawIcon(ctx, kart.item, ix + UI.itemIcon.w / 2, iy + UI.itemIcon.h / 2, 46);
  }
  text(ctx, 'ITEM', x + 130, y + 22, 12, COLOR.gold, 'left', '800');
  if (kart.item) {
    text(ctx, ITEM_NAMES[kart.item] ?? kart.item, x + 130, y + 48, 21, '#ffffff', 'left', '900');
    text(ctx, 'Press E or click', x + 130, y + 76, 14, 'rgba(255,255,255,0.8)', 'left', '600');
  } else {
    text(ctx, 'Empty', x + 130, y + 48, 21, 'rgba(255,255,255,0.48)', 'left', '800');
    text(ctx, 'Hit a ? box', x + 130, y + 76, 13, 'rgba(255,255,255,0.55)', 'left', '600');
  }
}

function drawSpeedometer(ctx, race) {
  const kart = race.player;
  const cx = 640;
  const cy = 646;
  const r = 56;
  const kmh = speedKmh(kart);
  const frac = clamp(kmh / 145, 0, 1);
  ctx.save();
  ctx.fillStyle = 'rgba(22, 30, 42, 0.78)';
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  const start = Math.PI * 0.78;
  const sweep = Math.PI * 1.44;
  ctx.lineCap = 'round';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.arc(cx, cy, r - 11, start, start + sweep);
  ctx.stroke();
  const grad = ctx.createLinearGradient(cx - 40, 0, cx + 40, 0);
  grad.addColorStop(0, '#42d17a');
  grad.addColorStop(0.65, '#ffd23f');
  grad.addColorStop(1, '#ff5a3c');
  ctx.strokeStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 11, start, start + sweep * frac);
  ctx.stroke();
  ctx.fillStyle = '#ffe066';
  ctx.beginPath();
  ctx.arc(cx, cy + 6, 4, 0, Math.PI * 2);
  ctx.fill();
  const needleA = start + sweep * frac;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy + 6);
  ctx.lineTo(cx + Math.cos(needleA) * (r - 20), cy + 6 + Math.sin(needleA) * (r - 20));
  ctx.stroke();
  text(ctx, String(kmh), cx, cy - 8, 27, '#ffffff', 'center', '900', '#101620');
  text(ctx, 'km/h', cx, cy + 16, 12, 'rgba(255,255,255,0.78)', 'center', '700');

  // Mini-turbo charge bar sits just above the dial.
  const bw = 178;
  const bh = 12;
  const bx = cx - bw / 2;
  const by = cy - r - 22;
  const drift = kart.drift;
  panel(ctx, bx - 8, by - 14, bw + 16, bh + 26, 11, 'rgba(16, 22, 32, 0.9)', 'rgba(255,255,255,0.2)');
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 6);
  ctx.fill();
  const charge = drift.active ? drift.charge : 0;
  if (charge > 0) {
    const cg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    cg.addColorStop(0, '#58c8ff');
    cg.addColorStop(0.65, '#58c8ff');
    cg.addColorStop(0.78, '#ff9a2e');
    cg.addColorStop(1, '#ffd24a');
    ctx.save();
    ctx.shadowColor = charge >= 0.78 ? 'rgba(255,150,40,0.9)' : 'rgba(90,200,255,0.8)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.roundRect(bx, by, Math.max(6, bw * charge), bh, 6);
    ctx.fill();
    ctx.restore();
  }
  text(ctx, 'DRIFT CHARGE', cx, by - 20, 11, '#fff6d8', 'center', '900', 'rgba(10,14,20,0.85)');
  ctx.restore();
}

function drawLights(ctx, race, time) {
  if (race.state === 'countdown') {
    const lit = clamp(Math.ceil(race.countdown), 1, 3);
    panel(ctx, 548, 88, 184, 54, 16, 'rgba(17, 22, 30, 0.88)', 'rgba(255,255,255,0.18)');
    for (let i = 0; i < 4; i++) {
      const lx = 548 + 32 + i * 40;
      const ly = 115;
      const isGreen = i === 3;
      const on = isGreen ? false : i < lit;
      ctx.save();
      if (on) {
        ctx.shadowColor = 'rgba(255, 70, 50, 0.9)';
        ctx.shadowBlur = 14;
      }
      ctx.fillStyle = isGreen ? 'rgba(30, 70, 50, 0.9)' : on ? '#ff4a38' : 'rgba(70, 30, 30, 0.85)';
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(lx, ly, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (on) {
        ctx.fillStyle = 'rgba(255, 210, 180, 0.75)';
        ctx.beginPath();
        ctx.arc(lx - 4, ly - 4, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  } else if (race.state === 'racing' && race.goFlash > 0) {
    panel(ctx, 560, 88, 160, 54, 16, 'rgba(17, 22, 30, 0.88)', 'rgba(255,255,255,0.18)');
    ctx.save();
    ctx.shadowColor = 'rgba(80, 240, 130, 0.9)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#45e07a';
    ctx.beginPath();
    ctx.arc(640, 115, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    text(ctx, 'GO!', 640, 115, 30, '#eafff0', 'center', '900', '#0f3a20');
  }
}

export function drawHud(ctx, race, time) {
  const kart = race.player;
  const lap = clamp(kart.lap, 1, LAPS);
  const pos = kart.rank;

  // Lap panel.
  panel(ctx, 24, 18, 218, 92, 16);
  text(ctx, 'LAP', 42, 38, 13, COLOR.gold, 'left', '900');
  text(ctx, `${lap}/${LAPS}`, 40, 68, 40, '#ffffff', 'left', '900', '#101620');
  text(ctx, SUBTITLE.toUpperCase(), 42, 96, 10, 'rgba(255,255,255,0.65)', 'left', '700');

  // Clock panel.
  panel(ctx, 530, 18, 220, 58, 16);
  text(ctx, 'TIME', 548, 34, 11, COLOR.gold, 'left', '800');
  text(ctx, formatTime(race.clock), 548, 54, 28, '#ffffff', 'left', '900');

  // Position panel.
  panel(ctx, 1038, 18, 218, 92, 16);
  text(ctx, 'POSITION', 1056, 38, 12, COLOR.gold, 'left', '900');
  text(ctx, `${pos}/8`, 1054, 68, 40, '#ffffff', 'left', '900', '#101620');
  text(ctx, 'OF 8 KARTS', 1208, 96, 10, 'rgba(255,255,255,0.65)', 'right', '700');

  drawLights(ctx, race, time);
  if (race.state !== 'finished') {
    drawItemSlot(ctx, race, time);
    drawMinimap(ctx, race);
    drawSpeedometer(ctx, race);
  }

  // Pause button (hidden on the finish screen).
  if (race.state !== 'finished') {
    const pb = UI.pauseButton;
    const pcx = pb.x + pb.w / 2;
    const pcy = pb.y + pb.h / 2;
    ctx.save();
    ctx.fillStyle = 'rgba(22, 30, 42, 0.82)';
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pcx, pcy, 23, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(pcx - 8, pcy - 10, 6, 20, 2);
    ctx.roundRect(pcx + 2, pcy - 10, 6, 20, 2);
    ctx.fill();
    ctx.restore();
  }
}

export function drawTitle(ctx, time) {
  ctx.save();
  const grad = ctx.createLinearGradient(0, 0, 0, 720);
  grad.addColorStop(0, 'rgba(12, 22, 30, 0.32)');
  grad.addColorStop(0.45, 'rgba(12, 22, 30, 0.58)');
  grad.addColorStop(1, 'rgba(12, 22, 30, 0.78)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1280, 720);

  // Checkered ribbon behind the logo.
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.9)' : 'rgba(23,28,38,0.9)';
    ctx.fillRect(340 + i * 24, 152, 24, 7);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(23,28,38,0.9)' : 'rgba(255,255,255,0.9)';
    ctx.fillRect(340 + i * 24, 159, 24, 7);
  }
  text(ctx, SUBTITLE.toUpperCase(), 640, 130, 19, COLOR.gold, 'center', '900', '#1a1200');
  ctx.save();
  ctx.translate(640, 235);
  ctx.rotate(-0.025);
  text(ctx, 'TURBO', 0, 0, 116, '#ffd23f', 'center', '900', '#20130a');
  ctx.restore();
  ctx.save();
  ctx.translate(640, 330);
  ctx.rotate(-0.025);
  text(ctx, 'TURNPIKE', 0, 0, 112, '#ffffff', 'center', '900', '#20130a');
  ctx.restore();
  text(ctx, '3 LAPS  ·  8 KARTS  ·  ITEMS  ·  DRIFT BOOST', 640, 402, 17, 'rgba(255,255,255,0.88)', 'center', '800', 'rgba(10,14,20,0.7)');

  // Start button.
  const b = UI.titleStart;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 6;
  const bg = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
  bg.addColorStop(0, '#ffb23f');
  bg.addColorStop(0.55, '#ff8a1f');
  bg.addColorStop(1, '#e06c10');
  ctx.fillStyle = bg;
  ctx.strokeStyle = '#3a2008';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(b.x, b.y, b.w, b.h, 20);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  text(ctx, 'START RACE', 640, b.y + b.h / 2 + 2, 36, '#ffffff', 'center', '900', '#5a2c00');
  text(ctx, 'Press Enter or click', 640, b.y + b.h + 22, 14, 'rgba(255,255,255,0.8)', 'center', '700', 'rgba(10,14,20,0.6)');

  // Controls card.
  panel(ctx, 310, 608, 660, 78, 16, 'rgba(18, 26, 36, 0.78)', 'rgba(255,255,255,0.16)');
  text(ctx, 'WASD / ARROWS  drive   ·   SPACE / SHIFT  drift   ·   E  use item', 640, 636, 17, '#ffffff', 'center', '800');
  text(ctx, 'R  restart   ·   P / ESC  pause   ·   Find the dirt shortcut across the hairpin!', 640, 662, 14, 'rgba(255,255,255,0.78)', 'center', '600');
  ctx.restore();
}

export function drawPause(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(8, 12, 18, 0.62)';
  ctx.fillRect(0, 0, 1280, 720);
  text(ctx, 'PAUSED', 640, 300, 82, '#ffffff', 'center', '900', '#101620');
  text(ctx, 'Press P or ESC to resume', 640, 372, 22, COLOR.gold, 'center', '800', 'rgba(10,14,20,0.8)');
  text(ctx, 'R restarts the race', 640, 408, 16, 'rgba(255,255,255,0.8)', 'center', '600');
  ctx.restore();
}

function ordinal(n) {
  if (n % 100 >= 11 && n % 100 <= 13) return `${n}TH`;
  if (n % 10 === 1) return `${n}ST`;
  if (n % 10 === 2) return `${n}ND`;
  if (n % 10 === 3) return `${n}RD`;
  return `${n}TH`;
}

function drawWavingFlag(ctx, x, y, dir, time) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#e8e2d4';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 116);
  ctx.stroke();
  const cols = 6;
  const rows = 4;
  const cw = 14;
  const ch = 12;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wave = Math.sin(time * 5 + c * 0.9 + r * 0.3) * (c / cols) * 9;
      const px = dir * (c * cw + 2);
      const py = r * ch + wave;
      ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#1b2029';
      ctx.fillRect(Math.min(px, px + dir * cw), py, cw + 0.5, ch + 0.5);
    }
  }
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath();
  ctx.arc(0, 0, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawResult(ctx, race, time) {
  const player = race.player;
  const t = race.finishAnim;
  const appear = easeOutBack(clamp(t / 0.5, 0, 1));
  const standings = race.finishStandings ?? [];
  const rank = player.rank;

  ctx.save();
  ctx.fillStyle = 'rgba(8, 14, 20, 0.22)';
  ctx.fillRect(0, 0, 1280, 720);

  // Waving checkered flags either side of the banner and around the finish gantry.
  drawWavingFlag(ctx, 248, 128, 1, time);
  drawWavingFlag(ctx, 1032, 128, -1, time);

  // Big place banner.
  ctx.save();
  ctx.translate(640, 142);
  ctx.scale(appear, appear);
  const bg = ctx.createLinearGradient(0, -46, 0, 46);
  bg.addColorStop(0, '#ffe27a');
  bg.addColorStop(0.5, '#ffc23d');
  bg.addColorStop(1, '#e8951c');
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = bg;
  ctx.strokeStyle = '#3a2606';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(-252, -44, 504, 88, 22);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.translate(640, 140);
  ctx.scale(appear, appear);
  text(ctx, `${ordinal(rank)} PLACE`, 0, 2, 62, '#ffffff', 'center', '900', '#4a2400');
  ctx.restore();

  // Final time pill.
  const timeText = `FINAL TIME  ${formatTime(player.finishTime ?? race.clock)}`;
  panel(ctx, 470, 188, 340, 40, 20, 'rgba(18, 26, 36, 0.86)', 'rgba(255,255,255,0.2)');
  text(ctx, timeText, 640, 209, 19, COLOR.gold, 'center', '900');

  // Standings panel (top four).
  panel(ctx, 392, 250, 496, 342, 18, 'rgba(17, 24, 34, 0.92)', 'rgba(255,255,255,0.18)');
  text(ctx, 'FINAL STANDINGS  ·  TOP 4', 640, 278, 16, COLOR.gold, 'center', '900');
  const top4 = standings.slice(0, 4);
  for (let i = 0; i < top4.length; i++) {
    const row = top4[i];
    const ry = 298 + i * 68;
    const isPlayer = row.isPlayer;
    ctx.save();
    ctx.fillStyle = isPlayer ? 'rgba(255, 200, 70, 0.18)' : 'rgba(255, 255, 255, 0.06)';
    ctx.strokeStyle = isPlayer ? 'rgba(255, 210, 90, 0.7)' : 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(408, ry, 464, 60, 12);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    const medal = i === 0 ? '#ffd23f' : i === 1 ? '#d7dde6' : i === 2 ? '#e0a06a' : '#a9b4c4';
    text(ctx, String(i + 1), 436, ry + 31, 26, medal, 'center', '900', '#101620');
    // Color chip with kart number.
    ctx.save();
    ctx.fillStyle = row.color;
    ctx.strokeStyle = 'rgba(10,14,20,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(482, ry + 30, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    text(ctx, String(row.number), 482, ry + 31, 15, '#ffffff', 'center', '900', 'rgba(10,14,20,0.75)');
    text(ctx, row.name, 514, ry + 30, 21, '#ffffff', 'left', '900');
    let timeLabel;
    if (row.finishTime != null) timeLabel = formatTime(row.finishTime);
    else {
      const kart = race.karts.find((k) => k.id === row.id);
      const gap = kart ? standingGap(race, kart) : 0;
      timeLabel = `+${gap.toFixed(1)}s`;
    }
    text(ctx, timeLabel, 848, ry + 30, 19, isPlayer ? COLOR.gold : '#dfe7f2', 'right', '800');
  }

  // Race again button.
  const b = UI.resultAgain;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.4)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 4;
  const rb = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
  rb.addColorStop(0, '#ffb23f');
  rb.addColorStop(1, '#e06c10');
  ctx.fillStyle = rb;
  ctx.strokeStyle = '#3a2008';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(b.x, b.y, b.w, b.h, 18);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  text(ctx, 'RACE AGAIN', 640, b.y + b.h / 2 + 1, 26, '#ffffff', 'center', '900', '#5a2c00');
  ctx.restore();
}

export { drawIcon, GAME_TITLE };

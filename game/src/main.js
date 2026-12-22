// Boot, fixed-step game loop, screen/router (title -> race -> pause -> finish), the screenshot
// scene router (?shot=NAME), and the scripted ?selftest=1 race that proves the simulation runs.

import { LAPS, STEP } from './config.js';
import { createInput, KEYS, pointInRect } from './input.js';
import { createAudio } from './audio.js';
import { createRace, stepRace } from './race.js';
import { controlsForKart } from './ai.js';
import { spinKart } from './kart.js';
import { drawWorld, drawFinishConfetti } from './render.js';
import { UI, drawHud, drawPause, drawResult, drawTitle } from './hud.js';
import { stageShot, stageTitleScene } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const isSelfTest = params.get('selftest') === '1';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 7;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

window.onerror = (message, source, line) => {
  if (statusEl) statusEl.textContent = `ERROR ${message} (line ${line})`;
  return false;
};

function paintRace(race, screen, time) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  drawWorld(ctx, race, time);
  drawHud(ctx, race, time);
  if (screen === 'paused') drawPause(ctx);
  if (race.state === 'finished') {
    drawResult(ctx, race, time);
    drawFinishConfetti(ctx, race, race.finishAnim);
  }
}

function runShot(name) {
  const race = stageShot(name, seed);
  const time = race.shotTime;
  const start = performance.now();
  function frame() {
    paintRace(race, 'race', time);
    if (performance.now() - start >= 420) {
      window.__shotReady = true;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function runSelfTest() {
  const race = createRace(7);
  const neutral = { steer: 0, throttle: 0, brake: 0, drift: false, itemUse: false };
  const seen = {
    start: false, pickup: false, drift: false, spin: false, spinOnce: true,
    laps: 0, finish: false,
  };
  try {
    // Countdown, then GO.
    for (let i = 0; i < 200; i++) stepRace(race, neutral, STEP);
    seen.start = race.state === 'racing';
    let forcedDrift = 0;
    let injectedOil = false;
    let maxSteps = 60 * 220;
    for (let step = 0; step < maxSteps && race.state !== 'finished'; step++) {
      const player = race.player;
      const controls = controlsForKart(player, race, STEP);
      controls.itemUse = false;

      // Make sure the script exercises a drift even if this seed's line is clean.
      if (!seen.drift && race.clock > 1.2 && Math.hypot(player.vx, player.vy) > 170 && player.surface === 'asphalt') {
        controls.drift = true;
        controls.steer = 0.85;
        forcedDrift += 1;
      }
      if (forcedDrift > 26) controls.drift = false;
      if (player.drift.active) seen.drift = true;

      // Exercise an oil slick drop and force a trailing rival onto it once.
      if (!injectedOil && race.clock > 6 && player.progress > 0.25) {
        player.item = 'oil';
        controls.itemUse = true;
        injectedOil = true;
      }

      const events = stepRace(race, controls, STEP);
      for (const ev of events) {
        if (ev.type === 'pickup' && ev.kart.isPlayer) seen.pickup = true;
        if (ev.type === 'lap' && ev.kart.isPlayer) seen.laps = Math.max(seen.laps, ev.lap);
        if (ev.type === 'oilDrop' && ev.kart.isPlayer) {
          const slick = race.slicks[race.slicks.length - 1];
          const victim = race.karts.find((k) => k !== player && !k.finished);
          if (slick && victim) {
            victim.x = slick.x;
            victim.y = slick.y;
            victim.vx = 0;
            victim.vy = 0;
          }
        }
        if (ev.type === 'oilHit') {
          seen.spin = true;
          const before = ev.kart.spinCount;
          const again = spinKart(ev.kart, null);
          if (again || ev.kart.spinCount !== before) seen.spinOnce = false;
        }
      }
    }
    // Give the post-finish frame a beat and read the final numbers.
    for (let i = 0; i < 20; i++) stepRace(race, neutral, STEP);
    seen.finish = race.state === 'finished' && race.player.completedLaps >= LAPS;
    const finishers = race.karts.filter((k) => k.finished).length;
    const laps = race.player.completedLaps;
    if (seen.start && seen.pickup && seen.drift && seen.spin && seen.spinOnce && seen.laps >= 2 && seen.finish) {
      const msg = `SELFTEST OK ${laps} laps ${finishers} finishers`;
      if (statusEl) statusEl.textContent = msg;
      console.log(msg);
    } else {
      const msg = `SELFTEST FAIL ${JSON.stringify(seen)} clock=${race.clock.toFixed(1)} state=${race.state}`;
      if (statusEl) statusEl.textContent = msg;
      console.log(msg);
    }
  } catch (err) {
    if (statusEl) statusEl.textContent = `ERROR ${err && err.message ? err.message : err}`;
    console.error(err);
  }
}

function runGame() {
  const input = createInput(canvas);
  const audio = createAudio();
  let screen = 'title';
  let race = stageTitleScene(seed);
  let titleTime = 0;
  let accumulator = 0;
  let last = performance.now();
  let lastLap = 1;
  let lastCountdownInt = 4;
  let itemClickQueued = false;

  function startRace() {
    audio.unlock();
    race = createRace(seed);
    screen = 'race';
    accumulator = 0;
    lastLap = 1;
    lastCountdownInt = 4;
    if (statusEl) statusEl.textContent = 'Race started. 3 laps, 8 karts.';
  }

  function handleEvent(ev) {
    if (ev.type === 'pickup') {
      audio.pickup();
      if (ev.kart.isPlayer) {
        if (statusEl) statusEl.textContent = `Picked up ${ev.item}.`;
      }
    } else if (ev.type === 'rocket' || ev.type === 'miniTurbo') audio.boost();
    else if (ev.type === 'spin') audio.spin();
    else if (ev.type === 'lap' && ev.kart.isPlayer) {
      audio.lap();
      if (statusEl) statusEl.textContent = `Lap ${ev.lap} of ${LAPS}.`;
    } else if (ev.type === 'go') audio.beep(true);
    else if (ev.type === 'raceFinished') {
      audio.finish();
      if (statusEl) statusEl.textContent = `Race finished. Position ${race.player.rank}. Time ${race.player.finishTime?.toFixed(1)}.`;
    }
  }

  function handleClicks(clicks) {
    for (const click of clicks) {
      if (screen === 'title' && pointInRect(click, UI.titleStart)) {
        startRace();
        return;
      }
      if (screen === 'finished' || screen === 'race' || screen === 'paused') {
        if (race.state === 'finished' && pointInRect(click, UI.resultAgain)) {
          startRace();
          return;
        }
        if (screen === 'race' && pointInRect(click, UI.pauseButton)) {
          screen = 'paused';
          continue;
        }
        if (screen === 'paused' && pointInRect(click, UI.pauseButton)) {
          screen = 'race';
          continue;
        }
      }
      if (screen === 'race' && pointInRect(click, UI.itemSlot)) {
        itemClickQueued = true;
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    titleTime += dt;

    const clicks = input.takeClicks();
    if (screen === 'title') {
      handleClicks(clicks);
      if (input.anyPressed(KEYS.confirm)) startRace();
      if (screen === 'title') {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        drawWorld(ctx, race, titleTime);
        drawTitle(ctx, titleTime);
        audio.setEngine(0, false, false);
        input.endFrame();
        return;
      }
    }

    if (input.anyPressed(KEYS.restart)) {
      startRace();
    }
    if (input.anyPressed(KEYS.pause)) {
      if (screen === 'race') screen = 'paused';
      else if (screen === 'paused') screen = 'race';
    }
    handleClicks(clicks);

    if (screen === 'paused') {
      paintRace(race, 'paused', race.clock);
      audio.setEngine(0, false, false);
      input.endFrame();
      return;
    }

    if (screen === 'race') {
      accumulator += dt;
      const controls = input.controls();
      if (input.anyPressed(KEYS.item)) controls.itemUse = true;
      if (itemClickQueued) {
        controls.itemUse = true;
        itemClickQueued = false;
      }
      while (accumulator >= STEP) {
        if (race.state !== 'finished') {
          const events = stepRace(race, controls, STEP);
          events.forEach(handleEvent);
          if (race.state === 'finished') {
            screen = 'finished';
          }
        } else {
          stepRace(race, controls, STEP);
        }
        accumulator -= STEP;
        controls.itemUse = false;
      }
      if (race.state === 'countdown') {
        const n = Math.ceil(race.countdown);
        if (n !== lastCountdownInt && n >= 1 && n <= 3) {
          lastCountdownInt = n;
          audio.beep(false);
        }
      }
      const sp = Math.hypot(race.player.vx, race.player.vy);
      audio.setEngine(Math.min(1, sp / 330), race.player.boostTimer > 0, race.state === 'racing');
      paintRace(race, screen === 'finished' ? 'finished' : 'race', race.clock);
    } else if (screen === 'finished') {
      accumulator += dt;
      while (accumulator >= STEP) {
        stepRace(race, { steer: 0, throttle: 0, brake: 0, drift: false, itemUse: false }, STEP);
        accumulator -= STEP;
      }
      audio.setEngine(0, false, false);
      paintRace(race, 'finished', race.clock);
    }
    input.endFrame();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'race') screen = 'paused';
  });

  if (statusEl) statusEl.textContent = 'Turbo Turnpike title screen. Press Enter or click Start Race.';
  requestAnimationFrame(frame);
}

if (isSelfTest) runSelfTest();
else if (shotName) runShot(shotName);
else runGame();

// Ember Cup — boot and the game loop: the state machine, the human's
// controls, and the fixed-step update that ties every module together.

import { CLOCK, PITCH, TUNING } from './config.js';
import { applyShot, parseShotParams } from './shots.js';
import { buildCrowd, playCheer, playKick, playWhistle, setMuted } from './crowd.js';
import { createInput, tickInput, clearEdges, moveVector, aimAngle } from './input.js';
import { pickControlled, updateTeamAI } from './ai.js';
import { render } from './render.js';
import {
  awardGoal, createMatch, logEvent, resetMatch, setupKickoff,
  startFulltime, startHalftime, startSecondHalf, teamPlayers,
} from './world.js';
import { bestPassTarget, giveBall, passTo, shootAt, shootAtGoal, slideSteal, tryTrap, updateBall } from './physics.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = 1280; canvas.height = 720;

const params = parseShotParams(window.location.search);
const match = createMatch(params.seed);
match.auto = params.auto;
const crowd = buildCrowd(params.seed);
const input = createInput(canvas);
let controlled = null;
let shotStaged = '';
let time = 0;
let lastFrame = performance.now();
let whistleBlown = { half: 0, full: false };

if (params.shot) {
  applyShot(match, params.shot, params.seed);
  shotStaged = params.shot;
  controlled = match.controlled || null;
  if (params.shot === 'kickoff') playWhistle();
}

function startMatch() {
  resetMatch(match);
  match.phase = 'kickoff';
  controlled = teamPlayers(match, 'home').find((p) => p.role === 'FW');
  match.controlled = controlled;
  whistleBlown = { half: 0, full: false };
  playWhistle();
}

function refreshControlled() {
  if (match.auto) { controlled = null; match.controlled = null; return; }
  controlled = pickControlled(match);
  for (const p of match.players) p.controlled = false;
  if (controlled) controlled.controlled = true;
  match.controlled = controlled;
}

// ---- the human's controls ----------------------------------------------

function updateHuman(dt) {
  if (!controlled || match.phase !== 'play') return;
  const p = controlled;
  const mv = moveVector(input);
  const sprinting = input.sprint && p.stamina > 1 && (mv.x !== 0 || mv.y !== 0);
  const speed = TUNING.playerSpeed * (sprinting ? TUNING.sprintMul : 1);
  if (p.slideT > 0) {
    p.slideT -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
  } else {
    p.vx += (mv.x * speed - p.vx) * Math.min(1, 10 * dt);
    p.vy += (mv.y * speed - p.vy) * Math.min(1, 10 * dt);
    if (mv.x !== 0 || mv.y !== 0) p.face = Math.atan2(mv.y, mv.x);
    p.x = Math.max(PITCH.x0 - 26, Math.min(PITCH.x1 + 26, p.x + p.vx * dt));
    p.y = Math.max(PITCH.y0 - 16, Math.min(PITCH.y1 + 16, p.y + p.vy * dt));
  }
  p.runPhase += dt * Math.hypot(p.vx, p.vy) * 0.06;
  if (p.kickAnim > 0) p.kickAnim -= dt;
  if (sprinting) p.stamina = Math.max(0, p.stamina - TUNING.staminaDrain * dt);
  else p.stamina = Math.min(TUNING.staminaMax, p.stamina + TUNING.staminaRecover * dt);
  if (p.slideCd > 0) p.slideCd -= dt;

  const hasBall = match.ball.owner === p;
  if (hasBall) {
    if (input.passReleased) {
      const pick = bestPassTarget(match, p, aimAngle(input, p.face));
      if (pick.player) passTo(match, p, pick.player, input.passHoldDuration > 0.35);
      playKick(0.4);
      refreshControlled();
    }
    if (input.shootHeld) {
      match.charging = true;
      match.charge = Math.min(1, input.shootHoldTime / 0.9);
    }
    if (input.shootReleased) {
      match.charging = false;
      shootAt(match, p, input.mouseX, input.mouseY, Math.min(1, input.shootHoldDuration / 0.9));
      playKick(0.8);
      refreshControlled();
    }
  } else {
    match.charging = false;
    if (input.slidePressed && p.slideCd <= 0) {
      p.slideT = TUNING.slideTime; p.slideCd = TUNING.slideCooldown;
      const spd = Math.hypot(p.vx, p.vy);
      const dx = spd > 20 ? p.vx / spd : Math.cos(p.face);
      const dy = spd > 20 ? p.vy / spd : Math.sin(p.face);
      p.vx = dx * TUNING.slideSpeed; p.vy = dy * TUNING.slideSpeed;
      if (slideSteal(match, p)) playKick(0.6);
    }
  }
  if (input.clicked) {
    const mate = teamPlayers(match, 'home')
      .filter((q) => q !== p)
      .find((q) => Math.hypot(q.x - input.clickX, q.y - input.clickY) < 34);
    if (mate && hasBall) { passTo(match, p, mate, false); playKick(0.4); }
    else if (hasBall) { shootAt(match, p, input.clickX, input.clickY, 0.55); playKick(0.8); refreshControlled(); }
  }
}

// ---- the state machine ---------------------------------------------------

function updatePlay(dt) {
  match.frame++;
  match.halfElapsed += dt;
  if (match.crowdWave > 0) match.crowdWave = Math.max(0, match.crowdWave - dt * 0.4);
  if (match.crowdExcite > 0.2) match.crowdExcite = Math.max(0.2, match.crowdExcite - dt * 0.1);
  updateHuman(dt);
  updateTeamAI(match, 'home', match.auto ? null : controlled, dt);
  updateTeamAI(match, 'away', null, dt);
  // A pass that left the pitch before the receiver could trap it is still
  // the receiver's team-mates' job; loose balls get trapped by anyone near.
  for (const p of match.players) tryTrap(match, p);
  const outcome = updateBall(match, dt);
  if (outcome === 'goal') {
    playCheer(); playWhistle();
    refreshControlled();
  }
  if (match.phase === 'play') {
    if (match.half === 1 && match.halfElapsed >= CLOCK.halfRealSeconds) {
      match.halfElapsed = CLOCK.halfRealSeconds;
      startHalftime(match);
      playWhistle(true);
    } else if (match.half === 2 && match.halfElapsed >= CLOCK.halfRealSeconds) {
      match.halfElapsed = CLOCK.halfRealSeconds;
      startFulltime(match);
      playWhistle(true);
    }
  }
  if (match.ball.owner === null && Math.hypot(match.ball.vx, match.ball.vy) < 8 && match.ball.z === 0) {
    // A dead ball nobody chases (should not happen): nearest player collects.
    const near = match.players.reduce((a, b) =>
      Math.hypot(a.x - match.ball.x, a.y - match.ball.y) < Math.hypot(b.x - match.ball.x, b.y - match.ball.y) ? a : b);
    if (Math.hypot(near.x - match.ball.x, near.y - match.ball.y) < 40) giveBall(match, near);
  }
}

function update(dt) {
  time += dt;
  tickInput(input, dt);
  if (input.mutePressed) { match.muted = !match.muted; setMuted(match.muted); }
  if (input.pausePressed && (match.phase === 'play' || match.phase === 'paused')) {
    if (match.phase === 'play') { match.prevPhase = 'play'; match.phase = 'paused'; }
    else match.phase = match.prevPhase;
  }
  if (input.startPressed) {
    if (match.phase === 'title' || match.phase === 'fulltime') startMatch();
    else if (match.phase === 'halftime') { startSecondHalf(match); playWhistle(); }
  }
  if (match.phase === 'title' && shotStaged === '') {
    // Idle attract mode: keep the teams in formation behind the title.
    if (match.players.length === 0) setupKickoff(match, 'home');
  }
  if (shotStaged) { clearEdges(input); return; } // frozen scene: render only
  switch (match.phase) {
    case 'play': updatePlay(dt); break;
    case 'kickoff':
      match.phaseT += dt;
      if (match.phaseT >= TUNING.kickoffPause) {
        match.phase = 'play'; match.phaseT = 0; match.banner = null;
        refreshControlled();
      }
      break;
    case 'setpiece':
      match.phaseT += dt;
      if (match.phaseT >= TUNING.setpiecePause) {
        match.phase = 'play'; match.phaseT = 0; match.banner = null;
        refreshControlled();
      }
      break;
    case 'goal':
      match.phaseT += dt;
      if (match.phaseT >= TUNING.goalCelebrate) {
        const conceded = match.goalTeam === 'home' ? 'away' : 'home';
        setupKickoff(match, conceded);
        refreshControlled();
      }
      break;
    case 'halftime':
      match.phaseT += dt;
      if (match.phaseT >= TUNING.halftimePause && match.auto) startSecondHalf(match);
      break;
    case 'fulltime':
      match.phaseT += dt;
      if (match.auto && match.phaseT > 2) { /* stay on the full-time screen */ }
      break;
    default: break;
  }
  if (match.phase === 'play' && !match.auto) refreshControlled();
  clearEdges(input);
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  update(dt);
  render(ctx, match, crowd, match.auto ? null : controlled, time);
  requestAnimationFrame(frame);
}

// Title screen needs a formed-up pitch behind it — but a staged shot scene
// must stay exactly as shots.js set it.
if (!shotStaged) {
  setupKickoff(match, 'home');
  match.phase = 'title'; match.phaseT = 0; match.banner = null;
}
if (shotStaged) controlled = match.controlled || null;
else refreshControlled();
requestAnimationFrame(frame);

// ---- debug hooks for headless testing (not part of the game) --------------
window.__ember = {
  match, input,
  startMatch,
  state: () => ({
    phase: match.phase, half: match.half,
    clock: match.half === 1 ? match.halfElapsed * 0.5 : 45 + match.halfElapsed * 0.5,
    score: { ...match.score }, events: match.events.slice(-30),
    stats: { ...match.stats },
    ball: { x: match.ball.x, y: match.ball.y, z: match.ball.z, owner: match.ball.owner ? match.ball.owner.team + '#' + match.ball.owner.num : null, lastTouch: match.ball.lastTouch },
    controlled: controlled ? controlled.team + '#' + controlled.num : null,
  }),
  setAuto: (v) => { match.auto = !!v; refreshControlled(); },
  kickBall: (vx, vy, vz) => {
    const b = match.ball; b.owner = null; b.vx = vx; b.vy = vy; b.vz = vz || 0;
  },
  placeBall: (x, y, lastTouch) => {
    const b = match.ball; b.owner = null; b.x = x; b.y = y; b.z = 0; b.vx = 0; b.vy = 0; b.vz = 0;
    b.lastTouch = lastTouch || 'home'; match.lastTouch = b.lastTouch;
  },
};

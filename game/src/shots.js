// Ember Cup — deterministic screenshot scenes: ?shot=cover|kickoff|goal|
// fulltime&seed=N stages the same match state every time, so screenshots
// are reproducible renders of the game's own code.

import { CLOCK, PITCH, PITCH_CX, PITCH_CY } from './config.js';
import { awardGoal, createMatch, setupKickoff, teamPlayers } from './world.js';
import { mulberry32 } from './crowd.js';

function scatterPlayers(match, rand, spread) {
  for (const p of match.players) {
    if (p.role === 'GK') continue;
    p.x += (rand() - 0.5) * spread;
    p.y += (rand() - 0.5) * spread;
    p.x = Math.max(PITCH.x0 + 12, Math.min(PITCH.x1 - 12, p.x));
    p.y = Math.max(PITCH.y0 + 12, Math.min(PITCH.y1 - 12, p.y));
  }
}

// Cover: second half, 67:23, Harbour Lights 1–0 up, a shot flying at the
// Ember goal with the keeper diving and attackers crowding the box.
function stageCover(match, rand) {
  match.half = 2;
  match.halfElapsed = (67 + 23 / 60 - 45) / 0.5;
  match.score = { home: 1, away: 0 };
  match.phase = 'play';
  setupKickoff(match, 'away');
  match.phase = 'play'; match.phaseT = 0; match.banner = null;
  const ball = match.ball;
  const shooter = teamPlayers(match, 'home').find((p) => p.role === 'FW');
  shooter.x = PITCH.x0 + 330; shooter.y = PITCH_CY - 42;
  shooter.face = Math.PI; shooter.kickAnim = 0.2;
  const keeper = teamPlayers(match, 'away').find((p) => p.role === 'GK');
  keeper.x = PITCH.x0 + 62; keeper.y = PITCH_CY + 18;
  keeper.diveT = 0.5; keeper.diveX = -60; keeper.diveY = -190;
  // The shot: a rising ball halfway to the left-hand goal, shadow glued below.
  ball.owner = null;
  ball.x = PITCH.x0 + 210; ball.y = PITCH_CY - 26; ball.z = 20;
  ball.vx = -260; ball.vy = 30; ball.vz = 40; ball.lastTouch = 'home';
  // Attackers and defenders crowd the box around the ball.
  const home = teamPlayers(match, 'home');
  home[1].x = PITCH.x0 + 250; home[1].y = PITCH_CY + 52;
  home[2].x = PITCH.x0 + 300; home[2].y = PITCH_CY - 88;
  home[3].x = PITCH.x0 + 380; home[3].y = PITCH_CY + 8;
  const away = teamPlayers(match, 'away');
  away[1].x = PITCH.x0 + 190; away[1].y = PITCH_CY + 78;
  away[2].x = PITCH.x0 + 150; away[2].y = PITCH_CY - 70;
  away[3].x = PITCH.x0 + 280; away[3].y = PITCH_CY - 12;
  away[3].face = 0;
  match.charge = 0.8; match.charging = true;
  match.crowdExcite = 0.9; match.crowdWave = 0.5;
  match.controlled = shooter;
}

// Kickoff: the opening whistle, 0–0, 00:00, both teams in formation.
function stageKickoff(match) {
  match.half = 1; match.halfElapsed = 0;
  match.score = { home: 0, away: 0 };
  setupKickoff(match, 'home');
  match.phaseT = 0.4;
  match.controlled = teamPlayers(match, 'home').find((p) => p.role === 'FW');
}

// Goal: the ball in the net, GOAL! banner, Harbour Lights celebrating.
function stageGoal(match, rand) {
  match.half = 1; match.halfElapsed = 23.7 / 0.5;
  match.score = { home: 0, away: 0 };
  setupKickoff(match, 'home');
  match.phase = 'play'; match.phaseT = 0;
  const ball = match.ball;
  ball.owner = null;
  ball.x = PITCH.x1 - 8; ball.y = PITCH_CY + 10; ball.z = 0;
  ball.vx = 0; ball.vy = 0; ball.vz = 0; ball.lastTouch = 'home';
  awardGoal(match, PITCH.x1);
  match.phaseT = 1.2;
  const scorer = match.goalScorer;
  if (scorer) {
    scorer.x = PITCH.x1 - 150; scorer.y = PITCH_CY + 30;
    scorer.celebrate = true; scorer.face = Math.PI / 2;
  }
  const keeper = teamPlayers(match, 'away').find((p) => p.role === 'GK');
  keeper.x = PITCH.x1 - 60; keeper.y = PITCH_CY + 60;
  keeper.diveT = 0.4; keeper.diveX = 40; keeper.diveY = 120;
  scatterPlayers(match, rand, 60);
  match.crowdWave = 1; match.crowdExcite = 1;
  match.controlled = scorer;
}

// Full time: 90:00, Harbour Lights 2–1, the cup won.
function stageFulltime(match) {
  match.half = 2; match.halfElapsed = CLOCK.halfRealSeconds;
  match.score = { home: 2, away: 1 };
  setupKickoff(match, 'home');
  match.phase = 'fulltime'; match.phaseT = 0;
  match.banner = 'FULL TIME';
  match.bannerSub = 'Harbour Lights win the Ember Cup!';
  match.crowdWave = 1; match.crowdExcite = 1;
  for (const p of teamPlayers(match, 'home')) p.celebrate = true;
}

// Note: main.js freezes match simulation while a shot is staged (only the
// crowd and the clock display animate), so these scenes stay exactly as set.
export function applyShot(match, name, seed) {
  const rand = mulberry32(seed || 7);
  if (name === 'cover') stageCover(match, rand);
  else if (name === 'kickoff') stageKickoff(match);
  else if (name === 'goal') stageGoal(match, rand);
  else if (name === 'fulltime') stageFulltime(match);
  return match;
}

export function parseShotParams(search) {
  const params = new URLSearchParams(search || '');
  return {
    shot: params.get('shot') || '',
    seed: Number.parseInt(params.get('seed') || '7', 10) || 7,
    auto: params.get('auto') === '1',
  };
}

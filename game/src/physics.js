// Ember Cup — ball physics: rolling, flying, posts, traps, passes and shots.
// One job only: how the ball moves and changes hands.

import { PITCH, PITCH_CX, PITCH_CY, TUNING } from './config.js';
import { awardDeadBall, awardGoal, awardThrowIn, otherTeam } from './world.js';

export const BALL_R = 9;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

// A loose ball touching a post bounces off it. Posts stand at the four
// corners of the two goal mouths and only stop a low ball.
function bounceOffPosts(ball) {
  if (ball.z > PITCH.crossbarZ) return;
  for (const gx of [PITCH.x0, PITCH.x1]) {
    for (const gy of [PITCH_CY - PITCH.goalHalf, PITCH_CY + PITCH.goalHalf]) {
      const dx = ball.x - gx, dy = ball.y - gy;
      const d = Math.hypot(dx, dy);
      const min = BALL_R + PITCH.postRadius;
      if (d > 0.01 && d < min) {
        const nx = dx / d, ny = dy / d;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 2 * dot * nx; ball.vy -= 2 * dot * ny;
          ball.vx *= 0.72; ball.vy *= 0.72;
        }
        ball.x = gx + nx * min; ball.y = gy + ny * min;
      }
    }
  }
}

// Returns 'goal' | 'dead' | 'throw' | null. Goal-line crossings are decided
// HERE and only here: a ball that crosses the line never bounces back.
export function checkOutOfBounds(match) {
  const ball = match.ball;
  if (ball.x < PITCH.x0 - 2 || ball.x > PITCH.x1 + 2) {
    const goalX = ball.x < PITCH_CX ? PITCH.x0 : PITCH.x1;
    const inMouth = Math.abs(ball.y - PITCH_CY) < PITCH.goalHalf - 2;
    if (inMouth && ball.z < PITCH.crossbarZ) return awardGoal(match, goalX), 'goal';
    return awardDeadBall(match, goalX), 'dead';
  }
  if (ball.y < PITCH.y0 - 2 || ball.y > PITCH.y1 + 2) {
    awardThrowIn(match, ball.x, ball.y);
    return 'throw';
  }
  return null;
}

export function updateBall(match, dt) {
  const ball = match.ball;
  if (ball.owner) {
    // Glued to its owner's feet, just ahead of them.
    const o = ball.owner;
    ball.x = o.x + Math.cos(o.face) * 15;
    ball.y = o.y + Math.sin(o.face) * 15;
    ball.z = 0; ball.vx = 0; ball.vy = 0; ball.vz = 0;
    return null;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const fr = ball.z > 1 ? TUNING.ballAirFriction : TUNING.ballFriction;
  const damp = Math.max(0, 1 - fr * dt);
  ball.vx *= damp; ball.vy *= damp;
  if (Math.hypot(ball.vx, ball.vy) < 6) { ball.vx = 0; ball.vy = 0; }
  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= TUNING.ballGravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = ball.vz < -60 ? -ball.vz * 0.42 : 0;
    }
  }
  bounceOffPosts(ball);
  return checkOutOfBounds(match);
}

// A free ball close to a player who is not sliding past it gets trapped —
// except by the player who just kicked it: without this guard the passer
// re-traps their own pass on the same frame (the ball starts glued to their
// feet), so no pass ever leaves and a keeper dribbles the ball end to end.
export function tryTrap(match, player) {
  const ball = match.ball;
  if (ball.owner || ball.z > 14) return false;
  if (ball.kickedBy === player && match.frame - (ball.kickedAtFrame || 0) < 25) return false;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 620) return false;
  const d = Math.hypot(ball.x - player.x, ball.y - player.y);
  if (d < TUNING.trapRadius + (speed > 300 ? 4 : 0)) {
    ball.owner = player; ball.vx = 0; ball.vy = 0; ball.vz = 0; ball.z = 0;
    ball.lastTouch = player.team; match.lastTouch = player.team;
    ball.kickedBy = null;
    return true;
  }
  return false;
}

export function giveBall(match, player) {
  const ball = match.ball;
  ball.owner = player; ball.vx = 0; ball.vy = 0; ball.vz = 0; ball.z = 0;
  ball.lastTouch = player.team; match.lastTouch = player.team;
}

export function looseBall(match, vx, vy, vz, team) {
  const ball = match.ball;
  ball.owner = null; ball.vx = vx; ball.vy = vy; ball.vz = vz || 0;
  ball.lastTouch = team; match.lastTouch = team;
}

// Pass, through ball and shot: the three ways a ball leaves a player's feet.
import { attackedGoal, teamPlayers } from './world.js';

export function passTo(match, passer, target, through) {
  const ball = match.ball;
  const lead = through ? TUNING.passLead : 0.12;
  const tx = target.x + (target.vx || 0) * lead + (through ? (target.x - passer.x) * 0.25 : 0);
  const ty = target.y + (target.vy || 0) * lead + (through ? (target.y - passer.y) * 0.25 : 0);
  const dx = tx - ball.x, dy = ty - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const speed = through ? TUNING.throughSpeed : TUNING.passSpeed;
  passer.face = Math.atan2(dy, dx);
  passer.kickAnim = 0.22;
  ball.kickedBy = passer; ball.kickedAtFrame = match.frame;
  looseBall(match, (dx / d) * speed, (dy / d) * speed, 0, passer.team);
  return target;
}

// Best team-mate to pass to in roughly direction `angle` (radians).
// Returns { player, score }; mates crowded by an opponent score badly,
// so the ball is not passed straight into a defender.
export function bestPassTarget(match, passer, angle) {
  const mates = teamPlayers(match, passer.team).filter((p) => p !== passer);
  let best = null, bestScore = -1e9;
  for (const m of mates) {
    const dx = m.x - passer.x, dy = m.y - passer.y;
    const d = Math.hypot(dx, dy) || 1;
    const ang = Math.atan2(dy, dx);
    let diff = Math.abs(ang - angle);
    if (diff > Math.PI) diff = 2 * Math.PI - diff;
    let score = Math.cos(diff) * 2 - d / 700;
    const nearestFoe = match.players
      .filter((p) => p.team !== passer.team)
      .reduce((b, p) => Math.min(b, Math.hypot(p.x - m.x, p.y - m.y)), 1e9);
    if (nearestFoe < 55) score -= (55 - nearestFoe) / 25;
    if (score > bestScore) { bestScore = score; best = m; }
  }
  return { player: best, score: bestScore };
}

// Shoot at a point (a goal corner, or the mouse). Power 0..1 lifts the ball.
export function shootAt(match, shooter, tx, ty, power) {
  const ball = match.ball;
  const dx = tx - ball.x, dy = ty - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const speed = TUNING.shotBase + TUNING.shotPower * power;
  shooter.face = Math.atan2(dy, dx);
  shooter.kickAnim = 0.28;
  match.stats.shots++;
  match.stats.shotsBy[shooter.team]++;
  ball.kickedBy = shooter; ball.kickedAtFrame = match.frame;
  looseBall(
    match,
    (dx / d) * speed, (dy / d) * speed,
    TUNING.shotLift + TUNING.shotLiftPower * power,
    shooter.team,
  );
}

// Shoot at the far post of the goal this player attacks. AI shots carry a
// little error, so some fly wide and produce corners and goal kicks.
export function shootAtGoal(match, shooter, power) {
  const goal = attackedGoal(match, shooter.team);
  const farY = PITCH_CY + (shooter.y < PITCH_CY ? 44 : -44) + (Math.random() - 0.5) * 112;
  shootAt(match, shooter, goal.x, farY, power);
}

// A slide tackle: if an opponent's ball is in reach, it comes loose.
export function slideSteal(match, tackler) {
  const ball = match.ball;
  if (!ball.owner || ball.owner.team === tackler.team) return false;
  const d = Math.hypot(ball.owner.x - tackler.x, ball.owner.y - tackler.y);
  if (d < TUNING.stealRadius + 16) {
    const o = ball.owner;
    ball.kickedBy = tackler; ball.kickedAtFrame = match.frame;
    looseBall(match, (o.x - tackler.x) * 2.2, (o.y - tackler.y) * 2.2, 0, tackler.team);
    return true;
  }
  return false;
}

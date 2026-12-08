// Ember Cup — artificial intelligence: team-mates, opponents and keepers.
// One job only: decide where every non-controlled player runs and when the
// AI with the ball passes, dribbles or shoots.

import { PITCH, PITCH_CX, PITCH_CY, TUNING } from './config.js';
import { attackedGoal, defendedGoal, keeperOf, otherTeam, teamPlayers } from './world.js';
import { bestPassTarget, passTo, shootAtGoal } from './physics.js';

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

// Steer a player toward a point at up to `speed`, with smooth acceleration.
export function steer(player, tx, ty, speed, dt) {
  const dx = tx - player.x, dy = ty - player.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) { player.vx *= 0.8; player.vy *= 0.8; return; }
  // Full speed until close, then ease in: capping speed by distance made a
  // chaser crawl behind a moving carrier it could never catch.
  const want = d > 24 ? speed : speed * (d / 24);
  player.vx += ((dx / d) * want - player.vx) * Math.min(1, 8 * dt);
  player.vy += ((dy / d) * want - player.vy) * Math.min(1, 8 * dt);
  player.face = Math.atan2(player.vy, player.vx);
  player.runPhase += dt * Math.hypot(player.vx, player.vy) * 0.06;
}

function movePlayer(player, dt) {
  player.x = clamp(player.x + player.vx * dt, PITCH.x0 - 26, PITCH.x1 + 26);
  player.y = clamp(player.y + player.vy * dt, PITCH.y0 - 16, PITCH.y1 + 16);
  if (player.kickAnim > 0) player.kickAnim -= dt;
}

// Where an off-ball outfield player should stand: home spot pulled toward
// the ball when their team has it, or goal-side of the ball when defending.
function supportSpot(match, player) {
  const ball = match.ball;
  const hasBall = ball.owner && ball.owner.team === player.team;
  const dir = player.team === 'home'
    ? (match.half === 1 ? 1 : -1) : (match.half === 1 ? -1 : 1);
  const pull = hasBall ? 0.55 : 0.18;
  const tx = player.homeX + (ball.x - player.homeX) * pull + dir * (hasBall ? 110 : -30);
  const ty = player.homeY + (ball.y - player.homeY) * pull;
  return { x: clamp(tx, PITCH.x0 + 10, PITCH.x1 - 10), y: clamp(ty, PITCH.y0 + 10, PITCH.y1 - 10) };
}

// The keeper shadows the ball along the goal line and dives at fast shots.
export function updateKeeper(match, keeper, dt) {
  const ball = match.ball;
  const goal = defendedGoal(match, keeper.team);
  const gx = goal.x + (goal.x < PITCH_CX ? 26 : -26);
  if (keeper.diveT > 0) {
    keeper.diveT -= dt;
    // Track the ball's predicted crossing point every frame and stop on it,
    // instead of sliding past it at full speed.
    const speed = Math.hypot(ball.vx, ball.vy) || 1;
    const t = clamp(Math.abs(ball.x - goal.x) / speed, 0.05, 1);
    const iy = clamp(ball.y + ball.vy * t, PITCH_CY - 68, PITCH_CY + 68);
    const dx = gx - keeper.x, dy = iy - keeper.y;
    const d = Math.hypot(dx, dy);
    if (d < 16) { keeper.diveT = 0; keeper.vx = 0; keeper.vy = 0; }
    else {
      const step = Math.min(d, TUNING.keeperDiveSpeed * dt);
      keeper.x += (dx / d) * step;
      keeper.y += (dy / d) * step;
    }
    keeper.x = clamp(keeper.x, PITCH.x0 - 20, PITCH.x1 + 20);
    keeper.y = clamp(keeper.y, PITCH.y0 - 10, PITCH.y1 + 10);
    // A diving keeper's body blocks the ball: parry it away.
    if (!ball.owner && ball.z < 24 && Math.hypot(ball.x - keeper.x, ball.y - keeper.y) < 26) {
      ball.vx = -ball.vx * 0.35 + (goal.x < PITCH_CX ? 120 : -120);
      ball.vy = (ball.y - PITCH_CY) * 2.2 + (Math.random() - 0.5) * 120;
      ball.vz = 130;
      ball.lastTouch = keeper.team;
    }
    return;
  }
  const targetY = clamp(PITCH_CY + (ball.y - PITCH_CY) * 0.42, PITCH_CY - 62, PITCH_CY + 62);
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  const headingToGoal = ball.owner === null && ballSpeed > 260 &&
    ((goal.x < PITCH_CX && ball.vx < 0) || (goal.x > PITCH_CX && ball.vx > 0));
  if (headingToGoal && Math.abs(ball.x - goal.x) < TUNING.keeperReact + 90) {
    const t = clamp(Math.abs(ball.x - goal.x) / Math.max(1, ballSpeed), 0.05, 1);
    const iy = clamp(ball.y + ball.vy * t, PITCH_CY - 68, PITCH_CY + 68);
    keeper.diveT = 0.55;
    keeper.diveX = (gx - keeper.x) * 1.2;
    keeper.diveY = (iy - keeper.y) * 3.2;
    const dl = Math.hypot(keeper.diveX, keeper.diveY) || 1;
    const sp = TUNING.keeperDiveSpeed;
    keeper.diveX = (keeper.diveX / dl) * sp;
    keeper.diveY = (keeper.diveY / dl) * sp;
    return;
  }
  steer(keeper, gx, targetY, TUNING.keeperSpeed, dt);
  movePlayer(keeper, dt);
}

// The AI ball carrier: dribble upfield, pass when pressed or a mate is open,
// shoot when the goal is close. Returns nothing; acts through physics.
export function updateCarrier(match, carrier, dt) {
  carrier.aiT -= dt;
  if (carrier.aiT > 0) return;
  carrier.aiT = TUNING.aiThink;
  const ball = match.ball;
  // A keeper who catches the ball distributes at once, never dribbles out.
  if (carrier.role === 'GK') {
    const pick = bestPassTarget(match, carrier, Math.atan2(attackedGoal(match, carrier.team).y - carrier.y, attackedGoal(match, carrier.team).x - carrier.x));
    if (pick.player) { passTo(match, carrier, pick.player, false); return; }
  }
  const goal = attackedGoal(match, carrier.team);
  const goalDist = Math.hypot(goal.x - carrier.x, goal.y - carrier.y);
  const nearestFoe = match.players
    .filter((p) => p.team !== carrier.team)
    .reduce((best, p) => {
      const d = Math.hypot(p.x - carrier.x, p.y - carrier.y);
      return d < best.d ? { p, d } : best;
    }, { p: null, d: 1e9 });
  const pressed = nearestFoe.d < 46;
  if (goalDist < 360 || (goalDist < 420 && pressed)) {
    shootAtGoal(match, carrier, goalDist < 190 ? 0.85 : 0.6);
    return;
  }
  const pick = bestPassTarget(match, carrier, Math.atan2(goal.y - carrier.y, goal.x - carrier.x));
  const mateOpen = pick.player && Math.hypot(pick.player.x - carrier.x, pick.player.y - carrier.y) > 90;
  // Pressed: usually pass, but not into a marked mate and not every time —
  // sometimes the carrier swerves past instead. Unpressed: pass only to a
  // genuinely open mate, otherwise keep dribbling.
  if (pick.player && pick.score > -1.6 && (pressed ? Math.random() < 0.45 : (mateOpen && Math.random() < 0.2))) {
    passTo(match, carrier, pick.player, pressed && Math.random() < 0.4);
    return;
  }
}

// Dribbling runs EVERY frame (not only on think ticks): the carrier pushes
// toward goal, swerving away from the nearest defender. Keepers never
// dribble — they distribute and stay home.
export function dribbleCarrier(match, carrier, dt) {
  if (carrier.role === 'GK') return;
  const goal = attackedGoal(match, carrier.team);
  const nearestFoe = match.players
    .filter((p) => p.team !== carrier.team)
    .reduce((best, p) => {
      const d = Math.hypot(p.x - carrier.x, p.y - carrier.y);
      return d < best.d ? { p, d } : best;
    }, { p: null, d: 1e9 });
  const gx = goal.x, gy = PITCH_CY + (carrier.y < PITCH_CY ? 26 : -26);
  let ax = gx - carrier.x, ay = gy - carrier.y;
  if (nearestFoe.p) {
    ax += (carrier.x - nearestFoe.p.x) * 0.7;
    ay += (carrier.y - nearestFoe.p.y) * 0.7;
  }
  const d = Math.hypot(ax, ay) || 1;
  steer(carrier, carrier.x + (ax / d) * 60, carrier.y + (ay / d) * 60, TUNING.playerSpeed * 0.98, dt);
}

// One AI tick for a whole team: carrier acts, chaser presses, the rest hold
// shape. `controlled` is the human's player (home, unless auto mode).
export function updateTeamAI(match, team, controlled, dt) {
  const ball = match.ball;
  const players = teamPlayers(match, team);
  const keeper = keeperOf(match, team);
  for (const p of players) {
    if (p === keeper) {
      if (ball.owner === p) { updateCarrier(match, p, dt); if (ball.owner === p) dribbleCarrier(match, p, dt); movePlayer(p, dt); continue; }
      updateKeeper(match, p, dt); continue;
    }
    if (p === controlled) continue;
    if (ball.owner === p) { updateCarrier(match, p, dt); if (ball.owner === p) dribbleCarrier(match, p, dt); movePlayer(p, dt); continue; }
    const hasBall = ball.owner && ball.owner.team === team;
    if (!hasBall && !ball.owner) {
      // Loose ball: the nearest outfield player chases it.
      const chasers = players.filter((q) => q.role !== 'GK');
      const nearest = chasers.reduce((a, b) =>
        Math.hypot(a.x - ball.x, a.y - ball.y) < Math.hypot(b.x - ball.x, b.y - ball.y) ? a : b);
      if (p === nearest) {
        steer(p, ball.x, ball.y, TUNING.playerSpeed * 1.04, dt);
        movePlayer(p, dt);
        continue;
      }
    }
    if (!hasBall && ball.owner && ball.owner.team !== team) {
      // Defending: nearest player presses the carrier, others hold shape.
      const chasers = players.filter((q) => q.role !== 'GK');
      const nearest = chasers.reduce((a, b) =>
        Math.hypot(a.x - ball.owner.x, a.y - ball.owner.y) < Math.hypot(b.x - ball.owner.x, b.y - ball.owner.y) ? a : b);
      if (p === nearest) {
        steer(p, ball.owner.x, ball.owner.y, TUNING.playerSpeed * 1.02, dt);
        movePlayer(p, dt);
        continue;
      }
    }
    const spot = supportSpot(match, p);
    steer(p, spot.x, spot.y, TUNING.playerSpeed * 0.72, dt);
    movePlayer(p, dt);
  }
}

// The human's auto-switch: nearest home outfielder to the ball defends.
export function pickControlled(match) {
  const ball = match.ball;
  const field = teamPlayers(match, 'home').filter((p) => p.role !== 'GK');
  if (ball.owner && ball.owner.team === 'home') return ball.owner;
  return field.reduce((a, b) =>
    Math.hypot(a.x - ball.x, a.y - ball.y) < Math.hypot(b.x - ball.x, b.y - ball.y) ? a : b);
}

// Ember Cup — the brains of the nine players you do not control: teammates who
// hold their shape and offer for a pass, opponents who press, mark and shoot, and
// keepers who guard their line and dive at shots. Each returns a command in the
// same shape the keyboard produces, so the world never knows who is driving.
//
// A carrier who shoots aims at a corner of the goal (full up or down): aiming
// at the keeper's chest was saved almost every time, so the controlled shooter
// — whose shots go through the same carrier brain — could never score.

import { GOAL, PITCH, PITCH_CX, PITCH_CY, PLAYER } from './config.js';
import { blankCommand } from './input.js';
import { attackedGoal, defendedGoal, formationSpot, pickPassTarget } from './world.js';

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Steer toward a point: a unit direction, eased off as the player arrives. */
function seek(player, tx, ty, sprint) {
  const cmd = blankCommand();
  const dx = tx - player.x;
  const dy = ty - player.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) return cmd;
  const slow = Math.min(1, d / 60);
  cmd.mx = (dx / d) * slow;
  cmd.my = (dy / d) * slow;
  cmd.sprint = sprint && d > 90;
  return cmd;
}

/** The keeper: stand on the line between the ball and the goal, dive at real danger. */
function keeperCommand(world, keeper) {
  const ball = world.ball;
  const goal = defendedGoal(world, keeper.team);
  const cmd = blankCommand();
  // The keeper's post: on the bisector between ball and goal centre, a step off the line.
  const bx = ball.x - goal.x;
  const by = ball.y - goal.y;
  const bl = Math.hypot(bx, by) || 1;
  const px = goal.x + (bx / bl) * 34;
  const py = goal.y + (by / bl) * 34;
  // Only a loose ball flying at the goal makes the keeper dive; a carrier
  // nearby is held on the line instead, so the keeper is never dragged out.
  const flyingAtGoal = ball.owner === null
    && (goal.x - ball.x) * ball.vx > 0
    && Math.abs(ball.vx) > 350
    && Math.abs(ball.x - goal.x) < 340 && ball.z < 50;
  if (ball.owner === keeper) {
    // Keeper has it: roll it out to the nearest defender after a beat.
    const mate = world.players
      .filter((p) => p.team === keeper.team && p.role === 'DF')
      .sort((a, b) => dist(a, keeper) - dist(b, keeper))[0];
    if (mate) {
      cmd.passTap = true;
      cmd.passHoldTime = 0;
      // Aim the pass by facing the mate: the world picks the target from the facing.
      const dx = mate.x - keeper.x;
      const dy = mate.y - keeper.y;
      const d = Math.hypot(dx, dy) || 1;
      cmd.mx = dx / d;
      cmd.my = dy / d;
    }
    return cmd;
  }
  if (flyingAtGoal && ball.owner === null) {
    // Dive: race the ball's path to the goal line, committing to one guess.
    // The guess is drawn once per shot and then held: re-drawing it every
    // step let the errors average out and the keeper saved everything.
    // The dive target sits ON the line: aiming 10 px behind it made the keeper
    // slow down as he approached the line (he is clamped to the pitch) and
    // arrive a step too late on every shot once goals counted at the line.
    if (keeper.diveKey !== world.shots) {
      keeper.diveKey = world.shots;
      keeper.diveErr = (world.rng() - 0.5) * 50;
    }
    const t = Math.max(0, (goal.x - ball.x) / (ball.vx || 1));
    const iy = ball.y + ball.vy * Math.min(t, 0.6) + keeper.diveErr;
    const dive = seek(keeper, goal.x, iy, true);
    dive.burst = true;
    return dive;
  }
  return seek(keeper, px, py, false);
}

/** A carrier dribbles at goal, passes when pressed, shoots when in range. */
function carrierCommand(world, carrier) {
  const ball = world.ball;
  const goal = attackedGoal(world, carrier.team);
  const cmd = blankCommand();
  const goalDist = Math.hypot(goal.x - carrier.x, goal.y - carrier.y);
  const nearestFoe = world.players
    .filter((p) => p.team !== carrier.team)
    .sort((a, b) => dist(a, carrier) - dist(b, carrier))[0];
  const pressure = nearestFoe ? dist(nearestFoe, carrier) : 999;
  if (goalDist < PLAYER.shootRange - 20 && pressure > 55) {
    // In range with room: shoot at a corner, power by distance.
    // Full up/down aims at the far corner of the goal.
    cmd.shootRelease = true;
    cmd.shootPower = Math.min(1, 0.35 + (goalDist / PLAYER.shootRange) * 0.6);
    cmd.my = carrier.y < PITCH_CY ? -1 : 1;
    return cmd;
  }
  if (pressure < 34) {
    // Pressed: pass to the teammate with the most room.
    const target = pickPassTarget(world, carrier, { x: carrier.faceX, y: carrier.faceY });
    if (target) {
      cmd.passTap = true;
      cmd.passHoldTime = 0;
      const dx = target.x - carrier.x;
      const dy = target.y - carrier.y;
      const d = Math.hypot(dx, dy) || 1;
      cmd.mx = dx / d;
      cmd.my = dy / d;
      return cmd;
    }
  }
  // Dribble at goal, bending away from the nearest defender.
  let gx = goal.x;
  let gy = goal.y + (carrier.y < PITCH_CY ? 30 : -30);
  if (nearestFoe && pressure < 90) {
    const awayX = carrier.x - nearestFoe.x;
    const awayY = carrier.y - nearestFoe.y;
    const d = Math.hypot(awayX, awayY) || 1;
    gx += (awayX / d) * 60;
    gy += (awayY / d) * 60;
  }
  return seek(carrier, gx, gy, goalDist > 200);
}

/** One AI brain for a single player, given the whole world. */
export function aiCommand(world, player, dt) {
  void dt;
  const ball = world.ball;
  if (player.role === 'GK') return keeperCommand(world, player);

  const myTeamHasBall = ball.owner !== null && ball.owner.team === player.team;
  const iHaveBall = ball.owner === player;
  if (iHaveBall) return carrierCommand(world, player);

  const foes = world.players.filter((p) => p.team !== player.team);
  const nearestFoeToBall = foes
    .filter((p) => p.role !== 'GK')
    .sort((a, b) => dist(a, ball) - dist(b, ball))[0];
  const mates = world.players.filter((p) => p.team === player.team && p.role !== 'GK');
  const nearestMateToBall = mates
    .sort((a, b) => dist(a, ball) - dist(b, ball))[0];

  if (ball.owner === null) {
    // Loose ball: the nearest of my team chases it, the rest hold shape.
    if (player === nearestMateToBall) return seek(player, ball.x, ball.y, true);
    const spot = formationSpot(world, player);
    return seek(player, spot.x + (ball.x - PITCH_CX) * 0.18, spot.y + (ball.y - PITCH_CY) * 0.18, false);
  }

  if (myTeamHasBall) {
    // Support: push up into space, staying goal-side of the ball's line.
    const spot = formationSpot(world, player);
    const push = player.role === 'FW' ? 0.42 : player.role === 'MF' ? 0.3 : 0.16;
    const attack = player.team === 'home' ? world.homeAttack : -world.homeAttack;
    const sx = spot.x + attack * (ball.x - spot.x) * push;
    const sy = spot.y + (ball.y - spot.y) * push;
    // Keep width: drift away from the carrier so a pass has a lane.
    const carrier = ball.owner;
    const away = dist(player, carrier) < 90
      ? { x: player.x - carrier.x, y: player.y - carrier.y }
      : { x: 0, y: 0 };
    const ad = Math.hypot(away.x, away.y) || 1;
    return seek(player, sx + (away.x / ad) * 40, sy + (away.y / ad) * 40, false);
  }

  // Defending: the nearest presses the carrier, the next marks goal-side, the rest drop.
  if (player === nearestFoeToBall) {
    const cmd = seek(player, ball.x, ball.y, true);
    if (dist(player, ball.owner) < 42 && player.slideCd <= 0) cmd.slideTap = true;
    return cmd;
  }
  const goal = defendedGoal(world, player.team);
  const spot = formationSpot(world, player);
  const gx = goal.x + (spot.x - goal.x) * 0.55;
  const gy = goal.y + (spot.y - goal.y) * 0.55 + (ball.y - PITCH_CY) * 0.25;
  return seek(player, gx, gy, false);
}

export { GOAL };

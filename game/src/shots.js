// Ember Cup — the screenshot scenes behind ?shot=cover|kickoff|goal|fulltime.
// Each one plays the real rules forward from a fresh match with a seeded autopilot
// driving the controlled player, so the frame is what a real game looks like and
// the same seed always gives the same frame. The cover and goal scenes then pin
// the clock, the score and the ball to the exact moment the screenshot must show.
//
// The clock counts real seconds at half speed (90 real seconds = 45 game
// minutes), so a staged game minute M needs M * 2 real seconds on world.clock:
// 67:23 in the second half is 134.77 real seconds, and 63:12 is 126.4.

import { GOAL, PITCH, PITCH_CX, PITCH_CY, STEP } from './config.js';
import { blankCommand } from './input.js';
import {
  EVENT_FULLTIME, EVENT_GOAL, PHASE_FULLTIME, PHASE_GOAL, PHASE_PLAY, attackedGoal,
  startMatch, stepWorld,
} from './world.js';
import { SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_KICKOFF, SCREEN_PLAY } from './render.js';
import { crowdGoal } from './crowd.js';

const COVER_MINUTE = 67;
const MAX_SIM_SECONDS = 240;

/** Real seconds of play that display as `gameMinutes` on the clock. */
function realSecondsFor(gameMinutes) {
  return gameMinutes * 2;
}

/** Steer toward a point, easing off on arrival. */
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

/** Drive the controlled player the way a decent player would: chase, dribble, shoot. */
function autopilotCommand(world) {
  const ball = world.ball;
  const me = world.controlled;
  if (!me) return blankCommand();
  if (ball.owner === me) {
    const goal = attackedGoal(world, 'home');
    const goalDist = Math.hypot(goal.x - me.x, goal.y - me.y);
    if (goalDist < 280) {
      const cmd = blankCommand();
      cmd.shootRelease = true;
      cmd.shootPower = Math.min(1, 0.4 + (goalDist / 280) * 0.5);
      // Aim at the far corner: full up/down picks a side of the goal.
      cmd.my = me.y < PITCH_CY ? -1 : 1;
      return cmd;
    }
    return seek(me, goal.x, goal.y + (me.y < PITCH_CY ? 26 : -26), goalDist > 220);
  }
  if (ball.owner !== null && ball.owner.team === 'home') {
    // A teammate has it: offer support ahead of the ball.
    return seek(me, ball.x + 130 * world.homeAttack, ball.y + (me.y < PITCH_CY ? -70 : 70), false);
  }
  if (ball.owner !== null) {
    // Defending: press the carrier, slide when right on top of them.
    const cmd = seek(me, ball.owner.x, ball.owner.y, true);
    if (Math.hypot(me.x - ball.owner.x, me.y - ball.owner.y) < 40 && me.slideCd <= 0) cmd.slideTap = true;
    return cmd;
  }
  return seek(me, ball.x, ball.y, true);
}

/** Step the match forward with the autopilot until `stop` says enough. Returns events seen. */
function simulate(world, stop, limitSeconds) {
  let events = 0;
  const steps = Math.floor(limitSeconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const ev = stepWorld(world, autopilotCommand(world), STEP);
    events |= ev;
    if (stop(world, ev)) break;
  }
  return events;
}

/** Force a goal for `team` right now: ball in the net, celebration running. */
function forceGoal(world, team) {
  const goal = attackedGoal(world, team);
  world.score[team] += 1;
  world.goalTeam = team;
  world.phase = PHASE_GOAL;
  world.phaseT = 1.6;
  const ball = world.ball;
  ball.owner = null;
  ball.x = goal.x + (team === 'home' ? 12 : -12);
  ball.y = PITCH_CY - 18;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.lastTouch = world.players.find((p) => p.team === team && p.role === 'FW');
}

/** Place a player at a spot, facing a point — for staging a busy frame. */
function stagePlayer(player, x, y, lookX, lookY) {
  if (!player) return;
  player.x = x;
  player.y = y;
  player.hx = x;
  player.hy = y;
  player.vx = 0;
  player.vy = 0;
  const dx = lookX - x;
  const dy = lookY - y;
  const d = Math.hypot(dx, dy) || 1;
  player.faceX = dx / d;
  player.faceY = dy / d;
}

/**
 * Set `world` to the named scene (cover, kickoff, goal, fulltime; any other name is
 * kickoff) and return the screen to draw over it. `crowd` is told about goals so the
 * stands react in the frame.
 */
export function stageShot(name, world, crowd) {
  startMatch(world);
  if (name === 'kickoff') {
    return { screen: SCREEN_KICKOFF };
  }
  if (name === 'goal') {
    const events = simulate(world, (w, ev) => (ev & EVENT_GOAL) !== 0 || w.phase === PHASE_FULLTIME, 150);
    if ((events & EVENT_GOAL) === 0) {
      // No goal came in open play: stage one in the second half instead,
      // 63:12 on the clock — inside the second half's 45:00–90:00.
      world.clock = realSecondsFor(63 + 12 / 60);
      world.half = 2;
      world.homeAttack = -1;
      forceGoal(world, 'home');
    } else world.phaseT = Math.min(world.phaseT, 1.6);
    if (crowd) crowdGoal(crowd);
    return { screen: SCREEN_GOAL };
  }
  if (name === 'fulltime') {
    simulate(world, (w) => w.phase === PHASE_FULLTIME, 420);
    return { screen: SCREEN_FULLTIME };
  }
  // Cover: a second-half attack at 67:23, 1-0, the ball rising toward the
  // Rovers' goal with both teams crowded around it. In the second half home
  // attacks LEFT, so the attack is on the left goal — the away keeper defends
  // it, and the home keeper stays at the right goal he defends, far away.
  simulate(world, (w) => w.clock >= realSecondsFor(COVER_MINUTE), MAX_SIM_SECONDS);
  world.score = { home: 1, away: 0 };
  world.clock = realSecondsFor(COVER_MINUTE + 23 / 60);
  world.half = 2;
  world.homeAttack = -1;
  world.phase = PHASE_PLAY;
  const ball = world.ball;
  ball.owner = null;
  ball.x = PITCH.x + 250;
  ball.y = PITCH_CY + 26;
  ball.z = 52;
  ball.vx = -540;
  ball.vy = -46;
  ball.vz = 60;
  ball.lastTouch = world.controlled;
  const goalX = PITCH.x;
  const me = world.controlled;
  if (me) {
    // The shooter, just after striking it, watching the ball fly.
    stagePlayer(me, ball.x + 70, ball.y + 40, goalX, PITCH_CY);
  }
  const mate = world.players.find((p) => p.team === 'home' && p.role === 'MF');
  stagePlayer(mate, ball.x + 150, ball.y - 62, ball.x, ball.y);
  const support = world.players.find((p) => p.team === 'home' && p.role === 'DF' && p.num === 2);
  stagePlayer(support, ball.x + 190, ball.y + 96, ball.x, ball.y);
  const defenders = world.players.filter((p) => p.team === 'away' && p.role === 'DF');
  stagePlayer(defenders[0], ball.x + 44, ball.y - 58, ball.x, ball.y);
  stagePlayer(defenders[1], ball.x - 34, ball.y + 92, ball.x, ball.y);
  const awayMid = world.players.find((p) => p.team === 'away' && p.role === 'MF');
  stagePlayer(awayMid, ball.x + 120, ball.y + 130, ball.x, ball.y);
  const keeper = world.players.find((p) => p.team === 'away' && p.role === 'GK');
  stagePlayer(keeper, PITCH.x + 34, PITCH_CY + 10, ball.x, ball.y);
  if (crowd) crowd.excitement = 0.85;
  return { screen: SCREEN_PLAY };
}

export { EVENT_FULLTIME, GOAL };

// Ember Cup — the screenshot scenes behind ?shot=cover|kickoff|goal|fulltime.
// Each one plays the real rules forward from a fresh match with a seeded autopilot
// driving the controlled player, so the frame is what a real game looks like and
// the same seed always gives the same frame. The cover and goal scenes then pin
// the clock, the score and the ball to the exact moment the screenshot must show.

import { GOAL, PITCH, PITCH_CX, PITCH_CY, STEP } from './config.js';
import { blankCommand } from './input.js';
import {
  EVENT_FULLTIME, EVENT_GOAL, PHASE_FULLTIME, PHASE_GOAL, attackedGoal,
  startMatch, stepWorld,
} from './world.js';
import { SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_KICKOFF, SCREEN_PLAY } from './render.js';
import { crowdGoal } from './crowd.js';

const COVER_MINUTE = 67;
const MAX_SIM_SECONDS = 240;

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
      cmd.my = me.y < PITCH_CY ? -0.4 : 0.4;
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
      // No goal came in open play: stage one in the second half instead.
      world.clock = 63 + 12 / 60;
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
  // Cover: a second-half attack, 1-0, the ball rising toward the Rovers' goal.
  simulate(world, (w) => w.clock >= COVER_MINUTE, MAX_SIM_SECONDS);
  world.score = { home: 1, away: 0 };
  world.clock = COVER_MINUTE + 23 / 60;
  world.half = 2;
  const ball = world.ball;
  ball.owner = null;
  ball.x = PITCH.x + PITCH.w - 250;
  ball.y = PITCH_CY + 26;
  ball.z = 52;
  ball.vx = 540;
  ball.vy = -46;
  ball.vz = 60;
  ball.lastTouch = world.controlled;
  const me = world.controlled;
  if (me) {
    me.x = ball.x - 70;
    me.y = ball.y + 40;
    me.vx = 0;
    me.vy = 0;
  }
  const keeper = world.players.find((p) => p.team === 'away' && p.role === 'GK');
  if (keeper) {
    keeper.x = PITCH.x + PITCH.w - 34;
    keeper.y = PITCH_CY + 10;
  }
  if (crowd) crowd.excitement = 0.85;
  return { screen: SCREEN_PLAY };
}

export { EVENT_FULLTIME, GOAL };

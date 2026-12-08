// Ember Cup — the match itself: teams, the clock, kickoffs, goals, halves and
// full-time, plus passing, shooting, tackling and the ball changing hands.
// Rendering, crowd and sound live elsewhere; this file only decides what happens.
//
// Attack direction is the one fact every goal-line decision hangs on: home
// attacks right in the first half (homeAttack = +1) and left in the second
// (homeAttack = -1), and away always attacks the opposite goal. A goal belongs
// to whichever team attacks the goal the ball entered — never to a fixed side.

import {
  BALL, BREAK_SECONDS, CELEBRATE_SECONDS, CLUBS, FORMATION, FULL_SECONDS,
  GOAL, HALF_SECONDS, PITCH, PITCH_CX, PITCH_CY, PLAYER, createRng,
} from './config.js';
import { bounceOffPosts, clampToPitch, stepBall } from './physics.js';
import { aiCommand } from './ai.js';

export const EVENT_GOAL = 1;
export const EVENT_HALFTIME = 2;
export const EVENT_FULLTIME = 4;
export const EVENT_KICK = 8;
export const EVENT_SAVE = 16;
export const EVENT_WHISTLE = 32;
export const EVENT_TACKLE = 64;

export const PHASE_TITLE = 'title';
export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_HALFTIME = 'halftime';
export const PHASE_FULLTIME = 'fulltime';
export const PHASE_DEADBALL = 'deadball';

/** A fresh match, staged for kickoff but not started. */
export function createWorld(seed) {
  const world = {
    rng: createRng(seed),
    players: [],
    ball: { x: PITCH_CX, y: PITCH_CY, z: 0, vx: 0, vy: 0, vz: 0, owner: null, lastTouch: null },
    clock: 0,
    half: 1,
    score: { home: 0, away: 0 },
    phase: PHASE_TITLE,
    phaseT: 0,
    /** +1 when home attacks the right goal, -1 in the second half. */
    homeAttack: 1,
    controlled: null,
    goalTeam: null,
    deadball: null,
    shots: 0,
  };
  for (const team of ['home', 'away']) {
    for (let i = 0; i < FORMATION.length; i += 1) {
      const spot = FORMATION[i];
      world.players.push({
        team, role: spot.role, num: spot.num,
        x: PITCH_CX, y: PITCH_CY, vx: 0, vy: 0,
        hx: PITCH_CX, hy: PITCH_CY,
        faceX: team === 'home' ? 1 : -1, faceY: 0,
        stamina: PLAYER.staminaMax,
        slideT: 0, slideCd: 0, stumble: 0,
        sprinting: false, controlled: false,
      });
    }
  }
  world.controlled = world.players.find((p) => p.team === 'home' && p.role === 'FW');
  world.controlled.controlled = true;
  placeForKickoff(world, 'home');
  // Staged for kickoff, but the title screen shows first: the match starts on Enter.
  world.phase = PHASE_TITLE;
  return world;
}

/** Where a player stands in formation, given which way their team attacks. */
export function formationSpot(world, player) {
  const frac = FORMATION.find((f) => f.role === player.role && f.num === player.num) ?? FORMATION[0];
  const attack = player.team === 'home' ? world.homeAttack : -world.homeAttack;
  const fx = attack > 0 ? frac.x : 1 - frac.x;
  return {
    x: PITCH.x + fx * PITCH.w,
    y: PITCH.y + frac.y * PITCH.h,
  };
}

/** Which way a team attacks: +1 toward the right goal, -1 toward the left. */
export function attackDir(world, team) {
  return team === 'home' ? world.homeAttack : -world.homeAttack;
}

/** The team attacking the goal on the given side: 'left' or 'right'. */
export function teamAttackingGoal(world, side) {
  const homeAttacksSide = (side === 'left') === (world.homeAttack < 0);
  return homeAttacksSide ? 'home' : 'away';
}

/** The team defending the goal on the given side: 'left' or 'right'. */
export function teamDefendingGoal(world, side) {
  return teamAttackingGoal(world, side) === 'home' ? 'away' : 'home';
}

/**
 * Put both teams on their formation spots for a kickoff to `team`.
 * The taker stands right beside the ball and already owns it, and their home
 * spot is that kickoff spot — so the kickoff walk-in never drags them away
 * from the ball before play starts. Their partner drops just behind.
 */
export function placeForKickoff(world, team) {
  for (const player of world.players) {
    const spot = formationSpot(world, player);
    player.hx = spot.x;
    player.hy = spot.y;
    player.x = spot.x;
    player.y = spot.y;
    player.vx = 0;
    player.vy = 0;
    player.stamina = PLAYER.staminaMax;
    player.slideT = 0;
    player.slideCd = 0;
    player.stumble = 0;
  }
  const taker = world.players.find((p) => p.team === team && p.role === 'FW');
  const partner = world.players.find((p) => p.team === team && p.role === 'MF');
  const dir = attackDir(world, team);
  taker.x = PITCH_CX - dir * 24;
  taker.y = PITCH_CY;
  taker.hx = taker.x;
  taker.hy = taker.y;
  taker.faceX = dir;
  taker.faceY = 0;
  partner.x = PITCH_CX - dir * 72;
  partner.y = PITCH_CY;
  partner.hx = partner.x;
  partner.hy = partner.y;
  partner.faceX = dir;
  partner.faceY = 0;
  const ball = world.ball;
  ball.x = PITCH_CX;
  ball.y = PITCH_CY;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.owner = taker;
  ball.lastTouch = taker;
  world.phase = PHASE_KICKOFF;
  world.phaseT = 1.4;
  pickControlled(world);
}

/** The home outfield player nearest the ball becomes the controlled one. */
export function pickControlled(world) {
  const ball = world.ball;
  let best = null;
  let bestDist = Infinity;
  for (const player of world.players) {
    if (player.team !== 'home' || player.role === 'GK') continue;
    const d = Math.hypot(player.x - ball.x, player.y - ball.y);
    if (d < bestDist) {
      bestDist = d;
      best = player;
    }
  }
  if (best !== null && best !== world.controlled) {
    if (world.controlled) world.controlled.controlled = false;
    world.controlled = best;
    best.controlled = true;
  }
}

/** The goal a team attacks: its x edge and the centre of its mouth. */
export function attackedGoal(world, team) {
  const attack = attackDir(world, team);
  const x = attack > 0 ? PITCH.x + PITCH.w : PITCH.x;
  return { x, y: PITCH_CY, dir: attack };
}

/** The goal a team defends: its x edge and the centre of its mouth. */
export function defendedGoal(world, team) {
  const attack = attackDir(world, team);
  const x = attack > 0 ? PITCH.x : PITCH.x + PITCH.w;
  return { x, y: PITCH_CY, dir: -attack };
}

function teammates(world, player) {
  return world.players.filter((p) => p.team === player.team && p !== player);
}

/** Pick a pass target: the teammate best aligned with `dir`, or the nearest one. */
export function pickPassTarget(world, passer, dir) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of teammates(world, passer)) {
    if (mate.role === 'GK') continue;
    const dx = mate.x - passer.x;
    const dy = mate.y - passer.y;
    const dist = Math.hypot(dx, dy) || 1;
    const align = (dx * dir.x + dy * dir.y) / dist;
    const score = align * 2 - dist / 600;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

function passBall(world, passer, target, through) {
  const ball = world.ball;
  let tx = target.x;
  let ty = target.y;
  if (through) {
    tx += target.vx * 0.7 + (target.x - passer.x) * 0.35;
    ty += target.vy * 0.7 + (target.y - passer.y) * 0.35;
  } else {
    tx += target.vx * PLAYER.passLead;
    ty += target.vy * PLAYER.passLead;
  }
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const dist = Math.hypot(dx, dy) || 1;
  const speed = through ? PLAYER.passSpeed * 1.25 : PLAYER.passSpeed;
  ball.vx = (dx / dist) * speed;
  ball.vy = (dy / dist) * speed;
  ball.vz = 0;
  ball.owner = null;
  ball.lastTouch = passer;
  passer.faceX = dx / dist;
  passer.faceY = dy / dist;
  return EVENT_KICK;
}

function shootBall(world, shooter, aimX, aimY, power) {
  const ball = world.ball;
  const dx = aimX - ball.x;
  const dy = aimY - ball.y;
  const dist = Math.hypot(dx, dy) || 1;
  const speed = PLAYER.shootMin + (PLAYER.shootMax - PLAYER.shootMin) * power;
  ball.vx = (dx / dist) * speed;
  ball.vy = (dy / dist) * speed;
  ball.vz = 30 + 150 * power;
  ball.owner = null;
  ball.lastTouch = shooter;
  shooter.faceX = dx / dist;
  shooter.faceY = dy / dist;
  world.shots += 1;
  return EVENT_KICK;
}

/** The controlled player acts on a command: move, pass, shoot, tackle. Returns events. */
function actControlled(world, player, cmd, dt) {
  let events = 0;
  const ball = world.ball;
  const hasBall = ball.owner === player;
  if (cmd.click && hasBall) {
    const mate = teammates(world, player).find((m) => Math.hypot(m.x - cmd.click.x, m.y - cmd.click.y) < 46);
    if (mate) events |= passBall(world, player, mate, false);
    else events |= shootBall(world, player, cmd.click.x, cmd.click.y, 0.7);
    return events;
  }
  if (cmd.passTap && hasBall) {
    const dir = cmd.mx !== 0 || cmd.my !== 0
      ? { x: cmd.mx, y: cmd.my }
      : { x: player.faceX, y: player.faceY };
    const target = pickPassTarget(world, player, dir);
    if (target) events |= passBall(world, player, target, cmd.passHoldTime >= PLAYER.throughSeconds);
    return events;
  }
  if (cmd.shootRelease && hasBall) {
    const goal = attackedGoal(world, player.team);
    // Aim for the corners: holding up or down while shooting picks a side
    // (±55), and with no direction the shot picks a side at random — the
    // same spread the AI shoots with. Aiming at the keeper's chest (±18)
    // was nearly always saved, so the controlled shooter could never score.
    const aimY = goal.y + (cmd.my !== 0 ? cmd.my * 55 : (world.rng() - 0.5) * 110);
    events |= shootBall(world, player, goal.x, aimY, Math.max(0.25, cmd.shootPower));
    return events;
  }
  return events;
}

/** Move one player toward a desired velocity, with stamina, sliding and stumbling. */
function movePlayer(world, player, cmd, dt) {
  const ball = world.ball;
  const hasBall = ball.owner === player;
  if (player.stumble > 0) player.stumble -= dt;
  if (player.slideCd > 0) player.slideCd -= dt;
  let speed = PLAYER.walk;
  let sprinting = false;
  if (player.slideT > 0) {
    player.slideT -= dt;
  } else if (player.stumble <= 0) {
    const wantSprint = cmd.sprint && player.stamina > 1 && (cmd.mx !== 0 || cmd.my !== 0);
    sprinting = wantSprint;
    speed = cmd.burst ? 380 : hasBall
      ? (wantSprint ? PLAYER.withBallSprint : PLAYER.withBall)
      : (wantSprint ? PLAYER.sprint : PLAYER.walk);
    if (wantSprint) player.stamina = Math.max(0, player.stamina - PLAYER.staminaDrain * dt);
    else player.stamina = Math.min(PLAYER.staminaMax, player.stamina + (cmd.mx === 0 && cmd.my === 0 ? PLAYER.staminaRegenIdle : PLAYER.staminaRegen) * dt);
    const targetVx = cmd.mx * speed;
    const targetVy = cmd.my * speed;
    // A dive explodes off the line: it ramps up in a couple of steps, while
    // ordinary running eases in. Without the fast ramp the keeper arrived a
    // step too late on every corner shot once goals counted at the line.
    const blend = cmd.burst
      ? Math.min(1, PLAYER.accel * dt / 120)
      : Math.min(1, PLAYER.accel * dt / 220);
    player.vx += (targetVx - player.vx) * blend;
    player.vy += (targetVy - player.vy) * blend;
    if (cmd.mx !== 0 || cmd.my !== 0) {
      player.faceX = cmd.mx;
      player.faceY = cmd.my;
    }
  }
  player.sprinting = sprinting;
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  player.x = Math.min(PITCH.x + PITCH.w, Math.max(PITCH.x, player.x));
  player.y = Math.min(PITCH.y + PITCH.h, Math.max(PITCH.y, player.y));
}

/** A sliding player who reaches the carrier wins the ball loose. */
function resolveTackles(world) {
  const ball = world.ball;
  if (!ball.owner) return 0;
  const carrier = ball.owner;
  for (const player of world.players) {
    if (player.team === carrier.team || player.slideT <= 0) continue;
    if (Math.hypot(player.x - carrier.x, player.y - carrier.y) < PLAYER.radius * 2 + 6) {
      const dx = carrier.x - player.x;
      const dy = carrier.y - player.y;
      const dist = Math.hypot(dx, dy) || 1;
      ball.vx = (dx / dist) * 260 + carrier.vx * 0.4;
      ball.vy = (dy / dist) * 260 + carrier.vy * 0.4;
      ball.vz = 30;
      ball.owner = null;
      ball.lastTouch = player;
      carrier.stumble = PLAYER.stumbleSeconds;
      carrier.vx *= 0.3;
      carrier.vy *= 0.3;
      return EVENT_TACKLE;
    }
  }
  return 0;
}

/** A loose ball close to a player at ground level is trapped — unless it is a
 * driven shot, which only the keeper can take, and only below chest height. */
function resolveTraps(world) {
  const ball = world.ball;
  if (ball.owner || ball.z > 34) return 0;
  const speed = Math.hypot(ball.vx, ball.vy);
  let best = null;
  let bestDist = Infinity;
  for (const player of world.players) {
    if (player.stumble > 0) continue;
    const isKeeper = player.role === 'GK';
    // A driven shot needs to be right at the keeper to be saved.
    const radius = isKeeper
      ? (speed > 420 ? 20 : PLAYER.controlRadius)
      : PLAYER.trapRadius;
    const d = Math.hypot(player.x - ball.x, player.y - ball.y);
    if (d < radius && d < bestDist) {
      if (!isKeeper && (ball.z > 16 || speed > 420)) continue;
      best = player;
      bestDist = d;
    }
  }
  if (!best) return 0;
  ball.owner = best;
  // The ball is carried ahead of its owner from the moment it is trapped:
  // without this it sat on the trap spot, a few pixels from the keeper, and
  // the keeper's next distribution pass was re-trapped — and parried — by
  // himself, pinballing the ball around his own box.
  ball.x = best.x + best.faceX * (PLAYER.radius + BALL.radius + 2);
  ball.y = best.y + best.faceY * (PLAYER.radius + BALL.radius + 2);
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.lastTouch = best;
  if (best.role === 'GK' && speed > 500) return EVENT_SAVE;
  return 0;
}

/**
 * Goals, throw-ins, goal kicks and corners off the ball's position. Returns events.
 *
 * The decision is made the moment the ball's centre crosses a goal line — the
 * laws judge it there, not 26 pixels later, when a shot over the bar may
 * already have dipped back under it. A ball that crosses inside the mouth
 * and under the bar is a goal, scored by whichever team attacks that goal
 * this half; a ball that crosses anywhere else (outside the mouth, or over
 * the bar) is dead at once, and the restart follows the last touch: the
 * defending team's touch means a corner to the attackers, the attackers'
 * touch means a goal kick. The ball is never bounced back off the line.
 */
function resolveBoundaries(world) {
  const ball = world.ball;
  if (ball.owner) return 0;
  const mouthTop = PITCH_CY - GOAL.mouth / 2;
  const mouthBottom = PITCH_CY + GOAL.mouth / 2;
  // Across a goal line.
  if (ball.x < PITCH.x || ball.x > PITCH.x + PITCH.w) {
    const side = ball.x < PITCH.x ? 'left' : 'right';
    const inMouth = ball.y > mouthTop && ball.y < mouthBottom && ball.z < GOAL.bar;
    if (inMouth) return scoreGoal(world, teamAttackingGoal(world, side));
    const defending = teamDefendingGoal(world, side);
    const lastTeam = ball.lastTouch ? ball.lastTouch.team : defending;
    const corner = lastTeam === defending;
    return restartDeadBall(world, corner ? 'corner' : 'goalkick', side, lastTeam);
  }
  // Across a touchline: a throw-in to the other team.
  if (ball.y < PITCH.y || ball.y > PITCH.y + PITCH.h) {
    const lastTeam = ball.lastTouch ? ball.lastTouch.team : 'home';
    const takerTeam = lastTeam === 'home' ? 'away' : 'home';
    const spot = clampToPitch(ball.x, ball.y < PITCH.y ? PITCH.y + 24 : PITCH.y + PITCH.h - 24, 24);
    return restartDeadBall(world, 'throwin', null, takerTeam, spot);
  }
  return 0;
}

function scoreGoal(world, scorer) {
  world.score[scorer] += 1;
  world.goalTeam = scorer;
  world.phase = PHASE_GOAL;
  world.phaseT = CELEBRATE_SECONDS;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.vz = 0;
  return EVENT_GOAL;
}

function restartDeadBall(world, kind, side, team, spot) {
  const ball = world.ball;
  const behindLeft = side === 'left';
  let place;
  if (kind === 'throwin') {
    place = spot;
  } else if (kind === 'corner') {
    place = {
      x: behindLeft ? PITCH.x + 18 : PITCH.x + PITCH.w - 18,
      y: ball.y < PITCH_CY ? PITCH.y + 18 : PITCH.y + PITCH.h - 18,
    };
  } else {
    // Goal kick: just outside the defending team's penalty area, on their own end.
    const gx = behindLeft ? PITCH.x + 150 : PITCH.x + PITCH.w - 150;
    place = { x: gx, y: PITCH_CY + (world.rng() - 0.5) * 120 };
  }
  // Who takes it: the throw-in team (passed in), the team attacking that
  // goal for a corner, or the team defending it for a goal kick.
  const takerTeam = kind === 'throwin' ? team
    : kind === 'corner' ? teamAttackingGoal(world, side)
    : teamDefendingGoal(world, side);
  const taker = world.players
    .filter((p) => p.team === takerTeam && p.role !== 'GK')
    .sort((a, b) => Math.hypot(a.x - place.x, a.y - place.y) - Math.hypot(b.x - place.x, b.y - place.y))[0];
  ball.x = place.x;
  ball.y = place.y;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.owner = taker;
  ball.lastTouch = taker;
  taker.x = place.x;
  taker.y = place.y;
  taker.vx = 0;
  taker.vy = 0;
  world.phase = PHASE_DEADBALL;
  world.phaseT = 0.9;
  world.deadball = { kind, team: takerTeam };
  return EVENT_WHISTLE;
}

/** Advance the match one fixed step. `cmd` drives the controlled player. Returns events. */
export function stepWorld(world, cmd, dt) {
  let events = 0;
  const ball = world.ball;

  if (world.phase === PHASE_KICKOFF) {
    world.phaseT -= dt;
    for (const player of world.players) {
      const dx = player.hx - player.x;
      const dy = player.hy - player.y;
      player.x += dx * Math.min(1, dt * 3);
      player.y += dy * Math.min(1, dt * 3);
    }
    if (world.phaseT <= 0) {
      world.phase = PHASE_PLAY;
      events |= EVENT_WHISTLE;
    }
    return events;
  }
  if (world.phase === PHASE_GOAL) {
    world.phaseT -= dt;
    // The scorer celebrates: drift toward the corner, arms up (rendered by the timer).
    for (const player of world.players) {
      if (player.team === world.goalTeam && ball.lastTouch === player) {
        player.x += Math.min(1, dt * 2) * 8;
      }
    }
    if (world.phaseT <= 0) {
      const conceding = world.goalTeam === 'home' ? 'away' : 'home';
      placeForKickoff(world, conceding);
      events |= EVENT_WHISTLE;
    }
    return events;
  }
  if (world.phase === PHASE_HALFTIME) {
    world.phaseT -= dt;
    if (world.phaseT <= 0) {
      world.homeAttack = -world.homeAttack;
      world.half = 2;
      placeForKickoff(world, 'away');
      events |= EVENT_WHISTLE;
    }
    return events;
  }
  if (world.phase === PHASE_DEADBALL) {
    world.phaseT -= dt;
    if (world.phaseT <= 0) world.phase = PHASE_PLAY;
    return events;
  }
  if (world.phase !== PHASE_PLAY) return events;

  world.clock += dt;
  if (world.clock >= FULL_SECONDS) {
    world.clock = FULL_SECONDS;
    world.phase = PHASE_FULLTIME;
    return EVENT_FULLTIME | EVENT_WHISTLE;
  }
  if (world.half === 1 && world.clock >= HALF_SECONDS) {
    world.phase = PHASE_HALFTIME;
    world.phaseT = BREAK_SECONDS;
    return EVENT_HALFTIME | EVENT_WHISTLE;
  }

  pickControlled(world);
  const commands = new Map();
  for (const player of world.players) {
    commands.set(player, player === world.controlled ? cmd : aiCommand(world, player, dt));
  }
  for (const player of world.players) {
    const c = commands.get(player);
    // Any player — human or AI — can start a slide tackle from their command.
    if (c.slideTap && ball.owner !== player && player.slideCd <= 0 && player.slideT <= 0) {
      player.slideT = PLAYER.slideSeconds;
      player.slideCd = PLAYER.slideCooldown;
      player.vx = player.faceX * PLAYER.slideSpeed;
      player.vy = player.faceY * PLAYER.slideSpeed;
    }
    if (player === world.controlled) events |= actControlled(world, player, c, dt);
    else if (c.shootRelease && ball.owner === player) {
      const goal = attackedGoal(world, player.team);
      events |= shootBall(world, player, goal.x, goal.y + (world.rng() - 0.5) * 110, Math.max(0.4, c.shootPower));
    } else if (c.passTap && ball.owner === player) {
      const target = pickPassTarget(world, player, { x: player.faceX, y: player.faceY });
      if (target) events |= passBall(world, player, target, false);
    }
    movePlayer(world, player, c, dt);
  }
  events |= resolveTackles(world);

  if (ball.owner) {
    const owner = ball.owner;
    ball.x = owner.x + owner.faceX * (PLAYER.radius + BALL.radius + 2);
    ball.y = owner.y + owner.faceY * (PLAYER.radius + BALL.radius + 2);
    ball.x = Math.min(PITCH.x + PITCH.w, Math.max(PITCH.x, ball.x));
    ball.y = Math.min(PITCH.y + PITCH.h, Math.max(PITCH.y, ball.y));
    ball.z = 0;
    ball.vx = owner.vx;
    ball.vy = owner.vy;
  } else {
    stepBall(ball, dt);
    bounceOffPosts(ball);
    for (const player of world.players) {
      if (player.role === 'GK') continue;
      // A loose ball is pushed, never swallowed, by a player standing in its way.
      // A driven ball that runs into a defender is blocked instead: the block
      // kills its pace (and the touch is his), but it does NOT reflect it —
      // a reflection wrong-footed the keeper on every shot and turned the game
      // into a goal-fest. A blocked ball drops loose in front of the defender,
      // so a block that trickles out behind his own goal is a corner.
      if (ball.z <= 18) {
        const dx = ball.x - player.x;
        const dy = ball.y - player.y;
        const dist = Math.hypot(dx, dy);
        if (dist < BALL.radius + player.radius && dist > 0.001) {
          const speed = Math.hypot(ball.vx, ball.vy);
          const nx = dx / dist;
          const ny = dy / dist;
          const closing = ball.vx * nx + ball.vy * ny;
          // Only a ball in the air (a shot, never a ground pass) is blocked:
          // damping every pass that clipped a player choked the passing game
          // and sprayed the ball out for throw-ins.
          if (ball.vz > 0 && speed > 420 && closing < 0) {
            ball.vx *= 0.45;
            ball.vy *= 0.45;
            ball.vx += -ny * (world.rng() - 0.5) * 120;
            ball.vy += nx * (world.rng() - 0.5) * 120;
            ball.vz = 30;
            ball.lastTouch = player;
          }
          ball.x = player.x + nx * (BALL.radius + player.radius);
          ball.y = player.y + ny * (BALL.radius + player.radius);
        }
      }
    }
    events |= resolveTraps(world);
    events |= resolveBoundaries(world);
  }
  return events;
}

/** Start a fresh match from the title screen. */
export function startMatch(world) {
  world.clock = 0;
  world.half = 1;
  world.score = { home: 0, away: 0 };
  world.homeAttack = 1;
  world.goalTeam = null;
  world.shots = 0;
  placeForKickoff(world, 'home');
}

/** Human-readable names for the scoreboard. */
export function clubName(team) {
  return CLUBS[team].name;
}

export function clubShort(team) {
  return CLUBS[team].short;
}

export function halfLabel(world) {
  if (world.phase === PHASE_FULLTIME) return 'FULL TIME';
  if (world.phase === PHASE_HALFTIME) return 'HALF TIME';
  return world.half === 1 ? '1ST HALF' : '2ND HALF';
}

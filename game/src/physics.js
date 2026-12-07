// Ember Cup — ball physics: rolling and flying, friction, gravity, post bounces
// and the soft push between a loose ball and a player. No rules live here, only motion.

import { BALL, GOAL, PITCH } from './config.js';

/** Move the ball one step: integrate, pull a flying ball down, bounce it off the ground. */
export function stepBall(ball, dt) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= BALL.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = Math.abs(ball.vz) > 70 ? -ball.vz * BALL.bounce : 0;
    }
  }
  const drag = ball.z > 0 ? BALL.airDrag : BALL.friction;
  const keep = Math.max(0, 1 - drag * dt);
  ball.vx *= keep;
  ball.vy *= keep;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > BALL.maxSpeed) {
    ball.vx = (ball.vx / speed) * BALL.maxSpeed;
    ball.vy = (ball.vy / speed) * BALL.maxSpeed;
  }
}

/** Is the ball inside the goal mouth (between the posts, under the bar)? */
export function insideMouth(y, z) {
  const top = PITCH.y + PITCH.h / 2 - GOAL.mouth / 2;
  const bottom = PITCH.y + PITCH.h / 2 + GOAL.mouth / 2;
  return y > top && y < bottom && z < GOAL.bar;
}

/** The two post positions for the goal on the given side ('left' or 'right'). */
export function postPositions(side) {
  const x = side === 'left' ? PITCH.x : PITCH.x + PITCH.w;
  const cy = PITCH.y + PITCH.h / 2;
  return [
    { x, y: cy - GOAL.mouth / 2 },
    { x, y: cy + GOAL.mouth / 2 },
  ];
}

/**
 * Bounce the ball off a post. Posts are small circles; a hit reflects the ball's
 * velocity around the post's normal and nudges the ball clear so it cannot stick.
 * Returns true when a post was hit.
 */
export function bounceOffPosts(ball) {
  for (const side of ['left', 'right']) {
    for (const post of postPositions(side)) {
      const dx = ball.x - post.x;
      const dy = ball.y - post.y;
      const dist = Math.hypot(dx, dy);
      const min = BALL.radius + GOAL.post;
      if (dist < min && dist > 0.001 && ball.z < GOAL.bar) {
        const nx = dx / dist;
        const ny = dy / dist;
        const along = ball.vx * nx + ball.vy * ny;
        if (along < 0) {
          ball.vx -= 2 * along * nx;
          ball.vy -= 2 * along * ny;
        }
        ball.x = post.x + nx * (min + 0.5);
        ball.y = post.y + ny * (min + 0.5);
        return true;
      }
    }
  }
  return false;
}

/**
 * Keep a loose ball from passing through a player: push the ball out of the
 * player's circle and hand a little of its speed to the player. Returns true on contact.
 */
export function pushBallOutOfPlayer(ball, player) {
  const dx = ball.x - player.x;
  const dy = ball.y - player.y;
  const dist = Math.hypot(dx, dy);
  const min = BALL.radius + player.radius;
  if (dist >= min || dist < 0.001 || ball.z > 18) return false;
  const nx = dx / dist;
  const ny = dy / dist;
  ball.x = player.x + nx * min;
  ball.y = player.y + ny * min;
  const along = ball.vx * nx + ball.vy * ny;
  if (along < 0) {
    ball.vx -= along * nx;
    ball.vy -= along * ny;
  }
  return true;
}

/** Clamp a point inside the pitch (with a margin), used for throw-ins and goal kicks. */
export function clampToPitch(x, y, margin) {
  return {
    x: Math.min(PITCH.x + PITCH.w - margin, Math.max(PITCH.x + margin, x)),
    y: Math.min(PITCH.y + PITCH.h - margin, Math.max(PITCH.y + margin, y)),
  };
}

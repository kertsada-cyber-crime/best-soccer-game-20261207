// Ember Cup — everything the eye sees: the stands and crowd, the striped pitch
// with its markings and goals, the players and the ball with its shadow, and the
// scoreboard, clock, power bar and banners. It only paints; it never decides.
//
// Players are drawn as little footballers, not numbered dots: boots, a shirt
// with a number, and a head turned toward the way they face, so a still frame
// still reads as a team. The ball is big, outlined and patched, and its shadow
// stays glued to it even when it flies.

import {
  BALL, CLUBS, FONT, GOAL, PALETTE, PITCH, PITCH_CX, PITCH_CY, VIEW, formatClock,
} from './config.js';
import { CROWD_SHIRTS, CROWD_SKINS } from './crowd.js';
import { clubName, clubShort, halfLabel } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_GOAL = 'goal';
export const SCREEN_HALFTIME = 'halftime';
export const SCREEN_FULLTIME = 'fulltime';
export const SCREEN_PAUSED = 'paused';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const ctx = canvas.getContext('2d');

  function drawStands(crowd) {
    ctx.fillStyle = PALETTE.surround;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // Stepped tiers: each row of seats sits on its own band, so the stands
    // read as rows of people instead of a flat field of dots.
    ctx.fillStyle = PALETTE.stand;
    ctx.fillRect(0, 0, VIEW.width, PITCH.y - 8);
    ctx.fillRect(0, PITCH.y + PITCH.h + 8, VIEW.width, VIEW.height - PITCH.y - PITCH.h - 8);
    ctx.fillRect(0, PITCH.y - 8, PITCH.x - 8, PITCH.h + 16);
    ctx.fillRect(PITCH.x + PITCH.w + 8, PITCH.y - 8, VIEW.width - PITCH.x - PITCH.w - 8, PITCH.h + 16);
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    for (const y of [30, 50, 70, 90]) ctx.fillRect(0, y - 8, VIEW.width, 10);
    for (const y of [VIEW.height - 70, VIEW.height - 50, VIEW.height - 30, VIEW.height - 10]) {
      ctx.fillRect(0, y - 8, VIEW.width, 10);
    }
    for (const x of [30, 50, 70]) {
      ctx.fillRect(x - 8, PITCH.y - 8, 10, PITCH.h + 16);
      ctx.fillRect(VIEW.width - x - 2, PITCH.y - 8, 10, PITCH.h + 16);
    }
    ctx.strokeStyle = PALETTE.standEdge;
    ctx.lineWidth = 2;
    ctx.strokeRect(0.5, 0.5, VIEW.width - 1, PITCH.y - 9);
    ctx.strokeRect(0.5, PITCH.y + PITCH.h + 8.5, VIEW.width - 1, VIEW.height - PITCH.y - PITCH.h - 9);
    if (!crowd) return;
    for (const fan of crowd.fans) {
      const wave = crowd.waveT > 0 && Math.abs(fan.x - crowd.waveX) < 70
        ? -16 * Math.sin((Math.PI * (fan.x - crowd.waveX + 70)) / 140)
        : 0;
      const bounce = crowd.excitement * Math.abs(Math.sin(crowd.time * 5 + fan.phase)) * 5;
      const lift = bounce - wave;
      const s = fan.size;
      const fx = fan.x;
      const fy = fan.y - lift;
      // Body: a shirt-coloured torso; head: a skin-toned dot above it.
      ctx.fillStyle = CROWD_SHIRTS[Math.floor(fan.hue * CROWD_SHIRTS.length)];
      ctx.beginPath();
      ctx.ellipse(fx, fy, 3.6 * s, 3.2 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = CROWD_SKINS[Math.floor(fan.skin * CROWD_SKINS.length)];
      ctx.beginPath();
      ctx.arc(fx, fy - 4.6 * s, 2.5 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPitch() {
    // Mowed stripes, then the white markings.
    const stripes = 10;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      ctx.fillRect(PITCH.x + (i * PITCH.w) / stripes, PITCH.y, PITCH.w / stripes + 1, PITCH.h);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(PITCH_CX, PITCH.y);
    ctx.lineTo(PITCH_CX, PITCH.y + PITCH.h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH_CX, PITCH_CY, 72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(PITCH_CX, PITCH_CY, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty and six-yard boxes, both ends.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(Math.min(x0, x0 + dir * 150), PITCH_CY - 130, 150, 260);
      ctx.strokeRect(Math.min(x0, x0 + dir * 58), PITCH_CY - 70, 58, 140);
      ctx.beginPath();
      ctx.arc(x0 + dir * 104, PITCH_CY, 4, 0, Math.PI * 2);
      ctx.fill();
      // Corner arcs.
      for (const cy of [PITCH.y, PITCH.y + PITCH.h]) {
        ctx.beginPath();
        ctx.arc(x0, cy, 14, side === 0 ? 0 : Math.PI / 2, side === 0 ? Math.PI / 2 : Math.PI);
        ctx.stroke();
      }
    }
  }

  function drawGoal(side) {
    const x = side === 'left' ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 'left' ? -1 : 1;
    const top = PITCH_CY - GOAL.mouth / 2;
    const bottom = PITCH_CY + GOAL.mouth / 2;
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(Math.min(x, x + dir * GOAL.depth), top, GOAL.depth, GOAL.mouth);
    ctx.strokeStyle = PALETTE.net;
    ctx.lineWidth = 1;
    for (let gx = 0; gx <= GOAL.depth; gx += 8) {
      ctx.beginPath();
      ctx.moveTo(x + dir * gx, top);
      ctx.lineTo(x + dir * gx, bottom);
      ctx.stroke();
    }
    for (let gy = top; gy <= bottom; gy += 8) {
      ctx.beginPath();
      ctx.moveTo(x, gy);
      ctx.lineTo(x + dir * GOAL.depth, gy);
      ctx.stroke();
    }
    ctx.strokeStyle = PALETTE.post;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
    ctx.stroke();
    ctx.fillStyle = PALETTE.post;
    for (const py of [top, bottom]) {
      ctx.beginPath();
      ctx.arc(x, py, GOAL.post + 1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlayer(player) {
    const club = CLUBS[player.team];
    const shirt = player.role === 'GK' ? club.keeper : club.colour;
    const speed = Math.hypot(player.vx, player.vy);
    const fl = Math.hypot(player.faceX, player.faceY) || 1;
    const fx = player.faceX / fl;
    const fy = player.faceY / fl;
    const px = -fy;
    const py = fx;
    // Ground shadow, glued under the feet.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(player.x + 2, player.y + 5, 13, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    if (player.slideT > 0) {
      // A sliding player stretches low along the ground, boots first.
      ctx.save();
      ctx.translate(player.x, player.y);
      ctx.rotate(Math.atan2(fy, fx));
      ctx.fillStyle = shirt;
      ctx.beginPath();
      ctx.ellipse(0, 0, 20, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#22282e';
      ctx.beginPath();
      ctx.ellipse(19, -4, 5, 3, 0, 0, Math.PI * 2);
      ctx.ellipse(19, 4, 5, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f0c8a0';
      ctx.beginPath();
      ctx.arc(-14, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }
    // Boots: two dark feet stepping either side of the facing line; they
    // alternate as the player runs, so motion reads in a still frame.
    const stride = speed > 30 ? Math.sin((player.x + player.y) * 0.09) * 4 : 0;
    ctx.fillStyle = '#22282e';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(
        player.x + px * side * 6 - fx * 2 + fx * stride * side,
        player.y + py * side * 6 - fy * 2 + fy * stride * side,
        4.5, 3.2, Math.atan2(fy, fx), 0, Math.PI * 2,
      );
      ctx.fill();
    }
    // Shirt: a body in club colours with a trim ring.
    ctx.fillStyle = shirt;
    ctx.beginPath();
    ctx.arc(player.x, player.y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = club.trim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(player.x, player.y, 13, 0, Math.PI * 2);
    ctx.stroke();
    // Head: skin-toned, pushed toward the facing direction so the player
    // visibly looks where they are going; hair on the back of the head.
    ctx.fillStyle = '#f0c8a0';
    ctx.beginPath();
    ctx.arc(player.x + fx * 6, player.y + fy * 6, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a2a1a';
    ctx.beginPath();
    ctx.arc(player.x + fx * 6 - fx * 2.5, player.y + fy * 6 - fy * 2.5, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f0c8a0';
    ctx.beginPath();
    ctx.arc(player.x + fx * 6 + fx * 1.5, player.y + fy * 6 + fy * 1.5, 3.6, 0, Math.PI * 2);
    ctx.fill();
    // Shirt number, set back from the head so it stays readable.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(player.num), player.x - fx * 3, player.y - fy * 3 + 0.5);
    if (player.controlled) {
      // The controlled player wears a gold ring; stamina rides on the ring
      // itself as a green-to-red arc, so nothing floats above the player.
      ctx.strokeStyle = '#ffd94d';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(player.x, player.y, 20, 0, Math.PI * 2);
      ctx.stroke();
      const frac = player.stamina / 100;
      if (player.sprinting || frac < 0.995) {
        ctx.strokeStyle = frac > 0.3 ? '#7ec850' : '#e5534b';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(player.x, player.y, 16.5, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function drawBall(ball) {
    const r = BALL.radius;
    // The ball never lifts far off its shadow: a short hop reads as a chip,
    // and the shadow stays visibly attached to the ball.
    const lift = ball.z * 0.55;
    const shadowScale = Math.max(0.5, 1 - ball.z / 260);
    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 3 - lift * 0.3, r * 1.05 * shadowScale, r * 0.45 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    const bx = ball.x;
    const by = ball.y - lift;
    ctx.fillStyle = PALETTE.ball;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1d2126';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.stroke();
    // Classic patches: a dark pentagon in the middle, two small ones at the edge.
    ctx.fillStyle = '#1d2126';
    ctx.beginPath();
    ctx.arc(bx - 1, by - 1, r * 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(bx + r * 0.62, by + r * 0.45, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(bx - r * 0.6, by + r * 0.55, r * 0.18, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawScoreboard(world) {
    const w = 430;
    const x = (VIEW.width - w) / 2;
    const y = 8;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, w, 52, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    roundRect(ctx, x, y, w, 52, 10);
    ctx.stroke();
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 11px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EMBER CUP', x + w / 2, y + 11);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 19px ' + FONT;
    ctx.fillText(
      `${clubShort('home')} ${world.score.home} — ${world.score.away} ${clubShort('away')}`,
      x + w / 2, y + 31,
    );
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '13px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillText(formatClock(world.clock), x + 16, y + 31);
    ctx.textAlign = 'right';
    ctx.fillText(halfLabel(world), x + w - 16, y + 31);
    ctx.textAlign = 'center';
  }

  function drawPower(power) {
    if (power === null || power <= 0) return;
    const w = 240;
    const x = (VIEW.width - w) / 2;
    const y = VIEW.height - 34;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    roundRect(ctx, x - 8, y - 8, w + 16, 28, 8);
    ctx.fill();
    ctx.fillStyle = '#2a3040';
    ctx.fillRect(x, y, w, 12);
    const gradient = ctx.createLinearGradient(x, 0, x + w, 0);
    gradient.addColorStop(0, '#7ec850');
    gradient.addColorStop(0.6, '#f2c94c');
    gradient.addColorStop(1, '#e5534b');
    ctx.fillStyle = gradient;
    ctx.fillRect(x, y, w * power, 12);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 11px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SHOT POWER', x + w / 2, y - 14);
  }

  function banner(title, sub, pulse) {
    const scale = 1 + 0.06 * Math.sin(pulse * 6);
    ctx.save();
    ctx.translate(VIEW.width / 2, VIEW.height / 2 - 40);
    ctx.scale(scale, scale);
    ctx.fillStyle = 'rgba(8,12,9,0.72)';
    roundRect(ctx, -330, -78, 660, 156, 18);
    ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2;
    roundRect(ctx, -330, -78, 660, 156, 18);
    ctx.stroke();
    ctx.fillStyle = PALETTE.gold;
    ctx.font = '900 84px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 0, -12);
    if (sub) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 22px ' + FONT;
      ctx.fillText(sub, 0, 48);
    }
    ctx.restore();
  }

  function drawTitle(world) {
    ctx.fillStyle = 'rgba(6,12,8,0.66)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = '900 92px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EMBER CUP', VIEW.width / 2, 168);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 30px ' + FONT;
    ctx.fillText(`${clubName('home')}  vs  ${clubName('away')}`, VIEW.width / 2, 232);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '20px ' + FONT;
    ctx.fillText('5-a-side  •  two 45-minute halves  •  first to the final whistle', VIEW.width / 2, 272);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '19px ' + FONT;
    const lines = [
      'Move  WASD / arrows      Pass  J or Z  (hold for a through ball)',
      'Shoot  K or X  (hold to charge)      Sprint  Shift      Slide tackle  Space',
      'Mouse: click a teammate to pass, click anywhere else to shoot there',
    ];
    lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 348 + i * 32));
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 26px ' + FONT;
    ctx.fillText('Press Enter or click to kick off', VIEW.width / 2, 486);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '16px ' + FONT;
    ctx.fillText('M mutes the crowd  •  P pauses', VIEW.width / 2, 524);
  }

  function drawFullTime(world) {
    ctx.fillStyle = 'rgba(6,12,8,0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = '900 76px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FULL TIME', VIEW.width / 2, 220);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 44px ' + FONT;
    ctx.fillText(
      `${clubName('home')} ${world.score.home} — ${world.score.away} ${clubName('away')}`,
      VIEW.width / 2, 300,
    );
    const winner = world.score.home === world.score.away
      ? 'Honours even — a draw under the lights.'
      : `${clubName(world.score.home > world.score.away ? 'home' : 'away')} lift the Ember Cup!`;
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '24px ' + FONT;
    ctx.fillText(winner, VIEW.width / 2, 352);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 26px ' + FONT;
    ctx.fillText('Press Enter or click to play again', VIEW.width / 2, 440);
  }

  /** Paint one frame. `view` carries the screen, the crowd and the shot power bar. */
  function draw(world, view) {
    ctx.clearRect(0, 0, VIEW.width, VIEW.height);
    drawStands(view.crowd);
    drawPitch();
    drawGoal('left');
    drawGoal('right');
    for (const player of world.players) drawPlayer(player);
    drawBall(world.ball);
    drawScoreboard(world);
    if (view.screen === SCREEN_TITLE) drawTitle(world);
    else if (view.screen === SCREEN_GOAL) {
      const scorer = world.goalTeam ? clubName(world.goalTeam) : '';
      banner('GOAL!', `${scorer} score — ${clubShort('home')} ${world.score.home} : ${world.score.away} ${clubShort('away')}`, view.time);
    } else if (view.screen === SCREEN_HALFTIME) {
      banner('HALF TIME', `${clubShort('home')} ${world.score.home} — ${world.score.away} ${clubShort('away')}`, view.time);
    } else if (view.screen === SCREEN_FULLTIME) {
      drawFullTime(world);
    } else if (view.screen === SCREEN_PAUSED) {
      banner('PAUSED', 'Press P to resume', view.time);
    }
    if (view.screen === SCREEN_PLAY || view.screen === SCREEN_KICKOFF) drawPower(view.power);
    if (view.screen === SCREEN_KICKOFF) {
      // The label sits over the stands, so it gets its own dark pill to read on.
      const label = 'KICK OFF';
      ctx.font = 'bold 24px ' + FONT;
      const tw = ctx.measureText(label).width;
      const cx = VIEW.width / 2;
      const cy = PITCH.y + PITCH.h + 56;
      ctx.fillStyle = 'rgba(10,16,12,0.82)';
      roundRect(ctx, cx - tw / 2 - 18, cy - 20, tw + 36, 40, 10);
      ctx.fill();
      ctx.strokeStyle = PALETTE.panelEdge;
      ctx.lineWidth = 1;
      roundRect(ctx, cx - tw / 2 - 18, cy - 20, tw + 36, 40, 10);
      ctx.stroke();
      ctx.fillStyle = PALETTE.text;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx, cy + 1);
    }
    if (view.screen === SCREEN_FULLTIME) {
      // The full-time veil dims the whole frame including the scoreboard, so
      // the board is painted again on top, still legible at 90:00.
      drawScoreboard(world);
    }
  }

  return { draw };
}

export const SCREEN_KICKOFF = 'kickoff';

// Ember Cup — rendering: everything drawn on the canvas.
// One job only: turn the match state into pixels. No game logic lives here.

import { CLUBS, PITCH, PITCH_CX, PITCH_CY, VIEW, formatClock } from './config.js';
import { crowdJump } from './crowd.js';
import { BALL_R } from './physics.js';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawPitch(ctx) {
  // Mowing stripes.
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2 ? '#2f9e4f' : '#2a8f47';
    ctx.fillRect(PITCH.x0 + (i * (PITCH.x1 - PITCH.x0)) / 10, PITCH.y0, (PITCH.x1 - PITCH.x0) / 10 + 1, PITCH.y1 - PITCH.y0);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(PITCH.x0, PITCH.y0, PITCH.x1 - PITCH.x0, PITCH.y1 - PITCH.y0);
  // Halfway line and centre circle.
  ctx.beginPath(); ctx.moveTo(PITCH_CX, PITCH.y0); ctx.lineTo(PITCH_CX, PITCH.y1); ctx.stroke();
  ctx.beginPath(); ctx.arc(PITCH_CX, PITCH_CY, 74, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(PITCH_CX, PITCH_CY, PITCH.spotRadius, 0, Math.PI * 2); ctx.fill();
  // Penalty and goal areas, both ends.
  for (const side of [-1, 1]) {
    const ex = side < 0 ? PITCH.x0 : PITCH.x1;
    const bx = side < 0 ? PITCH.x0 : PITCH.x1 - 150;
    ctx.strokeRect(bx, PITCH_CY - 118, 150, 236);
    const gx = side < 0 ? PITCH.x0 : PITCH.x1 - 62;
    ctx.strokeRect(gx, PITCH_CY - 62, 62, 124);
    const px = side < 0 ? PITCH.x0 + 104 : PITCH.x1 - 104;
    ctx.beginPath(); ctx.arc(px, PITCH_CY, PITCH.spotRadius, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(px, PITCH_CY, 66, side < 0 ? -0.9 : Math.PI - 0.9, side < 0 ? 0.9 : Math.PI + 0.9); ctx.stroke();
  }
  // Corner arcs.
  for (const [cx, cy] of [[PITCH.x0, PITCH.y0], [PITCH.x1, PITCH.y0], [PITCH.x0, PITCH.y1], [PITCH.x1, PITCH.y1]]) {
    ctx.beginPath(); ctx.arc(cx, cy, 14, 0, Math.PI * 2); ctx.stroke();
  }
  // Goals: white frame + net, outside the pitch lines.
  for (const side of [-1, 1]) {
    const gx = side < 0 ? PITCH.x0 - PITCH.goalDepth : PITCH.x1;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(gx, PITCH_CY - PITCH.goalHalf, PITCH.goalDepth, PITCH.goalHalf * 2);
    ctx.strokeStyle = '#f4f6f8'; ctx.lineWidth = 4;
    ctx.strokeRect(gx, PITCH_CY - PITCH.goalHalf, PITCH.goalDepth, PITCH.goalHalf * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      ctx.beginPath(); ctx.moveTo(gx, PITCH_CY - PITCH.goalHalf + (i * PITCH.goalHalf * 2) / 5); ctx.lineTo(gx + PITCH.goalDepth, PITCH_CY - PITCH.goalHalf + (i * PITCH.goalHalf * 2) / 5); ctx.stroke();
    }
    for (let i = 1; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(gx + (i * PITCH.goalDepth) / 3, PITCH_CY - PITCH.goalHalf); ctx.lineTo(gx + (i * PITCH.goalDepth) / 3, PITCH_CY + PITCH.goalHalf); ctx.stroke();
    }
  }
}

function drawStands(ctx, crowd, match, time) {
  // Stand base: tiered concrete with a coloured seat band.
  for (const side of ['top', 'bottom']) {
    const y = side === 'top' ? 0 : 652;
    ctx.fillStyle = '#1c2733';
    ctx.fillRect(0, y, VIEW.width, 68);
    ctx.fillStyle = '#27374a';
    ctx.fillRect(0, side === 'top' ? 58 : 652, VIEW.width, 10);
    ctx.fillStyle = '#31465e';
    ctx.fillRect(0, side === 'top' ? 30 : 676, VIEW.width, 4);
  }
  // Each fan: a body and a head, bobbing with the match.
  for (const person of crowd) {
    const jump = crowdJump(match, person, time);
    const y = person.y - jump;
    ctx.fillStyle = person.shirt;
    rr(ctx, person.x - 4.5, y - 7, 9, 9, 3); ctx.fill();
    ctx.fillStyle = person.skin;
    ctx.beginPath(); ctx.arc(person.x, y - 10, 4, 0, Math.PI * 2); ctx.fill();
  }
  // Hoardings between the stands and the pitch.
  ctx.fillStyle = '#0f7a3d';
  ctx.fillRect(0, 68, VIEW.width, 10);
  ctx.fillRect(0, 642, VIEW.width, 10);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('★ EMBER CUP ★  HARBOUR LIGHTS  v  EMBER ROVERS', VIEW.width / 2, 73);
}

// A player: shadow, two running legs, shirted body, head, number and a
// facing tick — a little footballer, not a plain circle.
function drawPlayer(ctx, p, isControlled, time) {
  const club = CLUBS[p.team];
  // Ground shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + 13, 12, 4.5, 0, 0, Math.PI * 2); ctx.fill();
  // Stamina ring hugging the player (arc = stamina left).
  if (p.stamina < 99.5) {
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.arc(p.x, p.y, 17, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = p.stamina > 35 ? '#ffd23e' : '#ff5a3c';
    ctx.beginPath(); ctx.arc(p.x, p.y, 17, -Math.PI / 2, -Math.PI / 2 + (p.stamina / 100) * Math.PI * 2); ctx.stroke();
  }
  // Control ring for the human's player.
  if (isControlled) {
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#ffd23e';
    ctx.setLineDash([6, 4]);
    ctx.beginPath(); ctx.arc(p.x, p.y, 21, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath(); ctx.moveTo(p.x, p.y - 30); ctx.lineTo(p.x - 6, p.y - 39); ctx.lineTo(p.x + 6, p.y - 39); ctx.closePath(); ctx.fill();
  }
  const running = Math.hypot(p.vx, p.vy) > 30;
  const swing = running ? Math.sin(p.runPhase) * 5 : 0;
  const px = Math.cos(p.face), py = Math.sin(p.face);
  const sx = -py, sy = px; // sideways axis for the legs
  // Legs (shorts-coloured), swinging with the run.
  ctx.fillStyle = club.shorts;
  rr(ctx, p.x + sx * 4 - 3 + px * swing, p.y + sy * 4 - 2 + py * swing, 6, 9, 2); ctx.fill();
  rr(ctx, p.x - sx * 4 - 3 - px * swing, p.y - sy * 4 - 2 - py * swing, 6, 9, 2); ctx.fill();
  // Body: shirt with trim, slightly leaning into the run.
  const lean = p.kickAnim > 0 ? 2 : 0;
  ctx.fillStyle = club.shirt;
  ctx.beginPath(); ctx.arc(p.x, p.y - 2 + lean, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = club.trim;
  ctx.fillRect(p.x - 11, p.y - 4 + lean, 22, 2.5);
  // Head.
  ctx.fillStyle = club.skin;
  ctx.beginPath(); ctx.arc(p.x + px * 2, p.y - 13 + lean, 6.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#22262b';
  ctx.beginPath(); ctx.arc(p.x + px * 2, p.y - 15 + lean, 6.5, Math.PI, 0); ctx.fill();
  // Facing tick + shirt number.
  ctx.strokeStyle = club.trim; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(p.x + px * 10, p.y - 2 + py * 10); ctx.lineTo(p.x + px * 15, p.y - 2 + py * 15); ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), p.x, p.y - 2 + lean);
  if (p.celebrate) {
    ctx.strokeStyle = club.shirt; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(p.x - 12, p.y - 20); ctx.lineTo(p.x - 16, p.y - 30); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(p.x + 12, p.y - 20); ctx.lineTo(p.x + 16, p.y - 30); ctx.stroke();
  }
}

// The ball: big, white, dark outline, black patches — and its shadow glued
// to the ground directly underneath, so a flying ball still reads.
function drawBall(ctx, ball) {
  const lift = ball.z;
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.ellipse(ball.x, ball.y + 7, BALL_R + 2, 4, 0, 0, Math.PI * 2); ctx.fill();
  const by = ball.y - lift;
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath(); ctx.arc(ball.x, by, BALL_R, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = '#1c2733';
  ctx.stroke();
  ctx.fillStyle = '#1c2733';
  ctx.beginPath(); ctx.arc(ball.x, by, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(ball.x - 6, by - 4, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(ball.x + 6, by - 4, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(ball.x - 5, by + 5, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(ball.x + 5, by + 5, 2.2, 0, Math.PI * 2); ctx.fill();
  if (lift > 4) {
    ctx.strokeStyle = 'rgba(28,39,51,0.5)'; ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(ball.x, by + BALL_R); ctx.lineTo(ball.x, ball.y + 5); ctx.stroke();
    ctx.setLineDash([]);
  }
}

// Scoreboard, clock, half label, power bar and the on-screen hints.
function drawHud(ctx, match) {
  const minutes = match.phase === 'fulltime' ? 90
    : (match.half === 1 ? match.halfElapsed * 0.5 : 45 + match.halfElapsed * 0.5);
  const clockText = formatClock(Math.min(minutes, 90));
  const halfLabel = match.half === 1 ? '1ST HALF' : '2ND HALF';
  ctx.fillStyle = 'rgba(10,20,14,0.82)';
  rr(ctx, VIEW.width / 2 - 250, 82, 500, 48, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillStyle = '#9ec7ff';
  ctx.fillText('HARBOUR LIGHTS', VIEW.width / 2 - 158, 104);
  ctx.fillStyle = '#ffb0a3';
  ctx.fillText('EMBER ROVERS', VIEW.width / 2 + 158, 104);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(`${match.score.home} — ${match.score.away}`, VIEW.width / 2, 103);
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillStyle = '#ffd23e';
  ctx.fillText(`${clockText}  ·  ${halfLabel}`, VIEW.width / 2, 121);
  // Charging power bar while the player holds shoot: inside the pitch,
  // clear of the stands.
  if (match.charging) {
    const w = 220, x = VIEW.width / 2 - w / 2, y = 556;
    ctx.fillStyle = 'rgba(10,20,14,0.8)';
    rr(ctx, x - 8, y - 14, w + 16, 30, 8); ctx.fill();
    ctx.fillStyle = '#22303c';
    rr(ctx, x, y - 4, w, 9, 4); ctx.fill();
    const pw = w * Math.min(1, match.charge);
    ctx.fillStyle = match.charge > 0.66 ? '#ff5a3c' : match.charge > 0.33 ? '#ffd23e' : '#3fae5a';
    if (pw > 0) { rr(ctx, x, y - 4, pw, 9, 4); ctx.fill(); }
    ctx.fillStyle = '#fff'; ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillText('POWER — release to shoot', VIEW.width / 2, y - 20 + 8);
  }
  // Controls hint on a dark pill, inside the pitch bottom edge so it never
  // collides with the crowd.
  const hint = 'WASD move · J pass · K shoot (hold = power) · Shift sprint · Space slide · P pause · M mute';
  ctx.font = '11px system-ui, sans-serif';
  const hw = ctx.measureText(hint).width;
  ctx.fillStyle = 'rgba(10,20,14,0.65)';
  rr(ctx, 84 - 8, 606, hw + 16, 20, 10); ctx.fill();
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText(hint, 84, 616);
}

function banner(ctx, title, sub, color) {
  ctx.fillStyle = 'rgba(8,16,12,0.55)';
  ctx.fillRect(0, 250, VIEW.width, 130);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = color || '#ffd23e';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText(title, VIEW.width / 2, 300);
  if (sub) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(sub, VIEW.width / 2, 348);
  }
}

function overlayPanel(ctx, lines) {
  ctx.fillStyle = 'rgba(6,14,10,0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  let y = 200;
  for (const line of lines) {
    ctx.fillStyle = line.color || '#fff';
    ctx.font = line.font;
    ctx.fillText(line.text, VIEW.width / 2, y);
    y += line.gap || 44;
  }
}

export function render(ctx, match, crowd, controlled, time) {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = '#0d2b18';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawStands(ctx, crowd, match, time);
  drawPitch(ctx);
  // Players sorted by y so nearer feet overlap further ones.
  const players = [...match.players].sort((a, b) => a.y - b.y);
  for (const p of players) drawPlayer(ctx, p, p === controlled, time);
  drawBall(ctx, match.ball);
  drawHud(ctx, match);

  if (match.phase === 'title') {
    overlayPanel(ctx, [
      { text: '⚽  EMBER CUP', font: 'bold 72px system-ui, sans-serif', color: '#ffd23e', gap: 76 },
      { text: 'Harbour Lights  vs  Ember Rovers', font: 'bold 26px system-ui, sans-serif', gap: 44 },
      { text: 'Two 45-minute halves · 5-a-side · first to the final whistle wins the cup', font: '18px system-ui, sans-serif', gap: 40 },
      { text: 'WASD / arrows — move      J — pass (hold: through ball)      K — shoot (hold: power)', font: '16px system-ui, sans-serif', gap: 34 },
      { text: 'Shift — sprint      Space — slide tackle      Click a team-mate to pass, click open grass to shoot', font: '16px system-ui, sans-serif', gap: 52 },
      { text: 'Press ENTER to kick off', font: 'bold 22px system-ui, sans-serif', color: '#ffd23e' },
    ]);
  } else if (match.phase === 'goal') {
    banner(ctx, 'GOAL!', match.bannerSub, '#ffd23e');
  } else if (match.phase === 'kickoff' && match.phaseT < 1.1) {
    banner(ctx, 'KICK-OFF', match.bannerSub, '#fff');
  } else if (match.phase === 'setpiece' && match.phaseT < 1.4) {
    banner(ctx, match.banner, match.bannerSub, '#fff');
  } else if (match.phase === 'halftime') {
    overlayPanel(ctx, [
      { text: 'HALF TIME', font: 'bold 64px system-ui, sans-serif', color: '#ffd23e', gap: 70 },
      { text: match.bannerSub, font: 'bold 26px system-ui, sans-serif', gap: 48 },
      { text: 'Press ENTER for the second half', font: '20px system-ui, sans-serif' },
    ]);
  } else if (match.phase === 'fulltime') {
    overlayPanel(ctx, [
      { text: 'FULL TIME', font: 'bold 64px system-ui, sans-serif', color: '#ffd23e', gap: 70 },
      { text: `Harbour Lights ${match.score.home} — ${match.score.away} Ember Rovers`, font: 'bold 30px system-ui, sans-serif', gap: 48 },
      { text: match.bannerSub, font: '22px system-ui, sans-serif', gap: 52 },
      { text: 'Press ENTER to play again', font: 'bold 22px system-ui, sans-serif', color: '#ffd23e' },
    ]);
  } else if (match.phase === 'paused') {
    overlayPanel(ctx, [
      { text: 'PAUSED', font: 'bold 64px system-ui, sans-serif', color: '#fff', gap: 60 },
      { text: 'Press P or Esc to resume', font: '20px system-ui, sans-serif' },
    ]);
  }
}

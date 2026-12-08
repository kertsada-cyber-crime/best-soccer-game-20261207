// Ember Cup — the match: state, formations, kickoffs, goals, set pieces
// and the clock. One job only: WHAT the match is, not how it is drawn
// (render.js) or how the ball flies (physics.js).

import { CLOCK, CLUBS, PITCH, PITCH_CX, PITCH_CY, TUNING } from './config.js';

export const otherTeam = (team) => (team === 'home' ? 'away' : 'home');

// Which way a team attacks this half. Half 1: home attacks right (+1).
// Half 2: home attacks left (-1), so a left-hand goal in half 2 is HOME's.
export function attackDir(match, team) {
  const homeDir = match.half === 1 ? 1 : -1;
  return team === 'home' ? homeDir : -homeDir;
}

// The goal a team attacks: its x edge and the y centre of the mouth.
export function attackedGoal(match, team) {
  const dir = attackDir(match, team);
  return { x: dir > 0 ? PITCH.x1 : PITCH.x0, y: PITCH_CY, dir };
}

// The goal a team defends: the opposite edge.
export function defendedGoal(match, team) {
  const dir = attackDir(match, team);
  return { x: dir > 0 ? PITCH.x0 : PITCH.x1, y: PITCH_CY, dir: -dir };
}

// Formation spots for a team attacking in `dir`, in pitch coordinates.
// Five players: keeper, two defenders, one midfielder, one striker.
export function formationSpots(team, dir) {
  const own = dir > 0 ? PITCH.x0 : PITCH.x1; // own goal line
  const fwd = dir;                            // towards the attacked goal
  const at = (u, v) => ({ x: own + fwd * u, y: PITCH_CY + v });
  return [
    { role: 'GK', num: 1, ...at(34, 0) },
    { role: 'DF', num: 2, ...at(210, -118) },
    { role: 'DF', num: 3, ...at(210, 118) },
    { role: 'MF', num: 4, ...at(360, 0) },
    { role: 'FW', num: 9, ...at(500, 0) },
  ];
}

export function makePlayer(team, spot, index) {
  return {
    team, role: spot.role, num: spot.num, index,
    x: spot.x, y: spot.y, homeX: spot.x, homeY: spot.y,
    vx: 0, vy: 0, face: team === 'home' ? 0 : Math.PI,
    stamina: TUNING.staminaMax, controlled: false,
    slideT: 0, slideCd: 0, diveT: 0, diveX: 0, diveY: 0,
    runPhase: Math.random() * 6, aiT: Math.random() * 0.2,
    kickAnim: 0, celebrate: false,
  };
}

export function createMatch(seed = 7) {
  const match = {
    seed, rngState: seed >>> 0,
    phase: 'title', prevPhase: 'play', phaseT: 0,
    half: 1, halfElapsed: 0, score: { home: 0, away: 0 },
    players: [], ball: null, events: [], frame: 0,
    stats: { corners: 0, goalKicks: 0, throwIns: 0, shots: 0, shotsBy: { home: 0, away: 0 } },
    lastTouch: 'home', goalScorer: null, goalTeam: null,
    banner: null, bannerSub: '', auto: false, muted: false,
    charge: 0, charging: false, message: '',
    crowdWave: 0, crowdExcite: 0,
  };
  buildTeams(match);
  match.ball = { x: PITCH_CX, y: PITCH_CY, z: 0, vx: 0, vy: 0, vz: 0, owner: null, lastTouch: 'home' };
  return match;
}

export function buildTeams(match) {
  match.players = [];
  for (const team of ['home', 'away']) {
    const dir = attackDir(match, team);
    const spots = formationSpots(team, dir);
    spots.forEach((spot, i) => match.players.push(makePlayer(team, spot, i)));
  }
}

export function logEvent(match, type, detail = {}) {
  match.events.push({ type, half: match.half, clock: match.halfElapsed, ...detail });
  if (match.events.length > 400) match.events.shift();
}

export function teamPlayers(match, team) {
  return match.players.filter((p) => p.team === team);
}

export function keeperOf(match, team) {
  return teamPlayers(match, team).find((p) => p.role === 'GK');
}

// Place both teams in formation for a kickoff. `kickingTeam` takes the
// centre; its striker starts right beside the ball and OWNS it at once.
export function setupKickoff(match, kickingTeam) {
  buildTeams(match);
  const dir = attackDir(match, kickingTeam);
  const taker = teamPlayers(match, kickingTeam).find((p) => p.role === 'FW');
  taker.x = PITCH_CX - dir * 16;
  taker.y = PITCH_CY;
  taker.homeX = taker.x; taker.homeY = taker.y;
  taker.face = dir > 0 ? 0 : Math.PI;
  const mate = teamPlayers(match, kickingTeam).find((p) => p.role === 'MF');
  mate.x = PITCH_CX - dir * 46; mate.y = PITCH_CY - 52;
  mate.homeX = mate.x; mate.homeY = mate.y;
  for (const p of match.players) { p.vx = 0; p.vy = 0; p.slideT = 0; p.diveT = 0; p.celebrate = false; }
  const ball = match.ball;
  ball.x = PITCH_CX; ball.y = PITCH_CY; ball.z = 0;
  ball.vx = 0; ball.vy = 0; ball.vz = 0;
  ball.owner = taker; ball.lastTouch = kickingTeam;
  match.lastTouch = kickingTeam;
  match.phase = 'kickoff'; match.phaseT = 0;
  match.banner = 'KICK-OFF';
  match.bannerSub = `${CLUBS[kickingTeam].name} to start`;
  logEvent(match, 'kickoff', { team: kickingTeam });
}

// A goal was scored into `goalX` (the goal line crossed). The scorer is the
// team attacking that goal this half — never the team defending it.
export function awardGoal(match, goalX) {
  const scoringTeam = goalX < PITCH_CX
    ? (match.half === 1 ? 'away' : 'home')
    : (match.half === 1 ? 'home' : 'away');
  match.score[scoringTeam]++;
  match.goalTeam = scoringTeam;
  match.goalScorer = teamPlayers(match, scoringTeam)
    .filter((p) => p.role !== 'GK')
    .sort((a, b) => Math.hypot(a.x - match.ball.x, a.y - match.ball.y) - Math.hypot(b.x - match.ball.x, b.y - match.ball.y))[0];
  match.phase = 'goal'; match.phaseT = 0;
  match.banner = 'GOAL!';
  match.bannerSub = `${CLUBS[scoringTeam].name} — ${match.score.home} : ${match.score.away}`;
  match.crowdWave = 1; match.crowdExcite = 1;
  for (const p of teamPlayers(match, scoringTeam)) p.celebrate = true;
  logEvent(match, 'goal', { team: scoringTeam, score: { ...match.score } });
  return scoringTeam;
}

// The ball crossed a goal line outside the mouth (or over the bar).
// `goalX` is the line crossed; `lastTouch` is who touched it last.
// Defenders touching it last concede a corner; attackers give a goal kick.
export function awardDeadBall(match, goalX) {
  const defending = goalX < PITCH_CX
    ? (match.half === 1 ? 'home' : 'away')   // left goal defended by...
    : (match.half === 1 ? 'away' : 'home');  // ...this team this half
  const attacking = otherTeam(defending);
  const corner = match.lastTouch === defending;
  const sideY = match.ball.y < PITCH_CY ? PITCH.y0 : PITCH.y1;
  const gx = goalX < PITCH_CX ? PITCH.x0 : PITCH.x1;
  if (corner) {
    match.stats.corners++;
    buildTeams(match);
    const taker = teamPlayers(match, attacking).find((p) => p.role === 'FW');
    const cx = gx < PITCH_CX ? PITCH.x0 + 14 : PITCH.x1 - 14;
    taker.x = cx; taker.y = sideY < PITCH_CY ? PITCH.y0 + 22 : PITCH.y1 - 22;
    taker.face = gx < PITCH_CX ? 0 : Math.PI;
    placeBallForSetpiece(match, cx, taker.y, taker, attacking);
    match.phase = 'setpiece'; match.phaseT = 0;
    match.banner = 'CORNER';
    match.bannerSub = `${CLUBS[attacking].name} corner`;
    logEvent(match, 'corner', { team: attacking });
  } else {
    match.stats.goalKicks++;
    buildTeams(match);
    const taker = keeperOf(match, defending);
    const kx = gx < PITCH_CX ? PITCH.x0 + 56 : PITCH.x1 - 56;
    taker.x = kx; taker.y = PITCH_CY;
    placeBallForSetpiece(match, kx, PITCH_CY, taker, defending);
    match.phase = 'setpiece'; match.phaseT = 0;
    match.banner = 'GOAL KICK';
    match.bannerSub = `${CLUBS[defending].name} goal kick`;
    logEvent(match, 'goalkick', { team: defending });
  }
  return corner ? 'corner' : 'goalkick';
}

function placeBallForSetpiece(match, x, y, taker, team) {
  const ball = match.ball;
  ball.x = x; ball.y = y; ball.z = 0; ball.vx = 0; ball.vy = 0; ball.vz = 0;
  ball.owner = taker; ball.lastTouch = team;
  match.lastTouch = team;
  // The taker stands just off the ball so the ball is theirs at once.
  taker.x = x + (x < PITCH_CX ? -16 : 16);
  taker.y = y;
  for (const p of match.players) { p.vx = 0; p.vy = 0; p.slideT = 0; p.diveT = 0; }
}

// The ball crossed a touchline: a throw-in to the team that did NOT touch it.
export function awardThrowIn(match, exitX, exitY) {
  match.stats.throwIns++;
  const team = otherTeam(match.lastTouch);
  const x = Math.max(PITCH.x0 + 24, Math.min(PITCH.x1 - 24, exitX));
  const y = exitY < PITCH_CY ? PITCH.y0 + 6 : PITCH.y1 - 6;
  const taker = teamPlayers(match, team)
    .filter((p) => p.role !== 'GK')
    .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
  taker.x = x; taker.y = y;
  placeBallForSetpiece(match, x, y, taker, team);
  match.phase = 'setpiece'; match.phaseT = 0;
  match.banner = 'THROW-IN';
  match.bannerSub = `${CLUBS[team].name} throw-in`;
  logEvent(match, 'throwin', { team });
}

export function startHalftime(match) {
  match.phase = 'halftime'; match.phaseT = 0;
  match.banner = 'HALF TIME';
  match.bannerSub = `${CLUBS.home.name} ${match.score.home} : ${match.score.away} ${CLUBS.away.name}`;
  logEvent(match, 'halftime', { score: { ...match.score } });
}

export function startSecondHalf(match) {
  match.half = 2; match.halfElapsed = 0;
  // Home kicked off the first half, so Ember Rovers start the second.
  setupKickoff(match, 'away');
}

export function startFulltime(match) {
  match.phase = 'fulltime'; match.phaseT = 0;
  const winner = match.score.home === match.score.away ? null
    : (match.score.home > match.score.away ? 'home' : 'away');
  match.banner = 'FULL TIME';
  match.bannerSub = winner
    ? `${CLUBS[winner].name} win the Ember Cup!`
    : 'All square after 90 minutes — a draw!';
  match.crowdWave = 1; match.crowdExcite = 1;
  logEvent(match, 'fulltime', { score: { ...match.score } });
}

// A brand-new match, keeping the same seed and auto mode.
export function resetMatch(match) {
  const auto = match.auto, muted = match.muted, seed = match.seed;
  const fresh = createMatch(seed);
  fresh.auto = auto; fresh.muted = muted;
  Object.keys(match).forEach((k) => delete match[k]);
  Object.assign(match, fresh);
  setupKickoff(match, 'home');
  match.phase = 'kickoff';
}

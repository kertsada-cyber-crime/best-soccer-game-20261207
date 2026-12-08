// Ember Cup — every tuning number, club and pitch fact in one place.
// The game is a fixed 1280x720 logical area; the renderer scales it to the window,
// so no rule below depends on the screen size.

export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The pitch rectangle, in logical pixels. Goals sit on its left and right edges. */
export const PITCH = { x: 80, y: 110, w: 1120, h: 500 };
export const PITCH_CX = PITCH.x + PITCH.w / 2;
export const PITCH_CY = PITCH.y + PITCH.h / 2;

/** Goal mouth height, how far the net sticks out, post radius, crossbar height (ball z). */
export const GOAL = { mouth: 132, depth: 26, post: 5, bar: 42 };

/**
 * One half lasts this many real seconds. The match clock runs at half speed:
 * one real second is half a game minute, so a 90-real-second half shows
 * 00:00–45:00, the second half 45:00–90:00, and full-time reads 90:00 —
 * the same shape as a real 90-minute match.
 */
export const HALF_SECONDS = 90;
export const FULL_SECONDS = HALF_SECONDS * 2;
/** Game minutes shown per real second of play. */
export const MINUTES_PER_SECOND = 45 / HALF_SECONDS;

/** How long the goal celebration and the half-time break last, in real seconds. */
export const CELEBRATE_SECONDS = 3;
export const BREAK_SECONDS = 4;

/** The two fictional clubs. Home attacks right in the first half, left in the second. */
export const CLUBS = {
  home: { name: 'Harbour Lights', short: 'HAR', colour: '#2f7fe0', trim: '#cfe6ff', keeper: '#f2c94c' },
  away: { name: 'Ember Rovers', short: 'EMB', colour: '#d94f3d', trim: '#ffd9cf', keeper: '#37b06a' },
};

/** Formation spots as fractions of the pitch, measured from the team's own goal line. */
export const FORMATION = [
  { role: 'GK', x: 0.04, y: 0.5, num: 1 },
  { role: 'DF', x: 0.24, y: 0.26, num: 2 },
  { role: 'DF', x: 0.24, y: 0.74, num: 3 },
  { role: 'MF', x: 0.48, y: 0.5, num: 8 },
  { role: 'FW', x: 0.7, y: 0.5, num: 9 },
];

export const PLAYER = {
  radius: 13,
  walk: 175,
  sprint: 268,
  withBall: 152,
  withBallSprint: 225,
  accel: 1400,
  staminaMax: 100,
  staminaDrain: 30,
  staminaRegen: 16,
  staminaRegenIdle: 24,
  slideSpeed: 420,
  slideSeconds: 0.45,
  slideCooldown: 1.1,
  stumbleSeconds: 0.5,
  passSpeed: 560,
  passLead: 0.35,
  throughSeconds: 0.35,
  shootMin: 520,
  shootMax: 1080,
  shootChargeSeconds: 0.9,
  shootRange: 300,
  trapRadius: 20,
  controlRadius: 26,
};

export const BALL = {
  radius: 9,
  friction: 1.1,
  airDrag: 0.25,
  gravity: 950,
  bounce: 0.45,
  maxSpeed: 1250,
};

export const PALETTE = {
  surround: '#0d2b18',
  stand: '#12291b',
  standEdge: '#1d3a28',
  grassA: '#2f9e4f',
  grassB: '#2a8f47',
  line: 'rgba(255,255,255,0.92)',
  net: 'rgba(255,255,255,0.55)',
  post: '#f4f6f8',
  panel: 'rgba(10,16,12,0.82)',
  panelEdge: 'rgba(255,255,255,0.25)',
  text: '#f2f5f0',
  muted: '#b9c6bb',
  gold: '#f2c94c',
  ball: '#f8f9f5',
  shadow: 'rgba(0,0,0,0.35)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Small seeded random generator (mulberry32): shots and autopilots stay deterministic. */
export function createRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Format the match clock. `elapsedSeconds` is real seconds of play; the clock
 * shows game minutes at half speed, so 90 real seconds read 45:00, 180 read
 * 90:00, and a second-half moment such as 134.8 real seconds reads 67:23.
 */
export function formatClock(elapsedSeconds) {
  const totalMinutes = Math.max(0, Math.min(FULL_SECONDS, elapsedSeconds)) * MINUTES_PER_SECOND;
  const minutes = Math.floor(totalMinutes);
  const seconds = Math.floor((totalMinutes - minutes) * 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/** Game minutes shown as a plain number, e.g. 67 for the 67th minute. */
export function clockMinutes(elapsedSeconds) {
  return Math.floor(Math.max(0, Math.min(FULL_SECONDS, elapsedSeconds)) * MINUTES_PER_SECOND);
}

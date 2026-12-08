// Ember Cup — configuration: clubs, pitch geometry, tuning and the match clock.
// One job only: every magic number the rest of the game needs lives here.

export const VIEW = { width: 1280, height: 720 };

// The pitch sits between two stands. Goals stand on the left and right edges.
export const PITCH = {
  x0: 78, y0: 92, x1: 1202, y1: 628,
  goalDepth: 20, goalHalf: 74,      // goal mouth is 148 px tall
  postRadius: 5, crossbarZ: 26,     // a ball higher than this flies over the bar
  spotRadius: 4,
};
export const PITCH_CX = (PITCH.x0 + PITCH.x1) / 2;
export const PITCH_CY = (PITCH.y0 + PITCH.y1) / 2;

export const CLUBS = {
  home: {
    key: 'home', name: 'Harbour Lights', short: 'HAR',
    shirt: '#1d6fd1', shirtDark: '#15519c', shorts: '#f4f6f8',
    socks: '#1d6fd1', trim: '#ffd23e', skin: '#e8b98a',
  },
  away: {
    key: 'away', name: 'Ember Rovers', short: 'EMB',
    shirt: '#d8442a', shirtDark: '#a52f1c', shorts: '#22262b',
    socks: '#d8442a', trim: '#ffffff', skin: '#c98d5f',
  },
};

// A match is two 90-second halves. One real second is half a minute of
// match time, so the clock runs 00:00 -> 45:00 -> 90:00.
export const CLOCK = {
  halfRealSeconds: 90,
  minutesPerRealSecond: 0.5,
  halfMinutes: 45,
  fullMinutes: 90,
};

export const TUNING = {
  playerSpeed: 168, keeperSpeed: 158, sprintMul: 1.42,
  accel: 1500, friction: 6.5,
  staminaMax: 100, staminaDrain: 34, staminaRecover: 15,
  slideSpeed: 430, slideTime: 0.34, slideCooldown: 1.1,
  ballFriction: 1.35, ballAirFriction: 0.25, ballGravity: 300,
  trapRadius: 20, stealRadius: 22, passSpeed: 430, passLead: 0.45,
  shotBase: 400, shotPower: 460, shotLift: 34, shotLiftPower: 70,
  throughSpeed: 560, keeperDiveSpeed: 330, keeperReact: 250,
  aiThink: 0.22, goalCelebrate: 2.8, setpiecePause: 1.4,
  halftimePause: 3.2, kickoffPause: 1.1,
};

export const KEYS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  pass: ['KeyJ', 'KeyZ'], shoot: ['KeyK', 'KeyX'],
  sprint: ['ShiftLeft', 'ShiftRight'], slide: ['Space'],
  pause: ['KeyP', 'Escape'], mute: ['KeyM'], start: ['Enter'],
};

export function formatClock(totalMinutes) {
  const m = Math.floor(totalMinutes);
  const s = Math.floor((totalMinutes - m) * 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// How many seconds of celebration a goal gets before the next kickoff.
export const GOAL_PAUSE = 2.8;
export function clockMinutes(half, elapsedReal) {
  const base = half === 1 ? 0 : CLOCK.halfMinutes;
  return Math.min(base + elapsedReal * CLOCK.minutesPerRealSecond, half === 1 ? 45 : 90);
}

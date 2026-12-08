// Ember Cup — the crowd in the stands and every sound the game makes.
// The crowd is a field of little supporters — a shirt-coloured body with a
// head, each a slightly different size — who sway, jump and roll a Mexican
// wave down the stand when a goal goes in; the sounds are all synthesised
// with WebAudio, so the game loads no audio file.

import { createRng } from './config.js';

/** Shirt colours the crowd wears, and the skin tones of their heads. */
export const CROWD_SHIRTS = ['#e8e4d8', '#d94f3d', '#2f7fe0', '#f2c94c', '#7ec850', '#e88bb0', '#8b93a3'];
export const CROWD_SKINS = ['#f0c8a0', '#e0ac69', '#c68642', '#8d5524', '#f5d0a9'];

/** Build the crowd: one supporter per seat, with a seat position, a personal phase and size. */
export function createCrowd(seed, seats) {
  const rng = createRng(seed);
  const fans = seats.map((seat) => ({
    x: seat.x,
    y: seat.y,
    phase: rng() * Math.PI * 2,
    hue: rng(),
    skin: rng(),
    size: 0.85 + rng() * 0.5,
    jump: 0,
  }));
  return {
    fans,
    /** 0 = quiet, 1 = roaring. Rises on a goal, fades slowly. */
    excitement: 0.25,
    waveT: 0,
    /** How far the Mexican wave has travelled across the stands, in pixels. */
    waveX: -200,
    time: 0,
  };
}

/** Lay seats out in the stands ringing the pitch, in stepped rows. */
export function standSeats(pitch, view) {
  const seats = [];
  const gap = 17;
  for (let x = 14; x < view.width - 10; x += gap) {
    for (const y of [22, 42, 62, 82]) seats.push({ x, y });
    for (const y of [view.height - 78, view.height - 58, view.height - 38, view.height - 18]) seats.push({ x, y });
  }
  for (let y = pitch.y + 10; y < pitch.y + pitch.h; y += gap) {
    for (const x of [22, 42, 62]) seats.push({ x, y });
    for (const x of [view.width - 62, view.width - 42, view.width - 22]) seats.push({ x, y });
  }
  return seats;
}

/** Advance the crowd one step: excitement fades, the wave rolls on after a goal. */
export function stepCrowd(crowd, dt) {
  crowd.time += dt;
  crowd.excitement = Math.max(0.18, crowd.excitement - dt * 0.12);
  if (crowd.waveT > 0) {
    crowd.waveT -= dt;
    crowd.waveX += dt * 520;
  }
}

/** A goal: the crowd erupts and a wave starts at the left stand. */
export function crowdGoal(crowd) {
  crowd.excitement = 1;
  crowd.waveT = 4;
  crowd.waveX = -200;
}

/** A near miss or a save: a short gasp, half the roar. */
export function crowdOoh(crowd) {
  crowd.excitement = Math.max(crowd.excitement, 0.6);
}

// ---- Sound: one lazy AudioContext, three synthetic effects. ----

let audio = null;
let muted = false;

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

function context() {
  if (muted) return null;
  try {
    if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') void audio.resume();
    return audio;
  } catch {
    return null;
  }
}

/** A referee's whistle: two tones, then a long blast. */
export function soundWhistle(long) {
  const ctx = context();
  if (!ctx) return;
  const now = ctx.currentTime;
  const bursts = long ? [[0, 0.7], [0.85, 0.5]] : [[0, 0.18], [0.24, 0.18]];
  for (const [at, dur] of bursts) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(2350, now + at);
    osc.frequency.setValueAtTime(2150, now + at + dur / 2);
    gain.gain.setValueAtTime(0.0001, now + at);
    gain.gain.exponentialRampToValueAtTime(0.12, now + at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + at + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now + at);
    osc.stop(now + at + dur + 0.05);
  }
}

/** A kick: a short low thump, harder for a harder shot. */
export function soundKick(power) {
  const ctx = context();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(160 + 120 * power, now);
  osc.frequency.exponentialRampToValueAtTime(55, now + 0.12);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.25 + 0.3 * power, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.16);
}

/** A goal roar: filtered noise that swells, then a whistle over the top. */
export function soundCheer() {
  const ctx = context();
  if (!ctx) return;
  const now = ctx.currentTime;
  const length = Math.floor(ctx.sampleRate * 1.6);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 900;
  filter.Q.value = 0.6;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.5, now + 0.15);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start(now);
  soundWhistle(false);
}

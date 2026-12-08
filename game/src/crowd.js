// Ember Cup — the crowd and the sound: stands full of people who jump and
// wave when a goal goes in, plus synthesised WebAudio (no audio files).
// One job only: atmosphere.

import { PITCH } from './config.js';

// Tiny deterministic RNG so a seeded screenshot stages the same crowd.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SHIRT_COLORS = [
  '#e8e4da', '#d8442a', '#1d6fd1', '#ffd23e', '#3fae5a', '#e07ab0',
  '#f4f6f8', '#22262b', '#7a4fd0', '#e8912a', '#2ab0c9', '#c94f6d',
];
const SKINS = ['#e8b98a', '#c98d5f', '#8a5a3b', '#f0c8a0', '#6e4426'];

export function buildCrowd(seed) {
  const rand = mulberry32(seed);
  const people = [];
  // Two stands: a top tier and a bottom tier, each three rows deep.
  for (const side of ['top', 'bottom']) {
    for (let row = 0; row < 3; row++) {
      const yBase = side === 'top' ? 18 + row * 20 : 706 - row * 20;
      for (let x = 46; x < 1240; x += 15) {
        if (rand() < 0.12) continue; // gaps keep it from looking tiled
        people.push({
          x: x + (rand() - 0.5) * 7, y: yBase + (rand() - 0.5) * 4,
          shirt: SHIRT_COLORS[(rand() * SHIRT_COLORS.length) | 0],
          skin: SKINS[(rand() * SKINS.length) | 0],
          phase: rand() * Math.PI * 2,
          jump: 0.4 + rand() * 0.9, side,
        });
      }
    }
  }
  return people;
}

// The crowd's excitement level (0..1) drives how high they jump.
export function crowdJump(match, person, time) {
  const wave = match.crowdWave > 0
    ? Math.sin(time * 6 - person.x * 0.012) * 5 * match.crowdWave : 0;
  const bounce = Math.abs(Math.sin(time * 2.2 + person.phase)) * 2 * (0.3 + match.crowdExcite);
  return wave + bounce * person.jump;
}

let audioCtx = null;
let muted = false;
let cheerNodes = [];

export function setMuted(value) { muted = value; }

function ctx() {
  if (!audioCtx) {
    try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function tone(freq, dur, type, gain, when = 0) {
  const ac = ctx();
  if (!ac || muted) return;
  const t0 = ac.currentTime + when;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

export function playWhistle(long = false) {
  tone(2350, long ? 0.7 : 0.22, 'square', 0.05);
  tone(2480, long ? 0.7 : 0.22, 'square', 0.04);
  if (long) { tone(2350, 0.5, 'square', 0.05, 0.75); tone(2480, 0.5, 'square', 0.04, 0.75); }
}

export function playKick(power = 0.5) {
  tone(150 + power * 60, 0.09, 'sine', 0.16 + power * 0.14);
  tone(90, 0.12, 'triangle', 0.12);
}

export function playBounce() { tone(220, 0.06, 'sine', 0.08); }

export function playCheer() {
  const ac = ctx();
  if (!ac || muted) return;
  const dur = 1.6;
  const buffer = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass'; filter.frequency.value = 900; filter.Q.value = 0.6;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.22, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
  src.connect(filter).connect(g).connect(ac.destination);
  src.start();
  cheerNodes.push(src);
}

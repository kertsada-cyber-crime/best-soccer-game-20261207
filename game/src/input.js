// Ember Cup — input: keyboard and mouse, with edge-triggered presses.
// One job only: turn raw events into a clean state the game loop reads.

import { KEYS } from './config.js';

export function createInput(canvas) {
  const input = {
    up: false, down: false, left: false, right: false,
    sprint: false, passHeld: false, shootHeld: false,
    passPressed: false, passReleased: false, passHoldDuration: 0,
    shootPressed: false, shootReleased: false, shootHoldDuration: 0,
    slidePressed: false, pausePressed: false, mutePressed: false,
    startPressed: false, passHoldTime: 0, shootHoldTime: 0,
    mouseX: 640, mouseY: 360, mousePressed: false, mouseDown: false,
    clickX: 0, clickY: 0, clicked: false,
  };

  const codeIn = (list, code) => list.includes(code);
  const key = (e) => {
    const c = e.code;
    if (codeIn(KEYS.up, c)) input.up = true;
    if (codeIn(KEYS.down, c)) input.down = true;
    if (codeIn(KEYS.left, c)) input.left = true;
    if (codeIn(KEYS.right, c)) input.right = true;
    if (codeIn(KEYS.sprint, c)) input.sprint = true;
    if (codeIn(KEYS.pass, c)) { if (!input.passHeld) input.passPressed = true; input.passHeld = true; }
    if (codeIn(KEYS.shoot, c)) { if (!input.shootHeld) input.shootPressed = true; input.shootHeld = true; }
    if (codeIn(KEYS.slide, c)) input.slidePressed = true;
    if (codeIn(KEYS.pause, c)) input.pausePressed = true;
    if (codeIn(KEYS.mute, c)) input.mutePressed = true;
    if (codeIn(KEYS.start, c)) input.startPressed = true;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(c)) e.preventDefault();
  };
  const keyup = (e) => {
    const c = e.code;
    if (codeIn(KEYS.up, c)) input.up = false;
    if (codeIn(KEYS.down, c)) input.down = false;
    if (codeIn(KEYS.left, c)) input.left = false;
    if (codeIn(KEYS.right, c)) input.right = false;
    if (codeIn(KEYS.sprint, c)) input.sprint = false;
    if (codeIn(KEYS.pass, c)) {
      if (input.passHeld) input.passReleased = true;
      input.passHoldDuration = input.passHoldTime;
      input.passHeld = false;
    }
    if (codeIn(KEYS.shoot, c)) {
      if (input.shootHeld) input.shootReleased = true;
      input.shootHoldDuration = input.shootHoldTime;
      input.shootHeld = false;
    }
  };

  const toGame = (e) => {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * 1280,
      y: ((e.clientY - r.top) / r.height) * 720,
    };
  };
  const mouseMove = (e) => {
    const p = toGame(e);
    input.mouseX = p.x; input.mouseY = p.y;
  };
  const mouseDown = (e) => {
    const p = toGame(e);
    input.mouseX = p.x; input.mouseY = p.y;
    input.mouseDown = true; input.mousePressed = true;
    input.clickX = p.x; input.clickY = p.y; input.clicked = true;
  };
  const mouseUp = () => { input.mouseDown = false; };

  window.addEventListener('keydown', key);
  window.addEventListener('keyup', keyup);
  canvas.addEventListener('mousemove', mouseMove);
  canvas.addEventListener('mousedown', mouseDown);
  window.addEventListener('mouseup', mouseUp);
  return input;
}

// Held-button timers advance here; call once per frame with dt.
export function tickInput(input, dt) {
  if (input.passHeld) input.passHoldTime += dt; else input.passHoldTime = 0;
  if (input.shootHeld) input.shootHoldTime += dt; else input.shootHoldTime = 0;
}

// Edge flags live for exactly one frame; call after the loop reads them.
export function clearEdges(input) {
  input.passPressed = false; input.passReleased = false;
  input.shootPressed = false;
  input.shootReleased = false; input.slidePressed = false;
  input.pausePressed = false; input.mutePressed = false;
  input.startPressed = false; input.mousePressed = false; input.clicked = false;
}

export function moveVector(input) {
  const x = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const y = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const len = Math.hypot(x, y);
  return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
}

// The direction the controlled player is trying to move (for pass aim).
export function aimAngle(input, fallback) {
  const v = moveVector(input);
  return (v.x !== 0 || v.y !== 0) ? Math.atan2(v.y, v.x) : fallback;
}

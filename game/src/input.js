// Ember Cup — keyboard and mouse input. Held keys give a steering direction and
// charge the pass and shot; one-shot presses (tackle, confirm, pause) are queued
// as edge flags and taken once by the loop, so a press between two frames is never
// lost and never counted twice.

import { PLAYER } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const PASS = new Set(['KeyJ', 'KeyZ']);
const SHOOT = new Set(['KeyK', 'KeyX']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);
const SLIDE = new Set(['Space']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);

/** A blank command: no movement, no button held, nothing pressed. */
export function blankCommand() {
  return {
    mx: 0, my: 0, sprint: false,
    passTap: false, passHold: false, passHoldTime: 0,
    shootHold: false, shootPower: 0, shootRelease: false,
    slideTap: false, click: null,
  };
}

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let passDownAt = -1;
  let shootDownAt = -1;
  let slideQueued = false;
  let click = null;
  let now = 0;

  function codeOf(event) {
    return event.code;
  }

  window.addEventListener('keydown', (event) => {
    const code = codeOf(event);
    if (UP.has(code) || DOWN.has(code) || LEFT.has(code) || RIGHT.has(code) ||
        PASS.has(code) || SHOOT.has(code) || SPRINT.has(code) || SLIDE.has(code) ||
        CONFIRM.has(code) || PAUSE.has(code) || MUTE.has(code)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    held.add(code);
    if (PASS.has(code)) passDownAt = now;
    if (SHOOT.has(code)) shootDownAt = now;
    if (SLIDE.has(code)) slideQueued = true;
    if (CONFIRM.has(code)) actions |= ACTION_CONFIRM;
    if (PAUSE.has(code)) actions |= ACTION_PAUSE;
    if (MUTE.has(code)) actions |= ACTION_MUTE;
  });
  window.addEventListener('keyup', (event) => {
    held.delete(codeOf(event));
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.clear();
    passDownAt = -1;
    shootDownAt = -1;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((event.clientY - rect.top) / rect.height) * canvas.height;
    click = { x, y };
    actions |= ACTION_CONFIRM;
  });

  function anyHeld(set) {
    for (const code of set) if (held.has(code)) return true;
    return false;
  }

  return {
    /** Advance the input clock (seconds); call once per fixed step, before poll(). */
    tick(dt) {
      now += dt;
    },

    /** The command for this step: steering, sprint, pass/shoot edges and any click. */
    poll() {
      const cmd = blankCommand();
      const mx = (anyHeld(RIGHT) ? 1 : 0) - (anyHeld(LEFT) ? 1 : 0);
      const my = (anyHeld(DOWN) ? 1 : 0) - (anyHeld(UP) ? 1 : 0);
      const len = Math.hypot(mx, my);
      if (len > 0) {
        cmd.mx = mx / len;
        cmd.my = my / len;
      }
      cmd.sprint = anyHeld(SPRINT);
      const passHeld = anyHeld(PASS);
      cmd.passHold = passHeld;
      if (passHeld && passDownAt >= 0) cmd.passHoldTime = now - passDownAt;
      if (!passHeld && passDownAt >= 0) {
        cmd.passTap = true;
        cmd.passHoldTime = now - passDownAt;
        passDownAt = -1;
      }
      const shootHeld = anyHeld(SHOOT);
      cmd.shootHold = shootHeld;
      if (shootHeld && shootDownAt >= 0) {
        cmd.shootPower = Math.min(1, (now - shootDownAt) / PLAYER.shootChargeSeconds);
      }
      if (!shootHeld && shootDownAt >= 0) {
        cmd.shootRelease = true;
        cmd.shootPower = Math.min(1, (now - shootDownAt) / PLAYER.shootChargeSeconds);
        shootDownAt = -1;
      }
      if (slideQueued) {
        cmd.slideTap = true;
        slideQueued = false;
      }
      if (click !== null) {
        cmd.click = click;
        click = null;
      }
      return cmd;
    },

    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}

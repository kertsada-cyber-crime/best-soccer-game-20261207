// Ember Cup — boot and the one loop: input is read every frame, the world advances
// in fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The match moves between title, kickoff, play,
// goal, half-time and full-time; the crowd and the sounds follow the events.
//
// ?seed=N fixes the crowd and the bounces. ?shot=cover|kickoff|goal|fulltime
// (with &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { STEP } from './config.js';
import { PITCH, VIEW } from './config.js';
import { createWorld, startMatch, stepWorld } from './world.js';
import {
  EVENT_FULLTIME, EVENT_GOAL, EVENT_HALFTIME, EVENT_KICK, EVENT_SAVE,
  EVENT_TACKLE, EVENT_WHISTLE, PHASE_DEADBALL, PHASE_FULLTIME, PHASE_GOAL,
  PHASE_HALFTIME, PHASE_KICKOFF, PHASE_PLAY, PHASE_TITLE,
} from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, blankCommand, createInput } from './input.js';
import {
  createCrowd, crowdGoal, crowdOoh, isMuted, setMuted, soundCheer, soundKick,
  soundWhistle, standSeats, stepCrowd,
} from './crowd.js';
import {
  SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_HALFTIME, SCREEN_KICKOFF, SCREEN_PAUSED,
  SCREEN_PLAY, SCREEN_TITLE, createRenderer,
} from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const crowd = createCrowd(seed + 101, standSeats(PITCH, VIEW));
const renderer = createRenderer(canvas);
// The playtest harness reads the live match through this handle.
window.__world = world;

function screenForPhase(phase, paused) {
  if (paused) return SCREEN_PAUSED;
  switch (phase) {
    case PHASE_TITLE: return SCREEN_TITLE;
    case PHASE_KICKOFF: return SCREEN_KICKOFF;
    case PHASE_GOAL: return SCREEN_GOAL;
    case PHASE_HALFTIME: return SCREEN_HALFTIME;
    case PHASE_FULLTIME: return SCREEN_FULLTIME;
    default: return SCREEN_PLAY;
  }
}

function runShot(name) {
  const scene = stageShot(name, world, crowd);
  let painted = 0;
  function paint() {
    renderer.draw(world, {
      screen: scene.screen, crowd, power: null, time: performance.now() / 1000,
    });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let paused = false;
  let accumulator = 0;
  let last = performance.now();
  let lastCmd = blankCommand();
  let viewTime = 0;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function react(events) {
    if (events & EVENT_GOAL) {
      crowdGoal(crowd);
      soundCheer();
      announce(`Goal! ${world.score.home} - ${world.score.away}.`);
    }
    if (events & EVENT_SAVE) {
      crowdOoh(crowd);
      announce('Saved by the keeper!');
    }
    if (events & EVENT_KICK) soundKick(0.5);
    if (events & EVENT_TACKLE) soundKick(0.15);
    if (events & EVENT_WHISTLE) {
      soundWhistle((events & (EVENT_FULLTIME | EVENT_HALFTIME)) !== 0);
      if (events & EVENT_HALFTIME) announce('Half time.');
      if (events & EVENT_FULLTIME) {
        announce(`Full time. Harbour Lights ${world.score.home}, Ember Rovers ${world.score.away}.`);
      }
    }
  }

  function startGame() {
    startMatch(world);
    paused = false;
    accumulator = 0;
    announce('Playing. Harbour Lights against Ember Rovers.');
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      setMuted(!isMuted());
      announce(isMuted() ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) {
      if (world.phase === PHASE_TITLE || world.phase === PHASE_FULLTIME) startGame();
      else if (paused) {
        paused = false;
        announce('Playing.');
      }
    }
    if ((actions & ACTION_PAUSE) && world.phase === PHASE_PLAY) {
      paused = !paused;
      announce(paused ? 'Paused.' : 'Playing.');
    }
  }

  function step() {
    input.tick(STEP);
    lastCmd = input.poll();
    if (world.phase === PHASE_PLAY) {
      const events = stepWorld(world, lastCmd, STEP);
      react(events);
    } else if (world.phase === PHASE_KICKOFF || world.phase === PHASE_GOAL ||
               world.phase === PHASE_HALFTIME || world.phase === PHASE_DEADBALL) {
      const events = stepWorld(world, blankCommand(), STEP);
      react(events);
    }
    stepCrowd(crowd, STEP);
    viewTime += STEP;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (!paused) {
      while (accumulator >= STEP) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const power = lastCmd.shootHold ? lastCmd.shootPower : null;
    renderer.draw(world, {
      screen: screenForPhase(world.phase, paused),
      crowd,
      power,
      time: viewTime,
    });
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && world.phase === PHASE_PLAY) {
      paused = true;
      announce('Paused.');
    }
  });

  announce('Ember Cup. Press Enter or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

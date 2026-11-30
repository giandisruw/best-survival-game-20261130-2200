// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: title, play, paused, game over and win.
// One-shot presses are taken once per frame and handed to the first step only, so a
// press between two frames is never lost and never counted twice.
//
// ?seed=N fixes the world. ?shot=day|gather|night|dawn (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
// Click-to-move: clicking the ground walks there; clicking a nearby node gathers it;
// clicking with a build selected places it. Keys: WASD/arrows move, E gather,
// Space swing the lantern, Q eat a berry, 1-4 build, P pause, M mute.

import { BEST_KEY, PLAYER, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BUILD, EVENT_DAWN, EVENT_EAT, EVENT_GATHER, EVENT_HIT, EVENT_OVER, EVENT_REPEL, EVENT_WIN, EVENT_WOLF_GONE } from './world.js';
import {
  ACTION_CONFIRM, ACTION_EAT, ACTION_GATHER, ACTION_PAUSE, ACTION_SWING, createInput,
} from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
// A handle for play-testing from the console: window.__embervale.world.state.
window.__embervale = { world, seed };
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, world, scene.screen, scene.best, null, { x: world.state.player.x, y: world.state.player.y });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let buildMode = null;
  let accumulator = 0;
  let last = performance.now();
  let moveTarget = null;
  let gatherNode = null;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    buildMode = null;
    moveTarget = null;
    gatherNode = null;
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Playing. Gather by day, survive the night.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    if (won) { audio.win(); announce(`You survived Embervale! Score ${world.state.score}.`); }
    else { audio.over(); announce(`The lantern goes out. Score ${world.state.score}. Best ${best}.`); }
  }

  function playEventSound(events) {
    if (events & EVENT_GATHER) audio.gather();
    if (events & EVENT_BUILD) audio.build();
    if (events & EVENT_EAT) audio.eat();
    if (events & EVENT_REPEL) audio.repel();
    if (events & EVENT_WOLF_GONE) audio.repel();
    if (events & EVENT_HIT) { audio.hit(); announce(`A Gloomfang bit you! Health ${Math.ceil(world.state.player.hp)}.`); }
    if (events & EVENT_DAWN) audio.dawn();
    if (events & EVENT_WIN) endGame(true);
    else if (events & EVENT_OVER) endGame(false);
  }

  /** Screen-level presses (start, pause, build keys). Returns true when handled. */
  function handleActions(actions) {
    const buildKey = input.takeBuildKey();
    if (buildKey === 'mute') {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
      return true;
    }
    if (buildKey && screen === SCREEN_PLAY) {
      if (buildKey === 'torch') {
        if (world.craft('torch', world.state.player.x, world.state.player.y)) playEventSound(EVENT_BUILD);
        else announce('Need 2 wood and 1 fibre for a torch.');
        return true;
      }
      buildMode = buildMode === buildKey ? null : buildKey;
      return true;
    }
    if (input.takeCancelBuild()) buildMode = null;
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) {
      startGame();
      return true;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      return true;
    }
    if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
      return true;
    }
    return false;
  }

  /** The pointer's position in world coordinates (the camera offset is the view's origin). */
  function mouseWorld() {
    const rect = canvas.getBoundingClientRect();
    const pointer = input.pointer;
    return {
      x: (pointer.x * 1280) / rect.width + renderer.camera.x,
      y: (pointer.y * 720) / rect.height + renderer.camera.y,
    };
  }

  function nearestNodeNear(point) {
    let bestNode = null;
    let bestD = Infinity;
    for (const node of world.state.nodes) {
      const d = Math.hypot(node.x - point.x, node.y - point.y);
      if (d < bestD) { bestD = d; bestNode = node; }
    }
    return bestD < 60 ? bestNode : null;
  }

  /** Translate the raw input into one step's command for the world. */
  function buildCommand(actions) {
    const p = world.state.player;
    const move = input.moveVector();
    if (move) {
      moveTarget = null;
      gatherNode = null;
    }
    // A click: start on a title/end screen, place a build, gather a node, or walk.
    if (input.takeClick()) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) {
        startGame();
        return { move: null, gather: null, swing: false, eat: false, place: null, moveTarget: null };
      }
      const point = mouseWorld();
      if (buildMode) {
        const placed = { kind: buildMode, x: point.x, y: point.y };
        buildMode = null;
        return { move: null, gather: null, swing: false, eat: false, place: placed, moveTarget: null };
      }
      const node = nearestNodeNear(point);
      if (node && Math.hypot(node.x - p.x, node.y - p.y) <= PLAYER.gatherRange) {
        gatherNode = node;
        return { move: null, gather: { active: true, x: node.x, y: node.y }, swing: false, eat: false, place: null, moveTarget: null };
      }
      gatherNode = null;
      moveTarget = point;
      p.facing = Math.atan2(point.y - p.y, point.x - p.x);
      return { move: null, gather: null, swing: true, eat: false, place: null, moveTarget };
    }
    // Keep gathering the clicked node until it is spent or the player walks away.
    if (gatherNode !== null) {
      if (!world.state.nodes.includes(gatherNode)) gatherNode = null;
      else if (Math.hypot(gatherNode.x - p.x, gatherNode.y - p.y) <= PLAYER.gatherRange) {
        return { move: null, gather: { active: true, x: gatherNode.x, y: gatherNode.y }, swing: false, eat: false, place: null, moveTarget: null };
      } else {
        moveTarget = { x: gatherNode.x, y: gatherNode.y };
      }
    }
    const gathering = input.gatherHeld();
    return {
      move,
      gather: gathering ? { active: true, x: p.x + Math.cos(p.facing) * 40, y: p.y + Math.sin(p.facing) * 40 } : null,
      swing: (actions & ACTION_SWING) !== 0,
      eat: (actions & ACTION_EAT) !== 0,
      place: null,
      moveTarget: move || gathering ? null : moveTarget,
    };
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) return;
    const events = world.step(STEP, buildCommand(actions));
    playEventSound(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    handleActions(actions);
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      let first = true;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(first ? actions : 0);
        first = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, world, screen, best, screen === SCREEN_PLAY ? buildMode : null, mouseWorld());
  }

  // Leaving the tab pauses a running game rather than letting wolves hunt unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Embervale, Last Lantern. Press Enter or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

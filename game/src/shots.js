// The screenshot scenes behind ?shot=day|gather|night|dawn. Each one plays the real
// rules forward from a fresh world for a fixed stretch, steered by a simple autopilot
// (walk to the nearest node and gather it, build a campfire as soon as it can afford
// one, stand by the fire at night and swing the lantern when a Gloomfang closes in,
// eat a berry when hungry), so the frame is what a real game looks like and the same
// seed always gives the same frame. The dawn scene's pilot plays properly — it is
// the win screen after surviving all three nights — while the night scene stops
// mid-hunt with the wolves circling the firelight.

import { DAY_LENGTH, FIELD, NIGHT_LENGTH, PLAYER, STEP } from './config.js';
import { EVENT_OVER, EVENT_WIN } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_WIN } from './render.js';

const SAMPLE = STEP;

function nearestNode(state, kind) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const node of state.nodes) {
    if (kind && node.kind !== kind) continue;
    const d = Math.hypot(node.x - p.x, node.y - p.y);
    if (d < bestD) { bestD = d; best = node; }
  }
  return best;
}

function nearestWolf(state) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const wolf of state.wolves) {
    const d = Math.hypot(wolf.x - p.x, wolf.y - p.y);
    if (d < bestD) { bestD = d; best = wolf; }
  }
  return { wolf: best, distance: bestD };
}

/** One autopilot decision: where to walk, whether to gather, swing, eat or build. */
function autopilot(world) {
  const state = world.state;
  const p = state.player;
  const cmd = { move: null, gather: null, swing: false, eat: false, place: null, moveTarget: null };
  const fire = world.nearestFire(p.x, p.y);

  // Eat before hunger bites.
  if (p.hunger < 45 && state.inv.berry > 0) cmd.eat = true;

  // A wolf at arm's length gets the lantern.
  const near = nearestWolf(state);
  if (near.wolf !== null && near.distance < PLAYER.swingRange + 14) {
    p.facing = Math.atan2(near.wolf.y - p.y, near.wolf.x - p.x);
    cmd.swing = true;
    return cmd;
  }

  // Night: hold the firelight; day: work.
  if (state.phase === 'night') {
    if (fire.build !== null) {
      const d = Math.hypot(fire.build.x - p.x, fire.build.y - p.y);
      if (d > 70) {
        cmd.moveTarget = { x: fire.build.x + 40, y: fire.build.y + 40 };
        return cmd;
      }
      return cmd;
    }
    // No fire yet at night: run from the nearest wolf.
    if (near.wolf !== null) {
      const a = Math.atan2(p.y - near.wolf.y, p.x - near.wolf.x);
      cmd.move = { x: Math.cos(a), y: Math.sin(a) };
      return cmd;
    }
    return cmd;
  }

  // Build a campfire as soon as the purse allows, then a shelter; fences only once
  // the fire is up, so the wood for the fire is never spent on fences first.
  if (world.canAfford('fire') && fire.build === null) {
    cmd.place = { kind: 'fire', x: p.x + 60, y: p.y + 40 };
    return cmd;
  }
  if (fire.build !== null && world.canAfford('shelter') && !state.builds.some((b) => b.kind === 'shelter')) {
    cmd.place = { kind: 'shelter', x: p.x - 90, y: p.y + 60 };
    return cmd;
  }
  if (fire.build !== null && world.canAfford('fence') && state.builds.filter((b) => b.kind === 'fence').length < 2) {
    cmd.place = { kind: 'fence', x: p.x + 90, y: p.y - 60 };
    return cmd;
  }

  // Gather the nearest node of the scarcest kind first.
  const want = state.inv.wood < 6 ? 'tree' : state.inv.stone < 4 ? 'rock' : state.inv.berry < 4 ? 'bush' : state.inv.fiber < 5 ? 'tuft' : null;
  const node = nearestNode(state, want) ?? nearestNode(state, null);
  if (node === null) return cmd;
  const d = Math.hypot(node.x - p.x, node.y - p.y);
  if (d <= PLAYER.gatherRange - 6) {
    cmd.gather = { active: true, x: node.x, y: node.y };
  } else {
    cmd.moveTarget = { x: node.x, y: node.y };
  }
  return cmd;
}

function runFor(world, seconds, capEvents) {
  const steps = Math.floor(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(SAMPLE, autopilot(world));
    if (capEvents && (events & (EVENT_OVER | EVENT_WIN))) break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best
 * score to show. Names: day (mid-morning, gathering), gather (camp built, stores
 * full), night (mid-hunt, wolves at the firelight), dawn (the win screen).
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'day') {
    runFor(world, 26, false);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'gather') {
    runFor(world, 44, false);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'night') {
    // Early in the first night: the hunt has begun, the wolves are circling the
    // firelight alive and close — later they would already be driven off.
    runFor(world, DAY_LENGTH + 9, false);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'dawn') {
    // Play all three nights through; the autopilot survives on the staged seed.
    runFor(world, DAY_LENGTH * 3 + NIGHT_LENGTH * 3 + 2, true);
    if (world.state.won) return { screen: SCREEN_WIN, best: world.state.score };
    if (world.state.over) return { screen: SCREEN_OVER, best: world.state.score };
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  runFor(world, 12, false);
  return { screen: SCREEN_PLAY, best: world.state.score };
}

export { FIELD };

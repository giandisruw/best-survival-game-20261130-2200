// Embervale's rules and state, with no drawing and no browser in it: the player, the
// resource nodes, the things you build, the day/night cycle, the Gloomfang wolves,
// hunger and health, winning and losing. step() advances one fixed step and returns
// what happened as bit flags, so the caller can react (sounds, announcements) without
// the world knowing about screens or sound. Nothing here allocates after createWorld
// returns, except the small respawn and toast lists, which are bounded.

import {
  BERRY_FOOD, DAY_LENGTH, FIELD, FIRE_HEAL, FIRE_LIGHT, HUNGER_DRAIN, NIGHTS_TO_WIN,
  NIGHT_LENGTH, NODE_YIELD, PLAYER, RECIPES, SCORE, SHELTER_HEAL, STARVE_DPS,
  TORCH_LIGHT, WOLF,
} from './config.js';
import { randomInt, randomPoint } from './random.js';

export const EVENT_GATHER = 1;
export const EVENT_BUILD = 2;
export const EVENT_HIT = 4;
export const EVENT_REPEL = 8;
export const EVENT_EAT = 16;
export const EVENT_DAWN = 32;
export const EVENT_WIN = 64;
export const EVENT_OVER = 128;
export const EVENT_WOLF_GONE = 256;

const NODE_COUNTS = { tree: 34, rock: 16, bush: 12, tuft: 18 };
const NODE_RADIUS = { tree: 26, rock: 24, bush: 22, tuft: 16 };
const POND = { x: 420, y: 1080, rx: 230, ry: 130 };

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function inPond(x, y) {
  const dx = (x - POND.x) / POND.rx;
  const dy = (y - POND.y) / POND.ry;
  return dx * dx + dy * dy < 1.15;
}

export function createWorld(random) {
  const player = {
    x: FIELD.width / 2, y: FIELD.height / 2, facing: -Math.PI / 2,
    hp: PLAYER.maxHp, hunger: PLAYER.maxHunger, torch: false,
    swingT: 0, swingCd: 0, invulnerable: 0, gatherT: 0, gatherNode: null,
    moveTarget: null,
  };
  const state = {
    player,
    inv: { wood: 0, stone: 0, berry: 2, fiber: 0 },
    nodes: [],
    builds: [],
    wolves: [],
    particles: [],
    respawns: [],
    decor: [],
    pond: POND,
    day: 1,
    phase: 'day',
    phaseT: 0,
    elapsed: 0,
    score: 0,
    gathered: 0,
    built: 0,
    repelled: 0,
    wolvesDrivenOff: 0,
    message: '',
    messageT: 0,
    over: false,
    won: false,
    overReason: '',
  };

  function scatterNodes() {
    state.nodes = [];
    for (const kind of Object.keys(NODE_COUNTS)) {
      for (let i = 0; i < NODE_COUNTS[kind]; i += 1) {
        let point;
        let tries = 0;
        do {
          point = randomPoint(random, FIELD.width, FIELD.height, 90);
          tries += 1;
        } while (tries < 20 && (inPond(point.x, point.y) || distance(point.x, point.y, FIELD.width / 2, FIELD.height / 2) < 150));
        state.nodes.push({ kind, x: point.x, y: point.y, hp: NODE_YIELD[kind].hits, maxHp: NODE_YIELD[kind].hits, sway: random() * Math.PI * 2 });
      }
    }
    state.decor = [];
    for (let i = 0; i < 130; i += 1) {
      const point = randomPoint(random, FIELD.width, FIELD.height, 40);
      state.decor.push({ x: point.x, y: point.y, kind: random() < 0.55 ? 'grass' : random() < 0.75 ? 'flower' : 'pebble', s: 0.6 + random() * 0.8 });
    }
  }

  function reset() {
    player.x = FIELD.width / 2;
    player.y = FIELD.height / 2;
    player.facing = -Math.PI / 2;
    player.hp = PLAYER.maxHp;
    player.hunger = PLAYER.maxHunger;
    player.torch = false;
    player.swingT = 0;
    player.swingCd = 0;
    player.invulnerable = 0;
    player.gatherT = 0;
    player.gatherNode = null;
    player.moveTarget = null;
    state.inv = { wood: 0, stone: 0, berry: 2, fiber: 0 };
    state.builds = [];
    state.wolves = [];
    state.particles = [];
    state.respawns = [];
    state.day = 1;
    state.phase = 'day';
    state.phaseT = 0;
    state.elapsed = 0;
    state.score = 0;
    state.gathered = 0;
    state.built = 0;
    state.repelled = 0;
    state.wolvesDrivenOff = 0;
    state.message = 'Day 1 — gather wood, stone and berries before dark.';
    state.messageT = 5;
    state.over = false;
    state.won = false;
    state.overReason = '';
    scatterNodes();
  }

  function say(text, seconds) {
    state.message = text;
    state.messageT = seconds ?? 3.5;
  }

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      if (state.particles.length > 120) return;
      const angle = random() * Math.PI * 2;
      const v = speed * (0.4 + random() * 0.8);
      state.particles.push({ x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v, life: 0.5 + random() * 0.4, maxLife: 0.9, color, size: 2 + random() * 3 });
    }
  }

  /** 1 in full daylight, 0 in the deep night, easing across dawn and dusk. */
  function daylight() {
    if (state.phase === 'day') {
      const dawn = Math.min(1, state.phaseT / 4);
      const dusk = Math.min(1, (DAY_LENGTH - state.phaseT) / 4);
      return 0.25 + 0.75 * Math.min(dawn, dusk);
    }
    const dusk = Math.min(1, state.phaseT / 4);
    const dawn = Math.min(1, (NIGHT_LENGTH - state.phaseT) / 4);
    return 0.25 * Math.min(dusk, dawn);
  }

  function nearestFire(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const build of state.builds) {
      if (build.kind !== 'fire') continue;
      const d = distance(x, y, build.x, build.y);
      if (d < bestD) { bestD = d; best = build; }
    }
    return { build: best, distance: bestD };
  }

  function nearShelter(x, y) {
    for (const build of state.builds) {
      if (build.kind === 'shelter' && distance(x, y, build.x, build.y) < 110) return true;
    }
    return false;
  }

  function canAfford(kind) {
    const recipe = RECIPES[kind];
    for (const key of Object.keys(recipe)) {
      if (key === 'label' || key === 'key') continue;
      if ((state.inv[key] ?? 0) < recipe[key]) return false;
    }
    return true;
  }

  function pay(kind) {
    const recipe = RECIPES[kind];
    for (const key of Object.keys(recipe)) {
      if (key === 'label' || key === 'key') continue;
      state.inv[key] -= recipe[key];
    }
  }

  function spotFree(x, y, radius) {
    if (inPond(x, y)) return false;
    if (x < 50 || y < 50 || x > FIELD.width - 50 || y > FIELD.height - 50) return false;
    for (const node of state.nodes) {
      if (distance(x, y, node.x, node.y) < radius + NODE_RADIUS[node.kind]) return false;
    }
    for (const build of state.builds) {
      if (distance(x, y, build.x, build.y) < radius + 34) return false;
    }
    return true;
  }

  /**
   * Build `kind` at (x, y). The torch is instant and equipped; the rest become a
   * structure on the ground. Returns true when something was built.
   */
  function craft(kind, x, y) {
    if (!RECIPES[kind] || !canAfford(kind)) return false;
    if (kind === 'torch') {
      if (player.torch) return false;
      pay(kind);
      player.torch = true;
      state.built += 1;
      state.score += SCORE.build;
      say('Torch lit — its flame keeps the Gloomfangs at arm\'s length.');
      burst(player.x, player.y, '#ffd23e', 10, 60);
      return true;
    }
    if (distance(x, y, player.x, player.y) > PLAYER.buildRange) return false;
    // A blocked spot is nudged: try a ring of points around it so a click beside a
    // tree still raises the building instead of doing nothing.
    const radius = kind === 'shelter' ? 46 : 30;
    let px = x;
    let py = y;
    if (!spotFree(px, py, radius)) {
      let found = false;
      for (const ring of [48, 96]) {
        for (let i = 0; i < 8 && !found; i += 1) {
          const angle = (i / 8) * Math.PI * 2;
          const cx = x + Math.cos(angle) * ring;
          const cy = y + Math.sin(angle) * ring;
          if (distance(cx, cy, player.x, player.y) <= PLAYER.buildRange && spotFree(cx, cy, radius)) {
            px = cx;
            py = cy;
            found = true;
          }
        }
        if (found) break;
      }
      if (!found) return false;
    }
    pay(kind);
    const build = { kind, x: px, y: py, hp: kind === 'fence' ? 50 : 999, maxHp: kind === 'fence' ? 50 : 999, born: state.elapsed };
    state.builds.push(build);
    state.built += 1;
    state.score += SCORE.build;
    if (kind === 'fire') say('Campfire built — its light is safety after dark.');
    else if (kind === 'shelter') say('Shelter built — rest beside it to mend your wounds.');
    else say('Spike fence raised — it will hold a Gloomfang for a while.');
    burst(x, y, '#e8b64c', 12, 70);
    return true;
  }

  function eatBerry() {
    if (state.inv.berry <= 0) { say('No berries — gather them from red bushes.'); return false; }
    if (player.hunger >= PLAYER.maxHunger) { say('Already full.'); return false; }
    state.inv.berry -= 1;
    player.hunger = Math.min(PLAYER.maxHunger, player.hunger + BERRY_FOOD);
    burst(player.x, player.y, '#c94f5e', 8, 50);
    return true;
  }

  function spawnWolves() {
    const count = 1 + state.day;
    for (let i = 0; i < count; i += 1) {
      const angle = random() * Math.PI * 2;
      const dist = 520 + random() * 220;
      const x = Math.min(FIELD.width - 60, Math.max(60, player.x + Math.cos(angle) * dist));
      const y = Math.min(FIELD.height - 60, Math.max(60, player.y + Math.sin(angle) * dist));
      state.wolves.push({ x, y, hp: WOLF.hp, biteCd: 0, fleeT: 0, attackFence: null, attackT: 0, phase: random() * Math.PI * 2, bold: 0, dashT: 0 });
    }
    say(`Night ${state.day} — ${count} Gloomfangs are hunting. Stay near your fire!`, 5);
  }

  function gatherStep(dt, intent) {
    // intent: {active, x, y} — E uses the player's own position, a mouse press its point.
    let node = null;
    let bestD = Infinity;
    for (const candidate of state.nodes) {
      const dPlayer = distance(player.x, player.y, candidate.x, candidate.y);
      if (dPlayer > PLAYER.gatherRange) continue;
      const dIntent = intent ? distance(intent.x, intent.y, candidate.x, candidate.y) : 0;
      if (intent && dIntent > 80) continue;
      if (dPlayer < bestD) { bestD = dPlayer; node = candidate; }
    }
    if (!intent || !intent.active || node === null) {
      player.gatherT = 0;
      player.gatherNode = null;
      return 0;
    }
    player.gatherNode = node;
    player.facing = Math.atan2(node.y - player.y, node.x - player.x);
    player.gatherT += dt;
    if (player.gatherT < PLAYER.gatherTime) return 0;
    player.gatherT = 0;
    node.hp -= 1;
    const gain = NODE_YIELD[node.kind];
    for (const key of Object.keys(gain)) {
      if (key === 'hits') continue;
      state.inv[key] = (state.inv[key] ?? 0) + gain[key];
    }
    state.gathered += 1;
    state.score += SCORE.gather;
    burst(node.x, node.y, node.kind === 'tree' ? '#6d9c58' : node.kind === 'rock' ? '#b9bec6' : node.kind === 'bush' ? '#c94f5e' : '#b8c95a', 8, 60);
    if (node.hp <= 0) {
      state.nodes.splice(state.nodes.indexOf(node), 1);
      state.respawns.push({ kind: node.kind, t: 20 });
      player.gatherNode = null;
    }
    return EVENT_GATHER;
  }

  function swingStep() {
    // A lantern swing in the facing direction: Gloomfangs caught in the arc are
    // knocked back and driven off for a while.
    let events = 0;
    for (const wolf of state.wolves) {
      const d = distance(player.x, player.y, wolf.x, wolf.y);
      if (d > PLAYER.swingRange + WOLF.radius) continue;
      const angle = Math.atan2(wolf.y - player.y, wolf.x - player.x);
      let diff = Math.abs(angle - player.facing);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff > PLAYER.swingArc / 2) continue;
      wolf.hp -= 15;
      const push = Math.max(60, 140 - d);
      wolf.x += Math.cos(angle) * push;
      wolf.y += Math.sin(angle) * push;
      wolf.fleeT = 2.5;
      state.repelled += 1;
      state.score += SCORE.repel;
      burst(wolf.x, wolf.y, '#ffd23e', 10, 90);
      events |= EVENT_REPEL;
      if (wolf.hp <= 0) {
        state.wolves.splice(state.wolves.indexOf(wolf), 1);
        state.wolvesDrivenOff += 1;
        state.score += SCORE.wolfScare;
        events |= EVENT_WOLF_GONE;
      }
    }
    return events;
  }

  function wolvesStep(dt) {
    let events = 0;
    const fire = nearestFire(player.x, player.y);
    for (let i = state.wolves.length - 1; i >= 0; i -= 1) {
      const wolf = state.wolves[i];
      if (wolf.biteCd > 0) wolf.biteCd -= dt;
      if (wolf.fleeT > 0) wolf.fleeT -= dt;
      const dPlayer = distance(wolf.x, wolf.y, player.x, player.y);
      let tx = player.x;
      let ty = player.y;
      let speed = state.phase === 'night' ? WOLF.nightSpeed : WOLF.speed;
      let fleeing = false;
      if (state.phase === 'day') {
        // Sunlight drives them off: run away from the player and despawn far away.
        tx = wolf.x + (wolf.x - player.x);
        ty = wolf.y + (wolf.y - player.y);
        fleeing = true;
        speed = WOLF.speed + 40;
        if (dPlayer > 850) { state.wolves.splice(i, 1); continue; }
      } else if (wolf.fleeT > 0) {
        tx = wolf.x + (wolf.x - player.x);
        ty = wolf.y + (wolf.y - player.y);
        fleeing = true;
      } else if (wolf.dashT > 0) {
        // A bold dash straight at the lantern-keeper, straight through the firelight.
        wolf.dashT -= dt;
        tx = player.x;
        ty = player.y;
        speed = WOLF.nightSpeed * 1.45;
      } else if (fire.build !== null && fire.distance < FIRE_LIGHT + 10 && dPlayer < FIRE_LIGHT + 40) {
        // Circle the firelight warily instead of charging through it — but a wolf
        // that has circled long enough grows bold and dashes in.
        wolf.bold += dt;
        if (wolf.bold > 8) {
          wolf.bold = -8;
          wolf.dashT = 2;
          tx = player.x;
          ty = player.y;
          speed = WOLF.nightSpeed * 1.45;
        } else {
          const angle = Math.atan2(wolf.y - fire.build.y, wolf.x - fire.build.x) + dt * 0.5;
          tx = fire.build.x + Math.cos(angle) * (FIRE_LIGHT + 10);
          ty = fire.build.y + Math.sin(angle) * (FIRE_LIGHT + 10);
          speed = WOLF.speed * 0.55;
        }
      } else if (player.torch && dPlayer < TORCH_LIGHT + 20) {
        const angle = Math.atan2(wolf.y - player.y, wolf.x - player.x) + dt * 0.6;
        tx = player.x + Math.cos(angle) * (TORCH_LIGHT + 20);
        ty = player.y + Math.sin(angle) * (TORCH_LIGHT + 20);
        speed = WOLF.speed * 0.6;
      }
      // Spike fences block the way: a wolf pressed against one gnaws at it instead.
      let blocked = false;
      for (const build of state.builds) {
        if (build.kind !== 'fence') continue;
        const dFence = distance(wolf.x, wolf.y, build.x, build.y);
        if (dFence < 30 + WOLF.radius) {
          blocked = true;
          wolf.attackT += dt;
          if (wolf.attackT > 1) {
            wolf.attackT = 0;
            build.hp -= 8;
            burst(build.x, build.y, '#8d9299', 6, 50);
            if (build.hp <= 0) {
              state.builds.splice(state.builds.indexOf(build), 1);
              say('A spike fence was torn down!');
            }
          }
          break;
        }
      }
      if (!blocked) {
        const d = Math.max(1, distance(wolf.x, wolf.y, tx, ty));
        const stepLen = Math.min(d, speed * dt);
        wolf.x += ((tx - wolf.x) / d) * stepLen;
        wolf.y += ((ty - wolf.y) / d) * stepLen;
      }
      wolf.x = Math.min(FIELD.width - 30, Math.max(30, wolf.x));
      wolf.y = Math.min(FIELD.height - 30, Math.max(30, wolf.y));
      if (!fleeing && state.phase === 'night' && dPlayer < PLAYER.radius + WOLF.radius + 6 && wolf.biteCd <= 0 && player.invulnerable <= 0) {
        wolf.biteCd = WOLF.biteCooldown;
        player.hp -= WOLF.damage;
        player.invulnerable = PLAYER.invulnerable;
        const angle = Math.atan2(player.y - wolf.y, player.x - wolf.x);
        player.x += Math.cos(angle) * 26;
        player.y += Math.sin(angle) * 26;
        burst(player.x, player.y, '#e5534b', 10, 80);
        events |= EVENT_HIT;
        if (player.hp <= 0) {
          player.hp = 0;
          state.over = true;
          state.overReason = 'Torn apart by the Gloomfangs on night ' + state.day + '.';
          events |= EVENT_OVER;
          return events;
        }
      }
    }
    return events;
  }

  /**
   * One fixed step. `cmd` carries what the player asked for this step:
   * move {x,y}|null, gather {active,x,y}|null, swing boolean, eat boolean,
   * place {kind,x,y}|null, moveTarget {x,y}|null (click-to-move).
   */
  function step(dt, cmd) {
    let events = 0;
    if (state.over || state.won) return 0;
    state.elapsed += dt;
    state.phaseT += dt;
    if (state.messageT > 0) state.messageT -= dt;

    // Day turns to night and back; dawn after the last night is the win.
    if (state.phase === 'day' && state.phaseT >= DAY_LENGTH) {
      state.phase = 'night';
      state.phaseT = 0;
      spawnWolves();
    } else if (state.phase === 'night' && state.phaseT >= NIGHT_LENGTH) {
      state.phase = 'day';
      state.phaseT = 0;
      state.day += 1;
      state.wolves = [];
      if (state.day > NIGHTS_TO_WIN) {
        state.won = true;
        state.score += SCORE.dawn;
        events |= EVENT_WIN;
        return events;
      }
      state.score += SCORE.dawn;
      say(`Dawn of day ${state.day} — you survived the night! (+${SCORE.dawn})`, 5);
      events |= EVENT_DAWN;
    }

    // Movement: keys win over click-to-move; gathering roots the player.
    const gathering = cmd.gather && cmd.gather.active;
    if (cmd.move) {
      player.x += cmd.move.x * PLAYER.speed * dt;
      player.y += cmd.move.y * PLAYER.speed * dt;
      player.facing = Math.atan2(cmd.move.y, cmd.move.x);
      player.moveTarget = null;
    } else if (cmd.moveTarget && !gathering) {
      const d = distance(player.x, player.y, cmd.moveTarget.x, cmd.moveTarget.y);
      if (d > 8) {
        const vx = (cmd.moveTarget.x - player.x) / d;
        const vy = (cmd.moveTarget.y - player.y) / d;
        player.x += vx * PLAYER.speed * dt;
        player.y += vy * PLAYER.speed * dt;
        player.facing = Math.atan2(vy, vx);
      } else {
        player.moveTarget = null;
      }
    }
    if (gathering && cmd.gather) player.moveTarget = null;
    player.x = Math.min(FIELD.width - 24, Math.max(24, player.x));
    player.y = Math.min(FIELD.height - 24, Math.max(24, player.y));

    // Hunger drains; an empty belly eats your health. Fire and shelter mend you.
    player.hunger = Math.max(0, player.hunger - HUNGER_DRAIN * dt);
    if (player.hunger <= 0) {
      player.hp -= STARVE_DPS * dt;
      if (player.hp <= 0) {
        player.hp = 0;
        state.over = true;
        state.overReason = 'Starved in the dark of Embervale.';
        return events | EVENT_OVER;
      }
    } else {
      const fire = nearestFire(player.x, player.y);
      if (fire.build !== null && fire.distance < FIRE_LIGHT) player.hp = Math.min(PLAYER.maxHp, player.hp + FIRE_HEAL * dt);
      else if (nearShelter(player.x, player.y)) player.hp = Math.min(PLAYER.maxHp, player.hp + SHELTER_HEAL * dt);
    }
    if (player.invulnerable > 0) player.invulnerable -= dt;
    if (player.swingCd > 0) player.swingCd -= dt;
    if (player.swingT > 0) player.swingT -= dt;

    if (cmd.eat && eatBerry()) events |= EVENT_EAT;
    if (cmd.swing && player.swingCd <= 0) {
      player.swingT = PLAYER.swingTime;
      player.swingCd = PLAYER.swingCooldown;
      events |= swingStep();
    }
    if (cmd.place) {
      if (craft(cmd.place.kind, cmd.place.x, cmd.place.y)) events |= EVENT_BUILD;
    }
    events |= gatherStep(dt, cmd.gather ?? null);
    events |= wolvesStep(dt);

    // Spent nodes grow back elsewhere; fire embers drift up.
    for (let i = state.respawns.length - 1; i >= 0; i -= 1) {
      state.respawns[i].t -= dt;
      if (state.respawns[i].t <= 0) {
        const kind = state.respawns[i].kind;
        const point = randomPoint(random, FIELD.width, FIELD.height, 90);
        if (!inPond(point.x, point.y)) {
          state.nodes.push({ kind, x: point.x, y: point.y, hp: NODE_YIELD[kind].hits, maxHp: NODE_YIELD[kind].hits, sway: random() * Math.PI * 2 });
        }
        state.respawns.splice(i, 1);
      }
    }
    for (const build of state.builds) {
      if (build.kind === 'fire' && random() < dt * 6) {
        state.particles.push({ x: build.x + (random() - 0.5) * 22, y: build.y - 6, vx: (random() - 0.5) * 12, vy: -28 - random() * 22, life: 0.7 + random() * 0.5, maxLife: 1.2, color: random() < 0.5 ? '#ff9a2e' : '#ffd23e', size: 2 + random() * 2 });
      }
    }
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
    return events;
  }

  reset();
  return { state, reset, step, craft, canAfford, eatBerry, daylight, nearestFire, say };
}

export { POND };

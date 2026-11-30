// Drawing only: the world's state and the current screen in, pixels out. The camera
// follows the player across the 2048x1440 vale; a 1280x720 logical view is scaled to
// the window. Night is painted as a dark overlay with holes of lantern light punched
// through it. Flat shapes and canvas text for the HUD, in the same art as the world.

import { DAY_LENGTH, FIELD, NIGHT_LENGTH, NODE_YIELD, PALETTE, PLAYER, RECIPES, VIEW, WOLF } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const PANEL = { width: 640, top: 150, line: 32, bottom: 76 };
const BUILD_BUTTONS = [
  { kind: 'fire', label: 'Campfire', key: '1' },
  { kind: 'shelter', label: 'Shelter', key: '2' },
  { kind: 'fence', label: 'Spike fence', key: '3' },
  { kind: 'torch', label: 'Torch', key: '4' },
];

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const lightCanvas = document.createElement('canvas');
  lightCanvas.width = VIEW.width;
  lightCanvas.height = VIEW.height;
  const light = lightCanvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const camera = { x: FIELD.width / 2 - VIEW.width / 2, y: FIELD.height / 2 - VIEW.height / 2 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
    view.x = (canvas.width - VIEW.width * view.scale) / 2;
    view.y = (canvas.height - VIEW.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${'system-ui, -apple-system, "Segoe UI", sans-serif'}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.textBaseline = baseline ?? 'alphabetic';
    context.fillText(value, x, y);
  }

  function bar(x, y, width, height, fraction, fill, label) {
    context.fillStyle = 'rgba(0,0,0,0.55)';
    context.fillRect(x - 2, y - 2, width + 4, height + 4);
    context.fillStyle = fill;
    context.fillRect(x, y, width * clamp(fraction, 0, 1), height);
    if (label) text(label, x + width / 2, y + height / 2 + 1, 13, '#fff', 'center', 'middle');
  }

  function drawBackground(state, daylight) {
    // Fill the whole vale, not just the view: the camera moves, and the part of the
    // world outside the first screen must be grass too, not the page backdrop.
    context.fillStyle = PALETTE.grass;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Mown patches and clearings break the flat green up.
    for (let i = 0; i < state.decor.length; i += 1) {
      const d = state.decor[i];
      if (d.kind === 'grass') {
        context.strokeStyle = PALETTE.grassDark;
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(d.x - 5 * d.s, d.y);
        context.lineTo(d.x - 2 * d.s, d.y - 9 * d.s);
        context.moveTo(d.x + 5 * d.s, d.y);
        context.lineTo(d.x + 2 * d.s, d.y - 9 * d.s);
        context.stroke();
      } else if (d.kind === 'flower') {
        context.fillStyle = i % 3 === 0 ? '#e8a2c0' : i % 3 === 1 ? '#f2e394' : '#c9a2e8';
        context.beginPath();
        context.arc(d.x, d.y, 3.5 * d.s, 0, Math.PI * 2);
        context.fill();
      } else {
        context.fillStyle = '#7d7f72';
        context.beginPath();
        context.arc(d.x, d.y, 3 * d.s, 0, Math.PI * 2);
        context.fill();
      }
    }
    // The pond, south-west of the vale.
    const pond = state.pond;
    context.fillStyle = PALETTE.pondDeep;
    context.beginPath();
    context.ellipse(pond.x, pond.y, pond.rx, pond.ry, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.pond;
    context.beginPath();
    context.ellipse(pond.x, pond.y, pond.rx - 16, pond.ry - 12, 0, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(255,255,255,0.25)';
    context.lineWidth = 2;
    context.beginPath();
    context.ellipse(pond.x - 20, pond.y - 10, 70, 22, -0.2, 0.4, 2.2);
    context.stroke();
    void daylight;
  }

  function drawNodes(state) {
    for (const node of state.nodes) {
      const sway = Math.sin(state.elapsed * 1.2 + node.sway) * 2;
      if (node.kind === 'tree') {
        context.fillStyle = PALETTE.treeTrunk;
        context.fillRect(node.x - 5, node.y - 6, 10, 22);
        context.fillStyle = PALETTE.tree;
        context.beginPath();
        context.moveTo(node.x + sway, node.y - 62);
        context.lineTo(node.x - 26, node.y - 8);
        context.lineTo(node.x + 26, node.y - 8);
        context.closePath();
        context.fill();
        context.fillStyle = '#3a7040';
        context.beginPath();
        context.moveTo(node.x + sway, node.y - 44);
        context.lineTo(node.x - 18, node.y - 2);
        context.lineTo(node.x + 18, node.y - 2);
        context.closePath();
        context.fill();
      } else if (node.kind === 'rock') {
        context.fillStyle = '#7a7f88';
        context.beginPath();
        context.ellipse(node.x, node.y, 26, 19, 0, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = PALETTE.rock;
        context.beginPath();
        context.ellipse(node.x - 3, node.y - 4, 19, 13, 0, 0, Math.PI * 2);
        context.fill();
      } else if (node.kind === 'bush') {
        context.fillStyle = '#2e5d33';
        context.beginPath();
        context.arc(node.x - 10, node.y, 14, 0, Math.PI * 2);
        context.arc(node.x + 10, node.y, 14, 0, Math.PI * 2);
        context.arc(node.x, node.y - 10, 15, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = PALETTE.berry;
        for (let i = 0; i < 5; i += 1) {
          const a = (i / 5) * Math.PI * 2 + node.sway;
          context.beginPath();
          context.arc(node.x + Math.cos(a) * 11, node.y - 4 + Math.sin(a) * 8, 3.5, 0, Math.PI * 2);
          context.fill();
        }
      } else {
        context.strokeStyle = PALETTE.fiber;
        context.lineWidth = 2.5;
        for (let i = -2; i <= 2; i += 1) {
          context.beginPath();
          context.moveTo(node.x + i * 6, node.y + 6);
          context.lineTo(node.x + i * 7 + sway, node.y - 12);
          context.stroke();
        }
      }
      // Remaining hits as small pips above a worked node.
      if (node.hp < node.maxHp) {
        for (let i = 0; i < node.maxHp; i += 1) {
          context.fillStyle = i < node.hp ? '#f4ead2' : 'rgba(0,0,0,0.4)';
          context.fillRect(node.x - node.maxHp * 5 + i * 10, node.y - 74, 8, 4);
        }
      }
    }
  }

  function drawBuilds(state) {
    for (const build of state.builds) {
      if (build.kind === 'fire') {
        const flick = Math.sin(state.elapsed * 9 + build.x) * 3;
        context.fillStyle = '#6b6f78';
        for (let i = 0; i < 7; i += 1) {
          const a = (i / 7) * Math.PI * 2;
          context.beginPath();
          context.arc(build.x + Math.cos(a) * 20, build.y + Math.sin(a) * 13, 6, 0, Math.PI * 2);
          context.fill();
        }
        context.fillStyle = '#5a4632';
        context.fillRect(build.x - 14, build.y - 4, 28, 6);
        context.fillStyle = PALETTE.fire;
        context.beginPath();
        context.moveTo(build.x - 12, build.y - 2);
        context.quadraticCurveTo(build.x - 6, build.y - 30 - flick, build.x, build.y - 12);
        context.quadraticCurveTo(build.x + 6, build.y - 30 - flick, build.x + 12, build.y - 2);
        context.closePath();
        context.fill();
        context.fillStyle = PALETTE.fireCore;
        context.beginPath();
        context.moveTo(build.x - 6, build.y - 2);
        context.quadraticCurveTo(build.x, build.y - 20 - flick, build.x + 6, build.y - 2);
        context.closePath();
        context.fill();
      } else if (build.kind === 'shelter') {
        context.fillStyle = '#7a5a38';
        context.beginPath();
        context.moveTo(build.x - 44, build.y + 16);
        context.lineTo(build.x, build.y - 34);
        context.lineTo(build.x + 44, build.y + 16);
        context.closePath();
        context.fill();
        context.fillStyle = '#a87c4c';
        context.beginPath();
        context.moveTo(build.x - 30, build.y + 16);
        context.lineTo(build.x, build.y - 20);
        context.lineTo(build.x + 30, build.y + 16);
        context.closePath();
        context.fill();
        context.fillStyle = '#241a10';
        context.beginPath();
        context.moveTo(build.x - 12, build.y + 16);
        context.lineTo(build.x, build.y - 6);
        context.lineTo(build.x + 12, build.y + 16);
        context.closePath();
        context.fill();
      } else {
        // Spike fence: three pointed stakes with a rail across them.
        context.strokeStyle = '#8a6b48';
        context.lineWidth = 5;
        context.lineCap = 'round';
        for (const off of [-16, 0, 16]) {
          context.beginPath();
          context.moveTo(build.x + off, build.y + 12);
          context.lineTo(build.x + off, build.y - 14);
          context.stroke();
          context.fillStyle = '#a8814f';
          context.beginPath();
          context.moveTo(build.x + off - 5, build.y - 12);
          context.lineTo(build.x + off, build.y - 22);
          context.lineTo(build.x + off + 5, build.y - 12);
          context.closePath();
          context.fill();
        }
        context.strokeStyle = '#6b4a2f';
        context.lineWidth = 4;
        context.beginPath();
        context.moveTo(build.x - 22, build.y + 2);
        context.lineTo(build.x + 22, build.y + 2);
        context.stroke();
        if (build.hp < build.maxHp) bar(build.x - 22, build.y - 32, 44, 6, build.hp / build.maxHp, '#e5534b');
      }
    }
  }

  function drawWolves(state) {
    for (const wolf of state.wolves) {
      const bob = Math.sin(state.elapsed * 8 + wolf.phase) * 2;
      context.fillStyle = PALETTE.wolf;
      context.beginPath();
      context.ellipse(wolf.x, wolf.y + bob, 22, 13, 0, 0, Math.PI * 2);
      context.fill();
      // Head, ears and tail, pointed toward the player.
      const angle = Math.atan2(state.player.y - wolf.y, state.player.x - wolf.x);
      const hx = wolf.x + Math.cos(angle) * 20;
      const hy = wolf.y + Math.sin(angle) * 8 + bob;
      context.beginPath();
      context.moveTo(hx + Math.cos(angle - 2.4) * 12, hy + Math.sin(angle - 2.4) * 12);
      context.lineTo(hx + Math.cos(angle) * 16, hy + Math.sin(angle) * 16);
      context.lineTo(hx + Math.cos(angle + 2.4) * 12, hy + Math.sin(angle + 2.4) * 12);
      context.closePath();
      context.fill();
      context.beginPath();
      context.moveTo(wolf.x - Math.cos(angle) * 20, wolf.y - Math.sin(angle) * 8 + bob);
      context.lineTo(wolf.x - Math.cos(angle) * 34, wolf.y - Math.sin(angle) * 8 - 8 + bob);
      context.lineTo(wolf.x - Math.cos(angle) * 30, wolf.y - Math.sin(angle) * 8 + 8 + bob);
      context.closePath();
      context.fill();
      // Glowing eyes — the thing you see first at night.
      context.fillStyle = PALETTE.wolfEye;
      const ex = Math.cos(angle - 0.5) * 5;
      const ey = Math.sin(angle - 0.5) * 5;
      context.beginPath();
      context.arc(hx + ex - 3, hy + ey - 3, 2.6, 0, Math.PI * 2);
      context.arc(hx - ex + 3, hy - ey + 3, 2.6, 0, Math.PI * 2);
      context.fill();
      if (wolf.hp < WOLF.hp) bar(wolf.x - 18, wolf.y - 26 + bob, 36, 5, wolf.hp / WOLF.hp, '#e5534b');
    }
  }

  function drawPlayer(state) {
    const p = state.player;
    const blink = p.invulnerable > 0 && Math.floor(p.invulnerable * 10) % 2 === 0;
    if (blink) return;
    // Shadow and cloak.
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.ellipse(p.x, p.y + 14, 16, 6, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.cloak;
    context.beginPath();
    context.moveTo(p.x - 13, p.y + 12);
    context.quadraticCurveTo(p.x - 15, p.y - 10, p.x, p.y - 14);
    context.quadraticCurveTo(p.x + 15, p.y - 10, p.x + 13, p.y + 12);
    context.closePath();
    context.fill();
    // Hood, face and the lantern swinging at the side.
    context.fillStyle = '#2c4a73';
    context.beginPath();
    context.arc(p.x, p.y - 12, 9, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#f2c9a0';
    context.beginPath();
    context.arc(p.x + Math.cos(p.facing) * 3, p.y - 11, 5, 0, Math.PI * 2);
    context.fill();
    const lx = p.x + Math.cos(p.facing + 0.9) * 18;
    const ly = p.y + Math.sin(p.facing + 0.9) * 12 + 4;
    context.strokeStyle = '#3a2c18';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(p.x + 6, p.y + 2);
    context.lineTo(lx, ly);
    context.stroke();
    context.fillStyle = '#e8b64c';
    context.fillRect(lx - 4, ly - 6, 8, 12);
    context.fillStyle = '#ffe9a8';
    context.fillRect(lx - 2, ly - 3, 4, 6);
    // Lantern swing arc.
    if (p.swingT > 0) {
      const progress = 1 - p.swingT / PLAYER.swingTime;
      const a0 = p.facing - PLAYER.swingArc / 2 + progress * PLAYER.swingArc;
      context.strokeStyle = 'rgba(255, 210, 62, 0.75)';
      context.lineWidth = 6;
      context.beginPath();
      context.arc(p.x, p.y, PLAYER.swingRange - 14, a0 - 0.5, a0 + 0.5);
      context.stroke();
    }
    // Gathering progress ring over the worked node.
    if (p.gatherNode) {
      const n = p.gatherNode;
      const frac = p.gatherT / PLAYER.gatherTime;
      context.strokeStyle = 'rgba(244,234,210,0.9)';
      context.lineWidth = 4;
      context.beginPath();
      context.arc(n.x, n.y - 30, 14, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
      context.stroke();
    }
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      context.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      context.fillStyle = p.color;
      context.beginPath();
      context.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawLighting(state, daylight) {
    const darkness = clamp((1 - daylight) * 0.72, 0, 0.72);
    if (darkness <= 0.02) return;
    light.setTransform(1, 0, 0, 1, 0, 0);
    light.globalCompositeOperation = 'source-over';
    light.clearRect(0, 0, VIEW.width, VIEW.height);
    light.fillStyle = `rgba(8, 12, 42, ${darkness})`;
    light.fillRect(0, 0, VIEW.width, VIEW.height);
    light.globalCompositeOperation = 'destination-out';
    const hole = (sx, sy, radius) => {
      const g = light.createRadialGradient(sx, sy, 8, sx, sy, radius);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.7, 'rgba(0,0,0,0.85)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      light.fillStyle = g;
      light.beginPath();
      light.arc(sx, sy, radius, 0, Math.PI * 2);
      light.fill();
    };
    const p = state.player;
    hole(p.x - camera.x, p.y - camera.y, p.torch ? 150 : 90);
    for (const build of state.builds) {
      if (build.kind === 'fire') hole(build.x - camera.x, build.y - camera.y, 230);
    }
    // A Gloomfang's eyes shine in the dark: punch a small hole over each wolf so
    // the threat reads at night instead of hiding under the overlay.
    for (const wolf of state.wolves) {
      hole(wolf.x - camera.x, wolf.y - camera.y, 48);
    }
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    context.drawImage(lightCanvas, 0, 0);
  }

  function drawIcon(kind, x, y) {
    if (kind === 'wood') {
      context.fillStyle = '#8a6b48';
      context.fillRect(x, y - 4, 18, 8);
      context.fillStyle = '#c9a06a';
      context.beginPath();
      context.arc(x + 18, y, 4, 0, Math.PI * 2);
      context.fill();
    } else if (kind === 'stone') {
      context.fillStyle = '#9aa0a8';
      context.beginPath();
      context.arc(x + 9, y, 8, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#c6cad0';
      context.beginPath();
      context.arc(x + 6, y - 2, 4, 0, Math.PI * 2);
      context.fill();
    } else if (kind === 'berry') {
      context.fillStyle = PALETTE.berry;
      context.beginPath();
      context.arc(x + 5, y - 2, 5, 0, Math.PI * 2);
      context.arc(x + 13, y + 2, 5, 0, Math.PI * 2);
      context.arc(x + 9, y - 6, 4, 0, Math.PI * 2);
      context.fill();
    } else {
      context.strokeStyle = PALETTE.fiber;
      context.lineWidth = 2.5;
      for (let i = 0; i < 3; i += 1) {
        context.beginPath();
        context.moveTo(x + 3 + i * 6, y + 6);
        context.lineTo(x + 4 + i * 6, y - 8);
        context.stroke();
      }
    }
  }

  function costText(kind) {
    const recipe = RECIPES[kind];
    const parts = [];
    for (const key of Object.keys(recipe)) {
      if (key === 'label' || key === 'key') continue;
      parts.push(`${recipe[key]} ${key}`);
    }
    return parts.join(' + ');
  }

  function drawHud(state, world, buildMode, best) {
    const p = state.player;
    // Top bar.
    context.fillStyle = PALETTE.panel;
    context.fillRect(0, 0, VIEW.width, 64);
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(0, 64, VIEW.width, 2);
    // Day / night dial.
    const dialX = 46;
    const dialY = 32;
    const phaseLen = state.phase === 'day' ? DAY_LENGTH : NIGHT_LENGTH;
    const frac = clamp(state.phaseT / phaseLen, 0, 1);
    context.strokeStyle = '#f4ead2';
    context.lineWidth = 3;
    context.beginPath();
    context.arc(dialX, dialY, 20, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = state.phase === 'day' ? '#ffd23e' : '#c9d4ff';
    context.beginPath();
    context.arc(dialX + Math.cos(-Math.PI / 2 + frac * Math.PI) * 12, dialY + Math.sin(-Math.PI / 2 + frac * Math.PI) * 12, 6, 0, Math.PI * 2);
    context.fill();
    text(state.phase === 'day' ? `DAY ${state.day}` : `NIGHT ${state.day}`, 78, 26, 20, PALETTE.text, 'left');
    text(state.phase === 'day' ? 'Gather before dark' : 'Survive the night', 78, 48, 13, PALETTE.muted, 'left');
    // Score.
    text(`SCORE ${state.score}`, VIEW.width / 2, 38, 22, PALETTE.text, 'center');
    text(`Best ${best ?? 0}`, VIEW.width / 2, 56, 12, PALETTE.muted, 'center');
    // Health and hunger bars.
    text('HEALTH', VIEW.width - 268, 20, 13, '#f2a0a0', 'left');
    bar(VIEW.width - 268, 26, 240, 14, p.hp / PLAYER.maxHp, PALETTE.hp, `${Math.ceil(p.hp)}`);
    text('HUNGER', VIEW.width - 268, 48, 13, '#f2c98d', 'left');
    bar(VIEW.width - 268, 52, 240, 10, p.hunger / PLAYER.maxHunger, PALETTE.hunger, '');
    // Inventory chips, bottom left.
    const inv = state.inv;
    const chips = [['wood', inv.wood], ['stone', inv.stone], ['berry', inv.berry], ['fiber', inv.fiber]];
    let chipX = 16;
    const chipY = VIEW.height - 52;
    text('INVENTORY', 16, chipY - 8, 12, PALETTE.muted, 'left');
    for (const [kind, count] of chips) {
      context.fillStyle = PALETTE.panel;
      context.fillRect(chipX, chipY, 84, 36);
      context.strokeStyle = '#4a4232';
      context.lineWidth = 1;
      context.strokeRect(chipX, chipY, 84, 36);
      drawIcon(kind, chipX + 8, chipY + 18);
      text(String(count), chipX + 34, chipY + 24, 18, PALETTE.text, 'left');
      chipX += 92;
    }
    // Controls hint, centred on the free strip at the very bottom.
    text('1-4 build · Q eat · E gather · Space swing', VIEW.width / 2, VIEW.height - 6, 12, PALETTE.muted, 'center');
    // Build menu, bottom right.
    let btnX = VIEW.width - 16;
    text('BUILD', VIEW.width - 16, chipY - 8, 12, PALETTE.muted, 'right');
    for (let i = BUILD_BUTTONS.length - 1; i >= 0; i -= 1) {
      const button = BUILD_BUTTONS[i];
      const afford = world.canAfford(button.kind);
      const selected = buildMode === button.kind;
      const width = 128;
      btnX -= width;
      context.fillStyle = selected ? 'rgba(232,182,76,0.35)' : PALETTE.panel;
      context.fillRect(btnX, chipY, width, 36);
      context.strokeStyle = selected ? PALETTE.panelEdge : afford ? '#4a4232' : '#33302a';
      context.lineWidth = selected ? 2 : 1;
      context.strokeRect(btnX, chipY, width, 36);
      text(`[${button.key}] ${button.label}`, btnX + 8, chipY + 15, 12, afford || selected ? PALETTE.text : '#7a7263', 'left');
      text(costText(button.kind), btnX + 8, chipY + 30, 11, afford ? PALETTE.muted : '#8a5a4a', 'left');
      btnX -= 8;
    }
    // Toast message.
    if (state.messageT > 0 && state.message) {
      context.fillStyle = PALETTE.panel;
      const w = Math.min(760, 24 + state.message.length * 8.4);
      context.fillRect((VIEW.width - w) / 2, 76, w, 34);
      context.strokeStyle = PALETTE.panelEdge;
      context.lineWidth = 1;
      context.strokeRect((VIEW.width - w) / 2, 76, w, 34);
      text(state.message, VIEW.width / 2, 99, 16, PALETTE.text, 'center');
    }
    // Build-mode hint.
    if (buildMode) {
      text(`Placing ${RECIPES[buildMode].label} — click a clear spot near you, Esc to cancel`, VIEW.width / 2, VIEW.height - 64, 15, PALETTE.panelEdge, 'center');
    }
  }

  function drawBuildGhost(state, buildMode, mouseWorld) {
    if (!buildMode || buildMode === 'torch') return;
    const p = state.player;
    const d = Math.hypot(mouseWorld.x - p.x, mouseWorld.y - p.y);
    const ok = d <= PLAYER.buildRange;
    context.globalAlpha = 0.55;
    context.fillStyle = ok ? '#e8b64c' : '#e5534b';
    if (buildMode === 'fire') {
      context.beginPath();
      context.arc(mouseWorld.x, mouseWorld.y, 22, 0, Math.PI * 2);
      context.fill();
    } else if (buildMode === 'shelter') {
      context.beginPath();
      context.moveTo(mouseWorld.x - 44, mouseWorld.y + 16);
      context.lineTo(mouseWorld.x, mouseWorld.y - 34);
      context.lineTo(mouseWorld.x + 44, mouseWorld.y + 16);
      context.closePath();
      context.fill();
    } else {
      context.fillRect(mouseWorld.x - 24, mouseWorld.y - 16, 48, 28);
    }
    context.globalAlpha = 1;
    context.strokeStyle = ok ? '#e8b64c' : '#e5534b';
    context.lineWidth = 2;
    context.beginPath();
    context.arc(p.x, p.y, PLAYER.buildRange, 0, Math.PI * 2);
    context.stroke();
  }

  function drawPanel(title, lines, prompt, best) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (VIEW.width - PANEL.width) / 2;
    const y = (VIEW.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    text(title, VIEW.width / 2, y + 72, 46, PALETTE.text, 'center');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], VIEW.width / 2, y + PANEL.top + i * PANEL.line, 20, PALETTE.muted, 'center');
    }
    if (best !== undefined) text(`Best score ${best}`, VIEW.width / 2, y + height - 66, 16, PALETTE.muted, 'center');
    text(prompt, VIEW.width / 2, y + height - 36, 20, PALETTE.panelEdge, 'center');
  }

  /** Paint one frame: the world through the camera, then the HUD or a panel. */
  function draw(state, world, screen, best, buildMode, mouseWorld) {
    const p = state.player;
    camera.x = clamp(p.x - VIEW.width / 2, 0, FIELD.width - VIEW.width);
    camera.y = clamp(p.y - VIEW.height / 2, 0, FIELD.height - VIEW.height);
    const daylight = world.daylight();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#11141b';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    // World space: translate by the camera, then draw in world coordinates.
    context.save();
    context.translate(-camera.x, -camera.y);
    // Clip to the view so the world never paints outside it.
    context.beginPath();
    context.rect(camera.x, camera.y, VIEW.width, VIEW.height);
    context.clip();
    drawBackground(state, daylight);
    drawNodes(state);
    drawBuilds(state);
    drawWolves(state);
    drawPlayer(state);
    drawParticles(state);
    if (screen === SCREEN_PLAY && buildMode) drawBuildGhost(state, buildMode, mouseWorld);
    context.restore();
    // Night lighting sits over the world but under the HUD.
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    context.save();
    context.translate(-camera.x, -camera.y);
    context.beginPath();
    context.rect(camera.x, camera.y, VIEW.width, VIEW.height);
    context.clip();
    drawLighting(state, daylight);
    context.restore();
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE) {
      drawHud(state, world, null, best);
      drawPanel('EMBERVALE', [
        'Last Lantern — a survival game',
        'Gather wood, stone, berries and fibre by day.',
        'Build a campfire, a shelter and spike fences.',
        'At night the Gloomfangs hunt. Survive 3 nights.',
        'Move WASD / arrows · click to walk · E gather',
        'Space swing lantern · Q eat a berry · 1-4 build',
      ], 'Press Enter or click to start', best);
      return;
    }
    drawHud(state, world, buildMode, best);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The vale waits for you.'], 'Press P to carry on', undefined);
    } else if (screen === SCREEN_OVER) {
      drawPanel('The lantern goes out', [
        state.overReason,
        `You survived ${state.day - 1} night${state.day - 1 === 1 ? '' : 's'} · gathered ${state.gathered} times · built ${state.built} things`,
        `Score ${state.score}`,
      ], 'Press Enter or click to try again', best);
    } else if (screen === SCREEN_WIN) {
      drawPanel('DAWN BREAKS — YOU SURVIVED', [
        'Three nights in Embervale, and still standing.',
        `Gathered ${state.gathered} times · built ${state.built} things · drove off ${state.wolvesDrivenOff} Gloomfangs`,
        `Score ${state.score}`,
      ], 'Press Enter or click to play again', best);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, camera };
}

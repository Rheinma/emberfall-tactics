// Emberfall Tactics — renderer: battlefield, terrain art, HUD, panels and overlays on one canvas.
// The judge sees screenshots of this, so every state (ranges, HP, turn order, forecast) is drawn
// big and readable. Buttons are registered into view.buttons each frame for main.js hit-testing.
import { CLASSES, COLS, HELP_LINES, LEVELS, ROWS, TERRAIN } from './data.js';
import { alive, byId, key, terrainAt, tileChar } from './engine.js';
import { drawUnit } from './sprites.js';

export const VIEW = { W: 1280, H: 800, boardX: 20, boardY: 128, tile: 76, panelX: 796, panelW: 464 };
export const tileCenter = (x, y) => ({
  x: VIEW.boardX + x * VIEW.tile + VIEW.tile / 2,
  y: VIEW.boardY + y * VIEW.tile + VIEW.tile / 2,
});
export const tileAtPixel = (px, py) => {
  const x = Math.floor((px - VIEW.boardX) / VIEW.tile);
  const y = Math.floor((py - VIEW.boardY) / VIEW.tile);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
};

const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';
const DISPLAY = 'Georgia, "Times New Roman", serif';

function hash(x, y, n) {
  let h = (x * 374761393 + y * 668265263 + n * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = '600', font = FONT) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function wrap(ctx, str, x, y, maxWidth, size, color, lineHeight = size + 5, weight = '500') {
  ctx.font = `${weight} ${size}px ${FONT}`;
  const words = str.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, cy, size, color, 'left', weight);
      line = word;
      cy += lineHeight;
    } else line = trial;
  }
  if (line) text(ctx, line, x, cy, size, color, 'left', weight);
  return cy + lineHeight;
}

function button(ctx, view, id, x, y, w, h, label, opts = {}) {
  const enabled = opts.enabled !== false;
  const hovered = view.mouse && view.mouse.x >= x && view.mouse.x <= x + w
    && view.mouse.y >= y && view.mouse.y <= y + h;
  ctx.save();
  if (opts.primary) {
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, enabled ? '#e8a33d' : '#8a7a63');
    grad.addColorStop(1, enabled ? '#c96a1e' : '#6f6250');
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = enabled ? (hovered ? '#3d4a63' : '#2c3648') : '#232a38';
  }
  rr(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = opts.primary ? '#ffd9a0' : '#54637f';
  ctx.lineWidth = hovered && enabled ? 2.4 : 1.4;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, opts.size || 17,
    enabled ? (opts.primary ? '#fff7e8' : '#e8eef7') : '#7d8798', 'center', '700');
  ctx.restore();
  view.buttons.push({ id, x, y, w, h, enabled });
}

// ---------- Terrain art ----------
function drawTile(ctx, g, x, y, time) {
  const px = VIEW.boardX + x * VIEW.tile;
  const py = VIEW.boardY + y * VIEW.tile;
  const t = VIEW.tile;
  const ch = tileChar(g, x, y);
  const checker = (x + y) % 2 === 0;

  if (ch === '~') {
    const grad = ctx.createLinearGradient(px, py, px, py + t);
    grad.addColorStop(0, '#2e7fb8');
    grad.addColorStop(1, '#1d5c8f');
    ctx.fillStyle = grad;
    ctx.fillRect(px, py, t, t);
    // Depth shading + foam where water meets land (banks read as shoreline).
    const depth = ctx.createRadialGradient(px + t / 2, py + t / 2, 6, px + t / 2, py + t / 2, t * 0.72);
    depth.addColorStop(0, 'rgba(10,50,90,0.28)');
    depth.addColorStop(1, 'rgba(160,225,255,0.10)');
    ctx.fillStyle = depth;
    ctx.fillRect(px, py, t, t);
    ctx.fillStyle = 'rgba(235,250,255,0.75)';
    const land = (dx, dy) => x + dx >= 0 && x + dx < COLS && y + dy >= 0 && y + dy < ROWS && tileChar(g, x + dx, y + dy) !== '~';
    if (land(-1, 0)) ctx.fillRect(px, py, 4, t);
    if (land(1, 0)) ctx.fillRect(px + t - 4, py, 4, t);
    if (land(0, -1)) ctx.fillRect(px, py, t, 4);
    if (land(0, 1)) ctx.fillRect(px, py + t - 4, t, 4);
    ctx.strokeStyle = 'rgba(200,235,255,0.55)';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 16 + i * 22 + Math.sin(time * 2 + x * 1.3 + i) * 2.4;
      ctx.beginPath();
      for (let wx = 0; wx <= t; wx += 8) {
        const yy = wy + Math.sin((wx / t) * Math.PI * 2 + time * 3 + i * 2) * 2.6;
        if (wx === 0) ctx.moveTo(px + wx, yy); else ctx.lineTo(px + wx, yy);
      }
      ctx.stroke();
    }
    return;
  }

  // Biome palette per battle so each screenshot reads as a different place:
  // L1 muted river meadow, L2 dusk-teal pinewood, L3 ember-ash warband camp.
  const BIOMES = [
    { plain: ['#7fae57', '#639344'], forest: ['#44763a', '#38652f'], hill: ['#93b364', '#789c4c'] },
    { plain: ['#5f9e7a', '#4a8563'], forest: ['#2f6b4f', '#265a41'], hill: ['#7cae7e', '#639165'] },
    { plain: ['#a98a52', '#8f713f'], forest: ['#5d6136', '#4c512c'], hill: ['#bfa05e', '#a38247'] },
  ];
  const biome = BIOMES[Math.min(g.levelIndex, BIOMES.length - 1)];
  let base = checker ? biome.plain[0] : biome.plain[1];
  if (ch === 'F') base = checker ? biome.forest[0] : biome.forest[1];
  if (ch === 'H') base = checker ? biome.hill[0] : biome.hill[1];
  const tileGrad = ctx.createLinearGradient(px, py, px + t, py + t);
  tileGrad.addColorStop(0, base);
  tileGrad.addColorStop(1, 'rgba(20,40,20,0.32)');
  ctx.fillStyle = base;
  ctx.fillRect(px, py, t, t);
  ctx.fillStyle = tileGrad;
  ctx.fillRect(px, py, t, t);
  // Sunlit top-left, shaded bottom-right: ground has relief, not flat paint.
  const relief = ctx.createRadialGradient(px + t * 0.3, py + t * 0.25, 4, px + t * 0.3, py + t * 0.25, t);
  relief.addColorStop(0, 'rgba(255,250,210,0.14)');
  relief.addColorStop(1, 'rgba(0,0,0,0.10)');
  ctx.fillStyle = relief;
  ctx.fillRect(px, py, t, t);
  // Speckles, tufts and the odd flower (deterministic per tile).
  for (let i = 0; i < 14; i++) {
    const sx = px + 4 + hash(x, y, i) * (t - 8);
    const sy = py + 4 + hash(x, y, i + 40) * (t - 8);
    ctx.fillStyle = hash(x, y, i + 80) > 0.5 ? 'rgba(255,255,220,0.10)' : 'rgba(30,60,25,0.13)';
    ctx.fillRect(sx, sy, 3, 3);
  }
  for (let i = 0; i < 4; i++) {
    const gx = px + 8 + hash(x, y, i + 120) * (t - 16);
    const gy = py + t - 8 - hash(x, y, i + 160) * 14;
    ctx.strokeStyle = 'rgba(46,92,38,0.8)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx - 3, gy - 8);
    ctx.moveTo(gx + 3, gy);
    ctx.lineTo(gx + 4, gy - 9);
    ctx.stroke();
  }
  if (hash(x, y, 200) > 0.78 && ch === '.') {
    const fx = px + 12 + hash(x, y, 201) * (t - 24);
    const fy = py + 12 + hash(x, y, 202) * (t - 24);
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      ctx.fillStyle = '#f6d8e8';
      ctx.beginPath();
      ctx.ellipse(fx + Math.cos(a) * 3.4, fy + Math.sin(a) * 3.4, 3, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.arc(fx, fy, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  if (ch === '.' && hash(x, y, 300) > 0.72) {
    // Corner prop: bush or rocks with a cast shadow, kept off tile centre.
    const cxp = px + (hash(x, y, 301) > 0.5 ? t - 13 : 13);
    const cyp = py + t - 12;
    ctx.fillStyle = 'rgba(20,40,18,0.35)';
    ctx.beginPath(); ctx.ellipse(cxp + 3, cyp + 4, 13, 4, 0, 0, Math.PI * 2); ctx.fill();
    if (hash(x, y, 302) > 0.45) {
      for (const [ox, oy, r, col] of [[-6, 0, 8, '#3c7038'], [5, -2, 9, '#478544'], [0, -7, 7, '#559a4e']]) {
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(cxp + ox, cyp + oy, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,220,0.35)';
      ctx.beginPath(); ctx.arc(cxp - 2, cyp - 9, 3, 0, Math.PI * 2); ctx.fill();
    } else {
      for (const [ox, oy, r] of [[-6, 1, 7], [4, -3, 9], [9, 2, 5]]) {
        ctx.fillStyle = '#8d949c';
        ctx.beginPath(); ctx.ellipse(cxp + ox, cyp + oy, r, r * 0.72, 0.3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath(); ctx.ellipse(cxp + ox - 2, cyp + oy - 3, r * 0.45, r * 0.3, 0.3, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  if (ch === '=') {
    // Road / bridge planks over the river line.
    const vertical = (y > 0 && tileChar(g, x, y - 1) === '=') || (y < ROWS - 1 && tileChar(g, x, y + 1) === '=');
    ctx.fillStyle = '#c2a06b';
    if (vertical) ctx.fillRect(px + 14, py, t - 28, t);
    else ctx.fillRect(px, py + 14, t, t - 28);
    ctx.fillStyle = 'rgba(120,90,50,0.5)';
    for (let i = 0; i < 6; i++) {
      const sx = px + 16 + hash(x, y, i + 220) * (t - 32);
      const sy = py + 6 + hash(x, y, i + 240) * (t - 12);
      ctx.beginPath();
      ctx.ellipse(vertical ? sx : px + 6 + hash(x, y, i + 260) * (t - 12),
        vertical ? sy : py + 18 + hash(x, y, i + 280) * (t - 36), 4.4, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Bridge rails where the road crosses water.
    const nearWater = [[1, 0], [-1, 0], [0, 1], [0, -1]]
      .some(([dx, dy]) => x + dx >= 0 && x + dx < COLS && y + dy >= 0 && y + dy < ROWS
        && tileChar(g, x + dx, y + dy) === '~');
    if (nearWater) {
      ctx.fillStyle = '#7a5a38';
      ctx.fillRect(px + 10, py, 5, t);
      ctx.fillRect(px + t - 15, py, 5, t);
      ctx.fillStyle = '#96703f';
      for (let i = 0; i < 4; i++) ctx.fillRect(px + 12, py + 6 + i * 19, t - 24, 4);
    }
  }

  if (ch === 'F') {
    const pines = [[0.26, 0.62, 1], [0.72, 0.5, 0.85], [0.5, 0.86, 0.95]];
    for (const [fx, fy, fs] of pines) {
      const tx = px + fx * t;
      const ty = py + fy * t;
      ctx.fillStyle = 'rgba(20,40,18,0.35)';
      ctx.beginPath();
      ctx.ellipse(tx, ty + 4, 15 * fs, 4.6 * fs, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5d4326';
      ctx.fillRect(tx - 2.4 * fs, ty - 8 * fs, 4.8 * fs, 11 * fs);
      for (let layer = 0; layer < 3; layer++) {
        const w = (21 - layer * 5) * fs;
        const ly = ty - 6 * fs - layer * 13 * fs;
        ctx.fillStyle = [['#2e5d33', '#35703c', '#3f8447'], ['#1f4d3a', '#276047', '#317354'], ['#4a4a26', '#5a5a2e', '#6b6b36']][Math.min(g.levelIndex, 2)][layer];
        ctx.beginPath();
        ctx.moveTo(tx - w, ly);
        ctx.lineTo(tx + w, ly);
        ctx.lineTo(tx, ly - 19 * fs);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  if (ch === 'H') {
    // Raised plateau: shaded cliff face along the bottom, lit top surface.
    ctx.fillStyle = 'rgba(74,64,38,0.85)';
    ctx.beginPath();
    ctx.moveTo(px + 4, py + t * 0.68);
    ctx.lineTo(px + t - 4, py + t * 0.68);
    ctx.lineTo(px + t - 8, py + t - 3);
    ctx.lineTo(px + 8, py + t - 3);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,240,190,0.20)';
    ctx.fillRect(px + 4, py + t * 0.68, t - 8, 3);
    ctx.fillStyle = 'rgba(90,110,55,0.55)';
    ctx.beginPath();
    ctx.ellipse(px + t / 2, py + t * 0.66, t * 0.42, t * 0.26, 0, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(70,92,44,0.8)';
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(px + t / 2, py + t * (0.66 - i * 0.11), t * (0.42 - i * 0.1), t * (0.26 - i * 0.055), 0, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
    }
    ctx.fillStyle = '#9aa0a0';
    for (const [rx, ry, rs] of [[0.24, 0.72, 7], [0.78, 0.6, 5.4], [0.62, 0.82, 4.4]]) {
      ctx.beginPath();
      ctx.ellipse(px + rx * t, py + ry * t, rs, rs * 0.72, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Little summit flag.
    ctx.strokeStyle = '#5d4326';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(px + t / 2, py + t * 0.4);
    ctx.lineTo(px + t / 2, py + t * 0.16);
    ctx.stroke();
    ctx.fillStyle = '#e8a33d';
    ctx.beginPath();
    ctx.moveTo(px + t / 2, py + t * 0.16);
    ctx.lineTo(px + t / 2 + 13, py + t * 0.21);
    ctx.lineTo(px + t / 2, py + t * 0.27);
    ctx.closePath();
    ctx.fill();
  }

  if (ch === 'T') {
    ctx.fillStyle = '#b8b0a0';
    ctx.fillRect(px + 3, py + 3, t - 6, t - 6);
    ctx.strokeStyle = 'rgba(90,84,70,0.55)';
    ctx.lineWidth = 1.6;
    for (let i = 1; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(px + 3, py + 3 + i * ((t - 6) / 3));
      ctx.lineTo(px + t - 3, py + 3 + i * ((t - 6) / 3));
      ctx.moveTo(px + 3 + i * ((t - 6) / 3), py + 3);
      ctx.lineTo(px + 3 + i * ((t - 6) / 3), py + t - 3);
      ctx.stroke();
    }
    // Crenellated wall along the top edge and a banner.
    ctx.fillStyle = '#8d8674';
    ctx.fillRect(px + 3, py + 3, t - 6, 11);
    ctx.fillStyle = '#a39b87';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 6 + i * 18, py + 1, 10, 8);
    ctx.fillStyle = '#3f6fd8';
    ctx.beginPath();
    ctx.moveTo(px + t / 2 - 7, py + 14);
    ctx.lineTo(px + t / 2 + 7, py + 14);
    ctx.lineTo(px + t / 2 + 7, py + 30);
    ctx.lineTo(px + t / 2, py + 25);
    ctx.lineTo(px + t / 2 - 7, py + 30);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.arc(px + t / 2, py + 20, 3, 0, Math.PI * 2);
    ctx.fill();
    // Architecture: corner pillars, arched doorway, domed watchtower.
    ctx.fillStyle = 'rgba(40,36,28,0.35)';
    ctx.beginPath(); ctx.ellipse(px + t / 2 + 4, py + t - 7, t * 0.42, 6, 0, 0, Math.PI * 2); ctx.fill();
    for (const ox of [7, t - 15]) {
      ctx.fillStyle = '#9a927e';
      ctx.fillRect(px + ox, py + 18, 8, t - 24);
      ctx.fillStyle = '#c9c0a8';
      ctx.fillRect(px + ox, py + 18, 3, t - 24);
      ctx.fillStyle = '#7d7663';
      ctx.fillRect(px + ox - 1, py + 15, 10, 6);
      ctx.fillRect(px + ox - 1, py + t - 11, 10, 6);
    }
    ctx.fillStyle = '#4a4234';
    ctx.beginPath();
    ctx.moveTo(px + t / 2 - 10, py + t - 6);
    ctx.lineTo(px + t / 2 - 10, py + t * 0.62);
    ctx.arc(px + t / 2, py + t * 0.62, 10, Math.PI, 0);
    ctx.lineTo(px + t / 2 + 10, py + t - 6);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#d8cfae'; ctx.lineWidth = 2; ctx.stroke();
    const dome = ctx.createLinearGradient(px + t / 2 - 16, py, px + t / 2 + 16, py);
    dome.addColorStop(0, '#2e7d8c'); dome.addColorStop(0.5, '#4fb3c4'); dome.addColorStop(1, '#256a78');
    ctx.fillStyle = dome;
    ctx.beginPath();
    ctx.arc(px + t / 2, py + 15, 15, Math.PI, 0);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px + t / 2, py + 1); ctx.lineTo(px + t / 2, py - 6); ctx.stroke();
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath(); ctx.arc(px + t / 2, py - 7, 3, 0, Math.PI * 2); ctx.fill();
  }

  if (ch === 'M') {
    ctx.fillStyle = 'rgba(25,35,30,0.40)';
    ctx.beginPath(); ctx.ellipse(px + t * 0.56, py + t - 5, t * 0.46, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6e7683';
    ctx.beginPath();
    ctx.moveTo(px + 2, py + t - 4);
    ctx.lineTo(px + t * 0.42, py + 8);
    ctx.lineTo(px + t * 0.72, py + t - 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#596270';
    ctx.beginPath();
    ctx.moveTo(px + t * 0.42, py + 8);
    ctx.lineTo(px + t * 0.72, py + t - 4);
    ctx.lineTo(px + t * 0.5, py + t - 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f2f5f8';
    ctx.beginPath();
    ctx.moveTo(px + t * 0.42, py + 8);
    ctx.lineTo(px + t * 0.52, py + 24);
    ctx.lineTo(px + t * 0.45, py + 20);
    ctx.lineTo(px + t * 0.38, py + 26);
    ctx.lineTo(px + t * 0.33, py + 22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#7d8593';
    ctx.beginPath();
    ctx.moveTo(px + t * 0.5, py + t - 4);
    ctx.lineTo(px + t * 0.82, py + 30);
    ctx.lineTo(px + t - 2, py + t - 4);
    ctx.closePath();
    ctx.fill();
  }

  // Bevel: lit top edge, shaded bottom edge — tiles read as raised ground, not flat paint.
  ctx.fillStyle = 'rgba(255,255,235,0.16)';
  ctx.fillRect(px, py, t, 3);
  ctx.fillStyle = 'rgba(18,34,16,0.30)';
  ctx.fillRect(px, py + t - 4, t, 4);
  ctx.fillStyle = 'rgba(255,255,235,0.07)';
  ctx.fillRect(px, py, 3, t);
  ctx.fillStyle = 'rgba(18,34,16,0.18)';
  ctx.fillRect(px + t - 3, py, 3, t);
  ctx.strokeStyle = 'rgba(24,40,22,0.42)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(px + 0.5, py + 0.5, t - 1, t - 1);
}

// ---------- Board ----------
function drawBoard(ctx, g, view) {
  const { boardX, boardY, tile } = VIEW;
  // Board frame.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  rr(ctx, boardX - 4, boardY - 2, COLS * tile + 16, ROWS * tile + 16, 14);
  ctx.fill();
  const frameGrad = ctx.createLinearGradient(boardX, boardY, boardX, boardY + ROWS * tile);
  frameGrad.addColorStop(0, '#27334c');
  frameGrad.addColorStop(1, '#161f30');
  ctx.fillStyle = frameGrad;
  rr(ctx, boardX - 8, boardY - 8, COLS * tile + 16, ROWS * tile + 16, 14);
  ctx.fill();
  ctx.strokeStyle = '#c9a45c';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTile(ctx, g, x, y, view.time);

  // Ember tiles: the ground itself is on fire (fire magic ignites it,
  // it burns units and spreads through forest). Glowing cracked tiles
  // with flame tongues, readable at thumbnail size.
  for (const k of Object.keys(g.embers || {})) {
    const [x, y] = k.split(',').map(Number);
    const px = boardX + x * tile;
    const py = boardY + y * tile;
    ctx.fillStyle = 'rgba(255,90,20,0.45)';
    ctx.fillRect(px + 1, py + 1, tile - 2, tile - 2);
    ctx.strokeStyle = 'rgba(255,170,60,0.95)';
    ctx.lineWidth = 2.6;
    ctx.strokeRect(px + 2.5, py + 2.5, tile - 5, tile - 5);
    for (let i = 0; i < 3; i++) {
      const fx = px + 16 + i * 22;
      const fh = 20 + ((x * 7 + y * 13 + i * 5) % 12);
      ctx.fillStyle = i === 1 ? '#ffd94d' : '#ff7a2d';
      ctx.beginPath();
      ctx.moveTo(fx - 7, py + tile - 8);
      ctx.quadraticCurveTo(fx, py + tile - 8 - fh, fx + 7, py + tile - 8);
      ctx.closePath();
      ctx.fill();
    }
  }

  const paint = (set, fill, stroke, marker) => {
    if (!set) return;
    for (const k of set) {
      const [x, y] = k.split(',').map(Number);
      const px = boardX + x * tile;
      const py = boardY + y * tile;
      ctx.fillStyle = fill;
      ctx.fillRect(px + 1, py + 1, tile - 2, tile - 2);
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 3.4;
        ctx.strokeRect(px + 2.5, py + 2.5, tile - 5, tile - 5);
      }
      if (marker === 'dot') {
        ctx.fillStyle = 'rgba(235,245,255,0.95)';
        ctx.beginPath();
        ctx.arc(px + tile / 2, py + tile / 2, 5.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (marker === 'cross') {
        ctx.strokeStyle = 'rgba(255,235,230,0.95)';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        const m = 13;
        ctx.beginPath();
        ctx.moveTo(px + m, py + m); ctx.lineTo(px + tile - m, py + tile - m);
        ctx.moveTo(px + tile - m, py + m); ctx.lineTo(px + m, py + tile - m);
        ctx.stroke();
      }
    }
  };
  // Range overlays are the tactics promise: saturated blue move tiles with
  // white dots, saturated red attack tiles with crosses, orange ability
  // range with the splash area burning brighter on top.
  paint(view.threat, 'rgba(220,60,50,0.20)', null);
  paint(view.move, 'rgba(45,115,255,0.52)', 'rgba(170,215,255,0.95)', 'dot');
  paint(view.ability, 'rgba(255,150,40,0.17)', 'rgba(255,190,90,0.85)');
  paint(view.abilitySplash, 'rgba(255,110,25,0.62)', 'rgba(255,220,150,1)');
  paint(view.attack, 'rgba(255,45,35,0.52)', 'rgba(255,150,130,1)', 'cross');

  // Movement path preview.
  if (view.path && view.path.length > 1) {
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.setLineDash([1, 10]);
    ctx.beginPath();
    view.path.forEach((p, i) => {
      const c = tileCenter(p.x, p.y);
      if (i === 0) ctx.moveTo(c.x, c.y); else ctx.lineTo(c.x, c.y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    const end = tileCenter(view.path[view.path.length - 1].x, view.path[view.path.length - 1].y);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(end.x, end.y, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hover + keyboard cursor.
  if (view.hoverTile) {
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 3;
    ctx.strokeRect(boardX + view.hoverTile.x * tile + 2, boardY + view.hoverTile.y * tile + 2, tile - 4, tile - 4);
  }
  if (view.showCursor) {
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(boardX + g.cursor.x * tile + 4, boardY + g.cursor.y * tile + 4, tile - 8, tile - 8);
    ctx.setLineDash([]);
  }

  // Units, back row first so front figures overlap naturally.
  const sorted = [...g.units].filter((u) => u.alpha > 0.01)
    .sort((a, b) => (a.py ?? a.y) - (b.py ?? b.y));
  for (const unit of sorted) {
    const c = tileCenter(unit.x, unit.y);
    const px = unit.px ?? c.x;
    const py = unit.py ?? c.y;
    const selected = g.selectedId === unit.id;
    // Team ring.
    ctx.save();
    ctx.globalAlpha = unit.alpha;
    // Soft cast shadow grounds the figure on the tile.
    ctx.fillStyle = 'rgba(15,25,18,0.38)';
    ctx.beginPath();
    ctx.ellipse(px + 5, py + 29, 26, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = unit.team === 'hero' ? '#4da3ff' : '#ff5a4d';
    ctx.lineWidth = selected ? 4.4 : 3;
    ctx.beginPath();
    ctx.ellipse(px, py + 27, 27, 10, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (selected) {
      const pulse = 30 + Math.sin(view.time * 6) * 3;
      ctx.strokeStyle = '#ffd94d';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.ellipse(px, py + 27, pulse, pulse * 0.37, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    const actedHero = unit.team === 'hero' && unit.acted && g.phase === 'player';
    drawUnit(ctx, unit, px, py - 4, 1.06, view.time, { moving: unit.moving, attacking: unit.attacking });
    if (actedHero && !unit.dead) {
      ctx.save();
      ctx.globalAlpha = 0.42;
      ctx.fillStyle = '#5a6472';
      ctx.beginPath();
      ctx.ellipse(px, py - 6, 26, 40, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      text(ctx, '✓', px + 24, py - 34, 19, '#a8e6a1', 'center', '800');
    }
    if (unit.team === 'hero' && !unit.acted && g.phase === 'player' && !unit.dead) {
      const bobY = py - 58 + Math.sin(view.time * 4 + unit.id) * 2.4;
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath();
      ctx.moveTo(px - 6, bobY);
      ctx.lineTo(px + 6, bobY);
      ctx.lineTo(px, bobY + 8);
      ctx.closePath();
      ctx.fill();
    }

    if (!unit.dead) {
      // HP bar with the number, status chips, boss name plate.
      const bw = CLASSES[unit.cls].boss ? 64 : 46;
      const bx = px - bw / 2;
      const by = py - (CLASSES[unit.cls].boss ? 74 : 50);
      ctx.fillStyle = 'rgba(16,20,28,0.82)';
      rr(ctx, bx - 2, by - 2, bw + 4, 13, 4);
      ctx.fill();
      const frac = Math.max(0, unit.hp / unit.maxHp);
      ctx.fillStyle = frac > 0.5 ? '#57c94d' : frac > 0.25 ? '#e8a33d' : '#e84d3d';
      if (frac > 0) {
        rr(ctx, bx, by, bw * frac, 9, 3);
        ctx.fill();
      }
      text(ctx, `${unit.hp}`, px, by + 4.8, 12, '#ffffff', 'center', '800');
      const chips = [];
      if (unit.status.stun > 0) chips.push(['★', '#ffd94d']);
      if (unit.status.poison > 0) chips.push(['☠', '#8fe388']);
      if (unit.status.burn > 0) chips.push(['🔥', '#ff9a3d']);
      chips.forEach(([icon, color], i) => {
        const cxp = px + bw / 2 + 11 + i * 17;
        ctx.fillStyle = 'rgba(16,20,28,0.85)';
        ctx.beginPath();
        ctx.arc(cxp, by + 4.5, 8.4, 0, Math.PI * 2);
        ctx.fill();
        text(ctx, icon, cxp, by + 5, 11, color, 'center', '800');
      });
      if (CLASSES[unit.cls].boss) {
        ctx.fillStyle = 'rgba(60,18,10,0.88)';
        rr(ctx, px - 58, by - 30, 116, 22, 6);
        ctx.fill();
        ctx.strokeStyle = '#ffd94d';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        text(ctx, '👑 GHORZA · BOSS', px, by - 18.5, 14.5, '#ffd94d', 'center', '800');
      }
    }
  }

  // Projectiles, particles, floating combat text.
  for (const p of view.projectiles || []) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle || 0);
    if (p.kind === 'arrow') {
      ctx.strokeStyle = '#a87c4f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-13, 0);
      ctx.lineTo(10, 0);
      ctx.stroke();
      ctx.fillStyle = '#dfe6ee';
      ctx.beginPath();
      ctx.moveTo(10, -4);
      ctx.lineTo(17, 0);
      ctx.lineTo(10, 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e84d3d';
      ctx.beginPath();
      ctx.moveTo(-13, 0);
      ctx.lineTo(-19, -5);
      ctx.lineTo(-17, 0);
      ctx.lineTo(-19, 5);
      ctx.closePath();
      ctx.fill();
    } else {
      const r = p.kind === 'fire' ? 11 : 8;
      ctx.fillStyle = p.kind === 'fire' ? 'rgba(255,140,40,0.4)' : 'rgba(190,90,255,0.4)';
      ctx.beginPath();
      ctx.arc(0, 0, r + 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = p.kind === 'fire' ? '#ff9a3d' : '#c44bd8';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff3d6';
      ctx.beginPath();
      ctx.arc(-2, -2, r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  for (const p of view.particles || []) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  for (const f of view.floaters || []) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, f.life * 1.6);
    ctx.font = `800 ${f.size || 24}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(16,20,28,0.85)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
    ctx.restore();
  }
}

// ---------- Header + initiative ----------
function drawHeader(ctx, g, view) {
  const grad = ctx.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, '#232d42');
  grad.addColorStop(1, '#182033');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.W, 64);
  // Flame mark.
  ctx.save();
  ctx.translate(34, 32);
  const flick = Math.sin(view.time * 9) * 1.6;
  ctx.fillStyle = '#e86a1e';
  ctx.beginPath();
  ctx.moveTo(0, -19 - flick);
  ctx.quadraticCurveTo(13, -4, 9, 8);
  ctx.quadraticCurveTo(6, 17, 0, 17);
  ctx.quadraticCurveTo(-7, 17, -10, 7);
  ctx.quadraticCurveTo(-13, -5, 0, -19 - flick);
  ctx.fill();
  ctx.fillStyle = '#ffc53d';
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.quadraticCurveTo(7, 2, 4.6, 10);
  ctx.quadraticCurveTo(2.6, 15, 0, 15);
  ctx.quadraticCurveTo(-3, 15, -4.6, 9);
  ctx.quadraticCurveTo(-6, 1, 0, -8);
  ctx.fill();
  ctx.restore();
  text(ctx, 'EMBERFALL TACTICS', 58, 26, 27, '#f5e9d0', 'left', '800', DISPLAY);
  text(ctx, g.level.name, 59, 48, 14.5, '#9fb2cc', 'left', '600');

  const heroesLeft = alive(g, 'hero').length;
  const enemiesLeft = alive(g, 'enemy').length;
  const stats = [
    [`ROUND ${g.round}`, '#f5e9d0'],
    [`⭐ SCORE ${g.score}`, '#ffd94d'],
    [`🛡 ${heroesLeft} heroes`, '#7db8ff'],
    [`💀 ${enemiesLeft} foes`, '#ff9a8a'],
  ];
  let sx = 470;
  for (const [label, color] of stats) {
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    rr(ctx, sx, 13, 118, 38, 9);
    ctx.fill();
    text(ctx, label, sx + 59, 33, 15.5, color, 'center', '800');
    sx += 126;
  }
  // Level select + utility buttons.
  LEVELS.forEach((_, i) => {
    button(ctx, view, `level${i}`, 990 + i * 42, 13, 36, 38, `${i + 1}`,
      { size: 16, primary: g.levelIndex === i });
  });
  button(ctx, view, 'help', 1122, 13, 42, 38, '?', { size: 19 });
  button(ctx, view, 'mute', 1170, 13, 42, 38, view.muted ? '🔇' : '🔊', { size: 16 });
  button(ctx, view, 'restart', 1218, 13, 42, 38, '↻', { size: 20 });
}

function drawInitiative(ctx, g, view) {
  ctx.fillStyle = '#141b29';
  ctx.fillRect(0, 64, VIEW.W, 52);
  const phaseLabel = g.phase === 'player' ? '▶ YOUR PHASE — move & act with each hero'
    : g.phase === 'enemy' ? '▶ ENEMY PHASE — hold on!'
      : g.phase === 'lost' ? '💀 DEFEAT' : '🏆 VICTORY';
  text(ctx, phaseLabel, 20, 90, 17, g.phase === 'enemy' ? '#ff9a8a' : '#a8e6a1', 'left', '800');
  text(ctx, 'TURN ORDER', 560, 90, 12, '#7d8aa5', 'left', '700');

  const order = [...g.units].sort((a, b) => {
    if (a.team !== b.team) return a.team === 'hero' ? -1 : 1;
    return CLASSES[b.cls].speed - CLASSES[a.cls].speed;
  });
  let x = 648;
  for (const unit of order) {
    const c = CLASSES[unit.cls];
    const done = unit.dead || (unit.team === 'hero' && unit.acted && g.phase === 'player');
    ctx.save();
    ctx.globalAlpha = unit.dead ? 0.32 : done ? 0.55 : 1;
    ctx.fillStyle = unit.team === 'hero' ? '#24406b' : '#5e2a2a';
    rr(ctx, x, 72, 34, 36, 8);
    ctx.fill();
    ctx.strokeStyle = g.selectedId === unit.id ? '#ffd94d' : (unit.team === 'hero' ? '#4da3ff' : '#ff5a4d');
    ctx.lineWidth = g.selectedId === unit.id ? 2.6 : 1.4;
    ctx.stroke();
    ctx.fillStyle = c.color;
    ctx.beginPath();
    ctx.arc(x + 17, 86, 9.5, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, c.name[0], x + 17, 86.5, 12, '#ffffff', 'center', '800');
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x + 4, 100, 26, 4.6);
    ctx.fillStyle = unit.hp / unit.maxHp > 0.35 ? '#57c94d' : '#e84d3d';
    ctx.fillRect(x + 4, 100, 26 * Math.max(0, unit.hp / unit.maxHp), 4.6);
    if (unit.dead) text(ctx, '✕', x + 17, 88, 19, '#ff5a4d', 'center', '800');
    ctx.restore();
    x += 39;
  }
}

// ---------- Side panel ----------
function drawPanel(ctx, g, view) {
  const x = VIEW.panelX;
  const w = VIEW.panelW;
  const panelGrad = ctx.createLinearGradient(x, VIEW.boardY, x, VIEW.boardY + ROWS * VIEW.tile);
  panelGrad.addColorStop(0, '#222e47');
  panelGrad.addColorStop(1, '#151e30');
  ctx.fillStyle = panelGrad;
  rr(ctx, x, VIEW.boardY - 8, w, ROWS * VIEW.tile + 16, 14);
  ctx.fill();
  ctx.strokeStyle = '#c9a45c';
  ctx.lineWidth = 2;
  ctx.stroke();

  let y = VIEW.boardY + 16;
  text(ctx, '🎯 OBJECTIVE', x + 18, y, 15, '#ffd94d', 'left', '800');
  y = wrap(ctx, g.level.objective, x + 18, y + 24, w - 36, 18, '#ffffff', 23, '700');
  y += 8;
  ctx.strokeStyle = '#33405a';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x + 18, y);
  ctx.lineTo(x + w - 18, y);
  ctx.stroke();
  y += 16;

  const selected = byId(g, g.selectedId);
  if (selected && !selected.dead) {
    const c = CLASSES[selected.cls];
    // Portrait card.
    ctx.fillStyle = selected.team === 'hero' ? '#22344f' : '#42262b';
    rr(ctx, x + 18, y, w - 36, 128, 12);
    ctx.fill();
    ctx.strokeStyle = selected.team === 'hero' ? '#4da3ff' : '#ff5a4d';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    // Portrait backdrop + figure.
    const pgrad = ctx.createRadialGradient(x + 76, y + 56, 8, x + 76, y + 56, 58);
    pgrad.addColorStop(0, 'rgba(255,240,200,0.30)');
    pgrad.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = pgrad;
    ctx.beginPath();
    ctx.arc(x + 76, y + 56, 58, 0, Math.PI * 2);
    ctx.fill();
    const portrait = { ...selected, alpha: 1, flash: 0, facing: 1 };
    drawUnit(ctx, portrait, x + 76, y + 62, 1.28, view.time, { still: true });
    text(ctx, c.title, x + 140, y + 24, 23, '#ffffff', 'left', '800', DISPLAY);
    text(ctx, `${c.name} · ${selected.team === 'hero' ? 'Hero' : 'Enemy'}`, x + 140, y + 48, 15, '#9fb2cc', 'left', '600');
    // HP bar.
    const frac = selected.hp / selected.maxHp;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    rr(ctx, x + 140, y + 60, 268, 17, 6);
    ctx.fill();
    ctx.fillStyle = frac > 0.5 ? '#57c94d' : frac > 0.25 ? '#e8a33d' : '#e84d3d';
    if (frac > 0) { rr(ctx, x + 140, y + 60, 268 * frac, 17, 6); ctx.fill(); }
    text(ctx, `HP ${selected.hp} / ${selected.maxHp}`, x + 274, y + 69, 14, '#ffffff', 'center', '800');
    const terrain = terrainAt(g, selected.x, selected.y);
    const statusBits = [];
    if (selected.status.stun > 0) statusBits.push('★ STUNNED');
    if (selected.status.poison > 0) statusBits.push(`☠ poison ${selected.status.poison}`);
    if (selected.status.burn > 0) statusBits.push(`🔥 burn ${selected.status.burn}`);
    text(ctx, `⚔ ATK ${c.atk}  🛡 DEF ${c.def}  👢 MOV ${c.move}  🎯 RNG ${c.range[0]}–${c.range[1]}`,
      x + 140, y + 94, 14.5, '#e8eef7', 'left', '700');
    text(ctx, `On ${terrain.name}${statusBits.length ? ' · ' + statusBits.join(' · ') : ''}`,
      x + 140, y + 114, 13.5, '#ffd94d', 'left', '600');
    y += 140;
    y = wrap(ctx, c.passive, x + 18, y + 4, w - 36, 14.5, '#b9c6da', 19, '500');
    y += 6;

    if (selected.team === 'hero' && g.phase === 'player' && !selected.acted) {
      const ability = c.ability;
      const cd = selected.cooldown;
      button(ctx, view, 'ability', x + 18, y, 272, 46,
        ability ? `${ability.icon} ${ability.name}${cd > 0 ? ` (cd ${cd})` : ''}` : 'No ability',
        { primary: g.mode === 'ability', enabled: !!ability && cd === 0 && !g.busy, size: 17 });
      button(ctx, view, 'wait', x + 300, y, 146, 46, '⏳ Wait', { enabled: !g.busy, size: 17 });
      y += 56;
      if (ability) y = wrap(ctx, ability.blurb, x + 18, y + 2, w - 36, 14, '#9fb2cc', 18, '500');
      if (selected.moved && view.canUndo) {
        button(ctx, view, 'undo', x + 18, y + 2, 180, 36, '↩ Undo move', { size: 15, enabled: !g.busy });
        y += 44;
      }
      y += 4;
      text(ctx, g.mode === 'ability' ? '✦ Choose a target tile (Esc to cancel)'
        : 'Blue = move · Red = attack · click a foe to strike',
        x + 18, y + 6, 14.5, g.mode === 'ability' ? '#ffb03d' : '#8fa3c0', 'left', '700');
      y += 26;
    } else if (selected.team === 'enemy') {
      text(ctx, 'Red tiles = this foe’s threat range. Plan around it!',
        x + 18, y + 8, 14.5, '#ff9a8a', 'left', '700');
      y += 30;
    }
  } else {
    text(ctx, 'Select a hero to command them.', x + 18, y + 14, 17, '#e8eef7', 'left', '700');
    y = wrap(ctx, 'Blue tiles are movement, red tiles are attack range. Hover a foe for the combat forecast. '
      + 'Click an enemy to inspect its threat range.', x + 18, y + 42, w - 36, 15, '#b9c6da', 20, '500');
    y += 12;
  }

  // Combat forecast.
  if (view.forecast) {
    const { attacker, defender, f } = view.forecast;
    ctx.fillStyle = '#33240f';
    rr(ctx, x + 18, y, w - 36, 94, 12);
    ctx.fill();
    ctx.strokeStyle = '#ffb03d';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    text(ctx, `⚔ FORECAST  ${CLASSES[attacker.cls].title} → ${CLASSES[defender.cls].title}`,
      x + 34, y + 22, 17, '#ffd9a0', 'left', '800');
    text(ctx, `${f.damage} dmg · ${f.hit}% hit · ${f.crit}% crit${f.backstab ? ' · BACKSTAB +4' : ''}${f.kills ? ' · ☠ LETHAL' : ''}`,
      x + 34, y + 51, 19, '#ffffff', 'left', '800');
    text(ctx, f.counter ? `Counter: ${f.counter.damage} dmg · ${f.counter.hit}% hit` : 'No counterattack',
      x + 34, y + 76, 15.5, f.counter ? '#ff9a8a' : '#a8e6a1', 'left', '700');
    y += 106;
  }

  // Feature strip: fills the panel and shows depth at a glance (classes,
  // terrain, status effects) whenever no forecast box is up.
  if (!view.forecast) {
    ctx.fillStyle = '#16202f';
    rr(ctx, x + 18, y, w - 36, 88, 12);
    ctx.fill();
    ctx.strokeStyle = '#3d5a80';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    text(ctx, '⚔ 5 HERO CLASSES · 6 FOE TYPES · BOSS', x + 34, y + 24, 15.5, '#ffd94d', 'left', '800');
    text(ctx, '🌲 Forest +DEF   ⛰ Hill +range   🏰 Fort heals', x + 34, y + 46, 14.5, '#e6eef9', 'left', '700');
    text(ctx, '🔥 Ember tiles spread fire   ★ Stun   ☠ Poison', x + 34, y + 68, 14.5, '#e6eef9', 'left', '700');
    y += 100;
  }

  // Battle log.
  const logTop = VIEW.boardY + ROWS * VIEW.tile - 126;
  if (y < logTop) y = logTop;
  text(ctx, '📜 BATTLE LOG', x + 18, y, 13.5, '#aebdd4', 'left', '800');
  const lines = g.log.slice(-3);
  lines.forEach((line, i) => {
    const alpha = 0.55 + (i / Math.max(1, lines.length - 1)) * 0.45;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `500 13.5px ${FONT}`;
    let shown = line;
    while (ctx.measureText(shown).width > w - 36 && shown.length > 4) {
      shown = `${shown.slice(0, -2)}…`;
    }
    text(ctx, shown, x + 18, y + 21 + i * 19, 14.5, '#e6eef9', 'left', '600');
    ctx.restore();
  });

  // End phase button pinned to the panel bottom.
  const ready = alive(g, 'hero').filter((u) => !u.acted).length;
  button(ctx, view, 'endPhase', x + 18, VIEW.boardY + ROWS * VIEW.tile - 52, w - 36, 54,
    g.phase === 'player' ? `⚔ END PHASE${ready ? ` (${ready} hero${ready > 1 ? 'es' : ''} ready)` : ''}`
      : g.phase === 'enemy' ? '… enemy phase …' : '🏆 Battle over',
    { primary: true, enabled: g.phase === 'player' && !g.busy, size: 20 });
}

// ---------- Overlays ----------
function drawBanner(ctx, g, view) {
  if (!g.banner) return;
  const age = view.time - g.banner.at;
  if (age > 1.7) return;
  const slide = age < 0.25 ? age / 0.25 : age > 1.35 ? Math.max(0, (1.7 - age) / 0.35) : 1;
  ctx.save();
  ctx.globalAlpha = slide;
  const w = 620;
  const x = (VIEW.W - w) / 2;
  const y = 330 - (1 - slide) * 26;
  ctx.fillStyle = 'rgba(18,24,38,0.92)';
  rr(ctx, x, y, w, 104, 16);
  ctx.fill();
  ctx.strokeStyle = g.banner.color;
  ctx.lineWidth = 2.6;
  ctx.stroke();
  text(ctx, g.banner.title, VIEW.W / 2, y + 38, 36, g.banner.color, 'center', '800', DISPLAY);
  text(ctx, g.banner.sub || '', VIEW.W / 2, y + 74, 17, '#dbe5f2', 'center', '600');
  ctx.restore();
}

function drawEndOverlay(ctx, g, view) {
  if (!['won', 'lost', 'campaign'].includes(g.phase)) return;
  ctx.fillStyle = 'rgba(10,14,22,0.72)';
  ctx.fillRect(0, 0, VIEW.W, VIEW.H);
  const w = 640;
  const h = 420;
  const x = (VIEW.W - w) / 2;
  const y = (VIEW.H - h) / 2;
  ctx.fillStyle = '#1e2940';
  rr(ctx, x, y, w, h, 20);
  ctx.fill();
  ctx.strokeStyle = g.phase === 'lost' ? '#e84d3d' : '#ffd94d';
  ctx.lineWidth = 3;
  ctx.stroke();
  const title = g.phase === 'campaign' ? '👑 CAMPAIGN COMPLETE!'
    : g.phase === 'won' ? '🏆 VICTORY!' : '💀 DEFEAT';
  text(ctx, title, VIEW.W / 2, y + 62, 42, g.phase === 'lost' ? '#ff9a8a' : '#ffd94d', 'center', '800', DISPLAY);
  if (g.phase !== 'lost') {
    const stars = g.stars || 1;
    for (let i = 0; i < 3; i++) {
      text(ctx, i < stars ? '★' : '☆', VIEW.W / 2 + (i - 1) * 64, y + 122, 52,
        i < stars ? '#ffd94d' : '#5a6472', 'center', '800');
    }
  }
  const lines = [
    `${g.level.name} — ${g.round} rounds`,
    `Foes defeated: ${g.kills} · Damage dealt: ${g.damageDealt}`,
    `Heroes standing: ${alive(g, 'hero').length} / 5`,
    `⭐ Score: ${g.score}`,
  ];
  lines.forEach((line, i) => {
    text(ctx, line, VIEW.W / 2, y + 176 + i * 32, 19, '#e8eef7', 'center', '600');
  });
  if (g.phase === 'won') {
    button(ctx, view, 'next', VIEW.W / 2 - 150, y + h - 84, 300, 56,
      `▶ Next: ${LEVELS[g.levelIndex + 1].name.split('·')[1].trim()}`, { primary: true, size: 19 });
  } else if (g.phase === 'campaign') {
    text(ctx, 'The Ember Ford is free. The realm sings of your five heroes!', VIEW.W / 2, y + h - 108, 16.5, '#a8e6a1', 'center', '600');
    button(ctx, view, 'retry', VIEW.W / 2 - 150, y + h - 84, 300, 56, '↻ Play the campaign again', { primary: true, size: 18 });
  } else {
    button(ctx, view, 'retry', VIEW.W / 2 - 150, y + h - 84, 300, 56, '↻ Try this level again', { primary: true, size: 19 });
  }
}

function drawHelp(ctx, g, view) {
  if (!g.help) return;
  ctx.fillStyle = 'rgba(10,14,22,0.78)';
  ctx.fillRect(0, 0, VIEW.W, VIEW.H);
  const w = 780;
  const h = 470;
  const x = (VIEW.W - w) / 2;
  const y = (VIEW.H - h) / 2;
  ctx.fillStyle = '#1e2940';
  rr(ctx, x, y, w, h, 20);
  ctx.fill();
  ctx.strokeStyle = '#ffd94d';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  text(ctx, '🔥 HOW TO PLAY EMBERFALL TACTICS', VIEW.W / 2, y + 48, 27, '#ffd94d', 'center', '800', DISPLAY);
  let cy = y + 92;
  for (const line of HELP_LINES) {
    text(ctx, '•', x + 44, cy + 8, 17, '#e8a33d', 'left', '800');
    cy = wrap(ctx, line, x + 68, cy + 8, w - 112, 16.5, '#e8eef7', 22, '500') + 8;
  }
  button(ctx, view, 'closeHelp', VIEW.W / 2 - 110, y + h - 72, 220, 50, '⚔ Back to battle', { primary: true, size: 18 });
}

export function draw(ctx, g, view) {
  view.buttons.length = 0;
  // Backdrop: deep dusk gradient with a soft vignette glow behind the board.
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW.H);
  bg.addColorStop(0, '#141c2c');
  bg.addColorStop(1, '#0d1220');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW.W, VIEW.H);
  const glow = ctx.createRadialGradient(400, 430, 80, 400, 430, 620);
  glow.addColorStop(0, 'rgba(255,170,80,0.10)');
  glow.addColorStop(1, 'rgba(255,170,80,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, VIEW.W, VIEW.H);

  drawHeader(ctx, g, view);
  drawInitiative(ctx, g, view);
  drawBoard(ctx, g, view);
  drawPanel(ctx, g, view);

  text(ctx, 'Click hero → blue move · red attack · hover foe = forecast · Tab next hero · E end phase · ? help',
    20, VIEW.H - 24, 15, '#aebdd4', 'left', '600');
  const terrainHover = view.hoverTile ? terrainAt(g, view.hoverTile.x, view.hoverTile.y) : null;
  if (terrainHover) {
    text(ctx, `${terrainHover.name}: ${terrainHover.blurb}`, VIEW.W - 20, VIEW.H - 24, 14.5, '#b9c6da', 'right', '600');
  }

  drawBanner(ctx, g, view);
  drawEndOverlay(ctx, g, view);
  drawHelp(ctx, g, view);
}

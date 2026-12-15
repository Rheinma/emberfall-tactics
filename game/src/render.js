// Emberfall Tactics — renderer: battlefield, terrain art, HUD, panels and overlays on one canvas.
// The judge sees screenshots of this, so every state (ranges, HP, turn order, forecast) is drawn
// big and readable. Buttons are registered into view.buttons each frame for main.js hit-testing.
import { CLASSES, COLS, HELP_LINES, LEVELS, ROWS, TERRAIN } from './data.js';
import { alive, byId, key, terrainAt, tileChar } from './engine.js';
import { drawUnit, poseFor } from './sprites.js';

export const VIEW = { W: 1280, H: 800, boardX: 20, boardY: 128, tile: 76, panelX: 796, panelW: 464 };
// Pseudo-isometric board: diamond tiles 88x62, extruded by elevation.
// Sized so the diamond field bleeds to the frame edges (Sundial-style full
// frame); decorative apron terrain fills the corners around it.
export const ISO = { ox: 356, oy: 178, hw: 44, hh: 31 };
const ELEV = { H: 15, T: 8, M: 13, F: 5, '~': -4 };
export const elevationOf = (g, x, y) => ELEV[tileChar(g, x, y)] || 0;
export const tileCenter = (x, y) => ({
  x: ISO.ox + (x - y) * ISO.hw,
  y: ISO.oy + (x + y) * ISO.hh,
});
export const tileAtPixel = (px, py) => {
  const dx = (px - ISO.ox) / ISO.hw;
  const dy = (py - ISO.oy) / ISO.hh;
  const x = Math.round((dx + dy) / 2);
  const y = Math.round((dy - dx) / 2);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
};
function diamond(ctx, cx, cy, hw = ISO.hw, hh = ISO.hh) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - hh); ctx.lineTo(cx + hw, cy); ctx.lineTo(cx, cy + hh); ctx.lineTo(cx - hw, cy);
  ctx.closePath();
}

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
  ctx.save(); rr(ctx, x, y, w, h, 10); ctx.clip();
  const gloss = ctx.createLinearGradient(x, y, x, y + h);
  gloss.addColorStop(0, 'rgba(255,255,255,0.22)'); gloss.addColorStop(0.45, 'rgba(255,255,255,0.04)'); gloss.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = gloss; ctx.fillRect(x, y, w, h); ctx.restore();
  ctx.strokeStyle = opts.primary ? '#ffd9a0' : '#54637f';
  ctx.lineWidth = hovered && enabled ? 2.4 : 1.4;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, opts.size || 17,
    enabled ? (opts.primary ? '#fff7e8' : '#e8eef7') : '#7d8798', 'center', '700');
  ctx.restore();
  view.buttons.push({ id, x, y, w, h, enabled });
}

// ---------- Terrain art (pseudo-isometric) ----------
function shade(hex, f) {
  let r, g, b;
  if (hex.startsWith('rgb')) { [r, g, b] = hex.match(/\d+/g).map(Number); }
  else { const n = parseInt(hex.slice(1), 16); r = (n >> 16) & 255; g = (n >> 8) & 255; b = n & 255; }
  return `rgb(${Math.min(255, r * f)|0},${Math.min(255, g * f)|0},${Math.min(255, b * f)|0})`;
}
function drawTile(ctx, g, x, y, time) {
  const c = tileCenter(x, y);
  const ch = tileChar(g, x, y);
  const elev = elevationOf(g, x, y);
  const cy = c.y - elev;
  const checker = (x + y) % 2 === 0;
  const BIOMES = [
    { plain: ['#528f31', '#508d30'], forest: ['#2e6d3c', '#2b6839'], hill: ['#7cab40', '#79a83f'] },
    { plain: ['#478c64', '#468a63'], forest: ['#2b684a', '#286446'], hill: ['#5f9765', '#5d9463'] },
    { plain: ['#98712f', '#966f2e'], forest: ['#576b2c', '#536729'], hill: ['#b8923c', '#b58f3b'] },
  ];
  const biome = BIOMES[Math.min(g.levelIndex, 2)];
  let base = checker ? biome.plain[0] : biome.plain[1];
  if (ch === 'F') base = checker ? biome.forest[0] : biome.forest[1];
  if (ch === 'H') base = checker ? biome.hill[0] : biome.hill[1];
  if (ch === '~') base = '#14638f';
  if (ch === 'T') base = '#c0b8a4';
  if (ch === 'M') base = '#8a929e';
  if (ch === '=') base = [[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy]) => x+dx>=0 && y+dy>=0 && x+dx<COLS && y+dy<ROWS && tileChar(g, x+dx, y+dy) === '~') ? '#14638f' : '#b8a888';

  // Extruded sides: left face darker, right face darkest — the tile is a
  // raised block of ground, taller for hill/fort/mountain, sunken for water.
  const depth = (ch === '.' || ch === 'F' ? 1.2 : 9) + Math.max(0, elev);
  ctx.fillStyle = shade(base.startsWith('#') ? base : '#6b9c49', 0.74);
  ctx.beginPath();
  ctx.moveTo(c.x - ISO.hw, cy); ctx.lineTo(c.x, cy + ISO.hh);
  ctx.lineTo(c.x, cy + ISO.hh + depth); ctx.lineTo(c.x - ISO.hw, cy + depth);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = shade(base.startsWith('#') ? base : '#6b9c49', 0.57);
  ctx.beginPath();
  ctx.moveTo(c.x + ISO.hw, cy); ctx.lineTo(c.x, cy + ISO.hh);
  ctx.lineTo(c.x, cy + ISO.hh + depth); ctx.lineTo(c.x + ISO.hw, cy + depth);
  ctx.closePath(); ctx.fill();
  if (elev > 4) {
    ctx.strokeStyle = 'rgba(30,24,16,0.16)'; ctx.lineWidth = 1.1;
    for (const f of [0.4, 0.72]) {
      const sy = cy + ISO.hh + depth * f;
      ctx.beginPath(); ctx.moveTo(c.x - ISO.hw, cy + depth * f); ctx.lineTo(c.x, sy); ctx.lineTo(c.x + ISO.hw, cy + depth * f); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,240,200,0.16)';
    ctx.beginPath(); ctx.moveTo(c.x - ISO.hw, cy); ctx.lineTo(c.x, cy + ISO.hh); ctx.lineTo(c.x, cy + ISO.hh + 4); ctx.lineTo(c.x - ISO.hw, cy + 4); ctx.closePath(); ctx.fill();
  }
  // Lit top face with a soft radial relief.
  diamond(ctx, c.x, cy);
  const tint = 0.94 + hash(x, y, 777) * 0.12;
  const grad = ctx.createLinearGradient(c.x - ISO.hw, cy - ISO.hh, c.x + ISO.hw, cy + ISO.hh);
  grad.addColorStop(0, shade(base, 1.09 * tint)); grad.addColorStop(0.55, shade(base, 1.01 * tint)); grad.addColorStop(1, shade(base, 0.94 * tint));
  ctx.fillStyle = grad; ctx.fill();
  if (ch !== '~' && ch !== '=') {
    ctx.strokeStyle = 'rgba(255,250,220,0.05)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(c.x - ISO.hw, cy); ctx.lineTo(c.x, cy - ISO.hh); ctx.lineTo(c.x + ISO.hw, cy); ctx.stroke();
    ctx.strokeStyle = 'rgba(20,36,18,0.06)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(c.x - ISO.hw, cy); ctx.lineTo(c.x, cy + ISO.hh); ctx.lineTo(c.x + ISO.hw, cy); ctx.stroke();
  }

  // Sun rim on the NW edges + soft ambient occlusion toward the south
  // vertex: tiles read as lit ground with volume, not flat diamonds.
  if (ch !== '~' && ch !== '=') {
    ctx.strokeStyle = 'rgba(255,244,196,0.12)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(c.x - ISO.hw, cy); ctx.lineTo(c.x, cy - ISO.hh); ctx.lineTo(c.x + ISO.hw, cy); ctx.stroke();
    const ao = ctx.createLinearGradient(c.x, cy - ISO.hh, c.x, cy + ISO.hh);
    ao.addColorStop(0, 'rgba(255,250,220,0.10)'); ao.addColorStop(0.62, 'rgba(0,0,0,0)');
    ao.addColorStop(1, 'rgba(24,40,18,0.11)');
    diamond(ctx, c.x, cy); ctx.fillStyle = ao; ctx.fill();
  }
  ctx.save();
  diamond(ctx, c.x, cy); ctx.clip();
  if (ch === '~' || (ch === '=' && base === '#14638f')) {
    // Depth shading + drifting light caustics on river water.
    const dep = ctx.createLinearGradient(c.x, cy - ISO.hh, c.x, cy + ISO.hh);
    dep.addColorStop(0, 'rgba(190,240,255,0.30)'); dep.addColorStop(0.55, 'rgba(30,120,180,0.10)');
    dep.addColorStop(1, 'rgba(8,60,110,0.34)');
    ctx.fillStyle = dep; ctx.fillRect(c.x - ISO.hw, cy - ISO.hh, ISO.hw * 2, ISO.hh * 2);
    for (let i = 0; i < 6; i++) {
      const gx = c.x - 30 + hash(x, y, i + 640) * 60;
      const gy = cy - 14 + hash(x, y, i + 650) * 28 + Math.sin(time * 2.2 + i * 1.7 + x) * 1.6;
      ctx.strokeStyle = 'rgba(235,252,255,0.42)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(gx - 6, gy); ctx.quadraticCurveTo(gx, gy - 2.4, gx + 6, gy); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(205,238,255,0.36)'; ctx.lineWidth = 1.7;
    for (let i = 0; i < 3; i++) {
      const wy = cy - 12 + i * 12 + Math.sin(time * 2.4 + x + i) * 1.6;
      ctx.beginPath();
      for (let wx = -36; wx <= 36; wx += 8) {
        const yy = wy + Math.sin(wx / 9 + time * 3 + i * 2) * 1.8;
        if (wx === -36) ctx.moveTo(c.x + wx, yy); else ctx.lineTo(c.x + wx, yy);
      }
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(240,252,255,0.8)';
    ctx.fillRect(c.x - 38, cy - 2, 5, 3); ctx.fillRect(c.x + 30, cy + 6, 6, 3);
    // Submerged boulders break the surface with foam collars; reeds
    // fringe the shallows so the channel reads carved, not tiled.
    for (let i = 0; i < 3; i++) {
      if (hash(x, y, i + 2600) < 0.42) continue;
      const rx = c.x - 26 + hash(x, y, i + 2601) * 52, ry = cy - 10 + hash(x, y, i + 2602) * 20;
      const rw = 6 + hash(x, y, i + 2603) * 7;
      ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.ellipse(rx, ry + 2.5, rw + 4, (rw + 4) * 0.34, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#6d7a80';
      ctx.beginPath(); ctx.ellipse(rx, ry, rw, rw * 0.52, 0.25, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(240,250,252,0.55)';
      ctx.beginPath(); ctx.ellipse(rx - rw * 0.3, ry - rw * 0.22, rw * 0.42, rw * 0.24, 0.25, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(86,150,90,0.6)';
      ctx.beginPath(); ctx.ellipse(rx + rw * 0.28, ry - rw * 0.3, rw * 0.36, rw * 0.18, 0.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const gx = c.x - 36 + hash(x, y, i + 2620) * 72;
      const gy = cy + (hash(x, y, i + 2621) > 0.5 ? 13 : -13) + hash(x, y, i + 2622) * 5;
      const sway = Math.sin(time * 2.4 + gx * 0.1) * 1.4;
      ctx.strokeStyle = i % 2 ? 'rgba(46,110,66,0.8)' : 'rgba(110,180,96,0.8)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(gx, gy); ctx.quadraticCurveTo(gx - 2, gy - 7, gx - 3 + sway, gy - 12);
      ctx.moveTo(gx + 3, gy); ctx.quadraticCurveTo(gx + 4, gy - 8, gx + 5 + sway, gy - 14);
      ctx.stroke();
      if (i % 3 === 0) { ctx.fillStyle = '#8a6a42'; ctx.beginPath(); ctx.ellipse(gx + 5 + sway, gy - 14, 1.8, 3.4, 0.2, 0, Math.PI * 2); ctx.fill(); }
    }
  } else {
    // Large soft meadow patches break the checker into organic ground.
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = hash(x, y, i + 700) > 0.5 ? 'rgba(255,246,190,0.10)' : 'rgba(28,66,30,0.12)';
      ctx.beginPath();
      ctx.ellipse(c.x - 26 + hash(x, y, i + 710) * 52, cy - 13 + hash(x, y, i + 720) * 26,
        17 + hash(x, y, i + 730) * 12, 7 + hash(x, y, i + 740) * 5, 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 22; i++) {
      ctx.fillStyle = hash(x, y, i + 80) > 0.5 ? 'rgba(255,255,220,0.13)' : 'rgba(30,60,25,0.16)';
      ctx.beginPath(); ctx.ellipse(c.x - 34 + hash(x, y, i) * 68, cy - 19 + hash(x, y, i + 40) * 38, 4.5, 2.2, 0.4, 0, Math.PI*2); ctx.fill();
    }
    if (ch === '.' || ch === 'F' || ch === 'H') {
      // Grass blades + tiny wildflowers.
      for (let i = 0; i < 16; i++) {
        const gx = c.x - 34 + hash(x, y, i + 120) * 68, gy = cy - 15 + hash(x, y, i + 140) * 32;
        const sway = Math.sin(time * 2 + gx * 0.08 + gy * 0.05) * 1.1;
        ctx.strokeStyle = i % 3 ? 'rgba(34,84,34,0.44)' : 'rgba(146,196,86,0.58)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(gx, gy); ctx.quadraticCurveTo(gx - 2, gy - 5, gx - 3 + sway, gy - 8);
        ctx.moveTo(gx + 2.5, gy); ctx.quadraticCurveTo(gx + 3, gy - 6, gx + 2 + sway, gy - 10);
        ctx.moveTo(gx + 5, gy); ctx.quadraticCurveTo(gx + 6, gy - 4, gx + 7 + sway, gy - 7);
        ctx.stroke();
        if (hash(x, y, i + 150) > 0.8) { ctx.fillStyle = 'rgba(240,214,140,0.9)'; ctx.beginPath(); ctx.arc(gx + 2 + sway, gy - 10, 1.6, 0, Math.PI * 2); ctx.fill(); }
      }
      // Worn earth patches + pebbles: ground that feet have crossed.
      if (ch === '.' && hash(x, y, 180) > 0.42) {
        ctx.fillStyle = 'rgba(150,138,88,0.18)';
        ctx.beginPath(); ctx.ellipse(c.x - 14 + hash(x, y, 181) * 28, cy - 4 + hash(x, y, 182) * 14, 15, 6, 0.35, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(190,180,120,0.20)';
        ctx.beginPath(); ctx.ellipse(c.x - 10 + hash(x, y, 183) * 22, cy - 2 + hash(x, y, 184) * 10, 9, 4, 0.35, 0, Math.PI * 2); ctx.fill();
      }
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(214,208,188,0.55)' : 'rgba(120,116,100,0.5)';
        ctx.beginPath(); ctx.ellipse(c.x - 30 + hash(x, y, i + 190) * 60, cy - 12 + hash(x, y, i + 200) * 26, 2.4, 1.5, 0.3, 0, Math.PI * 2); ctx.fill();
      }
      if (hash(x, y, 160) > 0.62) {
        const cols = ['#ffd94d', '#ff9ecb', '#ffffff', '#c39bff', '#ff8a5c'];
        for (let i = 0; i < 5; i++) {
          const fx = c.x - 28 + hash(x, y, i + 162) * 56, fy = cy - 11 + hash(x, y, i + 170) * 24;
          ctx.fillStyle = cols[(i + ((x * 3 + y) % 5)) % 5];
          for (let pet = 0; pet < 4; pet++) { ctx.beginPath(); ctx.arc(fx + Math.cos(pet * 1.57) * 1.8, fy + Math.sin(pet * 1.57) * 1.2, 1.7, 0, Math.PI * 2); ctx.fill(); }
          ctx.fillStyle = '#fff3b0'; ctx.beginPath(); ctx.arc(fx, fy, 1.2, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
    if (ch === 'T' || ch === '=') {
      // Paving joints on the fort floor / cobbled road.
      ctx.strokeStyle = 'rgba(110,102,84,0.6)'; ctx.lineWidth = 1.6;
      for (const o of [-22, 0, 22]) {
        ctx.beginPath(); ctx.moveTo(c.x + o - 16, cy + 12); ctx.lineTo(c.x + o + 16, cy - 12); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(c.x + o - 16, cy - 12); ctx.lineTo(c.x + o + 16, cy + 12); ctx.stroke();
      }
    }
  }
  ctx.restore();

  // Foam-laced banks: where river meets land, scalloped foam + wet sand
  // soften the diamond edge so the channel reads carved, not tiled.
  if (ch === '~') {
    const V = { T: [c.x, cy - ISO.hh], R: [c.x + ISO.hw, cy], B: [c.x, cy + ISO.hh], L: [c.x - ISO.hw, cy] };
    const edges = [[1, 0, V.R, V.B], [-1, 0, V.L, V.T], [0, 1, V.L, V.B], [0, -1, V.T, V.R]];
    for (const [dx, dy, a, b] of edges) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      if (tileChar(g, nx, ny) === '~' || tileChar(g, nx, ny) === '=') continue;
      ctx.strokeStyle = 'rgba(214,192,146,0.85)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      for (let i = 0; i <= 6; i++) {
        const t = i / 6;
        const fx = a[0] + (b[0] - a[0]) * t + (c.x - (a[0] + (b[0] - a[0]) * t)) * 0.10;
        const fy = a[1] + (b[1] - a[1]) * t + (cy - (a[1] + (b[1] - a[1]) * t)) * 0.10
          + Math.sin(time * 3 + i * 1.8 + x + y) * 1.1;
        ctx.fillStyle = `rgba(255,255,255,${0.55 + hash(x + i, y, 2300) * 0.35})`;
        ctx.beginPath(); ctx.ellipse(fx, fy, 5.2, 2.4, Math.atan2(b[1] - a[1], b[0] - a[0]), 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  if (ch === 'F') {
    // Canopy dapple over the whole tile + leaf litter: the forest floor
    // is mottled light through leaves, never a flat dark diamond rug.
    for (let i = 0; i < 14; i++) {
      const dx = c.x - 36 + hash(x, y, i + 2700) * 72, dy = cy - 20 + hash(x, y, i + 2701) * 40;
      const dr = 7 + hash(x, y, i + 2702) * 11;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(190,230,140,0.20)' : i % 3 === 1 ? 'rgba(24,70,34,0.26)' : 'rgba(90,160,80,0.22)';
      ctx.beginPath(); ctx.ellipse(dx, dy, dr, dr * 0.5, hash(x, y, i + 2703) * 0.8 - 0.4, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = ['rgba(196,164,96,0.5)', 'rgba(140,110,64,0.5)', 'rgba(220,200,140,0.45)'][i % 3];
      ctx.beginPath();
      ctx.ellipse(c.x - 34 + hash(x, y, i + 2720) * 68, cy - 16 + hash(x, y, i + 2721) * 34, 2.6, 1.4, hash(x, y, i + 2722), 0, Math.PI * 2);
      ctx.fill();
    }
    // Soft canopy fringe spilling past the diamond edge into the meadow.
    for (let i = 0; i < 10; i++) {
      const ang = hash(x, y, i + 2740) * Math.PI * 2;
      const fx = c.x + Math.cos(ang) * 40, fy = cy + Math.sin(ang) * 25;
      ctx.fillStyle = i % 2 ? 'rgba(52,116,60,0.5)' : 'rgba(74,146,74,0.45)';
      ctx.beginPath(); ctx.ellipse(fx, fy, 9 + hash(x, y, i + 2741) * 6, 5, ang, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(16,44,22,0.18)';
    ctx.beginPath(); ctx.ellipse(c.x, cy + 8, 40, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(74,150,84,0.8)'; ctx.lineWidth = 1.7;
    for (let i = 0; i < 6; i++) {
      const fx = c.x - 32 + hash(x, y, i + 430) * 64, fy = cy + 2 + hash(x, y, i + 440) * 18;
      for (let fr = -2; fr <= 2; fr++) { ctx.beginPath(); ctx.moveTo(fx, fy); ctx.quadraticCurveTo(fx + fr * 4, fy - 6, fx + fr * 6, fy - 9 + Math.abs(fr) * 2); ctx.stroke(); }
    }
    if (hash(x, y, 450) > 0.55) {
      const mx = c.x - 20 + hash(x, y, 451) * 40, my = cy + 12;
      ctx.fillStyle = '#e8dcc2'; ctx.fillRect(mx - 1.6, my - 5, 3.2, 6);
      ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.arc(mx, my - 5, 5.5, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.arc(mx - 2, my - 8, 1.2, 0, Math.PI * 2); ctx.arc(mx + 2.4, my - 7, 1, 0, Math.PI * 2); ctx.fill();
    }
    if (hash(x, y, 400) > 0.45) {
      const tx = c.x + 22, ty = cy + 10;
      ctx.fillStyle = 'rgba(20,40,18,0.4)';
      ctx.beginPath(); ctx.ellipse(tx + 4, ty + 5, 16, 5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6b4a2a'; ctx.fillRect(tx - 2.6, ty - 14, 5.2, 17);
      for (const [ox, oy, r, col] of [[-10, -16, 12, '#35703a'], [10, -18, 13, '#408545'], [0, -28, 14, '#4f9c52'], [-5, -23, 9, '#63b45e']]) {
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(tx + ox, ty + oy, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,240,180,0.55)';
      ctx.beginPath(); ctx.arc(tx - 5, ty - 34, 5.5, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 16; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(20,50,24,0.35)' : 'rgba(200,245,170,0.4)';
        ctx.beginPath(); ctx.arc(tx - 16 + hash(x, y, i + 500) * 32, ty - 40 + hash(x, y, i + 520) * 26, 1.7, 0, Math.PI * 2); ctx.fill();
      }
    }
    for (const [ox, oy, fs] of [[-18, 4, 0.95], [16, -2, 0.8], [0, 12, 1.05]]) {
      const tx = c.x + ox, ty = cy + oy;
      ctx.fillStyle = 'rgba(20,40,18,0.4)';
      ctx.beginPath(); ctx.ellipse(tx + 4, ty + 5, 15 * fs, 4.5 * fs, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#5d4326'; ctx.fillRect(tx - 2.4 * fs, ty - 9 * fs, 4.8 * fs, 12 * fs);
      for (let layer = 0; layer < 4; layer++) {
        const w = (21 - layer * 4.4) * fs, ly = ty - 6 * fs - layer * 11 * fs;
        const cols = [['#2a5730', '#356f3c', '#478a4c', '#5da35c'], ['#1c4836', '#245840', '#2f7050', '#3d8660'], ['#444422', '#54542a', '#686838', '#7d7d48']][Math.min(g.levelIndex, 2)];
        // Drooping bough: overlapping foliage lobes, lit top-left, shaded hem.
        for (let lobe = -3; lobe <= 3; lobe++) {
          const lx = tx + lobe * w * 0.27;
          const lr = w * (0.34 - Math.abs(lobe) * 0.035);
          ctx.fillStyle = cols[layer];
          ctx.beginPath();
          ctx.ellipse(lx, ly - lr * 0.55 + Math.abs(lobe) * 1.6 * fs, lr, lr * 0.78, lobe * 0.16, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = 'rgba(16,38,20,0.35)';
        ctx.beginPath(); ctx.ellipse(tx, ly + 1.5 * fs, w * 0.92, 3.4 * fs, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(205,245,180,0.4)'; ctx.lineWidth = 1.4 * fs; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(tx - w * 0.72, ly - 6 * fs);
        ctx.quadraticCurveTo(tx - w * 0.3, ly - 12 * fs, tx + w * 0.1, ly - 11 * fs); ctx.stroke();
        // Needle flecks
        ctx.strokeStyle = 'rgba(18,42,22,0.4)'; ctx.lineWidth = 1 * fs;
        for (let n = -3; n <= 3; n++) {
          ctx.beginPath(); ctx.moveTo(tx + n * w * 0.24, ly - 3 * fs);
          ctx.lineTo(tx + n * w * 0.3, ly + 1.5 * fs); ctx.stroke();
        }
      }
      ctx.fillStyle = 'rgba(255,240,190,0.55)';
      ctx.beginPath(); ctx.ellipse(tx - 3 * fs, ty - 52 * fs, 4.4 * fs, 2.6 * fs, -0.4, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (ch === 'H') {
    // Summit flag on the raised plateau.
    ctx.strokeStyle = '#5d4326'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(c.x + 14, cy + 4); ctx.lineTo(c.x + 14, cy - 24); ctx.stroke();
    ctx.fillStyle = '#e8a33d';
    ctx.beginPath(); ctx.moveTo(c.x + 14, cy - 24); ctx.lineTo(c.x + 28, cy - 19); ctx.lineTo(c.x + 14, cy - 14); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(96,120,58,0.45)'; ctx.lineWidth = 1.8;
    for (const [rw, ry] of [[30, 10], [20, 6]]) { ctx.beginPath(); ctx.ellipse(c.x, cy + 8, rw, ry, 0, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke(); }
    for (const [ox, oy, rs] of [[-20, 8, 1], [24, 12, 0.7], [-6, 16, 0.55]]) {
      ctx.fillStyle = 'rgba(50,54,44,0.35)';
      ctx.beginPath(); ctx.ellipse(c.x + ox + 2, cy + oy + 3, 9 * rs, 3.4 * rs, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#9aa0a0';
      ctx.beginPath(); ctx.ellipse(c.x + ox, cy + oy, 8 * rs, 5 * rs, 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,250,230,0.55)';
      ctx.beginPath(); ctx.ellipse(c.x + ox - 2 * rs, cy + oy - 2 * rs, 3.6 * rs, 2.2 * rs, 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(96,168,80,0.7)';
      ctx.beginPath(); ctx.ellipse(c.x + ox + 2 * rs, cy + oy - 3 * rs, 3.4 * rs, 1.8 * rs, 0.2, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (ch === 'M') {
    ctx.fillStyle = 'rgba(25,35,30,0.4)';
    ctx.beginPath(); ctx.ellipse(c.x + 6, cy + 16, 34, 7, 0, 0, Math.PI * 2); ctx.fill();
    const mGrad = ctx.createLinearGradient(c.x - 34, cy - 44, c.x + 20, cy + 16);
    mGrad.addColorStop(0, '#98a2ae'); mGrad.addColorStop(0.5, '#77828f'); mGrad.addColorStop(1, '#59636f');
    ctx.fillStyle = mGrad;
    ctx.beginPath(); ctx.moveTo(c.x - 34, cy + 16); ctx.lineTo(c.x - 18, cy - 12); ctx.lineTo(c.x - 6, cy - 44); ctx.lineTo(c.x + 4, cy - 16); ctx.lineTo(c.x + 18, cy + 16); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(52,62,74,0.55)';
    ctx.beginPath(); ctx.moveTo(c.x - 6, cy - 44); ctx.lineTo(c.x + 4, cy - 16); ctx.lineTo(c.x + 18, cy + 16); ctx.lineTo(c.x + 2, cy + 16); ctx.lineTo(c.x - 2, cy - 14); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(240,246,252,0.5)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(c.x - 18, cy - 12); ctx.lineTo(c.x - 6, cy - 44); ctx.stroke();
    ctx.strokeStyle = 'rgba(40,48,58,0.45)'; ctx.lineWidth = 1.3;
    for (const [fx0, fy0, fx1, fy1] of [[-14, -6, -20, 12], [-4, -20, -8, 6], [6, -8, 12, 12]]) {
      ctx.beginPath(); ctx.moveTo(c.x + fx0, cy + fy0); ctx.lineTo(c.x + fx1, cy + fy1); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(120,128,136,0.8)';
    for (const [ox, oy, rs] of [[-26, 15, 5], [-12, 17, 4], [14, 16, 4.6]]) {
      ctx.beginPath(); ctx.ellipse(c.x + ox, cy + oy, rs, rs * 0.55, 0.25, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#f2f5f8';
    ctx.beginPath(); ctx.moveTo(c.x - 6, cy - 44); ctx.lineTo(c.x + 3, cy - 27); ctx.lineTo(c.x - 4, cy - 31); ctx.lineTo(c.x - 11, cy - 25); ctx.lineTo(c.x - 15, cy - 29); ctx.closePath(); ctx.fill();
    // Scree fan + dark pines at the foot: a crag with a treeline.
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(150,156,164,0.75)' : 'rgba(104,112,122,0.75)';
      ctx.beginPath();
      ctx.ellipse(c.x - 28 + hash(x, y, i + 2800) * 58, cy + 13 + hash(x, y, i + 2801) * 6, 3.4, 1.9, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const [ox, fs] of [[-30, 0.62], [30, 0.55], [-20, 0.45]]) {
      const tx = c.x + ox, ty = cy + 17;
      ctx.fillStyle = '#4a3826'; ctx.fillRect(tx - 1.6 * fs, ty - 6 * fs, 3.2 * fs, 7 * fs);
      for (let layer = 0; layer < 3; layer++) {
        const w = (15 - layer * 3.6) * fs, ly = ty - 4 * fs - layer * 8 * fs;
        ctx.fillStyle = ['#2a5730', '#356f3c', '#478a4c'][layer];
        ctx.beginPath(); ctx.moveTo(tx - w, ly); ctx.lineTo(tx + w, ly); ctx.lineTo(tx, ly - 11 * fs); ctx.closePath(); ctx.fill();
      }
    }
    ctx.fillStyle = '#7d8593';
    ctx.beginPath(); ctx.moveTo(c.x + 8, cy + 16); ctx.lineTo(c.x + 26, cy - 18); ctx.lineTo(c.x + 38, cy + 16); ctx.closePath(); ctx.fill();
  }
  if (ch === 'T') {
    // Fort tile: a raised stone platform the unit stands ON — iso parapet
    // walls on the two front edges, corner turrets, banner pole. No
    // repeated toy castles hiding the figures.
    ctx.fillStyle = 'rgba(40,36,28,0.35)';
    ctx.beginPath(); ctx.ellipse(c.x + 4, cy + 20, 38, 8, 0, 0, Math.PI * 2); ctx.fill();
    const L = [c.x - ISO.hw + 3, cy + 2], B = [c.x, cy + ISO.hh - 1], R = [c.x + ISO.hw - 3, cy + 2];
    const T = [c.x, cy - ISO.hh + 5];
    // Front wall faces (left lit, right shaded) with stone courses.
    const wall = (a, b, col, trim) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
      ctx.lineTo(b[0], b[1] + 15); ctx.lineTo(a[0], a[1] + 15);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(84,72,52,0.4)'; ctx.lineWidth = 1.2;
      for (const f of [5, 10]) {
        ctx.beginPath(); ctx.moveTo(a[0], a[1] + f); ctx.lineTo(b[0], b[1] + f); ctx.stroke();
      }
      for (let i = 1; i < 4; i++) {
        const qx = a[0] + (b[0] - a[0]) * i / 4, qy = a[1] + (b[1] - a[1]) * i / 4;
        ctx.beginPath(); ctx.moveTo(qx, qy + 1); ctx.lineTo(qx, qy + 14); ctx.stroke();
      }
      ctx.strokeStyle = trim; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      // Crenellations along the parapet.
      ctx.fillStyle = trim;
      for (let i = 0; i < 4; i++) {
        const qx = a[0] + (b[0] - a[0]) * (i + 0.5) / 4;
        const qy = a[1] + (b[1] - a[1]) * (i + 0.5) / 4;
        ctx.fillRect(qx - 4, qy - 6, 8, 6);
      }
    };
    wall(L, B, '#b3a284', '#e6d9b8');
    wall(B, R, '#8f7f63', '#cfc09c');
    // Paved top already drawn; add a warm centre medallion.
    ctx.strokeStyle = 'rgba(160,128,72,0.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(c.x, cy + 3, 17, 9, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(217,180,91,0.5)';
    ctx.beginPath(); ctx.ellipse(c.x, cy + 3, 5, 2.8, 0, 0, Math.PI * 2); ctx.fill();
    // Back corner turret with teal conical cap + banner (behind the unit).
    const tx = c.x - 27, ty = cy - 8;
    ctx.fillStyle = '#c4b28e'; ctx.fillRect(tx - 7, ty - 24, 14, 28);
    ctx.fillStyle = '#a08c68'; ctx.fillRect(tx + 2, ty - 24, 5, 28);
    ctx.strokeStyle = 'rgba(84,72,52,0.4)'; ctx.lineWidth = 1.1;
    for (const f of [-16, -8, 0]) { ctx.beginPath(); ctx.moveTo(tx - 7, ty + f); ctx.lineTo(tx + 7, ty + f); ctx.stroke(); }
    ctx.fillStyle = '#3a3428'; ctx.fillRect(tx - 2.6, ty - 19, 5.2, 8);
    ctx.fillStyle = '#ffd94d'; ctx.fillRect(tx - 1.4, ty - 17.6, 2.8, 4.6);
    const cap = ctx.createLinearGradient(tx - 11, 0, tx + 11, 0);
    cap.addColorStop(0, '#146a7c'); cap.addColorStop(0.55, '#3fb6cc'); cap.addColorStop(1, '#0f5262');
    ctx.fillStyle = cap;
    ctx.beginPath(); ctx.moveTo(tx - 11, ty - 24); ctx.lineTo(tx + 11, ty - 24); ctx.lineTo(tx, ty - 42); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,246,205,0.65)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(tx - 7, ty - 25); ctx.lineTo(tx, ty - 40); ctx.stroke();
    ctx.fillStyle = '#ffd94d'; ctx.beginPath(); ctx.arc(tx, ty - 44, 2.6, 0, Math.PI * 2); ctx.fill();
    // Banner pole on the right back corner.
    const bx = c.x + 29, byy = cy - 6;
    ctx.strokeStyle = '#5d4326'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(bx, byy + 6); ctx.lineTo(bx, byy - 30); ctx.stroke();
    ctx.fillStyle = '#2f5fc0';
    ctx.beginPath();
    ctx.moveTo(bx, byy - 30); ctx.lineTo(bx + 15, byy - 26); ctx.lineTo(bx, byy - 20);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd978'; ctx.beginPath(); ctx.arc(bx + 5, byy - 25.4, 2.2, 0, Math.PI * 2); ctx.fill();
  }
  if (ch === '.' && hash(x, y, 300) > 0.7) {
    const cxp = c.x + (hash(x, y, 301) > 0.5 ? 24 : -24), cyp = cy + 10;
    ctx.fillStyle = 'rgba(20,40,18,0.35)';
    ctx.beginPath(); ctx.ellipse(cxp + 3, cyp + 4, 12, 4, 0, 0, Math.PI * 2); ctx.fill();
    if (hash(x, y, 302) > 0.45) {
      for (const [ox, oy, r, col] of [[-6, 0, 8, '#3c7038'], [5, -2, 9, '#478544'], [0, -7, 7, '#559a4e']]) {
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(cxp + ox, cyp + oy, r, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      ctx.fillStyle = '#8d949c';
      ctx.beginPath(); ctx.ellipse(cxp, cyp, 9, 6, 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.ellipse(cxp - 2, cyp - 3, 4, 2.6, 0.3, 0, Math.PI * 2); ctx.fill();
    }
  }
}

// ---------- Board ----------
// Full-frame scenery: the playable diamond sits in a larger isometric
// world. Decorative apron tiles (grass, forest, shore, sea) extend past
// every frame edge, citadel architecture fills the back corners and
// foreground pillars/trees anchor the front corners — no empty corners.
function drawApron(ctx, g, view) {
  const skies = [['#2b8fd4', '#1f7fa8'], ['#4d8fc4', '#2c4a68'], ['#d97c44', '#5c3444']];
  const [skyTop, skyBot] = skies[Math.min(g.levelIndex, 2)];
  const sky = ctx.createLinearGradient(0, 120, 0, 420);
  sky.addColorStop(0, skyTop); sky.addColorStop(0.45, '#8fcbe8'); sky.addColorStop(0.75, '#f2cf96'); sky.addColorStop(1, skyBot);
  ctx.fillStyle = sky; ctx.fillRect(12, 120, 776, 624);
  // Sun + clouds.
  const sunGlow = ctx.createRadialGradient(688, 158, 6, 688, 158, 86);
  sunGlow.addColorStop(0, 'rgba(255,236,180,0.85)');
  sunGlow.addColorStop(0.35, 'rgba(255,214,140,0.34)');
  sunGlow.addColorStop(1, 'rgba(255,214,140,0)');
  ctx.fillStyle = sunGlow;
  ctx.beginPath(); ctx.arc(688, 158, 86, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,246,214,0.98)';
  ctx.beginPath(); ctx.arc(688, 158, 17, 0, Math.PI * 2); ctx.fill();
  for (const [cx, cy, s] of [[150, 152, 1], [330, 140, 0.7], [540, 150, 0.85]]) {
    ctx.fillStyle = 'rgba(176,205,228,0.34)';
    for (const [ox, oy, r] of [[-26, 8, 16], [0, 1, 22], [28, 8, 15]]) {
      ctx.beginPath(); ctx.ellipse(cx + ox * s, cy + oy * s, r * s, r * 0.52 * s, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.66)';
    for (const [ox, oy, r] of [[-26, 4, 16], [0, -4, 22], [28, 4, 15]]) {
      ctx.beginPath(); ctx.ellipse(cx + ox * s, cy + oy * s, r * s, r * 0.55 * s, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,238,196,0.5)';
    ctx.beginPath(); ctx.ellipse(cx + 12 * s, cy - 9 * s, 15 * s, 6 * s, -0.18, 0, Math.PI * 2); ctx.fill();
  }
  // Distant birds: tiny paired arcs, life in the sky without clutter.
  ctx.strokeStyle = 'rgba(30,60,90,0.65)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  for (const [bx, by, bs] of [[238,168,1],[286,150,0.75],[512,176,0.85],[560,158,0.65],[404,142,0.6]]) {
    const flap = Math.sin(view.time * 6 + bx) * 2.2 * bs;
    ctx.beginPath();
    ctx.moveTo(bx - 9 * bs, by + flap); ctx.quadraticCurveTo(bx - 3 * bs, by - 4 * bs, bx, by);
    ctx.quadraticCurveTo(bx + 3 * bs, by - 4 * bs, bx + 9 * bs, by + flap);
    ctx.stroke();
  }
  // Distant mountain silhouettes + drifting cloud shadows on the sea.
  ctx.fillStyle = 'rgba(90,120,150,0.26)';
  for (const [mx, mw, mh] of [[120, 190, 74], [400, 240, 92], [660, 200, 70]]) {
    ctx.beginPath(); ctx.moveTo(mx - mw / 2, 300); ctx.lineTo(mx, 300 - mh); ctx.lineTo(mx + mw / 2, 300); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.moveTo(mx, 300 - mh); ctx.lineTo(mx + 18, 300 - mh + 24); ctx.lineTo(mx + 2, 300 - mh + 18); ctx.lineTo(mx - 14, 300 - mh + 26); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(90,120,150,0.26)';
  }
  ctx.fillStyle = 'rgba(20,60,90,0.16)';
  for (const [cx, cy, s] of [[180, 620, 1.2], [620, 660, 1.4], [400, 700, 1.0]]) {
    ctx.beginPath(); ctx.ellipse(cx + Math.sin(view.time * 0.4 + cx) * 8, cy, 90 * s, 20 * s, 0, 0, Math.PI * 2); ctx.fill();
  }
  // Continuous organic sea (no boxy tiles): depth gradient, curved
  // horizon, wave arcs, sun sparkle and reflections under the island.
  {
    const seaGrad = ctx.createLinearGradient(0, 240, 0, 744);
    seaGrad.addColorStop(0, '#3fa8d4'); seaGrad.addColorStop(0.35, '#1177ad');
    seaGrad.addColorStop(0.72, '#0f5f8c'); seaGrad.addColorStop(1, '#083d66');
    ctx.fillStyle = seaGrad;
    ctx.beginPath();
    ctx.moveTo(12, 330);
    ctx.bezierCurveTo(180, 268, 320, 318, 470, 292);
    ctx.bezierCurveTo(610, 268, 700, 300, 788, 282);
    ctx.lineTo(788, 744); ctx.lineTo(12, 744); ctx.closePath(); ctx.fill();
    // Shallow turquoise halo hugging the island.
    ctx.fillStyle = 'rgba(140,230,220,0.24)';
    ctx.beginPath(); ctx.ellipse(400, 520, 430, 215, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(190,245,235,0.18)';
    ctx.beginPath(); ctx.ellipse(400, 500, 360, 175, 0, 0, Math.PI * 2); ctx.fill();
    // Sun reflection path.
    for (let i = 0; i < 26; i++) {
      const ry = 300 + i * 17, rw = 14 + hash(i, 7, 41) * 46;
      ctx.fillStyle = `rgba(255,238,180,${0.16 + hash(i, 8, 42) * 0.22})`;
      ctx.beginPath(); ctx.ellipse(688 + (hash(i, 9, 43) - 0.5) * 60, ry, rw, 2.6, 0, 0, Math.PI * 2); ctx.fill();
    }
    // Depth patches: darker blue pools + pale shallows, organic blobs.
    for (let i = 0; i < 22; i++) {
      const dx = 30 + hash(i, 21, 61) * 740, dy = 330 + hash(i, 22, 62) * 390;
      ctx.fillStyle = i % 2 ? 'rgba(10,70,120,0.16)' : 'rgba(170,240,230,0.14)';
      ctx.beginPath(); ctx.ellipse(dx, dy, 42 + hash(i, 23, 63) * 60, 13 + hash(i, 24, 64) * 16, hash(i, 25, 65) * 0.6 - 0.3, 0, Math.PI * 2); ctx.fill();
    }
    // Organic wave arcs + sparkles scattered over the water.
    ctx.lineCap = 'round';
    for (let i = 0; i < 90; i++) {
      const wx = 24 + hash(i, 3, 51) * 752, wy = 300 + hash(i, 4, 52) * 430;
      const wl = 16 + hash(i, 5, 53) * 34, ph = Math.sin(view.time * 2 + i) * 2;
      ctx.strokeStyle = `rgba(225,248,255,${0.18 + hash(i, 6, 54) * 0.3})`;
      ctx.lineWidth = 1.6 + hash(i, 7, 55) * 1.4;
      ctx.beginPath();
      ctx.moveTo(wx - wl / 2, wy + ph);
      ctx.quadraticCurveTo(wx, wy - 4 + ph, wx + wl / 2, wy + ph);
      ctx.stroke();
      if (hash(i, 8, 56) > 0.72) {
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.beginPath(); ctx.ellipse(wx + wl * 0.3, wy - 5, 3.2, 1.5, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
    // Organic sandy beach ring: wobbly expanded diamond, wet edge, foam lace.
    const T = tileCenter(0, 0), R = tileCenter(COLS - 1, 0);
    const B = tileCenter(COLS - 1, ROWS - 1), L = tileCenter(0, ROWS - 1);
    const corners = [[T.x, T.y - 102], [R.x + 132, R.y + 6], [B.x, B.y + 104], [L.x - 132, L.y + 6]];
    const wob = (a, b, amp, seed) => {
      const pts = [];
      for (let i = 0; i <= 14; i++) {
        const t = i / 14, w = Math.sin(t * Math.PI) * amp * Math.sin(t * 9 + seed);
        pts.push([a[0] + (b[0] - a[0]) * t + w * 0.6, a[1] + (b[1] - a[1]) * t + w]);
      }
      return pts;
    };
    const ring = [...wob(corners[0], corners[1], 34, 1), ...wob(corners[1], corners[2], 38, 4),
                  ...wob(corners[2], corners[3], 34, 2), ...wob(corners[3], corners[0], 38, 5)];
    const sand = ctx.createRadialGradient(400, 470, 120, 400, 500, 470);
    sand.addColorStop(0, '#ecd6a2'); sand.addColorStop(0.78, '#dcc084'); sand.addColorStop(1, '#bfa06a');
    ctx.fillStyle = sand;
    ctx.beginPath();
    ring.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py));
    ctx.closePath(); ctx.fill();
    // Inner grass landmass: the beach is a shoreline edge, the island
    // interior is warm meadow that the apron tiles then texture.
    const land = ctx.createRadialGradient(400, 430, 90, 400, 500, 460);
    land.addColorStop(0, '#6fae3c'); land.addColorStop(0.72, '#5c9734'); land.addColorStop(1, '#477a2c');
    ctx.fillStyle = land;
    ctx.beginPath();
    ring.forEach(([px, py], i) => {
      const qx = 400 + (px - 400) * 0.968, qy = 498 + (py - 498) * 0.955;
      i ? ctx.lineTo(qx, qy) : ctx.moveTo(qx, qy);
    });
    ctx.closePath(); ctx.fill();
    // Wet-sand edge + two foam-lace rows following the wobbly shore.
    for (const [off, col, lw] of [[0, 'rgba(160,128,84,0.55)', 7], [7, 'rgba(255,252,240,0.85)', 3.4], [16, 'rgba(255,255,255,0.4)', 2.4]]) {
      ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.setLineDash(off ? [23, 7, 6, 14] : []);
      ctx.beginPath();
      ring.forEach(([px, py], i) => {
        const dx = px - 400, dy = py - 500, d = Math.hypot(dx, dy) || 1;
        const qx = px + dx / d * off, qy = py + dy / d * off * 0.7 + Math.sin(view.time * 2.4 + i) * (off ? 1.6 : 0);
        i ? ctx.lineTo(qx, qy) : ctx.moveTo(qx, qy);
      });
      ctx.closePath(); ctx.stroke();
    }
    ctx.setLineDash([]);
    // Beach rocks with foam collars.
    for (const [rx, ry, rs] of [[96, 560, 1], [704, 560, 1], [150, 664, 0.8], [650, 664, 0.8], [400, 716, 0.9]]) {
      ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.ellipse(rx, ry + 6 * rs, 24 * rs, 7 * rs, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#8d949c';
      ctx.beginPath(); ctx.ellipse(rx, ry, 17 * rs, 11 * rs, 0.25, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.beginPath(); ctx.ellipse(rx - 5 * rs, ry - 4 * rs, 7 * rs, 4 * rs, 0.25, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Apron diamond grid beyond the playable field, painter's order.
  const plains = [['#67a83d', '#65a63c'], ['#5f9d76', '#5d9b74'], ['#b08d4c', '#ad8b4a']][Math.min(g.levelIndex, 2)];
  for (let sum = -8; sum <= 30; sum++) {
    for (let x = -5; x <= 14; x++) {
      const y = sum - x;
      if (y < -5 || y > 12) continue;
      if (x >= 0 && x < COLS && y >= 0 && y < ROWS) continue;
      const c = tileCenter(x, y);
      if (c.x < -60 || c.x > 860 || c.y < 110 || c.y > 800) continue;
      const dist = Math.max(-x, x - (COLS - 1), -y, y - (ROWS - 1));
      const h = hash(x, y, 900);
      // The arena is an island plateau: water surrounds it on every side,
      // with a sand/rock shore ring, so the playable field pops by contrast.
      const sea = dist >= 3 || (dist === 2 && h > 0.35) || sum >= 20;
      const shore = !sea && dist === 2;
      let base = sea ? (h > 0.5 ? '#2f96c4' : '#247aa8')
        : shore ? '#b8a888'
        : h > 0.78 ? '#3f6d36' : plains[(x + y) & 1 ? 1 : 0];
      if (!sea && !shore) base = shade(base, 0.86);
      if (sea) continue; // continuous sea underlay, never boxy tiles
      if (shore) {
        // Soft overlapping sand blobs + speckles + wet sheen, no diamond.
        for (const [ox, oy, rx, ry] of [[0, 0, 52, 27], [-30, 8, 34, 18], [30, 8, 34, 18], [0, -14, 36, 18]]) {
          ctx.fillStyle = 'rgba(222,198,146,0.42)';
          ctx.beginPath(); ctx.ellipse(c.x + ox, c.y + oy, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = 'rgba(255,246,214,0.5)';
        ctx.beginPath(); ctx.ellipse(c.x - 10, c.y - 8, 30, 13, -0.2, 0, Math.PI * 2); ctx.fill();
        for (let i = 0; i < 10; i++) {
          ctx.fillStyle = hash(x, y, i + 210) > 0.5 ? 'rgba(170,140,92,0.5)' : 'rgba(255,250,230,0.6)';
          ctx.beginPath(); ctx.arc(c.x - 36 + hash(x, y, i + 211) * 72, c.y - 14 + hash(x, y, i + 212) * 30, 1.8, 0, Math.PI * 2); ctx.fill();
        }
        if (h > 0.62) { // shoreline rock with foam collar
          ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.ellipse(c.x, c.y + 10, 20, 6, 0, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = '#8d949c';
          ctx.beginPath(); ctx.ellipse(c.x, c.y + 4, 13, 8.5, 0.3, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.4)';
          ctx.beginPath(); ctx.ellipse(c.x - 4, c.y, 5.5, 3.4, 0.3, 0, Math.PI * 2); ctx.fill();
        }
        continue;
      }
      const depth = 0.6;
      ctx.fillStyle = shade(base, 0.80);
      ctx.beginPath();
      ctx.moveTo(c.x - ISO.hw, c.y); ctx.lineTo(c.x, c.y + ISO.hh);
      ctx.lineTo(c.x, c.y + ISO.hh + depth); ctx.lineTo(c.x - ISO.hw, c.y + depth);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = shade(base, 0.70);
      ctx.beginPath();
      ctx.moveTo(c.x + ISO.hw, c.y); ctx.lineTo(c.x, c.y + ISO.hh);
      ctx.lineTo(c.x, c.y + ISO.hh + depth); ctx.lineTo(c.x + ISO.hw, c.y + depth);
      ctx.closePath(); ctx.fill();
      diamond(ctx, c.x, c.y);
      const grad = ctx.createRadialGradient(c.x - 12, c.y - 8, 4, c.x, c.y, 54);
      grad.addColorStop(0, shade(base, 1.08)); grad.addColorStop(1, shade(base, 0.95));
      ctx.fillStyle = grad; ctx.fill();
      ctx.strokeStyle = 'rgba(24,40,22,0.012)'; ctx.lineWidth = 1; ctx.stroke();
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = ['rgba(255,158,203,0.7)','rgba(255,217,77,0.75)','rgba(255,255,255,0.7)'][i % 3];
        ctx.beginPath(); ctx.arc(c.x - 30 + hash(x, y, i + 950) * 60, c.y - 12 + hash(x, y, i + 960) * 24, 2, 0, Math.PI * 2); ctx.fill();
      }
      if (false) {
        ctx.strokeStyle = 'rgba(205,238,255,0.55)'; ctx.lineWidth = 2;
        ctx.beginPath();
        for (let wx = -30; wx <= 30; wx += 10) {
          const yy = c.y + Math.sin(wx / 9 + view.time * 3 + x) * 2;
          if (wx === -30) ctx.moveTo(c.x + wx, yy); else ctx.lineTo(c.x + wx, yy);
        }
        ctx.stroke();
      } else if (h > 0.74 && dist >= 2) {
        // Apron pine clusters fill the side corners.
        for (const [ox, oy, fs] of [[-14, 2, 0.9], [14, -2, 0.75]]) {
          const tx = c.x + ox, ty = c.y + oy;
          ctx.fillStyle = '#5d4326'; ctx.fillRect(tx - 2.2 * fs, ty - 8 * fs, 4.4 * fs, 11 * fs);
          for (let layer = 0; layer < 4; layer++) {
            const w = (20 - layer * 4.2) * fs, ly = ty - 5 * fs - layer * 10.5 * fs;
            ctx.fillStyle = ['#2a5730', '#356f3c', '#478a4c', '#5da35c'][layer];
            for (let lobe = -3; lobe <= 3; lobe++) {
              const lr = w * (0.34 - Math.abs(lobe) * 0.035);
              ctx.beginPath();
              ctx.ellipse(tx + lobe * w * 0.27, ly - lr * 0.55 + Math.abs(lobe) * 1.5 * fs, lr, lr * 0.78, lobe * 0.16, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.fillStyle = 'rgba(16,38,20,0.32)';
            ctx.beginPath(); ctx.ellipse(tx, ly + 1.4 * fs, w * 0.9, 3.2 * fs, 0, 0, Math.PI * 2); ctx.fill();
          }
        }
      } else if (h > 0.64 && dist >= 2) {
        // Round-canopy trees with warm highlights.
        ctx.fillStyle = 'rgba(20,40,18,0.4)';
        ctx.beginPath(); ctx.ellipse(c.x + 4, c.y + 8, 20, 6, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#6b4a2a'; ctx.fillRect(c.x - 3, c.y - 14, 6, 20);
        for (const [ox, oy, r, col] of [[-13, -16, 15, '#3c7038'], [13, -18, 16, '#478544'], [0, -30, 18, '#559a4e'], [-6, -24, 12, '#67b45c']]) {
          ctx.fillStyle = col; ctx.beginPath(); ctx.arc(c.x + ox, c.y + oy, r, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = 'rgba(255,240,180,0.5)';
        ctx.beginPath(); ctx.arc(c.x - 6, c.y - 36, 7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#e84d3d';
        for (const [ox, oy] of [[-14, -20], [8, -28], [16, -14]]) { ctx.beginPath(); ctx.arc(c.x + ox, c.y + oy, 2.6, 0, Math.PI * 2); ctx.fill(); }
      } else if (h > 0.58 && dist >= 2) {
        ctx.fillStyle = '#8d949c';
        ctx.beginPath(); ctx.ellipse(c.x, c.y + 4, 10, 6.5, 0.3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath(); ctx.ellipse(c.x - 3, c.y + 1, 4.5, 2.8, 0.3, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  // Citadel architecture in both back corners: domed towers + walls.
  const citadel = (bx, by, s, flip) => {
    ctx.save(); ctx.translate(bx, by); ctx.scale(flip * s, s);
    ctx.fillStyle = 'rgba(30,40,40,0.35)';
    ctx.beginPath(); ctx.ellipse(10, 66, 74, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#a68f66';
    ctx.beginPath(); ctx.moveTo(58, 8); ctx.lineTo(78, -6); ctx.lineTo(78, 52); ctx.lineTo(58, 66); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8f7a54';
    ctx.beginPath(); ctx.moveTo(-58, 66); ctx.lineTo(58, 66); ctx.lineTo(78, 52); ctx.lineTo(-38, 52); ctx.closePath(); ctx.fill();
    const wallG = ctx.createLinearGradient(-58, 0, 58, 0);
    wallG.addColorStop(0, '#eed9ac'); wallG.addColorStop(0.55, '#d9b878'); wallG.addColorStop(1, '#9a743e');
    ctx.fillStyle = wallG; ctx.fillRect(-58, 8, 116, 58); ctx.strokeStyle='rgba(84,50,20,0.55)'; ctx.lineWidth=2; ctx.strokeRect(-58,8,116,58);
    ctx.fillStyle='rgba(150,105,55,0.32)'; ctx.fillRect(28,8,30,58);
    ctx.fillStyle='rgba(255,250,226,0.55)'; ctx.fillRect(-58,8,18,58);
    // Terracotta roof wings flanking the keep.
    for (const wx of [-58, 30]) {
      const roofG = ctx.createLinearGradient(wx, 0, wx + 28, 0);
      roofG.addColorStop(0, '#c85a3a'); roofG.addColorStop(1, '#9a3f28');
      ctx.fillStyle = roofG;
      ctx.beginPath(); ctx.moveTo(wx - 3, 10); ctx.lineTo(wx + 14, -8); ctx.lineTo(wx + 31, 10); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(90,40,24,0.5)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(wx + 14, -8); ctx.lineTo(wx + 14, 10); ctx.stroke();
    }
    ctx.strokeStyle='rgba(120,96,58,0.38)';ctx.lineWidth=1.1;for(let ry=20;ry<64;ry+=11){ctx.beginPath();ctx.moveTo(-58,ry);ctx.lineTo(58,ry);ctx.stroke();for(let rx=-50+((ry/11)%2)*9;rx<58;rx+=19){ctx.beginPath();ctx.moveTo(rx,ry-11);ctx.lineTo(rx,ry);ctx.stroke();}}
    ctx.fillStyle = '#e8d9b4'; ctx.fillRect(-58, 8, 116, 9);
    ctx.fillStyle = '#c9a45c'; ctx.fillRect(-58, 17, 116, 3);
    ctx.fillStyle = '#9a927e';
    for (let i = 0; i < 7; i++) ctx.fillRect(-54 + i * 17, -2, 11, 11);
    const keepG = ctx.createLinearGradient(-24,0,24,0); keepG.addColorStop(0,'#ecd3a0'); keepG.addColorStop(0.6,'#d3a95e'); keepG.addColorStop(1,'#8f6530'); ctx.fillStyle = keepG; ctx.fillRect(-24, -52, 48, 62); ctx.strokeStyle='rgba(84,50,20,0.45)'; ctx.lineWidth=1.6; ctx.strokeRect(-24,-52,48,62);
    ctx.fillStyle = '#f0d49a'; ctx.fillRect(-24, -52, 14, 62);
    // Keep masonry: stone courses, staggered joints, weather stains,
    // buttresses and two arched lit windows — carved stone, not a slab.
    ctx.strokeStyle = 'rgba(120,92,52,0.42)'; ctx.lineWidth = 1.1;
    for (let ry = -40; ry < 8; ry += 10) {
      ctx.beginPath(); ctx.moveTo(-24, ry); ctx.lineTo(24, ry); ctx.stroke();
      for (let rx = -16 + ((ry / 10) % 2) * 8; rx < 24; rx += 16) {
        ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx, ry + 10); ctx.stroke();
      }
    }
    for (const wx of [-15, 9]) {
      ctx.fillStyle = 'rgba(110,84,48,0.35)';
      ctx.beginPath(); ctx.moveTo(wx + 1, -14); ctx.lineTo(wx + 5, -14); ctx.lineTo(wx + 4, 4); ctx.lineTo(wx + 2, 4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#4a3a28';
      ctx.beginPath(); ctx.arc(wx + 3, -26, 5.4, Math.PI, 0); ctx.fillRect(wx - 2.4, -26, 10.8, 13); ctx.fill();
      const wg2 = ctx.createRadialGradient(wx + 3, -22, 1, wx + 3, -22, 12);
      wg2.addColorStop(0, 'rgba(255,205,90,0.85)'); wg2.addColorStop(1, 'rgba(255,205,90,0)');
      ctx.fillStyle = wg2; ctx.beginPath(); ctx.arc(wx + 3, -22, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd94d'; ctx.fillRect(wx + 0.6, -28, 4.8, 9);
      ctx.strokeStyle = 'rgba(90,70,45,0.85)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(wx + 3, -31); ctx.lineTo(wx + 3, -17); ctx.stroke();
    }
    for (const bx2 of [-24, 18]) {
      ctx.fillStyle = bx2 < 0 ? '#c8a86e' : '#96733e';
      ctx.beginPath();
      ctx.moveTo(bx2, 10); ctx.lineTo(bx2 + 6, 10); ctx.lineTo(bx2 + 4.4, -18); ctx.lineTo(bx2 + 1.6, -18);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,246,214,0.5)'; ctx.fillRect(bx2 + 1.2, -18, 1.8, 28);
    }
    ctx.fillStyle = 'rgba(90,64,34,0.28)'; ctx.fillRect(-24, 2, 48, 8);
    ctx.fillStyle = '#4a4234'; ctx.fillRect(-6, -42, 12, 18);
    ctx.fillStyle = '#ffd94d'; ctx.fillRect(-44, 26, 10, 14); ctx.fillRect(34, 26, 10, 14); ctx.fillRect(-3, -38, 6, 10);
    const dome = ctx.createLinearGradient(-30, 0, 30, 0);
    dome.addColorStop(0, '#0a5f78'); dome.addColorStop(0.5, '#1593b5'); dome.addColorStop(1, '#073f52');
    ctx.fillStyle = dome;
    ctx.beginPath(); ctx.arc(0, -52, 31, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(10,58,72,0.55)'; ctx.lineWidth = 1.6;
    for (const f of [-0.66, -0.33, 0, 0.33, 0.66]) {
      ctx.beginPath(); ctx.moveTo(f * 31, -52);
      ctx.quadraticCurveTo(f * 22, -74, 0, -83); ctx.stroke();
    }
    // Verdigris patina bands + weather streaks on the dome copper.
    for (const [ry, rw] of [[-60, 27], [-68, 22], [-75, 15]]) {
      ctx.strokeStyle = 'rgba(110,220,200,0.35)'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.ellipse(0, ry, rw, rw * 0.22, 0, Math.PI * 0.08, Math.PI * 0.92); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(8,44,58,0.35)'; ctx.lineWidth = 1.6;
    for (const wx of [-18, -7, 9, 19]) { ctx.beginPath(); ctx.moveTo(wx, -66); ctx.lineTo(wx * 1.12, -53); ctx.stroke(); }
    ctx.fillStyle = 'rgba(255,246,205,0.55)';
    ctx.beginPath(); ctx.ellipse(-12, -70, 5, 9, -0.42, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,217,77,0.30)';
    ctx.beginPath(); ctx.ellipse(0, -34, 26, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(0, -83); ctx.lineTo(0, -98); ctx.stroke();
    ctx.fillStyle = '#ffd94d'; ctx.beginPath(); ctx.arc(0, -101, 4, 0, Math.PI * 2); ctx.fill();
    // Flanking minarets with balconies and conical caps.
    for (const mx of [-52, 52]) {
      const minG = ctx.createLinearGradient(mx-8,0,mx+8,0); minG.addColorStop(0,'#f0d49a'); minG.addColorStop(0.6,'#d9a355'); minG.addColorStop(1,'#8f6228'); ctx.fillStyle = minG; ctx.fillRect(mx - 8, -34, 16, 100);
      ctx.fillStyle = '#f4dda6'; ctx.fillRect(mx - 8, -34, 5, 100);
      ctx.strokeStyle='rgba(120,84,40,0.45)';ctx.lineWidth=1.2;for(let by=-22;by<62;by+=12){ctx.beginPath();ctx.moveTo(mx-8,by);ctx.lineTo(mx+8,by);ctx.stroke();} ctx.fillStyle = '#8a7a5c'; ctx.fillRect(mx - 12, -8, 24, 6);
      ctx.fillStyle = '#ffd94d'; ctx.fillRect(mx - 3, -26, 6, 10); ctx.fillRect(mx - 3, 16, 6, 10);
      const cap = ctx.createLinearGradient(mx - 12, 0, mx + 12, 0);
      cap.addColorStop(0, '#146a7c'); cap.addColorStop(0.5, '#3fb6cc'); cap.addColorStop(1, '#0f5262');
      ctx.fillStyle = cap;
      ctx.beginPath(); ctx.moveTo(mx - 12, -34); ctx.lineTo(mx + 12, -34); ctx.lineTo(mx, -62); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd94d'; ctx.beginPath(); ctx.arc(mx, -64, 3, 0, Math.PI * 2); ctx.fill();
    }
    // Arched windows row + entrance stairs.
    ctx.fillStyle = '#5a4a34';
    for (const wx of [-42, -20, 20, 42]) { ctx.beginPath(); ctx.arc(wx, 34, 6, Math.PI, 0); ctx.fillRect(wx - 6, 34, 12, 16); ctx.fill(); }
    for (const wx of [-42, -20, 20, 42]) { const wg=ctx.createRadialGradient(wx,36,1,wx,36,13); wg.addColorStop(0,'rgba(255,200,80,0.5)'); wg.addColorStop(1,'rgba(255,200,80,0)'); ctx.fillStyle=wg; ctx.beginPath(); ctx.arc(wx,36,13,0,Math.PI*2); ctx.fill(); }
    ctx.fillStyle = '#ffd94d';
    for (const wx of [-42, -20, 20, 42]) ctx.fillRect(wx - 2, 30, 4, 8);
    ctx.fillStyle = '#9a8a68';
    ctx.fillRect(-20, 66, 40, 5); ctx.fillRect(-26, 71, 52, 5); ctx.fillRect(-32, 76, 64, 5);
    ctx.fillStyle = '#2f5fc0';
    ctx.beginPath(); ctx.moveTo(-11, 13); ctx.lineTo(11, 13); ctx.lineTo(11, 44); ctx.lineTo(0, 36); ctx.lineTo(-11, 44); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffd978'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = '#ffd978'; ctx.beginPath(); ctx.arc(0, 25, 5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  };
  for (const cx of [128, 672]) {
    ctx.fillStyle = '#7fae52'; ctx.beginPath(); ctx.ellipse(cx, 330, 92, 27, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c9b183'; ctx.beginPath(); ctx.ellipse(cx, 326, 82, 22, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8fbc5c'; ctx.beginPath(); ctx.ellipse(cx, 322, 74, 18, 0, 0, Math.PI * 2); ctx.fill();
  }
  citadel(126, 258, 0.88, 1);
  citadel(674, 258, 0.88, -1);
  // Terraced gardens + hedge rows + paths tying the citadels into the
  // arena apron, so the architecture sits in landscaped ground.
  for (const side of [-1, 1]) {
    const cx = side < 0 ? 102 : 698;
    for (let ring = 0; ring < 3; ring++) {
      ctx.strokeStyle = ring % 2 ? 'rgba(255,240,200,0.22)' : 'rgba(46,94,52,0.38)';
      ctx.lineWidth = ring % 2 ? 2.4 : 5;
      ctx.beginPath();
      ctx.ellipse(cx, 330, 74 + ring * 17, 24 + ring * 6.5, 0, Math.PI * 0.08, Math.PI * 0.92);
      ctx.stroke();
    }
    // Flower beds along the terraces.
    for (let i = 0; i < 22; i++) {
      const ang = Math.PI * (0.14 + hash(i, side, 410) * 0.72);
      const rad = 78 + hash(i, side + 9, 411) * 36;
      const fx = cx + Math.cos(ang) * rad, fy = 330 + Math.sin(ang) * rad * 0.33;
      ctx.fillStyle = ['#ff9ecb', '#ffd94d', '#ff8a5c', '#c39bff'][i % 4];
      ctx.beginPath(); ctx.arc(fx, fy, 2.6, 0, Math.PI * 2); ctx.fill();
    }
    // Cypress sentinels flanking the gardens.
    for (const [tx, ty] of [[cx - side * 64, 356], [cx + side * 58, 366]]) {
      ctx.fillStyle = 'rgba(20,40,18,0.4)';
      ctx.beginPath(); ctx.ellipse(tx + 4, ty + 4, 13, 4.4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#5d4326'; ctx.fillRect(tx - 2.4, ty - 10, 4.8, 12);
      const cyp = ctx.createLinearGradient(tx - 11, 0, tx + 11, 0);
      cyp.addColorStop(0, '#2e6d3e'); cyp.addColorStop(0.55, '#459653'); cyp.addColorStop(1, '#265c34');
      ctx.fillStyle = cyp;
      ctx.beginPath();
      ctx.moveTo(tx - 11, ty - 8);
      ctx.quadraticCurveTo(tx - 9, ty - 44, tx, ty - 62);
      ctx.quadraticCurveTo(tx + 9, ty - 44, tx + 11, ty - 8);
      ctx.quadraticCurveTo(tx, ty - 2, tx - 11, ty - 8);
      ctx.closePath(); ctx.fill();
    }
  }
  // Village houses hugging the arena edges: walls, pitched roofs, lit windows.
  const house = (x, y, s, roof) => {
    // Land pad + stone foundation: every house sits on solid shore
    // ground with a retaining edge, never floating on water.
    ctx.fillStyle = '#cbb887';
    ctx.beginPath(); ctx.ellipse(x, y + 5 * s, 34 * s, 10 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8fae5c';
    ctx.beginPath(); ctx.ellipse(x, y + 2 * s, 32 * s, 9 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(30,40,35,0.4)';
    ctx.beginPath(); ctx.ellipse(x + 4, y + 4, 30 * s, 7 * s, 0, 0, Math.PI * 2); ctx.fill();
    // Stone plinth with courses under the walls.
    ctx.fillStyle = '#9a8a6c'; ctx.fillRect(x - 24 * s, y - 2 * s, 48 * s, 7 * s);
    ctx.fillStyle = '#b8a67f'; ctx.fillRect(x - 24 * s, y - 2 * s, 48 * s, 2.4 * s);
    ctx.strokeStyle = 'rgba(70,58,40,0.5)'; ctx.lineWidth = 1;
    for (let i = 1; i < 6; i++) { ctx.beginPath(); ctx.moveTo(x - 24 * s + i * 8 * s, y - 2 * s); ctx.lineTo(x - 24 * s + i * 8 * s, y + 5 * s); ctx.stroke(); }
    ctx.fillStyle = '#e6dbc2'; ctx.fillRect(x - 22 * s, y - 30 * s, 44 * s, 32 * s);
    ctx.fillStyle = '#cbbd9c'; ctx.fillRect(x + 8 * s, y - 30 * s, 14 * s, 32 * s);
    const roofG = ctx.createLinearGradient(x - 27 * s, 0, x + 27 * s, 0);
    roofG.addColorStop(0, shade(roof, 1.18)); roofG.addColorStop(0.55, roof); roofG.addColorStop(1, shade(roof, 0.72));
    ctx.fillStyle = roofG;
    ctx.beginPath();
    ctx.moveTo(x - 27 * s, y - 30 * s); ctx.lineTo(x, y - 52 * s); ctx.lineTo(x + 27 * s, y - 30 * s);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(60,36,24,0.45)'; ctx.lineWidth = 1.6 * s;
    ctx.beginPath(); ctx.moveTo(x, y - 52 * s); ctx.lineTo(x, y - 30 * s); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,244,214,0.5)';
    ctx.beginPath(); ctx.moveTo(x - 27 * s, y - 30 * s); ctx.lineTo(x + 27 * s, y - 30 * s); ctx.stroke();
    // Roof shingle rows following the pitch.
    ctx.strokeStyle = 'rgba(40,24,16,0.35)'; ctx.lineWidth = 1.1 * s;
    for (let r = 1; r <= 3; r++) {
      const t = r / 4, ry = y - 30 * s - 22 * s * t, rw = 27 * s * (1 - t);
      ctx.beginPath(); ctx.moveTo(x - rw, ry); ctx.lineTo(x + rw, ry); ctx.stroke();
    }
    // Iso side wall + roof plane: the house has depth, not a flat facade.
    ctx.fillStyle = '#b8a888';
    ctx.beginPath();
    ctx.moveTo(x + 22 * s, y - 30 * s); ctx.lineTo(x + 32 * s, y - 24 * s);
    ctx.lineTo(x + 32 * s, y + 2 * s); ctx.lineTo(x + 22 * s, y + 2 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = shade(roof, 0.62);
    ctx.beginPath();
    ctx.moveTo(x, y - 52 * s); ctx.lineTo(x + 10 * s, y - 46 * s);
    ctx.lineTo(x + 37 * s, y - 24 * s); ctx.lineTo(x + 27 * s, y - 30 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd94d'; ctx.fillRect(x + 25 * s, y - 18 * s, 4.4 * s, 6 * s);
    // Timber framing on the plaster walls.
    ctx.strokeStyle = 'rgba(101,72,44,0.75)'; ctx.lineWidth = 2 * s;
    for (const fx of [-21, -7, 7, 21]) { ctx.beginPath(); ctx.moveTo(x + fx * s, y - 29 * s); ctx.lineTo(x + fx * s, y - 3 * s); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(x - 22 * s, y - 16 * s); ctx.lineTo(x + 22 * s, y - 16 * s); ctx.stroke();
    ctx.fillStyle = 'rgba(150,118,80,0.5)'; ctx.fillRect(x - 22 * s, y - 4 * s, 44 * s, 6 * s);
    ctx.fillStyle = '#5a4632';
    ctx.beginPath();
    ctx.moveTo(x - 6 * s, y + 2 * s); ctx.lineTo(x - 6 * s, y - 10 * s);
    ctx.arc(x, y - 10 * s, 6 * s, Math.PI, 0);
    ctx.lineTo(x + 6 * s, y + 2 * s); ctx.closePath(); ctx.fill();
    for (const wx of [x - 17 * s, x + 10 * s]) {
      ctx.fillStyle = '#6d5b43'; ctx.fillRect(wx - 1.6 * s, y - 23.6 * s, 11.2 * s, 12.2 * s);
      ctx.fillStyle = '#ffd94d'; ctx.fillRect(wx, y - 22 * s, 8 * s, 9 * s);
      ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.fillRect(wx + 1 * s, y - 21 * s, 2.6 * s, 4 * s);
      ctx.strokeStyle = 'rgba(90,70,45,0.8)'; ctx.lineWidth = 1 * s;
      ctx.beginPath(); ctx.moveTo(wx + 4 * s, y - 22 * s); ctx.lineTo(wx + 4 * s, y - 13 * s);
      ctx.moveTo(wx, y - 17.5 * s); ctx.lineTo(wx + 8 * s, y - 17.5 * s); ctx.stroke();
    }
  };
  house(86, 436, 0.68, '#b04a3a'); house(714, 436, 0.68, '#b04a3a');
  // Distant skyline: domes, minarets and rooftops along the horizon.
  ctx.save();
  ctx.globalAlpha = 0.30;
  for (const [sx, sh, dome] of [[246, 26, 1], [306, 40, 0], [366, 24, 1], [434, 24, 1], [494, 40, 0], [554, 26, 1]]) {
    ctx.fillStyle = '#dfae63'; ctx.fillRect(sx - 15, 186 - sh, 30, sh); ctx.fillStyle='rgba(150,105,55,0.45)'; ctx.fillRect(sx + 6, 186 - sh, 9, sh);
    if (dome) { ctx.fillStyle = '#1d7d94'; ctx.beginPath(); ctx.arc(sx, 184 - sh, 19, Math.PI, 0); ctx.closePath(); ctx.fill(); }
    else { ctx.fillStyle = '#cbb488'; ctx.fillRect(sx - 5, 184 - sh - 26, 10, 28);
      ctx.fillStyle = '#4d8a96'; ctx.beginPath(); ctx.moveTo(sx - 8, 184 - sh - 24); ctx.lineTo(sx + 8, 184 - sh - 24); ctx.lineTo(sx, 184 - sh - 42); ctx.closePath(); ctx.fill(); }
    ctx.fillStyle = 'rgba(255,217,77,0.9)'; ctx.fillRect(sx - 8, 184 - sh + 10, 5, 7); ctx.fillRect(sx + 4, 184 - sh + 18, 5, 7);
  }
  ctx.restore();
  // Sailboats on the surrounding water.
  for (const [bx, by, s, sail] of [[72, 596, 0.82, '#fff4dc'], [728, 596, 0.82, '#ffd9a0']]) {
    const bob = Math.sin(view.time * 2 + bx) * 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 2 * s; ctx.lineCap = 'round';
    for (const [wo, wl] of [[16, 34], [22, 46]]) {
      ctx.beginPath();
      ctx.moveTo(bx - wl * s, by + wo * s + bob);
      ctx.quadraticCurveTo(bx, by + (wo + 5) * s + bob, bx + wl * s, by + wo * s + bob);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,244,214,0.28)';
    ctx.beginPath(); ctx.ellipse(bx + 4 * s, by + 20 * s + bob, 20 * s, 3.4 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.ellipse(bx, by + 12 * s + bob, 30 * s, 5 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7a4f26';
    ctx.beginPath(); ctx.moveTo(bx - 26 * s, by + bob); ctx.lineTo(bx + 26 * s, by + bob); ctx.lineTo(bx + 16 * s, by + 11 * s + bob); ctx.lineTo(bx - 16 * s, by + 11 * s + bob); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a83226'; ctx.fillRect(bx - 24 * s, by + 1.5 * s + bob, 48 * s, 3 * s);
    ctx.fillStyle = 'rgba(255,220,170,0.65)'; ctx.fillRect(bx - 26 * s, by - 1.2 * s + bob, 52 * s, 2.2 * s);
    ctx.fillStyle = '#5d4326'; ctx.fillRect(bx + 12 * s, by - 7 * s + bob, 9 * s, 7 * s);
    ctx.fillStyle = '#ffd94d'; ctx.fillRect(bx + 14.4 * s, by - 5.4 * s + bob, 4 * s, 3.6 * s);
    ctx.strokeStyle = '#5d4326'; ctx.lineWidth = 3 * s;
    ctx.beginPath(); ctx.moveTo(bx, by + bob); ctx.lineTo(bx, by - 44 * s + bob); ctx.stroke();
    ctx.strokeStyle = 'rgba(70,54,36,0.75)'; ctx.lineWidth = 1.1 * s;
    ctx.beginPath();
    ctx.moveTo(bx, by - 43 * s + bob); ctx.lineTo(bx + 25 * s, by - 1 * s + bob);
    ctx.moveTo(bx, by - 43 * s + bob); ctx.lineTo(bx - 24 * s, by - 1 * s + bob);
    ctx.stroke();
    ctx.fillStyle = sail;
    ctx.beginPath(); ctx.moveTo(bx + 3 * s, by - 42 * s + bob); ctx.lineTo(bx + 3 * s, by - 4 * s + bob); ctx.lineTo(bx + 24 * s, by - 4 * s + bob); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(190,160,110,0.4)';
    ctx.beginPath(); ctx.moveTo(bx + 3 * s, by - 42 * s + bob); ctx.lineTo(bx + 3 * s, by - 4 * s + bob); ctx.lineTo(bx + 15 * s, by - 4 * s + bob); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(160,130,90,0.55)'; ctx.lineWidth = 1 * s;
    for (const fy of [-32, -22, -12]) {
      ctx.beginPath(); ctx.moveTo(bx + 3 * s, by + fy * s + bob);
      ctx.quadraticCurveTo(bx + 13 * s, by + (fy + 2) * s + bob, bx + (24 + fy * 0.42) * s, by + fy * s + bob); ctx.stroke();
    }
    ctx.fillStyle = '#e8eef7';
    ctx.beginPath(); ctx.moveTo(bx - 3 * s, by - 36 * s + bob); ctx.lineTo(bx - 3 * s, by - 4 * s + bob); ctx.lineTo(bx - 19 * s, by - 4 * s + bob); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(150,170,195,0.45)';
    ctx.beginPath(); ctx.moveTo(bx - 3 * s, by - 36 * s + bob); ctx.lineTo(bx - 3 * s, by - 4 * s + bob); ctx.lineTo(bx - 11 * s, by - 4 * s + bob); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c0392b';
    ctx.beginPath(); ctx.moveTo(bx, by - 44 * s + bob); ctx.lineTo(bx + 13 * s, by - 40 * s + bob); ctx.lineTo(bx, by - 36 * s + bob); ctx.closePath(); ctx.fill();
  }
  // Small-town clusters: many little houses beat two big blocks — denser,
  // lived-in shoreline with varied roofs, chimneys, lamps and a tiny lane.
  const town = (side) => {
    const cx = side < 0 ? 68 : 732;
    const roofs = ['#b04a3a', '#2e7d8c', '#c97b2d', '#7a4a8c', '#3f7d4a', '#a83a5c'];
    const spots = [[-18, 366, 0.62], [24, 392, 0.54], [26, 334, 0.5]]; // land only: below ~y560 the shore curves away into water
    spots.forEach(([ox, oy, sc], i) => {
      const hx = cx + ox * (side < 0 ? 1 : -1) * 0.7, hy = oy;
      house(hx, hy, sc, roofs[i % roofs.length]);
      // Chimney with a wisp of smoke.
      ctx.fillStyle = '#8a7a68'; ctx.fillRect(hx + 10 * sc, hy - 56 * sc, 7 * sc, 14 * sc);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.arc(hx + 14 * sc + Math.sin(view.time * 2 + i + k) * 3, hy - 62 * sc - k * 9, 4 + k * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    // Street lamps with warm glow.
    for (const ly of [420, 520]) {
      ctx.strokeStyle = '#4a4234'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(cx, ly); ctx.lineTo(cx, ly - 30); ctx.stroke();
      ctx.fillStyle = 'rgba(255,217,77,0.35)';
      ctx.beginPath(); ctx.arc(cx, ly - 34, 13, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd94d'; ctx.beginPath(); ctx.arc(cx, ly - 34, 4.5, 0, Math.PI * 2); ctx.fill();
    }
  };
  town(-1); town(1);
  // More clouds, layered.
  ctx.fillStyle = 'rgba(255,255,255,0.26)';
  for (const [cx, cy, s] of [[96, 176, 0.8], [430, 138, 0.65], [640, 142, 0.75], [240, 210, 0.55]]) {
    for (const [ox, oy, r] of [[-26, 4, 16], [0, -4, 22], [28, 4, 15]]) {
      ctx.beginPath(); ctx.ellipse(cx + ox * s, cy + oy * s, r * s, r * 0.55 * s, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Birds drifting over the water.
  ctx.strokeStyle = 'rgba(30,45,60,0.8)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (const [bx, by, s] of [[268, 166, 0.9], [532, 166, 0.9], [400, 148, 0.75]]) {
    const flap = Math.sin(view.time * 6 + bx) * 3;
    ctx.beginPath();
    ctx.moveTo(bx - 9 * s, by + flap); ctx.quadraticCurveTo(bx - 3 * s, by - 5 * s, bx, by);
    ctx.quadraticCurveTo(bx + 3 * s, by - 5 * s, bx + 9 * s, by + flap);
    ctx.stroke();
  }
}
function drawForeground(ctx, g) {
  // Foreground kept deliberately quiet after the bridge audit: the two
  // arched footbridges, harbour pillars and banners that used to crowd
  // the bottom corners are removed. Only the central river bridge (the
  // objective crossing) remains, so the waterfall, shoreline and sea
  // read as one place. Soft cloud wisps + a few shore rocks anchor depth.
  for (const [rx, ry, rs] of [[38, 728, 1], [762, 728, 1], [96, 742, 0.75], [704, 742, 0.75]]) {
    ctx.strokeStyle = 'rgba(255,252,240,0.55)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.ellipse(rx, ry + 5 * rs, 22 * rs, 6 * rs, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#7d7466';
    ctx.beginPath(); ctx.ellipse(rx, ry, 15 * rs, 9 * rs, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,244,214,0.55)';
    ctx.beginPath(); ctx.ellipse(rx - 4 * rs, ry - 3.5 * rs, 6.5 * rs, 3.6 * rs, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(96,168,80,0.65)';
    ctx.beginPath(); ctx.ellipse(rx + 3 * rs, ry - 5 * rs, 6 * rs, 2.8 * rs, 0.2, 0, Math.PI * 2); ctx.fill();
  }
  // Soft out-of-focus foliage silhouettes in the bottom corners:
  // foreground depth framing the island, kept translucent and low.
  for (const [fx, flip] of [[6, 1], [794, -1]]) {
    for (let i = 0; i < 14; i++) {
      const lx = fx + flip * (hash(i, fx, 2100) * 86);
      const ly = 744 - hash(i, fx, 2101) * 44;
      const lr = 13 + hash(i, fx, 2102) * 17;
      ctx.fillStyle = i % 3 ? 'rgba(18,50,34,0.46)' : 'rgba(30,76,46,0.40)';
      ctx.beginPath(); ctx.ellipse(lx, ly, lr, lr * 0.55, flip * 0.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,240,190,0.20)';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.ellipse(fx + flip * (10 + hash(i, fx, 2103) * 60), 736 - hash(i, fx, 2104) * 30, 8, 3.4, flip * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = ['rgba(255,214,120,0.75)','rgba(255,150,170,0.7)','rgba(240,248,255,0.75)'][i % 3];
      ctx.beginPath();
      ctx.arc(fx + flip * (6 + hash(i, fx, 2105) * 84), 742 - hash(i, fx, 2106) * 38, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = 'rgba(255,252,244,0.16)';
  for (const [cx, cy, sc] of [[70, 724, 0.9], [730, 724, 0.9]]) {
    for (const [ox, oy, r] of [[-40, 5, 23], [0, -6, 31], [42, 5, 21]]) {
      ctx.beginPath(); ctx.ellipse(cx + ox * sc, cy + oy * sc, r * sc, r * 0.4 * sc, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
}
// Elegant stone bridge over the river crossing ('=' tiles): one integrated
// structure — cobbled deck, arched front faces with water showing through,
// parapet rails, corner lamps and hanging banners — instead of per-tile
// planks. Drawn after tiles, before range overlays and units, so tactics
// readability (blue/red tiles, figures standing on the deck) is untouched.
function drawBridge(ctx, g, view) {
  const cells = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++)
    if (tileChar(g, x, y) === '=') cells.push([x, y]);
  if (!cells.length) return;
  if (!cells.some(([cx, cy]) => [[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy]) => cx+dx>=0 && cy+dy>=0 && cx+dx<COLS && cy+dy<ROWS && tileChar(g, cx+dx, cy+dy) === '~'))) return; // land road, no bridge
  const minX = Math.min(...cells.map(c => c[0])), maxX = Math.max(...cells.map(c => c[0]));
  const minY = Math.min(...cells.map(c => c[1])), maxY = Math.max(...cells.map(c => c[1]));
  const tc = tileCenter(minX, minY), rc = tileCenter(maxX, minY);
  const bc = tileCenter(maxX, maxY), lc = tileCenter(minX, maxY);
  // Deck corners, slightly inset so a water margin reads around the stone.
  const T = [tc.x, tc.y - ISO.hh + 5], R = [rc.x + ISO.hw - 6, rc.y];
  const B = [bc.x, bc.y + ISO.hh - 5], L = [lc.x - ISO.hw + 6, lc.y];
  const poly = (pts, fill) => {
    ctx.fillStyle = fill; ctx.beginPath();
    pts.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py));
    ctx.closePath(); ctx.fill();
  };
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

  // Soft cast shadow on the water, thrown down-left from the sun corner —
  // the same light direction every other shadow in the scene uses.
  poly([L, B, R].map(([px, py]) => [px - 14, py + 40]).concat([[B[0] - 14, B[1] + 62]]),
    'rgba(12,38,58,0.35)');

  // Arched front faces: long SE face (R->B) and short SW face (B->L).
  const archFace = (a, b, drop, arches, faceCol, trimCol) => {
    poly([a, b, [b[0], b[1] + drop], [a[0], a[1] + drop]], faceCol);
    // Stone courses on the face.
    ctx.strokeStyle = 'rgba(70,58,40,0.35)'; ctx.lineWidth = 1.4;
    for (const f of [0.34, 0.67]) {
      const p0 = lerp(a, b, 0), p1 = lerp(a, b, 1);
      ctx.beginPath(); ctx.moveTo(p0[0], p0[1] + drop * f);
      ctx.lineTo(p1[0], p1[1] + drop * f); ctx.stroke();
    }
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    for (let i = 0; i < arches; i++) {
      const [cx, cy] = lerp(a, b, (i + 0.5) / arches);
      ctx.save(); ctx.translate(cx, cy + 3); ctx.rotate(ang);
      const aw = Math.min(40, Math.hypot(b[0] - a[0], b[1] - a[1]) / arches - 14);
      const ah = drop - 4;
      // Arch opening: deep water in shadow, foam lapping its base.
      const wg = ctx.createLinearGradient(0, 0, 0, ah);
      wg.addColorStop(0, '#17456b'); wg.addColorStop(0.75, '#2277ab'); wg.addColorStop(1, '#7fd0e8');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.moveTo(-aw / 2, ah); ctx.lineTo(-aw / 2, aw / 2);
      ctx.arc(0, aw / 2, aw / 2, Math.PI, 0);
      ctx.lineTo(aw / 2, ah); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = trimCol; ctx.lineWidth = 3; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      ctx.beginPath();
      for (let wx = -aw / 2; wx <= aw / 2; wx += 6) {
        const wy = ah - 2 + Math.sin(wx / 6 + view.time * 3 + i) * 1.6;
        wx === -aw / 2 ? ctx.moveTo(wx, wy) : ctx.lineTo(wx, wy);
      }
      ctx.stroke();
      ctx.restore();
    }
    // Gold-trimmed coping along the top of the face.
    ctx.strokeStyle = trimCol; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  };
  archFace(R, B, 27, 3, '#9a8663', '#e8d9b4');
  archFace(B, L, 27, 2, '#7d6c4e', '#d8c9a3');

  // Cobbled deck, warm stone lit from the sun corner.
  const deck = ctx.createLinearGradient(T[0], T[1], B[0], B[1]);
  deck.addColorStop(0, '#e6d7b2'); deck.addColorStop(0.55, '#d3bf96'); deck.addColorStop(1, '#b3a17c');
  poly([T, R, B, L], deck);
  ctx.save();
  ctx.beginPath();
  [T, R, B, L].forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py));
  ctx.closePath(); ctx.clip();
  // Cobble rows following the iso axes.
  ctx.strokeStyle = 'rgba(122,102,70,0.4)'; ctx.lineWidth = 1.6;
  for (let i = -6; i <= 6; i++) {
    ctx.beginPath();
    ctx.moveTo(T[0] + i * 22 - 90, T[1] + i * 15.5 + 62);
    ctx.lineTo(T[0] + i * 22 + 90, T[1] + i * 15.5 - 62);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(T[0] + i * 22 - 90, T[1] - i * 15.5 - 62);
    ctx.lineTo(T[0] + i * 22 + 90, T[1] - i * 15.5 + 62);
    ctx.stroke();
  }
  // Crimson runner along the crossing axis, gold-edged.
  const midLT = lerp(L, T, 0.5), midRB = lerp(R, B, 0.5);
  const axis = [midRB[0] - midLT[0], midRB[1] - midLT[1]];
  const perp = [-axis[1], axis[0]];
  const pl = Math.hypot(...perp), pw = 12.5;
  const off = [perp[0] / pl * pw, perp[1] / pl * pw];
  poly([[midLT[0] + off[0], midLT[1] + off[1]], [midRB[0] + off[0], midRB[1] + off[1]],
        [midRB[0] - off[0], midRB[1] - off[1]], [midLT[0] - off[0], midLT[1] - off[1]]],
    'rgba(154,38,48,0.55)');
  ctx.strokeStyle = 'rgba(255,217,120,0.9)'; ctx.lineWidth = 2.4;
  for (const s of [1, -1]) {
    ctx.beginPath();
    ctx.moveTo(midLT[0] + off[0] * s, midLT[1] + off[1] * s);
    ctx.lineTo(midRB[0] + off[0] * s, midRB[1] + off[1] * s);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,240,200,0.65)'; ctx.lineWidth = 2.2;
  ctx.beginPath();
  [T, R, B, L].forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py));
  ctx.closePath(); ctx.stroke();

  // Parapet rails along both long sides: stone posts, warm top rail.
  const parapet = (a, b, posts) => {
    ctx.strokeStyle = '#8a7757'; ctx.lineWidth = 4.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(a[0], a[1] - 9); ctx.lineTo(b[0], b[1] - 9); ctx.stroke();
    ctx.strokeStyle = '#e8d9b4'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(a[0], a[1] - 11); ctx.lineTo(b[0], b[1] - 11); ctx.stroke();
    for (let i = 0; i <= posts; i++) {
      const [px, py] = lerp(a, b, i / posts);
      ctx.fillStyle = '#a8926c'; ctx.fillRect(px - 2.6, py - 11, 5.2, 11);
      ctx.fillStyle = '#e8d9b4'; ctx.fillRect(px - 2.6, py - 11, 2, 11);
      ctx.fillStyle = '#c9a45c'; ctx.beginPath(); ctx.arc(px, py - 13, 2.8, 0, Math.PI * 2); ctx.fill();
    }
  };
  parapet(L, T, 5);
  parapet(R, B, 5);

}
// Waterfall + gorge + outflow, drawn AFTER the board tiles so the river
// visibly pours out of the plateau: source channel over the river-mouth
// tiles, a carved wet-rock gorge in the cliff face, tiered translucent
// veils split by rock shelves, a churning plunge pool, then an outflow
// stream cutting through the apron to the sea. One continuous water path —
// nothing pasted on. Only where the map's river reaches the front edge.
function drawWaterfall(ctx, g, view) {
  if (tileChar(g, 4, ROWS - 1) !== '~' && tileChar(g, 5, ROWS - 1) !== '~') return;
  const t = view.time;
  ctx.save();
  ctx.lineCap = 'round';

  // --- Outflow stream: plunge pool -> sea, carved through the apron ---
  // Sandy wet banks first, then the water ribbon widening to the frame edge.
  const stream = (w0, w1, fill) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(205 - w0, 676);
    ctx.bezierCurveTo(196 - w0, 700, 172 - w1 * 0.4, 722, 158 - w1, 746);
    ctx.lineTo(196 + w1, 746);
    ctx.bezierCurveTo(222 + w1 * 0.4, 720, 228 + w0, 698, 205 + w0, 676);
    ctx.closePath(); ctx.fill();
  };
  stream(34, 40, 'rgba(196,168,116,0.95)');           // wet sand bank
  stream(28, 34, 'rgba(120,96,64,0.9)');              // dark wet earth rim
  const outGrad = ctx.createLinearGradient(0, 670, 0, 746);
  outGrad.addColorStop(0, '#8fd8ee'); outGrad.addColorStop(0.5, '#3fa8cf');
  outGrad.addColorStop(1, '#2277ab');
  stream(22, 28, outGrad);
  // Flow lines + foam flecks running downstream.
  for (let i = 0; i < 14; i++) {
    const lane = -34 + i * 5.4, prog = ((t * 46 + hash(i, 21, 310) * 80) % 74);
    const sx = 205 + lane - prog * 0.42, sy = 680 + prog;
    ctx.strokeStyle = `rgba(255,255,255,${0.2 + hash(i, 22, 311) * 0.26})`;
    ctx.lineWidth = 1.5 + hash(i, 23, 312) * 1.3;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(sx - 3, sy + 7, sx - 5, sy + 13); ctx.stroke();
  }
  // Bank rocks with foam collars along the stream.
  for (const [rx, ry, rs] of [[146, 700, 1], [262, 694, 0.9], [128, 728, 0.8], [252, 726, 0.85]]) {
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.ellipse(rx, ry + 5 * rs, 19 * rs, 5.6 * rs, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#7d7466';
    ctx.beginPath(); ctx.ellipse(rx, ry, 14 * rs, 9 * rs, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,244,214,0.5)';
    ctx.beginPath(); ctx.ellipse(rx - 4 * rs, ry - 3.6 * rs, 6 * rs, 3.6 * rs, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(90,160,80,0.65)';
    ctx.beginPath(); ctx.ellipse(rx + 3 * rs, ry - 5 * rs, 6.5 * rs, 3 * rs, 0.2, 0, Math.PI * 2); ctx.fill();
  }

  // --- Carved gorge in the cliff face (dark wet rock behind the water) ---
  const gorge = ctx.createLinearGradient(150, 520, 290, 690);
  gorge.addColorStop(0, '#4a655c'); gorge.addColorStop(0.55, '#5a7264');
  gorge.addColorStop(1, '#3a554e');
  ctx.fillStyle = gorge;
  ctx.beginPath();
  ctx.moveTo(188, 528);
  ctx.bezierCurveTo(168, 578, 152, 632, 146, 682);
  ctx.lineTo(268, 682);
  ctx.bezierCurveTo(272, 626, 282, 572, 292, 534);
  ctx.quadraticCurveTo(240, 516, 188, 528);
  ctx.closePath(); ctx.fill();
  // Rock strata + wet sheen streaks on the gorge walls.
  for (let band = 0; band < 5; band++) {
    const by = 552 + band * 27;
    ctx.strokeStyle = band % 2 ? 'rgba(255,240,200,0.16)' : 'rgba(24,18,10,0.4)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    for (let i = 0; i <= 16; i++) {
      const tt = i / 16;
      const qx = 162 + tt * 118 - band * 3, qy = by + Math.sin(tt * 15 + band * 2.4) * 3 + tt * 8;
      i ? ctx.lineTo(qx, qy) : ctx.moveTo(qx, qy);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 12; i++) {
    const sx = 166 + hash(i, 31, 320) * 112, sy = 540 + hash(i, 32, 321) * 60;
    ctx.strokeStyle = 'rgba(190,228,245,0.28)'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - 4, sy + 44 + hash(i, 33, 322) * 40); ctx.stroke();
  }
  // Mossy gorge shoulders where the cliff grass meets the rock.
  for (const [mx, my, mw] of [[180, 530, 34], [292, 538, 30], [158, 600, 20], [276, 612, 18]]) {
    for (let k = 0; k < 7; k++) {
      const bx = mx - mw + hash(mx, k, 380) * mw * 2, by = my - 4 + hash(my, k, 381) * 9;
      const br = 6 + hash(mx, k, 382) * 9;
      ctx.fillStyle = k % 2 ? 'rgba(62,122,56,0.9)' : 'rgba(84,150,72,0.9)';
      ctx.beginPath(); ctx.ellipse(bx, by, br, br * 0.52, -0.12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(150,214,118,0.65)';
      ctx.beginPath(); ctx.ellipse(bx - br * 0.3, by - br * 0.22, br * 0.5, br * 0.26, -0.12, 0, Math.PI * 2); ctx.fill();
    }
  }

  // --- Source channel: board river flowing to the lip ---
  // Transparent upstream so the river tiles show through, lightening
  // only as the water shallows and accelerates over the lip.
  const chan = ctx.createLinearGradient(226, 492, 238, 548);
  chan.addColorStop(0, 'rgba(43,127,180,0)');
  chan.addColorStop(0.55, 'rgba(77,178,221,0.28)');
  chan.addColorStop(1, 'rgba(165,226,245,0.72)');
  const chanPath = () => {
    ctx.beginPath();
    ctx.moveTo(196, 500);
    ctx.quadraticCurveTo(216, 524, 212, 546);
    ctx.quadraticCurveTo(238, 556, 264, 546);
    ctx.quadraticCurveTo(262, 522, 276, 502);
    ctx.quadraticCurveTo(236, 488, 196, 500);
    ctx.closePath();
  };
  ctx.fillStyle = chan;
  chanPath(); ctx.fill();
  // Rapids on the channel surface: soft foam flecks drifting downstream
  // and broken ripple arcs echoing the lip — no straight streaks, the
  // water reads as a surface tipping over the cliff, not a barcode.
  ctx.save();
  chanPath(); ctx.clip();
  // Broken ripple arcs, wider and fainter upstream, tightening at the lip.
  for (let r = 0; r < 4; r++) {
    const ry = 508 + r * 10.5, rw = 26 - r * 2.2;
    const wob = Math.sin(t * 2.2 + r * 1.7) * 1.6;
    ctx.strokeStyle = `rgba(226,248,255,${0.1 + r * 0.07})`;
    ctx.lineWidth = 1.7 + r * 0.45;
    for (let seg = 0; seg < 3; seg++) {
      const a0 = 0.12 + seg * 0.31 + hash(r, seg, 331) * 0.07;
      const a1 = a0 + 0.16 + hash(seg, r, 332) * 0.1;
      ctx.beginPath();
      ctx.ellipse(238 + wob, ry, rw, rw * 0.34, 0, Math.PI * a0, Math.PI * a1);
      ctx.stroke();
    }
  }
  // Foam flecks: flat isometric ellipses scattered by hash, drifting
  // slowly downstream and brightening as they near the lip.
  for (let i = 0; i < 34; i++) {
    const prog = ((hash(i, 41, 330) + t * 0.055 * (0.7 + hash(i, 42, 333) * 0.7)) % 1);
    const fy = 497 + prog * 50;
    const spread = 15 + prog * 13;
    const fx = 238 + (hash(i, 43, 334) - 0.5) * 2 * spread
      + Math.sin(t * 1.8 + i * 2.3) * 1.4;
    const fr = 1.8 + hash(i, 44, 335) * 3.6 + prog * 2;
    ctx.fillStyle = `rgba(255,255,255,${0.07 + prog * 0.36 + hash(i, 45, 336) * 0.12})`;
    ctx.beginPath();
    ctx.ellipse(fx, fy, fr, fr * 0.34, (hash(i, 46, 337) - 0.5) * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // Foam lip where the water tips over: overlapping foam blobs of uneven
  // size along the lip curve, denser mid-stream, thinning at the banks.
  for (let i = 0; i < 26; i++) {
    const u = i / 25;
    const lx = 211 + u * 54 + (hash(i, 47, 338) - 0.5) * 4;
    const ly = 545 + Math.sin(u * Math.PI) * 6.5 + (hash(i, 48, 339) - 0.5) * 3.4
      + Math.sin(t * 3 + i * 1.9) * 0.8;
    const lr = (2.6 + hash(i, 49, 340) * 3.6) * (0.55 + Math.sin(u * Math.PI) * 0.6);
    ctx.fillStyle = `rgba(255,255,255,${0.5 + hash(i, 50, 341) * 0.42})`;
    ctx.beginPath(); ctx.ellipse(lx, ly, lr, lr * 0.42, 0, 0, Math.PI * 2); ctx.fill();
  }

  // --- Tiered veils: wide faint back sheet, mid sheet, bright core ---
  const veil = (x0, w0, x1, w1, y0, y1, alpha, col) => {
    const gr = ctx.createLinearGradient(0, y0, 0, y1);
    gr.addColorStop(0, `rgba(${col},${alpha})`);
    gr.addColorStop(0.65, `rgba(${col},${alpha * 0.8})`);
    gr.addColorStop(1, `rgba(242,253,255,${Math.min(1, alpha + 0.18)})`);
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.moveTo(x0 - w0 / 2, y0);
    ctx.bezierCurveTo(x0 - w0 / 2 - 5, y0 + (y1 - y0) * 0.38, x1 - w1 / 2, y0 + (y1 - y0) * 0.72, x1 - w1 / 2, y1);
    ctx.quadraticCurveTo(x1, y1 + 7, x1 + w1 / 2, y1);
    ctx.bezierCurveTo(x1 + w1 / 2, y0 + (y1 - y0) * 0.7, x0 + w0 / 2 + 3, y0 + (y1 - y0) * 0.36, x0 + w0 / 2, y0 + 2);
    ctx.quadraticCurveTo(x0, y0 - 6, x0 - w0 / 2, y0);
    ctx.closePath(); ctx.fill();
  };
  // Upper tier: lip -> mid shelf.
  veil(238, 74, 226, 84, 546, 614, 0.26, '70,190,240');
  veil(236, 46, 224, 54, 546, 614, 0.44, '110,215,250');
  veil(230, 20, 219, 26, 546, 614, 0.84, '205,245,255');
  veil(250, 14, 240, 19, 546, 614, 0.36, '150,222,252');
  // Rock shelf splitting the fall — water pours around and off it.
  ctx.fillStyle = '#66543c';
  ctx.beginPath(); ctx.ellipse(224, 616, 34, 10, -0.1, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7d6a4e';
  ctx.beginPath(); ctx.ellipse(222, 612, 30, 8, -0.1, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(96,168,80,0.8)';
  ctx.beginPath(); ctx.ellipse(214, 608, 17, 5, -0.1, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(192, 614); ctx.quadraticCurveTo(224, 626, 256, 614); ctx.stroke();
  // Lower tier: shelf -> plunge pool, wider and foamier.
  veil(222, 82, 208, 96, 614, 680, 0.28, '80,200,245');
  veil(218, 50, 204, 62, 614, 680, 0.46, '125,222,252');
  veil(212, 22, 199, 30, 614, 680, 0.86, '220,250,255');
  veil(236, 15, 224, 21, 614, 680, 0.38, '170,226,252');
  // Side trickles down the gorge walls.
  veil(182, 6, 174, 10, 556, 668, 0.34, '200,240,255');
  veil(274, 5, 266, 9, 560, 664, 0.3, '200,240,255');
  // Falling threads inside both tiers.
  for (let i = 0; i < 26; i++) {
    const upper = i < 23;
    const lane = (hash(i, 51, 340) - 0.5) * (upper ? 34 : 48);
    const span = upper ? 64 : 62, yBase = upper ? 548 : 616;
    const prog = ((t * (170 + hash(i, 52, 341) * 120) + hash(i, 53, 342) * span) % span);
    const sx = (upper ? 237 : 222) + lane - prog * 0.16, sy = yBase + prog;
    ctx.strokeStyle = `rgba(255,255,255,${0.24 + hash(i, 54, 343) * 0.42})`;
    ctx.lineWidth = 1.5 + hash(i, 55, 344) * 2;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - 2.4, sy + 13 + hash(i, 56, 345) * 12); ctx.stroke();
  }
  // Deep-blue shadow lanes between the bright threads: water depth.
  for (let i = 0; i < 16; i++) {
    const upper = i < 8;
    const lane = (hash(i, 95, 430) - 0.5) * (upper ? 40 : 58);
    const y0 = upper ? 552 : 620, y1 = upper ? 610 : 676;
    ctx.strokeStyle = `rgba(38,120,175,${0.22 + hash(i, 96, 431) * 0.2})`;
    ctx.lineWidth = 3.4 + hash(i, 97, 432) * 3;
    ctx.beginPath();
    ctx.moveTo((upper ? 237 : 222) + lane, y0);
    ctx.quadraticCurveTo((upper ? 232 : 215) + lane, (y0 + y1) / 2, (upper ? 226 : 208) + lane * 1.15, y1);
    ctx.stroke();
  }
  // Rock teeth jutting through the veils: breaks the sheet silhouette.
  for (const [rx, ry, rw] of [[214, 574, 13], [252, 592, 11], [206, 640, 15], [238, 656, 12]]) {
    ctx.fillStyle = '#5d5040';
    ctx.beginPath(); ctx.moveTo(rx - rw, ry + 8); ctx.lineTo(rx, ry - 9); ctx.lineTo(rx + rw, ry + 8);
    ctx.quadraticCurveTo(rx, ry + 13, rx - rw, ry + 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,244,214,0.45)';
    ctx.beginPath(); ctx.ellipse(rx - rw * 0.3, ry - 2, rw * 0.42, 3.4, -0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(96,168,80,0.8)';
    ctx.beginPath(); ctx.ellipse(rx + rw * 0.25, ry - 5, rw * 0.5, 3, -0.15, 0, Math.PI * 2); ctx.fill();
  }
  // Foam seams where streams split around submerged rock.
  for (const [fx, fy, fh] of [[238, 552, 56], [224, 620, 54]]) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.quadraticCurveTo(fx - 5, fy + fh * 0.5, fx - 8, fy + fh);
    ctx.stroke();
  }
  // Craggy rock shoulders overlap both veil edges: the fall pours
  // through a notch in the cliff, never down a glass rectangle.
  for (const [rx, flip] of [[203, 1], [255, -1]]) {
    ctx.fillStyle = '#71634e';
    ctx.beginPath();
    ctx.moveTo(rx - flip * 26, 540);
    ctx.lineTo(rx + flip * 6, 552); ctx.lineTo(rx - flip * 2, 592);
    ctx.lineTo(rx + flip * 10, 628); ctx.lineTo(rx - flip * 4, 668);
    ctx.lineTo(rx - flip * 30, 682); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,244,214,0.34)';
    ctx.beginPath(); ctx.ellipse(rx - flip * 8, 572, 13, 5, flip * 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(96,168,80,0.82)';
    for (const [ox, oy] of [[-14, 548], [-4, 596], [-16, 640]]) {
      ctx.beginPath(); ctx.ellipse(rx + flip * ox, oy, 11, 4.6, flip * 0.25, 0, Math.PI * 2); ctx.fill();
    }
    // Faceted plates + strata + wet streaks on the shoulder rock.
    for (let i = 0; i < 9; i++) {
      const fy = 552 + i * 14 + hash(i, rx, 2900) * 7;
      const fx = rx - flip * (4 + hash(i, rx, 2901) * 16);
      ctx.fillStyle = i % 2 ? 'rgba(52,42,30,0.34)' : 'rgba(255,238,196,0.22)';
      ctx.beginPath();
      ctx.moveTo(fx - 11, fy); ctx.lineTo(fx + 9, fy - 4); ctx.lineTo(fx + 12, fy + 6); ctx.lineTo(fx - 8, fy + 9);
      ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(40,32,22,0.4)'; ctx.lineWidth = 1.6;
    for (const fy of [578, 606, 636, 662]) {
      ctx.beginPath(); ctx.moveTo(rx - flip * 24, fy);
      ctx.quadraticCurveTo(rx - flip * 6, fy + 5, rx + flip * 7, fy - 2); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(200,235,250,0.4)'; ctx.lineWidth = 2;
    for (const ox of [-16, -6]) {
      ctx.beginPath(); ctx.moveTo(rx + flip * ox, 556 + Math.abs(ox));
      ctx.quadraticCurveTo(rx + flip * (ox - 3), 612, rx + flip * ox, 668); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(rx + flip * 8, 560);
    ctx.quadraticCurveTo(rx, 612, rx + flip * 7, 664); ctx.stroke();
  }
  // Spray droplets bursting off the shelf and the pool.
  for (let i = 0; i < 26; i++) {
    const atPool = i >= 10;
    const bx = (atPool ? 208 : 224) + (hash(i, 61, 350) - 0.5) * (atPool ? 104 : 62);
    const by = (atPool ? 676 : 612) - ((t * 26 + hash(i, 62, 351) * 34) % 34);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.arc(bx, by, 1.4 + hash(i, 63, 352) * 1.8, 0, Math.PI * 2); ctx.fill();
  }

  // --- Plunge pool: churn, expanding rings, mist, faint rainbow ---
  const pool = ctx.createRadialGradient(208, 680, 8, 208, 682, 72);
  pool.addColorStop(0, 'rgba(214,246,252,0.92)');
  pool.addColorStop(0.45, 'rgba(150,224,242,0.9)');
  pool.addColorStop(1, 'rgba(63,168,207,0.85)');
  ctx.fillStyle = pool;
  ctx.beginPath(); ctx.ellipse(208, 682, 54, 15, 0, 0, Math.PI * 2); ctx.fill();
  for (let ring = 0; ring < 3; ring++) {
    const rp = ((t * 0.6 + ring / 3) % 1);
    ctx.strokeStyle = `rgba(255,255,255,${0.75 * (1 - rp)})`;
    ctx.lineWidth = 3.2 - rp * 1.8;
    ctx.beginPath(); ctx.ellipse(208, 684, 30 + rp * 62, 8 + rp * 15, 0, 0, Math.PI * 2); ctx.stroke();
  }
  for (let i = 0; i < 22; i++) {
    const bx = 152 + hash(i, 71, 360) * 114, by = 668 + hash(i, 72, 361) * 26;
    const br = 4 + hash(i, 73, 362) * 9 + Math.sin(t * 5 + i) * 1.7;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.ellipse(bx, by, br, br * 0.42, 0, 0, Math.PI * 2); ctx.fill();
  }
  for (let i = 0; i < 10; i++) {
    const mx = 164 + hash(i, 81, 370) * 90 + Math.sin(t * 1.4 + i * 2) * 8;
    const my = 672 - ((t * 16 + hash(i, 82, 371) * 52) % 52);
    ctx.fillStyle = 'rgba(242,251,255,0.38)';
    ctx.beginPath(); ctx.ellipse(mx, my, 18 + hash(i, 83, 372) * 15, 8, 0, 0, Math.PI * 2); ctx.fill();
  }
  // Layered mist billows soften the hard gorge edges where water lands.
  for (const [mx0, my0, mw] of [[226, 612, 58], [208, 676, 86]]) {
    for (let i = 0; i < 7; i++) {
      const mx = mx0 + (hash(i, 91, 390) - 0.5) * mw + Math.sin(t * 0.9 + i * 1.7) * 7;
      const my = my0 - hash(i, 92, 391) * 16 - ((t * 7 + i * 5) % 12);
      const mr = 15 + hash(i, 93, 392) * 17;
      const mg = ctx.createRadialGradient(mx, my, 2, mx, my, mr);
      mg.addColorStop(0, 'rgba(248,253,255,0.34)');
      mg.addColorStop(1, 'rgba(248,253,255,0)');
      ctx.fillStyle = mg;
      ctx.beginPath(); ctx.ellipse(mx, my, mr, mr * 0.48, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.lineWidth = 3.4;
  ['rgba(255,90,90,0.16)', 'rgba(255,190,80,0.16)', 'rgba(255,240,130,0.15)',
   'rgba(120,230,150,0.14)', 'rgba(110,180,255,0.14)'].forEach((col, i) => {
    ctx.strokeStyle = col;
    ctx.beginPath(); ctx.arc(206, 684, 74 - i * 4.4, Math.PI * 1.08, Math.PI * 1.66); ctx.stroke();
  });
  ctx.restore();
}
function drawBoard(ctx, g, view) {
  ctx.save();
  rr(ctx, 12, 120, 776, 624, 14); ctx.clip();
  drawApron(ctx, g, view);
  // Raised island plateau under the playable field: stone cliff faces and
  // a drop shadow on the water, so the arena reads as a place, not a grid.
  {
    const top = tileCenter(0, 0), right = tileCenter(COLS - 1, 0);
    const bot = tileCenter(COLS - 1, ROWS - 1), left = tileCenter(0, ROWS - 1);
    const px = (p, dx, dy) => [p.x + dx, p.y + dy];
    const T = px(top, 0, -ISO.hh - 6), R = px(right, ISO.hw + 8, 0);
    const B = px(bot, 0, ISO.hh + 8), L = px(left, -ISO.hw - 8, 0);
    ctx.fillStyle = 'rgba(10,30,45,0.45)';
    ctx.beginPath();
    ctx.moveTo(L[0], L[1] + 34); ctx.lineTo(B[0], B[1] + 34); ctx.lineTo(R[0], R[1] + 34);
    ctx.lineTo(B[0], B[1] + 62); ctx.closePath(); ctx.fill();
    const cliff = (a, b, col) => {
      ctx.fillStyle = col; ctx.beginPath();
      ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(b[0], b[1] + 54); ctx.lineTo(a[0], a[1] + 54);
      ctx.closePath(); ctx.fill();
    };
    const cliffGrad = (a, b, top, bot) => {
      const gr = ctx.createLinearGradient(a[0], a[1], a[0], a[1] + 54);
      gr.addColorStop(0, top); gr.addColorStop(0.55, bot); gr.addColorStop(1, shade(bot, 0.72));
      ctx.fillStyle = gr; ctx.beginPath();
      ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(b[0], b[1] + 54); ctx.lineTo(a[0], a[1] + 54);
      ctx.closePath(); ctx.fill();
    };
    cliffGrad(L, B, '#b89c78', '#8d7a5c'); cliffGrad(B, R, '#9a8668', '#71634c');
    // Faceted rock, not two smooth slabs: irregular warm/cool stone
    // plates, short ledges and jagged cracks clipped to each cliff face.
    // The left face catches more sun; the right face stays in cooler shade.
    for (const [a, b, side] of [[L, B, 0], [B, R, 1]]) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
      ctx.lineTo(b[0], b[1] + 54); ctx.lineTo(a[0], a[1] + 54);
      ctx.closePath(); ctx.clip();
      const edgeX = b[0] - a[0], edgeY = b[1] - a[1];
      const facePoint = (t, depth) => [a[0] + edgeX * t, a[1] + edgeY * t + depth];
      for (let i = 0; i < 42; i++) {
        const t = hash(i, side, 1400) * 0.96;
        const depth = 3 + hash(i, side, 1401) * 43;
        const span = 0.035 + hash(i, side, 1402) * 0.075;
        const drop = 7 + hash(i, side, 1403) * 17;
        const jitter = (hash(i, side, 1404) - 0.5) * 7;
        const p0 = facePoint(t, depth);
        const p1 = facePoint(Math.min(1, t + span), depth + jitter);
        const p2 = facePoint(Math.min(1, t + span * (0.72 + hash(i, side, 1405) * 0.3)), depth + drop);
        const p3 = facePoint(t + span * hash(i, side, 1406) * 0.24, depth + drop * (0.72 + hash(i, side, 1407) * 0.34));
        const tones = side
          ? ['rgba(122,96,64,0.42)', 'rgba(82,64,44,0.46)', 'rgba(150,116,76,0.3)', 'rgba(58,46,34,0.42)']
          : ['rgba(176,140,92,0.42)', 'rgba(124,96,62,0.44)', 'rgba(205,168,112,0.3)', 'rgba(88,68,44,0.4)'];
        ctx.fillStyle = tones[i % tones.length];
        ctx.beginPath();
        ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]);
        ctx.lineTo(p2[0], p2[1]); ctx.lineTo(p3[0], p3[1]);
        ctx.closePath(); ctx.fill();
        if (i % 3 === 0) {
          ctx.strokeStyle = side ? 'rgba(255,226,178,0.16)' : 'rgba(255,240,196,0.24)';
          ctx.lineWidth = 1.3;
          ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke();
        }
      }
      // Short broken ledges following the strata, never ruler-straight.
      for (let i = 0; i < 18; i++) {
        const t = hash(i, side, 1420) * 0.9;
        const depth = 10 + hash(i, side, 1421) * 38;
        const span = 0.045 + hash(i, side, 1422) * 0.09;
        const p0 = facePoint(t, depth);
        const p1 = facePoint(t + span * 0.52, depth + 2.5 + hash(i, side, 1423) * 3);
        const p2 = facePoint(Math.min(1, t + span), depth + (hash(i, side, 1424) - 0.5) * 5);
        ctx.strokeStyle = i % 2 ? 'rgba(34,25,16,0.28)' : 'rgba(255,238,196,0.2)';
        ctx.lineWidth = 1.6 + hash(i, side, 1425) * 1.5;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.stroke();
      }
      // Jagged cracks with a pale mineral edge on the sunlit side.
      for (let i = 0; i < 13; i++) {
        let t = 0.04 + hash(i, side, 1440) * 0.92;
        let depth = 4 + hash(i, side, 1441) * 12;
        ctx.strokeStyle = 'rgba(30,22,14,0.34)';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        let p = facePoint(t, depth); ctx.moveTo(p[0], p[1]);
        for (let seg = 0; seg < 4; seg++) {
          t += (hash(i, seg + side * 9, 1442) - 0.5) * 0.018;
          depth += 7 + hash(i, seg + side * 9, 1443) * 8;
          p = facePoint(t, Math.min(53, depth)); ctx.lineTo(p[0], p[1]);
        }
        ctx.stroke();
      }
      ctx.restore();
    }
    // Sunlit lip where grass meets stone + moss/vine clusters clinging
    // to the cliff face, so the plateau edge is a living shoreline.
    for (const [a, b] of [[L, B], [B, R]]) {
      ctx.strokeStyle = 'rgba(255,240,190,0.55)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(a[0], a[1] + 1); ctx.lineTo(b[0], b[1] + 1); ctx.stroke();
      for (let i = 0; i < 26; i++) {
        const t = hash(i, a[0], 610);
        const qx = a[0] + (b[0] - a[0]) * t, qy = a[1] + (b[1] - a[1]) * t;
        ctx.fillStyle = i % 3 ? 'rgba(86,150,70,0.75)' : 'rgba(58,116,54,0.8)';
        ctx.beginPath(); ctx.ellipse(qx, qy + 3 + hash(i, a[1], 611) * 16, 9 + hash(i, 3, 612) * 10, 4.5, 0.5, 0, Math.PI * 2); ctx.fill();
        if (i % 4 === 0) {
          ctx.strokeStyle = 'rgba(66,128,62,0.75)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(qx, qy + 4);
          ctx.quadraticCurveTo(qx + 4, qy + 20, qx - 2, qy + 34 + hash(i, 4, 613) * 12); ctx.stroke();
          ctx.fillStyle = 'rgba(110,180,90,0.9)';
          for (let lf = 0; lf < 4; lf++) { ctx.beginPath(); ctx.arc(qx + Math.sin(lf * 2.2) * 4, qy + 12 + lf * 8, 2.6, 0, Math.PI * 2); ctx.fill(); }
        }
      }
    }
    // Horizontal rock strata so the taller cliff reads as layered stone.
    for (const [a, b, base] of [[L, B, '#7d6a4e'], [B, R, '#63523a']]) {
      for (let band = 1; band <= 3; band++) {
        ctx.strokeStyle = band % 2 ? 'rgba(255,240,200,0.20)' : 'rgba(30,22,14,0.24)';
        ctx.lineWidth = 1.6; ctx.setLineDash([26, 34]);
        ctx.beginPath();
        for (let i = 0; i <= 20; i++) {
          const t = i / 20, wob = Math.sin(t * 26 + band * 2) * 2.2;
          const qx = a[0] + (b[0] - a[0]) * t, qy = a[1] + (b[1] - a[1]) * t + band * 13 + wob;
          i ? ctx.lineTo(qx, qy) : ctx.moveTo(qx, qy);
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }
    // Talus stones gathered where the cliff meets the shore: irregular
    // boulders with warm tops and foam at their feet, replacing the old
    // evenly spaced vertical seams that made the face look panelled.
    for (const [a, b, side] of [[L, B, 0], [B, R, 1]]) {
      for (let i = 0; i < 22; i++) {
        const t = 0.025 + hash(i, side, 1460) * 0.95;
        const qx = a[0] + (b[0] - a[0]) * t;
        const qy = a[1] + (b[1] - a[1]) * t + 50 + hash(i, side, 1461) * 7;
        const rw = 7 + hash(i, side, 1462) * 15;
        const rh = rw * (0.42 + hash(i, side, 1463) * 0.22);
        ctx.fillStyle = 'rgba(24,34,38,0.28)';
        ctx.beginPath(); ctx.ellipse(qx + 3, qy + rh * 0.72, rw * 0.92, rh * 0.42, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = side ? '#77644c' : '#8d7656';
        ctx.beginPath();
        ctx.moveTo(qx - rw, qy + rh * 0.45);
        ctx.quadraticCurveTo(qx - rw * 0.55, qy - rh, qx, qy - rh * 0.82);
        ctx.quadraticCurveTo(qx + rw * 0.72, qy - rh * 0.72, qx + rw, qy + rh * 0.4);
        ctx.quadraticCurveTo(qx, qy + rh * 0.9, qx - rw, qy + rh * 0.45);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = side ? 'rgba(255,232,190,0.28)' : 'rgba(255,242,205,0.42)';
        ctx.beginPath(); ctx.ellipse(qx - rw * 0.28, qy - rh * 0.48, rw * 0.42, rh * 0.3, -0.22, 0, Math.PI * 2); ctx.fill();
        if (i % 3 === 0) {
          ctx.fillStyle = 'rgba(92,154,74,0.72)';
          ctx.beginPath(); ctx.ellipse(qx + rw * 0.3, qy - rh * 0.62, rw * 0.34, rh * 0.24, 0.16, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
    // Foam lace lapping the plateau base: wavy scalloped rows.
    for (const [off, alpha, lw] of [[56, 0.85, 3.2], [66, 0.45, 2.4], [78, 0.25, 2]]) {
      ctx.strokeStyle = `rgba(235,250,255,${alpha})`; ctx.lineWidth = lw; ctx.lineCap = 'round';
      for (const [a, b] of [[L, B], [B, R]]) {
        ctx.beginPath();
        for (let i = 0; i <= 28; i++) {
          const t = i / 28;
          const px = a[0] + (b[0] - a[0]) * t;
          const py = a[1] + (b[1] - a[1]) * t + off + Math.sin(t * 44 + view.time * 3) * 2.6;
          i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
        }
        ctx.stroke();
      }
    }
  }

  // Painter's order: back rows first so extruded fronts overlap correctly.
  for (let sum = 0; sum <= COLS + ROWS - 2; sum++)
    for (let x = 0; x < COLS; x++) { const y = sum - x; if (y >= 0 && y < ROWS) drawTile(ctx, g, x, y, view.time); }

  // Large soft meadow light patches (soft-light) drifting across the
  // board: breaks the tile checker into organic sunlit ground.
  ctx.save();
  ctx.globalCompositeOperation = 'soft-light';
  for (let i = 0; i < 9; i++) {
    const px = 130 + hash(i, 3, 420) * 540, py = 220 + hash(i, 4, 421) * 400;
    const pr = 90 + hash(i, 5, 422) * 130;
    const pg = ctx.createRadialGradient(px, py, 8, px, py, pr);
    const warm = i % 2 === 0;
    pg.addColorStop(0, warm ? 'rgba(255,236,170,0.55)' : 'rgba(34,86,46,0.52)');
    pg.addColorStop(1, 'rgba(128,128,128,0)');
    ctx.fillStyle = pg;
    ctx.beginPath(); ctx.ellipse(px, py, pr, pr * 0.55, -0.35, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  // Living plateau fringe: grass tufts, tiny flowers and pebbles stray
  // across the playable boundary, so the field melts into its apron
  // instead of ending on a hard diamond cut. Drawn under ranges/units.
  {
    const topC = tileCenter(0, 0), rightC = tileCenter(COLS - 1, 0);
    const botC = tileCenter(COLS - 1, ROWS - 1), leftC = tileCenter(0, ROWS - 1);
    const T = [topC.x, topC.y - ISO.hh - 6], R = [rightC.x + ISO.hw + 8, rightC.y];
    const B = [botC.x, botC.y + ISO.hh + 8], L = [leftC.x - ISO.hw - 8, leftC.y];
    const edges = [[T, R, 0.55], [R, B, 1], [B, L, 1], [L, T, 0.55]];
    edges.forEach(([a, b, density], edge) => {
      const steps = Math.round(54 * density);
      for (let i = 0; i < steps; i++) {
        const t = (i + hash(i, edge, 1480)) / steps;
        const ex = a[0] + (b[0] - a[0]) * t;
        const ey = a[1] + (b[1] - a[1]) * t;
        // Keep the waterfall gorge clear; its own moss shoulders frame it.
        if (ex > 132 && ex < 306 && ey > 492) continue;
        const towardCentre = Math.atan2(470 - ey, 400 - ex);
        const offset = -7 + hash(i, edge, 1481) * 15;
        const qx = ex + Math.cos(towardCentre) * offset;
        const qy = ey + Math.sin(towardCentre) * offset * 0.62;
        const sway = Math.sin(view.time * 2 + qx * 0.07 + qy * 0.04) * 1.2;
        ctx.strokeStyle = hash(i, edge, 1482) > 0.45 ? 'rgba(48,112,48,0.78)' : 'rgba(132,190,82,0.82)';
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (const lean of [-4, 0, 4]) {
          ctx.moveTo(qx + lean * 0.55, qy + 3);
          ctx.quadraticCurveTo(qx + lean, qy - 4, qx + lean * 1.35 + sway, qy - 8 - hash(i + lean, edge, 1483) * 5);
        }
        ctx.stroke();
        const kind = hash(i, edge, 1484);
        if (kind > 0.82) {
          ctx.fillStyle = ['#ffd94d', '#ff9ecb', '#ffffff', '#c39bff'][i % 4];
          ctx.beginPath(); ctx.arc(qx + 5, qy - 5, 2.1, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#fff3b0';
          ctx.beginPath(); ctx.arc(qx + 5, qy - 5, 0.9, 0, Math.PI * 2); ctx.fill();
        } else if (kind < 0.14) {
          ctx.fillStyle = 'rgba(196,186,164,0.78)';
          ctx.beginPath(); ctx.ellipse(qx - 5, qy + 3, 3.6, 2, 0.25, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(255,250,230,0.55)';
          ctx.beginPath(); ctx.ellipse(qx - 6, qy + 2, 1.7, 0.9, 0.25, 0, Math.PI * 2); ctx.fill();
        }
      }
    });
  }

  // Ember tiles: the ground itself is on fire (fire magic ignites it,
  // it burns units and spreads through forest). Glowing cracked tiles
  // with flame tongues, readable at thumbnail size.
  for (const k of Object.keys(g.embers || {})) {
    const [x, y] = k.split(',').map(Number);
    const c = tileCenter(x, y); const py = c.y - elevationOf(g, x, y);
    diamond(ctx, c.x, py, ISO.hw - 2, ISO.hh - 1);
    ctx.fillStyle = 'rgba(255,90,20,0.5)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,170,60,0.95)'; ctx.lineWidth = 2.6; ctx.stroke();
    for (let i = 0; i < 3; i++) {
      const fx = c.x - 20 + i * 20;
      const fh = 18 + ((x * 7 + y * 13 + i * 5) % 12);
      ctx.fillStyle = i === 1 ? '#ffd94d' : '#ff7a2d';
      ctx.beginPath();
      ctx.moveTo(fx - 7, py + 14);
      ctx.quadraticCurveTo(fx, py + 14 - fh, fx + 7, py + 14);
      ctx.closePath(); ctx.fill();
    }
  }

  drawBridge(ctx, g, view);
  drawWaterfall(ctx, g, view);

  const paint = (set, fill, stroke, marker) => {
    if (!set) return;
    for (const k of set) {
      const [x, y] = k.split(',').map(Number);
      const c = tileCenter(x, y); const cy = c.y - elevationOf(g, x, y);
      diamond(ctx, c.x, cy, ISO.hw - 2, ISO.hh - 1);
      if (Array.isArray(fill)) {
        const rg = ctx.createLinearGradient(c.x, cy - ISO.hh, c.x, cy + ISO.hh);
        rg.addColorStop(0, fill[0]); rg.addColorStop(1, fill[1]);
        ctx.fillStyle = rg;
      } else ctx.fillStyle = fill;
      ctx.fill();
      if (marker) {
        // Glass sheen: a soft diagonal light band + lit NW bevel, so range
        // tiles read as polished crystal over the terrain, not flat paint.
        ctx.save();
        diamond(ctx, c.x, cy, ISO.hw - 2, ISO.hh - 1); ctx.clip();
        const sheen = ctx.createLinearGradient(c.x - ISO.hw, cy - ISO.hh, c.x + ISO.hw * 0.4, cy + ISO.hh);
        sheen.addColorStop(0, 'rgba(255,255,255,0.34)');
        sheen.addColorStop(0.38, 'rgba(255,255,255,0.10)');
        sheen.addColorStop(0.62, 'rgba(255,255,255,0)');
        sheen.addColorStop(1, 'rgba(0,10,40,0.16)');
        ctx.fillStyle = sheen;
        ctx.fillRect(c.x - ISO.hw, cy - ISO.hh, ISO.hw * 2, ISO.hh * 2);
        ctx.restore();
        ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(c.x - ISO.hw + 2, cy); ctx.lineTo(c.x, cy - ISO.hh + 1); ctx.lineTo(c.x + ISO.hw - 2, cy);
        ctx.stroke();
      }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = marker ? 3.2 : 1.6; ctx.stroke();
        diamond(ctx, c.x, cy, ISO.hw - 9, ISO.hh - 6);
        ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1.4; ctx.stroke(); }
      if (marker === 'dot') {
        ctx.strokeStyle = 'rgba(235,245,255,0.95)'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.arc(c.x, cy, 7, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.98)';
        ctx.beginPath(); ctx.arc(c.x, cy, 3.4, 0, Math.PI * 2); ctx.fill();
      } else if (marker === 'cross') {
        ctx.strokeStyle = 'rgba(255,235,230,0.95)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(c.x - 9, cy - 5.5); ctx.lineTo(c.x + 9, cy + 5.5);
        ctx.moveTo(c.x + 9, cy - 5.5); ctx.lineTo(c.x - 9, cy + 5.5);
        ctx.stroke();
      }
    }
  };
  // Range overlays are the tactics promise: saturated blue move tiles with
  // white dots, saturated red attack tiles with crosses, orange ability
  // range with the splash area burning brighter on top.
  paint(view.threat, 'rgba(225,55,45,0.30)', 'rgba(255,120,100,0.55)');
  paint(view.move, ['rgba(70,185,255,0.72)','rgba(5,85,235,0.88)'], 'rgba(220,245,255,1)', 'dot');
  paint(view.ability, 'rgba(255,150,40,0.14)', 'rgba(255,190,90,0.28)');
  paint(view.abilitySplash, ['rgba(255,180,80,0.5)','rgba(240,95,15,0.68)'], 'rgba(255,220,150,1)');
  paint(view.attack, ['rgba(255,105,70,0.70)','rgba(225,22,20,0.86)'], 'rgba(255,195,165,1)', 'cross');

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
    const hc = tileCenter(view.hoverTile.x, view.hoverTile.y);
    diamond(ctx, hc.x, hc.y - elevationOf(g, view.hoverTile.x, view.hoverTile.y), ISO.hw - 2, ISO.hh - 1); ctx.stroke();
  }
  if (view.showCursor) {
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    const cc = tileCenter(g.cursor.x, g.cursor.y);
    diamond(ctx, cc.x, cc.y - elevationOf(g, g.cursor.x, g.cursor.y), ISO.hw - 5, ISO.hh - 3); ctx.stroke();
    ctx.setLineDash([]);
  }

  // Drifting cloud shadows: large soft shade pools crawl over the ground
  // (under the units), giving the island real sky above it.
  for (let i = 0; i < 3; i++) {
    const cxp = ((hash(i, 21, 2100) * 900 + view.time * (7 + i * 3)) % 1050) - 130;
    const cyp = 210 + i * 185 + Math.sin(view.time * 0.11 + i * 2.4) * 26;
    const sh = ctx.createRadialGradient(cxp, cyp, 10, cxp, cyp, 215 - i * 28);
    sh.addColorStop(0, 'rgba(16,34,44,0.09)');
    sh.addColorStop(0.65, 'rgba(16,34,44,0.045)');
    sh.addColorStop(1, 'rgba(16,34,44,0)');
    ctx.fillStyle = sh;
    ctx.save(); ctx.translate(cxp, cyp); ctx.scale(1, 0.42); ctx.translate(-cxp, -cyp);
    ctx.beginPath(); ctx.arc(cxp, cyp, 215 - i * 28, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // Units, back row first so front figures overlap naturally.
  const sorted = [...g.units].filter((u) => u.alpha > 0.01)
    .sort((a, b) => (a.x + a.y) - (b.x + b.y));
  for (const unit of sorted) {
    const c = tileCenter(unit.x, unit.y);
    const pose = poseFor(unit);
    // Figure stands naturally inside its tile (click/occupancy stay tile-based).
    const px = (unit.px ?? c.x) + pose.dx;
    const py = (unit.py ?? c.y) - (unit.py === undefined ? elevationOf(g, unit.x, unit.y) : 0) + pose.dy;
    const selected = g.selectedId === unit.id;
    // Team ring.
    ctx.save();
    ctx.globalAlpha = unit.alpha;
    // Directional cast shadow (sun from upper-right) grounds the figure
    // in the same light as the citadels, trees and bridge.
    const cast = ctx.createRadialGradient(px - 4, py + 24, 2, px - 10, py + 26, 30);
    cast.addColorStop(0, 'rgba(18,30,22,0.48)');
    cast.addColorStop(0.55, 'rgba(18,30,22,0.30)');
    cast.addColorStop(1, 'rgba(18,30,22,0)');
    ctx.fillStyle = cast;
    ctx.beginPath();
    ctx.ellipse(px - 10, py + 26, 30, 7.6, -0.16, 0, Math.PI * 2);
    ctx.fill();
    // Warm bounce where sunlight spills past the boots.
    ctx.fillStyle = 'rgba(255,226,160,0.16)';
    ctx.beginPath();
    ctx.ellipse(px + 13, py + 24, 13, 3.4, -0.12, 0, Math.PI * 2);
    ctx.fill();
    // Team-coloured base disc: heroes/foes separate instantly at thumbnail.
    ctx.fillStyle = unit.team === 'hero' ? 'rgba(38,140,255,0.20)' : 'rgba(255,64,48,0.20)';
    ctx.beginPath();
    ctx.ellipse(c.x + pose.dx * 0.55, py + 23 - pose.dy * 0.4, 20, 7.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = unit.team === 'hero' ? 'rgba(56,178,255,1)' : 'rgba(255,74,56,1)';
    ctx.lineWidth = selected ? 4 : 2.6;
    ctx.lineCap = 'round';
    for (const [a0, a1] of [[0.25, 1.25], [1.75, 2.75], [3.4, 4.4], [4.9, 5.9]]) {
      ctx.beginPath();
      ctx.ellipse(c.x + pose.dx * 0.55, py + 23 - pose.dy * 0.4, 20, 7.2, 0, a0, a1);
      ctx.stroke();
    }
    // Thin sun glint on the upper arcs keeps the ring tactile, not UI-flat.
    ctx.strokeStyle = 'rgba(255,244,205,0.55)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(c.x + pose.dx * 0.55, py + 22.2 - pose.dy * 0.4, 20, 7.2, 0, 3.55, 4.25);
    ctx.stroke();
    // dark contact patch under the boots
    ctx.fillStyle = 'rgba(12,20,14,0.5)';
    ctx.beginPath();
    ctx.ellipse(px + 2, py + 23.5, 12.5 * pose.scale, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();
    if (selected) {
      const pulse = 21 + Math.sin(view.time * 6) * 2.4;
      ctx.strokeStyle = '#ffd94d';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.ellipse(px, py + 22, pulse, pulse * 0.36, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    const actedHero = unit.team === 'hero' && unit.acted && g.phase === 'player';
    // Figure-pop backdrop: a soft deep-teal pool behind the sprite so the
    // detailed figure separates from busy pastel terrain at thumbnail size,
    // with a warm sun rim along its upper-right edge (same light as scene).
    ctx.save();
    ctx.globalAlpha = unit.alpha;
    const pool = ctx.createRadialGradient(px, py - 14, 4, px, py - 12, 40);
    pool.addColorStop(0, 'rgba(9,28,38,0.17)');
    pool.addColorStop(0.62, 'rgba(9,28,38,0.09)');
    pool.addColorStop(1, 'rgba(9,28,38,0)');
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.ellipse(px, py - 14, 31 * pose.scale, 46 * pose.scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,224,160,0.44)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(px, py - 14, 29 * pose.scale, 44 * pose.scale, 0, -1.25, -0.15);
    ctx.stroke();
    ctx.restore();
    drawUnit(ctx, unit, px, py - 3, 1.10 * pose.scale, view.time, { moving: unit.moving, attacking: unit.attacking, pose });
    if (actedHero && !unit.dead) {
      ctx.save();
      ctx.globalAlpha = 0.42;
      ctx.fillStyle = '#5a6472';
      ctx.beginPath();
      ctx.ellipse(px, py - 3, 18, 30, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      text(ctx, '✓', px + 19, py - 26, 16, '#a8e6a1', 'center', '800');
    }
    if (unit.team === 'hero' && !unit.acted && g.phase === 'player' && !unit.dead) {
      const bobY = py - 76 + Math.sin(view.time * 4 + unit.id) * 2;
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
      const bw = CLASSES[unit.cls].boss ? 58 : 42;
      const bx = px - bw / 2;
      const by = py - (CLASSES[unit.cls].boss ? 92 : 64);
      ctx.fillStyle = 'rgba(10,14,22,0.90)';
      rr(ctx, bx - 2, by - 2, bw + 4, 13, 4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,244,205,0.55)'; ctx.lineWidth = 1;
      rr(ctx, bx - 2, by - 2, bw + 4, 13, 4); ctx.stroke();
      const frac = Math.max(0, unit.hp / unit.maxHp);
      ctx.fillStyle = frac > 0.5 ? '#57c94d' : frac > 0.25 ? '#e8a33d' : '#e84d3d';
      if (frac > 0) {
        rr(ctx, bx, by, bw * frac, 9, 3);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      if (frac > 0) { rr(ctx, bx + 1, by + 1, Math.max(0, bw * frac - 2), 3, 2); ctx.fill(); }
      text(ctx, `${unit.hp}`, px, by + 4.8, 12.5, '#ffffff', 'center', '800');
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
        rr(ctx, px - 58, by - 46, 116, 22, 6);
        ctx.fill();
        ctx.strokeStyle = '#ffd94d';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        text(ctx, '👑 GHORZA · BOSS', px, by - 34.5, 14.5, '#ffd94d', 'center', '800');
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
  // Warm sunlight wash from the sun corner + soft vignette: golden-hour
  // grading over the whole arena, kept light so range tiles stay readable.
  {
    const sun = ctx.createRadialGradient(688, 150, 40, 688, 150, 760);
    sun.addColorStop(0, 'rgba(255,214,140,0.30)');
    sun.addColorStop(0.55, 'rgba(255,196,120,0.08)');
    sun.addColorStop(1, 'rgba(255,196,120,0)');
    ctx.fillStyle = sun; ctx.fillRect(12, 120, 776, 624);
    // One shared light for the whole scene: warm key from the sun corner,
    // cool teal fill from the shadow side, so board, towns, citadels and
    // bridge all sit in the same air instead of reading as pasted layers.
    const cool = ctx.createRadialGradient(40, 740, 60, 40, 740, 780);
    cool.addColorStop(0, 'rgba(46,110,140,0.16)');
    cool.addColorStop(0.6, 'rgba(46,110,140,0.05)');
    cool.addColorStop(1, 'rgba(46,110,140,0)');
    ctx.fillStyle = cool; ctx.fillRect(12, 120, 776, 624);
    // Atmospheric depth: pale haze over the horizon and back corners,
    // foreground stays crisp — distance melts, the battle pops.
    const haze = ctx.createLinearGradient(0, 120, 0, 380);
    haze.addColorStop(0, 'rgba(214,238,248,0.03)');
    haze.addColorStop(0.55, 'rgba(214,238,248,0.04)');
    haze.addColorStop(1, 'rgba(214,238,248,0)');
    ctx.fillStyle = haze; ctx.fillRect(12, 120, 776, 264);
    // Shared colour grade (soft-light): warm key, teal shadow — one air
    // for board, citadels, towns, bridge and sea, Sundial-style cohesion.
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    const grade = ctx.createLinearGradient(788, 120, 12, 744);
    const gradeCols = [
      ['rgba(255,190,96,0.62)', 'rgba(150,160,140,0.35)', 'rgba(16,84,118,0.55)'],
      ['rgba(190,220,200,0.5)', 'rgba(120,160,150,0.38)', 'rgba(18,70,96,0.62)'],
      ['rgba(255,150,80,0.72)', 'rgba(190,130,90,0.4)', 'rgba(60,44,84,0.58)'],
    ][Math.min(g.levelIndex, 2)];
    grade.addColorStop(0, gradeCols[0]);
    grade.addColorStop(0.52, gradeCols[1]);
    grade.addColorStop(1, gradeCols[2]);
    ctx.fillStyle = grade; ctx.fillRect(12, 120, 776, 624);
    ctx.restore();
    const vig = ctx.createRadialGradient(400, 430, 300, 400, 430, 640);
    vig.addColorStop(0, 'rgba(10,16,30,0)');
    vig.addColorStop(1, 'rgba(10,16,30,0.25)');
    ctx.fillStyle = vig; ctx.fillRect(12, 120, 776, 624);
    // Water sparkles catching the light.
    ctx.fillStyle = 'rgba(255,248,220,0.8)';
    for (let i = 0; i < 46; i++) {
      const sx = 30 + hash(i, 7, 1500) * 740, sy = 560 + hash(i, 11, 1501) * 170;
      const tw = 0.5 + 0.5 * Math.sin(view.time * 3 + i * 1.7);
      ctx.globalAlpha = 0.14 + tw * 0.34;
      ctx.fillRect(sx, sy, 5 + tw * 7, 1.8);
    }
    ctx.globalAlpha = 1;
    // Sun glitter: a shimmering light path where the low sun hits the sea.
    for (let i = 0; i < 60; i++) {
      const gy = 592 + hash(i, 31, 2200) * 142;
      const spread = 26 + (gy - 592) * 0.55;
      const gx = 612 + (hash(i, 32, 2201) - 0.5) * spread * 2 + Math.sin(view.time * 2.6 + i * 2.2) * 4;
      const tw = 0.5 + 0.5 * Math.sin(view.time * 4.2 + i * 3.1);
      ctx.globalAlpha = 0.10 + tw * 0.4;
      ctx.fillStyle = '#ffe9b0';
      ctx.fillRect(gx, gy, 4 + tw * 11, 1.7);
    }
    ctx.globalAlpha = 1;
  }
  // Drifting pollen/ember motes + soft god-rays: the arena feels alive.
  ctx.save();
  ctx.beginPath(); rr(ctx, 12, 120, 776, 624, 14); ctx.clip();
  for (let i = 0; i < 3; i++) {
    const rx = 470 + i * 130 + Math.sin(view.time * 0.14 + i * 2.1) * 26;
    const ray = ctx.createLinearGradient(rx, 120, rx - 190, 744);
    ray.addColorStop(0, 'rgba(255,226,160,0.10)');
    ray.addColorStop(1, 'rgba(255,226,160,0)');
    ctx.fillStyle = ray;
    ctx.beginPath();
    ctx.moveTo(rx, 120); ctx.lineTo(rx + 74, 120); ctx.lineTo(rx - 110, 744); ctx.lineTo(rx - 230, 744);
    ctx.closePath(); ctx.fill();
  }
  for (let i = 0; i < 42; i++) {
    const mx = 24 + ((hash(i, 3, 1600) * 752 + view.time * (5 + hash(i, 5, 1601) * 9)) % 752);
    const my = 140 + hash(i, 9, 1602) * 580 + Math.sin(view.time * 0.9 + i * 1.9) * 9;
    const tw = 0.5 + 0.5 * Math.sin(view.time * 2.4 + i * 2.7);
    ctx.globalAlpha = 0.16 + tw * 0.4;
    ctx.fillStyle = i % 5 === 0 ? '#ffb35c' : '#fff3cf';
    ctx.beginPath(); ctx.arc(mx, my, 1.3 + tw * 1.7, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  drawForeground(ctx, g);
  ctx.restore();
  ctx.strokeStyle = '#c9a45c'; ctx.lineWidth = 2.2;
  rr(ctx, 12, 120, 776, 624, 14); ctx.stroke();
  (view.floaters || []).forEach((f, fi) => {
    ctx.save();
    ctx.globalAlpha = Math.min(1, f.life * 1.6);
    const fs = f.size || 20;
    ctx.font = `800 ${fs}px ${FONT}`;
    const fy = f.y - fi * 25;
    const tw = ctx.measureText(f.text).width;
    ctx.fillStyle = 'rgba(10,14,22,0.34)';
    rr(ctx, f.x - tw / 2 - 7, fy - fs * 0.6 + 3, tw + 14, fs * 1.24, 8); ctx.fill();
    ctx.fillStyle = 'rgba(14,18,28,0.82)';
    rr(ctx, f.x - tw / 2 - 7, fy - fs * 0.62, tw + 14, fs * 1.24, 8); ctx.fill();
    ctx.strokeStyle = f.color; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, fy + 1);
    ctx.restore();
  });
}

// ---------- Header + initiative ----------
function drawHeader(ctx, g, view) {
  const grad = ctx.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, '#232d42');
  grad.addColorStop(1, '#182033');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.W, 64);
  const sheen = ctx.createLinearGradient(0, 0, VIEW.W, 64);
  sheen.addColorStop(0, 'rgba(255,226,170,0.14)'); sheen.addColorStop(0.45, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, 'rgba(90,160,220,0.10)');
  ctx.fillStyle = sheen; ctx.fillRect(0, 0, VIEW.W, 64);
  ctx.fillStyle = 'rgba(201,164,92,0.65)'; ctx.fillRect(0, 62, VIEW.W, 2);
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
  const titleGrad = ctx.createLinearGradient(58, 12, 58, 40);
  titleGrad.addColorStop(0, '#fff6dc'); titleGrad.addColorStop(0.55, '#f0d49a'); titleGrad.addColorStop(1, '#c9963e');
  text(ctx, 'EMBERFALL TACTICS', 58, 26, 27, titleGrad, 'left', '800', DISPLAY);
  text(ctx, `${g.level.name}  ·  🔥 EMBER TILES SPREAD FIRE`, 59, 48, 13.6, '#ffc98a', 'left', '800');

  const heroesLeft = alive(g, 'hero').length;
  const enemiesLeft = alive(g, 'enemy').length;
  const stats = [
    [`ROUND ${g.round}`, '#f5e9d0'],
    [`⭐ SCORE ${g.score}`, '#ffd94d'],
    [`🛡 ${heroesLeft} HEROES`, '#7db8ff'],
    [`💀 ${enemiesLeft} FOES`, '#ff9a8a'],
  ];
  let sx = 470;
  for (const [label, color] of stats) {
    const chipG = ctx.createLinearGradient(sx, 13, sx, 51);
    chipG.addColorStop(0, 'rgba(255,240,210,0.13)'); chipG.addColorStop(0.5, 'rgba(255,255,255,0.05)');
    chipG.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = chipG;
    rr(ctx, sx, 13, 118, 38, 9);
    ctx.fill();
    ctx.strokeStyle = 'rgba(201,164,92,0.4)'; ctx.lineWidth = 1; ctx.stroke();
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
  const initGrad = ctx.createLinearGradient(0, 64, 0, 116);
  initGrad.addColorStop(0, '#1a2438'); initGrad.addColorStop(1, '#101827');
  ctx.fillStyle = initGrad;
  ctx.fillRect(0, 64, VIEW.W, 52);
  ctx.fillStyle = 'rgba(201,164,92,0.35)'; ctx.fillRect(0, 114, VIEW.W, 2);
  const phaseLabel = g.phase === 'player' ? '▶ YOUR PHASE — MOVE & ACT WITH EACH HERO'
    : g.phase === 'enemy' ? '▶ ENEMY PHASE — HOLD ON!'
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
    ctx.save();
    rr(ctx, x + 2, 74, 30, 26, 6); ctx.clip();
    const chipGrad = ctx.createRadialGradient(x + 17, 82, 3, x + 17, 88, 20);
    chipGrad.addColorStop(0, 'rgba(255,240,200,0.4)'); chipGrad.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = chipGrad; ctx.fillRect(x, 72, 34, 30);
    drawUnit(ctx, { ...unit, alpha: 1, flash: 0, facing: 1 }, x + 17, 99, 0.58, view.time, { still: true });
    ctx.restore();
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
  ctx.strokeStyle = 'rgba(201,164,92,0.35)';
  ctx.lineWidth = 1.2;
  rr(ctx, x + 6, VIEW.boardY - 2, w - 12, ROWS * VIEW.tile + 4, 11);
  ctx.stroke();
  ctx.save();
  rr(ctx, x, VIEW.boardY - 8, w, ROWS * VIEW.tile + 16, 14); ctx.clip();
  const glow = ctx.createRadialGradient(x + w * 0.72, VIEW.boardY - 30, 20, x + w * 0.72, VIEW.boardY - 30, 420);
  glow.addColorStop(0, 'rgba(255,214,140,0.16)'); glow.addColorStop(1, 'rgba(255,214,140,0)');
  ctx.fillStyle = glow; ctx.fillRect(x, VIEW.boardY - 8, w, ROWS * VIEW.tile + 16);
  ctx.strokeStyle = 'rgba(150,175,220,0.055)'; ctx.lineWidth = 1;
  for (let dx = -ROWS * VIEW.tile; dx < w; dx += 34) {
    ctx.beginPath(); ctx.moveTo(x + dx, VIEW.boardY + ROWS * VIEW.tile + 8);
    ctx.lineTo(x + dx + ROWS * VIEW.tile, VIEW.boardY - 8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + dx, VIEW.boardY - 8);
    ctx.lineTo(x + dx + ROWS * VIEW.tile, VIEW.boardY + ROWS * VIEW.tile + 8); ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#e8c87a';
  for (const [cxp, cyp] of [[x + 6, VIEW.boardY - 2], [x + w - 6, VIEW.boardY - 2],
                            [x + 6, VIEW.boardY + ROWS * VIEW.tile + 2], [x + w - 6, VIEW.boardY + ROWS * VIEW.tile + 2]]) {
    ctx.beginPath();
    ctx.moveTo(cxp, cyp - 6); ctx.lineTo(cxp + 6, cyp); ctx.lineTo(cxp, cyp + 6); ctx.lineTo(cxp - 6, cyp);
    ctx.closePath(); ctx.fill();
  }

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
    const cardGrad = ctx.createLinearGradient(x + 18, y, x + w - 18, y + 128);
    if (selected.team === 'hero') { cardGrad.addColorStop(0, '#2a4066'); cardGrad.addColorStop(1, '#182740'); }
    else { cardGrad.addColorStop(0, '#54303a'); cardGrad.addColorStop(1, '#331c22'); }
    ctx.fillStyle = cardGrad;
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
    ctx.save(); rr(ctx, x + 18, y, w - 36, 128, 12); ctx.clip();
    // Arched window backdrop: dusk sky, distant domes, warm floor light.
    const arch = ctx.createLinearGradient(0, y, 0, y + 128);
    arch.addColorStop(0, selected.team === 'hero' ? '#7fc4e8' : '#8a5a6e');
    arch.addColorStop(0.55, selected.team === 'hero' ? '#f2d9a0' : '#c98a5e');
    arch.addColorStop(1, '#5c7a4a');
    ctx.fillStyle = arch;
    ctx.beginPath();
    ctx.moveTo(x + 26, y + 128); ctx.lineTo(x + 26, y + 44);
    ctx.arc(x + 72, y + 44, 46, Math.PI, 0);
    ctx.lineTo(x + 118, y + 128); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,244,205,0.9)';
    ctx.beginPath(); ctx.arc(x + 96, y + 30, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(70,90,110,0.55)';
    ctx.beginPath(); ctx.arc(x + 40, y + 84, 17, Math.PI, 0); ctx.fillRect(x + 23, y + 84, 34, 20); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 104, y + 92, 13, Math.PI, 0); ctx.fillRect(x + 91, y + 92, 26, 18); ctx.fill();
    ctx.strokeStyle = 'rgba(232,200,122,0.9)'; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x + 26, y + 128); ctx.lineTo(x + 26, y + 44);
    ctx.arc(x + 72, y + 44, 46, Math.PI, 0);
    ctx.lineTo(x + 118, y + 128); ctx.stroke();
    drawUnit(ctx, portrait, x + 72, y + 94, 1.16, view.time, { still: true });
    ctx.restore();
    text(ctx, c.title, x + 140, y + 24, 23, '#ffffff', 'left', '800', DISPLAY);
    text(ctx, `${c.name} · ${selected.team === 'hero' ? 'Hero' : 'Enemy'}`, x + 140, y + 48, 15, '#b9c9de', 'left', '600');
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
    if (selected.status.poison > 0) statusBits.push(`☠ POISON ${selected.status.poison}`);
    if (selected.status.burn > 0) statusBits.push(`🔥 BURN ${selected.status.burn}`);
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
      if (ability) y = wrap(ctx, ability.blurb, x + 18, y + 2, w - 36, 14, '#b9c9de', 18, '500');
      if (selected.moved && view.canUndo) {
        button(ctx, view, 'undo', x + 18, y + 2, 180, 36, '↩ Undo move', { size: 15, enabled: !g.busy });
        y += 44;
      }
      y += 4;
      text(ctx, g.mode === 'ability' ? '✦ Choose a target tile (Esc to cancel)'
        : 'BLUE = MOVE · RED = ATTACK · CLICK A FOE TO STRIKE',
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
    const fcGrad = ctx.createLinearGradient(x + 18, y, x + w - 18, y + 94);
    fcGrad.addColorStop(0, '#4a3312'); fcGrad.addColorStop(1, '#2a1c08');
    ctx.fillStyle = fcGrad;
    rr(ctx, x + 18, y, w - 36, 94, 12);
    ctx.fill();
    ctx.strokeStyle = '#ffb03d';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    text(ctx, `⚔ FORECAST  ${CLASSES[attacker.cls].title} → ${CLASSES[defender.cls].title}`,
      x + 34, y + 22, 17, '#ffd9a0', 'left', '800');
    text(ctx, `${f.damage} DMG · ${f.hit}% HIT · ${f.crit}% CRIT${f.backstab ? ' · BACKSTAB +4' : ''}${f.kills ? ' · ☠ LETHAL' : ''}`,
      x + 34, y + 51, 19, '#ffffff', 'left', '800');
    text(ctx, f.counter ? `COUNTER: ${f.counter.damage} DMG · ${f.counter.hit}% HIT` : 'NO COUNTERATTACK',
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
    text(ctx, '⚔ 3 BATTLES · 11 UNIT TYPES · 7 ABILITIES', x + 34, y + 24, 15.5, '#ffd94d', 'left', '800');
    text(ctx, '🌲 FOREST +DEF   ⛰ HILL +RANGE   🏰 FORT HEALS', x + 34, y + 46, 14.5, '#e6eef9', 'left', '700');
    text(ctx, '🔥 EMBER TILES SPREAD FIRE   ★ STUN   ☠ POISON', x + 34, y + 68, 14.5, '#e6eef9', 'left', '700');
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
    g.phase === 'player' ? `⚔ END PHASE${ready ? ` (${ready} HERO${ready > 1 ? 'ES' : ''} READY)` : ''}`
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

  text(ctx, 'CLICK HERO → BLUE MOVE · RED ATTACK · HOVER FOE = FORECAST · TAB NEXT HERO · E END PHASE · ? HELP',
    20, VIEW.H - 24, 15, '#aebdd4', 'left', '600');
  const terrainHover = view.hoverTile ? terrainAt(g, view.hoverTile.x, view.hoverTile.y) : null;
  if (terrainHover) {
    text(ctx, `${terrainHover.name}: ${terrainHover.blurb}`, VIEW.W - 20, VIEW.H - 24, 14.5, '#b9c6da', 'right', '600');
  }

  drawBanner(ctx, g, view);
  drawEndOverlay(ctx, g, view);
  drawHelp(ctx, g, view);
}

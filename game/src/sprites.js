// Emberfall Tactics — every character is drawn in code: layered vector shapes, no image assets.
// drawUnit paints a chibi-style figure centred at (cx, cy) with feet near cy + 26 * s.
import { CLASSES } from './data.js';

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 0xff) + amt));
  const b = Math.max(0, Math.min(255, (n & 0xff) + amt));
  return `rgb(${r},${g},${b})`;
}

function ellipse(ctx, x, y, rx, ry, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function circle(ctx, x, y, r, color) { ellipse(ctx, x, y, r, r, color); }

function poly(ctx, points, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
  ctx.fill();
}

function limb(ctx, x1, y1, x2, y2, width, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function drawWeapon(ctx, weapon, hx, hy, accent, time) {
  ctx.save();
  ctx.translate(hx, hy);
  switch (weapon) {
    case 'sword': {
      ctx.rotate(-0.5);
      poly(ctx, [[-3, 0], [3, 0], [2, -30], [0, -36], [-2, -30]], '#dfe6ee');
      poly(ctx, [[0, 0], [3, 0], [2, -30], [0, -36]], '#aeb9c6');
      ctx.fillStyle = accent;
      ctx.fillRect(-7, -2, 14, 4);
      ctx.fillStyle = '#6b4a2a';
      ctx.fillRect(-2, 2, 4, 8);
      circle(ctx, 0, 12, 3.4, accent);
      break;
    }
    case 'axe': {
      ctx.rotate(0.35);
      ctx.fillStyle = '#6b4a2a';
      ctx.fillRect(-2.4, -30, 4.8, 40);
      poly(ctx, [[2, -32], [18, -26], [18, -8], [2, -12]], '#c8cfd8');
      poly(ctx, [[2, -32], [18, -26], [10, -20], [2, -20]], '#e6ecf2');
      break;
    }
    case 'club': {
      ctx.rotate(0.5);
      poly(ctx, [[-3, 8], [3, 8], [8, -26], [3, -36], [-6, -34], [-8, -24]], '#7a5a38');
      circle(ctx, -3, -18, 3, '#5d4326');
      circle(ctx, 4, -28, 2.6, '#5d4326');
      break;
    }
    case 'bow': {
      ctx.strokeStyle = '#7a4f26';
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.arc(2, -8, 20, -1.25, 1.25);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(240,240,230,0.9)';
      ctx.lineWidth = 1.2;
      const top = [2 + 20 * Math.cos(-1.25), -8 + 20 * Math.sin(-1.25)];
      const bot = [2 + 20 * Math.cos(1.25), -8 + 20 * Math.sin(1.25)];
      ctx.beginPath();
      ctx.moveTo(top[0], top[1]);
      ctx.lineTo(bot[0], bot[1]);
      ctx.stroke();
      limb(ctx, -8, -8, 16, -8, 2, '#a87c4f');
      poly(ctx, [[16, -11], [22, -8], [16, -5]], '#dfe6ee');
      break;
    }
    case 'staff': {
      ctx.fillStyle = '#6b4a2a';
      ctx.fillRect(-2, -34, 4, 46);
      const glow = 0.75 + Math.sin(time * 4) * 0.25;
      circle(ctx, 0, -40, 9, `rgba(255,170,60,${0.35 * glow})`);
      circle(ctx, 0, -40, 5.6, accent);
      circle(ctx, -1.8, -42, 2, 'rgba(255,255,255,0.85)');
      break;
    }
    case 'mace': {
      ctx.rotate(-0.4);
      ctx.fillStyle = '#6b4a2a';
      ctx.fillRect(-2, -20, 4, 28);
      circle(ctx, 0, -26, 8, '#d9b45b');
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        circle(ctx, Math.cos(a) * 8, -26 + Math.sin(a) * 8, 2.4, '#b8912f');
      }
      break;
    }
    case 'dagger': {
      ctx.rotate(0.7);
      poly(ctx, [[-2.6, 0], [2.6, 0], [1.6, -18], [0, -23], [-1.6, -18]], '#dfe6ee');
      ctx.fillStyle = accent;
      ctx.fillRect(-5, -1.6, 10, 3.2);
      ctx.fillStyle = '#3a3a42';
      ctx.fillRect(-1.8, 1.6, 3.6, 7);
      break;
    }
    case 'spear': {
      ctx.rotate(0.25);
      ctx.fillStyle = '#6b4a2a';
      ctx.fillRect(-2, -40, 4, 52);
      poly(ctx, [[-4, -38], [4, -38], [0, -54]], '#dfe6ee');
      poly(ctx, [[0, -34], [10, -30], [0, -26]], accent);
      break;
    }
    default:
      break;
  }
  ctx.restore();
}

function drawHeadgear(ctx, cls, c, headY) {
  switch (cls) {
    case 'knight': {
      // Steel helm with a gold crest and a face slit.
      ctx.fillStyle = '#c3ccd8';
      ctx.beginPath();
      ctx.arc(0, headY, 13.5, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(-13.5, headY - 2, 27, 7);
      poly(ctx, [[-3, headY - 13], [4, headY - 22], [9, headY - 12], [2, headY - 10]], '#c0392b');
      ctx.fillStyle = '#8d99a8';
      ctx.fillRect(-13.5, headY + 3, 27, 3);
      break;
    }
    case 'archer': {
      ctx.fillStyle = shade(c.color, -28);
      ctx.beginPath();
      ctx.arc(0, headY + 1, 14.5, Math.PI * 0.95, Math.PI * 2.05);
      ctx.fill();
      poly(ctx, [[-14, headY + 2], [14, headY + 2], [10, headY + 12], [-10, headY + 12]], shade(c.color, -28));
      circle(ctx, 0, headY + 3, 10.5, c.skin);
      break;
    }
    case 'mage': {
      ellipse(ctx, 0, headY - 7, 17, 5, shade(c.color, -30));
      poly(ctx, [[-11, headY - 8], [12, headY - 8], [3, headY - 34], [-2, headY - 20]], c.color);
      poly(ctx, [[3, headY - 34], [14, headY - 26], [6, headY - 18]], shade(c.color, -18));
      ctx.fillStyle = c.accent;
      ctx.fillRect(-11, headY - 11, 23, 4);
      circle(ctx, 8, headY - 24, 2.2, '#ffd94d');
      break;
    }
    case 'cleric': {
      // Golden circlet and a soft halo.
      ctx.strokeStyle = 'rgba(255,217,77,0.75)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, headY - 17, 10, 3.4, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = c.accent;
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.arc(0, headY - 2, 12.5, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
      circle(ctx, 0, headY - 13, 3, '#57c7b8');
      break;
    }
    case 'rogue': {
      ctx.fillStyle = shade(c.color, -12);
      ctx.beginPath();
      ctx.arc(0, headY + 1, 14.5, Math.PI * 0.95, Math.PI * 2.05);
      ctx.fill();
      poly(ctx, [[-13, headY + 4], [13, headY + 4], [11, headY + 13], [-11, headY + 13]], c.color);
      // Face mask leaving only the eyes.
      ctx.fillStyle = shade(c.color, 26);
      ctx.fillRect(-10, headY + 4, 20, 8);
      break;
    }
    case 'acolyte': {
      ctx.fillStyle = shade(c.color, -22);
      ctx.beginPath();
      ctx.arc(0, headY + 1, 15, Math.PI * 0.92, Math.PI * 2.08);
      ctx.fill();
      poly(ctx, [[-15, headY + 2], [15, headY + 2], [11, headY + 16], [-11, headY + 16]], shade(c.color, -22));
      circle(ctx, 0, headY + 4, 10, '#2c1e3e');
      break;
    }
    case 'goblin':
    case 'warg': {
      // Long pointed ears.
      poly(ctx, [[-10, headY - 4], [-24, headY - 12], [-11, headY + 5]], c.skin);
      poly(ctx, [[10, headY - 4], [24, headY - 12], [11, headY + 5]], c.skin);
      poly(ctx, [[-6, headY - 11], [0, headY - 18], [6, headY - 11]], '#3a3a42');
      break;
    }
    case 'orc': {
      poly(ctx, [[-11, headY - 6], [-17, headY - 15], [-8, headY + 2]], c.skin);
      poly(ctx, [[11, headY - 6], [17, headY - 15], [8, headY + 2]], c.skin);
      ctx.fillStyle = '#3a3a42';
      ctx.fillRect(-12, headY - 13, 24, 5);
      break;
    }
    case 'ogre': {
      poly(ctx, [[-12, headY - 4], [-20, headY - 13], [-9, headY + 4]], c.skin);
      poly(ctx, [[12, headY - 4], [20, headY - 13], [9, headY + 4]], c.skin);
      // War crown of bone spikes.
      for (let i = -2; i <= 2; i++) {
        poly(ctx, [[i * 6 - 3, headY - 11], [i * 6 + 3, headY - 11], [i * 6, headY - 21]], '#e8e0c8');
      }
      break;
    }
    default:
      break;
  }
}

function drawFace(ctx, cls, c, headY) {
  const dark = '#2b2118';
  if (cls === 'skeleton') {
    circle(ctx, -5, headY + 1, 3.6, '#23272e');
    circle(ctx, 5, headY + 1, 3.6, '#23272e');
    circle(ctx, -5, headY + 1, 1.4, '#ff5a4d');
    circle(ctx, 5, headY + 1, 1.4, '#ff5a4d');
    poly(ctx, [[-2, headY + 5], [2, headY + 5], [0, headY + 9]], '#23272e');
    ctx.strokeStyle = '#9aa0a8';
    ctx.lineWidth = 1.4;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 3.4, headY + 10);
      ctx.lineTo(i * 3.4, headY + 14);
      ctx.stroke();
    }
    return;
  }
  if (cls === 'acolyte') {
    circle(ctx, -4.5, headY + 3, 2.2, '#e07bff');
    circle(ctx, 4.5, headY + 3, 2.2, '#e07bff');
    return;
  }
  if (cls === 'knight') {
    ctx.fillStyle = dark;
    ctx.fillRect(-8, headY - 1, 16, 3.4);
    circle(ctx, -4, headY + 0.6, 1.5, '#bfe0ff');
    circle(ctx, 4, headY + 0.6, 1.5, '#bfe0ff');
    return;
  }
  const angry = c.team === 'enemy';
  circle(ctx, -4.6, headY + 1, 1.9, dark);
  circle(ctx, 4.6, headY + 1, 1.9, dark);
  circle(ctx, -4, headY + 0.2, 0.7, '#fff');
  circle(ctx, 5.2, headY + 0.2, 0.7, '#fff');
  if (angry) {
    limb(ctx, -8, headY - 4, -2, headY - 1.5, 2.2, dark);
    limb(ctx, 8, headY - 4, 2, headY - 1.5, 2.2, dark);
  }
  if (cls === 'orc' || cls === 'ogre' || cls === 'goblin' || cls === 'warg') {
    // Jaw with tusks.
    ellipse(ctx, 0, headY + 9, 8, 4.6, shade(c.skin, -26));
    poly(ctx, [[-6, headY + 11], [-3.4, headY + 11], [-4.8, headY + 5]], '#f4ecd8');
    poly(ctx, [[3.4, headY + 11], [6, headY + 11], [4.8, headY + 5]], '#f4ecd8');
  } else if (cls !== 'rogue') {
    ctx.strokeStyle = dark;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, headY + 5, 4.4, 0.25, Math.PI - 0.25);
    ctx.stroke();
  }
  if (c.team === 'hero' && cls !== 'rogue') {
    ellipse(ctx, -8.6, headY + 5, 3, 2, 'rgba(255,140,120,0.45)');
    ellipse(ctx, 8.6, headY + 5, 3, 2, 'rgba(255,140,120,0.45)');
  }
}

// The warg is a wolf with a goblin rider — drawn as its own creature.
function drawWarg(ctx, c, time) {
  const bob = Math.sin(time * 5) * 1.2;
  // Tail and legs.
  limb(ctx, -22, -8 + bob, -34, -16 + bob, 6, '#4d443c');
  for (const [lx, phase] of [[-16, 0], [-8, 1], [12, 1], [20, 0]]) {
    const swing = Math.sin(time * 6 + phase * Math.PI) * 3;
    limb(ctx, lx, 4, lx + swing, 24, 6.5, '#5d5148');
    ellipse(ctx, lx + swing + 2, 25, 5, 3, '#453c34');
  }
  // Body.
  ellipse(ctx, 0, -4 + bob, 27, 14, '#6b5d4f');
  ellipse(ctx, 2, -1 + bob, 22, 10, '#7d6c5b');
  for (let i = 0; i < 5; i++) {
    poly(ctx, [[-18 + i * 8, -15 + bob], [-12 + i * 8, -15 + bob], [-15 + i * 8, -23 + bob]], '#4d443c');
  }
  // Wolf head.
  circle(ctx, 27, -13 + bob, 11, '#6b5d4f');
  poly(ctx, [[33, -16 + bob], [47, -9 + bob], [33, -4 + bob]], '#7d6c5b');
  circle(ctx, 45, -9.5 + bob, 3, '#2b2118');
  poly(ctx, [[20, -21 + bob], [26, -21 + bob], [22, -31 + bob]], '#4d443c');
  circle(ctx, 29, -15 + bob, 2.2, '#ffb03d');
  poly(ctx, [[38, -6 + bob], [41, -6 + bob], [39.5, 0 + bob]], '#f4ecd8');
  // Rider: small goblin with a spear.
  ctx.save();
  ctx.translate(-2, -20 + bob);
  ctx.scale(0.72, 0.72);
  poly(ctx, [[-11, 16], [11, 16], [8, -6], [-8, -6]], c.accent);
  circle(ctx, 0, -16, 11, c.skin);
  poly(ctx, [[-9, -20], [-21, -27], [-9, -11]], c.skin);
  poly(ctx, [[9, -20], [21, -27], [9, -11]], c.skin);
  circle(ctx, -4, -15, 1.8, '#2b2118');
  circle(ctx, 4, -15, 1.8, '#2b2118');
  limb(ctx, 8, -2, 15, 6, 6, c.skin);
  ctx.translate(15, 6);
  drawWeapon(ctx, 'spear', 0, 0, c.accent, time);
  ctx.restore();
}

export function drawUnit(ctx, unit, cx, cy, s, time, opts = {}) {
  const c = CLASSES[unit.cls];
  const bossScale = c.boss ? 1.58 : 1;
  const bob = opts.still ? 0 : Math.sin(time * 3.2 + unit.id * 1.7) * 1.6;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s * bossScale * (unit.facing || 1), s * bossScale);
  ctx.globalAlpha = unit.alpha === undefined ? 1 : unit.alpha;

  // Ground shadow.
  ellipse(ctx, 0, 27, 21, 6, 'rgba(20,26,18,0.35)');

  if (unit.cls === 'warg') {
    drawWarg(ctx, c, time + unit.id);
    ctx.restore();
    return;
  }

  const bulky = unit.cls === 'orc' || unit.cls === 'ogre';
  const bodyW = bulky ? 19 : 15;
  const headY = -26 + bob;
  const shoulderY = -12 + bob;

  // Cape behind heroes and the acolyte.
  if (['knight', 'mage', 'acolyte', 'cleric'].includes(unit.cls)) {
    poly(ctx, [[-bodyW + 2, shoulderY], [bodyW - 2, shoulderY], [bodyW + 5, 24], [-bodyW - 5, 24]],
      shade(c.color, -42));
  }
  // Legs and boots.
  const step = opts.moving ? Math.sin(time * 14) * 5 : 0;
  limb(ctx, -6, 12, -7 + step, 25, 7.5, shade(c.color, -34));
  limb(ctx, 6, 12, 7 - step, 25, 7.5, shade(c.color, -34));
  ellipse(ctx, -6 + step, 26.5, 6, 3.2, '#4a3826');
  ellipse(ctx, 8 - step, 26.5, 6, 3.2, '#4a3826');

  // Torso: tunic / armour / robe.
  const robe = ['mage', 'cleric', 'acolyte'].includes(unit.cls);
  if (robe) {
    poly(ctx, [[-bodyW - 3, 24], [bodyW + 3, 24], [bodyW - 4, shoulderY], [-bodyW + 4, shoulderY]], c.color);
    poly(ctx, [[0, shoulderY + 2], [bodyW + 3, 24], [2, 24]], shade(c.color, -20));
  } else if (unit.cls === 'skeleton') {
    poly(ctx, [[-bodyW, 18], [bodyW, 18], [bodyW - 3, shoulderY], [-bodyW + 3, shoulderY]], '#3c434e');
    ctx.strokeStyle = '#e8eae2';
    ctx.lineWidth = 2.6;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(0, shoulderY + 6 + i * 6, 10 - i * 1.4, 0.25, Math.PI - 0.25);
      ctx.stroke();
    }
    limb(ctx, 0, shoulderY + 2, 0, 16, 3, '#e8eae2');
  } else {
    poly(ctx, [[-bodyW, 16], [bodyW, 16], [bodyW - 3, shoulderY], [-bodyW + 3, shoulderY]], c.color);
    poly(ctx, [[0, shoulderY], [bodyW - 3, shoulderY], [bodyW, 16], [0, 16]], shade(c.color, -16));
    if (unit.cls === 'knight') {
      // Breastplate sheen and a gold emblem.
      poly(ctx, [[-bodyW + 3, shoulderY + 2], [bodyW - 3, shoulderY + 2], [bodyW - 6, 8], [-bodyW + 6, 8]], '#aebdd2');
      poly(ctx, [[0, shoulderY + 4], [5, shoulderY + 10], [0, 6], [-5, shoulderY + 10]], c.accent);
    }
    if (bulky) ellipse(ctx, 0, 8 + bob, bodyW - 4, 10, shade(c.skin, 14)); // bare belly
  }
  // Belt and trim.
  ctx.fillStyle = '#5d4326';
  ctx.fillRect(-bodyW + 2, 11 + bob * 0.4, (bodyW - 2) * 2, 4.6);
  ctx.fillStyle = c.accent;
  ctx.fillRect(-3.4, 11 + bob * 0.4, 6.8, 4.6);
  if (robe) {
    ctx.strokeStyle = c.accent;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-bodyW + 4, shoulderY + 3);
    ctx.lineTo(0, shoulderY + 12);
    ctx.lineTo(bodyW - 4, shoulderY + 3);
    ctx.stroke();
  }
  if (unit.cls === 'archer') {
    // Quiver across the back.
    ctx.save();
    ctx.rotate(0.5);
    ctx.fillStyle = '#7a4f26';
    ctx.fillRect(-16, shoulderY - 4, 7, 20);
    limb(ctx, -13, shoulderY - 4, -15, shoulderY - 12, 2, '#c8cfd8');
    limb(ctx, -10, shoulderY - 4, -9, shoulderY - 13, 2, '#c8cfd8');
    ctx.restore();
  }
  if (unit.cls === 'rogue') {
    // Teal scarf flowing behind.
    poly(ctx, [[-8, shoulderY + 2], [-24, shoulderY + 8 + Math.sin(time * 4) * 2], [-9, shoulderY + 10]], c.accent);
  }

  // Back arm.
  limb(ctx, -bodyW + 3, shoulderY + 4, -bodyW - 4, shoulderY + 17, 7, shade(c.color, -24));
  circle(ctx, -bodyW - 4, shoulderY + 18, 4, c.skin);

  // Knight's shield on the front arm.
  if (unit.cls === 'knight') {
    ctx.save();
    ctx.translate(-bodyW - 3, shoulderY + 13);
    poly(ctx, [[-9, -13], [9, -13], [9, 4], [0, 15], [-9, 4]], '#8fa3bd');
    poly(ctx, [[-6.5, -10.5], [6.5, -10.5], [6.5, 3], [0, 11.5], [-6.5, 3]], c.color);
    poly(ctx, [[0, -8], [4, -1], [0, 7], [-4, -1]], c.accent);
    ctx.restore();
  }

  // Head.
  circle(ctx, 0, headY, 12.5, c.skin);
  if (unit.cls === 'cleric' || unit.cls === 'mage' || unit.cls === 'archer') {
    // Hair at the sides.
    const hair = unit.cls === 'cleric' ? '#3a2a1c' : unit.cls === 'mage' ? '#7a3b2e' : '#5d4326';
    poly(ctx, [[-12, headY - 4], [-7, headY - 6], [-8, headY + 12], [-13, headY + 8]], hair);
    poly(ctx, [[12, headY - 4], [7, headY - 6], [8, headY + 12], [13, headY + 8]], hair);
  }
  drawHeadgear(ctx, unit.cls, c, headY);
  drawFace(ctx, unit.cls, c, headY);

  // Front arm + weapon, raised when attacking (lunge).
  const raise = opts.attacking ? -10 : 0;
  const handX = bodyW + 5;
  const handY = shoulderY + 14 + raise;
  limb(ctx, bodyW - 3, shoulderY + 4, handX, handY, 7, shade(c.color, -10));
  circle(ctx, handX, handY, 4.2, c.skin);
  drawWeapon(ctx, c.weapon, handX, handY, c.accent, time);

  // Hit flash.
  if (unit.flash > 0) {
    ctx.globalAlpha = Math.min(0.75, unit.flash) * (unit.alpha === undefined ? 1 : unit.alpha);
    ellipse(ctx, 0, -6, bodyW + 7, 34, '#ffffff');
    ctx.globalAlpha = unit.alpha === undefined ? 1 : unit.alpha;
  }
  ctx.restore();
}

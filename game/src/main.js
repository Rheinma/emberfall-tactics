// Emberfall Tactics — main: input, animation, phase flow and screenshot scenes.
// The engine (engine.js) decides outcomes; this file shows them happening.
import { CLASSES } from './data.js';
import {
  abilityTiles, aiPlan, alive, attackRange, beginPhase, byId, canUseAbility, checkEnd,
  dist, doAbility, doAttack, forecast, key, log, moveRange, newGame, splashTiles,
  tilesInRange, unitAt,
} from './engine.js';
import { VIEW, draw, tileAtPixel, tileCenter } from './render.js';
import { muted, sfx, toggleMute } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const dpr = Math.min(2, window.devicePixelRatio || 1);
canvas.width = VIEW.W * dpr;
canvas.height = VIEW.H * dpr;

const params = new URLSearchParams(location.search);
let seed = Number(params.get('seed') || 7);
let g = null;
let levelStartScore = 0;
let undoSnapshot = null;

const view = {
  time: 0, buttons: [], mouse: null, hoverTile: null, showCursor: false,
  move: null, attack: null, ability: null, abilitySplash: null, threat: null, path: null,
  forecast: null, particles: [], floaters: [], projectiles: [],
  muted: false, canUndo: false,
};
let shake = 0;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const selected = () => byId(g, g.selectedId);

function placePixels() {
  for (const unit of g.units) {
    const c = tileCenter(unit.x, unit.y);
    unit.px = c.x;
    unit.py = c.y;
  }
}

function banner(title, sub, color) {
  g.banner = { title, sub, color, at: view.time };
}

function announce(line) {
  if (statusEl) statusEl.textContent = line;
}

function startLevel(levelIndex, score = 0, keepSeed = false) {
  if (!keepSeed) seed += 1;
  g = newGame(levelIndex, seed, score);
  levelStartScore = score;
  undoSnapshot = null;
  view.particles = [];
  view.floaters = [];
  view.projectiles = [];
  placePixels();
  const first = alive(g, 'hero')[0];
  g.selectedId = first ? first.id : null;
  banner(g.level.name.toUpperCase(), g.level.objective, '#ffd94d');
  announce(`${g.level.name}. ${g.level.objective}`);
  refreshHighlights();
}

// ---------- Highlights & forecast ----------
function refreshHighlights() {
  view.move = null;
  view.attack = null;
  view.ability = null;
  view.abilitySplash = null;
  view.threat = null;
  view.path = null;
  view.forecast = null;
  view.canUndo = !!undoSnapshot;
  const unit = selected();
  if (!unit || unit.dead) return;
  if (unit.team === 'enemy') {
    // Threat range: every tile this foe could strike next phase.
    const threat = new Set();
    for (const node of moveRange(g, unit).values()) {
      const [lo, hi] = attackRange(g, unit, node.x, node.y);
      for (const t of tilesInRange(g, node.x, node.y, lo, hi)) threat.add(key(t.x, t.y));
    }
    view.threat = threat;
    return;
  }
  if (g.phase !== 'player' || unit.acted) return;
  if (g.mode === 'ability') {
    const tiles = new Set(abilityTiles(g, unit).map((t) => key(t.x, t.y)));
    view.ability = tiles;
    if (view.hoverTile && canUseAbility(g, unit, view.hoverTile)) {
      const ability = CLASSES[unit.cls].ability;
      view.abilitySplash = new Set(splashTiles(ability.id, view.hoverTile.x, view.hoverTile.y)
        .map((t) => key(t.x, t.y)));
    }
    return;
  }
  if (!unit.moved) {
    view.move = new Set([...moveRange(g, unit).keys()]);
    if (view.hoverTile && view.move.has(key(view.hoverTile.x, view.hoverTile.y))) {
      view.path = moveRange(g, unit).get(key(view.hoverTile.x, view.hoverTile.y)).path;
    }
  }
  const [lo, hi] = attackRange(g, unit);
  const attack = new Set();
  for (const enemy of alive(g, 'enemy')) {
    const d = dist(unit.x, unit.y, enemy.x, enemy.y);
    if (d >= lo && d <= hi) attack.add(key(enemy.x, enemy.y));
  }
  view.attack = attack;
  if (view.hoverTile) {
    const foe = unitAt(g, view.hoverTile.x, view.hoverTile.y);
    if (foe && foe.team === 'enemy' && attack.has(key(foe.x, foe.y))) {
      view.forecast = { attacker: unit, defender: foe, f: forecast(g, unit, foe) };
    }
  }
}

// ---------- FX ----------
function burst(x, y, colors, count = 18, speed = 130) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.9);
    view.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60,
      life: 0.55 + Math.random() * 0.5, size: 2.4 + Math.random() * 3.6,
      color: colors[i % colors.length],
    });
  }
}

function floater(unit, textValue, color, size = 20) {
  const c = tileCenter(unit.x, unit.y);
  view.floaters.push({
    x: c.x + (Math.random() * 16 - 8), y: c.y - 72, text: textValue, color, size, life: 1.15,
  });
}

async function tween(ms, fn) {
  const start = performance.now();
  return new Promise((resolve) => {
    const step = (now) => {
      const t = Math.min(1, (now - start) / ms);
      fn(t);
      if (t < 1) requestAnimationFrame(step);
      else resolve();
    };
    requestAnimationFrame(step);
  });
}

async function animateMove(unit, path) {
  if (!path || path.length < 2) return;
  unit.moving = true;
  sfx.move();
  for (let i = 1; i < path.length; i++) {
    const from = tileCenter(path[i - 1].x, path[i - 1].y);
    const to = tileCenter(path[i].x, path[i].y);
    unit.facing = path[i].x >= path[i - 1].x ? 1 : -1;
    // eslint-disable-next-line no-await-in-loop
    await tween(105, (t) => {
      unit.px = from.x + (to.x - from.x) * t;
      unit.py = from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * 5;
    });
  }
  unit.moving = false;
  const c = tileCenter(unit.x, unit.y);
  unit.px = c.x;
  unit.py = c.y;
}

async function projectile(from, to, kind) {
  const p = { x: from.x, y: from.y - 34, kind, angle: 0 };
  view.projectiles.push(p);
  const targetY = to.y - 26;
  await tween(kind === 'arrow' ? 300 : 380, (t) => {
    p.x = from.x + (to.x - from.x) * t;
    p.y = (from.y - 34) + (targetY - (from.y - 34)) * t - Math.sin(t * Math.PI) * 46;
    p.angle = Math.atan2(targetY - (from.y - 34) - Math.cos(t * Math.PI) * 60, to.x - from.x);
    if (kind !== 'arrow' && Math.random() > 0.4) {
      view.particles.push({
        x: p.x, y: p.y, vx: -20 + Math.random() * 40, vy: 10 + Math.random() * 30,
        life: 0.4, size: 3.4, color: kind === 'fire' ? '#ff9a3d' : '#c44bd8',
      });
    }
  });
  view.projectiles = view.projectiles.filter((q) => q !== p);
}

// Engine outcomes are decided instantly; replay their HP changes at impact time.
function snapshotHp() {
  return new Map(g.units.map((u) => [u.id, { hp: u.hp, dead: u.dead }]));
}
function restoreHp(snap) {
  for (const unit of g.units) {
    const s = snap.get(unit.id);
    if (s) { unit.hp = s.hp; unit.dead = s.dead; unit.alpha = 1; }
  }
}
async function playEvents(events, snap) {
  for (const event of events) {
    if (event.type === 'damage') {
      event.unit.hp = Math.max(0, event.unit.hp - event.amount);
      event.unit.flash = 1;
      floater(event.unit, event.crit ? `${event.amount} CRIT!` : `-${event.amount}`,
        event.crit ? '#ffd94d' : event.unit.team === 'hero' ? '#ff8a7a' : '#ffffff',
        event.crit ? 30 : 25);
      const c = tileCenter(event.unit.x, event.unit.y);
      burst(c.x, c.y - 18, ['#ffd9a0', '#ff9a3d', '#ffffff'], event.crit ? 22 : 12, 120);
      sfx.hurt();
      if (event.killed || event.unit.hp <= 0) {
        event.unit.dead = true;
        sfx.death();
        floater(event.unit, '☠', '#ff5a4d', 30);
        burst(c.x, c.y - 14, ['#cfd3d8', '#8d99a8', '#ffd94d'], 26, 150);
      }
      // eslint-disable-next-line no-await-in-loop
      await wait(240);
    } else if (event.type === 'heal') {
      event.unit.hp = Math.min(event.unit.maxHp, event.unit.hp + event.amount);
      floater(event.unit, `+${event.amount}`, '#8fe388', 24);
      const c = tileCenter(event.unit.x, event.unit.y);
      burst(c.x, c.y - 24, ['#8fe388', '#d8ffd0', '#ffd94d'], 16, 70);
      // eslint-disable-next-line no-await-in-loop
      await wait(220);
    } else if (event.type === 'miss') {
      floater(event.unit, 'MISS', '#b9c6da', 21);
      // eslint-disable-next-line no-await-in-loop
      await wait(200);
    } else if (event.type === 'status') {
      floater(event.unit, event.text, event.color, 19);
      // eslint-disable-next-line no-await-in-loop
      await wait(200);
    }
  }
  // Sync any HP the replay did not cover (status ticks etc.) back to engine truth.
  if (snap) {
    for (const unit of g.units) {
      if (unit.dead) unit.hp = 0;
    }
  }
}

async function performAttack(attacker, defender) {
  const snap = snapshotHp();
  const events = doAttack(g, attacker, defender);
  const truth = snapshotHp();
  restoreHp(snap);
  attacker.attacking = true;
  const from = tileCenter(attacker.x, attacker.y);
  const to = tileCenter(defender.x, defender.y);
  const ranged = CLASSES[attacker.cls].range[1] > 1;
  if (ranged) {
    if (attacker.cls === 'mage' || attacker.cls === 'acolyte') sfx.fire();
    else sfx.bow();
    await projectile(from, to, attacker.cls === 'mage' ? 'fire'
      : attacker.cls === 'acolyte' ? 'dark' : 'arrow');
  } else {
    sfx.sword();
    const dx = Math.sign(to.x - from.x) * 22;
    const dy = Math.sign(to.y - from.y) * 14;
    await tween(150, (t) => {
      attacker.px = from.x + dx * Math.sin(t * Math.PI);
      attacker.py = from.y + dy * Math.sin(t * Math.PI);
    });
    attacker.px = from.x;
    attacker.py = from.y;
  }
  attacker.attacking = false;
  shake = Math.max(shake, 3);
  await playEvents(events);
  for (const unit of g.units) {
    const s = truth.get(unit.id);
    if (s) { unit.hp = s.hp; unit.dead = s.dead; }
  }
  checkEnd(g);
}

async function performAbility(unit, target) {
  const ability = CLASSES[unit.cls].ability;
  const snap = snapshotHp();
  const events = doAbility(g, unit, target);
  const truth = snapshotHp();
  restoreHp(snap);
  unit.attacking = true;
  const from = tileCenter(unit.x, unit.y);
  const to = tileCenter(target.x, target.y);
  if (ability.id === 'heal') {
    sfx.heal();
    await projectile(from, to, 'dark');
    burst(to.x, to.y - 20, ['#8fe388', '#ffffff'], 20, 80);
  } else if (ability.id === 'fireball' || ability.id === 'hexfire') {
    sfx.fire();
    await projectile(from, to, ability.id === 'fireball' ? 'fire' : 'dark');
    shake = Math.max(shake, 7);
    for (const t of splashTiles(ability.id, target.x, target.y)) {
      const c = tileCenter(t.x, t.y);
      burst(c.x, c.y - 16, ability.id === 'fireball'
        ? ['#ff9a3d', '#e84d3d', '#ffd94d'] : ['#c44bd8', '#7a3bb8', '#e07bff'], 20, 170);
    }
    await wait(160);
  } else if (ability.id === 'volley') {
    sfx.bow();
    for (let i = 0; i < 7; i++) {
      const jitter = { x: to.x + (Math.random() * 90 - 45), y: to.y + (Math.random() * 70 - 35) };
      // eslint-disable-next-line no-await-in-loop
      await projectile({ x: from.x, y: from.y - 10 - i * 4 }, jitter, 'arrow');
    }
  } else if (ability.id === 'slam') {
    sfx.fire();
    shake = Math.max(shake, 10);
    burst(from.x, from.y + 10, ['#c2a06b', '#8a6a45', '#ffffff'], 34, 210);
    await wait(220);
  } else {
    // bash / poison: a quick lunge.
    if (ability.id === 'bash') sfx.stun(); else sfx.poison();
    const dx = Math.sign(to.x - from.x) * 24;
    const dy = Math.sign(to.y - from.y) * 14;
    await tween(170, (t) => {
      unit.px = from.x + dx * Math.sin(t * Math.PI);
      unit.py = from.y + dy * Math.sin(t * Math.PI);
    });
    unit.px = from.x;
    unit.py = from.y;
  }
  unit.attacking = false;
  await playEvents(events.filter((e) => e.type !== 'ability'));
  for (const u of g.units) {
    const s = truth.get(u.id);
    if (s) { u.hp = s.hp; u.dead = s.dead; }
  }
  checkEnd(g);
}

// ---------- Turn flow ----------
async function afterHeroAction(unit) {
  g.mode = 'idle';
  undoSnapshot = null;
  refreshHighlights();
  if (g.phase === 'won' || g.phase === 'campaign') { sfx.win(); announce('Victory!'); return; }
  if (g.phase === 'lost') { sfx.lose(); announce('Defeat.'); return; }
  const ready = alive(g, 'hero').filter((u) => !u.acted);
  if (!ready.length) {
    await wait(420);
    await runEnemyPhase();
    return;
  }
  if (unit && unit.acted) {
    g.selectedId = ready[0].id;
    g.cursor = { x: ready[0].x, y: ready[0].y };
  }
  refreshHighlights();
}

async function runEnemyPhase() {
  if (!['player', 'enemy'].includes(g.phase) || g.busy) return;
  g.phase = 'enemy';
  g.busy = true;
  g.mode = 'idle';
  g.selectedId = null;
  refreshHighlights();
  banner('ENEMY PHASE', 'The foe moves…', '#ff9a8a');
  sfx.enemyTurn();
  announce('Enemy phase.');
  await wait(650);

  const tickSnap = snapshotHp();
  const tickEvents = beginPhase(g, 'enemy');
  const tickTruth = snapshotHp();
  restoreHp(tickSnap);
  await playEvents(tickEvents);
  for (const u of g.units) {
    const s = tickTruth.get(u.id);
    if (s) { u.hp = s.hp; u.dead = s.dead; }
  }
  checkEnd(g);

  const order = alive(g, 'enemy').sort((a, b) => CLASSES[b.cls].speed - CLASSES[a.cls].speed);
  for (const unit of order) {
    if (g.phase !== 'enemy' && g.phase !== 'player') break;
    if (unit.dead) continue;
    if (alive(g, 'hero').length === 0) break;
    g.selectedId = unit.id;
    refreshHighlights();
    if (unit.status.stun > 0) {
      unit.status.stun = 0;
      unit.acted = true;
      floater(unit, '★ STUNNED — skips turn', '#ffd94d', 19);
      log(g, `${CLASSES[unit.cls].title} is stunned and loses its turn.`);
      sfx.stun();
      // eslint-disable-next-line no-await-in-loop
      await wait(620);
      continue;
    }
    const plan = aiPlan(g, unit);
    if (plan.path.length > 1) {
      const dest = plan.path[plan.path.length - 1];
      unit.x = dest.x;
      unit.y = dest.y;
      unit.moved = true;
      // eslint-disable-next-line no-await-in-loop
      await animateMove(unit, plan.path);
    }
    if (plan.action.kind === 'attack') {
      const target = byId(g, plan.action.targetId);
      if (target && !target.dead) {
        // eslint-disable-next-line no-await-in-loop
        await performAttack(unit, target);
      }
    } else if (plan.action.kind === 'ability') {
      // eslint-disable-next-line no-await-in-loop
      await performAbility(unit, plan.action.target);
    } else {
      unit.acted = true;
    }
    checkEnd(g);
    if (g.phase === 'lost' || g.phase === 'won' || g.phase === 'campaign') break;
    // eslint-disable-next-line no-await-in-loop
    await wait(300);
  }

  g.busy = false;
  if (g.phase === 'lost') { sfx.lose(); announce('Defeat.'); refreshHighlights(); return; }
  if (g.phase === 'won' || g.phase === 'campaign') { sfx.win(); refreshHighlights(); return; }

  g.round += 1;
  g.phase = 'player';
  const heroTickSnap = snapshotHp();
  const heroTicks = beginPhase(g, 'hero');
  const heroTickTruth = snapshotHp();
  restoreHp(heroTickSnap);
  await playEvents(heroTicks);
  for (const u of g.units) {
    const s = heroTickTruth.get(u.id);
    if (s) { u.hp = s.hp; u.dead = s.dead; }
  }
  checkEnd(g);
  if (g.phase === 'lost') { sfx.lose(); refreshHighlights(); return; }
  banner(`ROUND ${g.round} — YOUR PHASE`, g.level.objective, '#a8e6a1');
  sfx.turn();
  announce(`Round ${g.round}. Your phase.`);
  const ready = alive(g, 'hero').filter((u) => !u.acted);
  const stunned = ready.filter((u) => u.status.stun > 0);
  for (const unit of stunned) {
    unit.status.stun = 0;
    unit.acted = true;
    floater(unit, '★ STUNNED — skips turn', '#ffd94d', 19);
  }
  const first = alive(g, 'hero').find((u) => !u.acted);
  g.selectedId = first ? first.id : null;
  if (first) g.cursor = { x: first.x, y: first.y };
  refreshHighlights();
  if (!first) await runEnemyPhase();
}

// ---------- Player actions ----------
async function clickTile(tile) {
  if (!tile || g.busy || g.help) return;
  if (!['player'].includes(g.phase)) {
    const occupant = unitAt(g, tile.x, tile.y);
    if (occupant) { g.selectedId = occupant.id; refreshHighlights(); }
    return;
  }
  const occupant = unitAt(g, tile.x, tile.y);
  const unit = selected();
  g.cursor = { ...tile };

  if (g.mode === 'ability' && unit && unit.team === 'hero') {
    if (canUseAbility(g, unit, tile)) {
      g.busy = true;
      g.mode = 'idle';
      refreshHighlights();
      await performAbility(unit, tile);
      g.busy = false;
      await afterHeroAction(unit);
    } else {
      sfx.denied();
      floater(unit, 'No valid target there', '#ff9a8a', 17);
    }
    return;
  }

  // Attack a foe in range.
  if (unit && unit.team === 'hero' && !unit.acted && occupant && occupant.team === 'enemy') {
    const [lo, hi] = attackRange(g, unit);
    const d = dist(unit.x, unit.y, occupant.x, occupant.y);
    if (d >= lo && d <= hi) {
      g.busy = true;
      undoSnapshot = null;
      refreshHighlights();
      await performAttack(unit, occupant);
      g.busy = false;
      await afterHeroAction(unit);
      return;
    }
    // Out of range: inspect the foe instead.
    g.selectedId = occupant.id;
    sfx.select();
    refreshHighlights();
    return;
  }

  // Select a unit.
  if (occupant) {
    g.selectedId = occupant.id;
    g.mode = 'idle';
    sfx.select();
    announce(`${CLASSES[occupant.cls].title}, HP ${occupant.hp} of ${occupant.maxHp}.`);
    refreshHighlights();
    return;
  }

  // Move the selected hero.
  if (unit && unit.team === 'hero' && !unit.moved && !unit.acted) {
    const reach = moveRange(g, unit);
    const node = reach.get(key(tile.x, tile.y));
    if (node && node.path.length > 1) {
      undoSnapshot = { unitId: unit.id, x: unit.x, y: unit.y };
      unit.x = tile.x;
      unit.y = tile.y;
      unit.moved = true;
      g.busy = true;
      refreshHighlights();
      await animateMove(unit, node.path);
      g.busy = false;
      refreshHighlights();
      return;
    }
  }
  sfx.denied();
}

async function handleButton(id) {
  if (id === 'help') { g.help = true; sfx.click(); return; }
  if (id === 'closeHelp') { g.help = false; sfx.click(); return; }
  if (id === 'mute') { view.muted = toggleMute(); sfx.click(); return; }
  if (id === 'restart' || id === 'retry') {
    sfx.click();
    startLevel(g.phase === 'campaign' ? 0 : g.levelIndex, g.phase === 'campaign' ? 0 : levelStartScore);
    return;
  }
  if (id.startsWith('level')) {
    sfx.click();
    startLevel(Number(id.slice(5)), 0);
    return;
  }
  if (id === 'next') {
    sfx.click();
    startLevel(g.levelIndex + 1, g.score);
    return;
  }
  if (g.busy) return;
  const unit = selected();
  if (id === 'endPhase') {
    sfx.click();
    g.phase = 'enemy';
    await runEnemyPhase();
  } else if (id === 'ability' && unit && unit.team === 'hero' && !unit.acted && unit.cooldown === 0) {
    g.mode = g.mode === 'ability' ? 'idle' : 'ability';
    sfx.select();
    refreshHighlights();
  } else if (id === 'wait' && unit && unit.team === 'hero' && !unit.acted) {
    unit.acted = true;
    log(g, `${CLASSES[unit.cls].title} waits.`);
    sfx.click();
    await afterHeroAction(unit);
  } else if (id === 'undo' && undoSnapshot && unit && unit.id === undoSnapshot.unitId && !unit.acted) {
    unit.x = undoSnapshot.x;
    unit.y = undoSnapshot.y;
    unit.moved = false;
    undoSnapshot = null;
    placePixels();
    sfx.click();
    refreshHighlights();
  }
}

// ---------- Input ----------
function toGameCoords(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * VIEW.W,
    y: ((event.clientY - rect.top) / rect.height) * VIEW.H,
  };
}

canvas.addEventListener('pointermove', (event) => {
  view.mouse = toGameCoords(event);
  view.hoverTile = tileAtPixel(view.mouse.x, view.mouse.y);
  view.showCursor = false;
  refreshHighlights();
});
canvas.addEventListener('pointerdown', async (event) => {
  const pos = toGameCoords(event);
  view.mouse = pos;
  const hit = [...view.buttons].reverse()
    .find((b) => b.enabled && pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h);
  if (hit) { await handleButton(hit.id); return; }
  if (g.help) return;
  await clickTile(tileAtPixel(pos.x, pos.y));
});

window.addEventListener('keydown', async (event) => {
  const k = event.key.toLowerCase();
  if (k === '?' || k === 'h') { g.help = !g.help; return; }
  if (g.help) { if (k === 'escape' || k === 'enter') g.help = false; return; }
  if (k === 'm') { view.muted = toggleMute(); return; }
  if (g.busy) return;
  const moves = {
    arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
  };
  if (moves[k]) {
    event.preventDefault();
    view.showCursor = true;
    g.cursor.x = Math.max(0, Math.min(9, g.cursor.x + moves[k][0]));
    g.cursor.y = Math.max(0, Math.min(7, g.cursor.y + moves[k][1]));
    view.hoverTile = { ...g.cursor };
    refreshHighlights();
  } else if (k === 'enter' || k === ' ') {
    event.preventDefault();
    view.showCursor = true;
    await clickTile({ ...g.cursor });
  } else if (k === 'tab') {
    event.preventDefault();
    const ready = alive(g, 'hero').filter((u) => !u.acted);
    if (ready.length) {
      const idx = ready.findIndex((u) => u.id === g.selectedId);
      const next = ready[(idx + 1) % ready.length];
      g.selectedId = next.id;
      g.mode = 'idle';
      g.cursor = { x: next.x, y: next.y };
      view.hoverTile = { ...g.cursor };
      sfx.select();
      refreshHighlights();
    }
  } else if (k === 'e') {
    if (g.phase === 'player') { g.phase = 'enemy'; await runEnemyPhase(); }
  } else if (k === 'escape') {
    g.mode = 'idle';
    refreshHighlights();
  } else if (k === '1') {
    await handleButton('ability');
  } else if (k === '2') {
    await handleButton('wait');
  } else if (k === 'r') {
    await handleButton('restart');
  }
});

// ---------- Screenshot scenes (real, reachable battle states, staged deterministically) ----------
function moveUnit(unit, x, y, hp) {
  unit.x = x;
  unit.y = y;
  if (hp !== undefined) unit.hp = hp;
}
function byClass(cls, occurrence = 0) {
  return g.units.filter((u) => u.cls === cls)[occurrence];
}
// Frozen action FX for staged scenes: big readable combat text + projectiles
// so screenshots show a battle happening, not units standing in a queue.
function sceneFx(floats, shots) {
  for (const [x, y, textValue, color, size, dx = 0, dy = 0] of floats) {
    const c = tileCenter(x, y);
    view.floaters.push({ x: c.x + dx, y: c.y - 80 + dy, text: textValue, color, size: size || 21, life: 99 });
  }
  for (const [x, y, kind, angle] of shots) {
    const c = tileCenter(x, y);
    view.projectiles.push({ x: c.x, y: c.y - 18, kind, angle: angle || 0 });
  }
}

function applyScene(scene) {
  g.banner = null;
  if (scene === 'cover') {
    // Mid-battle at the ford: knight on the bridge facing a poisoned orc, forecast open.
    g.round = 3;
    g.score = 214;
    // Knight holds the bridge mouth with three foes in striking range, so the
    // cover shows a full fan of blue move tiles plus red attack tiles.
    moveUnit(byClass('knight'), 5, 3, 29);
    moveUnit(byClass('archer'), 2, 4, 24);
    moveUnit(byClass('mage'), 3, 5, 18);
    moveUnit(byClass('cleric'), 2, 2, 26);
    moveUnit(byClass('rogue'), 7, 4, 21);
    moveUnit(byClass('orc', 0), 6, 3, 19);
    moveUnit(byClass('goblin', 0), 5, 2, 12);
    moveUnit(byClass('skeleton'), 8, 2, 20);
    moveUnit(byClass('goblin', 1), 5, 4, 18);
    moveUnit(byClass('orc', 1), 8, 5, 27);
    moveUnit(byClass('goblin', 2), 9, 4, 9);
    g.embers = { '6,4': 2, '7,3': 2, '6,1': 2 };
    sceneFx([[6, 3, '-8 POISONED', '#8fe388', 19, -18, -14], [7, 4, 'CRIT 12!', '#ffd94d', 21, 26, 12]],
      [[4, 3, 'fire', 0]]);
    byClass('orc', 0).status.poison = 2;
    byClass('rogue').acted = true;
    g.log = ['Shade’s venom blade bites Orc Brute: 6 damage, POISONED.',
      'Wren hits Goblin Skirmisher for 8.', 'Your move, commander.'];
    g.selectedId = byClass('knight').id;
    view.hoverTile = { x: 6, y: 3 };
    g.cursor = { x: 6, y: 3 };
  } else if (scene === 'volley') {
    // Pinewood ambush: Wren lines up an Arrow Volley on a clustered pack.
    g.round = 4;
    g.score = 486;
    moveUnit(byClass('knight'), 4, 4, 24);
    moveUnit(byClass('archer'), 3, 4, 19);
    moveUnit(byClass('mage'), 6, 5, 22);
    moveUnit(byClass('cleric'), 5, 5, 17);
    moveUnit(byClass('rogue'), 2, 5, 26);
    moveUnit(byClass('warg', 0), 2, 3, 14);
    moveUnit(byClass('warg', 1), 7, 3, 26);
    moveUnit(byClass('orc', 0), 5, 2, 22);
    moveUnit(byClass('goblin', 0), 4, 2, 18);
    moveUnit(byClass('goblin', 1), 6, 2, 11);
    moveUnit(byClass('acolyte'), 5, 1, 22);
    moveUnit(byClass('skeleton', 0), 1, 5, 13);
    moveUnit(byClass('skeleton', 1), 8, 5, 20);
    moveUnit(byClass('orc', 1), 7, 2, 34);
    byClass('warg', 0).status.burn = 1;
    byClass('knight').acted = true;
    g.log = ['Pyra unleashes Fireball!', 'Goblin Skirmisher falls!', 'Wren draws a volley…'];
    g.embers = { '4,1': 2, '6,1': 2, '5,0': 2 };
    sceneFx([[5, 2, '-7', '#ffb35c', 23], [4, 2, '-7', '#ffb35c', 20], [6, 2, '-7', '#ffb35c', 20]],
      [[4, 3, 'arrow', -0.5], [5, 3, 'arrow', -0.35], [6, 3, 'arrow', -0.2]]);
    g.selectedId = byClass('archer').id;
    g.mode = 'ability';
    view.hoverTile = { x: 5, y: 2 };
    g.cursor = { x: 5, y: 2 };
  } else if (scene === 'boss') {
    // Ghorza in the ruined fort, poisoned, Pyra's fireball aimed at the cluster.
    g.round = 5;
    g.score = 812;
    moveUnit(byClass('knight'), 4, 5, 21);
    moveUnit(byClass('archer'), 2, 6, 16);
    moveUnit(byClass('mage'), 5, 5, 22);
    moveUnit(byClass('cleric'), 6, 6, 26);
    moveUnit(byClass('rogue'), 5, 4, 13);
    moveUnit(byClass('ogre'), 4, 3, 41);
    moveUnit(byClass('acolyte', 0), 3, 2, 15);
    moveUnit(byClass('acolyte', 1), 6, 2, 22);
    moveUnit(byClass('orc', 0), 2, 3, 20);
    moveUnit(byClass('orc', 1), 7, 3, 34);
    moveUnit(byClass('skeleton', 0), 1, 1, 20);
    moveUnit(byClass('skeleton', 1), 8, 1, 8);
    moveUnit(byClass('warg', 0), 1, 5, 18);
    moveUnit(byClass('warg', 1), 8, 5, 26);
    moveUnit(byClass('goblin'), 6, 4, 18);
    byClass('ogre').status.poison = 3;
    byClass('ogre').status.burn = 1;
    byClass('rogue').acted = true;
    g.log = ['Shade’s venom blade bites Ghorza the Ogre: POISONED.',
      'Ser Aldric shield-bashes Orc Brute: STUNNED.', 'Pyra gathers fire…'];
    g.embers = { '4,2': 2, '3,3': 2, '5,3': 2, '4,4': 2 };
    sceneFx([[4, 3, 'BURN 9!', '#ff9a3d', 23, -122, -38], [5, 4, 'STUNNED', '#ffd94d', 19, 74, 18]],
      [[4, 4, 'fire', -1.2]]);
    g.selectedId = byClass('mage').id;
    g.mode = 'ability';
    view.hoverTile = { x: 4, y: 3 };
    g.cursor = { x: 4, y: 3 };
  } else if (scene === 'heal') {
    // Pinewood crisis: Mira's Mend aimed at a burning, wounded knight mid-ambush.
    g.round = 6;
    g.score = 640;
    moveUnit(byClass('knight'), 5, 3, 11);
    moveUnit(byClass('archer'), 3, 5, 17);
    moveUnit(byClass('mage'), 6, 5, 14);
    moveUnit(byClass('cleric'), 5, 4, 21);
    moveUnit(byClass('rogue'), 6, 3, 19);
    moveUnit(byClass('warg', 0), 4, 2, 16);
    moveUnit(byClass('warg', 1), 7, 4, 22);
    moveUnit(byClass('orc', 0), 5, 2, 26);
    moveUnit(byClass('goblin', 0), 4, 4, 12);
    moveUnit(byClass('goblin', 1), 7, 2, 15);
    moveUnit(byClass('acolyte'), 6, 1, 18);
    moveUnit(byClass('skeleton', 0), 2, 3, 14);
    moveUnit(byClass('skeleton', 1), 8, 5, 17);
    moveUnit(byClass('orc', 1), 8, 3, 30);
    byClass('knight').status.burn = 2;
    byClass('rogue').status.poison = 2;
    byClass('archer').acted = true;
    g.log = ['Warg mauls Ser Aldric: 9 damage, BURNING!',
      'Shade slips behind the Orc Brute…', 'Mira raises her mace: Mend ready.'];
    sceneFx([[5, 3, '+14 MEND', '#8fe388', 21], [4, 2, '-9', '#ff8a7a', 20]], []);
    g.selectedId = byClass('cleric').id;
    g.mode = 'ability';
    view.hoverTile = { x: 5, y: 3 };
    g.cursor = { x: 5, y: 3 };
  } else if (scene === 'victory') {
    g.round = 7;
    g.score = 1246;
    g.kills = 10;
    g.damageDealt = 312;
    g.stars = 3;
    moveUnit(byClass('knight'), 4, 4, 19);
    moveUnit(byClass('archer'), 3, 5, 16);
    moveUnit(byClass('mage'), 6, 5, 12);
    moveUnit(byClass('cleric'), 5, 5, 22);
    moveUnit(byClass('rogue'), 5, 4, 9);
    for (const enemy of alive(g, 'enemy')) {
      enemy.dead = true;
      enemy.hp = 0;
      enemy.alpha = 0;
    }
    g.phase = 'campaign';
    g.selectedId = byClass('knight').id;
    g.log = ['Ghorza the Ogre falls!', 'Victory in 7 rounds!'];
  }
  placePixels();
  refreshHighlights();
}

// ---------- Boot & loop ----------
const scene = params.get('scene');
const startAt = (scene === 'volley' || scene === 'heal') ? 1 : (scene === 'boss' || scene === 'victory') ? 2 : Number(params.get('level') || 0);
startLevel(Math.max(0, Math.min(2, startAt)), 0, true);
if (scene) applyScene(scene);
view.muted = muted;

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  view.time += dt;
  for (const unit of g.units) {
    if (unit.flash > 0) unit.flash = Math.max(0, unit.flash - dt * 3.2);
    if (unit.dead && unit.alpha > 0) unit.alpha = Math.max(0, unit.alpha - dt * 1.4);
  }
  view.particles = view.particles.filter((p) => (p.life -= dt) > 0);
  for (const p of view.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 260 * dt;
  }
  view.floaters = view.floaters.filter((f) => (f.life -= dt) > 0);
  for (const f of view.floaters) f.y -= 34 * dt;
  shake = Math.max(0, shake - dt * 26);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  }
  draw(ctx, g, view);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Hooks for automated play-testing.
window.__emberfall = {
  state: () => g,
  view: () => view,
  clickTile,
  handleButton,
  startLevel,
};
window.__ready = true;

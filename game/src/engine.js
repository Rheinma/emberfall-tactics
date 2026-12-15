// Emberfall Tactics — game engine: state, movement, combat, abilities, status effects and enemy AI.
// Pure logic only; main.js animates the events these functions return.
import { CLASSES, COLS, LEVELS, ROWS, TERRAIN } from './data.js';

let nextId = 1;

// Small seeded RNG so a given seed always plays the same battle (screenshots, replays, tests).
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function newGame(levelIndex, seed = 1, carryScore = 0) {
  const level = LEVELS[levelIndex];
  const units = [];
  const spawn = ([cls, x, y]) => {
    const c = CLASSES[cls];
    units.push({
      id: nextId++, cls, team: c.team, x, y, hp: c.hp, maxHp: c.hp,
      moved: false, acted: false, cooldown: 0,
      status: { stun: 0, poison: 0, burn: 0 },
      facing: c.team === 'hero' ? 1 : -1, flash: 0, alpha: 1, lunge: 0, dead: false,
    });
  };
  level.heroes.forEach(spawn);
  level.enemies.forEach(spawn);
  return {
    levelIndex, level, units, rng: makeRng(seed), seed,
    round: 1, phase: 'player', score: carryScore, kills: 0, damageDealt: 0,
    selectedId: null, mode: 'idle', cursor: { x: level.heroes[0][1], y: level.heroes[0][2] },
    hover: null, log: [level.intro], banner: null, busy: false, help: false,
    forecast: null, lastEvents: [], embers: {},
  };
}

export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const terrainAt = (g, x, y) => TERRAIN[g.level.map[y][x]];
export const tileChar = (g, x, y) => g.level.map[y][x];
export const unitAt = (g, x, y) => g.units.find((u) => !u.dead && u.x === x && u.y === y) || null;
export const byId = (g, id) => g.units.find((u) => u.id === id) || null;
export const alive = (g, team) => g.units.filter((u) => !u.dead && u.team === team);
export const dist = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);
export const key = (x, y) => `${x},${y}`;

export function log(g, line) {
  g.log.push(line);
  if (g.log.length > 40) g.log.shift();
}

// Effective attack range: ranged units on a hill reach one tile farther.
export function attackRange(g, unit, x = unit.x, y = unit.y) {
  const [lo, hi] = CLASSES[unit.cls].range;
  const hillBonus = hi > 1 && tileChar(g, x, y) === 'H' ? 1 : 0;
  return [lo, hi + hillBonus];
}

export function tilesInRange(g, x, y, lo, hi) {
  const out = [];
  for (let ty = 0; ty < ROWS; ty++) {
    for (let tx = 0; tx < COLS; tx++) {
      const d = dist(x, y, tx, ty);
      if (d >= lo && d <= hi) out.push({ x: tx, y: ty });
    }
  }
  return out;
}

// Dijkstra over terrain costs. Enemies block passage; allies can be passed but not stopped on.
export function moveRange(g, unit) {
  const budget = CLASSES[unit.cls].move;
  const best = new Map();
  const start = key(unit.x, unit.y);
  best.set(start, { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] });
  const queue = [best.get(start)];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const terrain = terrainAt(g, nx, ny);
      if (!terrain.passable) continue;
      const occupant = unitAt(g, nx, ny);
      if (occupant && occupant.team !== unit.team) continue;
      const cost = cur.cost + terrain.moveCost;
      if (cost > budget) continue;
      const k = key(nx, ny);
      if (best.has(k) && best.get(k).cost <= cost) continue;
      const node = { x: nx, y: ny, cost, path: [...cur.path, { x: nx, y: ny }] };
      best.set(k, node);
      queue.push(node);
    }
  }
  // Cannot end on another unit's tile.
  for (const [k, node] of best) {
    const occupant = unitAt(g, node.x, node.y);
    if (occupant && occupant.id !== unit.id) best.delete(k);
  }
  return best;
}

function defenceOf(g, unit) {
  let def = CLASSES[unit.cls].def + terrainAt(g, unit.x, unit.y).def;
  if (unit.team === 'hero') {
    const guarded = g.units.some((u) => !u.dead && u.cls === 'knight' && u.id !== unit.id
      && dist(u.x, u.y, unit.x, unit.y) === 1);
    if (guarded) def += 1;
  }
  return def;
}

export function forecast(g, attacker, defender) {
  const ac = CLASSES[attacker.cls];
  let atk = ac.atk + (tileChar(g, attacker.x, attacker.y) === 'H' ? 2 : 0);
  let backstab = false;
  if (attacker.cls === 'rogue') {
    backstab = g.units.some((u) => !u.dead && u.team === 'hero' && u.id !== attacker.id
      && dist(u.x, u.y, defender.x, defender.y) === 1);
    if (backstab) atk += 4;
  }
  let def = defenceOf(g, defender);
  if (attacker.cls === 'mage') def = Math.floor(def / 2);
  const damage = Math.max(1, atk - def);
  let hit = 90 - terrainAt(g, defender.x, defender.y).avoid;
  if (attacker.cls === 'archer' && tileChar(g, attacker.x, attacker.y) === 'H') hit += 10;
  hit = Math.max(50, Math.min(100, hit));
  const crit = attacker.cls === 'rogue' ? 30 : 10;
  // Counterattack forecast if the defender survives and can reach back.
  let counter = null;
  const [lo, hi] = attackRange(g, defender);
  const d = dist(attacker.x, attacker.y, defender.x, defender.y);
  if (defender.status.stun === 0 && d >= lo && d <= hi) {
    const cAtk = CLASSES[defender.cls].atk + (tileChar(g, defender.x, defender.y) === 'H' ? 2 : 0);
    counter = {
      damage: Math.max(1, Math.floor((cAtk - defenceOf(g, attacker)) * 0.6)),
      hit: Math.max(50, Math.min(100, 90 - terrainAt(g, attacker.x, attacker.y).avoid)),
    };
  }
  return { damage, hit, crit, counter, backstab, kills: damage >= defender.hp };
}

function applyDamage(g, target, amount, events, source) {
  target.hp = Math.max(0, target.hp - amount);
  target.flash = 1;
  if (source && source.team === 'hero' && target.team === 'enemy') {
    g.damageDealt += amount;
    g.score += amount;
  }
  const killed = target.hp <= 0 && !target.dead;
  if (killed) {
    target.dead = true;
    if (target.team === 'enemy') { g.kills += 1; g.score += 50; }
    log(g, `${CLASSES[target.cls].title} falls!`);
  }
  events.push({ type: 'damage', unit: target, amount, killed });
  return killed;
}

// Resolve a basic attack (and a possible counter). Returns animation events.
export function doAttack(g, attacker, defender) {
  const events = [];
  const f = forecast(g, attacker, defender);
  attacker.facing = defender.x >= attacker.x ? 1 : -1;
  attacker.acted = true;
  const roll = g.rng() * 100;
  if (roll > f.hit) {
    events.push({ type: 'miss', unit: defender });
    log(g, `${CLASSES[attacker.cls].title} attacks ${CLASSES[defender.cls].title} — miss!`);
  } else {
    const crit = g.rng() * 100 < f.crit;
    const dmg = crit ? Math.floor(f.damage * 1.5) : f.damage;
    log(g, `${CLASSES[attacker.cls].title} hits ${CLASSES[defender.cls].title} for ${dmg}${crit ? ' CRIT' : ''}.`);
    const killed = applyDamage(g, defender, dmg, events, attacker);
    events[events.length - 1].crit = crit;
    if (!killed && f.counter) {
      defender.facing = attacker.x >= defender.x ? 1 : -1;
      if (g.rng() * 100 <= f.counter.hit) {
        log(g, `${CLASSES[defender.cls].title} counters for ${f.counter.damage}.`);
        applyDamage(g, attacker, f.counter.damage, events, defender);
        events.push({ type: 'counter', unit: defender });
      } else {
        events.push({ type: 'miss', unit: attacker });
        log(g, `${CLASSES[defender.cls].title} counters — miss!`);
      }
    }
  }
  checkEnd(g);
  return events;
}

export function abilityTiles(g, unit) {
  const ability = CLASSES[unit.cls].ability;
  if (!ability) return [];
  return tilesInRange(g, unit.x, unit.y, ability.range[0], ability.range[1]);
}

// Tiles an area ability splashes when aimed at (x, y).
export function splashTiles(abilityId, x, y) {
  if (abilityId === 'volley' || abilityId === 'fireball' || abilityId === 'hexfire') {
    return [{ x, y }, { x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 }]
      .filter((t) => inBounds(t.x, t.y));
  }
  return [{ x, y }];
}

// Use the signature ability. target is {x, y}; validity is checked by the caller / canUseAbility.
export function doAbility(g, unit, target) {
  const ability = CLASSES[unit.cls].ability;
  const events = [{ type: 'ability', unit, ability, target }];
  unit.acted = true;
  unit.cooldown = ability.cooldown;
  unit.facing = target.x >= unit.x ? 1 : -1;
  const foe = unitAt(g, target.x, target.y);
  switch (ability.id) {
    case 'bash':
      log(g, `Ser Aldric shield-bashes ${CLASSES[foe.cls].title}: 6 damage and STUNNED.`);
      applyDamage(g, foe, 6, events, unit);
      if (!foe.dead) { foe.status.stun = 1; events.push({ type: 'status', unit: foe, text: 'STUNNED', color: '#ffd94d' }); }
      break;
    case 'poison':
      log(g, `Shade's venom blade bites ${CLASSES[foe.cls].title}: 6 damage, POISONED.`);
      applyDamage(g, foe, 6, events, unit);
      if (!foe.dead) { foe.status.poison = 3; events.push({ type: 'status', unit: foe, text: 'POISONED', color: '#8fe388' }); }
      break;
    case 'heal': {
      const healed = Math.min(14, foe.maxHp - foe.hp);
      foe.hp += healed;
      foe.status.poison = 0;
      foe.status.burn = 0;
      log(g, `Sister Mira mends ${CLASSES[foe.cls].title} for ${healed} HP.`);
      events.push({ type: 'heal', unit: foe, amount: healed });
      break;
    }
    case 'volley':
    case 'fireball':
    case 'hexfire': {
      const dmg = ability.id === 'fireball' ? 9 : 7;
      const victimTeam = unit.team === 'hero' ? 'enemy' : 'hero';
      log(g, `${CLASSES[unit.cls].title} unleashes ${ability.name}!`);
      for (const t of splashTiles(ability.id, target.x, target.y)) {
        // Emberfall: fire magic ignites the ground itself. Ember tiles burn
        // anyone who starts a phase on them and spread into forest.
        if (ability.id !== 'volley' && terrainAt(g, t.x, t.y).passable) {
          g.embers[key(t.x, t.y)] = 2;
        }
        const victim = unitAt(g, t.x, t.y);
        if (victim && victim.team === victimTeam) {
          applyDamage(g, victim, dmg, events, unit);
          if (ability.id === 'fireball' && !victim.dead) {
            victim.status.burn = 2;
            events.push({ type: 'status', unit: victim, text: 'BURNING', color: '#ff9a3d' });
          }
        }
      }
      break;
    }
    case 'slam': {
      log(g, 'Ghorza slams the ground!');
      for (const hero of alive(g, 'hero')) {
        if (dist(hero.x, hero.y, unit.x, unit.y) === 1) applyDamage(g, hero, 8, events, unit);
      }
      break;
    }
    default:
      break;
  }
  checkEnd(g);
  return events;
}

export function canUseAbility(g, unit, target) {
  const ability = CLASSES[unit.cls].ability;
  if (!ability || unit.cooldown > 0 || unit.acted) return false;
  const d = dist(unit.x, unit.y, target.x, target.y);
  if (d < ability.range[0] || d > ability.range[1]) return false;
  const occupant = unitAt(g, target.x, target.y);
  if (ability.target === 'enemy') return !!occupant && occupant.team !== unit.team;
  if (ability.target === 'ally') return !!occupant && occupant.team === unit.team && occupant.hp < occupant.maxHp;
  if (ability.id === 'slam') return true;
  // Area abilities need at least one victim in the splash.
  const victimTeam = unit.team === 'hero' ? 'enemy' : 'hero';
  return splashTiles(ability.id, target.x, target.y)
    .some((t) => { const v = unitAt(g, t.x, t.y); return v && v.team === victimTeam; });
}

export function checkEnd(g) {
  if (g.phase === 'won' || g.phase === 'lost' || g.phase === 'campaign') return g.phase;
  if (alive(g, 'enemy').length === 0) {
    g.phase = g.levelIndex >= LEVELS.length - 1 ? 'campaign' : 'won';
    const roundBonus = Math.max(0, (g.level.parRounds + 2 - g.round) * 25);
    const survivorBonus = alive(g, 'hero').length * 20;
    g.score += 100 + roundBonus + survivorBonus;
    g.stars = 1 + (g.round <= g.level.parRounds ? 1 : 0) + (alive(g, 'hero').length >= 4 ? 1 : 0);
    log(g, `Victory in ${g.round} rounds! +${100 + roundBonus + survivorBonus} bonus.`);
  } else if (alive(g, 'hero').length === 0) {
    g.phase = 'lost';
    log(g, 'The party has fallen…');
  }
  return g.phase;
}

// Start-of-phase upkeep for one team: status ticks, fort/cleric healing, cooldowns, fresh actions.
// Returns events so the UI can float the numbers.
export function beginPhase(g, team) {
  const events = [];
  for (const unit of alive(g, team)) {
    unit.moved = false;
    unit.acted = false;
    if (unit.cooldown > 0) unit.cooldown -= 1;
    if (unit.status.poison > 0) {
      unit.status.poison -= 1;
      log(g, `${CLASSES[unit.cls].title} suffers 4 poison damage.`);
      applyDamage(g, unit, 4, events, null);
      events.push({ type: 'status', unit, text: 'POISON -4', color: '#8fe388' });
    }
    if (!unit.dead && unit.status.burn > 0) {
      unit.status.burn -= 1;
      log(g, `${CLASSES[unit.cls].title} burns for 3.`);
      applyDamage(g, unit, 3, events, null);
      events.push({ type: 'status', unit, text: 'BURN -3', color: '#ff9a3d' });
    }
    if (!unit.dead && g.embers[key(unit.x, unit.y)] > 0) {
      log(g, `${CLASSES[unit.cls].title} stands in embers and burns for 4.`);
      applyDamage(g, unit, 4, events, null);
      if (!unit.dead) unit.status.burn = Math.max(unit.status.burn, 1);
      events.push({ type: 'status', unit, text: 'EMBER -4', color: '#ff7a2d' });
    }
    if (!unit.dead && tileChar(g, unit.x, unit.y) === 'T' && unit.hp < unit.maxHp) {
      const healed = Math.min(4, unit.maxHp - unit.hp);
      unit.hp += healed;
      events.push({ type: 'heal', unit, amount: healed });
    }
    if (!unit.dead && unit.team === 'hero' && unit.cls !== 'cleric' && unit.hp < unit.maxHp) {
      const nearCleric = g.units.some((u) => !u.dead && u.cls === 'cleric'
        && dist(u.x, u.y, unit.x, unit.y) === 1);
      if (nearCleric) {
        const healed = Math.min(2, unit.maxHp - unit.hp);
        unit.hp += healed;
        events.push({ type: 'heal', unit, amount: healed });
      }
    }
  }
  if (team === 'player') {
    // Embers spread into adjacent forest, then burn down.
    const fresh = {};
    for (const [k, rounds] of Object.entries(g.embers)) {
      const [x, y] = k.split(',').map(Number);
      for (const t of [{x:x+1,y},{x:x-1,y},{x,y:y+1},{x,y:y-1}]) {
        if (inBounds(t.x, t.y) && tileChar(g, t.x, t.y) === 'F' && !g.embers[key(t.x, t.y)]) {
          fresh[key(t.x, t.y)] = 2;
        }
      }
      if (rounds > 1) fresh[k] = rounds - 1;
    }
    g.embers = fresh;
  }
  checkEnd(g);
  return events;
}

// ---------- Enemy AI ----------
// Scores every (reachable tile, action) pair and returns the best plan. Deterministic:
// ties break toward staying put, then toward better terrain, so replays are stable.
export function aiPlan(g, unit) {
  const heroes = alive(g, 'hero');
  if (!heroes.length) return { path: [{ x: unit.x, y: unit.y }], action: { kind: 'wait' } };
  const reach = moveRange(g, unit);
  const cls = CLASSES[unit.cls];
  let best = null;

  const consider = (score, node, action) => {
    const stayBonus = node.x === unit.x && node.y === unit.y ? 0.5 : 0;
    const terrainBonus = terrainAt(g, node.x, node.y).def * 1.5
      + terrainAt(g, node.x, node.y).avoid / 10;
    const total = score + stayBonus + terrainBonus;
    if (!best || total > best.total) best = { total, path: node.path, action, dest: { x: node.x, y: node.y } };
  };

  for (const node of reach.values()) {
    // Basic attacks from this tile.
    const [lo, hi] = attackRange(g, unit, node.x, node.y);
    for (const hero of heroes) {
      const d = dist(node.x, node.y, hero.x, hero.y);
      if (d < lo || d > hi) continue;
      const ghost = { ...unit, x: node.x, y: node.y };
      const f = forecast(g, ghost, hero);
      let score = f.damage * (f.hit / 100) * 3;
      if (f.damage >= hero.hp) score += 60; // secure the kill
      score += (1 - hero.hp / hero.maxHp) * 12; // focus the wounded
      if (hero.cls === 'cleric' || hero.cls === 'mage') score += 6; // hunt the squishy backline
      if (f.counter) score -= f.counter.damage * (f.counter.hit / 100) * 1.6;
      if (unit.cls === 'warg' || unit.cls === 'goblin') score += (1 - hero.hp / hero.maxHp) * 14;
      consider(score, node, { kind: 'attack', targetId: hero.id });
    }
    // Signature abilities.
    const ability = cls.ability;
    if (ability && unit.cooldown === 0) {
      if (ability.id === 'hexfire') {
        for (const t of tilesInRange(g, node.x, node.y, ability.range[0], ability.range[1])) {
          const victims = splashTiles('hexfire', t.x, t.y)
            .map((s) => unitAt(g, s.x, s.y))
            .filter((v) => v && v.team === 'hero');
          if (!victims.length) continue;
          let score = victims.length * 21;
          if (victims.some((v) => v.hp <= 7)) score += 45;
          consider(score, node, { kind: 'ability', target: t });
        }
      }
      if (ability.id === 'slam') {
        const adjacent = heroes.filter((h) => dist(node.x, node.y, h.x, h.y) === 1);
        if (adjacent.length >= 2 || (adjacent.length === 1 && adjacent[0].hp <= 8)) {
          consider(adjacent.length * 26 + 10, node, { kind: 'ability', target: { x: node.x, y: node.y } });
        }
      }
    }
    // No attack from here: advance toward the nearest hero (ranged units keep a gap).
    const nearest = Math.min(...heroes.map((h) => dist(node.x, node.y, h.x, h.y)));
    const idealGap = cls.range[1] > 1 ? 2 : 1;
    const advance = -Math.abs(nearest - idealGap) * 4 - nearest * 0.6;
    consider(advance, node, { kind: 'wait' });
  }
  return best;
}

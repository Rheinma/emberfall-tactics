// Emberfall Tactics — static game data: terrain, unit classes and the three campaign maps.
// Everything is plain data so the engine, the renderer and the AI all read the same truth.

export const COLS = 10;
export const ROWS = 8;

export const TERRAIN = {
  '.': { name: 'Plains', moveCost: 1, def: 0, avoid: 0, passable: true, blurb: 'Open ground.' },
  '=': { name: 'Road', moveCost: 1, def: 0, avoid: 0, passable: true, blurb: 'A worn road.' },
  F: { name: 'Forest', moveCost: 2, def: 2, avoid: 15, passable: true, blurb: '+2 DEF, +15 avoid. Costs 2 to enter.' },
  H: { name: 'Hill', moveCost: 2, def: 1, avoid: 10, passable: true, blurb: '+1 DEF, +10 avoid, +1 range for ranged units, +2 ATK.' },
  T: { name: 'Fort', moveCost: 1, def: 3, avoid: 10, passable: true, blurb: '+3 DEF, +10 avoid, heals 4 HP each round.' },
  '~': { name: 'River', moveCost: 99, def: 0, avoid: 0, passable: false, blurb: 'Too deep to cross. Use the bridge.' },
  M: { name: 'Mountain', moveCost: 99, def: 0, avoid: 0, passable: false, blurb: 'Impassable peaks.' },
};

// Unit classes. range is [min, max] in Manhattan tiles. ability is the signature skill.
export const CLASSES = {
  knight: {
    name: 'Knight', title: 'Ser Aldric', team: 'hero', hp: 36, atk: 10, def: 4, move: 4, range: [1, 1], speed: 5,
    weapon: 'sword', color: '#3f6fd8', accent: '#d9b45b', skin: '#f0c297',
    ability: { id: 'bash', name: 'Shield Bash', icon: '🛡', cooldown: 3, range: [1, 1], target: 'enemy',
      blurb: 'Slam for 6 damage and STUN: the foe loses its next turn.' },
    passive: 'Guardian: adjacent allies gain +1 DEF.',
  },
  archer: {
    name: 'Archer', title: 'Wren', team: 'hero', hp: 24, atk: 9, def: 1, move: 4, range: [2, 3], speed: 8,
    weapon: 'bow', color: '#3d9e63', accent: '#8a5a33', skin: '#e8b088',
    ability: { id: 'volley', name: 'Arrow Volley', icon: '🏹', cooldown: 3, range: [2, 4], target: 'tile',
      blurb: 'Rain arrows on a tile and its neighbours for 7 damage. No counter.' },
    passive: 'Deadeye: +10 hit chance from a hill.',
  },
  mage: {
    name: 'Mage', title: 'Pyra', team: 'hero', hp: 22, atk: 11, def: 0, move: 3, range: [1, 2], speed: 6,
    weapon: 'staff', color: '#8b46c7', accent: '#ff9a3d', skin: '#f4cfa8',
    ability: { id: 'fireball', name: 'Fireball', icon: '🔥', cooldown: 3, range: [1, 3], target: 'tile',
      blurb: 'Explode a plus-shaped area for 9 damage, BURN, and ignite ember tiles that spread fire.' },
    passive: 'Ignores half of enemy DEF.',
  },
  cleric: {
    name: 'Cleric', title: 'Sister Mira', team: 'hero', hp: 26, atk: 7, def: 2, move: 4, range: [1, 2], speed: 7,
    weapon: 'mace', color: '#e8e3d5', accent: '#d9b45b', skin: '#c98a5e',
    ability: { id: 'heal', name: 'Mend', icon: '✚', cooldown: 2, range: [0, 3], target: 'ally',
      blurb: 'Restore 14 HP to an ally and cleanse poison and burn.' },
    passive: 'Radiance: adjacent allies heal 2 HP each round.',
  },
  rogue: {
    name: 'Rogue', title: 'Shade', team: 'hero', hp: 26, atk: 9, def: 1, move: 6, range: [1, 1], speed: 10,
    weapon: 'dagger', color: '#37414f', accent: '#57c7b8', skin: '#e0a878',
    ability: { id: 'poison', name: 'Venom Blade', icon: '☠', cooldown: 3, range: [1, 1], target: 'enemy',
      blurb: 'Strike for 6 damage and POISON (4/round, 3 rounds).' },
    passive: 'Backstab: +4 damage when the foe is beside another hero. +20 crit.',
  },
  goblin: {
    name: 'Goblin', title: 'Goblin Skirmisher', team: 'enemy', hp: 18, atk: 7, def: 0, move: 5, range: [1, 1], speed: 9,
    weapon: 'dagger', color: '#6da544', accent: '#8a5a33', skin: '#8fbf5f',
    ability: null, passive: 'Fast and spiteful.',
  },
  orc: {
    name: 'Orc Brute', title: 'Orc Brute', team: 'enemy', hp: 34, atk: 11, def: 2, move: 4, range: [1, 1], speed: 4,
    weapon: 'axe', color: '#7a4a2b', accent: '#b8bcc4', skin: '#5f9e4d',
    ability: null, passive: 'Hits like a falling tree.',
  },
  skeleton: {
    name: 'Skeleton', title: 'Skeleton Archer', team: 'enemy', hp: 20, atk: 8, def: 1, move: 4, range: [2, 3], speed: 6,
    weapon: 'bow', color: '#cfd3d8', accent: '#5a6270', skin: '#eef0ea',
    ability: null, passive: 'Already dead. Hard to discourage.',
  },
  acolyte: {
    name: 'Dark Acolyte', title: 'Dark Acolyte', team: 'enemy', hp: 22, atk: 10, def: 0, move: 3, range: [1, 2], speed: 6,
    weapon: 'staff', color: '#4a2a63', accent: '#c44bd8', skin: '#b8a8c8',
    ability: { id: 'hexfire', name: 'Hexfire', icon: '✦', cooldown: 3, range: [1, 3], target: 'tile',
      blurb: 'Burst of dark fire: 7 damage in a plus shape.' },
    passive: 'Keeps its distance and burns clusters.',
  },
  warg: {
    name: 'Warg', title: 'Warg Rider', team: 'enemy', hp: 26, atk: 9, def: 1, move: 6, range: [1, 1], speed: 9,
    weapon: 'spear', color: '#5d5148', accent: '#a33b3b', skin: '#7d8f57',
    ability: null, passive: 'Charges the weakest hero it can reach.',
  },
  ogre: {
    name: 'Ogre Warlord', title: 'Ghorza the Ogre', team: 'enemy', hp: 68, atk: 14, def: 3, move: 3, range: [1, 1], speed: 3,
    weapon: 'club', color: '#8a6a45', accent: '#c0392b', skin: '#a8b06a', boss: true,
    ability: { id: 'slam', name: 'Ground Slam', icon: '💥', cooldown: 3, range: [1, 1], target: 'tile',
      blurb: 'Smashes the ground: 8 damage to every hero beside Ghorza.' },
    passive: 'Boss. Bring everyone. Focus fire.',
  },
};

export const LEVELS = [
  {
    name: 'Level 1 · Ember Ford',
    objective: 'Rout the raiders at the river crossing.',
    intro: 'Raiders hold the ford. Take the bridge, use the forest and the fort, and rout them all!',
    map: [
      '....~~....',
      '.FF.~~.FF.',
      '.F..==..H.',
      '....==....',
      '.H..==.TT.',
      '....~~....',
      '.FF.~~.F..',
      '....~~....',
    ],
    heroes: [
      ['knight', 3, 3], ['archer', 2, 5], ['mage', 1, 4], ['cleric', 2, 2], ['rogue', 3, 4],
    ],
    enemies: [
      ['goblin', 6, 2], ['goblin', 7, 5], ['orc', 8, 3], ['skeleton', 9, 1], ['goblin', 6, 6], ['orc', 8, 5],
    ],
    parRounds: 6,
  },
  {
    name: 'Level 2 · The Pinewood Ambush',
    objective: 'Survive the ambush — rout every attacker.',
    intro: 'The pinewood erupts: wargs on the flanks, an acolyte behind the trees. Forest cover is your friend.',
    map: [
      'FF..HH..FF',
      'F...FF...F',
      '..F....F..',
      '.H..TT..H.',
      '....TT....',
      '..F....F..',
      '.FF.MM.FF.',
      '....MM....',
    ],
    heroes: [
      ['knight', 4, 4], ['archer', 3, 6], ['mage', 6, 6], ['cleric', 5, 5], ['rogue', 4, 6],
    ],
    enemies: [
      ['warg', 0, 3], ['warg', 9, 3], ['goblin', 1, 1], ['goblin', 8, 1], ['orc', 4, 1],
      ['acolyte', 5, 0], ['skeleton', 0, 6], ['skeleton', 9, 6], ['orc', 6, 2],
    ],
    parRounds: 7,
  },
  {
    name: 'Level 3 · Ghorza’s Last Stand',
    objective: 'Defeat Ghorza the Ogre and her warband.',
    intro: 'Ghorza holds the ruined fort. Stun her, poison her, burn her — and never cluster beside her club.',
    map: [
      '..FF..FF..',
      '.H......H.',
      '...TTTT...',
      '.F.T..T.F.',
      '...TTTT...',
      '..H....H..',
      '.FF.==.FF.',
      '....==....',
    ],
    heroes: [
      ['knight', 4, 7], ['archer', 2, 6], ['mage', 7, 6], ['cleric', 5, 7], ['rogue', 6, 7],
    ],
    enemies: [
      ['ogre', 4, 3], ['acolyte', 3, 2], ['acolyte', 6, 2], ['orc', 2, 3], ['orc', 7, 3],
      ['skeleton', 1, 1], ['skeleton', 8, 1], ['warg', 0, 5], ['warg', 9, 5], ['goblin', 5, 4],
    ],
    parRounds: 8,
  },
];

export const HELP_LINES = [
  'Click a hero (or Tab) to select. Blue tiles = move, red = attack range.',
  'Move and act in any order: attack, use the signature ability (keys 1 / 2), or Wait.',
  'Hover an enemy to preview damage, hit chance and the counterattack.',
  'Forest and forts protect you. Hills extend ranged attacks. Rivers block movement.',
  'Stun skips a turn. Poison and burn tick each round. Mend cleanses both.',
  'Fire magic ignites ember tiles: they burn units standing on them and spread through forest.',
  'Keyboard: arrows/WASD move the cursor, Enter confirm, Tab next hero, E end phase, Esc cancel.',
  'Rout every enemy to win the level. Clear all 3 levels for the campaign crown.',
];

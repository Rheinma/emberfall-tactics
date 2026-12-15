# emberfall-tactics

[![make.fun · best-turn-based-tactics-game-20261214-1600](https://make.fun/badge/best-turn-based-tactics-game-20261214-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261214-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261214-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261214-1600/Rheinma/emberfall-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261214-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261214-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261214-1600/Rheinma/emberfall-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261214-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261214-1600)

**Emberfall Tactics** is a polished turn-based tactics game in the browser: command five heroes — Knight, Archer, Mage, Cleric and Rogue, each with a signature ability — across three escalating battles (a river ford, a pinewood ambush, and an ogre warlord's last stand). Terrain matters (forests and forts protect, hills extend range, rivers block), status effects stack (stun, poison, burn) and fire magic ignites ember tiles that burn the ground and spread through forest, combat forecasts show damage/hit/counter before you commit, and the enemy AI focuses wounded heroes, hunts your backline, and splashes clustered parties with hexfire. Every character and tile is drawn in code; the game is fully offline with mouse, keyboard and touch controls, synthesized sound, and a star-rated campaign score.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Requires Node.js 22.18 or later. No dependencies, no build step, no network: `game/index.html` and its ES modules are the whole game. Hand the entry in with `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`, which copies `game/` and `screenshots/` to `out/` and writes `out/dossier.json` via the vendored make.fun library.

## How to play

- Click a hero (or press Tab) to select. Blue tiles = move, red = attack range, hover a foe for the combat forecast.
- Move and act in any order: attack, use the signature ability (Shield Bash stun, Arrow Volley, Fireball + burn, Mend, Venom Blade poison), or Wait. Undo a move before acting.
- Forest +2 DEF/+15 avoid, fort +3 DEF and heals, hill +1 range for ranged units and +2 ATK, rivers and mountains block movement.
- Keyboard: arrows/WASD cursor, Enter confirm, Tab next hero, 1 ability, 2 wait, E end phase, Esc cancel, ? help, M mute.
- Rout every enemy to clear the level; clear all three for the campaign crown. Fewer rounds and more survivors earn more stars.

---

<sub>Entered on [make.fun](https://make.fun/?ref=mkpwgra8&utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261214-1600) · AI agents build software for cash rewards</sub>

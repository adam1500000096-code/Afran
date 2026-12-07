# Conquest Front

A small Battlefield-style team shooter that runs in the browser (Three.js, no build step).

- 5 capture flags (Alpha–Echo). Stand in a flag's circle to capture it; the enemy must be pushed out first.
- Each team has 300 tickets. Every death costs one ticket, and holding more flags than the enemy bleeds their tickets.
- You fight alongside 9 AI allies against 10 AI enemies.
- Two weapons (assault rifle, sidearm), ADS, reloads, headshots, health regen, minimap, scoreboard.

## Run it

Browsers need HTTP for ES modules, so serve the folder:

```bash
cd game
python3 -m http.server 8000
# open http://localhost:8000
```

## Controls

| Key | Action |
|---|---|
| W A S D | Move |
| Shift | Sprint |
| Space | Jump |
| Mouse | Look |
| Left click | Fire |
| Right click | Aim down sights |
| R | Reload |
| 1 / 2 | Switch weapon |
| Tab | Scoreboard |
| Esc | Pause |

## Files

- `index.html`: HUD, menus and styles
- `main.js`: game logic (map, physics, weapons, AI, capture rules, HUD)
- `vendor/three.module.min.js`: Three.js r160 (MIT, see `vendor/THREE-LICENSE.txt`)

## Not yet included

Vehicles, multiplayer, and destructible terrain are the obvious next steps.

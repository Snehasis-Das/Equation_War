# Equation War

A single-player, offline pixel-art artillery duel where your attack is `y = f(x)`.
You always move first. One hit wins.

## Run it

You need Node.js 20.19+ or 22.12+.

```bash
npm install      # first time only (needs internet)
npm run dev      # opens http://localhost:5173
```

After the install, the game runs fully offline. Fonts, art and sound are all local.

## Rules as built

- (0, 0) is the centre of the arena. h/2 and w/2 are shown in the top bar.
- Equations are plotted exactly as written: y = x goes through the origin.
- Your curve is swept from x = -w/2 to w/2. The rival's is swept the other way.
- A curve starts where it first comes inside the arena. After that, touching
  y = ±h/2 ends it.
- A curve must begin on the shooter's half (x ≤ 0 for you). Without this, a
  near-vertical line could drop in beside the enemy and skip every obstacle.
  The check is in `src/game/trace.js` (the `'late'` result).
- A curve stops at the first solid pixel and blows a hole there.
- The arena is the area between the top bar and the equation console, so
  nothing is hidden behind the controls.
- Coordinates are in grid units (arena height = 24). Settings can switch to
  screen pixels.

## Keys

Enter fires, Up/Down recall old equations, Esc pauses.
In full screen the browser uses the first Esc to leave full screen; F11 also toggles it.

## Where things live

- `src/math/parser.js` – equation parser (no eval)
- `src/math/vocabulary.js` – everything a player may type
- `src/game/` – curve tracing, terrain, rival, pixel art, rendering
- `src/audio/sound.js` – synthesized sound and music
- `src/components/`, `src/styles.css` – interface

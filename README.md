# Penguin Knockout

An arctic arcade whack-a-mole. Penguins pop up from the ice — knock them out before they duck back down.
No build step, no dependencies: plain HTML, CSS and ES modules on a `<canvas>`.

## Play

Serve the folder with any static file server and open `index.html`:

```sh
python3 -m http.server 3000
```

## Rules

- 60 seconds per round. Every knockout scores `10 × combo`.
- Consecutive hits grow the combo (up to ×10). A penguin that escapes, or a swing at an empty hole, resets it.
- Golden penguins are worth `25 × combo` and add 2 seconds.
- The grumpy walrus costs 20 points and breaks your combo. Leave it alone.
- Your best score is saved in the browser.

## Controls

- Mouse or tap on a penguin.
- Keys `1`–`9` knock out the holes in reading order.
- `Esc` or `P` pauses, `Space`/`Enter` starts or resumes.

## Files

- `index.html` — markup, HUD and overlays
- `css/style.css` — theme and responsive layout
- `js/config.js` — playfield geometry and round rules
- `js/game.js` — state machine, spawning, scoring, input
- `js/render.js` — canvas painting (penguins, walrus, ice, effects)
- `js/audio.js` — synthesized sound effects (Web Audio)

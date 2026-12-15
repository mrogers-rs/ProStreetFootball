# Pro Street Football

Arcade 5-on-5 street football for phones, in 3D. Call a play, hike, tap a receiver to throw, then juke, spin and turbo your way to the end zone. Style moves fill the Hype meter; when it's full, tap HYPE for six seconds where nobody can bring your runner down.

- Portrait, touch controls: floating stick bottom-left, action buttons bottom-right, tap receivers to pass.
- 6 offensive plays, 4 defenses, 3 courts (The Lot, Rooftop, Sandlot), 3 difficulties (Rookie, Pro, Legend), games to 14, 21 or 35.
- Keyboard for desktop testing: arrows/WASD move, Shift turbo, Space juke/dive, K spin/switch, 1-3 pass, Enter hike, H hype, P pause.

## How it's built
- `public/game.js`: the game (rules, AI, controls, HUD). The simulation runs in yards on a flat field.
- `public/render3d.js`: the 3D view with Three.js. Players are built and animated in code (helmets, pads, jerseys, run/juke/spin/dive/tackle poses); no model files.
- `public/vendor/three.min.js`: Three.js r187 (MIT, see `three-LICENSE.txt`), bundled once with esbuild so the site still has no build step.

## Deploy
Static site in `public/`, no build step. Cloudflare Pages deploys every push to `main`.
- Framework preset: None
- Build command: (empty)
- Build output directory: `public`

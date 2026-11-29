# Flip Trick web test builds

Static pages for Safari on iPhone, published with GitHub Pages: https://anthonynoakes.github.io/flip-trick-recorder/

- **`app/` — game test build.** Home, the three journeys (Hang Time, Spins, Flips: four stages and an exit test each) and the Daily Three, with the full level loop: demo, hold still, results with their replay, re-flips, stage and day results. A test panel on the hold-still screen plays synthetic flips, so the flow can be tried without moving the phone.
- **`recorder/` — web recorder.** Records flips as CSV for the sensor spike, with a live view of where the app thinks the phone is, a replay of each flip as the app measured it, feedback, and Set flat.

These pages are built output. The source is the main Flip Trick project's `web/` folder: one shared TypeScript core and game model (the same code the iPhone app will run through JavaScriptCore), checked against the core's fixtures, with thin web screens over it. Change it there, build, and copy `web/dist` here.

The game is for phones, in portrait. Every device sees the loading screen (the phone flips, lands, and topples over); computers and tablets then stay on it with a note that Flip Trick needs a phone. A phone held sideways is asked to turn upright.

In Settings, **Install as app** puts the game on the Home Screen, as Three Pins does: Chrome opens its own prompt, Safari on iPhone shows the steps. The installed app opens full screen and keeps its own progress.

Both pages show where calibration stands (gravity's sign and the rotation axis order, learned from the phone) and recalibrate when you shake the phone.

## Publishing

In the main project: `cd web && npm run check`, then replace this repo's `app/`, `recorder/` and `index.html` with the contents of `web/dist/`, and commit. Every build names each script and stylesheet by its content hash, so a phone loads a new deploy on its next reload even though GitHub Pages lets browsers keep files for 10 minutes. The build time shows at the foot of Settings ("Web test build · Nov 28, 8:31 PM") and at the bottom of the recorder.

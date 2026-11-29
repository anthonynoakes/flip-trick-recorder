# Flip Trick web test builds

Static pages for Safari on iPhone, published with GitHub Pages: https://anthonynoakes.github.io/flip-trick-recorder/

- **`app/` — game test build.** Home, the three journeys (Hang Time, Spins, Flips: four stages and an exit test each) and the Daily Three, with the full level loop: demo, hold still, results with their replay, re-flips, stage and day results. A test panel on the hold-still screen plays synthetic flips, so the flow can be tried without moving the phone.
- **`recorder/` — web recorder.** Records flips as CSV for the sensor spike, with a live view of where the app thinks the phone is, a replay of each flip as the app measured it, feedback, and Set flat.

The rules here are JavaScript copies of the Swift core (`shared/flight.mjs`, `shared/rules.mjs`; `shared/journeys.mjs` for the journeys), checked against the core's fixtures in the main Flip Trick project. Change them there and copy them here again.

Both pages show where calibration stands (gravity's sign and the rotation axis order, learned from the phone) and recalibrate when you shake the phone.

## Publishing

Run `node tools/stamp.mjs` from the repo root before every commit. GitHub Pages lets browsers keep files for 10 minutes, and Safari keeps ES modules longer, so without it a phone can load old code after a deploy. The script adds a content hash to every module, stylesheet and entry script address, and writes the build time that the app shows on Home and in Settings ("Web test build · Nov 28, 7:46 PM") and the recorder shows at the bottom. The game data is always revalidated.


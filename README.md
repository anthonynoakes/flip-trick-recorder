# Flip Trick web test builds

Static pages for Safari on iPhone, published with GitHub Pages: https://anthonynoakes.github.io/flip-trick-recorder/

- **`app/` — game test build.** Home, the three journeys (Hang Time, Spins, Flips: four stages and an exit test each) and the Daily Three, with the full level loop: demo, hold still, results with their replay, re-flips, stage and day results. A test panel on the hold-still screen plays synthetic flips, so the flow can be tried without moving the phone.
- **`recorder/` — web recorder.** Records flips as CSV for the sensor spike, with a live view of where the app thinks the phone is, a replay of each flip as the app measured it, feedback, and Set flat.

The rules here are JavaScript copies of the Swift core (`shared/flight.mjs`, `shared/rules.mjs`; `shared/journeys.mjs` for the journeys), checked against the core's fixtures in the main Flip Trick project. Change them there and copy them here again.

Both pages show where calibration stands (gravity's sign and the rotation axis order, learned from the phone) and recalibrate when you shake the phone.

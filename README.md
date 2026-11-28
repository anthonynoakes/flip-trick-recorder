# Flip Trick web test builds

Static pages for Safari on iPhone, published with GitHub Pages: https://anthonynoakes.github.io/flip-trick-recorder/

- **`app/` — Daily Three test build.** The game's level loop on The Hop, The Float and Half Spin, with three shared lives, results, replay, re-flips, the day's result and its share card. A test panel on the hold-still screen plays synthetic flips, so the flow can be tried without moving the phone.
- **`recorder/` — web recorder.** Records flips as CSV for the sensor spike, with a live view of where the app thinks the phone is, a replay of each flip as the app measured it, feedback, and Set flat.

The rules here are JavaScript copies of the Swift core (`shared/flight.mjs`, `shared/rules.mjs`), checked against the core's fixtures in the main Flip Trick project. Change them there and copy them here again.

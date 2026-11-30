# Flip Trick

**Small flips. Soft catches.** Flip Trick is a game of control for your phone. Toss it a little, turn it the way the trick asks, and catch it clean. The phone's own motion sensors judge every flip, so there's nothing else to set up.

**Play it on your phone:** https://anthonynoakes.github.io/flip-trick-recorder/app/

This is an early test build. Tricks, star bars and wording are still being tuned.

![The loading flip, the safe-play screen, and Home with today's three tricks](docs/screens/first-run.png)

## How a flip works

1. **Watch the demo.** Every trick opens with the phone character showing how it's done. Keep your flip under the coral line; tricks scored on hang time also have a cyan line to clear, with the range between shaded.
2. **Hold still.** Lay the phone flat in your hand, screen up. A bar fills as it settles; a resting hand is steady enough, and a small jiggle once it's full doesn't empty it. The line under the bar says "Calibrating…" in yellow until the phone has lain still, then "Calibrated" in blue.
3. **Flip when ready.** There's no countdown. Toss, turn, catch. While the phone is in the air, its whole screen becomes the character's face, and it ignores taps until a moment after the catch, so the hand that caught it can't press a button by accident.
4. **See how it went.** A slow-motion replay of your flip plays over the perfect one, with what was measured: hang time, turn, wobble and catch. The next step is always at the bottom of the screen.

![A flip: the demo, Hold still, the face in the air, a clean catch and its replay](docs/screens/a-flip.png)

Each trick says how strictly it's judged. The first ones are forgiving: The Hop counts any low hop, caught any side up, and The Float shows its wobble without scoring it. Later tricks score the turn, the stillness and the side it's caught on.

| Result | What it means |
| --- | --- |
| Clean catch | One to three stars. The level is passed. |
| Under the star bar | Caught clean, but short of the stars this trick needs. No life lost; go again. |
| Not quite | Something was off: the turn, the hang time, a wobble, a drift, or the side it landed on. Costs a life. |
| Missed catch | Dropped, or caught too hard. Costs a life. |
| Too high to count | Over the line. No stars, and no life lost: height never scores. |

![Under the star bar, not quite, a missed catch, too high, and the day's result](docs/screens/results.png)

## Daily Three

Three tricks, easy, medium and hard, with three lives shared between them. Everyone gets the same set each day, and only your first go of the day counts.

- **Streaks:** one for each difficulty. Pass that level and it grows; miss it, or skip a day, and it starts again.
- **Practice:** once today's go is done, practice it as often as you like, and play any earlier day as practice. Practice never changes your history or your streaks.
- **History:** the strip of recent days, and the calendar behind "More". Each day shows three marks for its three levels: cyan for passed, coral for not passed, hollow for still to play. A day you skipped shows a sad face. The calendar also charts your stars by day.

![Home with the day strip, the calendar, a missed day to practise, and a practice result](docs/screens/daily-three.png)

## Journeys

Three journeys, played in order: **Hang Time** (The Hop, The Float, Still Hop), **Spins** (Half, Full and Double Spin) and **Flips** (Half, Full and Double Flip). Each has four stages and an exit test with tighter margins, and passing the exit test opens the next journey. Any stage you've cleared can be replayed from the start; it keeps your best go, most stars first, then most lives left.

![The journeys, the Hang Time journey, a stage and a cleared stage](docs/screens/journeys.png)

## The art

Everything is drawn by the game's own code: one phone character, its face set by two dials (mood and surprise), a small set of colours and 17 pixel icons. The full art kit, with where each piece comes from, is in [docs/art-kit](docs/art-kit/README.md).

![The phone character: standing, flat in the hand, in the air, the back, sleepy, sad, oops](docs/art-kit/poses.png)

![Every face, from delighted to very sad and from calm to whoa](docs/art-kit/faces.png)

![The phone at each result, in the result's colour](docs/art-kit/result-faces.png)

![The loading flip, frame by frame](docs/art-kit/loading-flip.png)

![The colours](docs/art-kit/colours.png)

![The 17 pixel icons](docs/art-kit/pixel-icons.png)

## Play safe

- Play over a bed, sofa or carpet.
- Keep your case on.
- Keep clear of people, pets and drinks.
- Keep every flip low. Height never scores.

## Put it on your Home Screen

Open **Settings → Install as app**. In Chrome it opens the browser's install prompt. On iPhone, tap Share (it may be under the ⋯ button), then Add to Home Screen, keep Open as Web App on, and tap Add. It then opens full screen from its own icon.

## Good to know

- **Phones only, upright.** Flip Trick needs a phone's motion sensors, so computers and tablets stop at the loading screen. Hold the phone upright; Portrait Orientation Lock in Control Center keeps it there.
- **Motion access.** On iPhone, Safari asks once for permission to read motion. Allow it, or nothing can be measured.
- **Calibration.** If the line under the bar ever says something looks off, shake the phone, then lay it flat and still to calibrate again. Settings has Recalibrate too.
- **Your progress stays on your phone.** There's no account, and nothing is sent anywhere. The Home Screen app keeps its own progress, separate from Safari's. Safari may clear a site's progress if you don't visit for a week, which the Home Screen app avoids.

---

## Developer quickstart

This repository holds only the built site, published by GitHub Pages: `app/` (the game), `recorder/` (a sensor recorder for tuning the detector) and `index.html` (links to both). The source is the `web/` folder of the main Flip Trick project.

**You need** Node 22.18 or later, which runs the TypeScript sources and tests directly.

```
cd web
npm install
npm run check      # type-check, build, run the tests
npm run build      # build only: dist/ (the site) and dist-ios/ (the core for the iPhone app)
python3 -m http.server 8765 -d dist
```

Then open http://localhost:8765/app/. On a computer, the page stops at its loading screen because it isn't a phone. Turn on device emulation in the browser's developer tools (a phone size, with touch) and reload. On the hold-still screen, **Test: simulate a flip** plays synthetic flips through the real detector, so the whole game can be played without moving a phone. Real motion needs a phone and HTTPS, which the published site provides.

**Where things are** (in `web/`):

| Path | What it is |
| --- | --- |
| `src/core/` | The shared game core: flip detection, scoring, Daily Three and journey rules, calibration, faces |
| `src/model/game.ts` | Every screen's state and actions. Storage, motion and the clock come in as ports, so the same model can run in the iPhone app |
| `src/content/` | Wording, colours and pixel icons |
| `src/web/` | The web screens, the motion reader, the loading screen, Install as app, the recorder |
| `pages/` | The page shells, stylesheets, the web app manifest and icons |
| `tests/` | The core against every recorded fixture, the model with fake ports, and the iPhone bundle in a bare JavaScript engine |
| `tools/build.mjs` | Bundles each page with content-hashed file names |
| `tools/art-kit.mjs` | Draws the art kit (`art-kit/` in the main project, copied to `docs/art-kit/` here) with the game's own code: `npm run art-kit` |
| `tools/screens.mjs` | Plays the built game in a phone-sized browser and saves the screenshots above (`docs/screens/`): `npm run screens` |

**Publishing:** run `npm run check`, replace this repository's `app/`, `recorder/` and `index.html` with the contents of `web/dist/` (and, when the art or screens changed, `docs/` with fresh pictures from `npm run art-kit` and `npm run screens`), then commit and push; Pages deploys in about a minute. Every file is named by its content hash, so phones pick up a deploy on their next reload. The build time at the foot of Settings shows which build a phone is running.

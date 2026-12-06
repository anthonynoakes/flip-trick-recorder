# Flip Trick

**Small flips. Soft catches.** Flip Trick is a game of control for your phone. Toss it a little, turn it the way the trick asks, and catch it clean. The phone's own motion sensors judge every flip, so there's nothing else to set up.

**Play it on your phone:** https://anthonynoakes.github.io/flip-trick-recorder/app/

This is an early test build. Tricks, star bars and wording are still being tuned.

**Two flip screens.** The game has a new flip screen and a classic one. One of them is live at the address above, and the other stands by at https://anthonynoakes.github.io/flip-trick-recorder/beta/ and behind a switch in the game's Settings. <!-- live -->**Live now: the new flip screen** (green). The classic flip screen (blue) is the standby.<!-- /live --> [More on the two](#two-flip-screens).

![The loading flip, the safe-play screen, and Home with today's three tricks](docs/screens/first-run.png)

## How a flip works

1. **Watch the demo.** Every trick opens with the phone character showing how it's done. Keep your flip under the coral line; tricks scored on hang time also have a cyan line to clear, with the range between shaded.
2. **Hold still.** Lay the phone flat in your hand, screen up. The screen shows it settling; a resting hand is steady enough, and a small jiggle once it has settled doesn't undo it.
3. **Flip when ready.** There's no countdown. Toss, turn, catch. While the phone is in the air, its whole screen becomes the character's face, and it ignores taps until a moment after the catch, so the hand that caught it can't press a button by accident.
4. **See how it went.** The result says what was measured and what, if anything, missed, and a slow-motion replay of your flip plays over the perfect one. The next step is always at the bottom of the screen.

Steps 2 and 4 come in two versions, [the new flip screen and the classic one](#two-flip-screens).

Each trick says how strictly it's judged. The first ones are forgiving: The Hop counts any low hop, caught any side up, and The Float shows its wobble without scoring it. Later tricks score the turn, the stillness and the side it's caught on.

| Result | What it means |
| --- | --- |
| Clean catch | One to three stars. The level is passed. |
| Under the star bar | Caught clean, but short of the stars this trick needs. No life lost; go again. (For now every trick needs just one star, so you won't see this one.) |
| Not quite | Something was off: the turn, the hang time, a wobble, a drift, or the side it landed on. Costs a life. |
| Missed catch | Dropped, or caught too hard. Costs a life. |
| Too high to count | Over the line. No stars, and no life lost: height never scores. |

## Two flip screens

Hold still and the results come in two versions. It's the same game either way, with the same tricks and scoring, and the demo, HORSE and Free throw are the same in both.

<!-- live -->**Live now: the new flip screen** (green). The classic flip screen (blue) is the standby.<!-- /live -->

**To use the other one,** open https://anthonynoakes.github.io/flip-trick-recorder/beta/, which always has the one that is standing by. Or turn it on in the game's **Settings**, where the switch is named for it: **Classic flip screen**, or **Beta: new flip screen**. That's the way to change it in the Home Screen app, which keeps its progress. Turn the switch off to go back to whichever is live.

### The new flip screen

Built to make three things plain: which flip is up, what it asks for, and what missed.

- **What it asks.** The trick's demo plays on the card, and beside it is a short list of what the flip is checked against, and nothing else: its **Turn**, its **Height** and its **Catch**. The Hop asks for two things, a Half Flip for three. A strip above shows the levels of the set, and only the one to play now is yellow.
- **Three steps.** Hold still reads as "lay it flat", "hold still", then "flip when ready". On this screen, yellow only ever means ready.
- **What missed.** After the flip, the same rows come back with how each went. A row that missed is marked, and the one that decided the result opens with a gauge: your reading against what counts, and a tip for next time. A clean catch says which row cost a star.
- **Details.** Before or after a flip, Details draws it from the side under the height line, with every number: how much turn counts, how high the line is, and how close to the take-off spot the catch has to be.

![The new flip screen: what a flip asks for, flip when ready, a clean catch, not quite, and the details](docs/screens/green.png)

### The classic flip screen

- **Hold still.** A bar fills as the phone settles. The line under the bar says "Calibrating…" in yellow until the phone has lain still, then "Calibrated" in blue. The trick's demo plays small above it.
- **The result.** The replay, with what was measured under it: hang time, turn, wobble and catch.

![The classic flip screen: the demo, Hold still, the face in the air, a clean catch and its replay](docs/screens/a-flip.png)

![The classic results: under the star bar, not quite, a missed catch, too high, and the day's result](docs/screens/results.png)

## Daily Three

Three tricks, easy, medium and hard, with three lives shared between them. Everyone gets the same set each day, a different one every day, and a day's tricks only show once that day comes. Only your first go of the day counts.

- **Streaks:** one for each difficulty. Pass that level and it grows; miss it, or skip a day, and it starts again.
- **Practice:** once today's go is done, practice it as often as you like, and play any earlier day as practice. Practice never changes your history or your streaks.
- **History:** the strip of recent days, and the calendar behind "More". Each day shows three marks for its three levels: cyan for passed, coral for not passed, hollow for still to play. A day you skipped shows a sad face. The calendar also charts your stars by day.

![Home with the day strip, the calendar, a missed day to practise, and a practice result](docs/screens/daily-three.png)

## Journeys

Four journeys: **Hang Time** (The Hop, The Float, Still Hop), **Spins** (Half, Full, 1½ and Double Spin, each to the right and to the left), **Flips** (The Selfie, then Half, Full and Double Flip) and **Freestyle** (Landscape Mode, The Feather, The Bookend, Pizza Twirl, The Pancake, Kickflip, Heelflip, The Flapjack, three with two turns at once: Varial Kickflip, Tre Flip and The Diver, and The Handoff, caught in your other hand). Each has four stages and an exit test with tighter margins. Clear a stage to open the next, and pass the exit test to open the next journey. Spins works up through all eight spins, half spins first and the doubles in the exit test. A spin is judged on its turn alone: spin it the right way, the right amount, and it counts wherever you catch it, as long as it isn't face down. Flips starts with The Selfie, the easiest flip: toss it up with a quarter flip, top up, and catch it standing up with the screen facing you. In stage 1 of Flips, only the turn is judged. Any stage you've cleared can be replayed from the start; it keeps your best go, most stars first, then most lives left.

![The journeys, the Hang Time journey, a stage and a cleared stage](docs/screens/journeys.png)

## Free throw

Under Journeys on Home: no trick and no lives. Hold still, throw the phone any way you like, and catch it. The same screen then plays your throw back in slow motion and tells you what it was: how many flips, spins and rolls (to the half turn), how far it turned about each axis, how long it was in the air and how high it went, a catch grade in stars (from where it came down, how far below where it left, and how flat it landed), and the trick it comes closest to. Your last 30 throws are kept on the phone. It's there to find out which throws are fun and doable, so they can become new tricks.

## Flip-o-dex

Your collection of tricks, on Home under Journeys. Every trick in the game has a number and a place, but you only see the ones you've found: land a trick clean, in any mode (Daily Three, practice, journeys, HORSE, or a free throw that lands clean as a trick), and it lights up with its own demo, your best stars, how many times you've landed it and when you first did. The rest stay dark silhouettes marked ???, with a hint of where to find them.

![The flip-o-dex, a found trick and one not found yet](docs/screens/flip-o-dex.png)

## HORSE

Two players, under Free throw on Home. Take turns setting a trick: pick any trick in the game and land it, and the other player has to match it with as many stars or more, or take a letter. Keep setting until you miss. Spell HORSE and you lose.

- **Play on this phone:** pass the phone between you. The game says whose turn it is.
- **Play by link:** after each throw, send the game to the other player in a message. They open the link and take their turn on their own phone, then send it back. Each phone only plays its own side.

A throw that goes too high doesn't count: go again.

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
- **Calibration.** If Hold still ever says something looks off, shake the phone, then lay it flat and still to calibrate again. Settings has Recalibrate too.
- **Your progress stays on your phone.** There's no account, and your days, journeys and games never leave it. The Home Screen app keeps its own progress, separate from Safari's. Safari may clear a site's progress if you don't visit for a week, which the Home Screen app avoids.
- **Anonymous counts.** The site counts visits and what happens in the game (a screen opened, a Half Spin landed or came up short) with [GoatCounter](https://www.goatcounter.com), to show which tricks are too hard. No cookies, no account, and nothing that identifies you or your phone: no names, no HORSE links, no sensor readings.

---

## For developers

This repository holds only the built site, which GitHub Pages serves: `app/` (the game), `beta/` (the same game, from the same files, showing whichever flip screen is standing by), `recorder/` (a sensor recorder for tuning the detector), `index.html` (links to them), `bluegreen.json` (which flip screen is live) and the README's pictures in `docs/`. Don't edit the site files here: they are replaced on every publish.

The source is the private repository [anthonynoakes/flip-trick](https://github.com/anthonynoakes/flip-trick): ask its owner for access. It holds the shared TypeScript core and the web game, the iPhone app, the game data, the test recordings, the art kit and the tools, and its README starts from a fresh clone. In short, with Node 22.18 or later and Google Chrome:

```
git clone https://github.com/anthonynoakes/flip-trick
git clone https://github.com/anthonynoakes/flip-trick-recorder   # this repo, beside it
cd flip-trick/web
npm install
npm run check          # type-check, build, unit tests
npm run serve          # the build at http://127.0.0.1:8765/app/
npm run e2e            # browser tests against the build
npm run publish-site   # copy the build and pictures into ../../flip-trick-recorder
```

To play it on a computer, use Chrome's device mode (a phone size, with touch) and reload: the game only runs on phones. Turn on **Developer tools** in Settings for the test build's extras: every journey open, test settings and links, and on the hold-still screen, **Test: simulate a flip** plays synthetic flips through the real detector, so every screen can be reached without moving a phone. Real motion needs a phone and HTTPS, which this site provides.

**Blue/green:** the game has two sets of flip screens, **blue** (the classic ones) and **green** (the new ones). Both are in every build. `bluegreen.json` is the pointer that says which is live, at `app/`; the other stands by at `beta/` and behind the switch in Settings. The game reads the pointer each time it opens. To swap them, run `npm run swap` in the source's `web/` folder, then commit and push both repositories: it rewrites the pointer here and the "Live now" lines above, builds nothing, and is live when Pages has deployed. A publish never changes the pointer.

**Publishing:** after `npm run publish-site`, review the changes here, then commit and push; Pages deploys in about a minute. Every file is named by its content hash, so phones pick up a deploy on their next reload, and the build time at the foot of Settings shows which build a phone is running.

The pictures in `docs/` are drawn by the game's own code in the source repository: `npm run art-kit` redraws the art kit and `npm run screens` retakes the screenshots, and `publish-site` copies both here.

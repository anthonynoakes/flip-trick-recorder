# Flip Trick art kit

Every picture here is drawn by the game's own code, so the kit always matches what the game shows. Colours and icons come from the shared content files, and every phone comes from the same drawing code the game uses. Nothing is a hand-made image.

The kit lives in `art-kit/` in the source repository, [anthonynoakes/flip-trick](https://github.com/anthonynoakes/flip-trick) (private). To redraw it after changing the art, run `npm run art-kit` in its `web/` folder, then `npm run publish-site` to copy the pictures here.

| Picture | What it shows | Source, in the source repository |
| --- | --- | --- |
| [colours.png](colours.png) | The 12 interface colours with their uses, the 5 result colours, the 4 face colours | `web/src/content/tokens.json` |
| [pixel-icons.png](pixel-icons.png) | All 17 pixel icons at 4× size, with their grid sizes | `web/src/content/pixels.json` |
| [faces.png](faces.png) | The two face dials: 7 moods from delighted to very sad, by 4 levels of surprise from calm to whoa | `web/src/core/faces.ts` |
| [result-faces.png](result-faces.png) | The phone at each result: the screen takes the result's colour and the face turns ink | `faces.ts` (`resultFace`) |
| [poses.png](poses.png) | The phone character: standing, flat in the hand over the ghost outline, in the air, the back, sleepy, sad, oops | `web/src/web/draw.ts` |
| [loading-flip.png](loading-flip.png) | Eight frames of the loading screen: crouch, take-off, mid-flip, landing, looking at you, wobble, toppling, down | `web/src/web/app/splash.ts` |
| [height-range.png](height-range.png) | The demo stage for The Hop, The Float and Half Spin: the coral line to stay under, the cyan line to clear, the window between | `web/src/core/stage.ts`, `data/game-data.json` |
| [app-icon.png](app-icon.png) | The app icon as iOS rounds it, square, and in Android's round mask | `web/pages/app/icons/icon.svg` |

## Rules worth knowing

- **Colours are shared.** The web build writes `tokens.json` into its CSS. The iPhone app is to generate its theme from the same file, so change colours there and nowhere else.
- **Faces are shapes, not images.** `faces.ts` turns a mood (−1 to 1) and a surprise (0 to 1) into paths that canvas, SVG and SwiftUI can all draw. Hold still moves the mood dial as the phone settles; the flight moves the surprise dial.
- **Pixel icons stay crisp.** Draw them square by square at whole-number sizes, with no smoothing.
- **One icon for both apps.** The phone mid-flip with wide eyes on indigo, and the yellow signature dot one cell in from the bottom right of a 9 × 9 grid. `web/tools/make-icons.mjs` renders the web sizes from `icon.svg`.
- **Type.** Titles use TeX Gyre Adventor Bold, lower case, ending on a square yellow dot. Reading text uses Space Mono. Where those fonts aren't installed, as in these pictures, the nearest system fonts stand in.

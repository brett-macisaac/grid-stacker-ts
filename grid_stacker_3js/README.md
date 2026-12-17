# Grid Stacker

Open **Grid Stacker.html** directly in a modern browser to play offline. All graphics, fonts and audio are embedded. Nothing needs to be installed to run this file.

The board on the opening screen is a preview. Start game clears it and draws a random piece. Customize offers rectangular grids (4-10 columns by 4-22 rows) and circular grids (7-12 blocks in diameter). A cell belongs to the circle if its centre lies inside it. Fill the playable width of a row to clear it. Only columns crossing that row shift toward the floor. Both shapes support any nonempty subset of the seven pieces. Alternate gravity changes direction each time the board is completely cleared.

The bottom piece in **Next**, just above **Hold**, spawns next. Its border matches the coloured outline on the board. The game scans left to right within each of the three entry rows, starting at the top for falling pieces or the bottom for rising pieces. It tests the piece’s rotation pivot in each position. The outline updates as you move, rotate, swap or clear space. If no position fits, the outline disappears. A blocked spawn ends the game.

A full row clears from left to right over 400 ms. The sweep starts at the floor and works back towards the entry edge. Each tile removed or shifted plays the selected sound. The next piece enters after the sweep finishes.

The first time you select **Start game**, type a username (1–20 characters) or select one of the eight most recent names. Names are case-sensitive. The game remembers your choice on this device for replays and restarts. Use **Settings ? Change username** to switch players for the next game. Names are local arcade identities, with no passwords.

The trophy opens the leaderboard. Select any recorded setup to compare players’ personal bests, completed games and best line counts for that grid, set of pieces and gravity option. The first player to reach a score keeps the record on a tie. Older records saved without a name are preserved. Select the relevant setup and use **Assign name** to credit the correct player. The game writes to its own storage keys. Browser storage for local files varies by browser and can change if you move the file. Use the installed web app for a stable origin. The standalone file, development server and hosted app keep separate saves.

## Play

| Action | Keyboard |
| --- | --- |
| Move | Left / Right |
| Shift to the edge or nearest obstruction | Shift + Left / Right |
| Toggle soft drop | Down |
| Hard drop | Up |
| Rotate left / right / half turn | A / D / S |
| Hold or retrieve | Space |
| Swap held and next | W |
| Pause or resume | P or Escape |
| Rotate a preview | Hold 1–4 for a queued piece or 0 for hold, then press a rotation key |

On a touchscreen the block buttons activate on contact. In portrait, the top row moves left, shifts left, holds, shifts right and moves right. The lower row turns left, swaps held and next, rotates 180°, drops and turns right. The highlighted preview closest to Hold is next.

In landscape, from top to bottom, the left column drops, shifts left, moves left, turns left and holds. The right column swaps, shifts right, moves right, turns right and rotates 180°. Swipe with gravity to drop, against it to rotate, sideways to move, or tap to toggle soft drop. Tap either half of a piece preview to rotate it in that direction.

One to four cleared rows give 50, 200, 500 or 1,500 points times the current multiplier. Multi-line streaks grow the multiplier, perfect multi-line clears double its increase, and a single clear usually reduces it by about a third. Speed increases every four rows.

## Build and test

Use Node 24 or newer. Run the following commands from this directory.

- `npm ci` installs dependencies.
- `npm run dev` serves the development version.
- `npm run build` type-checks the project, builds the installable app in `dist/` and regenerates `Grid Stacker.html`.
- `npm run build:web` builds just the installable app in `dist/`, including the Azure Static Web Apps configuration.
- `npm run preview` serves the built app locally. For installation, host the contents of `dist/` over HTTPS or use localhost. Allow the first visit to finish caching before disconnecting.
- `npm test` checks the game rules and all 16,891 size and piece combinations.
- `npm run test:browser` runs after a build and requires Google Chrome. It tests the offline HTML file and cached PWA with Playwright. Screenshots go in `checks/`.

## Implementation

React handles controls, dialogs and local records. The rules in `src/game.ts` are independent of rendering. Three.js renders the settled stack and creates lit tile images for the active piece. The moving tiles and their glow share a single canvas transform. A Canvas 2D fallback supports devices without WebGL. The scenery is painted locally from a seeded noise field. Sound effects come from the original Grid Stacker project, copied into `public/sounds/`. Fonts are Space Grotesk and Space Mono via Fontsource. Icons are from Lucide.

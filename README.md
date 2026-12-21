# RekenFlow

RekenFlow is an offline-capable mental arithmetic trainer for iPhone and desktop. Start a timed round with the four arithmetic operations, then practice the exact expressions that take you longest. Every correct answer advances immediately. Tap the keypad or use a physical keyboard. Backspace removes a digit, Delete clears the answer, and Escape opens the end-game dialog.

## Run on Windows

From the project directory, start a local static server.

```powershell
python -m http.server 8000
```

With the Windows Python launcher, use the following command.

```powershell
py -m http.server 8000
```

Open [RekenFlow on localhost](http://localhost:8000/). Press Ctrl+C in the server window to stop it. ES modules and offline support require serving the files over HTTP on localhost or HTTPS on a hosted site.

## Play and review

- **Start Game** uses your saved operand ranges, enabled operations and duration. Subtraction reverses an addition problem. Division reverses a multiplication problem and always has a whole-number answer.
- **Practice** becomes available after you finish or exit a game with at least one solved problem. Its count shows the size of the current selection.
- **Previous Games** supports filtering, sorting and opening individual results. Results show elapsed time for every attempt, including the final unfinished problem. The game average uses completed attempts only.
- **Statistics** shows separate Normal and Practice records for the selected duration. Games played and operation averages include early exits. Personal bests, average scores and the chart use full-length games.
- **Settings** saves valid changes automatically. Reset Settings restores defaults and preserves history. Appearance follows the device.

## How practice works

RekenFlow reads the most recent finished games by end time, including both modes and early exits. The default window is 100 games. It groups completed attempts by operation and displayed operand order, so `8 × 12` and `12 × 8` have separate histories.

All operations share one ranking by mean completed answer time, slowest first, with ties ordered by problem key. Practice takes the first `Math.ceil(uniqueProblems × percentage / 100)` entries, with a default of 10%. It snapshots that set for the round, shuffles with Fisher–Yates, and exhausts each cycle before repeating. Consecutive cycles avoid repeating their boundary problem when there is a choice. New results and practice setting changes update the selection for the next round.

## Project structure

| Location | Purpose |
| --- | --- |
| `index.html`, `css/app.css` | Accessible HTML, system light and dark themes, sheets and responsive keypad |
| `js/app.js`, `js/views.js` | Interaction, navigation and the five screens |
| `js/arithmetic.js`, `js/game.js` | Arithmetic rules, input and timestamp-based game lifecycle |
| `js/practice.js`, `js/statistics.js` | Practice ranking, shuffle cycles and score metrics |
| `js/database.js`, `js/settings.js` | IndexedDB transactions and validated local preferences |
| `manifest.webmanifest`, `sw.js`, `assets/icons/` | Install metadata, versioned offline cache and original app icons |
| `tests/` | Logic tests, browser integration suite and five screen captures |

The runtime uses native JavaScript ES modules, HTML, CSS, SVG, IndexedDB and the Service Worker API. Deployment consists of copying static files.

## Tests

Run the logic suite with Node.js 20 or later.

```powershell
node --test tests/core.test.js
```

The optional browser suite uses Playwright, a temporary browser profile and its own loopback server. It exercises the empty state, settings, timing, input, both game modes, seven mobile sizes, desktop layout, history, results, statistics, offline saves, a cache upgrade and root/subpath hosting. It writes screen captures to [tests/screenshots](./tests/screenshots/). To install development-only dependencies and run locally:

```powershell
npm install --no-save --package-lock=false playwright
npx playwright install chromium webkit
node tests/browser.mjs
$env:REKENFLOW_BROWSER = "webkit"
node tests/browser.mjs
```

To use installed Microsoft Edge, set `REKENFLOW_BROWSER` to `chromium` and `REKENFLOW_CHANNEL` to `msedge`.

### Physical iPhone checks

On a physical iPhone, check Safari and standalone mode with the notch or Dynamic Island, open and dismiss each sheet, play a round with rapid taps, lock the device past the deadline, and reopen the app. Check VoiceOver and large text settings. After one online launch, turn on Airplane Mode, relaunch from the Home Screen, and verify that a finished game remains in history. These device checks are outstanding.

## Deploy and install

1. Put the project files at the root of the repository's `main` branch, including `.nojekyll`.
2. In GitHub **Settings → Pages**, choose **Deploy from a branch**, select **main** and **/ (root)**, then save.
3. Open the HTTPS Pages address for the repository. Relative imports, manifest URLs and cache paths support both a domain root and a repository subpath such as `/RekenFlow/`.
4. On iPhone, open that address in Safari, choose **Share → Add to Home Screen**, then **Add**. Launch the installed app once while online so its offline cache can finish installing.

## Storage, offline use and updates

Each finished game and its ordered attempts are saved together in one IndexedDB transaction. Metadata includes the settings snapshot, duration, mode, result and weighted operation totals. The end-time index limits reads for practice. History rows are displayed in batches. Games outside the practice window stay in history. A failed save keeps the result in memory and offers a retry. Finish or end a running game before closing the app to save that round.

Preferences use localStorage. History and preferences stay in this browser's storage for the app's origin and path. The app requests persistent storage where supported. The browser, operating system or user can remove local data.

The service worker caches the complete app shell during installation. After that, games, settings, history and statistics work offline. For a release, update the asset list when files change and bump the cache version in `sw.js`. Deploy the files together to the same URL. A newly installed worker waits until the older app windows close, then activates and removes its obsolete asset caches. IndexedDB and preferences are independent of those caches. Future database schema changes belong in a new IndexedDB version with an incremental migration.


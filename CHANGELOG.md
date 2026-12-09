# Changelog

All notable changes to the **ccchuah80.github.io** site are recorded here.
Newest changes are at the top. Dates are in Malaysia time (UTC+8).

---

## 2026-12-09

### Added
- `fix_the_l_block.html` — **Fix the L-Block**, a single-player puzzle: fill the 8×8 board with 3-cell L-blocks around a fixed 1×1 block (Easy / Medium / Difficult). Linked from the Main Menu.
- `CHANGELOG.md` — this file.
- `index.html` — Main Menu now uses your ASCII-art portrait as a fixed background (from the `index_v2.html` test). The previous version is saved as `index_old.html`.
- `index_v2.html` — test version of the Main Menu with your ASCII-art portrait as a fixed background (scaled to fit the screen, stays still while scrolling, on a black background matching the portrait; lightly shaded so the cards stay readable). `index.html` is unchanged.

### Changed
- `index.html` — new **Puzzle Games** section (below Multiplayer Games) with Fix the L-Block, plus a 🧩 Puzzles filter button.

---

## 2026-12-07

### Added
- `index.html` — **Main Menu** page linking all apps, with search and category filters.
  - Sections: Multiplayer Games, Card Games & Scorekeeping, Prediction & Betting Pools, Calculators, Utilities Tools.
  - Links to: Double Layer Tic-Tac-Toe, Dots (Tochki), Chor Dai Dee (4P & 3P), CNY Ngao Master, Poker Tracker, World Cup 2026 Pool, Pickleball Betting Pool, TNB Electricity Bill, IAL UMS Converter (FriendlyFexr), SVG Editor.
- `double-layer-tic-tac-toe.html` — **Double Layer Tic-Tac-Toe** added to the site.
- `dotz.html` — **Dots (Tochki)** added to the site.
- `svg-editor.html` — **SVG Editor** added under Utilities Tools.

### Changed — Double Layer Tic-Tac-Toe
- Code cleanup: shorter colour, sound and modal code; same gameplay.
- **Online multiplayer**: 🌐 Online button with Create Room / Join, 5-letter room code and invite link (`?room=CODE`). Room creator = Player 1, friend = Player 2. Moves, wins, scores, colours and new games sync on both screens.
- Default game mode is now **Alive**.
- Phone layout: whole game fits on one screen (tray / board / tray), compact header and trays. PC layout unchanged.

### Changed — Dots (Tochki)
- Board sizes are now **even × even**: presets 10×10, 14×14 (default), 18×18; custom sizes even numbers 6–30 (odd numbers round to the nearest even number).
- 2×2 opening cross sits exactly in the centre; centre star marker only shown on odd grids.
- Replaced the old "2-PC Link" with the same 🌐 Online room system as Tic-Tac-Toe (room creator = X, friend = O).

### Fixed — both multiplayer games
- Bug in the online fix: a failed join attempt left the room stuck, so retries were rejected. The room now stays open and the friend can retry.
- No more endless "Connecting…": clear progress messages, a 12-second server timeout and a ~20-second link timeout, each with an explanation.
- Added backup STUN/TURN relay servers so devices can connect on the same Wi-Fi (fixes routers without NAT loopback). PeerJS updated to 1.5.5.
- Optional: paste your own TURN servers into `EXTRA_TURN_SERVERS` (e.g. a free metered.ca account) if the shared relay ever stops working.

### Fixed — Double Layer Tic-Tac-Toe
- The last-placed cup no longer replays its drop animation on every tap.
- Tapping a square you can't use now shows a message.
- Replaced the invalid `active:scale-98` class with `active:scale-95`.

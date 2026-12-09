# Changelog

All notable changes to the **ccchuah80.github.io** site are recorded here.
Newest changes are at the top. Dates are in Malaysia time (UTC+8).

---

## 2026-12-09

### Added
- `chuah_family_tree_data.js` — the shared Chuah family data (85 people). Both the family tree page and the editor read from this one file.
- Main Menu: new **Family** group at the top (with a 🌳 Family filter chip), linking to the Chuah Family Tree. Its icon is a dark-red 蔡 on a yellow background.
- `chuah_family_tree.html` — **济阳蔡氏家族谱 / Chuah Family Tree** page, copied in with corrections: the seven branch cards (长云, 长鴻, 长胜, 长淞, 长勤, 长益 and the sisters) now say 第十代 instead of 第十一代, matching the page's own overview (长 = 10th generation, 崇 = 11th). Also fixed typos: 了孙 → 子孙, a stray comma after 素梅, and 小妹 秀桔's husband 陈吉家 labelled 妹夫 instead of 姐夫. Linked from the Main Menu (Family group).
- `tree-editor.html` — **济阳蔡氏族谱编辑器 / Chuah Family Tree Editor**. Starts with all 85 people from the Chuah family tree (12 generations, 贻 → 尚). Add children, siblings or a generation above; edit name, gender, title, dates, spouse and notes; move people up/down or to another branch; delete with undo. Collapsible list view and a drawn chart view, search, per-generation counts. Phone layout uses a slide-up editor. Not on the Main Menu; reached from the family tree page footer.
- `fix_the_l_block.html` — **Fix the L-Block**, a single-player puzzle: fill the 8×8 board with 3-cell L-blocks around a fixed 1×1 block (Easy / Medium / Difficult). Linked from the Main Menu.
- `CHANGELOG.md` — this file.
- `index.html` — Main Menu now uses your ASCII-art portrait as a fixed background (from the `index_v2.html` test). The previous version is saved as `index_old.html`.
- `index_v2.html` — test version of the Main Menu with your ASCII-art portrait as a fixed background (scaled to fit the screen, stays still while scrolling, on a black background matching the portrait; lightly shaded so the cards stay readable). Used for testing before it became the new `index.html`.

- `index.html` — floating **⚙️ Page settings** button (top right). Opens a small panel with a **card transparency** slider (0–95%, default 80%), a **background image** on/off switch (off shows the original navy background) and Reset. Choices are remembered on each device.

- `avatars/matrix.js` — Matrix background remade with a new picture (figure drawn with `/ \ | -` lines and katakana).
- `avatars/detail.js` — new still background avatar **Detail**, added to the Avatar picker in ⚙️ Page settings.
- `avatars/matrix.js` — replaced with a new Matrix picture (head-and-shoulders figure). Blank spaces inside the picture now get the same plain falling rain as the screen edges, so nothing around the figure is left empty.
- `avatars/matrix.js` — **Matrix** avatar with an animated digital-rain effect: green streaks fall down each column with a glowing white head, and characters keep changing, while the figure's outline stays in place. Empty areas around the picture (left/right on PC, top/bottom on phones) are filled with plain falling rain so the whole screen is covered. Pick it in ⚙️ Page settings → Avatar. Stops animating when the tab is hidden, the background is switched off, or the device asks for reduced motion.
- `avatars/ccc.js` — your ASCII-art portrait, moved out of `index.html` into its own file. New avatars go in this `avatars/` folder.

### Changed
- **Tree editor saves straight to the data file.** New **💾 保存到文件** button (also Ctrl+S / ⌘S) writes your edits into `family-tree/chuah_family_tree_data.js`. In Chrome/Edge you pick the file once and later saves are one click; in Safari or on phones it downloads the file instead, with instructions. The top bar shows ● when changes aren't saved yet, and the browser warns before closing with unsaved changes. If the data file was changed elsewhere (by hand or on another computer), the editor now shows the file's data and offers your older unsaved draft. Buttons renamed: 📂 打开文件 (open a file), ⟲ 放弃修改 (discard unsaved changes).
- **Spouse 已故.** The tree editor has a 配偶已故 checkbox and an optional 配偶逝世 date for spouses. All dates (born, died, spouse died) can be left blank, and 已故 can be ticked without a date. The family tree page shows deceased spouses as "(已故)" or "(date 已故)". The 7 spouses that had 已故 typed into their names were converted to the checkbox. Also fixed an empty orange bar that showed at the top of the editor.
- Moved `tree-editor.html` and `chuah_family_tree_data.js` into a new `family-tree/` folder. `chuah_family_tree.html` stays in the root and now reads `family-tree/chuah_family_tree_data.js`; the editor's links point back up to the root.
- **Family tree page now follows the data file.** `chuah_family_tree.html` builds its summary numbers, ancestry timeline, 第十代 sibling list, branch cards and search from `chuah_family_tree_data.js` instead of names typed into the page. Each sibling with children now has their own branch card (大姐 秀缎 and 小妹 秀桔 separately). The footer shows when the data was last updated, with a link to the editor.
- **Editor publishes to the site.** `tree-editor.html` opens the published data file. Edits are kept as a draft in the browser; **⬇ 发布文件 (Publish file)** downloads a new `chuah_family_tree_data.js` to upload to GitHub. **⟲ 网站版本** discards the draft. A warning appears if the site has a newer version than your draft.
- `index.html` — background avatar now loads from the `avatars/` folder, listed in the `AVATARS` list near the bottom of the page. `index.html` shrank from ~215 KB to ~19 KB. When there are 2 or more avatars, an **Avatar** picker appears in ⚙️ Page settings (choice remembered).
- `index.html` — cards are now 80% transparent by default (was about 18%).
- `index.html` — group headings slightly larger, with more space between groups.
- `index.html` — added a thank-you note in the footer: "All apps created with the assistance of Gemini and Claude. Everyone can code." The footer now sits on a dark panel so it stays readable over the portrait.

### Fixed
- `index.html` — Utilities Tools group was laid out differently from the others (its name clashed with the filter-row style). It now matches the rest.
- `index.html` — each card's coloured side stripe now uses its own group's colour (before, every card showed teal).

### Changed (earlier today)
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

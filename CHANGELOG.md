# Changelog

All notable changes to the **ccchuah80.github.io** site are recorded here.
Newest changes are at the top. Dates are in Malaysia time (UTC+8).

---

## 2026-12-31

### Added

- **Card Shuffler**: new Baccarat preset. The host deals and is the house for up to 20 players, with 8 decks, the standard drawing rules, a face-down thrown away card each hand, cards placed and turned over one at a time, one a second, Player, Banker, Tie and five Tiger bets, switchable payouts, table totals on each bet and private win and loss records. Players bet on a table layout with Tiger bets on top, Tie in the middle and Player and Banker at the bottom. Players can remove one bet or all bets, repeat or double their last bet, and must press Confirm: the dealer's Start gives 5 seconds, after which unconfirmed players sit the hand out. The host sets a minimum bet on Player and Banker (10, 20, 50 or 100); other bets go in steps of a tenth of it, with chips to match. Table totals show as coloured circles on each betting box. The dealer sees the same table layout. The host also sets the most on each box, at 10, 20, 50 or 100 times its minimum. Result circles show a number for a natural 8 or 9 and a Banker win on 6, with a gold line on top for a Banker pair and underneath for a Player pair. The dealer's cards and results stay at the top while the page scrolls, and a Rounds button shows every hand's cards, bets and payouts. The game stops when fewer than 40 cards are left in the shoe, until the dealer starts a new one.

### Changed

- **Card Shuffler** (1-3-5): on the player screen the banker's cards and your own cards stay in view, and the other players sit three across in up to two rows (four across, sliding left and right, when there are more than six), with the deck beside the banker's cards.
- **Card Shuffler** (1-3-5): the deal animation is slower, about a third of a second between cards.

## 2026-12-30

### Added
- **Card Shuffler**: new 1-3-5 preset (banker against up to 8 players, rounds of 1, 3 and 5 cards, squeeze-to-reveal, one bet for all three rounds, no win or loss when neither side has Ngao, and a private score record; same points or three pictures on both sides in the 3-card round is a draw, the bet panel stays on screen, the banker can add or remove players during a session, opened cards show to everyone with a flip effect and the Ngao result, and totals show for each game and overall; the banker sees every player on a table like the players do, with a separate score summary at the bottom). Chor Dee setup now hides the deck, player and card options.
- **Card Shuffler** (`card-shuffler.html`, Beta): virtual poker card shuffler and dealer for 1–8 players with online rooms, seat picking with anticlockwise turns, a shared pool with rounds, a Chor Dee preset and custom deals (1 or more decks, optional Jokers), sorting by number, suit or hand, put aside groups, and Find buttons for 2, 3 and 5 card combinations. Can be added to the phone Home Screen. In Chor Dee it can block plays that break the basic rules; a red Object button lets players challenge a play so it can be taken back; a small Play anyway button for special cases, which the others must accept; seated names show in blue; the turn shows in the centre of the table; cards left stay hidden until a red Last Card alert; a summary page shows how many cards each player has left, with Deal Next Game; and a Testing mode lets the host start alone and play the empty seats.
- **CourtDraw Maker** (`schedule-maker.html`): round robin schedules for singles, doubles and teams, with fixed or rotating partners, scores, standings, partner and opponent tables, a printable score sheet, a Help guide and a bright theme. Also estimated finish time, optional club/date/title, a lock once all results are in, a New game button, coloured standings, tie ranking options, a match summary per player, and Default, Compact and Full round views. Share gives a view link and an edit link, kept up to date through a Google Sheet (`schedule-maker/schedule-maker.gs`).

### Changed
- **Card Shuffler** (Chor Dee): after a single 2♠, a pair of 2s with the 2♠, or three 2s, everyone passes automatically and that player starts the next round.
- **Main Menu**: Card Games & Scorekeeping is now the first group and includes Card Shuffler; Family is now the last group. The filter buttons follow the same order.
- **Main Menu**: CourtDraw Maker card under Utilities Tools, also listed in What's New and the feedback form.
- **Main Menu**: Card Shuffler card (Beta) under Multiplayer Games, also listed in What's New and the feedback form.
- **中文 Mandarin** (`mandarin.html`): categories are grouped under theme tabs with matching character icons, levels sit in one row, and long category names are shorter.

---

## 2026-12-28

### Updated
- **Poker Tracker**: new End game button (or tap the clock) with a confirmation. It stops the timer, and the final cash-outs are listed together under one time. Resume game undoes it.
- **Poker Tracker**: new Guide button that explains a game from start to finish. Even-width buttons and a blue Chip transfer button.
- **Poker Tracker**: new Chip transfer button to move chips from one player to another. Both stay at the table and On table does not change. The Undo last button is gone: tap a ledger entry to edit or delete it. In the ledger, Buy-in is green, Cash-out is red and a transfer row is blue. When the table is settled, anyone still seated is given a Cash-out of $0 automatically, listed under the last cash-out without a time or dividing line.
- **Poker Tracker**: a settled game shows a two-half pie chart of winners and contributors in the Players box. Tap the chart for the list, and tap the box again for the chart. A full screen button sits at its top right. Players who broke even are named under the pie. Players who have cashed out move to the bottom of the list.
- **Poker Tracker**: the On table figure is blue while a game is open and green when it shows Balanced / Settled. It also counts the players still at the table, and the player list shows how many have played today.
- **Poker Tracker**: at most 10 players at the table at once. A game timer runs in the On table box, and a settled game shows the total time played. The totals card shows On table large, with players and time as small badges and slim Buy-in and Cash-out buttons. On phones it stays pinned at the top while scrolling.
- **Poker Tracker**: fixed Safari on iPhone showing a blank player count and timer after an update, because it kept the old script.

### Moved
- Tidied the root folder: the Chor Dai Dee scripts are now in `chordee/`, the Poker Tracker scripts in `poker-tracker/`, and `hall-of-fame.gs` is in `assets/`. Web page addresses are unchanged.

### Added
- **Poker Tracker** (`poker-tracker.html`): rebuild of the old buy-in / cash-out app, with Google Sheets storage (`poker-tracker.gs`), separate view and edit links, settlement list, Classic (default: blue for the editor, green in viewer mode) and dark themes, and a centred VIEWER MODE title on the view link, and a three-column desktop layout (ledger, players, totals). The sheet also lists each player's result. On desktop the ledger and player list scroll within the screen, and the On table figure is larger. Tapping the Buy-in or Cash-out box picks a player and opens the amount window. Once a game balances, buy-ins and cash-outs are closed and players are listed from biggest win to biggest loss. The view and edit link buttons copy the link and show it with a Copy button. Online sync is connected. Now linked from the Main Menu in place of the old PokerManager page.

### Changed
- **Main Menu**: new description on the Chor Dai Dee Scorecard card, which is now titled 锄大D Scorecard. The Poker Tracker card opens the new page, and What's New lists the rebuild.

## 2026-12-27

### Changed
- **Chor Dai Dee Scorecard**: the Special column has a minimum width, so it stays two rows on phones.
- **Chor Dai Dee Scorecard**: a long player name slides inside its column instead of widening the table. The saved screenshot shows the whole name.
- **Chor Dai Dee History**: BONUS and ♦3 labels on each round; the bonus amount shows as a coloured pill before the cards left. On phones the tables fit the screen without sideways swiping, and long names slide inside their box.
- **Chor Dai Dee Scorecard**: bonus amount buttons are now 2, 5, 10 and Other.
- **Chor Dai Dee Scorecard**: more than one bonus per round. [+] in the row adds another; [1] [2] … in the bonus window switch between them to edit or delete each one.
- **Chor Dai Dee Scorecard bonus quick fill**: pick the winner, the amount and who pays (everyone, or one player covering all), and the values are filled in. The manual + / − boxes were removed.
- **Chor Dai Dee Scorecard bonus**: entered values show as boxes in place of the Bonus button; the "total must be zero" warning appears only after Done.
- **Chor Dai Dee Scorecard**: Bonus now opens a window, so table rows keep their height.
- **Chor Dai Dee Scorecard**: the yellow winner highlight in Game Results is off while a row has an invalid winner entry.
- **Chor Dai Dee Scorecard**: a row warning now takes the place of the Special box contents, so the row height no longer jumps.
- **Chor Dai Dee Scorecard (dark theme)**: brighter yellow winner block, more vibrant score colours, and a clearer delete button (red with a white bin).
- **Chor Dai Dee Scorecard**: Game Results stay blank, instead of showing 0, until a round has a winner or bonus points.

---

## 2026-12-26

### Added
- **Scorecard history viewer** (`chordee-history.html`, opened with **📜 View History** on the scorecard; not linked from the Main Menu): asks for name + passcode and shows only that name’s games (players listed from biggest winner to loser, boxed winner and Total row, collapsible leaderboard).
- **3 players in the Chor Dai Dee Scorecard**: a 3 / 4 players switch next to the theme button replaces the separate ChorDeeCalcfor3 page. Each mode keeps its own game, names and settings (games from the old 3-player page carry over). 3-player defaults: 17 cards, x2 ≥10, x3 ≥15, x4 ≥17. The footer no longer shows x4 as “N/A” at 17.
- **Private Scorecard history** (`chordee-history.gs`): **☁️ Save History** asks each scorekeeper to create a unique name and a passcode (or sign in). Games are encrypted in the browser before they reach the Google Sheet, so only the name and passcode can open them. A forgotten passcode cannot be recovered.
- Scorecard warns when a round has two or more 0s, or all cards are filled with no 0 (the card boxes turn red, the round is not scored, and Save History waits until it is fixed).
- **☁️ Save History** stays greyed out until at least one round has a winner, so games with no result are not saved.
- Scorecard rules box: ♦3 (拉尾) now says it doubles only the payments to the winner, not side bets (the scoring itself is unchanged).
- Scorecard fixes: bonus points now count as soon as they are typed; player names are saved as soon as they are typed.
- **Chor Dai Dee Scorecard** moved into this site (`chordee-scorecard.html` + `chordee-scorecard.js`, was the separate ChorDeeCalc page). New CCC dark theme with the Main Menu button; the original red–yellow look is kept as **🧧 Classic** (button at the top right, remembered on this device). Table sizes and font sizes are unchanged. Saved games carry over (same storage). Main Menu card now opens the new page.
- Scorecard maths checked and fixed: a round is scored only when all 4 card counts are filled in and exactly one player has 0 (half-typed rows or two 0s no longer score); a blank BASE / threshold box no longer breaks the totals (blank threshold = off); round-up ignores tiny floating-point errors (e.g. weight 0.2 side bets); "Other Amount" ignores blank or 0.

### Changed
- **Chor Dai Dee Scorecard (dark theme)**: brighter table with white number boxes so the numbers are easier to read. Classic theme unchanged.
- **Chor Dai Dee Scorecard**: removed the **Export CSV** button.
- **Main Menu**: the two Chor Dai Dee cards are now one (3 / 4 players), and the Feedback list has one Scorecard entry.
- **Win the Square Hall of Fame**: each recorded win now shows the board size, e.g. “Alex beat Ben (5×5 board · vs Hard bot)”.
- **Dots Hall of Fame**: each recorded win now shows how much of the board both sides held, e.g. “Alex beat Ben (52.3% vs 30.1% of the board · vs Hard bot)”.
- **Main Menu header**: the CCC logo and "CCC Apps" now sit on one line, centred. When you scroll down they shrink into a small bar pinned at the top (centred on computers, top-left on phones so it stays clear of the clock) while the rest of the page scrolls; scrolling back to the top restores the full-size title. Tap the bar to jump back to the top. The shrink follows the scroll position (transform only), so it is smooth in Safari too.

## 2026-12-25

### Changed
- **One layout for the games** (`assets/game-layout.css`): the same title bar with the Hall of Fame button at the top right on all six games. On computers the board stays fixed, with the description on the left and controls on the right (Cannon Duel keeps its battlefield on the left). On phones the board stays on top, then controls, then the description.
- **Hall of Fame** opens faster: scores are fetched in the background after the Main Menu or a game page has loaded, and the last copy shows at once while newer scores are checked.

---

## 2026-12-24

### Added
- **Hall of Fame for more games** (`assets/hall-of-fame.js`): Double Layer Tic-Tac-Toe, Dots (Tochki) and Win the Square record round winners (wins against the Bot count, default names are never recorded). Fix the L-Block ranks each difficulty by fewest moves, then time. Capture 'em All ranks by fewest marbles left, then time. `hall-of-fame.gs` accepts the new game names and needs redeploying as a new version.
- **Cannon Duel** (`cannon-duel.html`): projectile motion game. Set angle and velocity (2 decimal places) to hit the other cannon, with blastable trees, walls and buildings on random maps. Two players on one phone or online on two devices (room code), computer on Easy/Medium/Hard, and Training mode. Shot log and "Show the maths". Matches are 3 lives each, with a new map after every hit: map 1 calm, wind from map 2 (scaled to gravity; it changes with each new map, or after 5 shots without a hit, with a bounce-and-enlarge effect), and from map 3 a teleport to another planet. Planet mode (unlocks after 5 finished games) and a Maths challenge (g = 10, find the velocity, worked solution). Sound effects (fire, tree, wall, building, target hit) with a mute button. Day, dawn, rain and night weather (picked at random for each map) with matching land and building lights. The battlefield stays in view while scrolling: controls on the right on computers, below it on phones (edge to edge). Added to the Main Menu (Multiplayer Games). Optional player names, a blinking cannon for whose turn it is, a private shot log online, play pauses while the sky-hit message shows, and a large centred alert when the wind changes. Hall of Fame for "Shot in One" (first shot on a map hits), ranked by time taken; shared scores need the Google Apps Script in `hall-of-fame.gs`. The Hall of Fame also lists round winners (who beat who) for players who entered their own name, with a brighter design.
- **Capture 'em All** (`capture-em-all.html`): Solo Noble peg solitaire on a wooden 33-hole board with black marbles. Undo, restart, best score, and when no jumps are left it offers a 31-step Expert solution. Five themes: Classic wood, Metal & crystal, Cartoon, Futuristic neon and Random colours. Added to the Main Menu (Puzzle Games).

### Changed
- Main Menu: date and yellow 7-segment LED clock beside the settings button (smaller on phones).
- Main Menu: World Cup 2026 Pool and Pickleball Betting Pool moved into a new **Past Events** group at the bottom (folded by default, cards dimmed). The **Pools** filter is now **Past**. Photo Search shows an orange BETA label.

### Added
- **Photo Search, Beta** (`photo-search.html`; still has bugs to fix; rotate and straighten buttons, finds turned text, reads red number labels): count things with the phone camera — Auto (items on a plain background), Find similar (tap one), Tap count, Faces (counts only, no identification) and Look for (find a word or number in one photo or several). Photos are processed on the device; Faces and Look for download their detector on first use (data in `photo-search-data/`). Added to the Main Menu (Utilities Tools).

---

## 2026-12-22

### Added
- **中文 Mandarin** (`mandarin.html`): everyday Chinese characters by situation — 19 categories (问候 Greeting, 家庭, 数字, 餐厅, 学校, 购物 Shopping, 公共交通, 方向, 旅行, 天气与时间, 身体与健康, 情绪, 运动, 游戏, 电脑和电子产品, 科技 Technology, 社交媒体, 节日, 马来西亚), each in 4 levels 基本 / 初级 / 中级 / 高级 with at least 20 words per level — 1,523 words with lowercase pinyin, 🔊 pronunciation, example sentences, stroke-order animation and tracing (笔顺 / 练习, Hanzi Writer), ★/↻ marks and a quiz. The quiz does not read answers aloud; a 🔊 button appears under the question after you answer. 练习 Practise opens full screen (one big character at a time) and closes by itself 500 ms after the last character is traced. Speech fixed for iPhone/iPad Safari. On phones and tablets a tip explains that Silent mode mutes the spoken words (✕ hides it for good). The same tip and iPhone speech fix are in **Vocabulary**. Added to the Main Menu (Learning).
- `learning-data/` folder for the learning word lists: `mandarin-data.js`, and `vocab-data.js` (the Vocabulary word list, moved out of `vocabulary.html`).
- **Vocabulary** (`vocabulary.html`): Year 4 to Year 12 word list (1,350 words) with meanings, synonyms/antonyms, examples, pronunciation, mastered/revise marks and quizzes — restyled in the CCC dark theme with the Main Menu button. Added to the Main Menu in a new **📚 Learning** group (with a Learning filter button; phone filter grid is now 3 × 3).
- Main Menu: **What's New 📝** section above Feedback & Ideas (folded until clicked) — one short line per date: [App] Added / Rebuild / Updated. Edit the `CHANGES` list near the bottom of `index.html`.
- **Win the Square** (`win-the-square.html`): new Dots & Boxes game — draw lines, close a box to claim it and go again, most squares wins. 2 players, vs Bot (Easy / Medium / Hard — Hard plays the endgame perfectly) and online rooms. Board sizes 3×3 to 8×8; added to the Main Menu (Multiplayer Games).
- **TicTacToe Mastermind** (`tictactoe-mastermind/`): trains a neural-network bot for Double Layer Tic-Tac-Toe by self-play (double-click `train.command`). One bot plays both Classic and Alive mode. Rules copied from the page and checked move for move; a perfect-play solver grades the bot on Classic positions. Comes with a starter bot (80 iterations).
- Double Layer Tic-Tac-Toe: **🤖 vs Bot** in New Match — choose a bot, difficulty (Easy / Medium / Hard / Expert) and your side.

### Changed
- Every page now tells the browser its colour (`theme-color`), so Safari's tab bar and the phone status bar match the page (dark on the apps, dark brown on the family tree pages) instead of a bright grey guess.
- Safari 26 ignores `theme-color` and takes the bar colour from the page itself: the Main Menu's page background is now a solid colour behind the portrait (it was see-through), and the shared style gives every dark page a solid page colour too.
- Main Menu: What's New and Feedback & Ideas now slide open and closed smoothly (no animation if the device asks for reduced motion).

---

## 2026-12-21

### Added
- **Dotz Mastermind** (`dotz-mastermind/`): trains a neural-network bot for Dots by self-play on the MacBook (double-click `train.command`). Rules copied from dotz.html and checked move for move.
- Dots (dotz.html): **🤖 vs Bot** in New Game — choose a bot, difficulty (Easy / Medium / Hard / Expert) and your side (X or O).
- Main Menu: new **Feedback & Ideas 💡** section at the bottom (folded away until clicked; full page width). Visitors pick an app, choose Bug / Idea / Praise, write a message and (optionally) a name. Answers go privately to the "CCC Apps Feedback" Google Form. Includes a hidden anti-spam box (honeypot), a 30-second wait between messages, and `index.html?app=…#feedback` to pre-select an app.
- `assets/ccc.css` — one shared style for every page: Plus Jakarta Sans text with Fredoka titles, indigo main buttons, 12 px corners, and a **← Main Menu** button (with the CCC logo) at the top-left of every page.

### Changed
- Main Menu background avatar: new default **🔄 Auto (every hour)** in Page settings — the avatar changes on every o'clock (CCC portrait → Matrix → Detail → …). Picking one avatar by hand still keeps it.
- Main Menu search & filter buttons: computer — wide round search bar with the buttons in one row below; phone — search bar with a 4 × 2 grid of icon tiles. Buttons now glow in their category colour (Main Menu only).
- Fix the L-Block (computer): click a shape to pick it up — it follows the mouse; click the board to place it at the nearest spot without any rotation; Arrow keys / R rotate; after placing, the next block stays in hand with the same rotation. Esc or right-click puts it down. Removed the "drag away to change shape" feature that rotated blocks by accident.
- Games (Tic-Tac-Toe, Dots, Fix the L-Block) and the SVG Editor now use the shared style: slate background, indigo main buttons (L-Block and SVG Editor were blue), 12 px corners, Fredoka titles.
- Main Menu keeps its own background and colours; it now uses the shared fonts, 12 px corners and an indigo "Fix screen" button.
- Family tree page and editor keep their cream & gold colours; they now use Plus Jakarta Sans text (Chinese headings stay Noto Serif SC), 12 px corners and the Main Menu button.

---

## 2026-12-10 (evening)

### Added
- Family tree editor: birthday privacy now has three choices for people and spouses: 公开生日, 🔒 只隐藏月日 (the year and age stay visible), and 🔒 完全隐藏 (no date or age). The full date is always encrypted with the family password.
- Main Menu Easter egg 🥚: scroll up and down quickly on a phone, or wiggle the mouse on a computer, and a fake cracked-screen appears (each repeat adds another crack). After 10 seconds a "Gotcha" message offers to fix the screen. Shaking an Android phone also triggers it. Cracks appear almost instantly as fine hairline cracks; the Gotcha message pops up in the centre. Can be switched off in ⚙️ Page settings.

### Changed
- Main Menu cards are now 95% transparent by default.

---

## 2026-12-10

### Family tree
- Hidden birthdays (people and spouses) are encrypted with a family password; only the editor can unlock them, the family tree page keeps them blank.
- Spouse details: birth date, death date, 已故 and age. In the tree, spouses show by name only.
- 农历 lunar dates on hover, and automatic ages (现年 / 享年).
- Details panel lists descendants up to 玄孙辈 with 内/外 counts; deceased shown in red.
- Chart no longer jumps when selecting (the selected person glows); both pages remember the last tree position after reload.
- Removed the "共 N 位族人" total from the 源流世系 tab.
- Details panel: ♂ is blue and ♀ is pink.
- Names made consistent in simplified Chinese (16 traditional names converted; 林月昇 kept). All dates use YYYY-MM-DD; the editor tidies dates automatically.
- Tree editor: new ☁️ 保存到 GitHub button uploads the family data straight to GitHub using a personal access token kept in the browser.
- Added the 崇字辈诗 above the 尚字辈诗 on the family tree page.
- Ages from a birth year only are now simply current year − birth year (no more "约").
- Fixed: saving a new hidden birthday no longer erases other hidden birthdays.

---

## 2026-12-09

### Family tree
- Added the Chuah Family Tree page (`chuah_family_tree.html`) with generation-label and typo corrections, linked from a new **Family** group at the top of the Main Menu.
- Added a tree editor and a shared data file in `family-tree/`; the family tree page now builds everything from that file.
- Editor: add, edit, move and delete people; list and chart views; 💾 saves straight to the data file.
- 源流世系 tab is now an interactive list/chart tree with a details panel.
- Spouse 已故 checkbox, and all dates can be left blank.

### Added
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

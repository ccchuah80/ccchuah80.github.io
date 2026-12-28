/**
 * Hall of Fame for the CCC games. One Google Sheet serves every game.
 *
 * Setup (once):
 *  1. Create a new Google Sheet, then Extensions > Apps Script.
 *  2. Replace the code there with this file and save.
 *  3. Deploy > New deployment > type "Web app".
 *     Execute as: Me.  Who has access: Anyone.
 *  4. Allow the permissions, then copy the web app URL (it ends in /exec).
 *  5. In cannon-duel.html, put that URL in:  const HALL_URL='';
 *
 * Changing this file later (keeps the same URL):
 *  paste the new code, save, then Deploy > Manage deployments > pencil icon >
 *  Version: New version > Deploy.
 */
const GAMES = ['Cannon Duel', 'Double Layer Tic-Tac-Toe', 'Dots (Tochki)', 'Win the Square', "Capture 'em All",
  'Fix the L-Block (Easy)', 'Fix the L-Block (Medium)', 'Fix the L-Block (Difficult)'];
const HIGHER_IS_BETTER = [];            // games where a bigger score wins

function sheet_() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  let s = book.getSheetByName('Scores');
  if (!s) { s = book.insertSheet('Scores'); s.appendRow(['Date', 'Game', 'Name', 'Score', 'Detail']); }
  return s;
}

// stops a nickname such as "=1+1" from being run as a spreadsheet formula
function safe_(text, max) {
  const t = String(text || '').trim().slice(0, max);
  return /^[=+\-@]/.test(t) ? "'" + t : t;
}

function json_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

// one row per round won; a blank name means that player used a default name
function rounds_() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  let s = book.getSheetByName('Rounds');
  if (!s) { s = book.insertSheet('Rounds'); s.appendRow(['Date', 'Game', 'Winner', 'Loser', 'Detail']); }
  return s;
}

function addRound_(d) {
  const winner = safe_(d.winner, 12), loser = safe_(d.loser, 12);
  if (!winner && !loser) return json_({ ok: false });
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  rounds_().appendRow([new Date(), d.game, winner, loser, safe_(d.detail, 80)]);
  lock.releaseLock();
  return json_({ ok: true });
}

// wins and losses for each name, plus the latest results
function roundTable_(game) {
  const rows = rounds_().getDataRange().getValues().slice(1).filter(r => r[1] === game).reverse();
  const by = {};
  const add = (name, key) => {
    if (!name) return;
    const id = 'n:' + String(name).toLowerCase();
    if (!by[id]) by[id] = { name: String(name), won: 0, lost: 0 };
    by[id][key]++;
  };
  rows.forEach(r => { add(r[2], 'won'); add(r[3], 'lost'); });
  const tally = Object.keys(by).map(k => by[k]).sort((a, b) => b.won - a.won || a.lost - b.lost).slice(0, 10);
  const recent = rows.slice(0, 8).map(r => ({ winner: String(r[2]), loser: String(r[3]), detail: String(r[4]) }));
  return json_({ tally: tally, recent: recent });
}

function doPost(e) {
  const d = JSON.parse(e.postData.contents);
  if (GAMES.indexOf(d.game) < 0) return json_({ ok: false });
  if (d.type === 'round') return addRound_(d);
  const score = Number(d.score);
  if (!isFinite(score) || score < 0) return json_({ ok: false });
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  sheet_().appendRow([new Date(), d.game, safe_(d.name, 12) || 'Anonymous', score, safe_(d.detail, 80)]);
  lock.releaseLock();
  return json_({ ok: true });
}

function doGet(e) {
  const game = e.parameter.game;
  if (e.parameter.view === 'rounds') return roundTable_(game);
  const sign = HIGHER_IS_BETTER.indexOf(game) < 0 ? 1 : -1;
  const top = sheet_().getDataRange().getValues().slice(1)
    .filter(r => r[1] === game)
    .sort((a, b) => sign * (a[3] - b[3]))
    .slice(0, 10)
    .map(r => ({ name: String(r[2]), score: r[3], detail: String(r[4]) }));
  return json_(top);
}

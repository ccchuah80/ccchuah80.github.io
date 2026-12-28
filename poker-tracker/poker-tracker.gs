/**
 * Poker Tracker storage (Google Apps Script, bound to its own Google Sheet).
 *
 * Set up:
 *  1. Make a NEW Google Sheet (not the Chor Dai Dee one).
 *  2. Extensions > Apps Script, delete what is there, paste this whole file, Save.
 *  3. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
 *  4. Copy the URL that ends in /exec and paste it into PK_URL in poker-tracker/poker-tracker.js.
 *
 * Two links per game:
 *  - the edit link holds a secret edit key;
 *  - the view link holds only the view id, which is a fingerprint of the edit key.
 * A view id can read a game. Only the edit key can change or delete it, and the
 * edit key is never stored in the sheet.
 */
var SHEET = 'Games';
var MAX_GAMES = 3000;
var MAX_DATA = 45000; // a sheet cell holds 50,000 characters

function doPost(e) {
  var req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return reply({ error: 'bad request' }); }
  if (req.action === 'get') {
    if (!isHex(req.view)) return reply({ error: 'bad request' });
    var found = find(sheet(), req.view);
    return reply(found ? { ok: true, rev: found.rev, data: found.data } : { error: 'not found' });
  }
  if ((req.action !== 'save' && req.action !== 'delete') || !isHex(req.key)) return reply({ error: 'bad request' });

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return reply({ error: 'busy' });
  try {
    var sh = sheet(), view = viewOf(req.key), game = find(sh, view);
    if (req.action === 'delete') {
      if (game) sh.deleteRow(game.row);
      return reply({ ok: true });
    }
    if (!validData(req.data)) return reply({ error: 'too big or not a game' });
    var rev = Number(req.rev) || 0;
    if (!game) {
      if (rev !== 0) return reply({ error: 'not found' });
      if (sh.getLastRow() - 1 >= MAX_GAMES) return reply({ error: 'sheet full' });
      sh.appendRow(['k' + view, 1, new Date(), req.data, results(req.data)]);
      return reply({ ok: true, rev: 1 });
    }
    // someone else saved first: hand their copy back instead of overwriting it
    if (rev !== game.rev) return reply({ error: 'conflict', rev: game.rev, data: game.data });
    sh.getRange(game.row, 2, 1, 4).setValues([[rev + 1, new Date(), req.data, results(req.data)]]);
    return reply({ ok: true, rev: rev + 1 });
  } finally {
    lock.releaseLock();
  }
}

function sheet() {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var sh = book.getSheetByName(SHEET);
  if (!sh) {
    sh = book.insertSheet(SHEET);
    sh.appendRow(['View id', 'Revision', 'Updated', 'Game data', 'Results']);
    sh.setFrozenRows(1);
  }
  if (sh.getRange(1, 5).getValue() === '') sh.getRange(1, 5).setValue('Results');
  return sh;
}

/** Run once from the editor to fill in Results for games saved earlier. */
function fillResults() {
  var sh = sheet(), last = sh.getLastRow();
  if (last < 2) return;
  var out = sh.getRange(2, 4, last - 1, 1).getValues().map(function (r) { return [results(String(r[0]))]; });
  sh.getRange(2, 5, last - 1, 1).setValues(out);
}

// "Jason +300, Annie +56, James -106"; players still in the game show as "playing"
function results(data) {
  try {
    var d = JSON.parse(data), sum = {}, cashed = {}, left = 0, bought = 0;
    d.ledger.forEach(function (t) {
      var sign = t.type === 'in' ? -1 : 1;
      sum[t.p] = (sum[t.p] || 0) + sign * t.amt;
      left -= sign * t.amt;
      if (sign < 0) bought += t.amt; else cashed[t.p] = true;
    });
    var balanced = bought > 0 && left === 0;
    var text = d.players.map(function (p) {
      return { name: String(p.name), done: balanced || !!cashed[p.id], net: (sum[p.id] || 0) / 100 };
    }).sort(function (a, b) {
      return (b.done - a.done) || (a.done ? b.net - a.net : 0);
    }).map(function (p) {
      return p.name + ' ' + (p.done ? (p.net > 0 ? '+' : '') + p.net : '(playing)');
    }).join(', ');
    // a leading = + - @ would make the sheet treat a name as a formula
    return /^[=+\-@]/.test(text) ? "'" + text : text;
  } catch (err) { return ''; }
}

function find(sh, view) {
  var last = sh.getLastRow();
  if (last < 2) return null;
  var ids = sh.getRange(2, 1, last - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (ids[i][0] === 'k' + view) {
      var row = sh.getRange(i + 2, 1, 1, 4).getValues()[0];
      return { row: i + 2, rev: Number(row[1]), data: String(row[3]) };
    }
  }
  return null;
}

function isHex(s) { return typeof s === 'string' && /^[0-9a-f]{32}$/.test(s); }

function viewOf(key) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, key, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('').slice(0, 32);
}

function validData(s) {
  if (typeof s !== 'string' || s.length > MAX_DATA || s.charAt(0) !== '{') return false;
  try {
    var d = JSON.parse(s);
    return Array.isArray(d.players) && Array.isArray(d.ledger);
  } catch (err) { return false; }
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

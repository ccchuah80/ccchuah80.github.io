/**
 * CourtDraw Maker storage (Google Apps Script, bound to its own Google Sheet).
 *
 * Set up:
 *  1. Make a NEW Google Sheet (not the Poker Tracker one).
 *  2. Extensions > Apps Script, delete what is there, paste this whole file, Save.
 *  3. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
 *  4. Copy the URL that ends in /exec and paste it into SYNC_URL in schedule-maker.html.
 *
 * Two links per schedule:
 *  - the edit link holds a secret edit key;
 *  - the view link holds only the view id, which is a fingerprint of the edit key.
 * A view id can read a schedule. Only the edit key can change or delete it, and the
 * edit key is never stored in the sheet.
 */
var SHEET = 'Schedules';
var MAX_ROWS = 3000;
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
    var sh = sheet(), view = viewOf(req.key), item = find(sh, view);
    if (req.action === 'delete') {
      if (item) sh.deleteRow(item.row);
      return reply({ ok: true });
    }
    if (!validData(req.data)) return reply({ error: 'too big or not a schedule' });
    var rev = Number(req.rev) || 0;
    if (!item) {
      if (rev !== 0) return reply({ error: 'not found' });
      if (sh.getLastRow() - 1 >= MAX_ROWS) return reply({ error: 'sheet full' });
      sh.appendRow(['k' + view, 1, new Date(), req.data, title(req.data), results(req.data)]);
      return reply({ ok: true, rev: 1 });
    }
    // someone else saved first: hand their copy back so the page can combine the two
    if (rev !== item.rev) return reply({ error: 'conflict', rev: item.rev, data: item.data });
    sh.getRange(item.row, 2, 1, 5).setValues([[rev + 1, new Date(), req.data, title(req.data), results(req.data)]]);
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
    sh.appendRow(['View id', 'Revision', 'Updated', 'Schedule data', 'Game', 'Results (won-lost)']);
    sh.setFrozenRows(1);
  }
  return sh;
}

// a leading = + - @ would make the sheet treat a name as a formula
function safe(text) { return /^[=+\-@]/.test(text) ? "'" + text : text; }

// "Badminton doubles, 9 players, 3 of 18 rounds scored"
function title(data) {
  try {
    var d = JSON.parse(data), done = 0;
    d.S.forEach(function (rd, k) {
      if (rd.every(function (m, j) { var s = d.scores[k + '-' + j]; return s && s[0] !== '' && s[1] !== ''; })) done++;
    });
    return safe(d.cfg.game + ' ' + d.cfg.format + ', ' + d.cfg.players.length + ' players, ' + done + ' of ' + d.S.length + ' rounds scored');
  } catch (err) { return ''; }
}

// "Jeff 3-1, Annie 2-2", most wins first
function results(data) {
  try {
    var d = JSON.parse(data);
    var rows = d.cfg.players.map(function (p) { return { name: String(p.name), w: 0, l: 0 }; });
    Object.keys(d.scores).forEach(function (key) {
      var at = key.split('-'), m = d.S[at[0]][at[1]], s = d.scores[key];
      if (s[0] === '' || s[1] === '' || Number(s[0]) === Number(s[1])) return;
      var winner = Number(s[0]) > Number(s[1]) ? 0 : 1;
      m[winner].forEach(function (p) { rows[p].w++; });
      m[1 - winner].forEach(function (p) { rows[p].l++; });
    });
    return safe(rows.sort(function (a, b) { return b.w - a.w || a.l - b.l; })
      .map(function (r) { return r.name + ' ' + r.w + '-' + r.l; }).join(', '));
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
    return Array.isArray(d.cfg.players) && Array.isArray(d.S) && typeof d.scores === 'object';
  } catch (err) { return false; }
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

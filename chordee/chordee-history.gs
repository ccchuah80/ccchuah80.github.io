/**
 * Chor Dai Dee Scorecard — private game history in Google Sheets.
 *
 * Each scorekeeper creates a unique name and a passcode. Their games are encrypted in
 * the browser with that passcode before they are sent here, so the sheet (and its owner)
 * only sees names, dates and scrambled text. The passcode itself is never sent.
 * A forgotten passcode cannot be recovered.
 *
 * Set up (once):
 *  1. Create a new Google Sheet, then Extensions > Apps Script.
 *  2. Replace all the code with this file and Save.
 *  3. Deploy > New deployment > type "Web app".  Execute as: Me.  Who has access: Anyone.
 *  4. Allow the permissions, then copy the web app URL (it ends in /exec).
 *  5. In chordee/chordee-scorecard.js, put that URL in:  const CD_HISTORY_URL = '';
 *
 * Changing this file later (keeps the same URL):
 *  Deploy > Manage deployments > Web app > pencil icon > Version: New version > Deploy.
 *
 * Tabs, created automatically:
 *  Users — one line per name.
 *  Saves — one line per game (saving the same game again replaces its line).
 * Older "Games" and "Rounds" tabs are no longer used.
 */

const USERS_HEAD = ['Name', 'Name key', 'Passcode check', 'Created'];
const SAVES_HEAD = ['Name key', 'Game ID', 'Saved at', 'Encrypted game'];
const MAX_USERS = 5000;
const MAX_GAMES_PER_USER = 1000;
const MAX_TRIES = 10; // wrong passcodes per name in 10 minutes

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const d = JSON.parse(e.postData.contents);
    const name = String(d.name || '').trim();
    if (!/^[\p{L}\p{N}][\p{L}\p{N} _.\-]{1,19}$/u.test(name) || !/^[0-9a-f]{64}$/.test(d.auth)) {
      return reply_({ ok: false, error: 'bad data' });
    }
    const key = name.normalize('NFC').toLowerCase();
    lock.waitLock(20000);

    if (d.action === 'register') return register_(name, key, d.auth);

    const cache = CacheService.getScriptCache();
    const tries = Number(cache.get('fail:' + key) || 0);
    if (tries >= MAX_TRIES) return reply_({ ok: false, error: 'too many tries' });
    const user = user_(key);
    if (!user || user[2] !== hash_(d.auth)) {
      cache.put('fail:' + key, String(tries + 1), 600);
      return reply_({ ok: false, error: 'wrong name or passcode' });
    }

    if (d.action === 'login') return reply_({ ok: true, name: String(user[0]) });
    if (d.action === 'save') return save_(key, d.gameId, d.data);
    if (d.action === 'list') {
      const games = data_(sheet_('Saves', SAVES_HEAD))
        .filter(r => r[0] === key)
        .map(r => ({ saved: r[2], data: r[3] }));
      return reply_({ ok: true, name: String(user[0]), games: games });
    }
    return reply_({ ok: false, error: 'bad data' });
  } catch (err) {
    return reply_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function register_(name, key, auth) {
  const users = sheet_('Users', USERS_HEAD);
  if (user_(key)) return reply_({ ok: false, error: 'name taken' });
  if (users.getLastRow() > MAX_USERS) return reply_({ ok: false, error: 'full' });
  // the leading ' keeps names such as "123" as text
  users.appendRow(["'" + name, "'" + key, hash_(auth), new Date()]);
  return reply_({ ok: true, name: name });
}

function save_(key, gameId, data) {
  if (!/^[a-z0-9-]{6,40}$/i.test(gameId) || !/^v1\.[A-Za-z0-9+\/=]{20,45000}$/.test(data)) {
    return reply_({ ok: false, error: 'bad data' });
  }
  const sh = sheet_('Saves', SAVES_HEAD);
  const rows = data_(sh);
  const line = ["'" + key, "'" + gameId, "'" + new Date().toISOString(), data];
  let mine = 0;
  for (let i = 0; i < rows.length; i++) {
    if (rows[i][0] !== key) continue;
    if (rows[i][1] === gameId) {
      sh.getRange(i + 2, 1, 1, line.length).setValues([line]);
      return reply_({ ok: true });
    }
    mine++;
  }
  if (mine >= MAX_GAMES_PER_USER) return reply_({ ok: false, error: 'full' });
  sh.appendRow(line);
  return reply_({ ok: true });
}

function user_(key) {
  return data_(sheet_('Users', USERS_HEAD)).find(r => r[1] === key);
}

function data_(sh) {
  const last = sh.getLastRow();
  return last < 2 ? [] : sh.getRange(2, 1, last - 1, 4).getValues();
}

function sheet_(name, head) {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  let sh = book.getSheetByName(name);
  if (!sh) {
    sh = book.insertSheet(name);
    sh.appendRow(head);
    sh.getRange(1, 1, 1, head.length).setFontWeight('bold');
    sh.setFrozenRows(1);
    // unused columns count towards the sheet's cell limit, so remove them
    if (sh.getMaxColumns() > head.length) sh.deleteColumns(head.length + 1, sh.getMaxColumns() - head.length);
  }
  return sh;
}

function hash_(text) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text)
    .map(b => ((b + 256) % 256).toString(16).padStart(2, '0')).join('');
}

function reply_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

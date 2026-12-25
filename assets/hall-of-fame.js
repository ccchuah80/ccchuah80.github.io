/* Shared Hall of Fame for the CCC games. Scores go to the Google Apps Script in hall-of-fame.gs.
   Only players who typed their own name are recorded. */
(() => {
'use strict';
const URL_ = 'https://script.google.com/macros/s/AKfycbxahcuZBn2oRbTVMu5eq3WbOfAo7NlaPdou3E6LHL848Jhr0o9Vly87O2gIRNuDy8epgg/exec';
const clean = t => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 12);
const real = t => { const n = clean(t); return /^((player )?[ab12]|player|computer|bot|pc|anonymous)?$/i.test(n) ? '' : n; };
const read = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
const list = k => { try { const a = JSON.parse(read(k, '[]')); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
const name1 = () => real(read('cannonName1', '')), name2 = () => real(read('cannonName2', '')); // shared with Cannon Duel
let peerName = '', tabs = [], current = 0, asked = 0, pending = null;

const css = `
#hofx,#hofxAsk{margin:auto;width:min(400px,94vw);max-height:88vh;overflow:auto;box-sizing:border-box;border:4px solid #ffd60a;border-radius:20px;color:#fff;padding:18px;text-align:center;font-family:system-ui,sans-serif;
  background:linear-gradient(160deg,#ff2d75 0%,#8b2cff 48%,#0a6cff 100%);box-shadow:0 0 0 4px #ff8a00,0 0 40px #ffd60aaa}
#hofx::backdrop,#hofxAsk::backdrop{background:#000c}
#hofx h3,#hofxAsk h3{margin:0 0 8px;font-size:25px;font-weight:900;color:#ffe45c;text-shadow:0 2px 0 #b3005e}
#hofx input,#hofxAsk input{width:100%;box-sizing:border-box;min-height:42px;margin:4px 0;border-radius:10px;border:3px solid #ffd60a;background:#fff;color:#111;font:800 16px system-ui,sans-serif;text-align:center}
.hofx-row{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:8px}
.hofx-row button{border:0;border-radius:10px;background:#fff;color:#3b0a6b;font:800 14px system-ui,sans-serif;padding:8px 14px;min-height:38px;cursor:pointer}
.hofx-row button.on{background:#ffd60a;color:#2b1400}
.hofx-box{background:#fff;color:#1b1035;border-radius:14px;padding:6px 10px;margin:10px 0 6px;text-align:left}
.hofx-box ol{list-style:none;margin:0;padding:0}
.hofx-box li{display:flex;align-items:center;gap:8px;padding:7px 8px;margin:4px 0;border-radius:10px;background:#eee9ff;font-weight:800}
.hofx-box li:nth-child(1){background:#ffe45c}.hofx-box li:nth-child(2){background:#dbe4f0}.hofx-box li:nth-child(3){background:#ffc99a}
.hofx-box li small{display:block;font-weight:500;opacity:.7}
.hofx-box li b{margin-left:auto;text-align:right}
.hofx-box h4{margin:8px 0 2px;font-size:14px;color:#8b2cff}
.hofx-box p{margin:3px 0;font-size:13px}
.hofx-note{font-size:12px}
.hofx-open{border:2px solid #fff8;border-radius:12px;cursor:pointer;color:#fff;font:900 14px system-ui,sans-serif;padding:8px 12px;min-height:40px;text-shadow:0 1px 3px #000a;white-space:nowrap;
  background:linear-gradient(100deg,#ff8a00,#ff2d75,#8b2cff);box-shadow:0 0 12px #ff2d7588}
@media (max-width:640px){.hofx-open span{display:none}}
#hofxToast{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:100;width:max-content;max-width:92vw;padding:10px 14px;border-radius:12px;background:#111a36;border:2px solid #ffd60a;color:#fff;font:700 13px system-ui,sans-serif;text-align:center;pointer-events:none}
`;
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
/* shared scores are fetched ahead of time and the last copy is kept on this device, so the box opens at once */
const pending_ = new Map(); // key -> { at, promise }
const keyOf = (game, rounds) => game + (rounds ? '|rounds' : '');
const peek = (game, rounds) => { try { return JSON.parse(read('hofCache:' + keyOf(game, rounds), 'null')); } catch (e) { return null; } };
function load(game, rounds) {
  const key = keyOf(game, rounds), seen = pending_.get(key);
  if (seen && Date.now() - seen.at < 30000) return seen.promise;
  const entry = { at: Date.now() };
  entry.promise = fetch(`${URL_}?game=${encodeURIComponent(game)}${rounds ? '&view=rounds' : ''}`).then(r => r.json()).then(data => {
    const good = rounds ? !!(data && data.tally) : Array.isArray(data);
    if (good && pending_.get(key) === entry) write('hofCache:' + key, JSON.stringify(data));
    return data;
  });
  entry.promise.catch(() => { if (pending_.get(key) === entry) pending_.delete(key); });
  pending_.set(key, entry);
  return entry.promise;
}
const forget = game => { pending_.delete(keyOf(game, false)); pending_.delete(keyOf(game, true)); };
/* list is [[game, isRounds], ...]; starts once the page has finished loading, three at a time */
function preload(list) {
  const queue = [...list];
  const next = () => { const item = queue.shift(); if (item) load(...item).catch(() => {}).then(next); };
  const start = () => setTimeout(() => { next(); next(); next(); }, 300);
  if (document.readyState === 'complete') start(); else addEventListener('load', start, { once: true });
}
const send = data => fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(data) })
  .then(r => r.json()).then(r => { forget(data.game); if (!r.ok) toast('Not shared: the Google script needs its new version.'); }).catch(() => toast('Could not reach the Hall of Fame. Saved on this device.'));
function toast(text) {
  document.getElementById('hofxToast')?.remove();
  const t = el('div', { id: 'hofxToast', textContent: text }); t.setAttribute('role', 'status');
  document.body.append(t); setTimeout(() => t.remove(), 4500);
}

let box, ask;
function build() {
  if (box) return;
  document.head.append(el('style', { textContent: css }));
  const input = (key, hint) => {
    const i = el('input', { maxLength: 12, placeholder: hint, value: read(key, ''), autocomplete: 'off' }); i.setAttribute('aria-label', hint); i.dataset.key = key;
    i.oninput = () => write(key, clean(i.value)); return i;
  };
  const names = el('div', { id: 'hofxNames' }, input('cannonName1', 'Your name'), input('cannonName2', 'Second player (same device)'));
  box = el('dialog', { id: 'hofx' }, el('h3', { textContent: '🏆 Hall of Fame 🏆' }), names,
    el('div', { className: 'hofx-row', id: 'hofxTabs' }),
    el('div', { className: 'hofx-box' }, el('ol', { id: 'hofxRows' }), el('div', { id: 'hofxRecent' })),
    el('div', { className: 'hofx-note', id: 'hofxNote' }),
    el('div', { className: 'hofx-row' }, el('button', { type: 'button', textContent: 'Close', className: 'on', onclick: () => box.close() })));
  const field = el('input', { maxLength: 12, placeholder: 'Your nickname', autocomplete: 'off', id: 'hofxName' });
  ask = el('dialog', { id: 'hofxAsk' }, el('h3', { id: 'hofxTitle' }), el('div', { id: 'hofxInfo' }), field,
    el('div', { className: 'hofx-row' }, el('button', { type: 'button', textContent: 'Skip', onclick: () => ask.close() }),
      el('button', { type: 'button', className: 'on', id: 'hofxSave', textContent: 'Save to Hall of Fame', onclick: save })));
  field.onkeydown = e => { if (e.key === 'Enter') save(); };
  // keep typing and tapping in these boxes away from the game's own shortcuts
  for (const d of [box, ask]) { for (const t of ['keydown', 'pointerdown', 'contextmenu']) d.addEventListener(t, e => e.stopPropagation()); document.body.append(d); }
}

function row(rank, title, small, score) {
  const who = el('span', { textContent: title }); if (small) who.append(el('small', { textContent: small }));
  return el('li', {}, el('span', { textContent: ['🥇', '🥈', '🥉'][rank] || `${rank + 1}.` }), who, el('b', { textContent: score }));
}
function tally(rounds) {
  const by = new Map(), add = (n, k) => { if (!n) return; const id = n.toLowerCase(); if (!by.has(id)) by.set(id, { name: n, won: 0, lost: 0 }); by.get(id)[k]++; };
  rounds.forEach(r => { add(r.winner, 'won'); add(r.loser, 'lost'); });
  return { tally: [...by.values()].sort((a, b) => b.won - a.won || a.lost - b.lost).slice(0, 10), recent: rounds.slice(0, 8) };
}
const $ = id => document.getElementById(id);
function draw(tab, data) {
  const rounds = tab.type === 'rounds';
  const rows = rounds ? data.tally : data;
  $('hofxRows').replaceChildren(...rows.map((e, i) => rounds ? row(i, e.name, `lost ${e.lost}`, `won ${e.won}`) : row(i, e.name, '', e.detail)));
  const recent = rounds ? data.recent : [];
  $('hofxRecent').replaceChildren(...(recent.length ? [el('h4', { textContent: 'Latest results' })] : []), ...recent.map(r => el('p', {
    textContent: `${r.winner && r.loser ? `${r.winner} beat ${r.loser}` : r.winner ? `${r.winner} won a game` : `${r.loser} lost a game`}${r.detail ? ` (${r.detail})` : ''}` })));
  return rows.length;
}
function show(index = current) {
  build(); current = index;
  const tab = tabs[current], rounds = tab.type === 'rounds', mine = ++asked, note = t => { $('hofxNote').textContent = t; };
  const none = rounds ? 'No winners yet. Enter your name and win a game!' : 'No results yet. Be the first!';
  $('hofxNames').hidden = !rounds; // puzzles ask for a name when you finish
  for (const i of $('hofxNames').children) i.value = read(i.dataset.key, '');
  $('hofxTabs').replaceChildren(...(tabs.length > 1 ? tabs.map((t, i) => el('button', { type: 'button', textContent: t.label, className: i === current ? 'on' : '', onclick: () => show(i) })) : []));
  const here = list('hof:' + tab.game);
  const saved = peek(tab.game, rounds);
  if (saved) note(draw(tab, saved) ? 'Everyone’s top 10. Checking for newer scores…' : none);
  else { draw(tab, rounds ? tally(here) : here); note('Loading everyone’s scores…'); }
  if (!box.open) box.showModal();
  load(tab.game, rounds).then(data => {
    if (mine !== asked) return;
    if (rounds && !data.tally) return note('The Google script needs its new version. Showing this device only.');
    note(draw(tab, data) ? 'Everyone’s top 10.' : none);
  }).catch(() => { if (mine === asked) note(saved ? 'Could not check for newer scores. Showing the last copy.' : 'Could not load the shared list. Showing this device only.'); });
}
function save() {
  const name = real($('hofxName').value);
  if (!name || !pending) { $('hofxName').placeholder = 'Type your own name to be recorded'; $('hofxName').value = ''; return; }
  const entry = { name, score: pending.score, detail: pending.detail }, key = 'hof:' + pending.game;
  if (pending.onlyBest) write('hofBest:' + pending.game, pending.score);
  write(key, JSON.stringify([...list(key), entry].sort((a, b) => a.score - b.score).slice(0, 10)));
  if (!name1()) write('cannonName1', name);
  send({ game: pending.game, ...entry });
  pending = null; ask.close();
}
const time = s => s < 60 ? `${s.toFixed(1)} s` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`;

window.HOF = {
  peek, load, forget, preload,
  /* adds the trophy button; "before" or "into" is a CSS selector */
  setup({ games, before, into, className }) {
    build(); tabs = games;
    preload(games.map(t => [t.game, t.type === 'rounds']));
    const b = el('button', { type: 'button', className: 'hofx-open ' + (className || ''), id: 'hofxOpen', innerHTML: '🏆<span> Hall of Fame</span>', title: 'Hall of Fame' });
    b.setAttribute('aria-label', 'Hall of Fame'); b.onclick = () => show();
    const ref = before && document.querySelector(before);
    if (ref) ref.before(b); else document.querySelector(into || 'body').append(b);
  },
  /* two-player games: call once when a game has a winner.
     winner is 'P1' or 'P2'; botSeat is the Bot's seat or null; mySeat is this device's seat when online */
  matchEnd({ game, winner, botSeat = null, online = false, mySeat = null, detail = '' }) {
    if (online && mySeat !== 'P1') return; // the room creator records it, once
    const names = online ? { P1: name1(), P2: real(peerName) } : botSeat ? { P1: name1(), P2: name1() } : { P1: name1(), P2: name2() };
    if (botSeat) names[botSeat] = '';
    const loser = winner === 'P1' ? 'P2' : 'P1';
    const round = { winner: names[winner], loser: names[loser], detail };
    if (!round.winner && !round.loser) return toast('Add your name in 🏆 Hall of Fame to be recorded.');
    write('hof:' + game, JSON.stringify([round, ...list('hof:' + game)].slice(0, 200)));
    send({ game, type: 'round', ...round });
  },
  /* online games: swap names with the other device */
  link(conn) {
    peerName = '';
    const hello = () => conn.send({ type: 'hofName', name: name1() });
    conn.on('open', hello);
    conn.on('data', m => { if (m && m.type === 'hofName') peerName = clean(m.name); });
  },
  /* one-player puzzles: value is the main result (lower is better), then time decides */
  puzzle({ game, value, seconds, result, onlyBest = false }) {
    const score = value * 100000 + Math.min(99999, Math.round(seconds * 10) / 10);
    if (onlyBest) {
      const best = +read('hofBest:' + game, 'Infinity');
      if (!(score < best)) return; // saved in save(), so a skipped result is offered again
    }
    build();
    pending = { game, score, onlyBest, detail: `${result} · ${time(seconds)}` };
    $('hofxTitle').textContent = onlyBest ? '⭐ New best!' : '🎉 Solved!';
    $('hofxInfo').textContent = `${game}: ${pending.detail}`;
    $('hofxName').value = name1(); $('hofxName').placeholder = 'Your nickname';
    ask.showModal();
  }
};
})();

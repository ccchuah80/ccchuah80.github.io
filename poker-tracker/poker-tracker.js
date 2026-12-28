// Poker Tracker. Money is handled in cents so that decimals always balance.

// Paste the /exec URL of the deployed poker-tracker/poker-tracker.gs here to turn on online sync and view links.
const PK_URL = 'https://script.google.com/macros/s/AKfycbxwPKSACbmqUDbzFVudrrKIYa2XlSiVDD77nZE4m0emKRljgYnmU0EMYwaJ7w8L7hl7/exec';

const PK_STORE = 'pkGames';
const MAX_SEATS = 10;   // players at the table at once; more can join as others cash out
const $ = id => document.getElementById(id);

let game = null;   // { view, edit (null for viewers), data, rev, dirty, updated }
let pushing = false;
let problem = '';  // why the last save or load failed

/* ---------- small helpers ---------- */
function el(tag, text, cls) {
	const e = document.createElement(tag);
	if (text !== undefined) e.textContent = text;   // names are only ever written as text
	if (cls) e.className = cls;
	return e;
}
function button(text, cls, onClick) {
	const b = el('button', text, 'ccc-btn' + (cls ? ' ' + cls : ''));
	b.type = 'button';
	b.onclick = onClick;
	return b;
}
const cents = v => Math.round(parseFloat(String(v).replace(',', '.')) * 100);
const money = c => (c < 0 ? '-' : '') + '$' + (Math.abs(c) % 100 ? (Math.abs(c) / 100).toFixed(2) : String(Math.abs(c) / 100));
const signed = c => (c > 0 ? '+' : '') + money(c);
const tone = c => c > 0 ? 'up' : c < 0 ? 'down' : '';
const newId = () => Math.random().toString(36).slice(2, 10);
const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
const newKey = () => hex(crypto.getRandomValues(new Uint8Array(16)));
async function viewOf(key) {
	const sum = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
	return hex(new Uint8Array(sum)).slice(0, 32);
}
const clock = t => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const day = t => new Date(t).toLocaleDateString('en-GB');

/* ---------- this device ---------- */
function stored() {
	try { return JSON.parse(localStorage.getItem(PK_STORE)) || {}; } catch (e) { return {}; }
}
function keep(g) {
	const all = stored();
	if (!g.edit && all[g.view] && all[g.view].edit) return;   // a view link never wipes the edit key kept here
	all[g.view] = g;
	try { localStorage.setItem(PK_STORE, JSON.stringify(all)); } catch (e) { problem = 'This browser is not letting the page save.'; }
}
function forget(view) {
	const all = stored();
	delete all[view];
	try { localStorage.setItem(PK_STORE, JSON.stringify(all)); } catch (e) { /* nothing to remove */ }
}

/* ---------- the server ---------- */
async function call(body) {
	// text/plain keeps the browser from sending a pre-check that Apps Script cannot answer
	const res = await fetch(PK_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body), credentials: 'omit' });
	return res.json();
}

async function push() {
	const g = game;
	if (!PK_URL || !g || !g.edit || !g.dirty || pushing || g.conflict) return;
	if (!g.rev && !g.data.players.length) return;   // nothing worth storing yet
	pushing = true;
	const sent = JSON.stringify(g.data);
	let again = false;
	try {
		const out = await call({ action: 'save', key: g.edit, rev: g.rev, data: sent });
		if (out.ok || (out.error === 'conflict' && out.data === sent)) {
			g.rev = out.rev;
			g.dirty = JSON.stringify(g.data) !== sent;
			again = g.dirty;
			problem = '';
		} else if (out.error === 'conflict') {
			g.conflict = { rev: out.rev, data: out.data };
		} else {
			problem = out.error === 'not found' ? 'This game was deleted online.' : 'Not saved online: ' + out.error + '.';
		}
		if (stored()[g.view]) keep(g);
	} catch (e) {
		problem = 'Not saved online yet. It will try again.';
	}
	pushing = false;
	render();
	if (again || (game !== g && game && game.dirty)) push();
}

async function pull(loud) {
	const g = game;
	if (!PK_URL || !g || g.dirty || pushing) return;
	try {
		const out = await call({ action: 'get', view: g.view });
		if (game !== g || g.dirty || pushing) return;   // changed while waiting
		if (out.ok) {
			problem = '';
			g.loaded = true;
			if (out.rev !== g.rev) {
				g.rev = out.rev;
				g.data = JSON.parse(out.data);
				g.updated = Date.now();
				keep(g);
			}
		} else if (out.error === 'not found' && (g.rev || !g.edit)) {
			problem = 'This game was not found online. It may have been deleted.';
		}
	} catch (e) {
		if (loud || !g.loaded) problem = 'Could not reach the server. Showing what is on this device.';
	}
	render();
}

/* ---------- money ---------- */
function totals(data) {
	const per = new Map(data.players.map(p => [p.id, { id: p.id, name: p.name, in: 0, out: 0, cashed: false, seated: false }]));
	let totalIn = 0, totalOut = 0;
	for (const t of data.ledger) {
		const p = per.get(t.p);
		if (!p) continue;
		// seated follows the latest entry, so a player who buys in again after cashing out counts again
		if (t.type === 'in') { p.in += t.amt; totalIn += t.amt; p.seated = true; }
		else { p.out += t.amt; totalOut += t.amt; p.cashed = true; p.seated = false; }
	}
	return { players: [...per.values()], in: totalIn, out: totalOut, left: totalIn - totalOut };
}

const seatedCount = players => players.filter(p => p.seated).length;

// from the game's creation to now, or to the last entry once it is settled
function playedMs(data, balanced) {
	const end = balanced ? Math.max(...data.ledger.map(x => x.t)) : Date.now();
	return Math.max(0, end - data.created) || 0;
}
function clockTime(ms) {
	const s = Math.floor(ms / 1000);
	return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(n => String(n).padStart(2, '0')).join(':');
}
function spokenTime(ms) {
	const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
	return h ? `${h}h ${m}m` : `${m}m ${s % 60}s`;
}
function tick() {
	if (!game) return;
	const t = totals(game.data);
	$('timer').textContent = clockTime(playedMs(game.data, t.in > 0 && t.left === 0));
}

// who pays whom, biggest amounts first
function settlement(players) {
	const owe = players.map(p => ({ name: p.name, n: p.out - p.in })).filter(p => p.n < 0).sort((a, b) => a.n - b.n);
	const get = players.map(p => ({ name: p.name, n: p.out - p.in })).filter(p => p.n > 0).sort((a, b) => b.n - a.n);
	const lines = [];
	let i = 0, j = 0;
	while (i < owe.length && j < get.length) {
		const amt = Math.min(-owe[i].n, get[j].n);
		lines.push(`${owe[i].name} pays ${get[j].name} ${money(amt)}`);
		owe[i].n += amt;
		get[j].n -= amt;
		if (!owe[i].n) i++;
		if (!get[j].n) j++;
	}
	return lines;
}

// makes a change only if the money still adds up; returns an error message otherwise
function change(edit) {
	const next = JSON.parse(JSON.stringify(game.data));
	edit(next);
	const t = totals(next);
	if (t.left < 0) return `Cash-out would be ${money(-t.left)} more than the buy-ins.`;
	const seats = seatedCount(t.players);
	if (seats > MAX_SEATS && seats > seatedCount(totals(game.data).players)) return `The table is full (${MAX_SEATS} players). Cash someone out first.`;
	game.data = next;
	game.dirty = true;
	game.updated = Date.now();
	keep(game);
	render();
	push();
	return '';
}

/* ---------- pop-up window ---------- */
function closeBox() {
	$('overlay').hidden = true;
	$('box').replaceChildren();
}
// buttons: [label, class, handler]. A handler that returns text keeps the window open and shows it.
function openBox(title, parts, buttons) {
	const form = el('form');
	const error = el('p', '', 'error');
	error.setAttribute('role', 'alert');
	const actions = el('div', undefined, 'actions');
	const run = fn => {
		const msg = fn ? fn() : '';
		if (msg) error.textContent = msg;
		else if (msg !== false) closeBox();
	};
	buttons.forEach(([label, cls, fn]) => actions.appendChild(button(label, cls, () => run(fn))));
	form.onsubmit = e => { e.preventDefault(); const main = buttons[buttons.length - 1]; run(main[2]); };
	const go = el('button');
	go.hidden = true;   // lets the Enter key work
	form.append(el('h2', title), ...parts, error, go, actions);
	$('box').replaceChildren(form);
	$('overlay').hidden = false;
}

function field(label, value, mode) {
	const wrap = el('div');
	const input = el('input');
	input.value = value;
	input.autocomplete = 'off';
	input.setAttribute('aria-label', label);
	if (mode) input.inputMode = mode;
	input.onfocus = () => input.select();
	wrap.append(el('label', label), input);
	return { wrap, input };
}
function amountField(label, value, quick) {
	const f = field(label, value, 'decimal');
	const chips = el('div', undefined, 'chips');
	quick.forEach(([text, v]) => chips.appendChild(button(text, '', () => { f.input.value = v; })));
	f.wrap.insertBefore(chips, f.input);
	return f;
}
const quickBuy = [['50', 50], ['100', 100], ['200', 200], ['500', 500]];

function readAmount(input, allowZero) {
	const text = input.value.trim().replace(',', '.');
	if (!/^\d+(\.\d{1,2})?$|^\.\d{1,2}$/.test(text)) return null;
	const c = cents(text);
	return c > 0 || (allowZero && c === 0) ? c : null;
}

/* ---------- actions ---------- */
function addPlayer() {
	const name = field('Name', '');
	name.input.maxLength = 24;
	const buy = amountField('Buy-in', (game.data.buyIn || 20000) / 100, quickBuy);
	openBox('Add player', [name.wrap, buy.wrap], [['Cancel', ''], ['Add', 'ccc-btn-primary', () => {
		const n = name.input.value.trim(), amt = readAmount(buy.input);
		if (!n) return 'Enter a name.';
		if (game.data.players.some(p => p.name.toLowerCase() === n.toLowerCase())) return 'That name is already in this game.';
		if (amt === null) return 'Enter a buy-in above 0.';
		return change(d => {
			const id = newId();
			d.players.push({ id, name: n });
			d.ledger.push({ id: newId(), p: id, type: 'in', amt, t: Date.now() });
			d.buyIn = amt;
		});
	}]]);
	name.input.focus();
}

function addEntry(player, type) {
	const t = totals(game.data);
	const me = t.players.find(p => p.id === player.id);
	const isIn = type === 'in';
	const amount = isIn
		? amountField('Amount', (game.data.buyIn || 20000) / 100, quickBuy)
		: amountField('Amount', '', [['0 (lost all)', 0], [`All on table (${money(t.left)})`, t.left / 100]]);
	const parts = [amount.wrap];
	if (!isIn && me.cashed) parts.unshift(el('p', `Already cashed out ${money(me.out)}. This adds to it. To correct a mistake, tap the entry in the ledger.`, 'muted'));
	openBox(`${isIn ? 'Buy-in' : 'Cash-out'}: ${player.name}`, parts, [['Cancel', ''], ['Save', 'ccc-btn-primary', () => {
		const amt = readAmount(amount.input, !isIn);
		if (amt === null) return isIn ? 'Enter an amount above 0.' : 'Enter an amount (0 or more).';
		return change(d => d.ledger.push({ id: newId(), p: player.id, type, amt, t: Date.now() }));
	}]]);
}

// opened from the Buy-in and Cash-out boxes: choose who, then the usual amount window
function pickPlayer(type) {
	if (!game || !game.edit) return;
	const isIn = type === 'in';
	const list = el('div', undefined, 'pick');
	totals(game.data).players.forEach(p => {
		list.appendChild(button(p.name, '', () => addEntry(p, type)));
	});
	if (isIn) {
		const full = seatedCount(totals(game.data).players) >= MAX_SEATS;
		const add = button(full ? `Table full (${MAX_SEATS})` : '＋ New player', 'ccc-btn-primary', addPlayer);
		add.disabled = full;
		list.appendChild(add);
	}
	else if (!game.data.players.length) list.appendChild(el('p', 'No players yet.', 'muted'));
	openBox(isIn ? 'Buy-in: who?' : 'Cash-out: who?', [list], [['Cancel', '']]);
}

function editEntry(entry) {
	const player = game.data.players.find(p => p.id === entry.p);
	const amount = field('Amount', entry.amt / 100, 'decimal');
	openBox(`${entry.type === 'in' ? 'Buy-in' : 'Cash-out'}: ${player.name}`, [amount.wrap], [
		['Cancel', ''],
		['Delete', 'danger', () => change(d => { d.ledger = d.ledger.filter(t => t.id !== entry.id); })],
		['Save', 'ccc-btn-primary', () => {
			const amt = readAmount(amount.input, entry.type === 'out');
			if (amt === null) return 'Enter a valid amount.';
			return change(d => { const t = d.ledger.find(x => x.id === entry.id); if (t) t.amt = amt; });
		}]
	]);
}

function editPlayer(player) {
	const name = field('Name', player.name);
	name.input.maxLength = 24;
	openBox('Edit player', [name.wrap], [
		['Cancel', ''],
		['Remove', 'danger', () => {
			if (!confirm(`Remove ${player.name} and all of their entries?`)) return false;
			return change(d => {
				d.players = d.players.filter(p => p.id !== player.id);
				d.ledger = d.ledger.filter(t => t.p !== player.id);
			});
		}],
		['Save', 'ccc-btn-primary', () => {
			const n = name.input.value.trim();
			if (!n) return 'Enter a name.';
			if (game.data.players.some(p => p.id !== player.id && p.name.toLowerCase() === n.toLowerCase())) return 'That name is already in this game.';
			return change(d => { const p = d.players.find(x => x.id === player.id); if (p) p.name = n; });
		}]
	]);
}

function undoLast() {
	const last = game.data.ledger[game.data.ledger.length - 1];
	if (!last) return;
	const player = game.data.players.find(p => p.id === last.p);
	if (!confirm(`Undo ${last.type === 'in' ? 'buy-in' : 'cash-out'} of ${money(last.amt)} for ${player.name}?`)) return;
	const msg = change(d => d.ledger.pop());
	if (msg) alert(msg);
}

async function deleteGame() {
	if (!confirm('Delete this game? The view and edit links will stop working.')) return;
	const g = game;
	if (PK_URL && g.rev) {
		try {
			const out = await call({ action: 'delete', key: g.edit });
			if (!out.ok) throw new Error(out.error);
		} catch (e) {
			alert('Not deleted: could not reach the server. Try again.');
			return;
		}
	}
	forget(g.view);
	goHome();
}

async function share(title, text, url) {
	try {
		if (navigator.share) { await navigator.share(url ? { title, text, url } : { title, text }); return; }
		await navigator.clipboard.writeText(url || text);
		alert('Copied.');
	} catch (e) {
		if (e.name === 'AbortError') return;
		const f = field('Copy this', url || text);
		openBox(title, [f.wrap], [['Close', 'ccc-btn-primary']]);
	}
}
const link = hash => location.href.split('#')[0] + hash;

// copies the link straight away and shows it, with a button to copy it again
function linkBox(title, url, note, canShare) {
	const f = field('Link', url);
	f.input.readOnly = true;
	const status = el('p', '', 'state up');
	status.setAttribute('role', 'status');
	const copy = async () => {
		let done = false;
		try {
			await navigator.clipboard.writeText(url);
			done = true;
		} catch (e) {
			f.input.select();
			try { done = document.execCommand('copy'); } catch (err) { /* copy by hand */ }
		}
		status.textContent = done ? '✓ Link copied' : 'Select the link above and copy it.';
	};
	const buttons = [['Close', '']];
	if (canShare && navigator.share) buttons.push(['Share…', '', () => { navigator.share({ title, url }).catch(() => {}); return false; }]);
	buttons.push(['📋 Copy', 'ccc-btn-primary', () => { copy(); return false; }]);
	openBox(title, [el('p', note, 'muted'), f.wrap, status], buttons);
	copy();
}

function shareView() {
	if (!PK_URL) return alert('View links work after online sync is set up.');
	if (!game.rev && game.edit) return alert('Add a player first, then share once it shows "Saved online".');
	linkBox('View link', link('#v=' + game.view), 'Anyone with this link can watch the game but not change it.', true);
}
function shareEdit() {
	linkBox('Edit link', link('#e=' + game.edit), '⚠️ Anyone with this link can change or delete this game. Give it only to someone you trust.', false);
}

/* ---------- screen ---------- */
function banner() {
	const box = $('banner');
	box.replaceChildren();
	if (game && game.conflict) {
		box.append(el('div', 'This game was also changed on another device. Which copy do you want to keep?'));
		const row = el('div', undefined, 'row');
		row.append(
			button('Use the online copy', '', () => {
				game.data = JSON.parse(game.conflict.data);
				game.rev = game.conflict.rev;
				game.dirty = false;
				delete game.conflict;
				keep(game);
				render();
			}),
			button('Keep this device’s copy', '', () => {
				game.rev = game.conflict.rev;
				delete game.conflict;
				render();
				push();
			})
		);
		box.append(row);
	} else if (problem) {
		box.textContent = '⚠️ ' + problem;
	} else if (!PK_URL) {
		box.textContent = 'Online sync is not set up yet, so games stay on this device and view links do not work.';
	}
	box.hidden = !box.hasChildNodes();
}

function render() {
	$('home').hidden = !!game;
	$('game').hidden = !game;
	const viewer = !!game && !game.edit;
	document.body.classList.toggle('viewer', viewer);
	$('mode').textContent = viewer ? 'VIEWER MODE' : 'buy-ins · cash-outs · settlement';
	banner();
	if (!game) return renderHome();

	const editor = !!game.edit;
	document.querySelectorAll('.edit').forEach(e => { e.hidden = !editor; });
	const t = totals(game.data);
	const balanced = t.in > 0 && t.left === 0;
	// once the money balances the game is settled: no more buy-ins or cash-outs
	const open = editor && !balanced;
	$('addBtn').hidden = !open;
	$('inBox').disabled = $('outBox').disabled = !open;
	$('inLabel').textContent = open ? 'Buy-in ＋' : 'Buy-in';
	$('outLabel').textContent = open ? 'Cash-out ＋' : 'Cash-out';
	$('totalIn').textContent = money(t.in);
	$('totalOut').textContent = money(t.out);
	$('totalLeft').textContent = money(t.left);
	$('state').textContent = balanced ? `✅ Balanced / Settled · ${spokenTime(playedMs(game.data, true))}` : '';
	$('game').classList.toggle('settled', balanced);
	const seated = balanced ? 0 : seatedCount(t.players);
	const full = seated >= MAX_SEATS;
	$('addBtn').disabled = full;
	$('addBtn').textContent = full ? `Table full (${MAX_SEATS})` : '＋ Add player';
	tick();
	$('seats').textContent = balanced ? `👥 ${t.players.length} ${t.players.length === 1 ? 'player' : 'players'}` : `👥 ${seated} / ${MAX_SEATS}${full ? ' · full' : ''}`;
	$('playersTitle').textContent = t.players.length ? `Players · ${t.players.length} today` : 'Players';
	$('state').className = 'state up';
	$('sync').textContent = !PK_URL ? '' : editor
		? (game.dirty && (game.rev || game.data.players.length) ? 'Saving…' : game.rev ? 'Saved online' : '')
		: 'Updates by itself';
	$('syncPhone').textContent = $('sync').textContent;

	// settled games and viewer mode show the biggest winner first; an open game keeps the order players were added
	const list = editor && !balanced ? t.players : [...t.players].sort((a, b) =>
		((b.cashed || balanced ? b.out - b.in : -Infinity) - (a.cashed || balanced ? a.out - a.in : -Infinity)) || b.in - a.in || a.name.localeCompare(b.name));
	$('players').replaceChildren(...list.map(p => {
		const row = el('div', undefined, 'player');
		const top = el('div', undefined, 'player-top');
		const name = el(editor ? 'button' : 'div', editor ? p.name + ' ✎' : p.name, 'name');
		if (editor) { name.type = 'button'; name.onclick = () => editPlayer(p); }
		const done = p.cashed || balanced;
		top.append(name, el('span', done ? signed(p.out - p.in) : '–', 'net ' + (done ? tone(p.out - p.in) : '')));
		const mid = el('div', undefined, 'player-mid');
		mid.append(el('span', `In ${money(p.in)} · Out ${p.cashed ? money(p.out) : '–'}`, 'muted'));
		if (open) {
			const acts = el('span', undefined, 'row');
			acts.append(button('+ Buy-in', 'ccc-btn-sm', () => addEntry(p, 'in')), button('Cash-out', 'ccc-btn-sm', () => addEntry(p, 'out')));
			mid.append(acts);
		}
		row.append(top, mid);
		return row;
	}));
	if (!list.length) $('players').append(el('p', editor ? 'No players yet. Tap “Add player”.' : 'No players yet.', 'muted'));

	const names = new Map(game.data.players.map(p => [p.id, p.name]));
	$('ledger').replaceChildren(...[...game.data.ledger].reverse().map(x => {
		const row = el(editor ? 'button' : 'div', undefined, 'entry');
		if (editor) { row.type = 'button'; row.onclick = () => editEntry(x); }
		row.append(el('span', `${clock(x.t)} · ${names.get(x.p)} · ${x.type === 'in' ? 'Buy-in' : 'Cash-out'}`), el('b', money(x.amt)));
		return row;
	}));
	if (!game.data.ledger.length) $('ledger').append(el('p', 'No entries yet.', 'muted'));

	const pays = balanced ? settlement(t.players) : [];
	$('settle').hidden = !balanced;
	$('payments').replaceChildren(...(pays.length ? pays : ['Everyone is even.']).map(line => el('div', line, 'pay')));
	$('undoBtn').disabled = !game.data.ledger.length;
}

function renderHome() {
	const all = Object.values(stored()).sort((a, b) => b.updated - a.updated);
	$('games').replaceChildren(...all.map(g => {
		const row = el('div', undefined, 'game');
		const info = el('div');
		info.append(el('b', `${day(g.data.created)} ${clock(g.data.created)}${g.edit ? '' : ' · view only'}`), el('div', g.data.players.map(p => p.name).join(', ') || 'No players', 'muted'));
		row.append(info, button('Open', 'ccc-btn-sm', () => { location.hash = g.edit ? 'e=' + g.edit : 'v=' + g.view; }));
		row.append(button('✕', 'ccc-btn-sm', () => {
			if (!confirm(g.edit ? 'Remove from this device? Without the edit link you cannot edit it again. (It is not deleted online.)' : 'Remove from this list?')) return;
			forget(g.view);
			render();
		}));
		return row;
	}));
	if (!all.length) $('games').append(el('p', 'None yet.', 'muted'));
}

/* ---------- which game the link points to ---------- */
function goHome() {
	history.pushState(null, '', location.pathname + location.search);
	game = null;
	problem = '';
	closeBox();
	render();
}

async function openFromLink() {
	const m = location.hash.match(/^#([ev])=([0-9a-f]{32})$/);
	closeBox();
	problem = '';
	if (!m) {
		game = null;
		if (location.hash) problem = 'That link is not complete.';
		return render();
	}
	const edit = m[1] === 'e' ? m[2] : null;
	const view = edit ? await viewOf(edit) : m[2];
	const saved = stored()[view];
	game = saved
		? { ...saved, edit }   // the link decides whether this visit can edit
		: { view, edit, rev: 0, dirty: false, updated: Date.now(), data: { created: Date.now(), players: [], ledger: [] } };
	if (!edit) { game.dirty = false; delete game.conflict; }
	render();
	if (game.dirty) push(); else pull(true);
}

/* ---------- start ---------- */
function applyTheme(theme) {
	document.body.classList.toggle('classic', theme === 'classic');
	$('themeBtn').textContent = theme === 'classic' ? '🌙 Dark' : '🃏 Classic';
}
let theme = 'classic';
try { theme = localStorage.getItem('pkTheme') || 'classic'; } catch (e) { /* default */ }
applyTheme(theme);
$('themeBtn').onclick = () => {
	theme = theme === 'classic' ? 'dark' : 'classic';
	try { localStorage.setItem('pkTheme', theme); } catch (e) { /* not remembered */ }
	applyTheme(theme);
};
$('newBtn').onclick = () => { location.hash = 'e=' + newKey(); };
$('gamesBtn').onclick = goHome;
$('addBtn').onclick = addPlayer;
$('inBox').onclick = () => pickPlayer('in');
$('outBox').onclick = () => pickPlayer('out');
$('undoBtn').onclick = undoLast;
$('deleteBtn').onclick = deleteGame;
$('shareViewBtn').onclick = shareView;
$('shareEditBtn').onclick = shareEdit;
$('refreshBtn').onclick = () => { if (game.dirty) push(); else pull(true); };
$('shareSettleBtn').onclick = () => share('Auto Settlement Suggestion', 'Auto Settlement Suggestion:\n' + settlement(totals(game.data).players).join('\n'));
$('overlay').onclick = e => { if (e.target === $('overlay')) closeBox(); };
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeBox(); });
window.addEventListener('hashchange', openFromLink);
window.addEventListener('online', push);
setInterval(tick, 1000);
setInterval(() => {
	if (document.hidden || !game) return;
	if (game.dirty) push(); else pull(false);
}, 15000);
openFromLink();

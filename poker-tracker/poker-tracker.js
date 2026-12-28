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
		// a chip transfer (x) is stored as an out and an in: it moves money between two players
		// but is not new money, and both stay at the table
		if (t.x) { p[t.type] += t.amt; continue; }
		// seated follows the latest entry, so a player who buys in again after cashing out counts again
		if (t.type === 'in') { p.in += t.amt; totalIn += t.amt; p.seated = true; }
		else { p.out += t.amt; totalOut += t.amt; p.cashed = true; p.seated = false; }
	}
	return { players: [...per.values()], in: totalIn, out: totalOut, left: totalIn - totalOut };
}

const seatedCount = players => players.filter(p => p.seated).length;

// from the game's creation to now, or to the last entry once it is settled
function playedMs(data, balanced) {
	const end = data.ended || (balanced ? Math.max(...data.ledger.map(x => x.t)) : Date.now());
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

// Once nothing is left on the table, everyone still seated has cashed out 0: write that in the ledger.
// These automatic entries are worked out again after every change, so correcting a mistake removes them.
function autoCashOut(data) {
	const before = new Map(data.ledger.filter(x => x.auto).map(x => [x.p, x]));
	data.ledger = data.ledger.filter(x => !x.auto);
	const t = totals(data);
	if (!(t.in > 0 && t.left === 0)) return;
	const last = data.ledger[data.ledger.length - 1];
	const rows = t.players.filter(p => p.seated).map(p => ({ id: (before.get(p.id) || {}).id || newId(), p: p.id, type: 'out', amt: 0, t: data.ended || last.t, auto: true }));
	// just under the cash-out that settled the game (the ledger shows newest first)
	data.ledger.splice(data.ledger.length - 1, 0, ...rows);
}

// makes a change only if the money still adds up; returns an error message otherwise
function change(edit) {
	const next = JSON.parse(JSON.stringify(game.data));
	edit(next);
	autoCashOut(next);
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
	$('box').classList.remove('wide');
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
		return change(d => {
			const entry = { id: newId(), p: player.id, type, amt, t: Date.now() };
			// after End game, final cash-outs share the time the game ended and are listed together
			if (d.ended && type === 'out') { entry.t = d.ended; entry.end = true; }
			d.ledger.push(entry);
		});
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

function transferChips() {
	if (!game || !game.edit) return;
	const at = totals(game.data).players.filter(p => p.seated);
	const picked = { from: null, to: null };
	const columns = el('div', undefined, 'cols');
	const buttons = { from: [], to: [] };
	const show = () => ['from', 'to'].forEach(side => buttons[side].forEach(([b, id]) => {
		const on = picked[side] === id;
		b.classList.toggle('ccc-btn-primary', on);
		b.setAttribute('aria-pressed', on);
		b.disabled = picked[side === 'from' ? 'to' : 'from'] === id;   // nobody transfers to themself
	}));
	['from', 'to'].forEach(side => {
		const col = el('div', undefined, 'col');
		col.append(el('label', side === 'from' ? 'From' : 'To'), ...at.map(p => {
			const b = button(p.name, '', () => { picked[side] = picked[side] === p.id ? null : p.id; show(); });
			buttons[side].push([b, p.id]);
			return b;
		}));
		columns.append(col);
	});
	show();

	const buy = game.data.buyIn || 20000;
	const amount = field('Amount', buy / 100, 'decimal');
	const chips = el('div', undefined, 'chips');
	const marks = [];
	const mark = chosen => marks.forEach(b => {
		b.classList.toggle('ccc-btn-primary', b === chosen);
		b.setAttribute('aria-pressed', b === chosen);
	});
	// half, the same, and double the buy-in
	[buy / 2, buy, buy * 2, null].forEach(c => {
		const b = button(c === null ? 'Custom' : money(Math.round(c)), '', () => {
			mark(b);
			if (c === null) { amount.input.value = ''; amount.input.focus(); }
			else amount.input.value = Math.round(c) / 100;
		});
		marks.push(b);
		chips.append(b);
	});
	mark(marks[1]);
	amount.input.oninput = () => mark(marks[3]);
	amount.wrap.insertBefore(chips, amount.input);

	openBox('Chip transfer', [columns, amount.wrap], [['Cancel', ''], ['Transfer', 'ccc-btn-primary', () => {
		const amt = readAmount(amount.input);
		if (!picked.from || !picked.to) return 'Choose who the chips go from and to.';
		if (amt === null) return 'Enter an amount above 0.';
		const left = totals(game.data).left;
		if (amt > left) return `Only ${money(left)} is on the table.`;
		return change(d => {
			const x = newId(), t = Date.now();
			d.ledger.push({ id: newId(), x, p: picked.from, type: 'out', amt, t }, { id: newId(), x, p: picked.to, type: 'in', amt, t });
		});
	}]]);
}

// both halves of a chip transfer, or just the entry itself
const sameMove = (a, b) => b.x ? a.x === b.x : a.id === b.id;
function moveName(entry) {
	const name = id => (game.data.players.find(p => p.id === id) || {}).name;
	if (!entry.x) return `${name(entry.p)} · ${entry.type === 'in' ? 'Buy-in' : 'Cash-out'}`;
	const half = type => game.data.ledger.find(t => t.x === entry.x && t.type === type) || {};
	return `⇄ ${name(half('out').p)} → ${name(half('in').p)}`;
}

function editEntry(entry) {
	const player = game.data.players.find(p => p.id === entry.p);
	const amount = field('Amount', entry.amt / 100, 'decimal');
	const title = entry.x ? `Chip transfer: ${moveName(entry).slice(2)}` : `${entry.type === 'in' ? 'Buy-in' : 'Cash-out'}: ${player.name}`;
	const parts = [amount.wrap];
	if (entry.auto) parts.unshift(el('p', 'Added automatically when the table was settled. To undo it, correct the entry that was wrong.', 'muted'));
	openBox(title, parts, [
		['Cancel', ''],
		// an automatic entry would only come straight back, so it has no Delete
		...(entry.auto ? [] : [['Delete', 'danger', () => change(d => { d.ledger = d.ledger.filter(t => !sameMove(t, entry)); })]]),
		['Save', 'ccc-btn-primary', () => {
			const amt = readAmount(amount.input, entry.type === 'out' && !entry.x);
			if (amt === null) return 'Enter a valid amount.';
			return change(d => d.ledger.filter(t => sameMove(t, entry)).forEach(t => {
				if (amt !== t.amt) delete t.auto;   // typed in by hand now
				t.amt = amt;
			}));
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
				// their transfers go too, on both sides
				const moved = new Set(d.ledger.filter(t => t.p === player.id && t.x).map(t => t.x));
				d.ledger = d.ledger.filter(t => t.p !== player.id && !moved.has(t.x));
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

/* ---------- the chart of a settled game ---------- */
let showList = false;   // the chart is tapped to show the list, the list to get the chart back

function svg(tag, attrs, text) {
	const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
	for (const k in attrs) e.setAttribute(k, attrs[k]);
	if (text !== undefined) e.textContent = text;
	return e;
}

// two half circles: winners on the left, contributors (those who lost) on the right, each slice a share of its own side
function resultChart(players) {
	// each half is listed clockwise: up the left side, down the right, so the biggest is at the top of both
	const won = players.filter(p => p.out > p.in).sort((a, b) => (a.out - a.in) - (b.out - b.in));
	const lost = players.filter(p => p.out < p.in).sort((a, b) => (a.out - a.in) - (b.out - b.in));
	const W = 360, H = 290, cy = 155, r = 84;
	const chart = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'pie', role: 'img' });
	const even = players.filter(p => p.out === p.in);   // no slice, so they are named under the pie
	let bottom = cy + r;
	chart.setAttribute('aria-label', [...won, ...lost, ...even].map(p => `${p.name} ${signed(p.out - p.in)}`).join(', '));
	[[won, -1, 'Winners'], [lost, 1, 'Contributors']].forEach(([list, side, title]) => {
		const cx = W / 2 + side * 4;   // the small gap between the halves
		const total = list.reduce((sum, p) => sum + Math.abs(p.out - p.in), 0);
		const point = (a, k) => [cx + k * Math.sin(a), cy - k * Math.cos(a)];
		chart.append(svg('text', { x: W / 2 + side * 62, y: 16, 'text-anchor': 'middle', class: 'pie-title' }, title));
		let a = side > 0 ? 0 : Math.PI;
		const labels = list.map((p, i) => {
			const share = Math.abs(p.out - p.in) / total, end = a + share * Math.PI, mid = (a + end) / 2;
			// winners: the biggest is the brightest green; contributors: the biggest is the lightest red
			const step = list.length > 1 ? i / (list.length - 1) : side < 0 ? 1 : 0;
			const light = side < 0 ? 22 + step * 30 : 75 - step * 45;
			const [x1, y1] = point(a, r), [x2, y2] = point(end, r);
			chart.append(svg('path', { d: `M${cx} ${cy}L${x1} ${y1}A${r} ${r} 0 0 1 ${x2} ${y2}Z`, fill: `hsl(${side < 0 ? 105 : 0} 60% ${light}%)`, class: 'slice' }));
			const percent = Math.round(share * 100) + '%', inside = share >= 0.11;
			if (inside) {
				const [x, y] = point(mid, r * 0.68);
				chart.append(svg('text', { x, y: y + 4, 'text-anchor': 'middle', class: 'pie-percent', fill: light > 55 ? '#3b0d0d' : '#fff' }, percent));
			}
			a = end;
			const [ex, ey] = point(mid, r);
			return { p, ex, ey, y: point(mid, r + 14)[1], note: signed(p.out - p.in) + (inside ? '' : ` · ${percent}`) };
		});
		// keep the two-line labels from sitting on each other
		labels.sort((x, y) => x.y - y.y);
		labels.forEach((l, i) => { l.y = Math.max(l.y, i ? labels[i - 1].y + 28 : 42); });
		for (let i = labels.length - 1, max = H - 18; i >= 0; i--, max -= 28) labels[i].y = Math.min(labels[i].y, max);
		labels.forEach(l => {
			bottom = Math.max(bottom, l.y + 13);
			const dy = l.y - cy, x = cx + side * Math.max(22, Math.sqrt(Math.max(0, (r + 12) ** 2 - dy * dy)));
			const anchor = side > 0 ? 'start' : 'end';
			const name = l.p.name.length > 11 ? l.p.name.slice(0, 10) + '…' : l.p.name;
			chart.append(svg('line', { x1: l.ex, y1: l.ey, x2: x - side * 2, y2: l.y, class: 'leader' }),
				svg('text', { x, y: l.y, 'text-anchor': anchor, class: 'pie-name' }, name),
				svg('text', { x, y: l.y + 13, 'text-anchor': anchor, class: 'pie-note' }, l.note));
		});
	});
	if (even.length) {
		const lines = [];
		even.forEach(p => {
			const last = lines.length - 1;
			if (last >= 0 && lines[last].length + p.name.length < 40) lines[last] += `, ${p.name}`;
			else lines.push(p.name);
		});
		['Even ($0)', ...lines].forEach((text, i) => chart.append(svg('text', { x: W / 2, y: bottom + 26 + i * 16, 'text-anchor': 'middle', class: i ? 'pie-name' : 'pie-note' }, text)));
		chart.setAttribute('viewBox', `0 0 ${W} ${Math.max(H, bottom + 34 + lines.length * 16)}`);
	}
	chart.dataset.view = chart.getAttribute('viewBox');
	return chart;
}

// fills the window with the chart. Done with CSS, because iPhones have no full screen for part of a page.
function fullChart(on) {
	$('playersPanel').classList.toggle('full', on);
	$('fullBtn').setAttribute('aria-pressed', on);
	$('fullBtn').setAttribute('aria-label', on ? 'Leave full screen' : 'Full screen chart');
	$('fullBtn').title = on ? 'Leave full screen' : 'Full screen';
	fitChart();
}

// in full screen the empty edges of the drawing are trimmed, so the pie is as big as the window allows
function fitChart() {
	const chart = document.querySelector('#players svg.pie');
	if (!chart) return;
	let view = chart.dataset.view;
	if ($('playersPanel').classList.contains('full')) {
		const b = chart.getBBox();
		if (b.width) view = `${b.x - 6} ${b.y - 6} ${b.width + 12} ${b.height + 12}`;
	}
	chart.setAttribute('viewBox', view);
}

/* ---------- ending a game ---------- */
// stops the clock; the final cash-outs that follow all carry this time
function endGame() {
	if (!game || !game.edit || game.data.ended || !game.data.ledger.length) return;
	const t = totals(game.data);
	if (t.left === 0) return;   // already settled
	openBox('End the game?', [
		el('p', `The clock stops now. There is ${money(t.left)} on the table: enter everyone’s final chips as Cash-out. Buy-ins and chip transfers are switched off.`),
		el('p', 'Pressed by mistake? Use Resume game.', 'muted')
	], [['Cancel', ''], ['End game', 'ccc-btn-primary', () => change(d => { d.ended = Date.now(); })]]);
}
function resumeGame() {
	change(d => {
		delete d.ended;
		d.ledger.forEach(x => { delete x.end; });
	});
}

/* ---------- the guide ---------- */
const GUIDE = [
	['1. Start the game', [
		['New game', 'Open My games and tap ＋ New game.'],
		['Add players', 'Tap ＋ Add player, type the name and the buy-in. The next player starts with the same amount.'],
		['Share view link', 'For players to watch. They cannot change anything.'],
		['Copy edit link', 'To run the game from another device. Whoever has it can change or delete the game, so give it only to someone you trust.']
	]],
	['2. During the game', [
		['Buy-in', 'Tap + Buy-in next to a player, or the Buy-in box and pick the name.'],
		['Cash-out', 'Enter the chips a player leaves with (0 if all lost). They move to the bottom of the list.'],
		['Chip transfer', 'One player passes chips to another. On table does not change. Do not also pay each other in cash.'],
		['Fix a mistake', 'Tap a line in the Transaction ledger to edit or delete it. Tap a name to rename or remove the player.']
	]],
	['3. End the game', [
		['End game', 'Tap End game (or the clock) to stop the timer, then enter everyone’s final chips as Cash-out.'],
		['Balanced / Settled', 'Shows when On table reaches $0. Anyone not entered gets a $0 cash-out automatically.'],
		['Who pays who', 'Read the Auto Settlement Suggestion and tap Share to send it.'],
		['Chart', 'Winners and contributors. Tap it for the list, tap the box again for the chart, or use the arrows for full screen.']
	]],
	['Also good to know', [
		['Saving', 'The game saves online by itself. Views update about every 15 seconds; Refresh checks at once.'],
		['My games', 'Lists the games opened on this device. Keep your edit link: clearing browser data loses it.'],
		['Table limit', `Up to ${MAX_SEATS} players at the table. More can join after others cash out.`],
		['Two devices', 'If both change the same game, you are asked which copy to keep.'],
		['Delete game', 'Removes it online as well, and both links stop working.'],
		['Theme', 'Switch between Classic and Dark at the top.']
	]]
];
function showGuide() {
	const parts = GUIDE.map(([title, rows]) => {
		const section = el('section');
		const list = el('ul');
		rows.forEach(([what, how]) => {
			const item = el('li');
			item.append(el('b', what + ': '), how);
			list.append(item);
		});
		section.append(el('h3', title), list);
		return section;
	});
	openBox('📖 How to use Poker Tracker', parts, [['Got it', 'ccc-btn-primary']]);
	$('box').classList.add('wide');
	$('box').scrollTop = 0;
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
	const ended = !!game.data.ended;
	const playing = open && !ended;   // after End game only cash-outs are taken
	$('addBtn').hidden = !playing;
	$('inBox').disabled = !playing;
	$('outBox').disabled = !open;
	$('inLabel').textContent = playing ? 'Buy-in ＋' : 'Buy-in';
	$('endBtn').hidden = !open || !game.data.ledger.length;
	$('endBtn').textContent = ended ? '▶ Resume game' : 'End game';
	$('endBtn').classList.toggle('danger', !ended);
	$('game').classList.toggle('ended', ended);
	const canStop = playing && t.left > 0;
	$('timer').classList.toggle('can-stop', canStop);
	$('timer').tabIndex = canStop ? 0 : -1;
	$('timer').title = canStop ? 'End game' : '';
	$('outLabel').textContent = open ? 'Cash-out ＋' : 'Cash-out';
	$('totalIn').textContent = money(t.in);
	$('totalOut').textContent = money(t.out);
	$('totalLeft').textContent = money(t.left);
	$('state').textContent = balanced ? `✅ Balanced / Settled · ${spokenTime(playedMs(game.data, true))}` : ended ? '⏹ Game ended · enter final chips' : '';
	$('game').classList.toggle('settled', balanced);
	const seated = balanced ? 0 : seatedCount(t.players);
	const full = seated >= MAX_SEATS;
	$('addBtn').disabled = full;
	$('addBtn').textContent = full ? `Table full (${MAX_SEATS})` : '＋ Add player';
	tick();
	$('seats').textContent = balanced ? `👥 ${t.players.length} ${t.players.length === 1 ? 'player' : 'players'}` : `👥 ${seated} / ${MAX_SEATS}${full ? ' · full' : ''}`;
	$('playersTitle').textContent = t.players.length ? `Players · ${t.players.length} today` : 'Players';
	$('state').className = 'state' + (balanced ? ' up' : '');
	$('sync').textContent = !PK_URL ? '' : editor
		? (game.dirty && (game.rev || game.data.players.length) ? 'Saving…' : game.rev ? 'Saved online' : '')
		: 'Updates by itself';
	$('syncPhone').textContent = $('sync').textContent;

	// a settled game shows the biggest winner first; while open, players who have cashed out go to the bottom
	const list = [...t.players].sort(balanced
		? (a, b) => (b.out - b.in) - (a.out - a.in) || b.in - a.in || a.name.localeCompare(b.name)
		: (a, b) => b.seated - a.seated);   // otherwise the order they were added
	$('players').replaceChildren(...list.map(p => {
		const row = el('div', undefined, 'player');
		const top = el('div', undefined, 'player-top');
		const name = el(editor ? 'button' : 'div', editor ? p.name + ' ✎' : p.name, 'name');
		if (editor) { name.type = 'button'; name.onclick = () => editPlayer(p); }
		const done = p.cashed || balanced;
		top.append(name, el('span', done ? signed(p.out - p.in) : '–', 'net ' + (done ? tone(p.out - p.in) : '')));
		const mid = el('div', undefined, 'player-mid');
		mid.append(el('span', `In ${money(p.in)} · Out ${p.cashed || p.out ? money(p.out) : '–'}`, 'muted'));
		if (open) {
			const acts = el('span', undefined, 'row');
			if (playing) acts.append(button('+ Buy-in', 'ccc-btn-sm', () => addEntry(p, 'in')));
			acts.append(button('Cash-out', 'ccc-btn-sm', () => addEntry(p, 'out')));
			mid.append(acts);
		}
		row.append(top, mid);
		return row;
	}));
	if (!list.length) $('players').append(el('p', editor ? 'No players yet. Tap “Add player”.' : 'No players yet.', 'muted'));

	// a settled game shows the chart in place of the list
	const charted = balanced && t.players.some(p => p.out !== p.in);
	if (!charted) showList = false;
	else if (showList) $('players').append(el('p', 'Tap here to see the chart again.', 'muted hint'));
	else $('players').replaceChildren(resultChart(t.players), el('p', 'Tap the chart to see the list.', 'muted hint'));
	$('playersPanel').classList.toggle('tappable', charted);
	$('fullBtn').hidden = !charted || showList;
	if ($('fullBtn').hidden) fullChart(false);
	else fitChart();

	// a chip transfer is two entries but one line
	const lines = game.data.ledger.filter(x => !(x.x && x.type === 'in')).reverse();
	$('ledger').replaceChildren(...lines.map((x, i) => {
		// automatic cash-outs, and final ones after End game, join the line above: no time, no divider
		const joined = !!(x.auto || (x.end && i && (lines[i - 1].end || lines[i - 1].auto)));
		const row = el(editor ? 'button' : 'div', undefined, 'entry');
		if (editor) { row.type = 'button'; row.onclick = () => editEntry(x); }
		const what = el('span');
		if (x.x) {
			row.classList.add('move');   // the whole transfer row is blue
			what.textContent = `${clock(x.t)} · ${moveName(x)}`;
		} else {
			// only the words Buy-in (green) and Cash-out (red) are coloured
			const [name, type] = [moveName(x).replace(/ · (Buy-in|Cash-out)$/, ''), x.type === 'in' ? 'Buy-in' : 'Cash-out'];
			// an automatic cash-out sits under the settling row: its time is there but unseen, so the names line up
			const time = el('span', `${clock(x.t)} · `, joined ? 'unseen' : '');
			if (joined) { row.classList.add('auto'); time.setAttribute('aria-hidden', 'true'); }
			what.append(time, `${name} · `, el('strong', type, x.type === 'in' ? 'up' : 'down'));
			if (x.auto) what.append(el('span', ' (auto)', 'muted'));
		}
		row.append(what, el('b', money(x.amt)));
		return row;
	}));
	if (!game.data.ledger.length) $('ledger').append(el('p', 'No entries yet.', 'muted'));

	const pays = balanced ? settlement(t.players) : [];
	$('settle').hidden = !balanced;
	$('payments').replaceChildren(...(pays.length ? pays : ['Everyone is even.']).map(line => el('div', line, 'pay')));
	$('transferBtn').disabled = balanced || ended || seatedCount(t.players) < 2;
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
	showList = false;
	fullChart(false);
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
$('deleteBtn').onclick = deleteGame;
$('transferBtn').onclick = transferChips;
$('endBtn').onclick = () => { if (game.data.ended) resumeGame(); else endGame(); };
$('timer').onclick = endGame;
$('timer').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); endGame(); } };
$('guideBtn').onclick = showGuide;
$('fullBtn').onclick = () => fullChart(!$('playersPanel').classList.contains('full'));
$('playersPanel').onclick = e => {
	const panel = $('playersPanel').classList;
	if (!panel.contains('tappable') || panel.contains('full') || e.target.closest('button')) return;
	if (!showList && !e.target.closest('svg')) return;
	showList = !showList;
	render();
};
$('shareViewBtn').onclick = shareView;
$('shareEditBtn').onclick = shareEdit;
$('refreshBtn').onclick = () => { if (game.dirty) push(); else pull(true); };
$('shareSettleBtn').onclick = () => share('Auto Settlement Suggestion', 'Auto Settlement Suggestion:\n' + settlement(totals(game.data).players).join('\n'));
$('overlay').onclick = e => { if (e.target === $('overlay')) closeBox(); };
document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeBox(); fullChart(false); } });
window.addEventListener('hashchange', openFromLink);
window.addEventListener('online', push);
setInterval(tick, 1000);
setInterval(() => {
	if (document.hidden || !game) return;
	if (game.dirty) push(); else pull(false);
}, 15000);
openFromLink();

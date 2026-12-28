// Chor Dai Dee (锄大D) Scorecard — 3 or 4 players — by CCC
// Moved into ccchuah80.github.io (was ChorDeeCalc). Saved games use the same storage key, so they carry over.
// Algorithm check (2026-12-26): a round is scored only when all 4 card counts are filled in and exactly one
// player has 0; blank settings no longer break the maths; round-up ignores tiny floating-point errors.

// Google Sheets history: deploy chordee/chordee-history.gs (steps are inside it) and paste the web app URL here.
const CD_HISTORY_URL = 'https://script.google.com/macros/s/AKfycbxxj_nP9Lqw1zBkXu7KYiXebT9Ri8QT3sRXGYPqP5L4uLE9K7o5_qNYUdGUogn_U-uM/exec';

// 3 or 4 players: ?players=3 in the link wins, otherwise the last choice on this device.
const CD_SEATS = (() => {
	const q = new URLSearchParams(location.search).get('players');
	let saved = null;
	try { if (q === '3' || q === '4') localStorage.setItem('chordeePlayers', q); saved = localStorage.getItem('chordeePlayers'); } catch (e) {}
	return (q || saved) === '3' ? 3 : 4;
})();

// Each mode has its own saved game. The keys are the old apps' keys, so games in progress carry over.
const CD_MODES = {
	3: { key: '3paxChorDee', maxCards: 17, x2: 10, x3: 15, x4: 17, startRows: 5 },
	4: { key: 'algo_v1_enhanced_v2', maxCards: 13, x2: 8, x3: 12, x4: 14, startRows: 10 },
};
const CD_MODE = CD_MODES[CD_SEATS];
const CD_ZEROS = () => Array(CD_SEATS).fill(0);
const CD_ID = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);

// ---- Private history: a unique name + passcode. Games are encrypted here, before they leave the device. ----
const CD_ACCOUNT_KEY = 'chordeeAccount';
const CD_NAME_RE = /^[\p{L}\p{N}][\p{L}\p{N} _.\-]{1,19}$/u;
const CD_CLEAN_NAME = n => String(n || '').trim().replace(/\s+/g, ' ').normalize('NFC');
const CD_B64 = bytes => { let s = ''; for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b); return btoa(s); };
const CD_UNB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

// one passcode gives two unrelated keys: "auth" proves who you are to the sheet, "enc" (never sent) locks the games
async function cdKeys(name, passcode) {
	const text = new TextEncoder();
	const base = await crypto.subtle.importKey('raw', text.encode(passcode), 'PBKDF2', false, ['deriveBits']);
	const bits = new Uint8Array(await crypto.subtle.deriveBits(
		{ name: 'PBKDF2', hash: 'SHA-256', iterations: 250000, salt: text.encode('chordee:' + CD_CLEAN_NAME(name).toLowerCase()) }, base, 512));
	return { auth: Array.from(bits.slice(0, 32), b => b.toString(16).padStart(2, '0')).join(''), enc: CD_B64(bits.slice(32)) };
}
const cdAesKey = enc => crypto.subtle.importKey('raw', CD_UNB64(enc), 'AES-GCM', false, ['encrypt', 'decrypt']);
async function cdEncrypt(enc, obj) {
	const iv = crypto.getRandomValues(new Uint8Array(12));
	const locked = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await cdAesKey(enc), new TextEncoder().encode(JSON.stringify(obj))));
	const all = new Uint8Array(iv.length + locked.length);
	all.set(iv); all.set(locked, iv.length);
	return 'v1.' + CD_B64(all);
}
async function cdDecrypt(enc, data) {
	const all = CD_UNB64(data.slice(3));
	const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, await cdAesKey(enc), all.slice(12));
	return JSON.parse(new TextDecoder().decode(plain));
}
async function cdCall(body) {
	const res = await fetch(CD_HISTORY_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
	return res.json();
}
const CD_WHY = {
	'name taken': 'That name is already taken. Choose another, or use "I have a name".',
	'wrong name or passcode': 'Wrong name or passcode.',
	'too many tries': 'Too many wrong tries. Wait 10 minutes.',
	'full': 'The history storage is full.',
	'bad data': 'The history script needs updating (see chordee/chordee-history.gs).'
};
function cdAccount() {
	try { const a = JSON.parse(localStorage.getItem(CD_ACCOUNT_KEY)); return a && a.name && a.auth && a.enc ? a : null; } catch (e) { return null; }
}

const CD_NUM = v => { const x = parseFloat(v); return Number.isFinite(x) ? x : 0; };              // blank → 0
const CD_LIMIT = v => { const x = parseFloat(v); return Number.isFinite(x) ? x : Infinity; };     // blank threshold → off
const CD_UP = x => Math.ceil(Math.round(x * 1e6) / 1e6);   // 1.0000000000000002 → 1, not 2

// slides a name inside its box only while it is wider than the box
function cdSlide(box) {
	const inner = box.firstElementChild;
	const measure = () => {
		const over = inner.offsetWidth - box.clientWidth;
		box.classList.toggle('go', over > 1);
		if (over > 1) {
			box.style.setProperty('--shift', -over + 'px');
			box.style.setProperty('--dur', Math.max(3, over / 20) + 's');
		}
	};
	const watch = new ResizeObserver(measure);
	watch.observe(box);
	watch.observe(inner);
}

function gameHandler() {
	return {
		settings: {
			players: CD_ZEROS().map((_, i) => 'Player ' + (i + 1)),
			baseAmount: 2,
			includeBaseInMult: false,
			weight: 1,
			allowRoundUp: true,
			winnerTakeAllOnly: false,
			multFirstThenBal: false,
			x2: CD_MODE.x2, x3: CD_MODE.x3, x4: CD_MODE.x4,
			date: '' 
		},
		rows: [],
		seats: [...Array(CD_SEATS).keys()],
		maxCards: CD_MODE.maxCards,
		totals: CD_ZEROS(),
		gameId: CD_ID(),
		savedSig: '',
		historyBusy: false,
		historyMsg: '',
		account: cdAccount(),
		showAccount: false,
		accMode: 'new',
		accName: '',
		accPass: '',
		accPass2: '',
		accError: '',
		accBusy: false,
		showSettings: true,
		sumWarning: false,
		showSummary: false,
		showRules: false,

		init() {
			const saved = localStorage.getItem(CD_MODE.key);
			if (saved) {
				const data = JSON.parse(saved);
				this.settings = data.settings;
				this.rows = data.rows;
				this.gameId = data.gameId || this.gameId;
				this.savedSig = data.savedSig || '';
			} else {
				for (let i = 0; i < CD_MODE.startRows; i++) this.createRow();
			}
			this.calculateAll();
		},

		createRow() {
			this.rows.push({
				time: '', // Blank initially
				cards: Array(CD_SEATS).fill(null),
				results: CD_ZEROS(),
				special: CD_ZEROS(),
				isDouble: false
			});
		},

		// Bonus window: round being edited (null when closed) and which bonus of that round.
		// row.bonuses lists them; row.special stays their sum, which scoring and history use.
		bonusRow: null,
		bonusIdx: 0,
		// quick fill for the bonus on screen: winner seat, amount per person, payer seat (null = everyone)
		quick: { win: null, amt: 0, payer: null, applied: false },
		quickOther: false,   // "Other…" amount box is showing
		openBonus(rIndex, addNew = false) {
			const row = this.rows[rIndex];
			if (!row.bonuses) row.bonuses = this.bonusesFromTotals(row);
			if (addNew || !row.bonuses.length) row.bonuses.push({ win: null, amt: 0, payer: null });
			this.bonusRow = rIndex;
			this.showBonus(addNew ? row.bonuses.length - 1 : 0);
		},
		// a round saved before bonuses were listed one by one only has the totals
		bonusesFromTotals(row) {
			const v = row.special.map(x => parseFloat(x) || 0);
			if (v.every(x => x === 0)) return [];
			const up = v.map((x, i) => x > 0 ? i : -1).filter(i => i >= 0);
			const down = v.map((x, i) => x < 0 ? i : -1).filter(i => i >= 0);
			if (up.length === 1) {
				const win = up[0], amt = v[win] / (CD_SEATS - 1);
				if (down.length === CD_SEATS - 1 && down.every(i => v[i] === -amt)) return [{ win, amt, payer: null }];
				if (down.length === 1 && v[down[0]] === -v[win]) return [{ win, amt, payer: down[0] }];
			}
			return [{ win: null, amt: 0, payer: null, fixed: v }];   // old hand-typed values: kept as they are
		},
		bonusValues(b) {
			if (b.fixed) return b.fixed;
			const out = CD_ZEROS(), amt = parseFloat(b.amt) || 0, total = amt * (CD_SEATS - 1);
			if (b.win === null || amt <= 0) return out;
			for (let i = 0; i < CD_SEATS; i++) {
				if (i === b.win) out[i] = total;
				else if (b.payer === null) out[i] = -amt;
				else if (i === b.payer) out[i] = -total;
			}
			return out;
		},
		showBonus(idx) {
			this.bonusIdx = idx;
			const b = this.rows[this.bonusRow].bonuses[idx];
			this.quick = { win: b.win, amt: b.amt, payer: b.payer, applied: b.win !== null && b.amt > 0 };
			this.quickOther = this.quick.applied && ![2, 5, 10].includes(b.amt);
		},
		sumBonuses() {
			const row = this.rows[this.bonusRow], total = CD_ZEROS();
			row.bonuses.forEach(b => this.bonusValues(b).forEach((v, i) => { total[i] += v; }));
			row.special = total;
			this.calculateRow(this.bonusRow);
		},
		quickApply() {
			const q = this.quick, amt = parseFloat(q.amt) || 0;
			if (q.win === null || (amt <= 0 && !q.applied)) return;
			if (q.payer === q.win) q.payer = null;
			q.applied = true;
			this.rows[this.bonusRow].bonuses[this.bonusIdx] = { win: q.win, amt, payer: q.payer };
			this.sumBonuses();
		},
		// remove the bonus on screen; a single one is just reset to blank
		clearBonus() {
			const list = this.rows[this.bonusRow].bonuses;
			if (list.length > 1) list.splice(this.bonusIdx, 1);
			else list[0] = { win: null, amt: 0, payer: null };
			this.showBonus(Math.min(this.bonusIdx, list.length - 1));
			this.sumBonuses();
		},
		closeBonus() {
			const row = this.rows[this.bonusRow];
			// drop entries that were never filled in
			row.bonuses = row.bonuses.filter(b => this.bonusValues(b).some(v => v !== 0));
			this.bonusRow = null;
			this.save();
		},
		bonusTitle() {
			const n = this.bonusIdx + 1, count = this.rows[this.bonusRow].bonuses.length;
			const nth = n + (['st', 'nd', 'rd'][n - 1] || 'th');
			const round = `Round ${this.bonusRow + 1}`;
			return count > 1 ? `${round} · ${nth} bonus` : `Bonus 同花顺/四条 · ${round}`;
		},
		// two bonuses can cancel each other out, so look at the list as well as the totals
		hasBonus(row) {
			return this.hasSpecialValues(row) || (row.bonuses || []).some(b => this.bonusValues(b).some(v => v !== 0));
		},
		playerName(i) {
			return String(this.settings.players[i] || '').trim() || 'Player ' + (i + 1);
		},
		// label for the small payer boxes: full name if short, else first 3 letters, else A/B/C/D on a clash
		shortName(i) {
			const cut = k => { const c = Array.from(this.playerName(k)); return c.length <= 5 ? c.join('') : c.slice(0, 3).join(''); };
			const mine = cut(i);
			for (let k = 0; k < CD_SEATS; k++) {
				if (k !== i && cut(k).toLowerCase() === mine.toLowerCase()) return 'ABCD'[i];
			}
			return mine;
		},
		quickLine() {
			const q = this.quick, amt = parseFloat(q.amt) || 0;
			if (q.win === null || amt <= 0) return 'Pick the winner and the amount.';
			const winner = this.playerName(q.win);
			if (q.payer === null) return `Everyone pays ${amt} to ${winner}`;
			return `${this.playerName(q.payer)} covers everyone's share and pays ${amt * (CD_SEATS - 1)} to ${winner}`;
		},
		bonusLabel(v) {
			const n = parseFloat(v) || 0;
			return (n > 0 ? '+' : '') + n;
		},

		hasSpecialValues(row) {
			return row.special.some(v => v !== 0 && v !== null && v !== '');
		},

		addRows() {
			for (let i = 0; i < 5; i++) this.createRow();
			this.save();
		},

		deleteRow(index) {
			if (confirm(`Delete round ${index + 1}?`)) {
				this.rows.splice(index, 1);
				this.calculateTotals();
				this.save();
			}
		},

		getMultiplier(cards) {
			if (cards >= CD_LIMIT(this.settings.x4)) return 4;
			if (cards >= CD_LIMIT(this.settings.x3)) return 3;
			if (cards >= CD_LIMIT(this.settings.x2)) return 2;
			return 1;
		},

		// index of the winner (the one player with 0 cards), or -1 if the round isn't complete yet
		winnerOf(row) {
			const filled = row.cards.every(v => v !== null && v !== '' && v !== undefined && !Number.isNaN(parseInt(v)));
			if (!filled) return -1;
			const c = row.cards.map(v => parseInt(v));
			const zeros = c.filter(v => v === 0).length;
			return zeros === 1 && c.some(v => v > 0) ? c.indexOf(0) : -1;
		},

		// why a round can't be scored ('' = fine). Every game needs exactly one winner (one 0).
		rowError(row) {
			const c = row.cards.map(v => (v === null || v === '' || v === undefined || Number.isNaN(parseInt(v))) ? null : parseInt(v));
			const zeros = c.filter(v => v === 0).length;
			if (zeros > 1) return `${zeros} WINNER detected, check your entry again.`;
			if (c.every(v => v !== null) && !c.includes(0)) return 'Game without a WINNER is invalid.';
			return '';
		},

		// a round has something to show only once it has a winner or bonus points
		hasRecord(row) {
			return this.winnerOf(row) !== -1 || this.hasSpecialValues(row);
		},

		calculateRow(index) {
			let row = this.rows[index];                
			let r = CD_ZEROS();
			let c = row.cards.map(v => parseInt(v) || 0);
			let winnerIdx = this.winnerOf(row);
			let active = winnerIdx !== -1;
			const weight = CD_NUM(this.settings.weight), base = CD_NUM(this.settings.baseAmount);

			// TIMESTAMP LOGIC: Only stamp if active and time is currently empty
			if (active && !row.time) {
				const now = new Date();
				row.time = now.getHours().toString().padStart(2, '0') + ':' + 
				now.getMinutes().toString().padStart(2, '0');
				
				// NEW: Set the master record date if it hasn't been set yet
				if (!this.settings.date) {
					this.settings.date = now.toLocaleDateString('en-GB'); // Formats as DD/MM/YYYY
				}
			}

			if (active) {
				let winnerGains = 0;
				c.forEach((count, i) => {
					if (i === winnerIdx) return;
					let mult = this.getMultiplier(count);
					let amt = 0;
					if (!this.settings.includeBaseInMult) {
						amt = (count * weight * mult) + base;
					} else {
						amt = ((count * weight) + base) * mult;
					}
					if (row.isDouble) amt *= 2; 
					if (this.settings.allowRoundUp) amt = CD_UP(amt);
					r[i] -= amt;
					winnerGains += amt;
				});
				r[winnerIdx] = winnerGains;

				if (!this.settings.winnerTakeAllOnly) {
					for(let i=0; i<CD_SEATS; i++) {
						for(let j=i+1; j<CD_SEATS; j++) {
							if (i === winnerIdx || j === winnerIdx) continue;
							let sideAmt = 0;
							if (!this.settings.multFirstThenBal) {
								sideAmt = Math.abs(c[i] - c[j]) * weight * this.getMultiplier(Math.max(c[i], c[j]));
							} else {
								sideAmt = Math.abs((c[i] * weight * this.getMultiplier(c[i])) - (c[j] * weight *  this.getMultiplier(c[j])));
							}
							if (this.settings.allowRoundUp) sideAmt = CD_UP(sideAmt);
							if (c[i] > c[j]) { r[i] -= sideAmt; r[j] += sideAmt; }
							else if (c[j] > c[i]) { r[j] -= sideAmt; r[i] += sideAmt; }
						}
					}
				}
			}

			row.special.forEach((val, i) => { r[i] += (parseFloat(val) || 0); });
			row.results = r;
			this.calculateTotals();
			this.save();
		},

		calculateTotals() {
			let nt = CD_ZEROS();
			let checkSum = 0;
			this.rows.forEach(row => {
				row.results.forEach((v, i) => { nt[i] += v; checkSum += v; });
			});
			this.totals = nt;
			this.sumWarning = Math.abs(checkSum) > 0.01;
		},

		calculateAll() {
			this.rows.forEach((_, i) => this.calculateRow(i));
			this.save();
		},

		save() {
			localStorage.setItem(CD_MODE.key, JSON.stringify({ settings: this.settings, rows: this.rows, gameId: this.gameId, savedSig: this.savedSig }));
		},

		async resetGame() {
			if (!confirm("Reset current scores and players?")) return;
			const game = this.historyData();
			if (CD_HISTORY_URL && this.hasResult && this.signature(game) !== this.savedSig
					&& confirm("Save this game to History first?\nOK = save, then reset. Cancel = reset without saving.")) {
				if (!this.account) {
					this.openAccount();
					this.historyMsg = 'Set your name first, then tap RESET again.';
					return;
				}
				if (!await this.saveToHistory() && !confirm("The game could not be saved. Reset anyway?")) return;
			}
			localStorage.removeItem(CD_MODE.key);
			location.reload();
		},

		// History needs a result: at least one round with a winner
		get hasResult() {
			return this.rows.some(r => this.winnerOf(r) !== -1);
		},

		// what gets stored in the Google Sheet: only rounds that actually scored
		historyData() {
			const s = this.settings;
			const rounds = this.rows.map((r, i) => ({
				n: i + 1, time: r.time || '',
				cards: r.cards.map(v => (v === null || v === '' || v === undefined) ? '' : Number(v)),
				scores: r.results.map(v => Math.round(v * 100) / 100),
				bonus: r.special.map(CD_NUM),
				d3: !!r.isDouble,
				scored: this.winnerOf(r) !== -1 || r.special.some(v => CD_NUM(v) !== 0),
			})).filter(r => r.scored).map(({ scored, ...r }) => r);
			return {
				date: s.date || '',
				players: s.players.slice(),
				totals: this.totals.map(v => Math.round(v * 100) / 100),
				settings: `base ${s.baseAmount}, weight ${s.weight}, x2≥${s.x2}, x3≥${s.x3}, x4≥${s.x4}`
					+ (s.includeBaseInMult ? ', base in multiplier' : '') + (s.allowRoundUp ? ', round up' : '')
					+ (s.winnerTakeAllOnly ? ', no side bet' : '') + (s.multFirstThenBal ? ', mult first' : ''),
				rounds,
			};
		},

		signature(game) {
			return JSON.stringify([this.account && this.account.name, game]);
		},

		openAccount() {
			this.accPass = this.accPass2 = this.accError = '';
			this.showAccount = true;
		},

		switchAccount() {
			try { localStorage.removeItem(CD_ACCOUNT_KEY); } catch (e) {}
			this.account = null;
			this.accName = '';
			this.accMode = 'login';
			this.historyMsg = '';
			this.openAccount();
		},

		// create a new name, or sign in with one made earlier; then save the game
		async submitAccount() {
			const name = CD_CLEAN_NAME(this.accName);
			if (!name) { this.accError = 'Name cannot be blank.'; return; }
			if (!CD_NAME_RE.test(name)) { this.accError = 'Use 2 to 20 letters or numbers (spaces, . _ - allowed).'; return; }
			if (this.accPass.length < 6) { this.accError = 'Passcode needs at least 6 characters.'; return; }
			if (this.accMode === 'new' && this.accPass !== this.accPass2) { this.accError = 'The two passcodes are not the same.'; return; }
			this.accBusy = true;
			this.accError = '';
			try {
				const keys = await cdKeys(name, this.accPass);
				const out = await cdCall({ action: this.accMode === 'new' ? 'register' : 'login', name, auth: keys.auth });
				if (!out.ok) { this.accError = CD_WHY[out.error] || out.error; return; }
				this.account = { name: out.name, ...keys };
				try { localStorage.setItem(CD_ACCOUNT_KEY, JSON.stringify(this.account)); } catch (e) {}
				this.showAccount = false;
				this.accPass = this.accPass2 = '';
				await this.saveToHistory();
			} catch (e) {
				console.error('History sign-in failed:', e);
				this.accError = 'Could not reach the history. Check the internet connection.';
			} finally {
				this.accBusy = false;
			}
		},

		// saving the same game again replaces its earlier copy (same game ID)
		async saveToHistory() {
			if (!CD_HISTORY_URL) { this.historyMsg = 'History is not set up yet: see chordee/chordee-history.gs.'; return false; }
			const bad = this.rows.findIndex(r => this.rowError(r));
			if (bad !== -1) { this.historyMsg = `Not saved: fix round ${bad + 1} first. ${this.rowError(this.rows[bad])}`; return false; }
			const game = this.historyData();
			if (!this.hasResult) { this.historyMsg = 'Nothing to save yet: no round has a winner.'; return false; }
			if (this.sumWarning) { this.historyMsg = 'Not saved: the bonus points must add up to 0 first.'; return false; }
			if (!this.account) { this.openAccount(); return false; }
			this.historyBusy = true;
			this.historyMsg = 'Saving…';
			try {
				const data = await cdEncrypt(this.account.enc, game);
				const out = await cdCall({ action: 'save', name: this.account.name, auth: this.account.auth, gameId: this.gameId, data });
				if (!out.ok) {
					this.historyMsg = '⚠️ Not saved. ' + (CD_WHY[out.error] || out.error);
					if (out.error === 'wrong name or passcode') this.switchAccount();
					return false;
				}
				this.savedSig = this.signature(game);
				this.save();
				this.historyMsg = `✅ Saved ${game.rounds.length} round(s) to History.`;
				return true;
			} catch (e) {
				console.error('History save failed:', e);
				this.historyMsg = '⚠️ Not saved. Check the internet connection and try again.';
				return false;
			} finally {
				this.historyBusy = false;
			}
		},

		get summaryRanks() {
			const sort = (arr) => [...arr].sort((a,b) => b.val - a.val);
			let amt = this.settings.players.map((n, i) => ({ name: n, val: this.totals[i] }));
			let wins = this.settings.players.map((n, i) => ({
				name: n, val: this.rows.filter(r => this.winnerOf(r) === i).length
			}));
			return { amount: sort(amt), wins: sort(wins) };
		},

		async captureTable() {
			const container = document.querySelector('.table-container');
			const table = container.querySelector('table');
			const stickyElements = table.querySelectorAll('.sticky');

			// long names stop sliding and widen their columns, so the picture shows them whole
			document.body.classList.add('shot');

			// 1. Calculate TRUE dimensions (including hidden scrollable areas)
			const fullWidth = table.scrollWidth; 
			const fullHeight = table.scrollHeight;

			// 2. Store original styles to restore later
			const originalMaxHeight = container.style.maxHeight;
			const originalOverflow = container.style.overflow;
			const originalWidth = container.style.width;

			// 3. Prep: Disable Sticky & Expand Container
			stickyElements.forEach(el => el.style.position = 'static');
			container.style.maxHeight = 'none';
			container.style.overflow = 'visible';
			container.style.width = fullWidth + 'px';

			try {
				const canvas = await html2canvas(container, {
					backgroundColor: "#ffffff",
					scale: 2,
					useCORS: true,
					allowTaint: true,
					width: fullWidth,
					height: fullHeight,
					windowWidth: fullWidth,
					windowHeight: fullHeight,
					scrollY: -window.scrollY,
					onclone: (clonedDoc) => {
						
						// Ensure the cloned container doesn't squash the table
						const clonedContainer = clonedDoc.querySelector('.table-container');
						clonedContainer.style.width = fullWidth + 'px';
						clonedContainer.style.maxWidth = 'none';

						// Force vertical alignment and input values in the screenshot
						clonedDoc.querySelectorAll('td, th').forEach(cell => {
							cell.style.verticalAlign = 'middle';
							cell.style.textAlign = 'center';
							cell.style.display = 'table-cell';
						});

						clonedDoc.querySelectorAll('input').forEach(input => {
							input.setAttribute('value', input.value);
							input.style.textAlign = 'center';
							input.style.lineHeight = '30px';
						});
					}
				});

				// 4. Formatted Date for Filename (YYYYMMDD_HHMM)
				const now = new Date();
				const dateStr = now.getFullYear() + 
				(now.getMonth() + 1).toString().padStart(2, '0') + 
				now.getDate().toString().padStart(2, '0');
				const timeStr = now.getHours().toString().padStart(2, '0') + 
				now.getMinutes().toString().padStart(2, '0');

				const link = document.createElement('a');
				link.download = `ChorDaiDee_Summary_${dateStr}_${timeStr}.png`;
				link.href = canvas.toDataURL("image/png");
				link.click();
			} catch (error) {
				console.error("Screenshot failed:", error);
				alert("Screenshot failed. Try again or check browser permissions.");
			} finally {
				// 5. Restore everything to original state
				container.style.maxHeight = originalMaxHeight;
				container.style.overflow = originalOverflow;
				container.style.width = originalWidth;
				stickyElements.forEach(el => el.style.position = '');
				document.body.classList.remove('shot');
			}
		}
	}
}

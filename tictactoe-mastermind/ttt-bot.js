/*
 * ttt-bot.js — plays Double Layer Tic-Tac-Toe with a network trained by
 * tictactoe-mastermind/trainer.py. Plain JavaScript, no extra library needed.
 *
 *   TTTBot.loadIndex()          -> list of bots (Bots/index.js)
 *   TTTBot.load(file)           -> bot
 *   bot.chooseMove(state, {sims, temperature, plies})
 *        -> {kind:'place', size, to} or {kind:'move', from, to}
 *
 * Bot files are <script> wrappers (registerTTTBot({...})) so they load both on GitHub
 * Pages and when the page is opened straight from your folder.
 */
(function () {
  'use strict';
  const BASE = (document.currentScript && document.currentScript.src.replace(/[^/]*$/, '')) || 'tictactoe-mastermind/';
  const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  const N_INPUT = 116, N_ACTIONS = 108;

  // ---------------- rules copy (same as the page / ttt_engine.py) ----------------
  // board[i] = array of [player, size] bottom -> top; res[p][s] cups left in the tray
  class Sim {
    constructor(alive, turn) {
      this.board = Array.from({ length: 9 }, () => []);
      this.res = { 1: [0, 2, 2, 2], 2: [0, 2, 2, 2] };
      this.alive = alive; this.turn = turn; this.winner = 0; this.plies = 0;
    }
    static fromPage(st, plies) {
      const enc = p => (p === 'P1' ? 1 : 2);
      const s = new Sim(st.gameMode === 'ALIVE', enc(st.currentTurn));
      s.board = st.board.map(stack => stack.map(c => [enc(c.player), c.size]));
      for (const p of ['P1', 'P2']) for (const z of [1, 2, 3]) s.res[enc(p)][z] = st.reserves[p][z];
      s.plies = plies || 0;
      return s;
    }
    copy() {
      const s = new Sim(this.alive, this.turn);
      s.board = this.board.map(st => st.slice());
      s.res = { 1: this.res[1].slice(), 2: this.res[2].slice() };
      s.winner = this.winner; s.plies = this.plies;
      return s;
    }
    top(i) { const st = this.board[i]; return st.length ? st[st.length - 1] : null; }
    fits(i, size) { const t = this.top(i); return !t || size > t[1]; }
    legalMoves(p = this.turn) {
      const out = [];
      for (let s = 1; s <= 3; s++) if (this.res[p][s] > 0) for (let i = 0; i < 9; i++) if (this.fits(i, s)) out.push((s - 1) * 9 + i);
      if (this.alive) for (let f = 0; f < 9; f++) {
        const t = this.top(f);
        if (t && t[0] === p) for (let i = 0; i < 9; i++) if (i !== f && this.fits(i, t[1])) out.push(27 + f * 9 + i);
      }
      return out;
    }
    hasMove(p) { return this.legalMoves(p).length > 0; }
    hasLine(p) { return LINES.some(l => l.every(i => { const t = this.top(i); return t && t[0] === p; })); }
    play(a) {
      const p = this.turn;
      if (a < 27) { const s = Math.floor(a / 9) + 1; this.res[p][s]--; this.board[a % 9].push([p, s]); }
      else { const f = Math.floor((a - 27) / 9), t = (a - 27) % 9; this.board[t].push(this.board[f].pop()); }
      this.plies++;
      for (const q of [p, 3 - p]) if (this.hasLine(q)) { this.winner = q; return; }
      if (this.hasMove(3 - p)) this.turn = 3 - p;
      else if (!this.hasMove(p)) { this.turn = 3 - p; this.winner = 3; }
    }
    features() {
      const p = this.turn, o = 3 - p, x = new Float32Array(N_INPUT);
      this.board.forEach((st, i) => {
        const b = i * 12;
        for (const [q, s] of st) x[b + (s - 1) + (q === p ? 0 : 3)] = 1;
        if (st.length) { const [q, s] = st[st.length - 1]; x[b + 6 + (s - 1) + (q === p ? 0 : 3)] = 1; }
      });
      for (let s = 1; s <= 3; s++) { x[108 + s - 1] = this.res[p][s] / 2; x[110 + s] = this.res[o][s] / 2; }
      x[114] = this.alive ? 1 : 0;
      x[115] = Math.min(this.plies, 60) / 60;
      return x;
    }
  }

  // ---------------- network ----------------
  function half2float(h) {
    const s = (h & 0x8000) ? -1 : 1, e = (h >> 10) & 0x1f, f = h & 0x3ff;
    if (e === 0) return s * Math.pow(2, -14) * (f / 1024);
    if (e === 31) return f ? NaN : s * Infinity;
    return s * Math.pow(2, e - 15) * (1 + f / 1024);
  }
  function decode(b64) {
    const bin = atob(b64), n = bin.length >> 1, out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = half2float(bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8));
    return out;
  }
  class Net {
    constructor(doc) {
      this.L = doc.layers.map(l => ({ out: l.shape[0], inp: l.shape[1], w: decode(l.w), b: decode(l.b) }));
      this.blocks = doc.blocks;
    }
    static lin(l, x, relu) {
      const y = new Float32Array(l.out);
      for (let o = 0; o < l.out; o++) {
        let s = l.b[o]; const row = o * l.inp;
        for (let i = 0; i < l.inp; i++) s += l.w[row + i] * x[i];
        y[o] = relu && s < 0 ? 0 : s;
      }
      return y;
    }
    evaluate(sim) {
      const L = this.L; let k = 0;
      let h = Net.lin(L[k++], sim.features(), true);
      for (let b = 0; b < this.blocks; b++) {
        const t = Net.lin(L[k + 1], Net.lin(L[k], h, true), false); k += 2;
        for (let i = 0; i < h.length; i++) h[i] = Math.max(0, h[i] + t[i]);
      }
      const logits = Net.lin(L[k++], h, false);
      const v = Net.lin(L[k + 1], Net.lin(L[k], h, true), false)[0];
      return { logits, value: Math.tanh(v) };
    }
  }

  // ---------------- tree search (same as mcts.py) ----------------
  class Node {
    constructor(sim) { this.sim = sim; this.expanded = false; }
    expand(net) {
      const { logits, value } = net.evaluate(this.sim), mv = this.sim.legalMoves();
      let mx = -Infinity; for (const m of mv) mx = Math.max(mx, logits[m]);
      const P = mv.map(m => Math.exp(logits[m] - mx)), s = P.reduce((a, b) => a + b, 0);
      this.moves = mv; this.P = P.map(x => x / s); this.N = new Float64Array(mv.length); this.W = new Float64Array(mv.length);
      this.kids = new Array(mv.length).fill(null); this.value = value; this.expanded = true;
    }
    select(c, fpu) {
      let tot = 0; for (const n of this.N) tot += n;
      const sq = Math.sqrt(tot + 1); let best = 0, bv = -Infinity;
      for (let k = 0; k < this.N.length; k++) {
        const q = this.N[k] > 0 ? this.W[k] / this.N[k] : this.value - fpu;
        const u = q + c * this.P[k] * sq / (1 + this.N[k]);
        if (u > bv) { bv = u; best = k; }
      }
      return best;
    }
  }
  function search(net, sim, sims) {
    const root = new Node(sim); root.expand(net);
    for (let n = 0; n < sims && root.moves.length > 1; n++) {
      let node = root; const path = [];
      for (;;) {
        const k = node.select(1.5, 0.2); path.push([node, k]);
        if (!node.kids[k]) { const s = node.sim.copy(); s.play(node.moves[k]); node.kids[k] = new Node(s); }
        node = node.kids[k];
        if (node.sim.winner || !node.expanded) break;
      }
      const leaf = node.sim;
      if (!leaf.winner) node.expand(net);
      for (let i = path.length - 1; i >= 0; i--) {
        const [nd, k] = path[i], ch = nd.sim.turn;
        const v = leaf.winner ? (leaf.winner === 3 ? 0 : leaf.winner === ch ? 1 : -1)
          : (leaf.turn === ch ? node.value : -node.value);
        nd.N[k] += 1; nd.W[k] += v;
      }
    }
    return root;
  }

  // ---------------- loading ----------------
  const loadScript = src => new Promise((ok, bad) => {
    const s = document.createElement('script'); s.src = src; s.onload = ok;
    s.onerror = () => bad(new Error('Could not load ' + src)); document.head.appendChild(s);
  });
  const waiting = {}; let indexWait = null;
  window.registerTTTBot = doc => { if (waiting[doc.file]) waiting[doc.file](doc); };
  window.registerTTTBotIndex = list => { if (indexWait) indexWait(list); };

  window.TTTBot = {
    Sim, search,
    loadIndex() { return new Promise((ok, bad) => { indexWait = ok; loadScript(BASE + 'Bots/index.js').catch(bad); }); },
    async load(file) {
      const doc = await new Promise((ok, bad) => { waiting[file] = ok; loadScript(BASE + 'Bots/' + file).catch(bad); });
      const net = new Net(doc);
      return {
        info: doc, net,
        chooseMove(state, { sims = 200, temperature = 0, plies = 0 } = {}) {
          const sim = Sim.fromPage(state, plies);
          const root = search(net, sim, sims);
          let k;
          if (sims <= 0 && temperature > 0) {
            const w = root.P.map(p => Math.pow(p, 1 / temperature)), s = w.reduce((a, b) => a + b, 0);
            let x = Math.random() * s; k = 0; while ((x -= w[k]) > 0 && k < w.length - 1) k++;
          } else {
            const score = sims <= 0 ? root.P : Array.from(root.N);
            k = score.indexOf(Math.max(...score));
          }
          const a = root.moves[k];
          return a < 27 ? { kind: 'place', size: Math.floor(a / 9) + 1, to: a % 9, value: root.value }
            : { kind: 'move', from: Math.floor((a - 27) / 9), to: (a - 27) % 9, value: root.value };
        }
      };
    }
  };
})();

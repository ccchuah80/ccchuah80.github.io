/*
 * dotz-bot.js — plays Dotz with a network trained by DotzMastermind (trainer.py).
 *
 *   DotzBot.loadIndex()          -> list of bots from Bots/index.js
 *   DotzBot.load(file)           -> a bot (loads TensorFlow.js + the bot file on first use)
 *   bot.chooseMove(pos, {sims})  -> {r, c}   pos = {rows, cols, board[r][c]{owner,capturedBy,lockedBy}, currentTurn}
 *
 * Bot files are .js wrappers (registerDotzBot({...})) so they load with a <script> tag:
 * that works on GitHub Pages AND when the page is opened straight from your folder.
 * The rules copy below is checked against dotz.html by tests/ (same results move for move).
 */
(function () {
  'use strict';
  const BASE = (document.currentScript && document.currentScript.src.replace(/[^/]*$/, '')) || 'dotz-mastermind/';
  const TFJS = 'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js';
  const N_PLANES = 10;

  // ------------------------------------------------------------------
  // Fast rules copy (same as dotz.html / dotz_engine.py)
  //   owner/captured/locked: 0 none, 1 = P1, 2 = P2
  // ------------------------------------------------------------------
  class Sim {
    constructor(R, C) {
      this.R = R; this.C = C; const n = R * C;
      this.owner = new Int8Array(n); this.captured = new Int8Array(n); this.locked = new Int8Array(n);
      this.turn = 1; this.winner = 0; this.moves = 0;
    }
    static fromPage(pos) {
      const s = new Sim(pos.rows, pos.cols);
      const enc = v => (v === 'P1' ? 1 : v === 'P2' ? 2 : 0);
      for (let r = 0; r < pos.rows; r++) for (let c = 0; c < pos.cols; c++) {
        const cell = pos.board[r][c], i = r * pos.cols + c;
        s.owner[i] = enc(cell.owner); s.captured[i] = enc(cell.capturedBy); s.locked[i] = enc(cell.lockedBy);
      }
      s.turn = enc(pos.currentTurn) || 1;
      s.moves = pos.moveSeq || 0;
      return s;
    }
    copy() {
      const s = new Sim(this.R, this.C);
      s.owner.set(this.owner); s.captured.set(this.captured); s.locked.set(this.locked);
      s.turn = this.turn; s.winner = this.winner; s.moves = this.moves;
      return s;
    }
    legalMoves() {
      const out = [];
      for (let i = 0; i < this.owner.length; i++) if (!this.owner[i] && !this.locked[i]) out.push(i);
      return out;
    }
    play(i) {
      const p = this.turn;
      this.moves++;
      this.owner[i] = p;
      const caps = this.encircle(p);
      this.checkEnd();
      if (!this.winner) this.turn = 3 - p;
      return caps;
    }
    encircle(p) {
      const R = this.R, C = this.C, n = R * C, opp = 3 - p;
      const own = this.owner, cap = this.captured, lk = this.locked;
      const wall = i => own[i] === p && cap[i] === 0;
      const mark = new Int32Array(n);          // 0 unvisited, -1 exterior, >0 region id
      const q = new Int32Array(n);
      let qh = 0, qt = 0;
      const push = i => { if (!mark[i] && !wall(i)) { mark[i] = -1; q[qt++] = i; } };
      for (let r = 0; r < R; r++) { push(r * C); push(r * C + C - 1); }
      for (let c = 0; c < C; c++) { push(c); push((R - 1) * C + c); }
      while (qh < qt) {
        const i = q[qh++], r = (i / C) | 0, c = i - r * C;
        if (r > 0) push(i - C); if (r < R - 1) push(i + C); if (c > 0) push(i - 1); if (c < C - 1) push(i + 1);
      }
      let total = 0, id = 0;
      for (let s = 0; s < n; s++) {
        if (mark[s] || wall(s)) continue;
        id++; qh = 0; qt = 0; mark[s] = id; q[qt++] = s;
        let enemy = false;
        while (qh < qt) {
          const i = q[qh++], r = (i / C) | 0, c = i - r * C;
          if (own[i] === opp && cap[i] === 0) enemy = true;
          const nb = [r > 0 ? i - C : -1, r < R - 1 ? i + C : -1, c > 0 ? i - 1 : -1, c < C - 1 ? i + 1 : -1];
          for (const j of nb) if (j >= 0 && !mark[j] && !wall(j)) { mark[j] = id; q[qt++] = j; }
        }
        if (!enemy) continue;
        for (let k = 0; k < qt; k++) {
          const i = q[k];
          if (own[i] === opp && cap[i] === 0) { cap[i] = p; lk[i] = p; total++; }
          else if (own[i] === 0) lk[i] = p;
          else if (own[i] === p && cap[i] === opp) { cap[i] = 0; lk[i] = 0; }
        }
      }
      return total;
    }
    totals() {
      let t1 = 0, t2 = 0, open = 0;
      const o = this.owner, cp = this.captured, lk = this.locked;
      for (let i = 0; i < o.length; i++) {
        if (o[i] === 1) { if (cp[i] === 2) t2++; else t1++; }
        else if (o[i] === 2) { if (cp[i] === 1) t1++; else t2++; }
        else if (lk[i] === 1) t1++; else if (lk[i] === 2) t2++; else open++;
      }
      return [t1, t2, open];
    }
    checkEnd() {
      const [t1, t2, open] = this.totals(), th = ((this.R * this.C) >> 1) + 1;
      if (t1 >= th || t2 >= th) this.winner = t1 >= th ? 1 : 2;
      else if (open === 0) this.winner = t1 > t2 ? 1 : t2 > t1 ? 2 : 3;
    }
    // network input, channels-last (R, C, N_PLANES), side to move's point of view
    planesInto(out, off) {
      const p = this.turn, o = 3 - p, n = this.R * this.C;
      const [t1, t2] = this.totals(), th = ((this.R * this.C) >> 1) + 1;
      const mine = (p === 1 ? t1 : t2) / th, theirs = (p === 1 ? t2 : t1) / th;
      const own = this.owner, cp = this.captured, lk = this.locked;
      for (let i = 0; i < n; i++) {
        const b = off + i * N_PLANES;
        out[b] = own[i] === p && !cp[i] ? 1 : 0;
        out[b + 1] = own[i] === o && !cp[i] ? 1 : 0;
        out[b + 2] = own[i] === o && cp[i] === p ? 1 : 0;
        out[b + 3] = own[i] === p && cp[i] === o ? 1 : 0;
        out[b + 4] = !own[i] && lk[i] === p ? 1 : 0;
        out[b + 5] = !own[i] && lk[i] === o ? 1 : 0;
        out[b + 6] = !own[i] && !lk[i] ? 1 : 0;
        out[b + 7] = 1;
        out[b + 8] = mine; out[b + 9] = theirs;
      }
    }
  }

  // ------------------------------------------------------------------
  // Network (TensorFlow.js)
  // ------------------------------------------------------------------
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
    constructor(doc, tf) {
      this.tf = tf; this.doc = doc;
      const L = doc.layers.map(l => ({ kind: l.kind, shape: l.shape, w: decode(l.w), b: decode(l.b) }));
      const conv = l => {                                   // torch (out,in,kh,kw) -> tf (kh,kw,in,out)
        const [O, I, H, W] = l.shape, t = new Float32Array(O * I * H * W);
        for (let o = 0; o < O; o++) for (let i = 0; i < I; i++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
          t[((y * W + x) * I + i) * O + o] = l.w[((o * I + i) * H + y) * W + x];
        return { w: tf.tensor4d(t, [H, W, I, O]), b: tf.tensor1d(l.b) };
      };
      const fc = l => {                                     // torch (out,in) -> (in,out)
        const [O, I] = l.shape, t = new Float32Array(O * I);
        for (let o = 0; o < O; o++) for (let i = 0; i < I; i++) t[i * O + o] = l.w[o * I + i];
        return { w: tf.tensor2d(t, [I, O]), b: tf.tensor1d(l.b) };
      };
      let k = 0;
      this.stem = conv(L[k++]);
      this.blocks = [];
      for (let i = 0; i < doc.blocks; i++) this.blocks.push([conv(L[k++]), conv(L[k++])]);
      this.pol = conv(L[k++]); this.vconv = conv(L[k++]); this.fc1 = fc(L[k++]); this.fc2 = fc(L[k++]);
    }
    // sims: array of Sim with the same size -> [{logits Float32Array, value}]
    async evaluate(sims) {
      const tf = this.tf, B = sims.length, R = sims[0].R, C = sims[0].C;
      const data = new Float32Array(B * R * C * N_PLANES);
      sims.forEach((s, j) => s.planesInto(data, j * R * C * N_PLANES));
      const [pol, val] = tf.tidy(() => {
        const cv = (x, l) => tf.add(tf.conv2d(x, l.w, 1, 'same'), l.b);
        let h = tf.relu(cv(tf.tensor4d(data, [B, R, C, N_PLANES]), this.stem));
        for (const [a, b] of this.blocks) h = tf.relu(tf.add(h, cv(tf.relu(cv(h, a)), b)));
        const p = tf.reshape(cv(h, this.pol), [B, R * C]);
        const v0 = tf.relu(cv(h, this.vconv));
        let v = tf.concat([tf.mean(v0, [1, 2]), tf.max(v0, [1, 2])], 1);
        v = tf.relu(tf.add(tf.matMul(v, this.fc1.w), this.fc1.b));
        v = tf.tanh(tf.add(tf.matMul(v, this.fc2.w), this.fc2.b));
        return [p, tf.reshape(v, [B])];
      });
      const [pa, va] = await Promise.all([pol.data(), val.data()]);
      pol.dispose(); val.dispose();
      return sims.map((_, j) => ({ logits: pa.subarray(j * R * C, (j + 1) * R * C), value: va[j] }));
    }
  }

  // ------------------------------------------------------------------
  // Tree search (same PUCT search as mcts.py), batched with "virtual loss"
  // ------------------------------------------------------------------
  class Node {
    constructor(sim) { this.sim = sim; this.expanded = false; }
    expand(logits, value) {
      const mv = this.sim.legalMoves(); let mx = -Infinity;
      for (const m of mv) mx = Math.max(mx, logits[m]);
      const P = new Float64Array(mv.length); let s = 0;
      mv.forEach((m, k) => { P[k] = Math.exp(logits[m] - mx); s += P[k]; });
      for (let k = 0; k < P.length; k++) P[k] /= s;
      this.moves = mv; this.P = P; this.N = new Float64Array(mv.length); this.W = new Float64Array(mv.length);
      this.kids = new Array(mv.length).fill(null); this.value = value; this.expanded = true;
    }
    select(cpuct, fpu) {
      let tot = 0; for (let k = 0; k < this.N.length; k++) tot += this.N[k];
      const sq = Math.sqrt(tot + 1); let best = 0, bv = -Infinity;
      for (let k = 0; k < this.N.length; k++) {
        const q = this.N[k] > 0 ? this.W[k] / this.N[k] : this.value - fpu;
        const u = q + cpuct * this.P[k] * sq / (1 + this.N[k]);
        if (u > bv) { bv = u; best = k; }
      }
      return best;
    }
  }
  const termValue = (sim, chooser) => sim.winner === 3 ? 0 : sim.winner === chooser ? 1 : -1;

  async function search(net, rootSim, sims, opts = {}) {
    const cpuct = opts.cpuct || 1.5, fpu = opts.fpu == null ? 0.2 : opts.fpu, batch = opts.batch || 8;
    const root = new Node(rootSim);
    const [r0] = await net.evaluate([rootSim]);
    root.expand(r0.logits, r0.value);
    if (sims <= 0 || root.moves.length <= 1) return root;
    let done = 0;
    while (done < sims) {
      const leaves = [];
      for (let b = 0; b < batch && done < sims; b++) {
        let node = root; const path = [];
        for (;;) {
          const k = node.select(cpuct, fpu);
          path.push([node, k]);
          node.N[k] += 1; node.W[k] -= 1;                    // virtual loss: spread the batch out
          if (!node.kids[k]) { const s = node.sim.copy(); s.play(node.moves[k]); node.kids[k] = new Node(s); }
          node = node.kids[k];
          if (node.sim.winner || !node.expanded) break;
        }
        done++;
        if (node.sim.winner) backup(path, node.sim, 0, true);
        else if (leaves.some(l => l.node === node)) backup(path, node.sim, node.pending || 0, false, true);
        else leaves.push({ node, path });
      }
      if (leaves.length) {
        const res = await net.evaluate(leaves.map(l => l.node.sim));
        leaves.forEach((l, j) => { l.node.expand(res[j].logits, res[j].value); backup(l.path, l.node.sim, res[j].value, false); });
      }
    }
    return root;
  }
  function backup(path, leafSim, leafValue, terminal, duplicate) {
    for (let i = path.length - 1; i >= 0; i--) {
      const [node, k] = path[i], chooser = node.sim.turn;
      const v = terminal ? termValue(leafSim, chooser) : (leafSim.turn === chooser ? leafValue : -leafValue);
      node.W[k] += 1 + (duplicate ? 0 : v);                 // undo virtual loss, add the real value
      if (duplicate) node.N[k] -= 1;
    }
  }

  // ------------------------------------------------------------------
  // Loading
  // ------------------------------------------------------------------
  const loadScript = src => new Promise((ok, bad) => {
    const s = document.createElement('script'); s.src = src; s.onload = ok;
    s.onerror = () => bad(new Error('Could not load ' + src)); document.head.appendChild(s);
  });
  let tfReady = null;
  function getTF() {
    if (!tfReady) tfReady = (window.tf ? Promise.resolve() : loadScript(TFJS)).then(async () => {
      const tf = window.tf;
      let ok = false;
      try { ok = await tf.setBackend('webgl'); } catch (e) { ok = false; }   // graphics chip
      if (!ok) await tf.setBackend('cpu');                                   // slower fallback
      await tf.ready(); return tf;
    });
    return tfReady;
  }
  const pendingBots = {};
  let indexWait = null;
  window.registerDotzBot = doc => { const w = pendingBots[doc.file]; if (w) w(doc); };
  window.registerDotzBotIndex = list => { if (indexWait) indexWait(list); };

  const DotzBot = {
    Sim, search,
    loadIndex() {
      return new Promise((ok, bad) => {
        indexWait = ok;
        loadScript(BASE + 'Bots/index.js').catch(bad);
      });
    },
    async load(file) {
      const tf = await getTF();
      const doc = await new Promise((ok, bad) => { pendingBots[file] = ok; loadScript(BASE + 'Bots/' + file).catch(bad); });
      const net = new Net(doc, tf);
      return {
        info: doc, net,
        // level: sims = 0 -> network alone; temperature > 0 -> sometimes picks weaker moves (easy)
        async chooseMove(pos, { sims = 100, temperature = 0 } = {}) {
          const sim = Sim.fromPage(pos);
          const root = await search(net, sim, sims);
          let k;
          if (sims <= 0) {
            const w = Array.from(root.P, p => temperature > 0 ? Math.pow(p, 1 / temperature) : p);
            if (temperature > 0) { let s = w.reduce((a, b) => a + b, 0), x = Math.random() * s; k = 0; while ((x -= w[k]) > 0 && k < w.length - 1) k++; }
            else k = w.indexOf(Math.max(...w));
          } else k = Array.from(root.N).indexOf(Math.max(...root.N));
          const m = root.moves[k];
          return { r: Math.floor(m / sim.C), c: m % sim.C, value: root.value };
        }
      };
    }
  };
  window.DotzBot = DotzBot;
})();

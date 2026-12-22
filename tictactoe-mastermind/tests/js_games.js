// Plays random games with the REAL rule code copied out of double-layer-tic-tac-toe.html
// and records every position, so compare.py can check the Python rules move for move.
//   node js_games.js ../../double-layer-tic-tac-toe.html 3000 7 games.json
const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8');
function grab(name) {
  const i = src.indexOf('function ' + name + '(');
  if (i < 0) throw new Error('missing ' + name);
  let k = src.indexOf('{', i), d = 0;
  for (; k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}') { d--; if (!d) break; } }
  return src.slice(i, k + 1);
}
const consts = src.slice(src.indexOf('const WIN_LINES'), src.indexOf('const state = {'));
const names = ['getTopCup', 'fitsOn', 'getActiveMovingSize', 'canPlaceCup', 'hasAnyLegalMove', 'evaluateWinner', 'handleAliveBoardPick', 'handleCellClick'];
const env = `
${consts}
const state = { gameMode: 'ALIVE', board: [], reserves: {}, currentTurn: 'P1', selectedSize: null, selectedBoardCell: null, winner: null, winningLine: [], lastMove: null, scores: { P1: 0, P2: 0 } };
const el = { textContent: '', classList: { add() {}, remove() {} } };
const $ = () => el;
const otherPlayer = p => (p === 'P1' ? 'P2' : 'P1');
const getTheme = () => ({ name: 'x' });
const isAlive = () => state.gameMode === 'ALIVE';
const isMyTurn = () => true;
function playSound() {} function renderAll() {} function flashHint() {} function shake() {} function broadcastState() {} function showGameOverModal() {}
function setTimeout() {}
${names.map(grab).join('\n')}
return { state, fitsOn, getTopCup, handleCellClick, SIZES };`;
const api = new Function(env)();
const S = api.state;
let seed = +process.argv[4] || 1;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const N = +process.argv[3] || 1000, MAXP = 60, games = [];
const enc = p => (p === 'P1' ? 1 : p === 'P2' ? 2 : p === 'DRAW' ? 3 : 0);
for (let g = 0; g < N; g++) {
  const alive = g % 4 !== 3;
  const starter = rnd() < 0.5 ? 'P1' : 'P2';
  Object.assign(S, { gameMode: alive ? 'ALIVE' : 'CLASSIC', board: Array.from({ length: 9 }, () => []),
    reserves: { P1: { 1: 2, 2: 2, 3: 2 }, P2: { 1: 2, 2: 2, 3: 2 } }, currentTurn: starter,
    selectedSize: null, selectedBoardCell: null, winner: null });
  const actions = [], snaps = [];
  while (!S.winner && actions.length < MAXP) {
    const p = S.currentTurn, legal = [];
    for (const s of api.SIZES) if (S.reserves[p][s] > 0) for (let i = 0; i < 9; i++) if (api.fitsOn(i, s)) legal.push((s - 1) * 9 + i);
    if (alive) for (let f = 0; f < 9; f++) { const t = api.getTopCup(f); if (t && t.player === p) for (let i = 0; i < 9; i++) if (i !== f && api.fitsOn(i, t.size)) legal.push(27 + f * 9 + i); }
    if (!legal.length) break;
    const a = legal[Math.floor(rnd() * legal.length)];
    // play it through the page's own click handler, exactly like a player would
    if (a < 27) { S.selectedSize = Math.floor(a / 9) + 1; S.selectedBoardCell = null; api.handleCellClick(a % 9); }
    else { const f = Math.floor((a - 27) / 9), t = (a - 27) % 9; S.selectedSize = null; S.selectedBoardCell = f; api.handleCellClick(t); }
    actions.push(a);
    snaps.push({ b: S.board.map(st => st.map(c => enc(c.player) + '' + c.size).join(',')).join('|'),
      r: [1, 2, 3].map(s => S.reserves.P1[s]).concat([1, 2, 3].map(s => S.reserves.P2[s])).join(''),
      t: enc(S.currentTurn), w: enc(S.winner) });
  }
  games.push({ alive, starter: enc(starter), actions, snaps });
}
fs.writeFileSync(process.argv[5] || 'games.json', JSON.stringify(games));
console.log('games', games.length, 'moves', games.reduce((a, g) => a + g.actions.length, 0));

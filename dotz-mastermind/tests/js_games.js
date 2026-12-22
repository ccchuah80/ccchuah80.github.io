// Runs the REAL rule functions copied out of dotz.html and records random games.
const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8');
function grab(name){
  const i = src.indexOf('function ' + name + '(');
  if (i < 0) throw new Error('missing ' + name);
  let j = src.indexOf('{', i), d = 0, k = j;
  for (; k < src.length; k++){ if (src[k]==='{') d++; else if (src[k]==='}'){ d--; if(!d) break; } }
  return src.slice(i, k+1);
}
const names = ['clampEven','initFreshMatchState','isPlayable','processEncirclement','traceRegionBoundary','computeTerritoryStats','applyMoveInternal'];
const code = names.map(grab).join('\n');
const el = {classList:{add(){},remove(){}}, textContent:''};
const env = `
let state = {rows:14, cols:14, crossOpening:true, majorityWin:true, board:[], loops:[], currentTurn:'P1', winner:null, scores:{P1:0,P2:0}};
const document = { getElementById(){ return el; } };
function playSound(){} function renderAll(){} function getTheme(){ return {name:'x'}; }
function showGameOverModal(){} function setTimeout(){}
function finishMatch(w){ state.winner = w; }
${code}
return { state, initFreshMatchState, applyMoveInternal, isPlayable };`;
const api = new Function('el', env)(el);
let seed = +process.argv[4] || 1;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const games = [];
const N = +process.argv[3] || 200;
const sizes = [[6,6],[8,8],[10,10],[14,14],[6,10],[12,8]];
for (let g = 0; g < N; g++){
  const [R,C] = sizes[g % sizes.length];
  const cross = g % 5 !== 4;
  const starter = rnd() < .5 ? 'P1' : 'P2';
  api.initFreshMatchState(starter, {rows:R, cols:C, crossOpening:cross, majorityWin:true});
  const s = api.state; const moves = []; const snaps = [];
  let guard = 0;
  while (!s.winner && guard++ < R*C+5){
    const legal = [];
    for (let r=0;r<R;r++) for (let c=0;c<C;c++) if (api.isPlayable(r,c)) legal.push([r,c]);
    if (!legal.length) break;
    // half the moves next to the mover's own marks -> many loops and captures
    let pick = legal[Math.floor(rnd()*legal.length)];
    if (rnd() < .6){
      const me = s.currentTurn;
      const near = legal.filter(([r,c]) => [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]].some(([a,b]) => { const x=s.board[r+a]&&s.board[r+a][c+b]; return x && x.owner===me && x.capturedBy===null; }));
      if (near.length) pick = near[Math.floor(rnd()*near.length)];
    }
    const mover = s.currentTurn;
    api.applyMoveInternal(pick[0], pick[1], mover, true);
    moves.push(pick[0]*C + pick[1]);
    const enc = v => v===null?0:(v==='P1'?1:2);
    snaps.push({
      o: s.board.flat().map(x=>enc(x.owner)).join(''),
      c: s.board.flat().map(x=>enc(x.capturedBy)).join(''),
      l: s.board.flat().map(x=>enc(x.lockedBy)).join(''),
      w: s.winner===null?0:s.winner==='P1'?1:s.winner==='P2'?2:3,
      t: s.winner ? 0 : (s.currentTurn==='P1'?1:2)
    });
  }
  games.push({R, C, cross, starter: starter==='P1'?1:2, moves, snaps});
}
fs.writeFileSync(process.argv[5] || 'games.json', JSON.stringify(games));
console.log('games', games.length, 'moves', games.reduce((a,g)=>a+g.moves.length,0));

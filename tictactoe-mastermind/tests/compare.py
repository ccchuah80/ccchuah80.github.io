# Replays the games recorded from double-layer-tic-tac-toe.html with ttt_engine.py and
# checks every position is identical.   python3 compare.py games.json
import json, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from ttt_engine import TTT
games = json.load(open(sys.argv[1]))
bad = moves = 0
res = {0: 0, 1: 0, 2: 0, 3: 0}
for gi, g in enumerate(games):
    t = TTT(alive=g['alive'], starter=g['starter'])
    for k, (a, sn) in enumerate(zip(g['actions'], g['snaps'])):
        t.play(a); moves += 1
        got = ('|'.join(','.join(f'{p}{s}' for p, s in st) for st in t.board),
               ''.join(str(t.res[1][s]) for s in (1, 2, 3)) + ''.join(str(t.res[2][s]) for s in (1, 2, 3)),
               t.turn, t.winner)
        want = (sn['b'], sn['r'], sn['t'], sn['w'])
        if got != want:
            bad += 1; print('MISMATCH game', gi, 'move', k, got, want); break
    res[t.winner] += 1
print(f"{len(games)} games ({sum(g['alive'] for g in games)} Alive), {moves} moves, mismatching games: {bad}, "
      f"results (0=cut at 60 moves, 1/2 = wins, 3 = draw): {res}")

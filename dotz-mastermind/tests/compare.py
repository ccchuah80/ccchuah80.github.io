import json, sys
import os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import numpy as np
from dotz_engine import Dotz
games = json.load(open(sys.argv[1]))
bad = 0; moves = 0; caps = 0; wins = {0:0,1:0,2:0,3:0}
s = lambda a: ''.join(map(str, a.ravel().tolist()))
for gi, g in enumerate(games):
    d = Dotz(g['R'], g['C'], g['starter'], g['cross'])
    for k, (m, sn) in enumerate(zip(g['moves'], g['snaps'])):
        caps += d.play(m); moves += 1
        got = (s(d.owner), s(d.captured), s(d.locked), d.winner, 0 if d.winner else d.turn)
        want = (sn['o'], sn['c'], sn['l'], sn['w'], sn['t'])
        if got != want:
            bad += 1; print('MISMATCH game', gi, 'move', k, [a==b for a,b in zip(got,want)]); break
    wins[d.winner] += 1
print(f'{len(games)} games, {moves} moves, {caps} captures, mismatching games: {bad}, results {wins}')

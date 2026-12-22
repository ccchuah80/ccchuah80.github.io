"""
How strong is the current best bot?   python3 tests/strength.py
  * Classic exam: share of solved positions where the bot keeps the best result,
    with the network alone (Medium) and with search (Hard = 200 steps)
  * vs a random player in both modes (bot plays first in half the games)
"""
import os
import sys

import numpy as np
import torch

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, HERE)
from ttt_engine import TTT  # noqa: E402
from model import TTTNet  # noqa: E402
from mcts import Node, Evaluator, run_searches  # noqa: E402
import trainer  # noqa: E402

ck = torch.load(os.path.join(HERE, "checkpoints", "best.pt"), map_location="cpu")
net = TTTNet(ck["blocks"], ck["width"])
net.load_state_dict(ck["model"])
net.eval()
ev = Evaluator(net, torch.device("cpu"))
rng = np.random.default_rng(1)


def search_move(g, sims):
    root = Node(g)
    run_searches([root], [sims], [ev])
    return root.moves[int(np.argmax(root.N))]


tests = trainer.load_exam(300)
print(f"Classic exam, network alone (Medium): {trainer.exam(net, tests):.0%} perfect moves")
right = 0
for g, av in tests:
    right += av[search_move(g, 200)] == max(av.values())
print(f"Classic exam, with 200-step search (Hard): {right / len(tests):.0%} perfect moves")

for alive in (True, False):
    w = d = l = 0
    for i in range(100):
        bot_is = 1 if i % 2 == 0 else 2
        g = TTT(alive=alive, starter=1, max_plies=60)
        while not g.winner:
            a = search_move(g, 64) if g.turn == bot_is else rng.choice(g.legal_actions())
            g.play(a)
        w += g.winner == bot_is
        d += g.winner == 3
        l += g.winner not in (bot_is, 3)
    print(f"{'Alive' if alive else 'Classic'} vs random player, 100 games: bot won {w}, drew {d}, lost {l}")

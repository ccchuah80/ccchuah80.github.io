"""
Monte Carlo Tree Search (AlphaZero / PUCT style), batched across many games.

Many games are searched at the same time. Each round, every game walks down its tree
to one leaf; all those leaves are then sent to the network in ONE batch.
(Same search as dotz-mastermind; it also handles a player moving twice in a row.)
"""
import math

import numpy as np
import torch


class Node:
    __slots__ = ("game", "moves", "P", "N", "W", "kids", "expanded", "value")

    def __init__(self, game):
        self.game = game
        self.moves = None      # legal move indices (flat r*C+c)
        self.P = None          # prior per legal move
        self.N = None          # visits per legal move
        self.W = None          # total value per legal move (for the player to move here)
        self.kids = None       # child Node per legal move (or None)
        self.expanded = False
        self.value = 0.0       # network value of this position

    def expand(self, logits, value):
        g = self.game
        self.moves = g.legal_moves()              # legal action numbers
        lg = logits[self.moves].astype(np.float64)
        lg -= lg.max()
        p = np.exp(lg)
        self.P = p / p.sum()
        n = len(self.moves)
        self.N = np.zeros(n, np.float64)
        self.W = np.zeros(n, np.float64)
        self.kids = [None] * n
        self.expanded = True
        self.value = float(value)

    def add_noise(self, rng, alpha, eps):
        if self.expanded and len(self.P) > 1:
            self.P = (1 - eps) * self.P + eps * rng.dirichlet([alpha] * len(self.P))

    def select(self, cpuct, fpu):
        total = self.N.sum()
        q = np.where(self.N > 0, self.W / np.maximum(self.N, 1), self.value - fpu)
        u = cpuct * self.P * math.sqrt(total + 1) / (1 + self.N)
        return int(np.argmax(q + u))


def terminal_value(game, chooser):
    """Value of a finished game for the player `chooser`."""
    if game.winner == 3:
        return 0.0
    return 1.0 if game.winner == chooser else -1.0


class Evaluator:
    """Runs batches of positions through a network. Positions may be different board sizes."""

    def __init__(self, net, device):
        self.net, self.device = net, device

    @torch.no_grad()
    def __call__(self, games):
        out = [None] * len(games)
        by_size = {}
        for i, g in enumerate(games):
            by_size.setdefault((g.R, g.C), []).append(i)
        for idx in by_size.values():
            x = torch.from_numpy(np.stack([games[i].features() for i in idx])).to(self.device)
            pol, val, _ = self.net(x)
            pol, val = pol.float().cpu().numpy(), val.float().cpu().numpy()
            for k, i in enumerate(idx):
                out[i] = (pol[k], val[k])
        return out


def run_searches(roots, sims, evaluators, cpuct=1.5, fpu=0.2, noise=None, rng=None):
    """
    Search every root `sims[i]` times. evaluators[i] is the network used for game i
    (lets two different networks play each other in the arena).
    noise = (alpha, eps) adds Dirichlet noise at the root (exploration for self-play).
    """
    n = len(roots)
    # 1) roots that are not expanded yet
    need = [i for i in range(n) if not roots[i].expanded]
    _eval_and_expand([roots[i] for i in need], [evaluators[i] for i in need])
    if noise:
        for i in range(n):
            if noise[i]:
                roots[i].add_noise(rng, *noise[i])
    done = [0] * n
    active = [i for i in range(n) if sims[i] > 0 and len(roots[i].moves) > 0]
    while active:
        leaves, paths, evs = [], [], []
        for i in active:
            # walk down; if we hit a finished game, back up straight away and try again (max 4)
            for _ in range(4):
                node, path = roots[i], []
                while True:
                    k = node.select(cpuct, fpu)
                    path.append((node, k))
                    kid = node.kids[k]
                    if kid is None:
                        g = node.game.copy()
                        g.play(node.moves[k])
                        kid = node.kids[k] = Node(g)
                    node = kid
                    if node.game.winner or not node.expanded:
                        break
                done[i] += 1
                if node.game.winner:
                    _backup(path, None, node.game, terminal=True)
                    if done[i] >= sims[i]:
                        break
                    continue
                leaves.append(node); paths.append(path); evs.append(evaluators[i])
                # virtual visit so the next walk in the same round is not identical
                break
        if leaves:
            results = _eval_groups(leaves, evs)
            for node, path, (pol, val) in zip(leaves, paths, results):
                if not node.expanded:
                    node.expand(pol, val)
                _backup(path, node.value, node.game, terminal=False)
        active = [i for i in active if done[i] < sims[i]]


def _eval_groups(nodes, evs):
    out = [None] * len(nodes)
    groups = {}
    for i, e in enumerate(evs):
        groups.setdefault(id(e), (e, []))[1].append(i)
    for e, idx in groups.values():
        res = e([nodes[i].game for i in idx])
        for k, i in enumerate(idx):
            out[i] = res[k]
    return out


def _eval_and_expand(nodes, evs):
    if not nodes:
        return
    for node, (pol, val) in zip(nodes, _eval_groups(nodes, evs)):
        node.expand(pol, val)


def _backup(path, leaf_value, leaf_game, terminal):
    for node, k in reversed(path):
        chooser = node.game.turn
        if terminal:
            v = terminal_value(leaf_game, chooser)
        else:
            v = leaf_value if leaf_game.turn == chooser else -leaf_value
        node.N[k] += 1
        node.W[k] += v

"""
Exact solver for CLASSIC-mode positions (cups are only placed, so a game lasts at most
12 moves). Solving from the empty board is too big for memory, but positions with a few
cups already on the board solve in a moment.

Used to grade the bot: on a fixed set of Classic positions (4+ cups placed), how often
does its move keep the best possible result (win stays win, draw stays draw)?

    python3 solver.py        # builds the test set and shows how long it takes
"""
import random

from ttt_engine import TTT, CELL_PERMS


def _code(g):
    cells = []
    for st in g.board:
        c = 0
        for (p, s) in st:
            c += p * 3 ** (s - 1)
        cells.append(c)
    best = None
    for perm in CELL_PERMS:                       # same position rotated/mirrored -> same key
        k = 0
        for j in range(9):
            k = k * 27 + cells[perm[j]]
        if best is None or k < best:
            best = k
    return best * 2 + (g.turn - 1)


def solve(g, memo=None):
    """+1 = player to move wins, 0 = draw, -1 = loses, with perfect play by both sides."""
    memo = {} if memo is None else memo
    return _neg(g, -1, 1, memo)


def _neg(g, alpha, beta, memo):
    k = _code(g)
    hit = memo.get(k)
    if hit is not None:
        lo, hi = hit
        if lo >= beta:
            return lo
        if hi <= alpha:
            return hi
        if lo == hi:
            return lo
    a0, best, mover = alpha, -2, g.turn
    for a in g.legal_actions():
        h = g.copy()
        h.play(a)
        if h.winner:
            v = 0 if h.winner == 3 else (1 if h.winner == mover else -1)
        elif h.turn == mover:
            v = _neg(h, alpha, beta, memo)
        else:
            v = -_neg(h, -beta, -alpha, memo)
        if v > best:
            best = v
        if best > alpha:
            alpha = best
        if alpha >= beta:
            break
    lo, hi = memo.get(k, (-1, 1))
    if best <= a0:
        hi = min(hi, best)
    elif best >= beta:
        lo = max(lo, best)
    else:
        lo = hi = best
    memo[k] = (lo, hi)
    return best


def action_values(g, memo=None):
    memo = {} if memo is None else memo
    out, mover = {}, g.turn
    for a in g.legal_actions():
        h = g.copy()
        h.play(a)
        if h.winner:
            out[a] = 0 if h.winner == 3 else (1 if h.winner == mover else -1)
        else:
            v = solve(h, memo)
            out[a] = v if h.turn == mover else -v
    return out


def make_test_set(n=300, seed=1234, min_cups=4):
    """Classic positions from random games with >= min_cups cups placed, plus the exact
    result of every move. Only positions where some moves are worse than others are kept."""
    rng = random.Random(seed)
    out, memo = [], {}
    while len(out) < n:
        g = TTT(alive=False, starter=rng.choice((1, 2)))
        stop = rng.randint(min_cups, 9)
        while not g.winner and g.plies < stop:
            g.play(rng.choice(g.legal_actions()))
        if g.winner:
            continue
        av = action_values(g, memo)
        if len(set(av.values())) > 1:
            out.append((g, av))
    return out


if __name__ == "__main__":
    import time
    t = time.time()
    ts = make_test_set(100)
    best = sum(max(av.values()) == 1 for _, av in ts)
    print(f"{len(ts)} test positions solved in {time.time() - t:.1f}s "
          f"({best} are winning for the player to move)")

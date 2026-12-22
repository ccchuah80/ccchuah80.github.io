"""
Dotz (Tochki) rules engine — an exact Python copy of the rules in dotz.html.

Board: R x C intersections. Each point has
  owner    : 0 empty, 1 = P1 (X), 2 = P2 (O)
  captured : 0, or the player (1/2) who captured this mark
  locked   : 0, or the player (1/2) whose territory this point is inside

A move puts the current player's mark on an empty, unlocked point. Then ONLY the
mover's loops are checked (same as dotz.html): the mover's active marks are walls
(they connect in 8 directions because the flood fill below moves only in 4), every
pocket not reachable from the board edge that holds at least one active enemy mark
is captured — enemy marks captured, empty points locked, the mover's own captured
marks freed.

Win (majority rule, the Dotz default): the first player whose
active marks + captured enemy marks + locked points >= floor(R*C/2)+1 wins.
If no open point is left, the bigger total wins (or a draw).
"""
import numpy as np
from scipy.ndimage import label

N_PLANES = 10
_FOUR = np.array([[0, 1, 0], [1, 1, 1], [0, 1, 0]], dtype=np.int8)


class Dotz:
    __slots__ = ("R", "C", "owner", "captured", "locked", "turn", "winner", "moves", "last")

    def __init__(self, rows=14, cols=14, starter=1, cross=True):
        self.R, self.C = rows, cols
        self.owner = np.zeros((rows, cols), np.int8)
        self.captured = np.zeros((rows, cols), np.int8)
        self.locked = np.zeros((rows, cols), np.int8)
        self.turn = starter          # 1 or 2
        self.winner = 0              # 0 playing, 1/2 winner, 3 draw
        self.moves = 0
        self.last = None
        if cross:                    # centre 2x2 cross: O X / X O
            mr, mc = rows // 2, cols // 2
            self.owner[mr - 1, mc - 1] = 2
            self.owner[mr - 1, mc] = 1
            self.owner[mr, mc - 1] = 1
            self.owner[mr, mc] = 2

    def copy(self):
        g = Dotz.__new__(Dotz)
        g.R, g.C = self.R, self.C
        g.owner, g.captured, g.locked = self.owner.copy(), self.captured.copy(), self.locked.copy()
        g.turn, g.winner, g.moves, g.last = self.turn, self.winner, self.moves, self.last
        return g

    # ----- moves -----
    def legal_mask(self):
        return (self.owner == 0) & (self.locked == 0)

    def legal_moves(self):
        return np.flatnonzero(self.legal_mask())

    def play(self, r, c=None):
        """Play at (r, c) or at flat index r. Returns number of marks captured."""
        if c is None:
            r, c = divmod(int(r), self.C)
        if self.winner or self.owner[r, c] or self.locked[r, c]:
            raise ValueError("illegal move %d,%d" % (r, c))
        p = self.turn
        self.moves += 1
        self.owner[r, c] = p
        self.last = (r, c)
        caps = self._encircle(p)
        self._check_end()
        if not self.winner:
            self.turn = 3 - p
        return caps

    def _encircle(self, p):
        opp = 3 - p
        owner, captured, locked = self.owner, self.captured, self.locked
        wall = (owner == p) & (captured == 0)
        lab, n = label(~wall, structure=_FOUR)
        if n == 0:
            return 0
        edge = np.unique(np.concatenate((lab[0], lab[-1], lab[:, 0], lab[:, -1])))
        inside = np.ones(n + 1, bool)
        inside[edge] = False
        inside[0] = False                                   # 0 = wall
        enemy = (owner == opp) & (captured == 0)
        has_enemy = np.zeros(n + 1, bool)
        has_enemy[np.unique(lab[enemy])] = True
        hit = inside & has_enemy
        if not hit.any():
            return 0
        region = hit[lab]
        cap = region & enemy
        empty = region & (owner == 0)
        freed = region & (owner == p) & (captured == opp)
        captured[cap] = p
        locked[cap] = p
        locked[empty] = p
        captured[freed] = 0
        locked[freed] = 0
        return int(cap.sum())

    # ----- score / end -----
    def totals(self):
        o, cp, lk = self.owner, self.captured, self.locked
        t1 = int(((o == 1) & (cp != 2)).sum() + ((o == 2) & (cp == 1)).sum() + ((o == 0) & (lk == 1)).sum())
        t2 = int(((o == 2) & (cp != 1)).sum() + ((o == 1) & (cp == 2)).sum() + ((o == 0) & (lk == 2)).sum())
        open_ = int(((o == 0) & (lk == 0)).sum())
        return t1, t2, open_

    def threshold(self):
        return self.R * self.C // 2 + 1

    def _check_end(self):
        t1, t2, open_ = self.totals()
        th = self.threshold()
        if t1 >= th or t2 >= th:
            self.winner = 1 if t1 >= th else 2
        elif open_ == 0:
            self.winner = 1 if t1 > t2 else 2 if t2 > t1 else 3

    # ----- for the network -----
    def planes(self):
        """Input planes from the side to move's point of view, shape (N_PLANES, R, C) float32."""
        p, o = self.turn, 3 - self.turn
        own, cp, lk = self.owner, self.captured, self.locked
        x = np.empty((N_PLANES, self.R, self.C), np.float32)
        t1, t2, _ = self.totals()
        th = self.threshold()
        x[8] = (t1 if p == 1 else t2) / th     # my score so far (1.0 = win)
        x[9] = (t2 if p == 1 else t1) / th     # enemy score so far
        x[0] = (own == p) & (cp == 0)          # my active marks
        x[1] = (own == o) & (cp == 0)          # enemy active marks
        x[2] = (own == o) & (cp == p)          # enemy marks I captured
        x[3] = (own == p) & (cp == o)          # my marks the enemy captured
        x[4] = (own == 0) & (lk == p)          # my locked territory
        x[5] = (own == 0) & (lk == o)          # enemy locked territory
        x[6] = (own == 0) & (lk == 0)          # open (legal) points
        x[7] = 1.0                             # on-board marker (lets the net see the edges)
        return x

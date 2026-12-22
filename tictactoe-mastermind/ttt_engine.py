"""
Double Layer Tic-Tac-Toe rules — an exact Python copy of double-layer-tic-tac-toe.html.

  * 3x3 board. Each player has 2 cups of each size 1, 2, 3.
  * A cup may go on an empty square or on a STRICTLY smaller cup (anyone's).
  * Alive mode: instead of placing from the tray, a player may move one of their own
    visible top cups to another square (the cup underneath comes back into play).
  * Only visible top cups count for 3-in-a-row. After a move the mover is checked
    first, then the opponent (moving a cup can uncover the opponent's line).
  * A player with no legal move is skipped; if both are stuck it is a draw.

Moves are numbered 0..107:
    0..26   place from the tray: size = a // 9 + 1, square = a % 9
    27..107 move a top cup (Alive): from = (a-27) // 9, to = (a-27) % 9
"""
import numpy as np

WIN_LINES = ((0, 1, 2), (3, 4, 5), (6, 7, 8), (0, 3, 6), (1, 4, 7), (2, 5, 8), (0, 4, 8), (2, 4, 6))
N_ACTIONS = 108
N_INPUT = 9 * 12 + 8


def action_name(a):
    if a < 27:
        return f"place size {a // 9 + 1} on square {a % 9}"
    f, t = divmod(a - 27, 9)
    return f"move top cup {f} -> {t}"


class TTT:
    __slots__ = ("board", "res", "alive", "turn", "winner", "plies", "max_plies")
    R = C = 3          # lets the shared search code group positions by "size"

    def __init__(self, alive=True, starter=1, max_plies=None):
        self.board = [[] for _ in range(9)]       # each stack: [(player, size), ...] bottom -> top
        self.res = {1: [0, 2, 2, 2], 2: [0, 2, 2, 2]}   # res[player][size]
        self.alive = alive
        self.turn = starter
        self.winner = 0                           # 0 playing, 1/2 winner, 3 draw
        self.plies = 0
        self.max_plies = max_plies                # training only: call it a draw after this many moves

    def copy(self):
        g = TTT.__new__(TTT)
        g.board = [s[:] for s in self.board]
        g.res = {1: self.res[1][:], 2: self.res[2][:]}
        g.alive, g.turn, g.winner, g.plies, g.max_plies = self.alive, self.turn, self.winner, self.plies, self.max_plies
        return g

    def top(self, i):
        s = self.board[i]
        return s[-1] if s else None

    def fits(self, i, size):
        t = self.top(i)
        return t is None or size > t[1]

    def legal_actions(self, p=None):
        p = p or self.turn
        out = []
        r = self.res[p]
        for s in (1, 2, 3):
            if r[s] > 0:
                for i in range(9):
                    if self.fits(i, s):
                        out.append((s - 1) * 9 + i)
        if self.alive:
            for f in range(9):
                t = self.top(f)
                if t and t[0] == p:
                    for to in range(9):
                        if to != f and self.fits(to, t[1]):
                            out.append(27 + f * 9 + to)
        return out

    def legal_moves(self):
        return np.array(self.legal_actions(), dtype=np.int64)

    def has_move(self, p):
        r = self.res[p]
        for s in (1, 2, 3):
            if r[s] > 0 and any(self.fits(i, s) for i in range(9)):
                return True
        if not self.alive:
            return False
        for f in range(9):
            t = self.top(f)
            if t and t[0] == p and any(to != f and self.fits(to, t[1]) for to in range(9)):
                return True
        return False

    def line_of(self, p):
        for ln in WIN_LINES:
            if all((self.top(i) or (0,))[0] == p for i in ln):
                return ln
        return None

    def play(self, a):
        a = int(a)
        p = self.turn
        if a < 27:
            s, i = a // 9 + 1, a % 9
            if self.res[p][s] <= 0 or not self.fits(i, s):
                raise ValueError("illegal " + action_name(a))
            self.res[p][s] -= 1
            self.board[i].append((p, s))
        else:
            f, i = divmod(a - 27, 9)
            t = self.top(f)
            if not self.alive or not t or t[0] != p or f == i or not self.fits(i, t[1]):
                raise ValueError("illegal " + action_name(a))
            self.board[i].append(self.board[f].pop())
        self.plies += 1
        for q in (p, 3 - p):
            if self.line_of(q):
                self.winner = q
                return
        nxt = 3 - p
        if self.has_move(nxt):
            self.turn = nxt
        elif self.has_move(p):
            pass                                  # opponent is stuck: mover plays again
        else:
            self.turn = nxt
            self.winner = 3
            return
        if self.max_plies and self.plies >= self.max_plies:
            self.winner = 3

    # ----- network input, from the side to move's point of view -----
    def features(self):
        p, o = self.turn, 3 - self.turn
        x = np.zeros(N_INPUT, np.float32)
        for i, st in enumerate(self.board):
            b = i * 12
            for (q, s) in st:
                x[b + (s - 1) + (0 if q == p else 3)] = 1.0          # cups in this stack
            if st:
                q, s = st[-1]
                x[b + 6 + (s - 1) + (0 if q == p else 3)] = 1.0      # visible top cup
        b = 108
        for s in (1, 2, 3):
            x[b + s - 1] = self.res[p][s] / 2
            x[b + 2 + s] = self.res[o][s] / 2
        x[b + 6] = 1.0 if self.alive else 0.0
        x[b + 7] = min(self.plies, 60) / 60
        return x

    planes = features          # name used by the shared search code


# ----- the 8 symmetries of the 3x3 board (rotations + mirror) -----
def _cell_perms():
    base = np.arange(9).reshape(3, 3)
    perms = []
    for k in range(4):
        for flip in (False, True):
            m = np.rot90(base, k)
            if flip:
                m = m[:, ::-1]
            perms.append(m.ravel())          # new square j holds old square perm[j]
    return perms


CELL_PERMS = _cell_perms()


def _sym_tables():
    feat, act = [], []
    for perm in CELL_PERMS:
        inv = np.argsort(perm)               # old square -> new square
        f = np.arange(N_INPUT)
        for j in range(9):
            f[j * 12:(j + 1) * 12] = np.arange(perm[j] * 12, perm[j] * 12 + 12)
        a = np.zeros(N_ACTIONS, np.int64)    # new action index -> old action index
        for na in range(N_ACTIONS):
            if na < 27:
                s, j = divmod(na, 9)
                a[na] = s * 9 + perm[j]
            else:
                fj, tj = divmod(na - 27, 9)
                a[na] = 27 + perm[fj] * 9 + perm[tj]
        feat.append(f); act.append(a)
    return feat, act


SYM_FEAT, SYM_ACT = _sym_tables()

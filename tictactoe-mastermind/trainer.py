"""
TicTacToe Mastermind — teaches a network to play Double Layer Tic-Tac-Toe by self-play.
One network learns BOTH modes (Classic and Alive).

Each iteration:
  1. SELF-PLAY  the best network plays itself (several processes), tree search picks moves
  2. TRAIN      learn the moves the search liked and who won
  3. ARENA      new network vs best; >= 55% -> new best, saved to Bots/ for the web page
  4. EXAM       Classic positions with a known perfect answer: how often is the bot right?

Ctrl+C stops after the current iteration; run again to continue.
    python3 trainer.py --help
"""
import argparse
import json
import multiprocessing as mp
import os
import pickle
import signal
import sys
import time

import numpy as np
import torch
import torch.nn.functional as F

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from ttt_engine import TTT, N_INPUT, N_ACTIONS, SYM_FEAT, SYM_ACT  # noqa: E402
from mcts import Node, Evaluator, run_searches  # noqa: E402
from model import TTTNet, export_bot  # noqa: E402
import solver  # noqa: E402

CKPT = os.path.join(HERE, "checkpoints")
DATA = os.path.join(HERE, "data")
BOTS = os.path.join(HERE, "Bots")
MAX_PLIES = 60          # Alive games that last this long count as a draw while training


def get_args(argv=None):
    a = argparse.ArgumentParser(description="Train a Double Layer Tic-Tac-Toe bot by self-play.")
    a.add_argument("--modes", default="alive,classic", help="alive,classic (both by default)")
    a.add_argument("--alive-share", type=float, default=0.7, help="share of self-play games in Alive mode")
    a.add_argument("--games", type=int, default=200, help="self-play games per iteration")
    a.add_argument("--workers", type=int, default=4, help="self-play processes")
    a.add_argument("--parallel", type=int, default=16, help="games each process plays at once")
    a.add_argument("--sims", type=int, default=160, help="search steps per move")
    a.add_argument("--blocks", type=int, default=4, help="(new net only)")
    a.add_argument("--width", type=int, default=128, help="(new net only)")
    a.add_argument("--batch", type=int, default=256)
    a.add_argument("--lr", type=float, default=1e-3)
    a.add_argument("--replay", type=int, default=150_000, help="positions kept for training")
    a.add_argument("--train-ratio", type=float, default=4.0)
    a.add_argument("--arena-games", type=int, default=60, help="0 = always accept")
    a.add_argument("--arena-sims", type=int, default=64)
    a.add_argument("--accept", type=float, default=0.55)
    a.add_argument("--milestone", type=int, default=10, help="keep a permanent bot about every N iterations")
    a.add_argument("--exam", type=int, default=300, help="Classic exam positions (0 = no exam)")
    a.add_argument("--iterations", type=int, default=0, help="0 = run until Ctrl+C")
    a.add_argument("--device", default="cpu", help="cpu is fastest for this small net")
    a.add_argument("--seed", type=int, default=0)
    return a.parse_args(argv)


# ======================================================================
# Self-play
# ======================================================================
def self_play_worker(job):
    torch.set_num_threads(1)
    cfg = job["cfg"]
    rng = np.random.default_rng(job["seed"])
    net = TTTNet(job["blocks"], job["width"])
    net.load_state_dict(job["weights"])
    net.eval()
    ev = Evaluator(net, torch.device("cpu"))
    samples, results = [], []
    todo, live = job["games"], []

    def new_game():
        alive = (rng.random() < cfg["alive_share"]) if len(cfg["modes"]) == 2 else cfg["modes"][0] == "alive"
        return [Node(TTT(alive=alive, starter=int(rng.integers(1, 3)), max_plies=MAX_PLIES)), []]

    while todo > 0 or live:
        while len(live) < cfg["parallel"] and todo > 0:
            live.append(new_game()); todo -= 1
        noise = [(min(1.0, 3.0 / max(len(r.game.legal_actions()), 1)), 0.25) for r, _ in live]
        run_searches([r for r, _ in live], [cfg["sims"]] * len(live), [ev] * len(live), noise=noise, rng=rng)
        still = []
        for root, rec in live:
            g = root.game
            pi = np.zeros(N_ACTIONS, np.float32)
            pi[root.moves] = root.N / root.N.sum()
            rec.append((g.features(), pi, g.turn))
            p = root.N / root.N.sum()
            k = int(rng.choice(len(p), p=p)) if g.plies < 4 else int(np.argmax(root.N))
            kid = root.kids[k]
            if kid is None:
                ng = g.copy(); ng.play(root.moves[k]); kid = Node(ng)
            if kid.game.winner:
                w = kid.game.winner
                for x, pi_, mover in rec:
                    z = 0.0 if w == 3 else (1.0 if w == mover else -1.0)
                    samples.append((x, pi_, np.float32(z)))
                results.append((g.alive, w, kid.game.plies))
            else:
                still.append([kid, rec])
        live = still
    return samples, results


def self_play(net, args, it, pool):
    cfg = dict(modes=args.modes, alive_share=args.alive_share, parallel=args.parallel, sims=args.sims)
    weights = {k: v.detach().cpu() for k, v in net.state_dict().items()}
    per = [args.games // args.workers + (1 if i < args.games % args.workers else 0) for i in range(args.workers)]
    jobs = [dict(cfg=cfg, games=n, seed=args.seed * 100003 + it * 1009 + i, weights=weights,
                 blocks=net.blocks, width=net.width) for i, n in enumerate(per) if n > 0]
    outs = pool.map(self_play_worker, jobs) if pool else [self_play_worker(j) for j in jobs]
    samples, results = [], []
    for s, r in outs:
        samples += s; results += r
    return samples, results


# ======================================================================
# Replay memory
# ======================================================================
class Replay:
    def __init__(self, cap):
        self.cap = cap
        self.x = np.zeros((0, N_INPUT), np.float16)
        self.p = np.zeros((0, N_ACTIONS), np.float16)
        self.z = np.zeros(0, np.float32)

    def add(self, samples):
        if not samples:
            return
        self.x = np.concatenate([self.x, np.stack([s[0] for s in samples]).astype(np.float16)])[-self.cap:]
        self.p = np.concatenate([self.p, np.stack([s[1] for s in samples]).astype(np.float16)])[-self.cap:]
        self.z = np.concatenate([self.z, np.array([s[2] for s in samples], np.float32)])[-self.cap:]

    def __len__(self):
        return len(self.z)

    def batches(self, steps, bs, rng):
        for _ in range(steps):
            idx = rng.integers(0, len(self.z), size=bs)
            s = int(rng.integers(8))                      # random rotation / mirror of the board
            x = self.x[idx].astype(np.float32)[:, SYM_FEAT[s]]
            p = self.p[idx].astype(np.float32)[:, SYM_ACT[s]]
            yield x, p, self.z[idx]

    def save(self, path):
        np.savez(path + ".tmp.npz", x=self.x, p=self.p, z=self.z)
        os.replace(path + ".tmp.npz", path)

    def load(self, path):
        if os.path.exists(path):
            d = np.load(path)
            self.x, self.p, self.z = d["x"], d["p"], d["z"]


def train(net, opt, replay, steps, args, rng):
    net.train()
    tot = np.zeros(3)
    for x, p, z in replay.batches(steps, args.batch, rng):
        x, p, z = torch.from_numpy(x), torch.from_numpy(p), torch.from_numpy(z)
        logits, v, _ = net(x)
        logits = logits.masked_fill(_illegal_mask(x), -1e4)
        lp = -(p * F.log_softmax(logits, 1)).sum(1).mean()
        lv = F.mse_loss(v, z)
        loss = lp + lv
        opt.zero_grad(set_to_none=True)
        loss.backward()
        opt.step()
        tot += [loss.item(), lp.item(), lv.item()]
    net.eval()
    return tot / max(steps, 1)


def _illegal_mask(x):
    """True where a move is NOT legal, worked out from the input numbers (batched)."""
    B = x.shape[0]
    cell = x[:, :108].reshape(B, 9, 12)
    top = cell[:, :, 6:12]                                    # my top 1..3, their top 1..3
    top_size = (top[:, :, 0] + top[:, :, 3]) * 1 + (top[:, :, 1] + top[:, :, 4]) * 2 + (top[:, :, 2] + top[:, :, 5]) * 3
    my_res = x[:, 108:111] * 2
    alive = x[:, 114] > 0.5
    legal = torch.zeros(B, N_ACTIONS, dtype=torch.bool)
    for s in (1, 2, 3):
        fits = top_size < s                                    # (B, 9)
        legal[:, (s - 1) * 9:(s - 1) * 9 + 9] = fits & (my_res[:, s - 1:s] > 0.5)
    my_top = top[:, :, 0:3].sum(2) > 0.5                       # (B, 9) my cup on top
    for f in range(9):
        fits_to = top_size < top_size[:, f:f + 1]              # strictly bigger than target top
        ok = fits_to & my_top[:, f:f + 1] & alive[:, None]
        ok[:, f] = False
        legal[:, 27 + f * 9:27 + f * 9 + 9] = ok
    return ~legal


# ======================================================================
# Arena and exam
# ======================================================================
def arena(new, best, args, rng):
    e_new, e_best = Evaluator(new, torch.device("cpu")), Evaluator(best, torch.device("cpu"))
    live = []
    for i in range(args.arena_games):
        alive = args.modes[i % len(args.modes)] == "alive"
        new_is = 1 if (i // len(args.modes)) % 2 == 0 else 2
        live.append([Node(TTT(alive=alive, starter=1, max_plies=MAX_PLIES)), new_is])
    score = 0.0
    n = len(live)
    while live:
        evs = [e_new if r.game.turn == ni else e_best for r, ni in live]
        run_searches([r for r, _ in live], [args.arena_sims] * len(live), evs)
        still = []
        for root, ni in live:
            g = root.game
            p = root.N / root.N.sum()
            k = int(rng.choice(len(p), p=p)) if g.plies < 2 else int(np.argmax(root.N))
            ng = g.copy(); ng.play(root.moves[k])
            if ng.winner:
                score += 0.5 if ng.winner == 3 else (1.0 if ng.winner == ni else 0.0)
            else:
                still.append([Node(ng), ni])
        live = still
    return score / max(n, 1)


@torch.no_grad()
def exam(net, tests):
    """Share of Classic positions where the network's favourite move keeps the best result."""
    if not tests:
        return float("nan")
    x = torch.from_numpy(np.stack([g.features() for g, _ in tests]))
    logits, _, _ = net(x)
    right = 0
    for (g, av), lg in zip(tests, logits.numpy()):
        moves = list(av)
        pick = moves[int(np.argmax(lg[moves]))]
        right += av[pick] == max(av.values())
    return right / len(tests)


def load_exam(n):
    if n <= 0:
        return []
    path = os.path.join(DATA, f"classic_exam_{n}.pkl")
    if os.path.exists(path):
        with open(path, "rb") as f:
            return pickle.load(f)
    print(f"  preparing the Classic exam ({n} positions solved exactly, once only)...")
    tests = solver.make_test_set(n)
    with open(path, "wb") as f:
        pickle.dump(tests, f)
    return tests


# ======================================================================
# Main loop
# ======================================================================
def save_bots(best, it, st, args):
    os.makedirs(BOTS, exist_ok=True)
    meta = {"iteration": it, "modes": args.modes, "created": time.strftime("%Y-%m-%d %H:%M")}
    export_bot(best, os.path.join(BOTS, "ttt_latest.js"), f"Latest (#{it})", it, args.modes)
    bots = st.setdefault("bots", [])
    bots[:] = [b for b in bots if b["file"] != "ttt_latest.js"]
    bots.append(dict(meta, file="ttt_latest.js", name=f"Latest (#{it})"))
    last = max([b["iteration"] for b in bots if b["file"] != "ttt_latest.js"] or [-10 ** 9])
    saved = ["ttt_latest.js"]
    if it - last >= args.milestone:
        fn = f"ttt_it{it:03d}.js"
        export_bot(best, os.path.join(BOTS, fn), f"Mastermind #{it}", it, args.modes)
        bots.append(dict(meta, file=fn, name=f"Mastermind #{it}"))
        saved.append(fn)
    bots.sort(key=lambda b: (b["file"] == "ttt_latest.js", b["iteration"]))
    with open(os.path.join(BOTS, "index.js"), "w") as fh:
        fh.write("registerTTTBotIndex(" + json.dumps(bots, indent=1) + ");\n")
    return saved


def main(argv=None):
    args = get_args(argv)
    args.modes = [m.strip() for m in args.modes.split(",") if m.strip()]
    if not args.modes or any(m not in ("alive", "classic") for m in args.modes):
        sys.exit("--modes must be alive, classic or alive,classic")
    for d in (CKPT, DATA, BOTS):
        os.makedirs(d, exist_ok=True)
    rng = np.random.default_rng(args.seed + int(time.time()))
    torch.manual_seed(args.seed)

    st_path = os.path.join(CKPT, "state.json")
    st = json.load(open(st_path)) if os.path.exists(st_path) else {"iteration": 0, "best_iteration": 0}
    best_path, cur_path = os.path.join(CKPT, "best.pt"), os.path.join(CKPT, "current.pt")
    if os.path.exists(best_path):
        ck = torch.load(best_path, map_location="cpu")
        blocks, width = ck["blocks"], ck["width"]
    else:
        blocks, width = args.blocks, args.width
    net, best = TTTNet(blocks, width), TTTNet(blocks, width)
    opt = torch.optim.AdamW(net.parameters(), lr=args.lr, weight_decay=1e-4)
    if os.path.exists(best_path):
        best.load_state_dict(ck["model"])
        src = torch.load(cur_path, map_location="cpu") if os.path.exists(cur_path) else ck
        net.load_state_dict(src["model"])
        if "opt" in src:
            try:
                opt.load_state_dict(src["opt"])
            except Exception:
                pass
    else:
        best.load_state_dict(net.state_dict())
    net.eval(); best.eval()
    for g in opt.param_groups:
        g["lr"] = args.lr
    replay = Replay(args.replay)
    replay.load(os.path.join(DATA, "replay.npz"))
    tests = load_exam(args.exam)

    print(f"TicTacToe Mastermind | net {blocks} blocks x {width} | modes {args.modes}")
    print(f"  starting at iteration {st['iteration'] + 1}, best = iteration {st['best_iteration']}, "
          f"{len(replay)} positions in memory | Classic exam now: {exam(best, tests):.0%} | Ctrl+C to stop (safe)\n")

    stop = {"now": False}

    def on_sigint(sig, frm):
        if stop["now"]:
            raise KeyboardInterrupt
        stop["now"] = True
        print("\n  Ctrl+C: finishing this iteration, then saving and stopping (press again to quit at once)")
    signal.signal(signal.SIGINT, on_sigint)

    pool = mp.get_context("spawn").Pool(args.workers, initializer=signal.signal,
                                        initargs=(signal.SIGINT, signal.SIG_IGN)) if args.workers > 1 else None
    log_path = os.path.join(HERE, "training_log.csv")
    if not os.path.exists(log_path):
        open(log_path, "w").write("iteration,time,games,alive_games,avg_moves,p1_wins,draws,positions,"
                                  "loss,move_loss,win_loss,arena_score,accepted,classic_exam,seconds\n")
    done = 0
    try:
        while not stop["now"]:
            it = st["iteration"] + 1
            t0 = time.time()
            samples, results = self_play(best, args, it, pool)
            replay.add(samples)
            alive_n = sum(r[0] for r in results)
            lens = [r[2] for r in results]
            draws = sum(r[1] == 3 for r in results)
            print(f"[it {it}] self-play {len(results)} games ({alive_n} Alive) in {time.time() - t0:.0f}s | "
                  f"avg {np.mean(lens):.1f} moves | draws {draws} | +{len(samples)} positions ({len(replay)} kept)")
            steps = max(1, int(len(samples) * args.train_ratio / args.batch))
            t1 = time.time()
            losses = train(net, opt, replay, steps, args, rng)
            print(f"         trained {steps} steps in {time.time() - t1:.0f}s | loss {losses[0]:.3f} "
                  f"(move {losses[1]:.3f}, win {losses[2]:.3f})")
            accepted, sc = True, float("nan")
            if args.arena_games > 0:
                t2 = time.time()
                sc = arena(net, best, args, rng)
                accepted = sc >= args.accept
                print(f"         arena: new net scored {sc:.0%} vs best in {time.time() - t2:.0f}s -> "
                      f"{'NEW BEST' if accepted else 'kept old best'}")
            if accepted:
                best.load_state_dict(net.state_dict())
                st["best_iteration"] = it
                torch.save({"model": best.state_dict(), "blocks": blocks, "width": width}, best_path)
                saved = save_bots(best, it, st, args)
                print("         saved bot " + ", ".join("Bots/" + f for f in saved))
            ex = exam(best, tests)
            if tests:
                print(f"         Classic exam (best net, no search): {ex:.0%} perfect moves")
            torch.save({"model": net.state_dict(), "opt": opt.state_dict(), "blocks": blocks, "width": width}, cur_path)
            replay.save(os.path.join(DATA, "replay.npz"))
            st["iteration"] = it
            json.dump(st, open(st_path, "w"))
            with open(log_path, "a") as f:
                f.write(f"{it},{time.strftime('%Y-%m-%d %H:%M')},{len(results)},{alive_n},{np.mean(lens):.1f},"
                        f"{sum(r[1] == 1 for r in results)},{draws},{len(samples)},{losses[0]:.4f},{losses[1]:.4f},"
                        f"{losses[2]:.4f},{sc:.3f},{int(accepted)},{ex:.3f},{time.time() - t0:.0f}\n")
            print(f"         iteration time {time.time() - t0:.0f}s\n")
            done += 1
            if args.iterations and done >= args.iterations:
                break
    finally:
        if pool:
            pool.terminate()
    print("Stopped. Run again to continue from iteration", st["iteration"] + 1)


if __name__ == "__main__":
    main()

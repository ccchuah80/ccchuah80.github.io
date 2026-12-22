"""
DotzMastermind — teaches a neural network to play Dotz by playing against itself.

Each iteration:
  1. SELF-PLAY  the current best network plays many games against itself (spread over
                several processes), using tree search to pick good moves.
  2. TRAIN      the network learns from those games: which moves the search liked,
                who won, and who ended up owning each point.
  3. ARENA      the new network plays the old best. If it wins >= 55% it becomes the
                new best and is saved as a bot in Bots/ for dotz.html.

Stop any time with Ctrl+C; run it again to carry on from the last finished iteration.

    python3 trainer.py                 # train with the default settings
    python3 trainer.py --help          # all options
"""
import argparse
import json
import multiprocessing as mp
import os
import shutil
import signal
import sys
import time

import numpy as np
import torch
import torch.nn.functional as F

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from dotz_engine import Dotz, N_PLANES  # noqa: E402
from mcts import Node, Evaluator, run_searches  # noqa: E402
from model import DotzNet, pick_device, export_json  # noqa: E402

CKPT = os.path.join(HERE, "checkpoints")
DATA = os.path.join(HERE, "data")
BOTS = os.path.join(HERE, "Bots")


def get_args(argv=None):
    a = argparse.ArgumentParser(description="Train a Dotz bot by self-play.")
    a.add_argument("--sizes", default="10,14", help="board sizes to train on, e.g. 10,14")
    a.add_argument("--games", type=int, default=96, help="self-play games per iteration")
    a.add_argument("--workers", type=int, default=4, help="self-play processes (M1 Pro: 4)")
    a.add_argument("--parallel", type=int, default=12, help="games each process plays at once")
    a.add_argument("--sims", type=int, default=200, help="search steps on 'full' moves (these are learned from)")
    a.add_argument("--fast-sims", type=int, default=40, help="search steps on quick moves (not learned from)")
    a.add_argument("--full-frac", type=float, default=0.25, help="share of moves that get a full search")
    a.add_argument("--blocks", type=int, default=6, help="residual blocks (only used for a brand-new net)")
    a.add_argument("--channels", type=int, default=64, help="channels (only used for a brand-new net)")
    a.add_argument("--batch", type=int, default=256)
    a.add_argument("--lr", type=float, default=1e-3)
    a.add_argument("--replay", type=int, default=200_000, help="positions kept for training")
    a.add_argument("--train-ratio", type=float, default=4.0, help="times each new position is trained on")
    a.add_argument("--arena-games", type=int, default=40, help="0 = always accept the new net")
    a.add_argument("--arena-sims", type=int, default=64)
    a.add_argument("--accept", type=float, default=0.55, help="arena score needed to become best")
    a.add_argument("--milestone", type=int, default=10, help="keep a permanent bot about every N iterations")
    a.add_argument("--iterations", type=int, default=0, help="stop after this many (0 = run until Ctrl+C)")
    a.add_argument("--device", default="auto", help="training device: auto / mps / cpu / cuda")
    a.add_argument("--play-device", default="auto", help="self-play device: auto / mps / cpu (try cpu if mps is slow)")
    a.add_argument("--seed", type=int, default=0)
    return a.parse_args(argv)


# ======================================================================
# Self-play
# ======================================================================
def ownership_from(game):
    """Final owner of every point: 1 = P1, 2 = P2, 0 = nobody."""
    o, cp, lk = game.owner, game.captured, game.locked
    res = np.zeros_like(o)
    res[(o == 1) & (cp != 2)] = 1
    res[(o == 2) & (cp == 1)] = 1
    res[(o == 0) & (lk == 1)] = 1
    res[(o == 2) & (cp != 1)] = 2
    res[(o == 1) & (cp == 2)] = 2
    res[(o == 0) & (lk == 2)] = 2
    return res


def pack_planes(x):
    """8 yes/no planes -> 1 byte per point, plus the 2 score numbers (saves ~15x memory)."""
    return np.packbits(x[:8] > 0.5, axis=0)[0], np.float16(x[8, 0, 0]), np.float16(x[9, 0, 0])


def unpack_planes(bits, s1, s2):
    """(B,R,C) bytes + (B,) scores -> (B, N_PLANES, R, C) float32."""
    b = np.unpackbits(bits[:, None], axis=1)[:, :8].astype(np.float32)
    B, _, R, C = b.shape
    x = np.empty((B, N_PLANES, R, C), np.float32)
    x[:, :8] = b
    x[:, 8] = s1.astype(np.float32)[:, None, None]
    x[:, 9] = s2.astype(np.float32)[:, None, None]
    return x


def self_play_worker(job):
    """Plays `job['games']` games and returns training samples. Runs in its own process."""
    torch.set_num_threads(1)
    cfg = job["cfg"]
    rng = np.random.default_rng(job["seed"])
    device = pick_device(cfg["device"])
    net = DotzNet(job["blocks"], job["channels"])
    net.load_state_dict(job["weights"])
    net.to(device).eval()
    ev = Evaluator(net, device)
    sizes = cfg["sizes"]

    samples = []          # (planes uint8-ish, policy, mover, game_id)
    results = []          # per game: (size, winner, length)
    todo, gid = job["games"], 0
    live = []             # [game_id, root Node, records]

    def new_game():
        nonlocal gid
        n = sizes[rng.integers(len(sizes))]
        g = Dotz(n, n, starter=int(rng.integers(1, 3)), cross=True)
        gid += 1
        return [gid, Node(g), []]

    while todo > 0 or live:
        while len(live) < cfg["parallel"] and todo > 0:
            live.append(new_game()); todo -= 1
        full = [rng.random() < cfg["full_frac"] for _ in live]
        sims = [cfg["sims"] if f else cfg["fast_sims"] for f in full]
        # Dirichlet noise only on full searches; alpha scaled to the number of legal moves
        noise = []
        for (gi, root, rec), f in zip(live, full):
            nm = int(root.game.legal_mask().sum())
            noise.append((min(1.0, 10.0 / max(nm, 1)), 0.25) if f else None)
        # the chosen child becomes next move's root, so its search work is reused
        run_searches([x[1] for x in live], sims, [ev] * len(live), noise=noise, rng=rng)

        still = []
        for (gi, root, rec), f in zip(live, full):
            g = root.game
            visits = root.N
            if f:
                pi = np.zeros(g.R * g.C, np.float32)
                pi[root.moves] = visits / visits.sum()
                rec.append((pack_planes(g.planes()), pi, g.turn))
            # move choice: sample early on (variety), then the most-visited move
            explore_moves = (g.R * g.C) // 12
            if g.moves < explore_moves + 4:
                p = visits / visits.sum()
                k = int(rng.choice(len(p), p=p))
            else:
                k = int(np.argmax(visits))
            kid = root.kids[k]
            if kid is None:
                ng = g.copy(); ng.play(root.moves[k]); kid = Node(ng)
            if kid.game.winner:
                fin = kid.game
                own = ownership_from(fin)
                for planes, pi, mover in rec:
                    z = 0.0 if fin.winner == 3 else (1.0 if fin.winner == mover else -1.0)
                    o = np.where(own == mover, 1, np.where(own == 0, 0, -1)).astype(np.int8)
                    samples.append((planes, pi, np.float32(z), o))
                results.append((fin.R, fin.winner, fin.moves))
            else:
                still.append([gi, kid, rec])
        live = still
    return samples, results


def self_play(net, args, iteration, pool):
    cfg = dict(sizes=args.sizes, parallel=args.parallel, sims=args.sims, fast_sims=args.fast_sims,
               full_frac=args.full_frac, device=args.play_device)
    weights = {k: v.detach().cpu() for k, v in net.state_dict().items()}
    per = [args.games // args.workers + (1 if i < args.games % args.workers else 0) for i in range(args.workers)]
    jobs = [dict(cfg=cfg, games=n, seed=args.seed * 100003 + iteration * 1009 + i, weights=weights,
                 blocks=net.blocks, channels=net.channels) for i, n in enumerate(per) if n > 0]
    samples, results = [], []
    if pool is None:
        outs = [self_play_worker(j) for j in jobs]
    else:
        outs = pool.map(self_play_worker, jobs)
    for s, r in outs:
        samples += s; results += r
    return samples, results


# ======================================================================
# Replay buffer (kept on disk so training can resume)
# ======================================================================
class Replay:
    def __init__(self, cap):
        self.cap = cap
        self.by_size = {}      # n -> dict of arrays

    def add(self, samples):
        groups = {}
        for s in samples:
            groups.setdefault(s[0][0].shape[1], []).append(s)
        for n, ss in groups.items():
            new = dict(x=np.stack([s[0][0] for s in ss]),
                       s1=np.array([s[0][1] for s in ss], np.float16), s2=np.array([s[0][2] for s in ss], np.float16),
                       p=np.stack([s[1] for s in ss]).astype(np.float16),
                       z=np.array([s[2] for s in ss], np.float32), o=np.stack([s[3] for s in ss]))
            old = self.by_size.get(n)
            if old is not None:
                new = {k: np.concatenate([old[k], new[k]]) for k in new}
            self.by_size[n] = new
        total = len(self)
        if total > self.cap:                       # drop the oldest, proportionally per size
            keep = self.cap / total
            for n, d in self.by_size.items():
                m = len(d["z"]); k = int(m * keep)
                self.by_size[n] = {key: v[m - k:] for key, v in d.items()}

    def __len__(self):
        return sum(len(d["z"]) for d in self.by_size.values())

    def batches(self, steps, bs, rng):
        sizes = list(self.by_size)
        weights = np.array([len(self.by_size[n]["z"]) for n in sizes], float)
        weights /= weights.sum()
        for _ in range(steps):
            n = sizes[rng.choice(len(sizes), p=weights)]
            d = self.by_size[n]
            idx = rng.integers(0, len(d["z"]), size=bs)
            x = unpack_planes(d["x"][idx], d["s1"][idx], d["s2"][idx])
            p, z, o = d["p"][idx].astype(np.float32), d["z"][idx], d["o"][idx]
            # random rotation / mirror (the rules are the same in all 8 directions)
            k, flip = int(rng.integers(4)), bool(rng.integers(2))
            p = p.reshape(bs, n, n)
            x, p, o = np.rot90(x, k, (2, 3)), np.rot90(p, k, (1, 2)), np.rot90(o, k, (1, 2))
            if flip:
                x, p, o = x[..., ::-1], p[..., ::-1], o[..., ::-1]
            yield (np.ascontiguousarray(x), np.ascontiguousarray(p).reshape(bs, -1), z,
                   np.ascontiguousarray(o).astype(np.float32))

    def save(self, path):
        flat = {f"{k}_{n}": v for n, d in self.by_size.items() for k, v in d.items()}
        np.savez(path + ".tmp.npz", **flat)
        os.replace(path + ".tmp.npz", path)

    def load(self, path):
        if not os.path.exists(path):
            return
        z = np.load(path)
        for key in z.files:
            k, n = key.split("_")
            self.by_size.setdefault(int(n), {})[k] = z[key]


# ======================================================================
# Training
# ======================================================================
def train(net, opt, replay, steps, args, device, rng):
    net.train()
    tot = np.zeros(4)
    for x, p, z, o in replay.batches(steps, args.batch, rng):
        x = torch.from_numpy(x).to(device)
        p = torch.from_numpy(p).to(device)
        z = torch.from_numpy(z).to(device)
        o = torch.from_numpy(o).to(device)
        logits, v, own = net(x)
        legal = x[:, 6].flatten(1) > 0.5
        logits = logits.masked_fill(~legal, -1e4)
        lp = -(p * F.log_softmax(logits, 1)).sum(1).mean()
        lv = F.mse_loss(v, z)
        lo = F.mse_loss(own, o)
        loss = lp + lv + 0.15 * lo
        opt.zero_grad(set_to_none=True)
        loss.backward()
        opt.step()
        tot += [loss.item(), lp.item(), lv.item(), lo.item()]
    net.eval()
    return tot / max(steps, 1)


# ======================================================================
# Arena: new net vs best net
# ======================================================================
def arena(new, best, args, device, rng):
    """Returns the new net's score (win = 1, draw = 0.5) over args.arena_games games."""
    e_new, e_best = Evaluator(new, device), Evaluator(best, device)
    games = []
    for i in range(args.arena_games):
        n = args.sizes[i % len(args.sizes)]
        new_is = 1 if (i // len(args.sizes)) % 2 == 0 else 2      # new net plays P1 in half the games
        games.append([Node(Dotz(n, n, starter=1, cross=True)), new_is])
    score, finished = 0.0, 0
    live = games
    while live:
        roots = [g[0] for g in live]
        evs = [e_new if r.game.turn == ni else e_best for r, ni in live]
        run_searches(roots, [args.arena_sims] * len(live), evs)
        still = []
        for root, ni in live:
            g = root.game
            p = root.N / root.N.sum()
            k = int(rng.choice(len(p), p=p)) if g.moves < 6 else int(np.argmax(root.N))
            ng = g.copy(); ng.play(root.moves[k])
            if ng.winner:
                finished += 1
                score += 0.5 if ng.winner == 3 else (1.0 if ng.winner == ni else 0.0)
            else:
                still.append([Node(ng), ni])
        live = still
    return score / max(finished, 1)


# ======================================================================
# Main loop
# ======================================================================
def save_bots(best, it, st, args):
    """Bots/dotz_latest.js = newest best net; Bots/dotz_itNNN.js = a milestone kept for good.
    Bots/index.js lists them for the bot picker in dotz.html."""
    os.makedirs(BOTS, exist_ok=True)
    meta = {"iteration": it, "trainedSizes": args.sizes, "created": time.strftime("%Y-%m-%d %H:%M")}
    export_json(best, os.path.join(BOTS, "dotz_latest.js"), f"Latest (#{it})", it, args.sizes)
    bots = st.setdefault("bots", [])
    bots[:] = [b for b in bots if b["file"] != "dotz_latest.js"]
    bots.append(dict(meta, file="dotz_latest.js", name=f"Latest (#{it})"))
    last_ms = max([b["iteration"] for b in bots if b["file"] != "dotz_latest.js"] or [-10**9])
    saved = ["dotz_latest.js"]
    if it - last_ms >= args.milestone:
        fn = f"dotz_it{it:03d}.js"
        export_json(best, os.path.join(BOTS, fn), f"Mastermind #{it}", it, args.sizes)
        bots.append(dict(meta, file=fn, name=f"Mastermind #{it}"))
        saved.append(fn)
    bots.sort(key=lambda b: (b["file"] == "dotz_latest.js", b["iteration"]))
    with open(os.path.join(BOTS, "index.js"), "w") as fh:
        fh.write("registerDotzBotIndex(" + json.dumps(bots, indent=1) + ");\n")
    return saved


def main(argv=None):
    args = get_args(argv)
    args.sizes = [int(s) for s in str(args.sizes).split(",") if s.strip()]
    for n in args.sizes:
        if n < 6 or n > 30 or n % 2:
            sys.exit(f"Board size {n} is not allowed in Dotz (even numbers 6-30).")
    for d in (CKPT, DATA, BOTS):
        os.makedirs(d, exist_ok=True)
    device = pick_device(args.device)
    rng = np.random.default_rng(args.seed + int(time.time()))
    torch.manual_seed(args.seed)

    # ----- load or create -----
    state_path = os.path.join(CKPT, "state.json")
    st = {"iteration": 0, "best_iteration": 0}
    if os.path.exists(state_path):
        st = json.load(open(state_path))
    best_path, cur_path = os.path.join(CKPT, "best.pt"), os.path.join(CKPT, "current.pt")
    if os.path.exists(best_path):
        ck = torch.load(best_path, map_location="cpu")
        blocks, channels = ck["blocks"], ck["channels"]
    else:
        blocks, channels = args.blocks, args.channels
    net = DotzNet(blocks, channels)
    best = DotzNet(blocks, channels)
    opt = torch.optim.AdamW(net.parameters(), lr=args.lr, weight_decay=1e-4)
    if os.path.exists(best_path):
        best.load_state_dict(torch.load(best_path, map_location="cpu")["model"])
        src = torch.load(cur_path, map_location="cpu") if os.path.exists(cur_path) else torch.load(best_path, map_location="cpu")
        net.load_state_dict(src["model"])
        if "opt" in src:
            try:
                opt.load_state_dict(src["opt"])
            except Exception:
                pass
    else:
        best.load_state_dict(net.state_dict())
    net.to(device).eval(); best.to(device).eval()
    for g in opt.param_groups:
        g["lr"] = args.lr

    replay = Replay(args.replay)
    replay.load(os.path.join(DATA, "replay.npz"))

    print(f"DotzMastermind | device {device} | net {blocks} blocks x {channels} ch | sizes {args.sizes}")
    print(f"  starting at iteration {st['iteration'] + 1}, best = iteration {st['best_iteration']}, "
          f"{len(replay)} positions in memory | Ctrl+C to stop (safe)\n")

    stop = {"now": False}

    def on_sigint(sig, frm):
        if stop["now"]:
            raise KeyboardInterrupt
        stop["now"] = True
        print("\n  Ctrl+C: finishing this iteration, then saving and stopping (press again to quit at once)")
    signal.signal(signal.SIGINT, on_sigint)

    ctx = mp.get_context("spawn")
    pool = ctx.Pool(args.workers, initializer=signal.signal, initargs=(signal.SIGINT, signal.SIG_IGN)) \
        if args.workers > 1 else None
    log_path = os.path.join(HERE, "training_log.csv")
    if not os.path.exists(log_path):
        open(log_path, "w").write("iteration,time,games,avg_moves,p1_win,draws,positions,loss,policy_loss,"
                                  "value_loss,own_loss,arena_score,accepted,seconds\n")
    done_now = 0
    try:
        while not stop["now"]:
            it = st["iteration"] + 1
            t0 = time.time()
            # 1. self-play with the best net
            samples, results = self_play(best, args, it, pool)
            t_play = time.time() - t0
            replay.add(samples)
            lens = [r[2] for r in results]
            p1 = sum(r[1] == 1 for r in results) / max(len(results), 1)
            draws = sum(r[1] == 3 for r in results)
            print(f"[it {it}] self-play {len(results)} games in {t_play:.0f}s | avg {np.mean(lens):.0f} moves | "
                  f"P1 wins {p1:.0%} | +{len(samples)} positions ({len(replay)} kept)")
            # 2. train
            steps = max(1, int(len(samples) * args.train_ratio / args.batch))
            t1 = time.time()
            losses = train(net, opt, replay, steps, args, device, rng)
            print(f"         trained {steps} steps in {time.time() - t1:.0f}s | loss {losses[0]:.3f} "
                  f"(move {losses[1]:.3f}, win {losses[2]:.3f}, territory {losses[3]:.3f})")
            # 3. arena
            accepted, sc = True, float("nan")
            if args.arena_games > 0:
                t2 = time.time()
                sc = arena(net, best, args, device, rng)
                accepted = sc >= args.accept
                print(f"         arena: new net scored {sc:.0%} vs best in {time.time() - t2:.0f}s -> "
                      f"{'NEW BEST' if accepted else 'kept old best'}")
            if accepted:
                best.load_state_dict(net.state_dict())
                st["best_iteration"] = it
                torch.save({"model": best.state_dict(), "blocks": blocks, "channels": channels}, best_path)
                saved = save_bots(best, it, st, args)
                print("         saved bot " + ", ".join("Bots/" + f for f in saved))
            # 4. save everything for resume
            torch.save({"model": net.state_dict(), "opt": opt.state_dict(), "blocks": blocks, "channels": channels},
                       cur_path)
            replay.save(os.path.join(DATA, "replay.npz"))
            st["iteration"] = it
            json.dump(st, open(state_path, "w"))
            with open(log_path, "a") as f:
                f.write(f"{it},{time.strftime('%Y-%m-%d %H:%M')},{len(results)},{np.mean(lens):.1f},{p1:.3f},{draws},"
                        f"{len(samples)},{losses[0]:.4f},{losses[1]:.4f},{losses[2]:.4f},{losses[3]:.4f},"
                        f"{sc:.3f},{int(accepted)},{time.time() - t0:.0f}\n")
            print(f"         iteration time {time.time() - t0:.0f}s\n")
            done_now += 1
            if args.iterations and done_now >= args.iterations:
                break
    finally:
        if pool is not None:
            pool.terminate()
    print("Stopped. Run again to continue from iteration", st["iteration"] + 1)


if __name__ == "__main__":
    main()

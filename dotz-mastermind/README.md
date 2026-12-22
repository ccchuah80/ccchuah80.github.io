# Dotz Mastermind

Teaches a neural network to play **Dotz** (`../dotz.html`) by playing against itself
(AlphaZero-style: tree search + a policy/value network). The trained bots appear in
Dotz under **New Game → Opponent → 🤖 vs Bot**.

## Train (MacBook, M1 Pro)

Double-click **`train.command`**. The first run installs PyTorch, NumPy and SciPy
into a private `.venv` folder (a few minutes); after that, training starts.

- Every iteration prints: self-play games, training loss, and the **arena** result
  (new network vs the best so far — it must score 55% to replace it).
- **Ctrl+C** stops after the current iteration; double-click again to carry on.
- Each new best is saved as `Bots/dotz_latest.js`, and about every 10 iterations a
  permanent copy `Bots/dotz_itNNN.js` is kept. `Bots/index.js` lists them for the page.
- `training_log.csv` keeps one line per iteration.

Default settings: 10×10 and 14×14 boards, 2×2 Cross opening, >50% win,
6 residual blocks × 64 channels. See all options:

    ./train.command --help

Useful ones:

| Option | What it does |
|---|---|
| `--sizes 10,14,18` | board sizes to train on (even, 6–30) |
| `--games 96` | self-play games per iteration |
| `--workers 4 --parallel 12` | processes × games each plays at once |
| `--sims 200` | search depth on moves the net learns from |
| `--play-device cpu` | self-play on the CPU instead of the graphics chip (try if it's faster) |
| `--iterations 5` | stop after 5 iterations |

## Files

| File | |
|---|---|
| `dotz_engine.py` | the Dotz rules in Python (checked against dotz.html) |
| `model.py` | the network + export to `Bots/*.js` |
| `mcts.py` | tree search, batched over many games |
| `trainer.py` | self-play → train → arena loop |
| `dotz-bot.js` | used by dotz.html: rules copy, TensorFlow.js network, tree search |
| `tests/` | `node tests/js_games.js ../dotz.html 3000 7 games.json` then `python3 tests/compare.py games.json` re-checks that the Python rules still match dotz.html |

`checkpoints/`, `data/` and `.venv/` stay on your Mac (they are in `.gitignore`);
only `Bots/` is needed on GitHub.

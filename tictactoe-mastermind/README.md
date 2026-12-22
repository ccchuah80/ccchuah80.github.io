# TicTacToe Mastermind

Teaches a neural network to play **Double Layer Tic-Tac-Toe**
(`../double-layer-tic-tac-toe.html`) by playing against itself (AlphaZero-style:
tree search + a policy/value network). One network plays **both Classic and Alive** mode.
The bots appear in the game under **New Game → Opponent → 🤖 vs Bot**.

## Train (MacBook)

Double-click **`train.command`**. The first run installs PyTorch and NumPy into a
private `.venv` folder; after that, training starts (or carries on from where it stopped).

Each iteration prints:
- **self-play** — games the best network played against itself
- **trained** — how much it learned (`move` and `win` loss should slowly go down)
- **arena** — new network vs the best so far; 55% or more makes it the new best
- **Classic exam** — 300 Classic positions whose perfect answer is known (solved by
  `solver.py`): the share where the bot's first choice keeps the best possible result.
  This is the clearest "is it getting better?" number. (Alive mode can't be solved,
  so the arena is the guide there.)

**Ctrl+C** stops after the current iteration. New bests are saved as
`Bots/ttt_latest.js`, plus a permanent `Bots/ttt_itNNN.js` about every 10 iterations.
`training_log.csv` keeps one line per iteration.

Options (`./train.command --help` for all):

| Option | What it does |
|---|---|
| `--modes alive,classic` | which modes to learn (both by default) |
| `--alive-share 0.7` | share of self-play games in Alive mode |
| `--games 200` | self-play games per iteration |
| `--sims 160` | search steps per move |
| `--workers 4` | self-play processes |
| `--iterations 50` | stop after 50 iterations |

The network is small (4 blocks × 128), so it trains on the CPU; no graphics chip needed.
Alive games that reach 60 moves count as a draw while training (the real game has no limit).

## Files

| File | |
|---|---|
| `ttt_engine.py` | the rules in Python (checked against the web page) |
| `solver.py` | exact solver for Classic positions (used for the exam) |
| `model.py` | the network + export to `Bots/*.js` |
| `mcts.py` | tree search, batched over many games |
| `trainer.py` | self-play → train → arena → exam loop |
| `ttt-bot.js` | used by the web page: rules copy, network, tree search (plain JS) |
| `tests/` | `node tests/js_games.js ../double-layer-tic-tac-toe.html 3000 7 games.json` then `python3 tests/compare.py games.json` re-checks the Python rules against the page |

`checkpoints/`, `data/` and `.venv/` stay on your Mac (in `.gitignore`); only `Bots/` is needed online.

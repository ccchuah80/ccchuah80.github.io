#!/bin/bash
# Double-click in Finder to start (or carry on) training the Double Layer Tic-Tac-Toe bot.
# Extra options can be added after the name in Terminal, e.g.  ./train.command --modes alive
cd "$(dirname "$0")"
if [ ! -d .venv ]; then
  echo "First run: setting up Python packages (a few minutes)..."
  python3 -m venv .venv || { echo "Python 3 is needed: install it from python.org, then try again."; read -r; exit 1; }
fi
source .venv/bin/activate
pip install -q --upgrade pip >/dev/null 2>&1
pip install -q -r requirements.txt || { echo "Package install failed (check the internet connection)."; read -r; exit 1; }
python3 trainer.py "$@"
echo
read -r -p "Press Enter to close this window"

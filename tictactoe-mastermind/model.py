"""
TTTNet — a small residual network for Double Layer Tic-Tac-Toe.

  input  : 116 numbers (cups in each stack, visible top cups, both trays, Alive flag, move count)
  policy : a score for each of the 108 possible moves
  value  : win chance for the player to move, -1 (loss) .. +1 (win)

It is small enough to run in plain JavaScript in the browser (no extra library).
"""
import base64
import json
import os
import time

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

from ttt_engine import N_INPUT, N_ACTIONS


class Block(nn.Module):
    def __init__(self, w):
        super().__init__()
        self.a = nn.Linear(w, w)
        self.b = nn.Linear(w, w)

    def forward(self, x):
        return F.relu(x + self.b(F.relu(self.a(x))))


class TTTNet(nn.Module):
    def __init__(self, blocks=4, width=128):
        super().__init__()
        self.blocks, self.width = blocks, width
        self.inp = nn.Linear(N_INPUT, width)
        self.tower = nn.ModuleList(Block(width) for _ in range(blocks))
        self.pol = nn.Linear(width, N_ACTIONS)
        self.v1 = nn.Linear(width, 64)
        self.v2 = nn.Linear(64, 1)

    def forward(self, x):
        h = F.relu(self.inp(x))
        for b in self.tower:
            h = b(h)
        v = torch.tanh(self.v2(F.relu(self.v1(h)))).squeeze(1)
        return self.pol(h), v, None


def _b64(t):
    return base64.b64encode(t.detach().float().cpu().numpy().astype(np.float16).tobytes()).decode("ascii")


def export_bot(net, path, name, iteration, modes):
    """Save as a <script> file for double-layer-tic-tac-toe.html: registerTTTBot({...})."""
    lin = [net.inp] + [l for b in net.tower for l in (b.a, b.b)] + [net.pol, net.v1, net.v2]
    doc = {
        "format": "ttt-net-1", "file": os.path.basename(path), "name": name, "iteration": iteration,
        "blocks": net.blocks, "width": net.width, "inputs": N_INPUT, "actions": N_ACTIONS,
        "modes": modes, "created": time.strftime("%Y-%m-%d %H:%M"), "dtype": "float16",
        "layers": [{"shape": list(l.weight.shape), "w": _b64(l.weight), "b": _b64(l.bias)} for l in lin],
    }
    with open(path, "w") as f:
        f.write("registerTTTBot(")
        json.dump(doc, f, separators=(",", ":"))
        f.write(");\n")

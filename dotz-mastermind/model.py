"""
DotzNet — a fully convolutional policy / value / ownership network.

No layer depends on the board size, so one network plays 6x6 up to 30x30.
  policy    : one score per intersection (where to play next)
  value     : win chance for the side to move, -1 (loss) .. +1 (win)
  ownership : for every point, who it will count for at the end (-1 enemy .. +1 me),
              an extra training signal that makes learning much faster
"""
import base64
import json
import time

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

from dotz_engine import N_PLANES


class ResBlock(nn.Module):
    def __init__(self, ch):
        super().__init__()
        self.c1 = nn.Conv2d(ch, ch, 3, padding=1, bias=False)
        self.b1 = nn.BatchNorm2d(ch)
        self.c2 = nn.Conv2d(ch, ch, 3, padding=1, bias=False)
        self.b2 = nn.BatchNorm2d(ch)

    def forward(self, x):
        y = F.relu(self.b1(self.c1(x)))
        y = self.b2(self.c2(y))
        return F.relu(x + y)


class DotzNet(nn.Module):
    def __init__(self, blocks=6, channels=64):
        super().__init__()
        self.blocks, self.channels = blocks, channels
        self.stem = nn.Conv2d(N_PLANES, channels, 3, padding=1, bias=False)
        self.stem_bn = nn.BatchNorm2d(channels)
        self.tower = nn.ModuleList(ResBlock(channels) for _ in range(blocks))
        self.pol = nn.Conv2d(channels, 1, 1)
        self.own = nn.Conv2d(channels, 1, 1)
        self.val_conv = nn.Conv2d(channels, 32, 1)
        self.val_fc1 = nn.Linear(64, 64)          # mean + max pooled (32 + 32)
        self.val_fc2 = nn.Linear(64, 1)

    def forward(self, x):
        h = F.relu(self.stem_bn(self.stem(x)))
        for b in self.tower:
            h = b(h)
        policy = self.pol(h).flatten(1)                      # (B, R*C) logits
        own = torch.tanh(self.own(h)).squeeze(1)             # (B, R, C)
        v = F.relu(self.val_conv(h))
        v = torch.cat([v.mean((2, 3)), v.amax((2, 3))], 1)
        v = torch.tanh(self.val_fc2(F.relu(self.val_fc1(v)))).squeeze(1)
        return policy, v, own


def pick_device(want="auto"):
    if want != "auto":
        return torch.device(want)
    if torch.backends.mps.is_available():
        return torch.device("mps")                           # Apple M-chip graphics
    if torch.cuda.is_available():
        return torch.device("cuda")
    return torch.device("cpu")


# ---------- export for the browser (dotz.html) ----------
def _fold(conv, bn):
    """Fold a BatchNorm into the conv before it -> plain conv weight + bias."""
    w = conv.weight.detach().float().cpu()
    b = conv.bias.detach().float().cpu() if conv.bias is not None else torch.zeros(w.shape[0])
    if bn is None:
        return w, b
    s = bn.weight.detach().float().cpu() / torch.sqrt(bn.running_var.float().cpu() + bn.eps)
    return w * s[:, None, None, None], (b - bn.running_mean.float().cpu()) * s + bn.bias.detach().float().cpu()


def _b64(t):
    return base64.b64encode(t.numpy().astype(np.float16).tobytes()).decode("ascii")


def export_json(net, path, name, iteration, sizes, extra=None):
    """Save the network as one JSON file the web page can load (float16, BatchNorm folded in)."""
    net = net.eval()
    layers = []

    def add(kind, w, b):
        layers.append({"kind": kind, "shape": list(w.shape), "w": _b64(w), "b": _b64(b)})

    add("conv", *_fold(net.stem, net.stem_bn))
    for blk in net.tower:
        add("conv", *_fold(blk.c1, blk.b1))
        add("conv", *_fold(blk.c2, blk.b2))
    add("conv", *_fold(net.pol, None))
    add("conv", *_fold(net.val_conv, None))
    add("fc", net.val_fc1.weight.detach().float().cpu(), net.val_fc1.bias.detach().float().cpu())
    add("fc", net.val_fc2.weight.detach().float().cpu(), net.val_fc2.bias.detach().float().cpu())
    doc = {
        "format": "dotz-net-1",
        "name": name,
        "iteration": iteration,
        "blocks": net.blocks,
        "channels": net.channels,
        "planes": N_PLANES,
        "trainedSizes": sizes,
        "created": time.strftime("%Y-%m-%d %H:%M"),
        "dtype": "float16",
        "layers": layers,
    }
    if extra:
        doc.update(extra)
    if path.endswith(".js"):        # a <script> file for dotz.html (works online and from a local folder)
        import os
        doc["file"] = os.path.basename(path)
        with open(path, "w") as f:
            f.write("registerDotzBot(")
            json.dump(doc, f, separators=(",", ":"))
            f.write(");\n")
    else:
        with open(path, "w") as f:
            json.dump(doc, f, separators=(",", ":"))

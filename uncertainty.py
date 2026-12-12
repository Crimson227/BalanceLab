"""Cluster bootstrap. Keep policies and both variants paired within each seed."""

import json
import numpy as np
from pathlib import Path

r = json.loads(Path("runs/robust.json").read_text())
a, b = r["checks"]["unseen"]
n = r["config"]["validation"]
sample = np.random.default_rng(812).integers(n, size=(10000, n))
out = {}
for k in ("clock", "peak", "wallet", "rank", "attempts"):
    diffs = []
    for x, y in zip(a["raw"], b["raw"]):
        assert (x["policy"], x["seed"]) == (y["policy"], y["seed"])
        diffs.append(y[k] - x[k])
    matrix = np.array(diffs).reshape(-1, n)
    means = matrix.mean(axis=0)[sample].mean(axis=1)
    out[k] = dict(
        delta=float(matrix.mean()),
        interval=np.quantile(means, [0.025, 0.975]).tolist(),
        relative=100 * (b["metrics"][k] / a["metrics"][k] - 1),
        decreased=sum(d < 0 for d in diffs),
    )
print(out)
Path("runs/uncertainty.json").write_text(
    json.dumps(dict(results=out, seed=812, resamples=10000), indent=2)
)

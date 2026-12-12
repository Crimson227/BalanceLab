"""Global screening with common random numbers over the entire search box."""

import json
from pathlib import Path
import numpy as np
from SALib.sample import morris
from SALib.analyze.morris import analyze
from lab import Experiment, Pool

c = json.loads(Path("configs/robust.json").read_text())
names = list(c["ranges"])
problem = dict(num_vars=len(names), names=names, bounds=list(c["ranges"].values()))
X = morris.sample(problem, 32, num_levels=6, seed=177)
with Pool(4) as pool:
    ex = Experiment(c, pool)
    rows = [ex.evaluate(dict(zip(names, x))) for x in X]
out = {}
for k in ["clock", "peak", "wallet", "rank", "spread"]:
    y = np.array([t["metrics"][k] for t in rows], dtype=float)
    a = analyze(problem, X, y, num_levels=6, num_resamples=500, seed=177)
    out[k] = [
        {f: float(a[f][i]) for f in ["mu", "mu_star", "sigma", "mu_star_conf"]}
        for i in range(len(names))
    ]
    print(k, [(names[i], round(r["mu_star"], 3)) for i, r in enumerate(out[k])])
Path("runs/morris.json").write_text(
    json.dumps(
        dict(
            problem=problem,
            seed=177,
            levels=6,
            trajectories=32,
            results=out,
            runs=ex.count,
            rows=rows,
        )
    )
)

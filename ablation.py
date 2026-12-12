"""A full 2^5 factorial design to separate direct and joint stage regressions."""

import itertools, json, statistics
from pathlib import Path
from lab import Experiment, Pool

r = json.loads(Path("runs/robust.json").read_text())
p = r["chosen"]["params"]
rows = []
with Pool(4) as pool:
    ex = Experiment(r["config"], pool)
    for mask in itertools.product([0, 1], repeat=len(p)):
        params = {k: v if on else 1 for (k, v), on in zip(p.items(), mask)}
        t = ex.evaluate(params, start=30001, size=12, detail=True)
        rows.append(
            dict(
                active=[k for k, v in params.items() if v != 1],
                params=params,
                metrics=t["metrics"],
                stages=[t["curve"][i - 1] for i in (16, 21, 22, 28, 40)],
            )
        )
for x in rows:
    if not set(x["active"]) & {"hp28", "hp40"}:
        print(
            x["active"],
            [
                (round(z["seconds"], 2), round(z["rank"], 2), round(z["wallet"], 1))
                for z in x["stages"][:3]
            ],
        )
Path("runs/ablation.json").write_text(
    json.dumps(dict(start=30001, size=12, runs=ex.count, rows=rows))
)

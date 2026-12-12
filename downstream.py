"""Freeze the prefix intervention. All stages after 40 keep shipped rules."""

from pool import Pool
from pathlib import Path
import json, statistics

r = json.loads(Path("runs/robust.json").read_text())
q = r["chosen"]["params"]
patch = {k: v for k, v in q.items() if k.startswith("hp")}
for k in ["idle", "reward"]:
    for i in range(1, 41):
        patch[k + str(i)] = q[k]
jobs = [
    dict(game="meridian", seed=s, policy=p, n=460, session=60, gap=0, params=x)
    for p in r["config"]["policies"]
    for s in range(20001, 20017)
    for x in [{}, patch]
]
with Pool(4) as pool:
    rows = list(pool.run(jobs))


def stats(a):
    return dict(
        total=a[-1]["clock"],
        prefix=a[39]["clock"],
        tail=a[-1]["clock"] - a[39]["clock"],
        rank=a[-1]["rank"],
        wallet=a[-1]["wallet"],
        peak=max(x["seconds"] for x in a[40:]),
    )


pairs = [
    dict(seed=j["seed"], policy=j["policy"], before=stats(x), after=stats(y))
    for j, x, y in zip(jobs[::2], rows[::2], rows[1::2])
]
summary = {}
for k in ["prefix", "tail", "total", "rank", "wallet", "peak"]:
    delta = [p["after"][k] - p["before"][k] for p in pairs]
    summary[k] = dict(
        mean=statistics.mean(delta),
        low=min(delta),
        high=max(delta),
        positive=sum(x > 0 for x in delta),
    )
print(summary)
Path("runs/downstream.json").write_text(
    json.dumps(dict(params=patch, pairs=pairs, summary=summary), indent=2)
)

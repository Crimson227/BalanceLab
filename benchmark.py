import json, time
import numpy as np
from optuna._hypervolume import compute_hypervolume
from lab import Experiment, Pool, front, Path


def benchmark():
    c = json.loads(Path("configs/meridian.json").read_text())
    results = []
    with Pool(c["workers"]) as pool:
        Experiment(c, pool).evaluate({})  # warm up workers
        for i, seed in enumerate([17, 31, 47, 83, 109]):
            algs = ["Random", "NSGAII", "TPE"]
            for alg in algs[i % 3 :] + algs[: i % 3]:
                ex = Experiment(dict(c, searchSeed=seed, algorithm=alg), pool)
                start = time.perf_counter()
                trials = ex.search(lambda i: None)
                seconds = time.perf_counter() - start
                ref = np.array([1.6, 1.5])

                def hv(ts):
                    points = [t["loss"] for t in front(ts) if np.all(t["loss"] <= ref)]
                    return (
                        float(compute_hypervolume(np.array(points), ref))
                        if points
                        else 0.0
                    )

                results.append(
                    dict(
                        algorithm=alg,
                        seed=seed,
                        seconds=seconds,
                        trials=trials,
                        runs=ex.count,
                        hv=[hv(trials[:n]) for n in [16, 32, 64]],
                        best=min(t["score"] for t in front(trials)),
                    )
                )
    Path("runs/benchmark.json").write_text(json.dumps(results))
    for alg in algs:
        a = np.array(
            [
                [*r["hv"], r["seconds"], r["best"]]
                for r in results
                if r["algorithm"] == alg
            ]
        )
        print(alg, a.mean(axis=0), a.std(axis=0, ddof=1))


if __name__ == "__main__":
    benchmark()

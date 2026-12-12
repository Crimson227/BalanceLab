import csv, json, platform, subprocess, time, statistics, hashlib
from pool import Pool
from pathlib import Path


def batch(count=10000, workers=4):
    jobs = [
        dict(
            seed=100000 + i,
            policy=["balanced", "output", "defense"][i % 3],
            session=60,
            gap=[0, 300][i % 2],
            n=40,
            params={},
            game="meridian",
        )
        for i in range(count)
    ]
    start = time.perf_counter()
    path = Path("runs/batch.csv")
    times = []
    with Pool(workers) as pool, path.open("w") as file:
        w = csv.writer(file)
        w.writerow(
            [
                "seed",
                "policy",
                "gap",
                "clock",
                "calendar",
                "wallet",
                "rank",
                "attempts",
                "worst",
            ]
        )
        for j, rows in zip(jobs, pool.run(jobs, 16)):
            end = rows[-1]
            times.append(end["clock"])
            w.writerow(
                [
                    j["seed"],
                    j["policy"],
                    j["gap"],
                    *map(end.get, ["clock", "calendar", "wallet", "rank"]),
                    sum(r["attempts"] for r in rows),
                    max(r["seconds"] for r in rows),
                ]
            )
    seconds = time.perf_counter() - start
    assert len(times) == count
    report = dict(
        count=count,
        workers=workers,
        seconds=seconds,
        per_second=count / seconds,
        mean=statistics.mean(times),
        p95=statistics.quantiles(times, n=100)[94],
        python=platform.python_version(),
        node=subprocess.check_output(["node", "-v"], text=True).strip(),
        system=platform.system(),
        arch=platform.machine(),
        sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
    )
    print(report)
    Path("runs/batch.json").write_text(json.dumps(report, indent=2))


if __name__ == "__main__":
    batch()

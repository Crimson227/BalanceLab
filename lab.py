import json, math, re, time
from statistics import mean
from pathlib import Path
import numpy as np
import optuna
from optuna.study._multi_objective import _is_pareto_front
from pool import Pool
from diagnostics import diagnose

optuna.logging.set_verbosity(optuna.logging.WARNING)
FIELDS = {
    "meridian": ("seconds", "clock", "calendar", "wallet", "rank", "attempts", "price"),
    "workshop": (
        "seconds",
        "clock",
        "calendar",
        "wallet",
        "rank",
        "attempts",
        "winRate",
    ),
    "snake": ("length", "speed", "caught", "turn"),
}
POLICIES = {
    "meridian": {"balanced", "output", "defense", "weapon", "aim", "hull"},
    "snake": {"dense", "sparse", "bot"},
    "workshop": {"configured", "daily", "frequent", "online", "reverse"},
}
ALGS = {
    "Random": optuna.samplers.RandomSampler,
    "NSGAII": optuna.samplers.NSGAIISampler,
    "TPE": optuna.samplers.TPESampler,
}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def target_gap(c, key, value, target):
    mode = c.get("clockMode", "exact") if key == "clock" else "exact"
    if mode == "max":
        return max(0, value - target)
    if mode == "min":
        return max(0, target - value)
    if mode == "range":
        return max(0, c["clockLower"] - value, value - target)
    return abs(value - target)


def check_routes(result, name):
    failed = result.get("failed")
    if not failed:
        return
    reasons = dict(budget_exhausted="观察时间用尽，请检查回访间隔和观察时长",
                   funding_blocked="金币不足且无法继续积累，请检查收入和强化费用",
                   policy_blocked="购买策略受限，请检查可用强化和购买顺序",
                   structural_block="强化到顶仍无法获胜，请检查双方属性")
    row = min(failed, key=lambda x: x["highest"])
    raise ValueError(
        f"{name}有 {len(failed)} 条路线未通关，最早停在第 {row['highest']+1} 关"
        f"（策略 {row['policy']}，编号 {row['seed']}）。"
        + reasons.get(row.get("status"), "请先用自动修复检查卡点")
    )


def validate(c):
    game = c["game"]
    if c.get("batch"):
        require(
            game == "workshop" and c["model"]["world"]["stageCount"] == c["n"],
            "批量检查需要工坊项目",
        )
        for k, lo, hi in [
            ("workers", 1, 8),
            ("samples", 1, 10000),
            ("seed", 0, 2**32 - 1),
            ("n", 1, 1000),
        ]:
            require(type(c[k]) == int and lo <= c[k] <= hi, "范围错误 " + k)
        require(
            c["policies"]
            and len(c["policies"]) == len(set(c["policies"]))
            and set(c["policies"]) <= POLICIES[game],
            "检查策略无效",
        )
        return
    require(game in FIELDS and c["algorithm"] in ALGS, "未知模型或算法")
    for k, low, high in [
        ("workers", 1, 8),
        ("samples", 1, 1000),
        ("validation", 1, 500),
        ("budget", 1, 500),
        ("seed", 0, 2**32 - 1 if game == "workshop" else 2**31 - 1),
        ("searchSeed", 0, 2**31 - 1),
        ("session", 1, 86400),
        ("gap", 0, 604800),
        ("n", 1, {"snake": 2000, "workshop": 1000, "meridian": 460}[game]),
    ]:
        require(type(c[k]) == int and low <= c[k] <= high, k + " 超出范围")
    ps = c["policies"] + c["hold"]
    require(
        c["policies"] and len(ps) == len(set(ps)) and set(ps) <= POLICIES[game],
        "策略错误或重复",
    )
    if game == "workshop":
        require(c["model"]["world"]["stageCount"] == c["n"], "关数必须与导入模型一致")
    metrics = set(FIELDS[game]) | {"spread"}
    if game == "workshop":
        limit = c.get("maxChanges", len(c["ranges"]))
        require(
            type(limit) == int and 1 <= limit <= len(c["ranges"]),
            "修改数量超出已选范围",
        )
        if "bossEvery" in c:
            require(
                type(c["bossEvery"]) == int and 2 <= c["bossEvery"] <= c["n"],
                "Boss 间隔超出关卡数",
            )
            metrics.update(["bossRate", "normalRate"])
    if game != "snake":
        metrics.add("peak")
    require(
        1 <= len(c["ranges"]) <= 12 and 2 <= len(c["objectives"]) <= 5,
        "需要 1–12 个变量和 2–5 个目标",
    )
    for group in ["ranges", "constraints", "objectives"]:
        for k, (a, b) in c[group].items():
            require(
                all(type(x) in (int, float) and math.isfinite(x) for x in (a, b)),
                k + " 需要有限数值",
            )
            if group == "ranges":
                if game == "meridian":
                    m = re.fullmatch(r"(hp|idle|reward)([1-9]\d*)?", k)
                    require(
                        m and (not m[2] or int(m[2]) <= c["n"]), "无效关卡参数 " + k
                    )
                elif game == "snake":
                    require(k == "value", "参数不支持")
                else:
                    require(
                        re.fullmatch(
                            r"(rewardScale|costScale|incomePerSecond|initialCoins|rewardStep|(player|enemy|step)_[a-zA-Z]+|upgrade_[0-9]+_(increment|costBase|costStep))",
                            k,
                        ),
                        "参数不支持",
                    )
                require(0.25 <= a <= b <= 4, "倍率范围 0.25–4")
            else:
                require(
                    k in metrics and (b > 0 if group == "objectives" else a <= b),
                    "目标或约束错误 " + k,
                )


    mode = c.get("clockMode", "exact")
    require(mode in ("exact", "max", "min", "range"), "未知时间目标模式")
    if mode != "exact":
        require(game == "workshop" and "clock" in c["objectives"], "需要工坊时间目标")
        target = c["objectives"]["clock"][0]
        require(target > 0, "时间目标须为正数")
        if mode == "range":
            lower = c.get("clockLower")
            require(type(lower) in (int, float) and 0 <= lower <= target, "通关时间区间无效")


def front(trials):
    valid = [t for t in trials if t["valid"]]
    if not valid:
        return []
    mask = _is_pareto_front(np.array([t["loss"] for t in valid]), False)
    return [t for t, keep in zip(valid, mask) if keep]


class Experiment:
    def __init__(self, c, pool):
        validate(c)
        self.c, self.pool, self.count = c, pool, 0

    def evaluate(self, params, policies=None, start=None, size=None, detail=False):
        c = self.c
        if policies is None:
            policies = c["policies"]
        if start is None:
            start = c["seed"]
        if size is None:
            size = c["samples"]
        template = {k: c[k] for k in ("game", "n", "session", "gap")}
        if c["game"] == "workshop":
            template["model"] = c["model"]
        jobs = [
            dict(template, params=params, policy=p, seed=s % 2**32)
            for p in policies
            for s in range(start, start + size)
        ]
        rows = list(self.pool.run(jobs, max(1, min(8, len(jobs) // c["workers"]))))
        self.count += len(rows)
        failed = [
            dict(policy=j["policy"], seed=j["seed"], **r)
            for j, r in zip(jobs, rows)
            if isinstance(r, dict) and r.get("incomplete")
        ]
        if failed:
            return dict(params=params, valid=False, violated=["未通关"], failed=failed)
        fields = FIELDS[c["game"]]
        require(all(len(r) == c["n"] for r in rows), "关卡不完整")
        raw = []
        for j, r in zip(jobs, rows):
            stats = {k: r[-1][k] for k in fields}
            if c["game"] != "snake":
                stats.update(
                    peak=max(x["seconds"] for x in r),
                    attempts=sum(x["attempts"] for x in r),
                )
            if c["game"] == "workshop":
                stats["winRate"] = 100 * len(r) / stats["attempts"]
                if "bossEvery" in c:
                    for name, boss in [("normalRate", False), ("bossRate", True)]:
                        group = [
                            x for x in r if (x["stage"] % c["bossEvery"] == 0) == boss
                        ]
                        stats[name] = (
                            100 * len(group) / sum(x["attempts"] for x in group)
                        )
            raw.append(dict(policy=j["policy"], seed=j["seed"], **stats))
        keys = list(stats)
        metrics = {k: mean(x[k] for x in raw) for k in keys}
        main = "length" if c["game"] == "snake" else "clock"
        means = {p: mean(x[main] for x in raw if x["policy"] == p) for p in policies}
        metrics["spread"] = max(means.values()) - min(means.values())
        loss = [
            target_gap(c, k, metrics[k], target) / scale
            for k, (target, scale) in c["objectives"].items()
        ]
        violated = [
            k for k, (lo, hi) in c["constraints"].items() if not lo <= metrics[k] <= hi
        ]
        if c.get("perPolicy", False):
            for k, (lo, hi) in c["constraints"].items():
                if k != "spread":
                    violated.extend(
                        p + "/" + k
                        for p in policies
                        if not lo <= mean(x[k] for x in raw if x["policy"] == p) <= hi
                    )
        result = dict(
            params=params,
            metrics=metrics,
            means=means,
            loss=loss,
            valid=not violated,
            violated=violated,
            score=math.sqrt(sum(x * x for x in loss)),
        )
        if detail:
            result.update(
                raw=raw,
                curve=[
                    dict(stage=i + 1, **{k: mean(x[k] for x in group) for k in fields})
                    for i, group in enumerate(zip(*rows))
                ],
            )
        return result

    def search(self, progress):
        c = self.c
        args = dict(seed=c["searchSeed"])
        if c["algorithm"] == "NSGAII":
            args["population_size"] = 8
        study = optuna.create_study(
            directions=["minimize"] * len(c["objectives"]),
            sampler=ALGS[c["algorithm"]](**args),
        )
        trials = []
        for i in range(c["budget"]):
            trial = study.ask()
            p = {k: trial.suggest_float(k, a, b) for k, (a, b) in c["ranges"].items()}
            if c["game"] == "workshop" and "maxChanges" in c:
                count = trial.suggest_int("changeCount", 1, c["maxChanges"])
                order = sorted(
                    p, key=lambda k: trial.suggest_float("priority_" + k, 0, 1)
                )
                for k in order[count:]:
                    p[k] = 1
            t = self.evaluate(p)
            t["id"] = i
            trials.append(t)
            study.tell(
                trial, t["loss"] if t["valid"] else [1e12] * len(c["objectives"])
            )
            progress(i + 1)
        return trials


def batch_routes(c, pool, progress):
    raw = []
    groups = {}
    for policy in c["policies"]:
        rows = []
        for start in range(0, c["samples"], 64):
            jobs = [
                dict(
                    game="workshop",
                    batch=True,
                    model=c["model"],
                    params={},
                    n=c["n"],
                    policy=policy,
                    seed=(c["seed"] + i) % 2**32,
                )
                for i in range(start, min(start + 64, c["samples"]))
            ]
            rows.extend(pool.run(jobs, 4))
            progress(len(raw) + len(rows))
        raw.extend(rows)
        times = [r["seconds"] for r in rows if r["seconds"] is not None]
        battles = sum(r["battles"] for r in rows)
        groups[policy] = dict(
            completed=len(times),
            samples=len(rows),
            battles=battles,
            winRate=100 * sum(r["wins"] for r in rows) / battles if battles else None,
            quantiles=np.percentile(times, [10, 50, 90]).tolist() if times else None,
            maxGap=max(r["gap"] for r in rows),
        )
    return dict(config=c, raw=raw, groups=groups, runs=len(raw))


def run(c, progress=lambda i: None):
    start = time.perf_counter()
    validate(c)
    with Pool(c["workers"]) as pool:
        if c.get("batch"):
            result = batch_routes(c, pool, progress)
            result["seconds"] = time.perf_counter() - start
            return result
        ex = Experiment(c, pool)
        default = {k: 1 for k in c["ranges"]}
        baseline = ex.evaluate(default, detail=True)
        check_routes(baseline, "原项目")
        trials = ex.search(progress)
        pareto = front(trials)
        require(pareto, "无可行解，请放宽约束或增加预算")
        best = min(pareto, key=lambda t: t["score"])
        chosen = ex.evaluate(best["params"], detail=True)
        checks = {}
        for key, ps in [("unseen", c["policies"]), ("strategy", c["hold"])]:
            if ps:
                checks[key] = [
                    ex.evaluate(p, ps, c["seed"] + 10000, c["validation"], True)
                    for p in (default, best["params"])
                ]
        for t, name in zip(checks["unseen"], ["原项目复测", "候选方案复测"]):
            check_routes(t, name)
        effects = {}
        probes = {}
        interactions = []
        if c["game"] == "workshop" and c["budget"] > 1:
            for k in c["ranges"]:
                if best["params"][k] != 1:
                    probes[k] = ex.evaluate(
                        dict(default, **{k: best["params"][k]}), detail=True
                    )
            from itertools import combinations

            for a, b in combinations(probes, 2):
                pair = ex.evaluate(
                    dict(default, **{k: best["params"][k] for k in (a, b)})
                )
                if all("metrics" in t for t in (pair, probes[a], probes[b])):
                    interactions.append(
                        dict(
                            keys=[a, b],
                            delta={
                                k: pair["metrics"][k]
                                - probes[a]["metrics"][k]
                                - probes[b]["metrics"][k]
                                + v
                                for k, v in baseline["metrics"].items()
                            },
                        )
                    )

        for k, (a, b) in c["ranges"].items():
            effects[k] = [ex.evaluate(dict(best["params"], **{k: v})) for v in (a, b)]
        result = dict(
            config=c,
            baseline=baseline,
            chosen=chosen,
            best=best["id"],
            trials=trials,
            front=[t["id"] for t in pareto],
            checks=checks,
            effects=effects,
            probes=probes,
            interactions=interactions,
            runs=ex.count,
            seconds=time.perf_counter() - start,
        )

        result["diagnosis"] = diagnose(result)
        return result


if __name__ == "__main__":
    import sys

    for name in sys.argv[1:]:
        result = run(json.loads(Path("configs/" + name + ".json").read_text()))
        Path("runs/" + name + ".json").write_text(
            json.dumps(result, ensure_ascii=False)
        )
        if "groups" in result:
            print(name, result["runs"], result["seconds"], result["groups"])
            continue
        print(
            name,
            result["runs"],
            result["seconds"],
            result["best"],
            result["chosen"]["metrics"],
        )

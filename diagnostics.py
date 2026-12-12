"""Transparent screening rules over mean curves, not player telemetry."""


def diagnose(r):
    c = r["config"]

    def flags(t):
        out = {}
        rows = t["curve"]

        def flag(kind, i, text):
            out[(kind, i)] = text

        if c["game"] == "snake":
            for i in range(10, len(rows)):
                if rows[i]["caught"] == rows[i - 10]["caught"]:
                    flag("摄食停滞", i + 1, "连续 10 次遭遇无摄食，检查距离分布")
        else:
            for i, x in enumerate(rows):
                s = i + 1
                if i:
                    p = rows[i - 1]
                    if x["seconds"] > max(15, 2 * p["seconds"]):
                        flag(
                            "难度跃升",
                            s,
                            f"用时 {p['seconds']:.1f} → {x['seconds']:.1f} s，本关平均尝试 {x['attempts']:.2f} 次",
                        )
                    if x["wallet"] > max(1, 2 * p["wallet"]) and x["rank"] == p["rank"]:
                        flag(
                            "余额激增",
                            s,
                            f"余额 {p['wallet']:.1f} → {x['wallet']:.1f}，等级未变，复查首通奖励",
                        )
                    if "price" in p and p["wallet"] < p["price"] and x["attempts"] >= 2:
                        flag(
                            "升级缺口",
                            s,
                            f"入关前平均差 {p['price']-p['wallet']:.1f} 金币，尝试 {x['attempts']:.2f} 次，检查补给节拍",
                        )
                if (
                    i >= 5
                    and x["rank"] == rows[i - 5]["rank"]
                    and (i == 5 or rows[i - 1]["rank"] != rows[i - 6]["rank"])
                ):
                    flag("成长停滞", s, "连续 5 关未升级，复查价格与收入")
            m = t["means"]
            if max(m.values()) > 1.2 * min(m.values()):
                flag(
                    "策略耗时差",
                    0,
                    f"{min(m,key=m.get)} {min(m.values()):.1f} s，{max(m,key=m.get)} {max(m.values()):.1f} s，检查配点收益",
                )
        return out

    a, b = map(flags, [r["baseline"], r["chosen"]])
    main = next(iter(c["objectives"]))
    suggestions = []
    for k, ends in r["effects"].items():
        if any("failed" in t for t in ends):
            continue
        lo, hi = sorted(ends, key=lambda x: x["loss"][0])
        if lo["loss"][0] < r["chosen"]["loss"][0] and lo["valid"]:
            suggestions.append(
                f"{k} 调到 {lo['params'][k]:.3f} 时，{main} 从 {r['chosen']['metrics'][main]:.2f} 变为 {lo['metrics'][main]:.2f}，综合距离 {r['chosen']['score']:.3f} → {lo['score']:.3f}"
            )
    return dict(
        flags=[
            dict(type=k[0], stage=k[1], before=a.get(k), after=b.get(k))
            for k in sorted(a.keys() | b.keys(), key=lambda x: (x[1], x[0]))
        ],
        suggestions=suggestions,
    )

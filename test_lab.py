import unittest, json
from lab import run, validate, Path, front, Pool


def config(name):
    return json.loads(Path("configs/" + name + ".json").read_text())


class TestLab(unittest.TestCase):
    def test_clock_modes(self):
        from lab import target_gap, check_routes
        for mode, expected in [("exact",[1,0,1]), ("max",[0,0,1]), ("min",[1,0,0]), ("range",[0,0,1])]:
            c = dict(config("icejoint"), clockMode=mode, clockLower=2)
            validate(c)
            self.assertEqual([target_gap(c, "clock", x, 3) for x in (2,3,4)], expected)
            self.assertEqual(target_gap(c, "wallet", 2, 3), 1)
        self.assertEqual(target_gap(c, "clock", 1, 3), 1)
        with self.assertRaises(ValueError):
            validate(dict(c, clockLower=9))
        with self.assertRaisesRegex(ValueError, "第 3 关.*金币不足"):
            check_routes(dict(failed=[dict(policy="daily", highest=2, seed=3, status="funding_blocked")]), "测试")

    def test_front(self):
        a = [
            dict(loss=x, valid=i != 3)
            for i, x in enumerate([[1, 3], [2, 2], [3, 3], [0, 0]])
        ]
        self.assertEqual(front(a), a[:2])

    def test_ranges(self):
        for patch in [
            dict(workers=0),
            dict(ranges={"hp41": [1, 2]}),
            dict(ranges={"idle": [2, 1]}),
            dict(seed=-1),
            dict(hold=["balanced"]),
            dict(objectives={"x": [2, 2]}),
        ]:
            with self.assertRaises(ValueError):
                validate(dict(config("meridian"), **patch))

    def test_seed(self):
        c = dict(config("meridian"), budget=8, validation=2, workers=1)
        a = run(c)
        b = run(dict(c, workers=3))
        for key in ("trials", "front", "checks", "effects", "diagnosis"):
            self.assertEqual(a[key], b[key])
        self.assertFalse(
            {r["seed"] for r in a["chosen"]["raw"]}
            & {r["seed"] for r in a["checks"]["unseen"][1]["raw"]}
        )

    def test_workshop_controls(self):
        c = config("workshop")
        c.update(
            bossEvery=2,
            budget=6,
            maxChanges=1,
            ranges={
                "enemy_hp": [0.7, 0.8],
                "player_ice": [1.2, 1.5],
                "enemy_iceResist": [0.7, 0.9],
            },
            hold=["frequent", "daily"],
            constraints={"normalRate": [99, 100], "bossRate": [99, 100]},
        )
        r = run(c)
        self.assertTrue(
            all(sum(v != 1 for v in t["params"].values()) == 1 for t in r["trials"])
        )
        self.assertEqual(r["chosen"]["metrics"]["bossRate"], 100)
        self.assertEqual(len(r["checks"]["strategy"][1]["raw"]), 4)
        self.assertEqual(len(r["probes"]), 1)
        for patch in [
            dict(bossEvery=3),
            dict(maxChanges=4),
            dict(ranges={"__proto__": [1, 2]}),
        ]:
            with self.assertRaises(ValueError):
                validate(dict(c, **patch))

    def test_interaction(self):
        c = config("workshop")
        c["model"]["upgrades"][0]["enabled"] = True
        c["model"]["economy"]["costScale"] = "1.1"
        c.update(
            budget=2, ranges={"costScale": [0.93, 0.93], "rewardScale": [1.04, 1.04]}
        )
        r = run(c)
        self.assertEqual(r["chosen"]["metrics"]["clock"], 4)
        self.assertEqual([t["metrics"]["clock"] for t in r["probes"].values()], [5, 5])
        self.assertEqual(r["interactions"][0]["delta"]["clock"], -1)

    def test_partial_routes(self):
        c = config("workshop")
        c.update(batch=True, samples=4, seed=2**32 - 2)
        c["model"]["simulation"]["observationSeconds"] = "3"
        r = run(c)
        self.assertEqual([t["seed"] for t in r["raw"]], [2**32 - 2, 2**32 - 1, 0, 1])
        self.assertEqual(r["groups"]["configured"]["completed"], 0)
        self.assertIsNone(r["groups"]["configured"]["quantiles"])
        self.assertTrue(all(t["highest"] == 1 for t in r["raw"]))

    def test_no_clear_candidate(self):
        c = config("workshop")
        c["model"]["simulation"]["observationSeconds"] = "6"
        c.update(budget=12, ranges={"enemy_hp": [0.75, 2]})
        r = run(c)
        self.assertTrue(any(t.get("failed") for t in r["trials"]))
        self.assertTrue(all(r["trials"][i]["valid"] for i in r["front"]))

    def test_ice(self):
        c = config("workshop")
        with Pool(1) as p:
            r = next(p.run([dict(c, params={}, policy="configured")]))
        self.assertEqual([x["clock"] for x in r], [2, 5])
        self.assertEqual([x["wallet"] for x in r], [10, 20])

    def test_revisit(self):
        with Pool(1) as p:
            a, b = p.run(
                [
                    dict(config("meridian"), params={}, policy="balanced", gap=g)
                    for g in [0, 300]
                ]
            )
        self.assertEqual(a[-1]["calendar"], 592.557)
        self.assertEqual(b[-1]["calendar"], 3292.557)
        self.assertEqual(b[-1]["wallet"], a[-1]["wallet"])

    def test_robust(self):
        c = config("robust")
        r = run(c)
        saved = json.loads(Path("runs/robust.json").read_text())
        self.assertEqual(r["chosen"]["params"], saved["chosen"]["params"])
        self.assertTrue(r["checks"]["unseen"][1]["valid"])
        self.assertEqual(r["runs"], 2064)

    def test_snake(self):
        r = run(config("snake"))
        self.assertEqual(len(r["checks"]["strategy"][0]["raw"]), 32)
        self.assertGreater(
            r["chosen"]["metrics"]["length"], r["baseline"]["metrics"]["length"]
        )

    def test_offline_reports(self):
        from report_pdf import render_pdf
        for case in ("robust", "snake", "icejoint", "icebatch", "meridian", "workshop"):
            with self.subTest(case=case):
                data = json.loads(Path(f"runs/{case}.json").read_text(encoding="utf-8"))
                pdf = render_pdf(data, case)
                self.assertTrue(pdf.startswith(b"%PDF-"))
                self.assertIn(b"/FontFile2", pdf)
                self.assertIn(b"/Count 1" if case == "icebatch" else b"/Count 2", pdf)

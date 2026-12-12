import unittest, json
from lab import run, validate, Path, front, Pool


def config(name):
    return json.loads(Path("configs/" + name + ".json").read_text())


class TestLab(unittest.TestCase):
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

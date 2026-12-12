const C = require('./source/connected-core/一体化核心.cjs');
const assert = require('node:assert/strict'),
  rows = [];
for (const income of [0, 1, 2, 3])
  for (const reward of [1, 5, 10, 20])
    for (const cost of [1, 2, 3])
      for (const delay of [0, 1, 2])
        for (const ice of [2, 4, 6]) {
          const g = structuredClone(require('./source/connected-core/冰霜手算案例.json'));
          g.economy.incomePerSecond = String(income);
          g.world.rewardBase = String(reward);
          g.economy.costScale = String(cost);
          g.rules.victoryDelaySeconds = String(delay);
          g.player.ice = String(ice);
          g.upgrades[0].enabled = true;
          g.strategy.order = ['iceup'];
          const r = C.run(g, 42);
          assert.ok(C.verifyLedger(r));
          C.assertResultTrace(JSON.parse(JSON.stringify(r)));
          rows.push({
            income,
            reward,
            cost,
            delay,
            ice,
            clear: r.stages.map((s) => s.passedAt),
            wallet: r.stages.map((s) => s.walletClear),
          });
        }
assert.equal(rows.length, 432);
require('fs').writeFileSync('runs/matrix.json', JSON.stringify(rows));

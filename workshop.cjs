const C = require('./source/connected-core/一体化核心.cjs');
module.exports = ({ model, seed, params, n }) => {
  const g = structuredClone(model);
  for (const [key, factor] of Object.entries(params))
    g.economy[key] = C.number(C.rules.q(g.economy[key]).mul(C.rules.q(String(factor)))).toFixed(6);
  const r = C.run(g, seed);
  C.assertResultTrace(r);
  let last = 0;
  return r.stages.slice(0, n).map((s) => {
    if (s.passedAt === null) throw Error('未通关，检查经典工坊观察时长与规则');
    const clock = C.number(C.rules.q(s.passedAt)),
      seconds = clock - last;
    last = clock;
    return {
      stage: s.stage,
      seconds,
      clock,
      calendar: clock,
      wallet: C.number(C.rules.q(s.walletClear)),
      rank: Object.values(s.levelsClear).reduce((a, b) => a + Number(b), 0),
      attempts: s.attempts,
    };
  });
};

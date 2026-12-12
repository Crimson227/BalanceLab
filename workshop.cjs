const C = require('./source/connected-core/一体化核心.cjs');
const { scale } = require('./web/parameters.js');
module.exports = ({ model, seed, params, n, policy, batch }) => {
  const g = scale(model, params, C);
  if (policy === 'reverse') g.strategy.order.reverse();
  if (policy === 'online') g.behavior.mode = 'continuous';
  if (policy === 'daily') {
    g.behavior.mode = 'visits';
    g.behavior.visitHours = [0];
  }
  if (policy === 'frequent') {
    g.behavior.mode = 'visits';
    g.behavior.visitHours = [0, 4, 8, 12, 16, 20];
  }
  const r = C.run(g, seed);
  C.assertResultTrace(r);
  if (batch) {
    const fights = r.battles.filter((b) => !b.outcome.startsWith('interrupted'));
    return {
      seed,
      policy,
      status: r.status,
      highest: r.highest,
      seconds: r.completionSeconds === null ? null : C.number(C.rules.q(r.completionSeconds)),
      wins: fights.filter((b) => b.outcome === 'win').length,
      battles: fights.length,
      gap: C.number(C.rules.q(r.longestGap.seconds)),
    };
  }
  if (r.stages.length !== n || r.stages.some((s) => s.passedAt === null))
    return { incomplete: true, highest: r.highest, status: r.status };
  let last = 0;
  return r.stages.slice(0, n).map((s) => {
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
      winRate: 100 / s.attempts,
    };
  });
};

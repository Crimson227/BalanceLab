const test = require('node:test'),
  assert = require('node:assert/strict');
const { meridian, snake } = require('../worker.cjs');
test('Archived native campaigns, all clear times, levels, attempts and balances', () => {
  const run = meridian();
  for (const r of require('../game/reference.json')) {
    const rows = run({ ...r, params: {}, n: 460, session: 60, gap: 300 });
    assert.deepEqual(
      JSON.parse(JSON.stringify(rows.map(({ rank, price, calendar, ...rest }) => rest))),
      r.rows,
    );
  }
});
test('History counts', () => {
  const h = require('../docs/history.json');
  assert.deepEqual(
    [
      h.full.length,
      ...['battles', 'turns'].map((k) => h.full.reduce((s, r) => s + r[k], 0)),
      ...h.visits.map((v) => v.matched),
    ],
    [10, 321, 4847, 30, 30],
  );
});
test('Drop at origin, strict boundary, player and bot', () => {
  const W = require('../game/snake.cjs');
  for (const player of [true, false]) {
    const w = new W(),
      s = { x: 0, y: 0, tl: 2, alive: true, player, eatPulse: 0 };
    w.updateScale(s);
    const foods = [14.8 * 0.98 + 5, 0].map((x) => ({
      alive: true,
      x,
      y: 0,
      sz: 5,
      val: 10,
      drop: true,
    }));
    Object.assign(w, {
      snakes: [s],
      eatFx: [],
      playerEatBurst: 0,
      forEachSectorNear: (x, y, r, f) => f({ foods }),
    });
    w.eat();
    assert.equal(foods[0].alive, true);
    assert.equal(s.tl, player ? 12 : 8.5);
  }
});

test('Cocos and HTML use the same player rewards but different bot growth', () => {
  const Cocos = require('../game/cocos.cjs');
  for (const row of require('../runs/versions.json')) {
    const job = { policy: row.policy, seed: row.seed, n: 200, params: { value: 1 } };
    const html = snake(job),
      cocos = snake(job, Cocos);
    assert.deepEqual(html.at(-1), row.html);
    assert.deepEqual(cocos.at(-1), row.cocos);
    if (row.policy === 'bot') assert(row.cocos.length > row.html.length);
    else assert.deepEqual(html, cocos);
  }
});

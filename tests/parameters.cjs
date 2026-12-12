const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../source/connected-core/一体化核心.cjs');
const { scale } = require('../web/parameters.js');
const simulate = require('../workshop.cjs');
const config = require('../configs/workshop.json');

test('saved model and trial give identical stage times, no source mutation', () => {
  const model = structuredClone(config.model);
  model.upgrades[0].enabled = true;
  const snapshot = structuredClone(model);
  const params = {
    enemy_hp: 0.8,
    step_hp: 0.5,
    player_physical: 2,
    enemy_iceResist: 0.75,
    upgrade_0_increment: 1.25,
  };
  const copy = scale(model, params, core);
  assert.deepEqual(model, snapshot);
  assert.equal(copy.player.physicalMin, copy.player.physicalMax);
  assert.equal(copy.world.enemy.iceResist, '0.375');
  assert.equal(copy.upgrades[0].increment, '5');
  assert.deepEqual(simulate({ ...config, model, params }), simulate({ ...config, model: copy, params: {} }));
  assert.throws(() => scale(model, { enemy_missing: 1.2 }, core));
});

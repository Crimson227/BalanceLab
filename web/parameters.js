'use strict';
// One conversion for Node simulation, browser previews and saved projects.
const workshopParams = (() => {
  const fields = {
    hp: '生命',
    frequency: '攻速',
    fire: '火焰',
    ice: '冰霜',
    lightning: '闪电',
    poison: '毒素',
    armor: '护甲',
    critChance: '暴击率',
    critAvoid: '抗暴率',
    critBonusReduction: '暴伤减免',
    leechResist: '吸血抗性',
    critBonus: '暴击加成',
    regen: '回复',
    leech: '吸血',
    flatPen: '固定穿透',
    percentPen: '百分比穿透',
    blockChance: '格挡率',
    blockReduction: '格挡减伤',
  };
  for (const [type, name] of Object.entries({
    physical: '物理',
    fire: '火焰',
    ice: '冰霜',
    lightning: '闪电',
    poison: '毒素',
  })) {
    for (const [suffix, title] of Object.entries({ Bonus: '加成', Resist: '抗性', Reduction: '减伤' }))
      fields[type + suffix] = name + title;
  }
  function catalog(g) {
    const entries = new Map();
    function add(id, title, object, keys) {
      const values = keys.map((k) => object[k]);
      if (values.some((v) => v === null || !Number.isFinite(Number(v))) || !values.some((v) => Number(v) > 0))
        return;
      entries.set(id, { title, object, keys, values });
    }
    for (const [k, title] of Object.entries({
      rewardScale: '通关奖励',
      costScale: '升级价格',
      incomePerSecond: '每秒收入',
      initialCoins: '初始金币',
    }))
      add(k, title, g.economy, [k]);
    add('rewardStep', '每关奖励增量', g.world, ['rewardStep']);
    for (const [prefix, who, obj] of [
      ['player', '角色', g.player],
      ['enemy', '敌人', g.world.enemy],
      ['step', '每关增加', g.world.steps],
    ]) {
      if (!obj || !g.types) continue;
      if (prefix !== 'step' && g.types.physical)
        add(prefix + '_physical', who + '物攻', obj, ['physicalMin', 'physicalMax']);
      for (const [key, title] of Object.entries(fields)) {
        if (Object.keys(g.types).some((t) => key.startsWith(t) && !g.types[t])) continue;
        if (key.startsWith('crit') && !g.mechanisms.critical) continue;
        if (key.startsWith('block') && !g.mechanisms.block) continue;
        if (key.startsWith('leech') && !g.mechanisms.leech) continue;
        if (key === 'regen' && !g.mechanisms.regen) continue;
        if (['armor', 'flatPen', 'percentPen'].includes(key) && !g.mechanisms.armor) continue;
        if (!key.startsWith('crit') && !key.startsWith('block') && !key.startsWith('leech')) {
          if (key.endsWith('Bonus') && !g.mechanisms.bonuses) continue;
          if (/Resist|Reduction/.test(key) && !g.mechanisms.resistance) continue;
        }
        add(prefix + '_' + key, who + title, obj, [key]);
      }
    }
    g.upgrades.forEach((u, i) => {
      if (!u.enabled) return;
      for (const [key, title] of Object.entries({
        increment: '成长量',
        costBase: '起价',
        costStep: '价格增量',
      }))
        add('upgrade_' + i + '_' + key, '升级 ' + (i + 1) + ' · ' + title, u, [key]);
    });
    return entries;
  }
  function scale(model, params, core) {
    const g = structuredClone(model),
      map = catalog(g);
    for (const [key, factor] of Object.entries(params)) {
      if (factor === 1) continue;
      const item = map.get(key);
      if (!item) throw Error('该项目没有可缩放的参数 ' + key);
      for (const field of item.keys) {
        const x = core.rules.q(item.object[field]).mul(core.rules.q(String(factor)));
        item.object[field] = core
          .number(x)
          .toFixed(9)
          .replace(/\.?0+$/, '');
      }
    }
    return g;
  }
  return { catalog, scale };
})();
if (typeof module !== 'undefined') module.exports = workshopParams;

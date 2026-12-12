const fs = require('fs'),
  vm = require('vm'),
  path = require('path'),
  crypto = require('crypto');
const root = __dirname,
  dir = path.join(root, 'game');
const C = require('./source/connected-core/一体化核心.cjs');
const robust = require('./runs/robust.json');
const ctx = vm.createContext({ nativeInitialSave: null, nativeWrite: () => true });
const hashes = {};
for (const n of ['Rules', 'BattleDisplay', 'Commerce', 'WreckRoute', 'Contracts', '舰炮轨迹']) {
  const s = fs.readFileSync(path.join(dir, n + '.js'), 'utf8');
  hashes[n] = crypto.createHash('sha256').update(s).digest('hex');
  vm.runInContext(s, ctx);
}
const route = vm.runInContext(
  `(policy,seed,params)=>{
 for(const e of setup.enemies.slice(0,40)){
   for(const k of ['idle','reward','hp']) e[k]=Math.round(e[k]*(params[k+e.stage]??params[k]??1));
 }
 state={...fresh(),policy,seed,auto:true};battle=null;ad=null;cooldown=0;
 const rows=[],samples=[],ledger=[];let last=0;
 const oldFinish=finishBattle,oldBuy=buy,oldIdle=tickIdle;
 finishBattle=result=>{samples.push({stage:state.stage,attempt:state.attempt+1,levels:{...state.levels},stats:{...battle.stats},enemy:{...battle.opponent},phase:model.phase(seed,state.stage,state.attempt+1),result:{...result},frames:battle.frames.map(f=>({...f}))});const stage=state.stage,w=state.wallet;oldFinish(result);ledger.push({type:'clear',stage,delta:state.wallet-w,expected:result.win?setup.enemies[stage-1].reward:0});if(result.win){rows.push({stage,seconds:(state.clock-last)/1000,clock:state.clock/1000,wallet:state.wallet,levels:{...state.levels},attempts:samples.filter(s=>s.stage===stage).length});last=state.clock;}};
 buy=track=>{const w=state.wallet,expected=nextPrice(0),stage=state.stage,rank=model.rank(state.levels);const ok=oldBuy(track);if(ok)ledger.push({type:'buy',stage,rank,track,delta:state.wallet-w,expected:-expected});return ok;};
 tickIdle=ms=>{const w=state.wallet,ticks=state.idleTicks,amount=campaignIncome(enemy()),stage=state.stage;oldIdle(ms);if(state.wallet!==w)ledger.push({type:'income',stage,delta:state.wallet-w,expected:(state.idleTicks-ticks)*amount});};
 let ticks=0;while(state.stage<=40&&ticks++<100000)nativeGame.tick(5000);
 const result={policy,seed,complete:state.stage>=41,stage:state.stage,clock:state.clock/1000,wallet:state.wallet,rows,samples,ledger};
 finishBattle=oldFinish;buy=oldBuy;tickIdle=oldIdle;return result;
}`,
  ctx,
);
const actor = (s) =>
  Object.assign(Object.fromEntries(C.multi.FIELDS.map(([k]) => [k, '0'])), {
    hp: String(s.hp),
    physicalMin: String(s.attack),
    physicalMax: String(s.attack),
    frequency: '1000/' + s.interval,
    regen: String((s.regenCents || 0) / 100),
  });
function gameFor(s) {
  const p = s.stats,
    e = s.enemy;
  const pd = `max(1,${p.attack - Math.max(0, e.armor - p.penetration)}+${(p.attack * (p.critMultiplier - 100)) / 100}*(floor((${s.phase}+n*${p.critRate})/10000)-floor((${s.phase - p.critRate}+n*${p.critRate})/10000)))`;
  const enemyHit = (a) => Math.max(1, a - Math.max(0, p.armor - e.penetration));
  let ed = String(enemyHit(e.attack));
  if (e.chargeMs) {
    const k = Math.ceil(e.chargeMs / e.interval),
      base = enemyHit(e.attack),
      opening = enemyHit(Math.min(e.attack, e.openingAttack)),
      heavy = enemyHit(e.firstHeavyAttack || e.attack);
    ed = `(${opening}+${heavy - opening}*clamp(n-${k - 1},0,1)+${base - heavy}*clamp(n-${k},0,1))`;
  }
  const pa = actor(p),
    ea = actor(e);
  let side;
  if (
    s.stage === 220 ||
    C.rules
      .q(p.attack)
      .div(C.rules.q(p.hp))
      .eq(C.rules.q(e.attack).div(C.rules.q(e.hp)))
  ) {
    pa.physicalMin = pa.physicalMax = String(p.hp * 2);
    ea.physicalMin = ea.physicalMax = String(e.hp);
    side = '(attack/maxHp-1)';
  } else side = `((attack/maxHp-${e.attack}/${e.hp})/(${p.attack}/${p.hp}-${e.attack}/${e.hp}))`;
  const g = {
    format: 'idle-connected-game-v2',
    version: C.CURRENT_VERSION,
    battleVersion: C.multi.VERSION,
    name: `子午线1.53 · 第${s.stage}关 · ${s.policy || '均衡'} · 第${s.attempt}次`,
    types: Object.fromEntries(C.multi.TYPES.map((k) => [k, k === 'physical'])),
    mechanisms: Object.fromEntries(Object.keys(C.multi.MECHANISMS).map((k) => [k, k === 'regen'])),
    player: pa,
    world: {
      stageCount: 1,
      enemy: ea,
      steps: { hp: '0', physicalMin: '0', physicalMax: '0' },
      rewardBase: '0',
      rewardStep: '0',
    },
    economy: {
      initialCoins: '0',
      incomePerSecond: '0',
      incomeDuringCombat: false,
      costScale: '1',
      rewardScale: '1',
    },
    upgrades: [],
    strategy: { order: [], failureMode: 'retry_after_delay' },
    rules: {
      armorK: '1',
      battleTimeoutSeconds: String((e.limitMs || 60000) / 1000),
      victoryDelaySeconds: '0',
      retryDelaySeconds: '2',
    },
    behavior: { mode: 'continuous', visitHours: [0], sessionMinutes: '10', offlineCapHours: '0' },
    goals: {
      minCompletionSeconds: null,
      maxCompletionSeconds: null,
      maxGapSeconds: null,
      stagesPerVisit: null,
    },
    simulation: { seeds: [42], observationSeconds: '120', maxEvents: 10000, maxBattles: 1 },
  };
  g.ruleLibrary = C.rules.initial(g);
  g.ruleLibrary.damage = {
    ...g.ruleLibrary.damage,
    id: 'expression',
    expression: `maxHp*((${ed})/${e.hp}+((${pd})/${p.hp}-(${ed})/${e.hp})*${side})`,
  };
  g.sourceEvidence = {
    version: 'Mac 1.53',
    seed: s.seed,
    stage: s.stage,
    attempt: s.attempt,
    levels: s.levels,
    stats: p,
    enemy: e,
    phase: s.phase,
    expected: s.result,
    notes:
      '单场精确核对；伤害受限公式已包含护甲、最低1点伤害、累积暴击与首领分段攻击；关闭概率暴击和二次护甲扣减。第34关使用压缩前战斗时钟，另行换算实时时长。',
  };
  if (s.stage === 220)
    g.sourceEvidence.notes +=
      '第220关为满足公式长度限制，物理输入使用双方身份编码；真实攻击与护甲见sourceEvidence，最终伤害由公式完整计算。';
  C.compile(g);
  return g;
}
const outcomes = { 胜利: 'win', 战败: 'death', 超时: 'timeout', 同归于尽: 'draw' };
const eq = (a, b) => C.rules.q(a).eq(C.rules.q(String(b)));
let checked = 0,
  frames = 0;
const failures = [],
  traces = [];
for (const [variant, params] of [
  ['original', {}],
  ['optimized', robust.chosen.params],
]) {
  const original = vm.runInContext('setup.enemies.map(e=>({...e}))', ctx);
  for (const policy of ['balanced', 'output', 'defense'])
    for (const seed of [10501, 10502, 10503]) {
      ctx.base = original;
      vm.runInContext('setup.enemies=base.map(e=>({...e}))', ctx);
      const r = JSON.parse(JSON.stringify(route(policy, seed, params)));

      console.log(
        JSON.stringify({
          policy,
          complete: r.complete,
          variant,
          seed,
          clock: r.rows[39].clock,
          attempts: r.samples.length,
          rows: r.rows.length,
        }),
      );
      for (const x of r.ledger)
        if (x.delta !== x.expected) failures.push({ kind: 'ledger', policy, event: x });
      if (r.ledger.reduce((n, x) => n + x.delta, 0) !== r.wallet)
        failures.push({ kind: 'wallet', policy });
      if (!r.complete) failures.push({ kind: 'incomplete', policy, stage: r.stage });
      const samples = r.samples.filter((s) => s.stage <= 40);
      const expected = robust.checks.unseen[variant === 'original' ? 0 : 1].raw.find(
        (x) => x.seed === seed && x.policy === policy,
      );
      require('assert').equal(expected.clock, r.rows[39].clock);
      require('assert').equal(expected.wallet, r.rows[39].wallet);
      for (const s of samples) {
        traces.push([
          variant,
          policy,
          seed,
          s.stage,
          s.attempt,
          s.result.outcome,
          s.frames.slice(1).map((f) => [f.t, f.hp, f.enemyHp]),
        ]);
        s.policy = policy;
        s.seed = seed;
        let g, exact;
        try {
          g = gameFor(s);
          exact = C.multi.run({
            format: 'multi-exact-battle-v2',
            seed: 42,
            player: g.player,
            enemy: g.world.enemy,
            game: g,
            rules: { armorK: '1', timeoutSeconds: g.rules.battleTimeoutSeconds },
          }).exact;
        } catch (e) {
          failures.push({ kind: 'unsupported', stage: s.stage, policy, error: e.message });
          continue;
        }
        checked++;
        const b = exact.battle,
          scale = s.enemy.combatTimePercent || 100;
        if (
          Math.round((C.number(C.rules.q(b.time)) * 1000 * scale) / 100) !==
            Math.round(s.result.seconds * 1000) ||
          b.outcome !== outcomes[s.result.outcome] ||
          !eq(b.playerHp, s.result.hp) ||
          !eq(b.enemyHp, s.result.enemyHp)
        )
          failures.push({
            kind: 'battle',
            stage: s.stage,
            policy,
            attempt: s.attempt,
            got: b,
            expected: s.result,
          });
        if (exact.steps.length !== s.frames.length - 1)
          failures.push({ kind: 'frame-count', stage: s.stage, policy });
        for (let i = 0; i < exact.steps.length; i++) {
          const f = s.frames[i + 1],
            step = exact.steps[i];
          frames++;
          if (
            !f ||
            Math.round((C.number(C.rules.q(step.time)) * 1000 * scale) / 100) !== f.t ||
            !eq(C.rules.q(step.after[0]).mul(C.rules.q(100)), f.hp) ||
            !eq(C.rules.q(step.after[1]).mul(C.rules.q(100)), f.enemyHp)
          ) {
            failures.push({ kind: 'frame', stage: s.stage, policy, i, got: step.after, expected: f });
            break;
          }
        }
      }
      ctx.base = original;
      vm.runInContext('setup.enemies=base.map(e=>({...e}))', ctx);
    }
}
fs.writeFileSync('runs/frames.json.gz', require('node:zlib').gzipSync(JSON.stringify(traces)));
const report = {
  hashes,
  checked,
  frames,
  failures,
  policies: ['balanced', 'output', 'defense'],
  seeds: [10501, 10502, 10503],
  variants: ['original', 'optimized'],
};
fs.writeFileSync('runs/parity.json', JSON.stringify(report, null, 2));
console.log({ checked, frames, failures: failures.length });
if (failures.length) process.exitCode = 1;

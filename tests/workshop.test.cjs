'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Core = require('../source/connected-core/一体化核心.cjs');
const Meridian = require('../source/connected-core/子午线.cjs');
const {ruins} = require('../source/connected-core/示例.cjs');
const ice = require('../source/connected-core/冰霜手算案例.json');
const q = Core.rules.q;
const halfSeconds = ticks => q(ticks).div(q(2));
const credits = quarters => q(quarters).div(q(4));
const source = name => fs.readFileSync(path.join(__dirname,'../source',name),'utf8');

function incomeReference({slots, budget, cap, minimum, enabled, mode, period, first, round}) {
  const steps = Array.from({length:budget+1}, () => ({base:0, returning:0}));
  let simulated = 0;
  for (const [i, {start, end}] of slots.entries()) {
    const next = slots[i+1]?.start ?? budget;
    const allowed = Math.min(next-end, cap);
    const earnsOffline = enabled && mode !== 'on_return' && (mode !== 'resume_cadence' || next-end >= minimum);
    const stop = end + (earnsOffline ? allowed : 0);
    if (enabled && mode === 'on_return' && i+1 < slots.length && allowed > 0 && allowed >= minimum) {
      const earned = allowed * 5;
      steps[next].returning = round ? earned - earned % 4 : earned;
    }
    for (let tick = start; tick <= stop; tick++) {
      if (mode === 'resume_cadence' && tick === start && tick !== 0) continue;
      if (mode === 'resume_cadence' && tick !== 0) simulated++;
      const phase = mode === 'resume_cadence' ? simulated : tick;
      if (period) {
        if (phase >= first && (phase-first) % period === 0) steps[tick].base = period * 6;
      } else if (tick > start) steps[tick].base = 6;
    }
  }
  return steps;
}

function fundingTime(steps, start, gap, period) {
  for (let tick = start+1; tick < steps.length; tick++) {
    const {base, returning} = steps[tick];
    if (gap <= base) return period ? halfSeconds(tick) : halfSeconds(tick-1).add(q(gap).div(q(12)));
    gap -= base;
    if (gap <= returning) return halfSeconds(tick);
    gap -= returning;
  }
  return null;
}

test('半秒网格逐项核对离线发奖、首笔到账和资金等待', t => {
  let scenarios = 0;
  for (const [firstGap, secondGap] of [[0,0],[0,4],[1,3],[3,1],[4,0],[4,4]])
    for (const cap of [0,1,3,6])
      for (const minimum of [0,1,4])
        for (const enabled of [false,true])
          for (const mode of ['accrual','resume_cadence','on_return'])
            for (const [period,first] of [[0,0],[2,0],[2,1],[3,0],[3,1],[3,3]])
              for (const round of mode==='on_return'?[false,true]:[false]) {
                const secondStart = 3 + firstGap;
                const thirdStart = secondStart + 2 + secondGap;
                const slots = [{start:0,end:3},{start:secondStart,end:secondStart+2},{start:thirdStart,end:thirdStart+2}];
                const budget = thirdStart + 5;
                const settings = {slots,budget,cap,minimum,enabled,mode,period,first,round};
                const expected = incomeReference(settings);
                const context = JSON.stringify(settings);
                const game = {
                  economy:{
                    incomePerSecond:'3',
                    payout:period?{mode:'interval',intervalSeconds:halfSeconds(period).toString(),firstAtSeconds:halfSeconds(first).toString()}:{mode:'continuous'},
                    offlinePayout:{mode,minimumSeconds:halfSeconds(minimum).toString(),ratePerSecond:'2.5',rounding:round?'floor':'none'},
                  },
                  behavior:{mode:'visits'},
                  ruleLibrary:{enabled:true,behavior:{offlineIncome:enabled}},
                };
                const windows = slots.map(({start,end})=>({start:halfSeconds(start),end:halfSeconds(end),earnUntil:halfSeconds(end+cap)}));
                const clock = Core.income.create(game,windows,halfSeconds(budget));
                assert.equal(clock.initial.toString(),credits(expected[0].base).toString(),context);
                for (let tick=1;tick<=budget;tick++) {
                  const from=halfSeconds(tick-1),to=halfSeconds(tick),{base,returning}=expected[tick];
                  assert.equal(clock.between(from,to).toString(),credits(base+returning).toString(),context);
                  assert.equal(clock.between(from,to,false).toString(),credits(returning).toString(),context);
                }
                for (const start of [0,3,secondStart,thirdStart,budget]) {
                  const from=halfSeconds(start),to=halfSeconds(budget);
                  const remaining=expected.slice(start+1);
                  assert.equal(clock.between(from,to).toString(),credits(remaining.reduce((n,x)=>n+x.base+x.returning,0)).toString(),context);
                  const points=remaining.flatMap((x,index)=>period&&x.base?[halfSeconds(start+index+1).toString()]:[]);
                  assert.deepEqual(clock.points(from,to).map(x=>x.toString()),points,context);
                  for (const gap of [1,5,12,37]) {
                    const result=clock.affordable(from,to,credits(gap));
                    assert.equal(result?.toString(),fundingTime(expected,start,gap,period)?.toString(),context);
                  }
                }
                scenarios++;
              }
  t.diagnostic(scenarios+' 组条件，逐段检查收入与最早可购买时间');
});

test('升级顺序按可用项目循环，空顺序使用已启用项目', () => {
  for (const rules of [false,true]) {
    const game = structuredClone(ice);
    const first = {...game.upgrades[0],id:'first',enabled:true,maxLevel:2,costBase:'4',costStep:'0'};
    const second = {...first,id:'second'};
    const off = {...first,id:'off',enabled:false};
    game.upgrades = [off,first,second];
    game.economy.initialCoins = '100';
    if (rules) game.ruleLibrary = Core.rules.initial(game);
    for (const order of [['off','first','second'],['off'],[]]) {
      game.strategy.order=order;
      const run=Core.run(game,42);
      assert.deepEqual(run.purchases.map(row=>row.id),['first','second','first','second']);
      Core.assertResultTrace(run);
    }
  }
});

test('十进制回访时间在日程边界保持精确', () => {
  const game=ruins();
  game.behavior.visitHours=[0,7.1,12.2,18.3];
  assert.deepEqual(Core.schedule(Core.compile(game).behavior,q(86400)).map(slot=>slot.start.toString()),
    ['0','25560','43920','65880']);
  game.behavior.visitHours=[0,7.1,7.2];
  game.behavior.sessionMinutes='6';
  assert.equal(Core.preflight(game).ready,true);
  game.behavior.sessionMinutes='6.001';
  assert.match(Core.preflight(game).issues[0].detail,/不能重叠/);
});

test('事件账本与旧版、新版结果互证，并拒绝篡改后的余额、时点和分项', () => {
  for (const game of [ruins(),structuredClone(ice)]) {
    const result = Core.run(game,42);
    assert.ok(Core.verifyLedger(result));
    Core.assertResultTrace(JSON.parse(JSON.stringify(result)));
    Core.chartData(result);
    assert.ok(result.stages.filter(row=>row.arrival!==null).every(row=>Core.diagnose(result,row.stage).exactTimeAccounted));
    const changed = structuredClone(result);
    changed.events[0].balance = '123456789';
    assert.ok(Core.verifyLedger(changed));
    assert.throws(()=>Core.assertResultTrace(changed),/结算后余额/);
    const wrongTime = structuredClone(result);
    wrongTime.stages[0].passedAt = '123456789';
    assert.throws(()=>Core.assertResultTrace(wrongTime),/第1关的时间汇总/);
    const wrongBattle = structuredClone(result);
    wrongBattle.battles[0].enemyHp = '123456789';
    assert.throws(()=>Core.assertResultTrace(wrongBattle),/分项记录不一致/);
  }
});

test('章末门槛、固定奖章补给与浮点校正对照原版路线', () => {
  const settings={difficulty:'frontier',protocol:'aegis',strategy:'order',auto:true,offline:true,seed:42,physical:12,supplyRate:1};
  const baseline=Meridian.simulate(settings);
  assert.equal(baseline.report.elapsed,454);
  assert.deepEqual(baseline.claimed.map(x=>[x.stage,x.payoutBefore,x.payoutAfter]),[[4,3,8],[8,8,14],[12,14,14]]);
  const paused=Meridian.simulate(settings,{autoMedals:false});
  assert.equal(paused.medalDue,4);
  assert.equal(paused.report.cleared.length,4);
  const fixed=Meridian.simulate(settings,{correctResidual:true});
  assert.equal(fixed.report.elapsed,453);
  const audited=Meridian.inspect({...fixed.report,workshopSimulation:fixed.options});
  assert.equal(audited.evidence.differenceCount,0);
  assert.deepEqual(audited.comparison.different,[]);
  const wrong=structuredClone(baseline.report);
  wrong.battles[0].turns[0].damage++;
  wrong.purchases[0].cost++;
  const damaged=Meridian.audit(wrong);
  assert.ok(damaged.discrepancies.some(row=>row.label.endsWith(' damage')));
  assert.ok(damaged.discrepancies.some(row=>row.label.endsWith('价格')));
});

test('5,000 项能复用字段对应，宽 JSON 在展开前检查大小', async () => {
  const intake=vm.runInNewContext(source('connected-intake.js')+'\nConnectedIntake',{ConnectedCore:Core,structuredClone,TextDecoder,Blob});
  const rows=[['对象','属性','数值'],...Array.from({length:5000},(_,i)=>['角色','项目'+i,'7'])];
  const items=intake.entries([{name:'新表',rows}]);
  const saved=Object.fromEntries(items.map((item,i)=>['旧表|'+item.owner+'|'+item.name,{target:i===2?'player.hp':'',unit:'number'}]));
  const targets=intake.targets(ice),mappings=intake.suggestAll(items,targets,saved);
  assert.equal(mappings.filter(x=>x.reused).length,5000);
  assert.equal(intake.apply(ice,targets,mappings,items).game.player.hp,'7');
  assert.throws(()=>intake.entries([{name:'超过上限',rows:[...rows,rows[1]]}]),/5000项/);
  const sparse=Array.from({length:300},(_,i)=>({['列'+i]:i}));
  assert.throws(()=>intake.fromJSON(sparse),/50000个单元格/);
  assert.equal(intake.entries(intake.fromJSON([{对象:'角色',属性:'生命',数值:80}]))[0].value,80);
  let read=false;
  const oversize={name:'大文件.json',size:256*1024*1024+1,text(){read=true;return '{}';}};
  await assert.rejects(()=>intake.readFile(oversize),/超过256MB/);
  assert.equal(read,false);
  const data={text:'x'.repeat(1024*1024+20)};
  const exported=intake.exportJSON(data);
  assert.equal(exported.size,JSON.stringify(data).length);
  const roundTrip=await intake.readFile(Object.assign(exported,{name:'结果.json'}));
  assert.equal(roundTrip.data.text,data.text);

});

test('大图形限制绘制点，查询和记录分页保留精确明细', () => {
  const elements=new Map();
  const by=id=>{
    if(!elements.has(id))elements.set(id,{clientWidth:700,setAttribute(){},querySelector:selector=>by(id+selector)});
    return elements.get(id);
  };
  const charts=vm.runInNewContext(source('connected-charts.js')+'\nConnectedCharts',{ConnectedCore:Core,document:{getElementById:by}});
  const points=Array.from({length:10001},(_,i)=>({time:String(i),value:String(i===5432?99999:i%300),label:'记录'+i,kind:'purchase'}));
  charts.render('chart',[{name:'测试',points}],{title:'钱包',yLabel:'金币'});
  assert.ok((by('chart').innerHTML.match(/<circle /g)||[]).length<=2001);
  assert.match(by('chart').innerHTML,/记录5432/);
  assert.match(by('chart').innerHTML,/max="10000"/);
  charts.select('chart',9999);
  assert.match(by('chart-value').textContent,/记录9999/);
  const app=source('connected-app.js');
  const render=vm.runInNewContext(app.slice(app.indexOf(' function renderRecordPage('),app.indexOf(' function renderRecords('))+'\nrenderRecordPage',{by});
  render(points.slice(0,201),'rows','pager',(row,index)=>'<p>'+index+'</p>');
  assert.match(by('rows').innerHTML,/<p>99<\/p>$/);
  const next={target:{closest:()=>({dataset:{recordPage:'1'}})}};
  by('pager').onclick(next);
  by('pager').onclick(next);
  assert.equal(by('rows').innerHTML,'<p>200</p>');
  assert.equal(by('pager').querySelector('[data-record-page="1"]').disabled,true);
});

test('重复消耗同一状态时在计算前提示规则错误', () => {
  const game=structuredClone(ice),rules=game.ruleLibrary=Core.rules.initial(game);
  const state={effect:'marker',owner:'player',target:'target',applyAt:'start',duration:'2',maxStacks:1,refresh:'refresh'};
  rules.states=[{...state,id:'wet'},{...state,id:'cold'}];
  rules.reactions=[{id:'freeze',effect:'freeze',duration:'1',states:['wet','cold'],consume:['wet','wet']}];
  const invalid=Core.preflight(game);
  assert.equal(invalid.ready,false);
  assert.match(invalid.issues[0].detail,/不重复的消耗状态/);
  rules.reactions[0].consume=['wet'];
  assert.equal(Core.preflight(game).ready,true);
  Core.assertResultTrace(Core.run(game));
});

function makeFolderCheck() {
  const ctx={ConnectedCore:Core,CONNECTED_EXAMPLE:ruins(),structuredClone,TextDecoder,self:{},
    load:name=>{assert.equal(name,'./子午线.cjs');return Meridian;}};
  return vm.runInNewContext(['connected-v2-editor.js','vendor/js-yaml.min.js','engine-resources.js','connected-intake.js','connected-folder-check.js']
    .map(source).join('\n')+'\n(file,sheets,links)=>folderCheck({file,sheets,links,base:ConnectedV2.blank()})',ctx);
}
const folderFile=x=>new File([JSON.stringify(x)],'config.json');

test('目录检测识别嵌套与平铺属性，缺失单位时停止估算',async()=>{
  const check=makeFolderCheck();
  const stats={player:{hp:100,attack:10,attackIntervalMs:1000},enemy:{hp:30,atk:5,attacksPerSecond:1}};
  assert.match((await check(folderFile(stats))).summary,/获胜 · 3 秒 · 双方剩余生命 85/);
  const flat={player_hp:100,player_attack:20,player_attack_interval_ms:1000,enemy_hp:30,enemy_atk:5,enemy_attacks_per_second:1};
  assert.match((await check(folderFile(flat))).summary,/获胜 · 2 秒 · 双方剩余生命 90/);
  stats.enemy.attackSpeed=1;
  delete stats.enemy.attacksPerSecond;
  const missing=await check(folderFile(stats));
  assert.equal(missing.warning,true);
  assert.match(missing.details[0],/单位/);
  assert.equal(await check(folderFile({theme:'blue'})),null);
  await assert.rejects(()=>check(new File(['{'],'unfinished.json')),/JSON格式有误/);
});

test('目录检测复算项目目标并核对改动后的战报',async()=>{
  const check=makeFolderCheck();
  const trial=structuredClone(ice);
  trial.goals.maxCompletionSeconds='3';
  const result=await check(folderFile(trial));
  assert.match(result.summary,/通关 5 秒 · 未达目标/);
  const {report}=Meridian.simulate({difficulty:'frontier',protocol:'aegis',strategy:'order',auto:true,offline:true,seed:42,physical:12,supplyRate:1});
  const good=await check(folderFile(report));
  assert.match(good.summary,/0 处差异/);
  report.battles[0].turns[0].damage++;
  const bad=await check(folderFile(report));
  assert.equal(bad.warning,true);
  assert.match(bad.details.join(' '),/damage/);
});

test('目录检测只读静态关卡，识别断号与非正生命',async()=>{
  const check=makeFolderCheck();
  const enemy={stage:1,hp:30,attack:2,interval:1000,reward:1,idle:1};
  const extra={...enemy,stage:2,hp:60};
  const src='throw Error("must not run");\nconst setup = '+JSON.stringify({enemies:[enemy]})+
    ';\nsetup.enemies.push(...'+JSON.stringify([extra])+');';
  assert.match((await check(new File([src],'Rules.js'))).summary,/2 关 · 0 处异常/);
  const bad=await check(folderFile({stages:[enemy,{...extra,stage:3,hp:0}]}));
  assert.match(bad.summary,/2 处异常/);
  assert.equal(bad.open,false);
  const sheets=[{name:'备注',rows:[['key','value'],['ui','blue']]},{name:'关卡',rows:[['stage','enemy_hp'],[1,40],[2,50]]}];
  assert.match((await check(new File([],'data.xlsx'),sheets)).summary,/1 \/ 2 张匹配/);
});

const folderStats=()=>({player:{hp:100,attack:10,attackIntervalMs:1000},enemy:{hp:30,atk:5,attacksPerSecond:1}});
test('百分数与绝对值、字段与时间单位冲突时禁止自动计算',async()=>{
  const check=makeFolderCheck(),stats=folderStats();
  stats.player.attack='10%';
  const invalid=await check(folderFile(stats));
  assert.match(invalid.details[0],/百分数/);
  assert.equal(invalid.coverage.used,0);
  const conflict=await check(new File([],'sample.xlsx'),[{name:'混用',rows:[['对象','属性','数值','单位'],['角色','attackIntervalMs',1000,'秒']]}]);
  assert.match(conflict.details[0],/单位列冲突/);
  const legal=folderStats();
  legal.enemy.iceResist='50%';
  assert.equal((await check(folderFile(legal))).warning,false);
});

test('关卡表识别中英文护甲和间隔，包含关卡表的 JSON 继续检查角色',async()=>{
  const check=makeFolderCheck();
  for(const rows of [[{stage:1,hp:60,armor:-100,interval:0}],[{关卡:1,生命:60,护甲:-100,攻击间隔:0}]]){
    const report=await check(folderFile(rows));
    assert.equal(report.warning,true);
    assert.match(report.summary,/2 处异常/);
    assert.match(report.details.join(' '),/armor/);
    assert.match(report.details.join(' '),/interval/);
  }
  const mixed=await check(folderFile({player:{hp:-10},stages:[{stage:1,hp:100}]}));
  assert.match(mixed.summary,/角色生命上限/);
});

test('未支持的战斗机制必须展示覆盖缺口，禁止给出胜负',async()=>{
  const check=makeFolderCheck();
  for(const name of ['dodge','闪避','invincible','未知增伤']){
    const data=folderStats();
    data.enemy[name]='100%';
    const r=await check(folderFile(data));
    assert.ok(r.warning && !r.metrics);
    assert.equal(r.coverage.total,7);assert.equal(r.coverage.recognized,6);assert.equal(r.coverage.used,0);
    assert.ok(r.details.join('').includes(name));
    assert.doesNotMatch(r.summary,/获胜/);
  }
});

test('按全部编号复算，通关和达标分别计数，调整顺序不改变结果',async()=>{
  const check=makeFolderCheck(),trial=structuredClone(ice);
  trial.simulation.seeds=[42,43,44,45,46,47,48,49];
  trial.goals.maxCompletionSeconds='3';
  trial.player.physicalMin='1';trial.player.physicalMax='10';
  const r=await check(folderFile(trial));
  assert.equal(r.metrics['达标组数'],'6 / 8');assert.equal(r.metrics['通关组数'],'8 / 8');
  assert.equal(r.metrics['平均通关耗时'],'2.875 秒');
  assert.equal(r.details.filter(line=>line.startsWith('编号 ')).length,8);
  trial.simulation.seeds.reverse();
  assert.equal((await check(folderFile(trial))).summary,r.summary);
});

test('逐击核对忽略对象键顺序，仍能定位实际值或事件顺序变化',async()=>{
  const check=makeFolderCheck();
  const replay=Core.replay(Core.run(ice,42),1,1);
  const reorder=obj=>Array.isArray(obj)?obj.map(reorder):obj&&typeof obj==='object'?
    Object.fromEntries(Object.entries(obj).reverse().map(([k,v])=>[k,reorder(v)])):obj;
  const changed=reorder(replay);
  assert.equal((await check(folderFile(changed))).warning,false);
  changed.executed.steps.reverse();
  assert.equal((await check(folderFile(changed))).warning,true);
  changed.executed.steps.reverse();changed.executed.battle.playerHp='500';
  assert.equal((await check(folderFile(changed))).warning,true);
});

test('五份来源联动按逐关原值推关，更新后重算，冲突时保留原文件',async()=>{
  const check=makeFolderCheck(),stats=folderStats();
  const stages=[{stage:1,hp:30,reward:10},{stage:2,hp:60,reward:12},{stage:3,hp:90,reward:14}];
  const source=async(path,data)=>({path,parts:(await check(new File([JSON.stringify(data)],path))).parts});
  const components=await Promise.all([source('player.json',stats.player),source('enemy.json',stats.enemy),
    source('stages.json',stages),source('upgrades.json',{physical:{increment:10,maxLevel:1,costBase:10,costStep:0}}),
    source('economy.json',{initialCoins:0,incomePerSecond:0})]);
  const join=parts=>check(null,null,parts);
  const single=await join(components.slice(0,2));
  assert.match(single.summary,/获胜 · 3 秒/);
  const before=await join(components);
  assert.equal(before.metrics['平均通关耗时'],'13 秒');
  assert.equal(before.stageTimes.length,3);
  assert.equal(before.stageTimes[2],6);
  assert.equal(before.coverage.recognized,15);
  assert.equal(before.coverage.used,14);
  assert.equal(before.overridden.length,1);
  assert.match(before.overridden[0],/生命上限/);
  assert.equal(before.metrics['平均支出'],'10 金币');
  assert.equal(before.metrics['战斗胜率'],'100%');
  assert.match(before.metrics['最长停滞'],/第 3 关/);
  assert.equal(Core.run(before.model).completionSeconds,'13');
  const conflict=await join([...components,components[0]]);
  assert.ok(conflict.warning && !conflict.model);assert.match(conflict.summary,/冲突/);
  stages[2].hp=50;components[2]=await source('stages.json',stages);
  const nonlinear=await join(components);
  assert.equal(nonlinear.metrics['平均通关耗时'],'11 秒');assert.equal(nonlinear.model,null);
  stats.player.attack=20;components[0]=await source('player.json',stats.player);
  const after=await join(components);
  assert.equal(after.metrics['平均通关耗时'],'8 秒');
  assert.equal(before.metrics['平均通关耗时'],'13 秒');
});

test('同目录的不同项目编号和版本不允许混合试算',async()=>{
  const check=makeFolderCheck(),stats=folderStats();
  const fragment=async(path,data)=>({path,parts:(await check(new File([JSON.stringify(data)],path))).parts});
  const p=await fragment('player.json',{...stats.player,projectId:'alpha',version:'1'});
  const e=await fragment('enemy.json',{...stats.enemy,projectId:'beta',version:'1'});
  assert.match((await check(null,null,[p,e])).summary,/项目编号冲突/);
  const e2=await fragment('enemy.json',{...stats.enemy,projectId:'alpha',version:'2'});
  assert.match((await check(null,null,[p,e2])).summary,/版本冲突/);
});

test('Unity 和 Godot 只读资源可以关联试算，不执行表达式',async()=>{
 const check=makeFolderCheck();
 const unity='%YAML 1.1\n%TAG !u! tag:unity3d.com,2011:\n--- !u!114 &11400000\nMonoBehaviour:\n  m_Name: Player\n  m_Script: {fileID: 115}\n  hp: 100\n  attack: 10\n  attackIntervalMs: 1000';
 const godot='[gd_resource type="Resource" format=3]\n[resource]\nscript = ExtResource("1")\nhp = 30\natk = 5\nattacks_per_second = 1';
 const read=(name,text)=>check(new File([text],name));
 const links=await Promise.all([['player.asset',unity],['enemy.tres',godot]].map(async([path,t])=>({path,parts:(await read(path,t)).parts})));
 const result=await check(null,null,links);
 assert.equal(result.metrics['战斗用时'],'3 秒');
 await assert.rejects(read('enemy.tres',godot+'\nevasion = calculate()'),/无法静态读取/);
 await assert.rejects(read('player.asset',unity+'\n  hp: 200'),/duplicat/i);
 await assert.rejects(read('player.asset','\0abc'),/二进制/);
 await assert.rejects(read('player.asset',unity+'\n  stats: {fileID: 213}'),/引用/);
});

test('图表刻度使用适当时间单位，保留明细精度和整数关卡', () => {
  const nodes = new Map();
  function by(id) {
    if (!nodes.has(id)) nodes.set(id, {clientWidth:540,setAttribute(){}});
    return nodes.get(id);
  }
  const charts = vm.runInNewContext(source('connected-charts.js')+'\nConnectedCharts',
    {ConnectedCore:Core,document:{getElementById:by}});
  for (const [seconds,unit] of [[.04,'毫秒'],[5,'秒'],[150,'分钟'],[43260,'小时']]) {
    const points = [{time:0,value:0,label:'开始'},{time:seconds,value:2,label:'完成'}];
    charts.render('cgProgressChart',[{name:'试算',points}],{title:'推进',yLabel:'关卡'});
    const svg=by('cgProgressChart').innerHTML;
    assert.ok(svg.includes('游戏时间（'+unit+'）'));
    assert.doesNotMatch(svg,/NaN|Infinity/);
    assert.match(svg,/>1<\/text>/);
    assert.match(svg,/>2<\/text>/);
    charts.select('cgProgressChart',1);
    assert.match(by('cgProgressChart-value').textContent,/完成/);
  }
  charts.render('cgWalletChart',[{name:'对照',dash:true,points:[{time:1,value:123.4567,label:'结余'}]}],
    {title:'钱包',yLabel:'金币'});
  assert.match(by('cgWalletChart').innerHTML,/cg-dashed/);
  assert.match(by('cgWalletChart-value').textContent,/123\.4567/);
});

const contractBase=[
 {id:'escort',name:'护航清障',enemies:[
  [4,{}],[6,{}],[5,{}],[4,{name:'铁幕拦截舰',hp:352,armor:42,attack:30}],[6,{name:'疾风突袭舰',hp:800,attack:30}],[5,{name:'双炮压制舰',hp:360,attack:59}]]},
 {id:'blockade',name:'封锁突破',enemies:[
  [4,{name:'堡垒护卫',hp:345,armor:44}],[5,{name:'过载重炮',hp:370,attack:60}],[6,{name:'装甲信使',hp:760,armor:12,attack:32}],
  [4,{name:'船坞守望者',hp:370,armor:41,attack:32}],[5,{name:'封锁炮台',hp:390,attack:54,armor:22}],[6,{name:'穿梭侦察舰',hp:810,armor:10,attack:28}]]},
 {id:'intercept',name:'中枢截击',enemies:[
  [6,{name:'轻甲快舰',hp:830,armor:7,attack:30}],[4,{name:'重型屏障舰',hp:380,armor:43,attack:32,interval:1800}],
  [5,{name:'脉冲齐射舰',hp:350,attack:61,armor:18}],[6,{name:'装甲逃逸舰',hp:775,armor:14,attack:29}],
  [5,{name:'中枢炮列',hp:370,attack:58,armor:22}],[4,{name:'深层重甲核心',hp:340,armor:46,attack:24,interval:1500}]]},
].map(contract => ({
 ...contract,
 enemies: contract.enemies.map(([stage, changes]) => {
  const enemy = contractTemplates[stage - 1];
  return {...enemy, ...changes, enemyName: changes.name ?? enemy.enemyName};
 }),
}));
let contractResult=null;
const contractLevels={weapon:1,hull:1,aim:1};

function readContractRecord(raw) {
 if (!raw) return null;
 const seconds = raw.fastestSeconds ?? raw.seconds;
 const attempts = raw.fewestAttempts ?? raw.attempts;
 const minHp = raw.highestMinHp ?? raw.minHp;
 const record = {};
 if (Number.isFinite(seconds) && seconds > 0) record.fastestSeconds = seconds;
 if (Number.isInteger(attempts) && attempts >= 6) record.fewestAttempts = attempts;
 if (Number.isFinite(minHp) && minHp >= 0 && minHp <= 1) record.highestMinHp = minHp;
 return Object.keys(record).length ? record : null;
}

function bestContractRecord(completed, previous = {}) {
 return {
  fastestSeconds: Math.min(previous.fastestSeconds ?? Infinity, completed.seconds),
  fewestAttempts: Math.min(previous.fewestAttempts ?? Infinity, completed.attempts),
  highestMinHp: Math.max(previous.highestMinHp ?? 0, completed.minHp),
 };
}

const contractStore=()=>{
 const raw=state.contracts??{},runs=Number.isInteger(raw.runs)&&raw.runs>=0?raw.runs:0,records={};
 for (const contract of contractBase) {
  const record = readContractRecord(raw.records?.[contract.id]);
  if (record) records[contract.id] = record;
 }
 const a=raw.active;const valid=a&&contractBase.some(c=>c.id===a.id)&&Array.isArray(a.order)&&a.order.length===6&&new Set(a.order).size===6&&a.order.every(n=>Number.isInteger(n)&&n>=0&&n<6)&&Number.isInteger(a.next)&&a.next>=0&&a.next<=6&&Number.isInteger(a.attempts)&&a.attempts>=a.next&&Number.isFinite(a.seconds)&&a.seconds>=0&&Number.isFinite(a.minHp)&&a.minHp>=0&&a.minHp<=1;
 // The old save may also contain the last completed run, separate from the fastest run.
 if (valid && a.next === 6 && a.seconds > 0) {
  records[a.id] = bestContractRecord(a, records[a.id]);
 }
 return {runs,records,active:valid?a:null};
};
const contractReady=()=>state.stage>16&&!!wreckProgress().best[6];
const contractEnemy=()=>{
 const active=contractStore().active;if(!active)return null;
 const contract=contractBase.find(c=>c.id===active.id);
 return contract?.enemies[active.order[active.next]]??null;
};
function contractRequest(action,value){
 if(action==='contractStop'&&contractBattle){contractBattle=null;return true;}
 if(!wreckReady()||!contractReady())return false;
 const store=contractStore();
 if(action==='contractStart'){
  const contract=contractBase.find(c=>c.id===value);if(!contract)return false;
  const run=store.runs+1,order=contract.enemies.map((_,i)=>i);
  for(let i=order.length-1;i>0;i--){const j=model.mix(state.seed^run*997^i*701)%(i+1);[order[i],order[j]]=[order[j],order[i]];}
  const before=state.contracts;state.contracts={...store,runs:run,active:{id:value,order,next:0,seconds:0,attempts:0,minHp:1}};
  if(!save()){state.contracts=before;return false;}contractResult=null;return true;
 }
 if(action==='contractFight'){
  const enemy=contractEnemy();if(!enemy)return false;
  const progress=wreckProgress(),stats=wreckStats({...progress,levels:contractLevels},enemy),active=store.active;
  const frames=[{t:0,hp:stats.hp*100,enemyHp:enemy.hp*100}];
  const index=contractBase.findIndex(c=>c.id===active.id);
  const result=model.fight(stats,enemy,model.phase(state.seed,200+index*6+active.next,store.runs),frame=>frames.push(frame));
  contractBattle={enemy,stats,result,frames,ms:0,i:0,duration:Math.min(Math.round(result.seconds*1000),(enemy.limit??60)*1000)};
  contractResult=null;return true;
 }
 return false;
}
function tickContract(delta){
 const b=contractBattle;b.ms=Math.min(b.duration,b.ms+Math.max(0,delta)*state.speed);
 while(b.i+1<b.frames.length&&b.frames[b.i+1].t<=b.ms)b.i++;
 if(b.ms<b.duration)return;
 const win=b.result.win&&Math.round(b.result.seconds*1000)<=b.duration,frame=b.frames[b.i];
 const store=contractStore(),active={...store.active,attempts:store.active.attempts+1};
 if(win){active.next++;active.seconds+=b.duration/1000;active.minHp=Math.min(active.minHp,frame.hp/100/b.stats.hp);}
 const records={...store.records};
 if (win && active.next === 6) {
  records[active.id] = bestContractRecord(active, records[active.id]);
 }
 const before=state.contracts;state.contracts={...store,active,records};
 const persisted=save();if(!persisted)state.contracts=before;
 contractResult={outcome:!persisted?'存档失败':win?'胜利':b.result.seconds*1000>b.duration?'超时':b.result.outcome,seconds:b.duration/1000,hp:frame.hp/100,maxHp:b.stats.hp,enemyHp:frame.enemyHp/100,maxEnemyHp:b.enemy.hp};
 contractBattle=null;
}
function contractSnapshot(){
 const store=contractStore(),b=contractBattle,frame=b?.frames[b.i],enemy=contractEnemy();
 return {unlocked:contractReady(),active:store.active,enemy,records:store.records,
  list:contractBase.map(c=>({id:c.id,name:c.name})),result:contractResult,
  battle:b?{ms:b.ms,hp:frame.hp/100,maxHp:b.stats.hp,enemyHp:frame.enemyHp/100,maxEnemyHp:b.enemy.hp}:null};
}
const requestBeforeContracts=nativeGame.request;
nativeGame.request=(action,value)=>{
 if(ad && action!=='adClose')return false;
 if(action.startsWith('contract'))return contractRequest(action,value);
 if(contractBattle && action!=='adStart' && action!=='adClose')return false;
 const progress=state.contracts;
 const accepted=requestBeforeContracts(action,value);
 if(accepted&&action==='sample'){state.contracts=progress;contractBattle=null;contractResult=null;save();}
 return accepted;
};
const tickBeforeContracts=nativeGame.tick;
nativeGame.tick=delta=>{if(ad)return;if(contractBattle)tickContract(delta);else tickBeforeContracts(delta);};
const snapshotBeforeContracts=nativeGame.snapshot;
nativeGame.snapshot=()=>{const data=JSON.parse(snapshotBeforeContracts());data.contracts=contractSnapshot();data.directOwned=hasDirectSupply();return JSON.stringify(data);};
const restoreBeforeContracts=nativeGame.restoreJSON;
nativeGame.restoreJSON=json=>{const ok=restoreBeforeContracts(json);if(ok){contractBattle=null;contractResult=null;}return ok;};

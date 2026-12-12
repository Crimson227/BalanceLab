const fs = require('node:fs'),
  vm = require('node:vm');
function meridian() {
  const ctx = vm.createContext({ nativeInitialSave: null, nativeWrite: () => true });
  for (const name of ['Rules', 'BattleDisplay', 'Commerce', 'WreckRoute', 'Contracts', '舰炮轨迹'])
    vm.runInContext(fs.readFileSync(__dirname + '/game/' + name + '.js', 'utf8'), ctx);
  return vm.runInContext(
    `(()=>{
    const original=setup.enemies.map(x=>({...x})),finish=finishBattle;
    let rows,last;
    finishBattle=result=>{
      const stage=state.stage,attempts=state.attempt+1;
      finish(result);
      if(result.win){
        rows.push({stage,seconds:(state.clock-last)/1000,clock:state.clock/1000,wallet:state.wallet,
          levels:{...state.levels},attempts,rank:model.rank(state.levels),price:nextPrice(0)});
        last=state.clock;
      }
    };
    return ({params,seed,policy,n,session,gap})=>{
      rows=[];last=0;
      state={...fresh(),policy,seed,auto:true};battle=null;ad=null;cooldown=0;
      for(let i=0;i<n;i++){
        const x=original[i],e=setup.enemies[i];
        for(const key of ['hp','reward','idle']){
          const factor=params[key+(i+1)] ?? params[key] ?? 1;
          e[key]=Math.max(1,Math.round(x[key]*factor));
        }
      }
      for(let i=0;rows.length<n && i<50000;i++)nativeGame.tick(5000);
      if(rows.length<n)throw Error('campaign horizon exceeded');
      return rows.slice(0,n).map(r=>({...r,calendar:r.clock+Math.floor((r.clock*1000-1)/(session*1000))*gap}));
    }
  })()`,
    ctx,
  );
}
const World = require('./game/snake.cjs');
function snake({ params, seed, policy, n }, Engine = World) {
  // Fixed stream of encounters. Each step tests a fresh sector with one drop.
  let x = seed;
  const random = () => (x = (Math.imul(1664525, x) + 1013904223) >>> 0) / 4294967296;
  const w = new Engine(),
    s = { alive: true, player: policy !== 'bot', tl: 2, x: 0, y: 0, eatPulse: 0 };
  Object.assign(w, { snakes: [s], eatFx: [], playerEatBurst: 0 });
  w.updateScale(s);
  let count = 0;
  return Array.from({ length: n }, (_, i) => {
    const sz = 4 + random() * 8,
      d = random() * (policy === 'dense' ? 26 : 40);
    const food = { x: d, y: 0, sz, alive: true, drop: true, val: sz * 0.0026 * params.value };
    w.forEachSectorNear = (x, y, r, visit) => visit({ foods: [food] });
    w.eat();
    count += Number(!food.alive);
    return { stage: i + 1, length: s.tl, speed: s.ssp, caught: count, turn: s.scang };
  });
}
module.exports = { meridian, snake };
if (require.main === module) {
  const run = meridian(),
    workshop = require('./workshop.cjs');
  require('node:readline')
    .createInterface({ input: process.stdin })
    .on('line', (line) => {
      const jobs = JSON.parse(line);
      try {
        console.log(
          JSON.stringify(
            jobs.map((j) =>
              j.game === 'snake' ? snake(j) : j.game === 'workshop' ? workshop(j) : run(j),
            ),
          ),
        );
      } catch (err) {
        console.log(JSON.stringify({ error: err.message }));
      }
    });
}

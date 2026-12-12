const wreckRoute = [
  {name:'断舷哨站',enemyName:'铸甲守卫',module:'rail',reward:3,
    hp:235,attack:26,armor:35,penetration:2,interval:1500},
  {name:'炮列坟场',enemyName:'残骸重炮舰',module:'shield',reward:3,
    hp:540,attack:35,armor:4,penetration:4,interval:1500},
  {name:'漂移信标',enemyName:'疾速侦察舰',module:'targeting',reward:4,limit:12,
    hp:625,attack:22,armor:0,penetration:1,interval:1150},
  {name:'封锁船坞',enemyName:'装甲封锁舰',module:'rail',reward:5,
    hp:320,attack:29,armor:40,penetration:6,interval:1850},
  {name:'死寂电池',enemyName:'双联炮台舰',module:'shield',reward:6,
    hp:350,attack:58,armor:20,penetration:7,interval:1800},
  {name:'沉眠核心',enemyName:'信标核心舰',module:'targeting',reward:8,limit:15,
    hp:755,attack:31,armor:8,penetration:4,interval:1550},
];
const contractTemplates = wreckRoute.map(enemy => ({...enemy}));
// The tide campaign runs in its own engine and save file.
const tideOpening = [
 ['雾港来信','旧港巡检艇','子午线号恢复中继的那天，退休船长闻秋收到一封迟到六年的离港申请。你登上她的打捞船听潮号，一起返回已经封港的老家。','巡检艇让开航道。申请上没有姓名，只有一枚夜班工章。'],
 ['沉箱浅滩','打桩炮台','沉箱在退潮后露出一角。闻秋知道里面有老港区的图纸，可打桩炮台还在朝所有靠岸的船射击。','图纸上的宿舍早已拆光，地下泵房却仍在用电。'],
 ['浮标三响','航标清理艇','一只浮标正被清理艇拖走。它每隔三秒敲一下，和申请上的夜班暗号相同。赶在它沉底前截住清理艇。','你把浮标捞上甲板，里面的电线一直通向海床。'],
 ['电缆沟','铺缆装甲车','听潮号循线潜入电缆沟。铺缆车把海床当成施工区，要用碎石盖住最后一段线。','线头接上一部值班电话。听筒里有人问：「今天谁接班？」'],
 ['夜班总机','旧港警戒炮','总机房的警戒炮挡住了去路。闻秋用旧工号接通电话，却只能听见水声。','电话那头传来敲击。闻秋在航图背面记下方位，那里本该早已填平。'],
 ['票务沉箱','回收巡航艇','载着旧票机的沉箱正在下沉。巡航艇封锁了吊点。你得在最后一只浮筒脱落前把它拖回来。','票机吐出一张刚盖过章的泊位票：第七码头，夜班尚未交班。']
];
tideOpening.forEach(([name, enemyName, briefing, debrief], i) =>
  Object.assign(wreckRoute[i], {name, enemyName, briefing, debrief}));
// Heavy-gun reloads need enough time even after a defensive opening build.
wreckRoute[2].limit = 16;
wreckRoute[5].limit = 19;
wreckRoute.push(
  {name:'第七码头',enemyName:'拆船拖轮',module:'rail',reward:5,hp:420,attack:32,armor:38,penetration:5,interval:1850,
   briefing:'泊位票上的呼号来自第七码头。闻秋刚把听潮号靠上去，拆船拖轮便钩住了船尾。她让你别动引擎，转炮打它的绞盘。',
   debrief:'绞盘脱落。闻秋从水里捞起一只饭盒，盖上刻着三个字：三号泵。她认得那是弟弟的字。'},
  {name:'锚链井',enemyName:'铆甲封井机',module:'rail',reward:5,hp:490,attack:31,armor:52,penetration:5,interval:1750,
   briefing:'井口被六层旧锚链焊死。听潮号以前专钻这种铆甲，闻秋让你顺着她炮口留下的豁口开火。井下有人用扳手跟着炮声数数。',
   debrief:'第六层钢板掉进黑水。通讯里总算听清了人声：「夜班十八人，在三号泵房。水已经到第二级台阶了。」'},
  {name:'溢流管',enemyName:'截流快艇',module:'targeting',reward:5,limit:12,hp:610,attack:29,armor:1,penetration:5,interval:1050,
   briefing:'泵房的水流进了溢流管。一艘无人快艇正拖着堵头往管口跑。闻秋报出它进弯的时间：十二秒。',
   debrief:'堵头擦过弯道，跌进缓冲网。泵房的水位第一次降了半格。对面报了十七个名字，最后一个人还在外面。'},
  {name:'潜钟泊位',enemyName:'潜钟护桩舰',module:'shield',reward:6,hp:670,attack:51,armor:14,penetration:7,interval:1580,
   briefing:'第十八个人守着一口只能从外面锁上的潜水钟。守桩舰仍把靠近的救援艇当成盗采船。他说：「我手还按在锁柄上，你们慢慢来。」',
   debrief:'守桩舰熄火，潜水钟浮上来。锁柄上只挂着一只手套。闻秋认出那人的习惯，沿手套上的引绳放出了探灯。'},
  {name:'倒灌闸门',enemyName:'闸底覆甲车',module:'rail',reward:6,hp:660,attack:45,armor:55,penetration:8,interval:1720,
   briefing:'引绳绕过闸门，尽头的人卡在检修梯上。整扇门有三十吨，硬拖会把梯子一起扯断。先拆掉压住门轴的覆甲车。',
   debrief:'门轴终于松动。闻秋把救生索递下去，等到绳那头回敲三下，才肯把拖钩收紧。十八个人，全在船上。'},
  {name:'末班渡口',enemyName:'封港浮台',module:'shield',reward:8,limit:30,hp:1010,attack:52,armor:28,penetration:8,interval:1600,
   briefing:'听潮号拖着潜水钟抵达出口，封港浮台却开始回收航标。还有三十秒，渡口就要合拢。这一次，是十八个人一起给你报距离。',
   debrief:'潜水钟擦着闸沿驶进晨光。闻秋在第七码头的旧账簿上划掉十八笔欠费，把最后一行留给你：「末班已到，全员下船。」'}
);

// Six more voyages, each ending at a named vessel or installation.
const tideChapters = [
 ['熄灯海峡', [
 ['逆流电报','测深无人艇','夜班工人还没走下跳板，港里的灯依次熄了。最后一盏灯发来电报，请听潮号带一盒备用灯芯出港。','报务员认出发信船的手法。守灯人每次都会把句号多敲一下。'],
 ['灯芯仓','封仓装甲驳','库房进水。打穿装甲驳的锁板，才能趁灯芯还干着把它们搬出来。','二十七盒灯芯，只有一盒的封蜡完整。闻秋把它揣进怀里。'],
 ['折桅标','漂标回收艇','雾里三根折桅都在反光，回收艇正拖走真正的航标。','拖缆断开，航标转正，指向海图上一片空白。'],
 ['玻璃雨','碎冰炮船','旧灯罩被风暴打碎，玻璃片夹在冰里。闻秋让你跟着碎冰炮船的尾流前进。','你在碎冰里看见一束很细的黄光，像有人拿手电照着水底。'],
 ['灯座下方','压舱警戒塔','海底那盏灯还在旋转。警戒塔扣住了它的底座，救援索绕不上去。','底座松开，一艘顶着灯塔的双体船缓缓浮起。'],
 ['守灯人','锁港重吊舰','守灯船「引灯号」的右舷还挂在吊钩上。灯座每转一圈，她就朝你亮一次舷灯。','吊钩落海。引灯号换上新灯芯，船长阿栎第一次开口：「下段航路，我来照。」']]],
 ['白盐车站', [
 ['退潮列车','脱轨牵引机','盐滩上有一列运水车正在倒溜。阿栎把灯照到车尾，那里竟系着摇篮。','列车停住，摇篮里塞满了沿岸人家交来的空水瓶。'],
 ['量水桥','计量哨舰','桥头的机械哨把空瓶算成满载，又开出一张过路费。闻秋把拖钩挂到它的秤梁上。','秤梁下埋着一根偷接的水管。'],
 ['盐白岔道','封轨炮车','水管沿岔道通向废站。炮车在铁轨上来回推着一堆新盐。','扒开盐堆，下面是这星期才铺的枕木。'],
 ['冷凝棚','巡棚装甲车','棚里收集的淡水足够几百人用，出口却被焊死。屋顶上的警灯已经转了起来。','第一股淡水流进盐地，孩子们拿空瓶排成一队。'],
 ['翻车台','转辙快艇','转辙艇正把最后一车水引向海里。阿栎给你照出轨缝里的扳手。','货车冲上正确的支轨，整条线却只剩下一格电。'],
 ['盐井机车','盐井重型机车','闻秋要把听潮号的拖索当联轴器。机车失控的车头还在往井里冲。','车头被拖回站台。水车开走前，司机把一张海底电网图递上了船。']]],
 ['无声电网', [
 ['零号变电所','检修哨艇','电网图上的零号站没有门。阿栎记得，在旧船厂，零号通常指水面以下。','站门浮出水面，里面的值班凳还热着。'],
 ['陶瓷街','绝缘履带车','陶瓷套管一路碎到了居民区。履带车在碎片上打滑，炮口却朝着还亮灯的窗口。','你关掉配电箱，街上先是一黑，随后亮起一排蜡烛。'],
 ['悬空跨线','跨线巡航艇','两截断缆在潮里摆荡。得在巡航艇剪断余缆前，把它们拖回塔上。','线路接通。一段录音重复着同一句话：请先撤离南岸。'],
 ['铅封室','铅封守卫','守卫把换班员锁在屋里。门外的数字还在往上跳。','铅封破开，换班员把一页发黄的撤离名单推给你。'],
 ['盲区开关','隔离装甲舰','引灯号发现一只没画在图上的开关。隔离舰把自己的船腹压在开关井上。','电压降到安全线，南岸电台传来第一声试音。'],
 ['脉冲母机','母线维修舰','母机每隔几秒强行重启整片海域。你得在重启前打掉它的供电臂。','阿栎在开关上挂了一把真锁。电台里有人问：当年南岸的船，究竟去了哪？']]],
 ['失名船队', [
 ['南岸名册','档案浮卫','名册被装进会自行返港的浮箱。浮卫以为你要偷走它。','十八个名字旁边，各盖着一枚不同的船章。'],
 ['双影航标','折光侦察艇','有两队影子同时经过灯区。阿栎转动灯罩，只有一队影子在水上留下尾迹。','跟上尾迹，你们找到了一条没有航标的撤离航道。'],
 ['空舱回音','空壳护卫舰','护卫舰用扬声器播放人群声。闻秋关掉接收机，改用拖索敲击船壳。','第三舱传来两声回敲。一名老电工在里面守了一夜。'],
 ['封存坞','横闸炮塔','老电工指给你看闸门后的船底：每条船都刻着母港和原名。','闸门沉下去，第一排船名在灯下露出来。'],
 ['废纸风带','焚档快船','焚档船把撤离记录吹进风里。阿栎拿灯光领着你横切过去。','半焦的纸上还能拼出一个日期，正好是港口宣布全员失踪的那天。'],
 ['编号零零','无名领航舰','领航舰拒绝回港，因为它的登记号早已注销。它要把船队带回雾里。','引擎熄火，老电工爬上舰桥，亲手把旧名字刷回船首。']]],
 ['浮城迁徙', [
 ['系泊广场','缆桩机兵','南岸居民要把浮屋拖进港里。第一栋屋子的系泊链还冻在广场下面。','屋子开始移动。窗边的老人把花盆从外沿搬进来。'],
 ['浮床医院','隔离巡舰','医院还剩三张病床无法搬动。巡舰正按旧规程封闭病区。','护士把三张床一起绑在甲板上，请你开慢一点。'],
 ['温室弯','割缆快艇','温室拖队转弯时，割缆艇从玻璃棚的倒影里钻了出来。','最后一根缆绳保住了。船员从甲板上捡起一颗熟透的番茄。'],
 ['低桥孔','压桥工程驳','引灯号的灯塔太高，过不去桥孔。工程驳还在往桥面加配重。','阿栎放倒灯塔，温室里的人举起手灯，替她照过了这一段。'],
 ['背风锚地','走锚重舰','走锚的巨舰正顺风撞向刚停好的浮屋。闻秋把听潮号横在两者之间。','巨舰搁浅。医院的三盏床头灯，稳稳亮在背风面。'],
 ['最后一户','拆迁指挥舰','拆迁舰追着一栋始终没起锚的小屋。屋主坚持等邮船来取最后一袋信。','信袋吊上甲板。最后一户熄了灶火，跟船队一起离开南岸。']]],
 ['开港日', [
 ['退信分拣台','分拣机械艇','邮袋里有一封写给六年前港务长的信。机械艇要把所有逾期件送进碎纸槽。','信封上写着：如果你收到这封信，就替我们开一次港。'],
 ['回航潮尺','潮尺校准舰','主港潮尺高报了两米。校准舰拒绝接受手测水深。','闻秋把一根沾着淤泥的铅锤挂在值班窗边。'],
 ['六码头钟','报时炮塔','开港要六码头同时鸣钟，旧炮塔却把钟声判作警报。','六口钟终于敲在同一拍，远处的船一齐鸣笛。'],
 ['防波堤缺口','沉箱装甲舰','最后一块沉箱堵住防波堤。拖船要你在它们拉紧钢索时拆掉装甲盖。','沉箱侧倒，潮水从一个船身宽的缺口涌进来。'],
 ['交班信号','封港信使','封港信使仍携带着六年前的最后一道命令。赶在它靠岸前截住它。','阿栎把命令送进电台。播音员在末尾加了两个字：作废。'],
 ['第一班渡轮','港门司令塔','司令塔还有一组独立电池。门外，第一班渡轮已经解开了系缆。','港门向两侧退开。闻秋回到旧站台买了两张票。这一回，票上印着今天。']]]
];
const tideEncounters = {
 rail: {hp:720, attack:43, armor:58, penetration:8, interval:1760},
 shield: {hp:800, attack:49, armor:12, penetration:10, interval:1480},
 targeting: {hp:930, attack:38, armor:4, penetration:7, interval:1120, limit:22}
};
const tidePatterns = [
 ['targeting','rail','targeting','shield','rail','shield'],
 ['shield','rail','rail','shield','targeting','rail'],
 ['targeting','shield','targeting','rail','rail','shield'],
 ['rail','targeting','shield','rail','targeting','rail'],
 ['rail','shield','targeting','rail','shield','shield'],
 ['targeting','rail','shield','rail','targeting','shield']
];
tideChapters.forEach(([chapter, stages], arc) => {
 stages.forEach(([name, enemyName, briefing, debrief], index) => {
  const module = tidePatterns[arc][index], base = tideEncounters[module];
  const flagship = index === 5, growth = 1 + .10*arc + .018*index;
  wreckRoute.push({...base, name, enemyName, briefing, debrief, module, chapter, flagship,
   reward:flagship ? 10 : 5, hp:Math.round(base.hp*growth*(1.65+.12*arc)*(flagship?1.27:1)),
   attack:Math.round(base.attack*(1.06+.095*arc)*(flagship?1.10:1)),
   armor:base.armor + (module === 'rail' ? 3*arc : arc)});
 });
});
wreckRoute.slice(0,12).forEach((sector,index) => {sector.chapter = index<6?'雾港来信':'末班渡口';});

const wreckTracks = ['weapon','hull','aim'];
const wreckFrame = {weapon:3,hull:2,aim:1};
const wreckModulePower = 8;
const wreckModuleEffects = {
  rail:'提高攻击与穿透',
  shield:'增加舰体与护甲',
  targeting:'缩短出手间隔，提高暴击伤害',
};
const wreckRefits = {
  'rail-refit':{
    base:'rail', name:'重型破甲线圈',
    skill:'穿透 +26、攻击 −2、出手间隔增加 20%',
    apply:stats=>({...stats,attack:stats.attack-2,penetration:stats.penetration+26,interval:Math.round(stats.interval*1.2)}),
  },
  'shield-refit':{
    base:'shield', name:'重型偏转护盾',
    skill:'舰体 +112、护甲 +7、出手间隔增加 20%',
    apply:stats=>({...stats,hp:stats.hp+112,armor:stats.armor+7,interval:Math.round(stats.interval*1.2)}),
  },
  'targeting-refit':{
    base:'targeting', name:'精密追猎火控',
    skill:'出手间隔缩短 28%（最低 0.4 秒）、暴伤 +26 个百分点。轻弹攻击 +3，敌舰每 2 点护甲额外削弱 1 点攻击。',
    apply:(stats,enemy)=>({...stats,attack:Math.max(1,stats.attack+3-Math.floor(enemy.armor/2)),
      interval:Math.max(400,Math.round(stats.interval*0.72)),critMultiplier:stats.critMultiplier+26}),
  },
};
const wreckTrialCount = 6;
let wreckBattle = null;
let contractBattle = null;
let wreckResult = null;
const isWreckRefit = id => typeof id==='string' && Object.hasOwn(wreckRefits,id);
const isWreckModule = (id,refit) => typeof id==='string' && (Object.hasOwn(modules,id) || state.dutyOwned&&isWreckRefit(id));

function wreckProgress() {
  const saved = state.wreck;
  const best = {};
  let earned = 0;
  for (let id = 1; id <= wreckRoute.length; id++) {
    const seconds = saved?.best?.[id];
    if (Number.isFinite(seconds) && seconds > 0 && seconds <= (wreckRoute[id-1].limit ?? 60)) {
      best[id] = seconds;
      earned += wreckRoute[id-1].reward;
    }
  }
  const levels = {};
  let spent = 0;
  for (const track of wreckTracks) {
    const rank = saved?.levels?.[track];
    levels[track] = Number.isInteger(rank) && rank >= 0 && rank <= 12 ? rank : 0;
    spent += levels[track] * (levels[track]+1);
  }
  const refit = state.dutyOwned && isWreckRefit(saved?.refit) ? saved.refit : null;
  const module = isWreckModule(saved?.module,refit) ? saved.module : 'rail';
  return {best,levels,module,refit,signal:saved?.signal==='cover'?'cover':'light',scrap:Math.max(0,earned-spent)};
}

function wreckStatus(id, progress) {

  
  if (progress.best[id]) return 'cleared';
  return id === 1 || progress.best[id-1] ? 'ready' : 'previous';
}

const wreckCost = level => 2 * (level+1);
const wreckReady = () => !battle && !ad && !wreckBattle && !contractBattle;

function wreckStats(progress,enemy) {
  const levels = Object.fromEntries(wreckTracks.map(track=>[track,wreckFrame[track]+progress.levels[track]]));
  const base = model.player(levels);
  const refit = wreckRefits[progress.module];
  return refit ? refit.apply(base,enemy) : moduleStats(base,progress.module,wreckModulePower);
}

function fittedWreck(refit) {
  return {...wreckProgress(),refit,module:refit};
}

function saveWreck(progress) {
  const previous = state.wreck;
  state.wreck = progress;
  if (save()) return true;
  state.wreck = previous;
  return false;
}

function startWreck(id, progress) {
  if (!Number.isInteger(id) || id < 1 || id > wreckRoute.length) return false;
  if (!['ready','cleared'].includes(wreckStatus(id,progress))) return false;
  const enemy = wreckRoute[id-1];
  const base = wreckStats(progress,enemy);
  const escorted = id > 18 && progress.best[18];
  const tuned = id > 12 && progress.module === enemy.module;
  const stats = {...base,penetration:base.penetration+(escorted && progress.signal==='light'?12:0),
    armor:base.armor+(escorted && progress.signal==='cover'?8:0),attack:Math.round(base.attack*1.7*(tuned?1.28:1)),interval:Math.round(base.interval*1.65)};
  const frames = [{t:0,hp:stats.hp*100,enemyHp:enemy.hp*100,hits:0,crits:0}];
  const result = model.fight(stats,enemy,model.phase(state.seed,id+100,1),frame=>frames.push(frame));
  const duration = Math.min(Math.round(result.seconds*1000),(enemy.limit ?? 60)*1000);
  wreckResult = null;
  wreckBattle = {id,stats,frames,result,duration,ms:0,i:0,module:progress.module};
  return true;
}

function tickWreck(delta) {
  const sortie = wreckBattle;
  sortie.ms = Math.min(sortie.duration,sortie.ms+Math.max(0,delta)*state.speed);
  while (sortie.i+1 < sortie.frames.length && sortie.frames[sortie.i+1].t <= sortie.ms) sortie.i++;
  if (sortie.ms < sortie.duration) return;

  const withinLimit = Math.round(sortie.result.seconds*1000) <= sortie.duration;
  const win = withinLimit && sortie.result.win;
  let outcome = withinLimit ? sortie.result.outcome : '超时';
  let earned = 0;
  if (win && !sortie.trial) {
    const progress = wreckProgress();
    const previous = progress.best[sortie.id];
    const seconds = sortie.duration/1000;
    if (!previous || seconds < previous) {
      progress.best[sortie.id] = seconds;
      if (!saveWreck(progress)) outcome = '存档失败';
      else if (!previous) earned = wreckRoute[sortie.id-1].reward;
    }
  }
  const frame = sortie.frames[sortie.i];
  wreckResult = {id:sortie.id,...(sortie.trial ? {module:sortie.module} : {}),outcome,seconds:sortie.duration/1000,earned,trial:sortie.trial??false,baseline:sortie.baseline??null,
    hp:frame.hp/100,maxHp:sortie.stats.hp,enemyHp:frame.enemyHp/100,maxEnemyHp:wreckRoute[sortie.id-1].hp};
  wreckBattle = null;
}

function wreckRequest(action,value) {
  if(action==='wreckTry'&&wreckReady()&&state.stage>16&&isWreckRefit(value)){return startWreckTrial(value);}
  if (action === 'wreckStop' && wreckBattle) { wreckBattle = null; return true; }
  if (!wreckReady()) return false;
  const progress = wreckProgress();
  if (action === 'wreckRebuild') {
    return saveWreck({...progress, levels:{weapon:0,hull:0,aim:0}});
  }
  if (action === 'wreckSignal' && progress.best[18] && ['cover','light'].includes(value)) {
    return saveWreck({...progress,signal:value});
  }
  if (action === 'wreckFight') return startWreck(value,progress);
  if (action === 'wreckModule' && isWreckModule(value,progress.refit)) {
    progress.module = value;
    return saveWreck(progress);
  }
  if (action === 'wreckUpgrade' && wreckTracks.includes(value)) {
    if (progress.levels[value] >= 12 || progress.scrap < wreckCost(progress.levels[value])) return false;
    progress.levels[value]++;
    return saveWreck(progress);
  }
  return false;
}

function wreckSnapshot() {
  const progress = wreckProgress();
  const current = wreckBattle;
  const frame = current?.frames[current.i];
  const refitOptions = Object.entries(wreckRefits).map(([id,{name,skill}])=>({id,name,skill}));
  return {
    unlocked:state.stage > 16,
    signal:progress.signal, scrap:progress.scrap,levels:progress.levels,module:progress.module,refit:progress.refit,refitOptions,
    ownedRefits:state.dutyOwned?Object.keys(wreckRefits):[],
    moduleOptions:[
      ...Object.entries(modules).map(([id,{name}])=>({id,name,skill:wreckModuleEffects[id]})),
      ...refitOptions.filter(()=>state.dutyOwned),
    ],
    sectors:wreckRoute.map((sector,index)=>({id:index+1,...sector,trial:index<wreckTrialCount,
      status:wreckStatus(index+1,progress),best:progress.best[index+1]??null})),
    canPrepare:wreckReady(),
    battle:current ? {id:current.id,trial:current.trial??false,module:current.module??progress.module,ms:current.ms,hp:frame.hp/100,maxHp:current.stats.hp,
      enemyHp:frame.enemyHp/100,maxEnemyHp:wreckRoute[current.id-1].hp} : null,
    result:wreckResult,
  };
}

const requestBeforeWreck = nativeGame.request;
const snapshotBeforeWreck = nativeGame.snapshot;
const tickBeforeWreck = nativeGame.tick;
const restoreBeforeWreck = nativeGame.restoreJSON;

nativeGame.request = (action,value) => {
  if (action.startsWith('wreck')) return wreckRequest(action,value);
  if (wreckBattle && action!=='adStart' && action!=='adClose') return false;
  const accepted = requestBeforeWreck(action,value);
  if (accepted && action === 'sample') wreckResult = null;
  return accepted;
};

nativeGame.tick = delta => {
  if (wreckBattle) tickWreck(delta);
  else tickBeforeWreck(delta);
};

nativeGame.snapshot = () => {
  const snapshot = JSON.parse(snapshotBeforeWreck());
  snapshot.wreck = wreckSnapshot();
  snapshot.showOpeningNotice = state.stage >= 5 && state.openingNoticeClosed !== true;
  return JSON.stringify(snapshot);
};

nativeGame.restoreJSON = json => {
  const restored = restoreBeforeWreck(json);
  if (restored) { wreckBattle = null; wreckResult = null; }
  return restored;
};

function startWreckTrial(refit){
 const id=['rail','shield','targeting'].indexOf(wreckRefits[refit].base)+4;
 const enemy=contractTemplates[id-1],levels={weapon:1,hull:1,aim:1};
 const stats=wreckStats({levels,module:refit},enemy),normal=wreckStats({levels,module:enemy.module},enemy);
 const phase=model.phase(state.seed,id+100,1),frames=[{t:0,hp:stats.hp*100,enemyHp:enemy.hp*100}];
 const result=model.fight(stats,enemy,phase,f=>frames.push(f));
 const baseline=model.fight(normal,enemy,phase);
 wreckResult=null;wreckBattle={id,stats,frames,result,duration:Math.min(Math.round(result.seconds*1000),(enemy.limit??60)*1000),ms:0,i:0,module:refit,trial:true,baseline:{outcome:baseline.outcome,seconds:baseline.seconds,hp:baseline.hp}};
 return true;
}

// A recorded escort contact. Both replays use the same one-point budget and
// firing phase, even when revisited with a veteran flagship or a different save.
nativeGame.hideOpeningNotice = () => {
  if (state.stage < 5) return false;
  if (state.openingNoticeClosed === true) return true;
  const prior = state;
  state = {...state, openingNoticeClosed:true};
  if (save()) return true;
  state = prior;
  return false;
};

nativeGame.openingTrial = (preset = 'aim') => {
  if (state.stage < 5 || !tracks.includes(preset)) return 'null';
  const enemy = {hp:145, armor:3, attack:65, penetration:4, interval:3800};
  const levels = {...model.initial(), [preset]:1};
  const stockStats = model.player(levels);
  const refit = wreckRefits['shield-refit'];
  const phase = model.phase(42, 5, 1);

  function simulate(stats) {
    const frames = [{ms:0, hp:stats.hp, enemyHp:enemy.hp, incoming:0, outgoing:0}];
    const {win, outcome, seconds, hp, enemyHp} = model.fight(stats, enemy, phase, frame => {
      frames.push({
        ms:frame.t, hp:frame.hp/100, enemyHp:frame.enemyHp/100,
        incoming:frame.incoming/100, outgoing:frame.outgoing/100,
      });
    });
    return {win, outcome, seconds, maxHp:stats.hp, maxEnemyHp:enemy.hp, hp, enemyHp, frames};
  }

  const stock = simulate(stockStats);
  const shield = simulate(refit.apply(stockStats, enemy));
  // Pick the first finish rather than comparing two different points in time.
  const compareMs = Math.round(Math.min(stock.seconds, shield.seconds)*1000);
  const hpAtCompare = run => run.frames.filter(frame => frame.ms <= compareMs).pop().hp;
  return JSON.stringify({
    enemyName:'中继站外哨重炮', enemyIntervalMs:enemy.interval, shieldName:refit.name,
    stock, shield, compareMs, stockAtCompare:hpAtCompare(stock), shieldAtCompare:hpAtCompare(shield),
  });
};

nativeGame.importPreviousSide = raw => {
  let old;
  try { old = JSON.parse(raw)?.state?.wreck; } catch { return false; }
  if (!old?.best || !old.levels) return false;
  const current = wreckProgress();
  const best = {...current.best};
  let previousCount = 0;
  for (let id=1; id<=wreckRoute.length; id++) {
    const seconds = old.best[id];
    if (!(Number.isFinite(seconds) && seconds>0 && seconds<=(wreckRoute[id-1].limit??60))) break;
    best[id] = Math.min(best[id]??Infinity,seconds);
    previousCount++;
  }
  const previousLevels = wreckTracks.map(track => old.levels[track]);
  const spent = previousLevels.reduce((sum,rank)=>sum+rank*(rank+1),0);
  const earned = wreckRoute.slice(0,previousCount).reduce((sum,sector)=>sum+sector.reward,0);
  const preferOld = previousCount >= Object.keys(current.best).length && previousCount>0
    && previousLevels.every(rank=>Number.isInteger(rank)&&rank>=0&&rank<=12) && spent <= earned;
  const levels = preferOld ? old.levels : current.levels;
  const module = preferOld && isWreckModule(old.module,current.refit) ? old.module : current.module;
  return saveWreck({...current,best,levels,module,signal:preferOld && old.signal==='cover' ? 'cover' : current.signal});
};

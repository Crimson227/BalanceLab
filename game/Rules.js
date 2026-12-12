const nativeFields = new Map();
function nativeField(id) {
  if (!nativeFields.has(id)) nativeFields.set(id,{style:{},hidden:false,disabled:false,textContent:''});
  return nativeFields.get(id);
}

'use strict';

const STAGE_COUNT = 40;
const GATES = new Map([[12,1],[16,2],[22,1],[28,2],[34,1],[40,2]]);
const TRACKS = ['weapon','hull','aim'];
const LABELS = {weapon:'火力', hull:'装甲', aim:'校准'};
const RETRY_SECONDS = 2;
const TICK_SECONDS = 5;
const MAX_MS = 60_000;
const METER = 10_000;
const initial = () => ({weapon:0,hull:0,aim:0});

function player(levels) {
  return {
    attack: 18 + 6 * levels.weapon,
    hp: 110 + 30 * levels.hull,
    armor: 3 + 3 * levels.hull,
    penetration: 1 + 2 * levels.weapon,
    interval: Math.max(470, 1100 - 95 * levels.aim),
    critRate: Math.min(4000, 1200 + 350 * levels.aim),
    critMultiplier: 150 + 6 * levels.aim,
    regenCents: 50 + 35 * levels.hull,
  };
}
const rank = levels => TRACKS.reduce((total,id)=>total+levels[id],0);
const price = levels => Math.round(34 * 1.085 ** rank(levels));
function choice(levels, policy) {
  const order = {
    balanced: TRACKS,
    output: ['weapon','aim','weapon','hull'],
    defense: ['hull','weapon','hull','aim'],
  }[policy];
  return order[rank(levels) % order.length];
}
function buy(levels, policy) {
  const id = choice(levels,policy);
  return {...levels,[id]:levels[id]+1};
}
function hit(attack, armor, penetration, multiplier = 100) {
  return Math.max(100, attack * multiplier - Math.max(0,armor-penetration) * 100);
}

function fight(stats, enemy, initialMeter, observe) {
  let meter=initialMeter, hp=stats.hp*100, enemyHp=enemy.hp*100;
  let t=0, playerAt=stats.interval, enemyAt=enemy.interval, regenAt=1000, crits=0, hits=0;
  const deadline=enemy.limitMs??MAX_MS;
  while(t<deadline && hp>0 && enemyHp>0) {
    t=Math.min(playerAt,enemyAt,regenAt,deadline);
    let outgoing=0, incoming=0, mitigated=0, critical=false;
    if(playerAt===t) {
      meter+=stats.critRate;
      const crit=meter>=METER;
      if(crit){crits++;meter-=METER;}
      const before=enemyHp;
      enemyHp=Math.max(0,enemyHp-hit(stats.attack,enemy.armor,stats.penetration,crit?stats.critMultiplier:100));
      outgoing=before-enemyHp;
      critical=crit;
      hits++;
      playerAt+=stats.interval;
    }
    if(enemyAt===t) {
      const opening=t<(enemy.chargeMs??0);
      const firstHeavy=enemy.firstHeavyAttack && !opening && t-enemy.interval<enemy.chargeMs;
      const attack=opening?Math.min(enemy.attack,enemy.openingAttack):firstHeavy?enemy.firstHeavyAttack:enemy.attack;
      const before=hp;
      hp=Math.max(0,hp-hit(attack,stats.armor,enemy.penetration));
      incoming=before-hp;
      mitigated = Math.min(before, attack * 100) - incoming;
      enemyAt+=enemy.interval;
    }
    if(regenAt===t) {
      if(hp>0) hp=Math.min(stats.hp*100,hp+stats.regenCents);
      regenAt+=1000;
    }
    observe?.({t,hp,enemyHp,hits,crits,outgoing,incoming,mitigated,critical});
  }
  return {win:hp>0&&enemyHp===0, outcome:hp===0?(enemyHp===0?'同归于尽':'战败'):enemyHp===0?'胜利':'超时',
    seconds:t/1000, hp:hp/100, enemyHp:enemyHp/100, hits, crits};
}
function mix(value) {
  let x=value>>>0;
  x=Math.imul(x^(x>>>16),0x21f0aaad);
  x=Math.imul(x^(x>>>15),0x735a2d97);
  return (x^(x>>>15))>>>0;
}
function phase(seed, stage, attempt) {
  return mix(seed ^ Math.imul(stage,0x9e3779b9) ^ Math.imul(attempt,0x85ebca6b)) % METER;
}

function simulate(enemies, {seed=42, policy='balanced', reward='free', beforeGate=16} = {}) {
  let levels=initial(), wallet=0, elapsed=0, paid=false;
  const rows=[];
  for(const enemy of enemies) {
    const stage=enemy.stage;
    const before=elapsed;
    const row={stage,gate:enemy.gate,attempts:[],purchases:[],wait:0,adTime:0,bonusGold:0,arrivalCoins:wallet};
    const upgrade=()=>{
      const cost=price(levels), id=choice(levels,policy);
      wallet-=cost;
      levels=buy(levels,policy);
      row.purchases.push({id,attribute:LABELS[id],cost,at:elapsed,levels:{...levels}});
    };
    while(wallet>=price(levels)) upgrade();
    if(reward==='prepay' && stage===beforeGate && !paid) {
      wallet+=enemy.idle*12;
      row.bonusGold+=enemy.idle*12;
      paid=true;
      while(wallet>=price(levels)) upgrade();
    }
    row.firstLevels={...levels};
    let ad=false;
    for(let attempt=1;attempt<=24;attempt++){
      const result=fight(player(levels),enemy,phase(seed,stage,attempt));
      elapsed+=result.seconds;
      row.attempts.push({...result,levels:{...levels}});
      if(result.win){wallet+=enemy.reward;break;}
      elapsed+=RETRY_SECONDS;
      if(reward==='ad'&&enemy.gate&&!ad){
        ad=true;
        elapsed+=15;
        row.adTime+=15;
        wallet+=enemy.idle*4;
        row.bonusGold+=enemy.idle*4;
      }
      if(reward==='pay'&&stage===beforeGate&&!paid){
        paid=true;
        wallet+=enemy.idle*12;
        row.bonusGold+=enemy.idle*12;
      }
      if(wallet<price(levels)) {
        const ticks=Math.ceil((price(levels)-wallet)/enemy.idle);
        row.wait+=ticks*TICK_SECONDS;
        elapsed+=ticks*TICK_SECONDS;
        wallet+=ticks*enemy.idle;
      }
      while(wallet>=price(levels)) upgrade();
    }
    row.cleared=row.attempts.at(-1).win;
    row.firstLoss=!row.attempts[0].win;
    row.elapsed=elapsed;
    row.gap=elapsed-before;
    row.wallet=wallet;
    rows.push(row);
    if(!row.cleared) break;
  }
  return {seed,policy,reward,rows,elapsed,complete:rows.length===enemies.length&&rows.at(-1).cleared};
}

const model={STAGE_COUNT,GATES,TRACKS,initial,player,rank,price,choice,buy,fight,simulate,mix,METER,phase};

const setup = {"enemies":[{"stage":1,"armor":2,"penetration":0,"interval":1850,"gate":"普通","hp":74,"attack":8,"idle":4,"referenceRank":0,"referenceBreakthrough":0,"reward":8},{"stage":2,"armor":2,"penetration":0,"interval":2425,"gate":"普通","hp":89,"attack":14,"idle":4,"referenceRank":0,"referenceBreakthrough":0,"reward":11},{"stage":3,"armor":3,"penetration":0,"interval":1850,"gate":"普通","hp":86,"attack":14,"idle":4,"referenceRank":0,"referenceBreakthrough":0,"reward":15},{"stage":4,"armor":3,"penetration":0,"interval":1080,"gate":"普通","hp":131,"attack":18,"idle":4,"referenceRank":1,"referenceBreakthrough":1,"reward":16},{"stage":5,"armor":3,"penetration":4,"interval":1850,"gate":"普通","hp":134,"attack":6,"idle":4,"referenceRank":1,"referenceBreakthrough":1,"reward":16},{"stage":6,"armor":4,"penetration":0,"interval":1625,"gate":"普通","hp":132,"attack":10,"idle":4,"referenceRank":1,"referenceBreakthrough":1,"reward":16},{"stage":7,"armor":4,"penetration":0,"interval":2150,"gate":"普通","hp":134,"attack":15,"idle":4,"referenceRank":2,"referenceBreakthrough":2,"reward":18},{"stage":8,"armor":4,"penetration":6,"interval":2000,"gate":"普通","hp":137,"attack":14,"idle":4,"referenceRank":2,"referenceBreakthrough":2,"reward":18},{"stage":9,"armor":5,"penetration":0,"interval":2150,"gate":"普通","hp":150,"attack":19,"idle":5,"referenceRank":3,"referenceBreakthrough":3,"reward":19},{"stage":10,"armor":5,"penetration":4,"interval":1625,"gate":"普通","hp":153,"attack":15,"idle":5,"referenceRank":3,"referenceBreakthrough":3,"reward":19},{"stage":11,"armor":5,"penetration":1,"interval":1375,"gate":"普通","hp":212,"attack":16,"idle":5,"referenceRank":4,"referenceBreakthrough":4,"reward":21},{"stage":12,"armor":1,"penetration":3,"interval":1780,"gate":"小卡","hp":274,"attack":37,"idle":26,"referenceRank":4,"referenceBreakthrough":5,"reward":26},{"stage":13,"armor":6,"penetration":9,"interval":2000,"gate":"普通","hp":213,"attack":8,"idle":6,"referenceRank":5,"referenceBreakthrough":5,"reward":22},{"stage":14,"armor":6,"penetration":6,"interval":1625,"gate":"普通","hp":216,"attack":13,"idle":6,"referenceRank":5,"referenceBreakthrough":5,"reward":22},{"stage":15,"armor":3,"penetration":8,"interval":2850,"gate":"普通","hp":243,"attack":28,"idle":6,"referenceRank":6,"referenceBreakthrough":6,"reward":24},{"stage":16,"armor":2,"penetration":1,"interval":3025,"gate":"大卡","hp":1319,"attack":34,"idle":37,"referenceRank":6,"referenceBreakthrough":8,"reward":33},{"stage":17,"armor":7,"penetration":1,"interval":2425,"gate":"普通","hp":320,"attack":23,"idle":7,"referenceRank":8,"referenceBreakthrough":8,"reward":29},{"stage":18,"armor":8,"penetration":1,"interval":1625,"gate":"普通","hp":317,"attack":23,"idle":7,"referenceRank":8,"referenceBreakthrough":8,"reward":29},{"stage":19,"armor":8,"penetration":1,"interval":2425,"gate":"普通","hp":372,"attack":24,"idle":8,"referenceRank":9,"referenceBreakthrough":9,"reward":31},{"stage":20,"armor":8,"penetration":12,"interval":2150,"gate":"普通","hp":378,"attack":18,"idle":8,"referenceRank":9,"referenceBreakthrough":9,"reward":31},{"stage":21,"armor":9,"penetration":2,"interval":1625,"gate":"普通","hp":459,"attack":26,"idle":8,"referenceRank":10,"referenceBreakthrough":10,"reward":34},{"stage":22,"armor":4,"penetration":5,"interval":1660,"gate":"小卡","hp":513,"attack":54,"idle":28,"referenceRank":10,"referenceBreakthrough":11,"reward":42,"limitMs":18500},{"stage":23,"armor":9,"penetration":18,"interval":2425,"gate":"普通","hp":473,"attack":14,"idle":9,"referenceRank":11,"referenceBreakthrough":11,"reward":37},{"stage":24,"armor":10,"penetration":2,"interval":2000,"gate":"普通","hp":551,"attack":28,"idle":9,"referenceRank":12,"referenceBreakthrough":12,"reward":40},{"stage":25,"armor":10,"penetration":2,"interval":3150,"gate":"普通","hp":559,"attack":33,"idle":9,"referenceRank":12,"referenceBreakthrough":12,"reward":40},{"stage":26,"armor":10,"penetration":18,"interval":2425,"gate":"普通","hp":567,"attack":22,"idle":9,"referenceRank":12,"referenceBreakthrough":12,"reward":40},{"stage":27,"armor":11,"penetration":5,"interval":1850,"gate":"普通","hp":671,"attack":33,"idle":10,"referenceRank":13,"referenceBreakthrough":13,"reward":43},{"stage":28,"armor":10,"penetration":0,"interval":1720,"gate":"大卡","hp":1576,"attack":46,"idle":20,"referenceRank":13,"referenceBreakthrough":15,"reward":58,"limitMs":56000},{"stage":29,"armor":11,"penetration":2,"interval":2425,"gate":"普通","hp":824,"attack":31,"idle":12,"referenceRank":15,"referenceBreakthrough":15,"reward":51},{"stage":30,"armor":12,"penetration":3,"interval":2150,"gate":"普通","hp":821,"attack":34,"idle":12,"referenceRank":15,"referenceBreakthrough":15,"reward":51},{"stage":31,"armor":12,"penetration":22,"interval":2000,"gate":"普通","hp":953,"attack":13,"idle":13,"referenceRank":16,"referenceBreakthrough":16,"reward":55},{"stage":32,"armor":12,"penetration":3,"interval":2425,"gate":"普通","hp":965,"attack":38,"idle":13,"referenceRank":16,"referenceBreakthrough":16,"reward":55},{"stage":33,"armor":13,"penetration":3,"interval":1850,"gate":"普通","hp":978,"attack":40,"idle":14,"referenceRank":17,"referenceBreakthrough":17,"reward":60},{"stage":34,"combatTimePercent":35,"incomePeriodMs":1000,"armor":9,"penetration":3,"interval":1660,"gate":"小卡","hp":904,"attack":82,"idle":31,"referenceRank":17,"referenceBreakthrough":18,"reward":74},{"stage":35,"armor":13,"penetration":25,"interval":2850,"gate":"普通","hp":1230,"attack":18,"idle":15,"referenceRank":18,"referenceBreakthrough":18,"reward":65},{"stage":36,"armor":14,"penetration":25,"interval":2150,"gate":"普通","hp":1384,"attack":18,"idle":16,"referenceRank":19,"referenceBreakthrough":19,"reward":70},{"stage":37,"armor":14,"penetration":25,"interval":2150,"gate":"普通","hp":1401,"attack":14,"idle":16,"referenceRank":19,"referenceBreakthrough":19,"reward":70},{"stage":38,"armor":14,"penetration":25,"interval":2850,"gate":"普通","hp":1418,"attack":27,"idle":16,"referenceRank":19,"referenceBreakthrough":19,"reward":70},{"stage":39,"armor":15,"penetration":20,"interval":2000,"gate":"普通","hp":1436,"attack":30,"idle":18,"referenceRank":20,"referenceBreakthrough":20,"reward":77},{"stage":40,"armor":0,"penetration":16,"interval":2000,"gate":"大卡","hp":3699,"attack":44,"idle":35,"incomePeriodMs":2000,"referenceRank":20,"referenceBreakthrough":22,"reward":103,"limitMs":35000}],"video":{"id":"30/15","seconds":30,"bonus":65,"minimum":15},"voucher":{"id":"2x45","count":2,"seconds":45,"minimum":35},"gear":[{"id":"rail","power":6},{"id":"shield","power":6},{"id":"targeting","power":6}],"duty":20,"firstOffer":"duty","samples":{"pack":{"stage":16,"policy":"balanced","seed":42,"wallet":44,"levels":{"weapon":2,"hull":2,"aim":2}},"final":{"stage":40,"policy":"balanced","seed":42,"wallet":132,"levels":{"weapon":7,"hull":7,"aim":6}},"mid":{"stage":28,"policy":"hull","seed":42,"wallet":87,"levels":{"weapon":1,"hull":11,"aim":0}}}};
const expansionMaps=[{"start":41,"end":52,"elite":46,"name":"幽潮残环","hue":164,"tint":"69dfce","art":16,"objective":"穿过残环的回声舰群，打开幽潮闸门。","victory":"幽潮闸门已开启","ships":["潮痕巡逻艇","回声信标","回廊截击艇","磁锚驳舰","暗礁疾袭舰","回声督战舰","潮沟巡洋舰","环带护卫舰","裂波炮台","深潮重舰","闸口铁卫","幽潮闸卫"]},{"start":53,"end":64,"elite":58,"name":"灰烬航带","hue":94,"tint":"ffb56b","art":28,"objective":"冲破灰烬炮列，摧毁熔核舰的封锁线。","victory":"灰烬封锁已解除","ships":["炭尘侦察艇","熔渣护送舰","余烬高速艇","灰墙装甲舰","炉口巡洋舰","焦土重炮舰","烟幕阵列舰","余火拦截舰","熔流巡航舰","锻造执勤舰","铸核重卫","熔核母舰"]},{"start":65,"end":76,"elite":70,"name":"镜海走廊","hue":233,"tint":"a6bdff","art":40,"objective":"越过折射哨线，关闭镜海信号塔。","victory":"镜海信号塔已关闭","ships":["碎镜斥候","棱镜哨舰","迅光游击艇","反射甲板舰","银湾巡逻舰","折光猎巡舰","镜墙护航舰","低轨镜舟","月弧快舰","对映阵列舰","空镜重卫","镜海观测塔"]},{"start":77,"end":88,"elite":82,"name":"黑曜壁垒","hue":291,"tint":"c9a7ff","art":16,"objective":"逐段突破重甲防线，夺下黑曜壁垒。","victory":"黑曜壁垒已夺下","ships":["尖玻璃巡逻舰","矿脊护航舰","暗门拦截艇","石幕甲胄舰","重门哨舰","黑曜攻城舰","深井守备舰","构壁巡洋舰","裂岩突击舰","方尖阵列舰","壁心铁阵舰","黑曜壁垒舰"]},{"start":89,"end":100,"elite":94,"name":"终夜灯塔","hue":354,"tint":"fa99b9","art":100,"objective":"穿过终夜警戒阵，夺回航标主核心。","victory":"终夜航标已重新点亮","ships":["暮色斥候","长夜巡逻舰","追星拦截舰","灯塔甲盾舰","航标护卫舰","夜幕破阵舰","幽光巡弋舰","夜钥阵列舰","天幕穿梭舰","真空重巡舰","最后警戒舰","终夜主核心"]},{"start":101,"end":112,"elite":106,"name":"裂日星峡","art":16,"hue":15,"tint":"ffbe8e","objective":"沿岩脊航行，击破守在峡口的折日屏障。","victory":"裂日星峡航线已贯通","ships":["折光哨艇","熔岩浮标","炎脊战舟","火线护卫","岬口巡舰","裂日猎舰","防辉巡洋舰","耀斑突击艇","岩脊护航舰","熔沿战列舰","峡口重卫","折日屏障舰"]},{"start":113,"end":124,"elite":118,"name":"苍雾海盆","art":28,"hue":194,"tint":"82cfed","objective":"追踪雾中的雷达脉冲，夺回海盆中继站。","victory":"苍雾中继站已复通","ships":["雾标艇","湿潮巡逻舰","雾脊斥候","折流炮艇","蓝闪护卫","云幕观测舰","海盆护航舰","暗潮穿梭艇","云隙巡洋舰","深雾重巡","雾眼增援舰","苍雾中继母舰"]},{"start":125,"end":136,"elite":130,"name":"锈环造船坞","art":40,"hue":49,"tint":"e7aa76","objective":"沿废弃船坞前进，阻止重装舰队完成集结。","victory":"锈环舰队集结已中断","ships":["引缆艇","铆甲船","锚链截击艇","铁轨护卫","坞门炮舰","铁臂维修舰","转炉驱逐舰","钢缆巡洋舰","机坞破门舰","锈桥战列舰","岸机重卫","锈坞堡垒舰"]},{"start":137,"end":148,"elite":142,"name":"流萤航列","art":100,"hue":148,"tint":"98efc1","objective":"跟上迁徙舰列，拆除封锁航道的信标。","victory":"流萤航列已脱离封锁","ships":["萤石信标","流光侦察艇","飞荧穿梭机","冷光随卫","荧带护航舰","浮光截击舰","跟航巡洋舰","信号复读舰","荧线冲锋舰","流火增援舰","灯列重卫","萤阵指挥舰"]},{"start":149,"end":160,"elite":154,"name":"霜棱极廊","art":28,"hue":212,"tint":"acc9ff","objective":"穿越冻结的补给线，重启极廊航路。","victory":"霜棱极廊补给线已重启","ships":["霜线巡逻艇","冰轨引航机","晶纹哨舰","雪沟炮舰","冻原护卫舰","霜棱重炮舰","冰幕中继舰","银霜驱逐舰","冷脊主炮舰","极廊巡洋舰","永冻哨站","霜冠舰"]},{"start":161,"end":172,"elite":166,"name":"余震断层","art":16,"hue":325,"tint":"ff9caf","objective":"穿过持续震荡的渡口，夺取断层稳定器。","victory":"余震断层已稳定","ships":["裂层浮标","回波巡逻舰","浮岩截击艇","断层护航舰","长波轻巡","余震督战舰","震源拖航艇","折跃拦截舰","断崖巡洋舰","波峰主炮舰","稳定器护卫","断层震源舰"]},{"start":173,"end":184,"elite":178,"name":"铜雨长堤","art":40,"hue":58,"tint":"ffd893","objective":"突破长堤的密集炮火，为运输船打开通道。","victory":"铜雨运输通道已开放","ships":["雨线斥候","泊位巡逻艇","雨幕截击艇","铜鳞护卫","成排炮艇","铜雨炮列舰","雨水护航舰","长堤驱逐舰","浮栈巡洋舰","远堤列炮舰","堤头铁卫","铜堤镇守舰"]},{"start":185,"end":196,"elite":190,"name":"倒影回廊","art":100,"hue":263,"tint":"cbafff","objective":"辨别回廊中的虚假目标，找到指挥舰所在。","victory":"倒影回廊信号已清除","ships":["虚影哨艇","反相侦察艇","返照快船","对相护卫","影幕后勤舰","逆镜侦测舰","双影截击艇","反射巡洋舰","重影护航舰","倒光列阵舰","环镜铁卫","逆相指挥舰"]},{"start":197,"end":208,"elite":202,"name":"零轨哨垒","art":16,"hue":177,"tint":"8ef1df","objective":"沿最后一条补给轨道进攻，摧毁外层哨垒。","victory":"零轨外层防线已解除","ships":["零轨浮标","长距侦察艇","贴轨穿梭舰","轨线护卫舰","补给牵引舰","轨道截击舰","哨垒增援艇","静默护航舰","空轨巡洋舰","裂隙主炮舰","零轨铁卫","零轨门卫舰"]},{"start":209,"end":220,"elite":214,"name":"弧光禁区","art":220,"hue":330,"tint":"ffc9ef","objective":"逼近禁区中心，终止弧光舰的封锁。","victory":"弧光禁区已解除封锁","ships":["弧线巡艇","余辉信标","跳弧拦截舰","充能护卫舰","禁区巡舰","高压猎巡舰","反涌重巡舰","不灭护航舰","长弧突击舰","护核战列舰","弧光近卫","弧光奇点舰"]},{"start":221,"end":232,"elite":226,"name":"回声星门","art":16,"hue":191,"tint":"89e4e2","objective":"穿过仍在发射求援信号的封锁航道。","victory":"回声星门已开启","ships":["回音侦察艇","回音引航艇","回音护航艇","折讯巡逻舰","折讯列炮舰","鹦声巡猎舰","听潮近卫舰","听潮追光艇","听潮巡洋舰","棱镜装甲舰","棱镜火力舰","回声棱镜舰"]},{"start":233,"end":244,"elite":238,"name":"赤砂外港","art":28,"hue":32,"tint":"ffb78c","objective":"扫清沙云里的炮群，夺回外港引航权。","victory":"赤砂外港已恢复通航","ships":["砂幕侦察艇","砂幕引航艇","砂幕护航艇","赤岸巡逻舰","赤岸列炮舰","赤岸截追舰","砾阵近卫舰","砾阵追光艇","砾阵巡洋舰","红砧装甲舰","红砧火力舰","赤砂炮台母舰"]},{"start":245,"end":256,"elite":250,"name":"无帆星海","art":100,"hue":216,"tint":"aad4ff","objective":"沿废弃帆站寻找仍可用的跃迁出口。","victory":"跃迁出口已定位","ships":["空帆侦察艇","空帆引航艇","空帆护航艇","系缆巡逻舰","系缆列炮舰","裂帆掠击舰","背风近卫舰","背风追光艇","背风巡洋舰","失帆装甲舰","失帆火力舰","无帆指挥舰"]},{"start":257,"end":268,"elite":262,"name":"玄砧熔带","art":40,"hue":305,"tint":"ffacad","objective":"打穿熔带锚地的装甲哨舰。","victory":"熔带锚地已夺回","ships":["铁渣侦察艇","铁渣引航艇","铁渣护航艇","炉心巡逻舰","炉心列炮舰","熔脊重巡舰","热铠近卫舰","热铠追光艇","热铠巡洋舰","黑锤装甲舰","黑锤火力舰","玄砧铸舰"]},{"start":269,"end":280,"elite":274,"name":"冷晕回环","art":16,"hue":163,"tint":"a6f2e3","objective":"绕开冷晕内侧的伏击航线。","victory":"冷晕回环已贯通","ships":["霜迹侦察艇","霜迹引航艇","霜迹护航艇","白脊巡逻舰","白脊列炮舰","白脊截击舰","环隙近卫舰","环隙追光艇","环隙巡洋舰","冷晕装甲舰","冷晕火力舰","冷晕破环舰"]},{"start":281,"end":292,"elite":286,"name":"琥珀航塔","art":28,"hue":43,"tint":"ffd981","objective":"沿接力航塔逐段恢复舰队联络。","victory":"琥珀航塔已恢复联络","ships":["灯锚侦察艇","灯锚引航艇","灯锚护航艇","蜜光巡逻舰","蜜光列炮舰","窄束斥候舰","窄束近卫舰","窄束追光艇","窄束巡洋舰","远炬装甲舰","远炬火力舰","琥珀导引母舰"]},{"start":293,"end":304,"elite":298,"name":"岚心井","art":40,"hue":107,"tint":"b9f5b6","objective":"下探风眼内部，切断干扰器供能。","victory":"岚心井干扰已解除","ships":["井沿侦察艇","井沿引航艇","井沿护航艇","涡喉巡逻舰","涡喉列炮舰","井沿猎舰","无风近卫舰","无风追光艇","无风巡洋舰","旋核装甲舰","旋核火力舰","岚心旋核舰"]},{"start":305,"end":316,"elite":310,"name":"碎月背面","art":100,"hue":239,"tint":"b6b7ff","objective":"清除月背峡谷里的拦路炮艇。","victory":"碎月背面的封锁已解除","ships":["月砂侦察艇","月砂引航艇","月砂护航艇","暮影巡逻舰","暮影列炮舰","月背突击舰","背弧近卫舰","背弧追光艇","背弧巡洋舰","环山装甲舰","环山火力舰","碎月背弧舰"]},{"start":317,"end":328,"elite":322,"name":"蓝焰阵列","art":220,"hue":258,"tint":"98b8ff","objective":"摧毁阵列的交错火力与总控舰。","victory":"蓝焰阵列主炮已停转","ships":["蓝芯侦察艇","蓝芯引航艇","蓝芯护航艇","等离巡逻舰","等离列炮舰","等离子猎舰","火篱近卫舰","火篱追光艇","火篱巡洋舰","重燃装甲舰","重燃火力舰","蓝焰编阵舰"]},{"start":329,"end":340,"elite":334,"name":"双日岬","art":28,"hue":15,"tint":"ffc5a0","objective":"沿阴影带接近封锁日岬的旗舰。","victory":"双日岬出口已打开","ships":["昼影侦察艇","昼影引航艇","昼影护航艇","日珥巡逻舰","日珥列炮舰","日珥追猎舰","热潮近卫舰","热潮追光艇","热潮巡洋舰","辉冠装甲舰","辉冠火力舰","双日耀斑舰"]},{"start":341,"end":352,"elite":346,"name":"雾港残城","art":40,"hue":210,"tint":"a8dbc8","objective":"逐段穿过城防残骸之间的低轨航线。","victory":"雾港低轨航线已打通","ships":["雾锚侦察艇","雾锚引航艇","雾锚护航艇","空街巡逻舰","空街列炮舰","城垛截道舰","城垛近卫舰","城垛追光艇","城垛巡洋舰","钟楼装甲舰","钟楼火力舰","雾港钟楼舰"]},{"start":353,"end":364,"elite":358,"name":"潮汐暗河","art":16,"hue":187,"tint":"8edde9","objective":"循引力潮逆流而上，解除河口拦截。","victory":"潮汐暗河河口已解封","ships":["浅滩侦察艇","浅滩引航艇","浅滩护航艇","潜波巡逻舰","潜波列炮舰","逆潮猎鱼舰","逆潮近卫舰","逆潮追光艇","逆潮巡洋舰","渡口装甲舰","渡口火力舰","暗河渡口舰"]},{"start":365,"end":376,"elite":370,"name":"沉钟星带","art":100,"hue":280,"tint":"d7c0ff","objective":"穿越正在失去轨道的沉钟卫星群。","victory":"沉钟星带通道已确认","ships":["落锤侦察艇","落锤引航艇","落锤护航艇","坠环巡逻舰","坠环列炮舰","坠环截击舰","静钟近卫舰","静钟追光艇","静钟巡洋舰","鸣栓装甲舰","鸣栓火力舰","沉钟镇压舰"]},{"start":377,"end":388,"elite":382,"name":"玻璃陨原","art":220,"hue":318,"tint":"ffc4ed","objective":"在陨光下辨认护卫队的实舰。","victory":"玻璃陨原护卫已击溃","ships":["折光侦察艇","折光引航艇","折光护航艇","白晶巡逻舰","白晶列炮舰","晶锋穿刺舰","晶锋近卫舰","晶锋追光艇","晶锋巡洋舰","透阵装甲舰","透阵火力舰","棱镜阵心舰"]},{"start":389,"end":400,"elite":394,"name":"奔雷散盘","art":28,"hue":79,"tint":"e6eb91","objective":"穿过分散炮列，在雷盘中央汇合。","victory":"奔雷散盘已失去指挥","ships":["雷屑侦察艇","雷屑引航艇","雷屑护航艇","漏电巡逻舰","漏电列炮舰","飞弧突击舰","飞弧近卫舰","飞弧追光艇","飞弧巡洋舰","电轮装甲舰","电轮火力舰","奔雷巨轮舰"]},{"start":401,"end":412,"elite":406,"name":"云崖高轨","art":16,"hue":228,"tint":"b3cbff","objective":"登上高轨平台，解除对低轨编队的压制。","victory":"云崖高轨炮群已停火","ships":["云脚侦察艇","云脚引航艇","云脚护航艇","浮梯巡逻舰","浮梯列炮舰","云梁伏击舰","云梁近卫舰","云梁追光艇","云梁巡洋舰","天台装甲舰","天台火力舰","高轨投矛舰"]},{"start":413,"end":424,"elite":418,"name":"黑盐王环","art":40,"hue":-42,"tint":"f2b699","objective":"从外壁裂缝进入王环，击穿最后一层重装防线。","victory":"黑盐王环外壁已破","ships":["盐风侦察艇","盐风引航艇","盐风护航艇","黑盐巡逻舰","黑盐列炮舰","黑盐重锤舰","甲刺近卫舰","甲刺追光艇","甲刺巡洋舰","环冠装甲舰","环冠火力舰","王环铁棘舰"]},{"start":425,"end":436,"elite":430,"name":"三重曙光","art":100,"hue":42,"tint":"ffd99a","objective":"在三组晨昏信标之间接近旗舰。","victory":"三重曙光信标已接通","ships":["一线侦察艇","一线引航艇","一线护航艇","晨昏巡逻舰","晨昏列炮舰","第三晨星舰","临界近卫舰","临界追光艇","临界巡洋舰","重曙装甲舰","重曙火力舰","曙光三棱舰"]},{"start":437,"end":448,"elite":442,"name":"遥星边界","art":220,"hue":244,"tint":"bfb8ff","objective":"穿过最后一排侦听站，进入长夜。","victory":"遥星边界已越过","ships":["针列侦察艇","针列引航艇","针列护航艇","听远巡逻舰","听远列炮舰","边界先遣舰","绝站近卫舰","绝站追光艇","绝站巡洋舰","断门装甲舰","断门火力舰","遥星断门舰"]},{"start":449,"end":460,"elite":454,"name":"长夜尽头","art":460,"hue":0,"tint":"ffe3a0","objective":"穿过无光航道，击沉守在远征终点的方尖舰。","victory":"长夜航道现已贯通","ships":["离光侦察艇","离光引航艇","离光护航艇","空穹巡逻舰","空穹列炮舰","长夜前哨舰","余烬近卫舰","余烬追光艇","余烬巡洋舰","终灯装甲舰","终灯火力舰","长夜方尖舰"]}];
setup.enemies.push(...[{"stage":41,"gate":"普通","attack":43,"armor":15,"penetration":7,"interval":1200,"hp":468,"reward":37,"idle":23,"limitMs":26000},{"stage":42,"gate":"普通","attack":52,"armor":28,"penetration":7,"interval":1300,"hp":459,"reward":42,"idle":23,"limitMs":27000},{"stage":43,"gate":"普通","attack":50,"armor":22,"penetration":7,"interval":1275,"hp":523,"reward":47,"idle":23,"limitMs":28000},{"stage":44,"gate":"普通","attack":52,"armor":38,"penetration":8,"interval":1350,"hp":554,"reward":40,"idle":24,"limitMs":29000},{"stage":45,"gate":"普通","attack":52,"armor":23,"penetration":8,"interval":1050,"hp":752,"reward":46,"idle":24,"limitMs":26000},{"stage":46,"gate":"小卡","attack":89,"armor":28,"penetration":8,"interval":1480,"hp":1424,"reward":69,"idle":63,"limitMs":29000},{"stage":47,"gate":"普通","attack":48,"armor":24,"penetration":8,"interval":1125,"hp":504,"reward":43,"idle":27,"limitMs":28000},{"stage":48,"gate":"普通","attack":47,"armor":22,"penetration":8,"interval":1150,"hp":627,"reward":49,"idle":27,"limitMs":29000},{"stage":49,"gate":"普通","attack":48,"armor":32,"penetration":8,"interval":1350,"hp":572,"reward":55,"idle":27,"limitMs":26000},{"stage":50,"gate":"普通","attack":52,"armor":26,"penetration":8,"interval":1325,"hp":757,"reward":43,"idle":27,"limitMs":27000},{"stage":51,"gate":"普通","attack":63,"armor":37,"penetration":8,"interval":1450,"hp":769,"reward":54,"idle":29,"limitMs":28000},{"stage":52,"gate":"大卡","attack":77,"armor":24,"penetration":4,"interval":1540,"hp":5386,"reward":120,"idle":74,"chargeMs":24000,"openingAttack":46},{"stage":53,"gate":"普通","attack":64,"armor":5,"penetration":22,"interval":2800,"hp":693,"reward":51,"idle":31,"limitMs":26000},{"stage":54,"gate":"普通","attack":79,"armor":20,"penetration":22,"interval":2650,"hp":768,"reward":58,"idle":31,"limitMs":27000},{"stage":55,"gate":"普通","attack":39,"armor":14,"penetration":22,"interval":1375,"hp":765,"reward":65,"idle":31,"limitMs":28000},{"stage":56,"gate":"普通","attack":44,"armor":30,"penetration":22,"interval":1550,"hp":944,"reward":55,"idle":34,"limitMs":29000},{"stage":57,"gate":"普通","attack":57,"armor":15,"penetration":22,"interval":1925,"hp":1178,"reward":63,"idle":34,"limitMs":26000},{"stage":58,"gate":"小卡","attack":72,"armor":14,"penetration":22,"interval":1718,"hp":2640,"reward":95,"idle":185,"limitMs":18000},{"stage":59,"gate":"普通","attack":64,"armor":17,"penetration":22,"interval":2675,"hp":840,"reward":60,"idle":37,"limitMs":28000},{"stage":60,"gate":"普通","attack":87,"armor":14,"penetration":22,"interval":3175,"hp":951,"reward":68,"idle":37,"limitMs":29000},{"stage":61,"gate":"普通","attack":66,"armor":26,"penetration":22,"interval":2750,"hp":890,"reward":77,"idle":37,"limitMs":26000},{"stage":62,"gate":"普通","attack":48,"armor":19,"penetration":24,"interval":1875,"hp":1219,"reward":65,"idle":40,"limitMs":27000},{"stage":63,"gate":"普通","attack":62,"armor":28,"penetration":24,"interval":1925,"hp":1305,"reward":74,"idle":40,"limitMs":28000},{"stage":64,"gate":"大卡","attack":107,"armor":18,"penetration":12,"interval":2130,"hp":6013,"reward":167,"idle":40,"chargeMs":29000,"openingAttack":64,"limitMs":34000},{"stage":65,"gate":"普通","attack":49,"armor":13,"penetration":14,"interval":1310,"hp":871,"reward":71,"idle":43,"limitMs":26000},{"stage":66,"gate":"普通","attack":50,"armor":28,"penetration":14,"interval":1425,"hp":955,"reward":81,"idle":43,"limitMs":27000},{"stage":67,"gate":"普通","attack":43,"armor":22,"penetration":14,"interval":1375,"hp":1094,"reward":90,"idle":43,"limitMs":28000},{"stage":68,"gate":"普通","attack":56,"armor":43,"penetration":14,"interval":1500,"hp":1097,"reward":77,"idle":47,"limitMs":29000},{"stage":69,"gate":"普通","attack":57,"armor":25,"penetration":14,"interval":1325,"hp":1420,"reward":87,"idle":47,"limitMs":26000},{"stage":70,"gate":"小卡","attack":57,"armor":12,"penetration":14,"interval":1060,"hp":3359,"reward":132,"idle":256,"limitMs":18000},{"stage":71,"gate":"普通","attack":45,"armor":26,"penetration":15,"interval":1200,"hp":1040,"reward":83,"idle":51,"limitMs":28000},{"stage":72,"gate":"普通","attack":21,"armor":23,"penetration":44,"interval":925,"hp":1174,"reward":95,"idle":51,"limitMs":29000},{"stage":73,"gate":"普通","attack":36,"armor":36,"penetration":37,"interval":1800,"hp":1102,"reward":106,"idle":51,"limitMs":26000},{"stage":74,"gate":"普通","attack":60,"armor":28,"penetration":15,"interval":1450,"hp":1305,"reward":90,"idle":55,"limitMs":27000},{"stage":75,"gate":"普通","attack":76,"armor":38,"penetration":15,"interval":1675,"hp":1383,"reward":103,"idle":55,"limitMs":28000},{"stage":76,"gate":"大卡","attack":58,"armor":14,"penetration":7,"interval":930,"hp":7159,"reward":231,"idle":142,"chargeMs":12000,"openingAttack":35,"limitMs":34000},{"stage":77,"gate":"普通","attack":75,"armor":63,"penetration":11,"interval":1675,"hp":471,"reward":98,"idle":60,"limitMs":26000},{"stage":78,"gate":"普通","attack":97,"armor":81,"penetration":12,"interval":1775,"hp":383,"reward":112,"idle":60,"limitMs":27000},{"stage":79,"gate":"普通","attack":86,"armor":74,"penetration":11,"interval":1850,"hp":423,"reward":125,"idle":60,"limitMs":28000},{"stage":80,"gate":"普通","attack":82,"armor":94,"penetration":12,"interval":1990,"hp":486,"reward":106,"idle":65,"limitMs":29000},{"stage":81,"gate":"普通","attack":78,"armor":74,"penetration":12,"interval":1275,"hp":801,"reward":121,"idle":65,"limitMs":26000},{"stage":82,"gate":"小卡","attack":149,"armor":58,"penetration":12,"interval":1502,"hp":1573,"reward":183,"idle":355,"limitMs":29000},{"stage":83,"gate":"普通","attack":82,"armor":75,"penetration":12,"interval":2350,"hp":543,"reward":115,"idle":71,"limitMs":28000},{"stage":84,"gate":"普通","attack":75,"armor":73,"penetration":12,"interval":1600,"hp":653,"reward":131,"idle":71,"limitMs":29000},{"stage":85,"gate":"普通","attack":84,"armor":86,"penetration":12,"interval":2150,"hp":523,"reward":147,"idle":71,"limitMs":26000},{"stage":86,"gate":"普通","attack":91,"armor":83,"penetration":12,"interval":1770,"hp":599,"reward":125,"idle":77,"limitMs":27000},{"stage":87,"gate":"普通","attack":110,"armor":95,"penetration":12,"interval":1725,"hp":565,"reward":143,"idle":77,"limitMs":28000},{"stage":88,"gate":"大卡","attack":114,"armor":36,"penetration":12,"interval":1870,"hp":4505,"reward":320,"idle":453,"limitMs":22500},{"stage":89,"gate":"普通","attack":92,"armor":30,"penetration":27,"interval":1825,"hp":959,"reward":136,"idle":83,"limitMs":26000},{"stage":90,"gate":"普通","attack":59,"armor":49,"penetration":27,"interval":1125,"hp":1032,"reward":155,"idle":83,"limitMs":27000},{"stage":91,"gate":"普通","attack":52,"armor":41,"penetration":27,"interval":1075,"hp":1149,"reward":174,"idle":83,"limitMs":28000},{"stage":92,"gate":"普通","attack":69,"armor":63,"penetration":27,"interval":1440,"hp":1216,"reward":147,"idle":90,"limitMs":29000},{"stage":93,"gate":"普通","attack":69,"armor":42,"penetration":27,"interval":1175,"hp":1593,"reward":168,"idle":90,"limitMs":26000},{"stage":94,"gate":"小卡","attack":67,"armor":20,"penetration":27,"interval":1046,"hp":4578,"reward":254,"idle":492,"limitMs":18000},{"stage":95,"gate":"普通","attack":99,"armor":46,"penetration":27,"interval":2000,"hp":1083,"reward":160,"idle":98,"limitMs":28000},{"stage":96,"gate":"普通","attack":60,"armor":43,"penetration":27,"interval":1100,"hp":1273,"reward":182,"idle":98,"limitMs":29000},{"stage":97,"gate":"普通","attack":53,"armor":58,"penetration":27,"interval":1350,"hp":1178,"reward":204,"idle":98,"limitMs":26000},{"stage":98,"gate":"普通","attack":68,"armor":49,"penetration":27,"interval":1300,"hp":1355,"reward":160,"idle":98,"limitMs":27000},{"stage":99,"gate":"普通","attack":73,"armor":61,"penetration":29,"interval":1100,"hp":1411,"reward":198,"idle":106,"limitMs":28000},{"stage":100,"gate":"大卡","attack":117,"armor":40,"penetration":29,"interval":1584,"hp":7314,"reward":443,"idle":740,"chargeMs":18500,"openingAttack":70,"limitMs":34000},{"stage":101,"gate":"普通","attack":79,"armor":19,"penetration":12,"interval":1350,"hp":1257,"idle":167,"limitMs":21500,"reward":174},{"stage":102,"gate":"普通","attack":84,"armor":30,"penetration":12,"interval":1770,"hp":1930,"idle":167,"limitMs":22500,"reward":199},{"stage":103,"gate":"普通","attack":73,"armor":41,"penetration":12,"interval":1700,"hp":1948,"idle":167,"limitMs":23500,"reward":223},{"stage":104,"gate":"普通","attack":92,"armor":29,"penetration":13,"interval":1650,"hp":1879,"idle":181,"limitMs":24500,"reward":189},{"stage":105,"gate":"普通","attack":97,"armor":33,"penetration":13,"interval":1940,"hp":2932,"idle":181,"limitMs":21500,"reward":216},{"stage":106,"gate":"小卡","interval":1780,"armor":14,"penetration":13,"attack":212,"hp":2690,"reward":535,"idle":330,"limitMs":10000},{"stage":107,"gate":"普通","attack":86,"armor":26,"penetration":13,"interval":1675,"hp":1591,"idle":196,"limitMs":23500,"reward":205},{"stage":108,"gate":"普通","attack":86,"armor":41,"penetration":13,"interval":1875,"hp":2150,"idle":196,"limitMs":24500,"reward":234},{"stage":109,"gate":"普通","attack":31,"armor":31,"penetration":62,"interval":1700,"hp":2829,"idle":196,"limitMs":21500,"reward":263},{"stage":110,"gate":"普通","attack":94,"armor":36,"penetration":13,"interval":1875,"hp":2008,"idle":196,"limitMs":22500,"reward":205},{"stage":111,"gate":"普通","attack":115,"armor":38,"penetration":13,"interval":2375,"hp":2672,"idle":196,"limitMs":23500,"reward":234},{"stage":112,"gate":"大卡","interval":1580,"armor":37,"penetration":13,"attack":133,"hp":7637,"reward":1074,"idle":519,"limitMs":30000,"chargeMs":10800,"openingAttack":81},{"stage":113,"gate":"普通","attack":25,"armor":11,"penetration":65,"interval":800,"hp":1367,"idle":251,"limitMs":21500,"reward":262},{"stage":114,"gate":"普通","attack":74,"armor":22,"penetration":25,"interval":1650,"hp":2230,"idle":251,"limitMs":22500,"reward":299},{"stage":115,"gate":"普通","attack":64,"armor":34,"penetration":25,"interval":1600,"hp":2321,"idle":251,"limitMs":23500,"reward":336},{"stage":116,"gate":"普通","attack":34,"armor":21,"penetration":65,"interval":850,"hp":1969,"idle":272,"limitMs":24500,"reward":284},{"stage":117,"gate":"普通","attack":88,"armor":26,"penetration":25,"interval":1600,"hp":3150,"idle":272,"limitMs":21500,"reward":324},{"stage":118,"gate":"小卡","interval":1170,"armor":48,"penetration":25,"attack":113,"hp":3708,"reward":804,"idle":497,"limitMs":15000},{"stage":119,"gate":"普通","attack":31,"armor":19,"penetration":65,"interval":1215,"hp":1736,"idle":295,"limitMs":23500,"reward":308},{"stage":120,"gate":"普通","attack":37,"armor":35,"penetration":65,"interval":1325,"hp":2506,"idle":295,"limitMs":24500,"reward":352},{"stage":121,"gate":"普通","attack":33,"armor":25,"penetration":65,"interval":1750,"hp":3214,"idle":295,"limitMs":21500,"reward":395},{"stage":122,"gate":"普通","attack":31,"armor":30,"penetration":69,"interval":925,"hp":2328,"idle":295,"limitMs":22500,"reward":308},{"stage":123,"gate":"普通","attack":93,"armor":32,"penetration":26,"interval":1625,"hp":3101,"idle":295,"limitMs":23500,"reward":352},{"stage":124,"gate":"大卡","interval":1620,"armor":48,"penetration":26,"attack":200,"hp":5720,"reward":1615,"idle":780,"limitMs":34000,"chargeMs":17680,"openingAttack":122},{"stage":125,"gate":"普通","attack":108,"armor":50,"penetration":13,"interval":1500,"hp":1230,"idle":377,"limitMs":21500,"reward":393},{"stage":126,"gate":"普通","attack":104,"armor":62,"penetration":13,"interval":1475,"hp":2002,"idle":377,"limitMs":22500,"reward":449},{"stage":127,"gate":"普通","attack":115,"armor":75,"penetration":13,"interval":2650,"hp":1998,"idle":377,"limitMs":23500,"reward":505},{"stage":128,"gate":"普通","attack":112,"armor":61,"penetration":13,"interval":1400,"hp":1776,"idle":409,"limitMs":24500,"reward":427},{"stage":129,"gate":"普通","attack":139,"armor":66,"penetration":13,"interval":2310,"hp":2754,"idle":409,"limitMs":21500,"reward":487},{"stage":130,"gate":"小卡","interval":1950,"armor":50,"penetration":13,"attack":316,"hp":2403,"reward":1209,"idle":747,"limitMs":11000},{"stage":131,"gate":"普通","attack":151,"armor":58,"penetration":13,"interval":2195,"hp":1507,"idle":409,"limitMs":23500,"reward":427},{"stage":132,"gate":"普通","attack":109,"armor":75,"penetration":13,"interval":1750,"hp":1998,"idle":409,"limitMs":24500,"reward":487},{"stage":133,"gate":"普通","attack":117,"armor":64,"penetration":13,"interval":2675,"hp":2682,"idle":409,"limitMs":21500,"reward":548},{"stage":134,"gate":"普通","attack":112,"armor":73,"penetration":13,"interval":1475,"hp":1814,"idle":444,"limitMs":22500,"reward":463},{"stage":135,"gate":"普通","attack":138,"armor":75,"penetration":13,"interval":2150,"hp":2490,"idle":444,"limitMs":23500,"reward":529},{"stage":136,"gate":"大卡","interval":2370,"armor":17,"penetration":35,"attack":458,"hp":4804,"reward":2238,"idle":1080,"limitMs":26000,"chargeMs":13520,"openingAttack":220},{"stage":137,"gate":"普通","attack":55,"armor":16,"penetration":65,"interval":1320,"hp":1687,"idle":567,"limitMs":21500,"reward":591},{"stage":138,"gate":"普通","attack":73,"armor":29,"penetration":47,"interval":1610,"hp":2758,"idle":567,"limitMs":22500,"reward":675},{"stage":139,"gate":"普通","attack":62,"armor":43,"penetration":65,"interval":2350,"hp":2856,"idle":567,"limitMs":23500,"reward":759},{"stage":140,"gate":"普通","attack":80,"armor":27,"penetration":50,"interval":1375,"hp":2433,"idle":615,"limitMs":24500,"reward":642},{"stage":141,"gate":"普通","attack":87,"armor":33,"penetration":55,"interval":1780,"hp":3878,"idle":615,"limitMs":21500,"reward":733},{"stage":142,"gate":"小卡","interval":1220,"armor":36,"penetration":75,"attack":200,"hp":2422,"reward":1818,"idle":1123,"limitMs":10000},{"stage":143,"gate":"普通","attack":62,"armor":24,"penetration":68,"interval":1525,"hp":2041,"idle":667,"limitMs":23500,"reward":696},{"stage":144,"gate":"普通","attack":80,"armor":43,"penetration":50,"interval":1675,"hp":2903,"idle":667,"limitMs":24500,"reward":795},{"stage":145,"gate":"普通","attack":69,"armor":31,"penetration":68,"interval":2675,"hp":3790,"idle":667,"limitMs":21500,"reward":894},{"stage":146,"gate":"普通","attack":88,"armor":37,"penetration":50,"interval":1700,"hp":2696,"idle":667,"limitMs":22500,"reward":696},{"stage":147,"gate":"普通","attack":90,"armor":39,"penetration":50,"interval":1450,"hp":3610,"idle":667,"limitMs":23500,"reward":795},{"stage":148,"gate":"大卡","interval":1220,"armor":18,"penetration":50,"attack":234,"hp":5246,"reward":3651,"idle":1763,"limitMs":26000,"chargeMs":9360,"openingAttack":112},{"stage":149,"gate":"普通","attack":150,"armor":69,"penetration":19,"interval":2175,"hp":1416,"idle":925,"limitMs":21500,"reward":965},{"stage":150,"gate":"普通","attack":132,"armor":83,"penetration":19,"interval":2330,"hp":2142,"idle":925,"limitMs":22500,"reward":1101},{"stage":151,"gate":"普通","attack":115,"armor":98,"penetration":19,"interval":2150,"hp":2124,"idle":925,"limitMs":23500,"reward":1238},{"stage":152,"gate":"普通","attack":150,"armor":81,"penetration":19,"interval":2025,"hp":1908,"idle":925,"limitMs":24500,"reward":965},{"stage":153,"gate":"普通","attack":153,"armor":87,"penetration":20,"interval":2025,"hp":2955,"idle":1003,"limitMs":21500,"reward":1195},{"stage":154,"gate":"小卡","interval":1940,"armor":60,"penetration":20,"attack":232,"hp":4673,"reward":2966,"idle":1832,"limitMs":15000},{"stage":155,"gate":"普通","attack":151,"armor":78,"penetration":20,"interval":2200,"hp":1618,"idle":1003,"limitMs":23500,"reward":1047},{"stage":156,"gate":"普通","attack":112,"armor":98,"penetration":20,"interval":1450,"hp":2124,"idle":1003,"limitMs":24500,"reward":1195},{"stage":157,"gate":"普通","attack":125,"armor":85,"penetration":20,"interval":2575,"hp":2892,"idle":1003,"limitMs":21500,"reward":1343},{"stage":158,"gate":"普通","attack":151,"armor":92,"penetration":20,"interval":2320,"hp":1989,"idle":1003,"limitMs":22500,"reward":1047},{"stage":159,"gate":"普通","attack":151,"armor":94,"penetration":20,"interval":1750,"hp":2690,"idle":1088,"limitMs":23500,"reward":1297},{"stage":160,"gate":"大卡","interval":1940,"armor":91,"penetration":20,"attack":340,"hp":6040,"reward":5490,"idle":2650,"limitMs":38000,"chargeMs":19760,"openingAttack":207},{"stage":161,"gate":"普通","attack":83,"armor":32,"penetration":32,"interval":960,"hp":1952,"idle":1281,"limitMs":21500,"reward":1337},{"stage":162,"gate":"普通","attack":103,"armor":47,"penetration":32,"interval":1525,"hp":2995,"idle":1281,"limitMs":22500,"reward":1527},{"stage":163,"gate":"普通","attack":89,"armor":63,"penetration":32,"interval":1580,"hp":3052,"idle":1281,"limitMs":23500,"reward":1716},{"stage":164,"gate":"普通","attack":113,"armor":45,"penetration":32,"interval":1375,"hp":2667,"idle":1390,"limitMs":24500,"reward":1451},{"stage":165,"gate":"普通","attack":120,"armor":52,"penetration":32,"interval":1525,"hp":4144,"idle":1390,"limitMs":21500,"reward":1656},{"stage":166,"gate":"小卡","interval":1710,"armor":56,"penetration":32,"attack":263,"hp":3827,"reward":4111,"idle":2539,"limitMs":15000},{"stage":167,"gate":"普通","attack":82,"armor":42,"penetration":32,"interval":1200,"hp":2386,"idle":1390,"limitMs":23500,"reward":1451},{"stage":168,"gate":"普通","attack":45,"armor":63,"penetration":91,"interval":1225,"hp":3268,"idle":1390,"limitMs":24500,"reward":1656},{"stage":169,"gate":"普通","attack":38,"armor":49,"penetration":91,"interval":1425,"hp":4288,"idle":1390,"limitMs":21500,"reward":1862},{"stage":170,"gate":"普通","attack":114,"armor":59,"penetration":32,"interval":1500,"hp":2984,"idle":1508,"limitMs":22500,"reward":1574},{"stage":171,"gate":"普通","attack":120,"armor":60,"penetration":32,"interval":1440,"hp":4041,"idle":1508,"limitMs":23500,"reward":1797},{"stage":172,"gate":"大卡","interval":860,"armor":64,"penetration":24,"attack":182,"hp":7292,"reward":7608,"idle":7350,"limitMs":26000,"chargeMs":9360,"openingAttack":111},{"stage":173,"gate":"普通","attack":104,"armor":38,"penetration":48,"interval":1350,"hp":2039,"idle":1927,"limitMs":21500,"reward":2011},{"stage":174,"gate":"普通","attack":109,"armor":54,"penetration":66,"interval":1800,"hp":3118,"idle":1927,"limitMs":22500,"reward":2295},{"stage":175,"gate":"普通","attack":110,"armor":71,"penetration":48,"interval":2290,"hp":3172,"idle":1927,"limitMs":23500,"reward":2580},{"stage":176,"gate":"普通","attack":118,"armor":52,"penetration":48,"interval":1500,"hp":2773,"idle":1927,"limitMs":24500,"reward":2011},{"stage":177,"gate":"普通","attack":146,"armor":59,"penetration":49,"interval":2275,"hp":4318,"idle":2091,"limitMs":21500,"reward":2491},{"stage":178,"gate":"小卡","interval":1570,"armor":21,"penetration":67,"attack":230,"hp":4911,"reward":6181,"idle":3818,"limitMs":15000},{"stage":179,"gate":"普通","attack":113,"armor":49,"penetration":49,"interval":1850,"hp":2332,"idle":2268,"limitMs":23500,"reward":2367},{"stage":180,"gate":"普通","attack":108,"armor":71,"penetration":49,"interval":1730,"hp":3172,"idle":2268,"limitMs":24500,"reward":2702},{"stage":181,"gate":"普通","attack":115,"armor":57,"penetration":49,"interval":2475,"hp":4176,"idle":2268,"limitMs":21500,"reward":3037},{"stage":182,"gate":"普通","attack":117,"armor":64,"penetration":49,"interval":1350,"hp":2947,"idle":2268,"limitMs":22500,"reward":2367},{"stage":183,"gate":"普通","attack":152,"armor":66,"penetration":49,"interval":2300,"hp":4239,"idle":2268,"limitMs":23500,"reward":2702},{"stage":184,"gate":"大卡","interval":2420,"armor":22,"penetration":49,"attack":413,"hp":8217,"reward":12413,"idle":5992,"limitMs":30000,"chargeMs":15600,"openingAttack":252},{"stage":185,"gate":"普通","attack":114,"armor":14,"penetration":48,"interval":1625,"hp":2204,"idle":2897,"limitMs":21500,"reward":3023},{"stage":186,"gate":"普通","attack":56,"armor":31,"penetration":102,"interval":1325,"hp":3785,"idle":2897,"limitMs":22500,"reward":3451},{"stage":187,"gate":"普通","attack":124,"armor":49,"penetration":48,"interval":2525,"hp":4086,"idle":2897,"limitMs":23500,"reward":3880},{"stage":188,"gate":"普通","attack":120,"armor":30,"penetration":48,"interval":1400,"hp":3333,"idle":3144,"limitMs":24500,"reward":3280},{"stage":189,"gate":"普通","attack":153,"armor":37,"penetration":48,"interval":2275,"hp":5390,"idle":3144,"limitMs":21500,"reward":3745},{"stage":190,"gate":"小卡","interval":1050,"armor":42,"penetration":95,"attack":127,"hp":5694,"reward":9294,"idle":5740,"limitMs":13000},{"stage":191,"gate":"普通","attack":111,"armor":26,"penetration":48,"interval":1800,"hp":2757,"idle":3144,"limitMs":23500,"reward":3280},{"stage":192,"gate":"普通","attack":56,"armor":50,"penetration":102,"interval":1300,"hp":4067,"idle":3144,"limitMs":24500,"reward":3745},{"stage":193,"gate":"普通","attack":60,"armor":34,"penetration":102,"interval":1850,"hp":5141,"idle":3144,"limitMs":21500,"reward":4210},{"stage":194,"gate":"普通","attack":121,"armor":43,"penetration":50,"interval":1430,"hp":3751,"idle":3411,"limitMs":22500,"reward":3559},{"stage":195,"gate":"普通","attack":162,"armor":45,"penetration":50,"interval":2325,"hp":5126,"idle":3411,"limitMs":23500,"reward":4063},{"stage":196,"gate":"大卡","interval":800,"armor":42,"penetration":98,"attack":156,"hp":7078,"reward":17202,"idle":11500,"limitMs":30000,"chargeMs":10800,"openingAttack":95},{"stage":197,"gate":"普通","attack":168,"armor":60,"penetration":36,"interval":2275,"hp":2129,"idle":4356,"limitMs":21500,"reward":4546},{"stage":198,"gate":"普通","attack":158,"armor":77,"penetration":36,"interval":2180,"hp":3423,"idle":4356,"limitMs":22500,"reward":5190},{"stage":199,"gate":"普通","attack":186,"armor":96,"penetration":36,"interval":3575,"hp":3482,"idle":4356,"limitMs":23500,"reward":5834},{"stage":200,"gate":"普通","attack":139,"armor":75,"penetration":36,"interval":1425,"hp":3035,"idle":4356,"limitMs":24500,"reward":4546},{"stage":201,"gate":"普通","attack":178,"armor":83,"penetration":36,"interval":2350,"hp":4730,"idle":4727,"limitMs":21500,"reward":5631},{"stage":202,"gate":"小卡","interval":2410,"armor":24,"penetration":36,"attack":420,"hp":5565,"reward":13975,"idle":8631,"limitMs":15000},{"stage":203,"gate":"普通","attack":173,"armor":73,"penetration":36,"interval":2700,"hp":2538,"idle":5129,"limitMs":23500,"reward":5352},{"stage":204,"gate":"普通","attack":151,"armor":99,"penetration":36,"interval":1800,"hp":3425,"idle":5129,"limitMs":24500,"reward":6110},{"stage":205,"gate":"普通","attack":136,"armor":82,"penetration":36,"interval":2725,"hp":4565,"idle":5129,"limitMs":21500,"reward":6868},{"stage":206,"gate":"普通","attack":139,"armor":91,"penetration":36,"interval":1500,"hp":3183,"idle":5129,"limitMs":22500,"reward":5352},{"stage":207,"gate":"普通","attack":175,"armor":93,"penetration":36,"interval":2175,"hp":4395,"idle":5129,"limitMs":23500,"reward":6110},{"stage":208,"gate":"大卡","interval":1990,"armor":90,"penetration":37,"attack":319,"hp":8851,"reward":28064,"idle":13548,"limitMs":30000,"chargeMs":15600,"openingAttack":246},{"stage":209,"gate":"普通","attack":192,"armor":59,"penetration":52,"interval":1925,"hp":2419,"idle":6551,"limitMs":21500,"reward":6835},{"stage":210,"gate":"普通","attack":126,"armor":78,"penetration":52,"interval":1500,"hp":3663,"idle":6551,"limitMs":22500,"reward":7804},{"stage":211,"gate":"普通","attack":135,"armor":98,"penetration":52,"interval":1800,"hp":3734,"idle":6551,"limitMs":23500,"reward":8772},{"stage":212,"gate":"普通","attack":144,"armor":75,"penetration":54,"interval":1400,"hp":3261,"idle":7107,"limitMs":24500,"reward":7416},{"stage":213,"gate":"普通","attack":148,"armor":84,"penetration":54,"interval":1475,"hp":5073,"idle":7107,"limitMs":21500,"reward":8467},{"stage":214,"gate":"小卡","interval":1250,"armor":89,"penetration":54,"attack":270,"hp":4678,"reward":21013,"idle":12979,"limitMs":13000},{"stage":215,"gate":"普通","attack":140,"armor":71,"penetration":54,"interval":1825,"hp":2790,"idle":7712,"limitMs":23500,"reward":8047},{"stage":216,"gate":"普通","attack":133,"armor":98,"penetration":54,"interval":1500,"hp":3798,"idle":7712,"limitMs":24500,"reward":9187},{"stage":217,"gate":"普通","attack":116,"armor":81,"penetration":54,"interval":1850,"hp":5022,"idle":7712,"limitMs":21500,"reward":10327},{"stage":218,"gate":"普通","attack":144,"armor":90,"penetration":54,"interval":1500,"hp":3515,"idle":7712,"limitMs":22500,"reward":8047},{"stage":219,"gate":"普通","attack":147,"armor":92,"penetration":54,"interval":1475,"hp":4774,"idle":7712,"limitMs":23500,"reward":9187},{"stage":220,"gate":"大卡","interval":1200,"armor":64,"penetration":8,"attack":325,"hp":8288,"reward":42199,"idle":30558,"limitMs":24000,"chargeMs":6600,"openingAttack":163,"firstHeavyAttack":487},{"stage":221,"gate":"普通","hp":3250,"attack":66,"armor":52,"penetration":135,"interval":830,"reward":10687,"idle":10687,"limitMs":22000},{"stage":222,"gate":"普通","hp":4231,"attack":97,"armor":69,"penetration":118,"interval":1330,"reward":12174,"idle":10687,"limitMs":23000},{"stage":223,"gate":"普通","hp":3358,"attack":108,"armor":30,"penetration":135,"interval":1340,"reward":13661,"idle":10687,"limitMs":24000},{"stage":224,"gate":"普通","hp":4231,"attack":90,"armor":69,"penetration":135,"interval":1170,"reward":15148,"idle":10687,"limitMs":25000},{"stage":225,"gate":"普通","hp":5826,"attack":95,"armor":67,"penetration":135,"interval":1420,"reward":11596,"idle":11596,"limitMs":22000},{"stage":226,"gate":"小卡","hp":8425,"attack":213,"armor":28,"penetration":36,"interval":1250,"limitMs":17000,"reward":34283,"idle":36299},{"stage":227,"gate":"普通","hp":3358,"attack":92,"armor":28,"penetration":135,"interval":1120,"reward":14822,"idle":11596,"limitMs":24000},{"stage":228,"gate":"普通","hp":4231,"attack":122,"armor":69,"penetration":135,"interval":1690,"reward":16435,"idle":11596,"limitMs":25000},{"stage":229,"gate":"普通","hp":5179,"attack":98,"armor":73,"penetration":135,"interval":1400,"reward":11596,"idle":11596,"limitMs":22000},{"stage":230,"gate":"普通","hp":5843,"attack":76,"armor":54,"penetration":154,"interval":1210,"reward":13209,"idle":11596,"limitMs":23000},{"stage":231,"gate":"普通","hp":6055,"attack":104,"armor":80,"penetration":138,"interval":1530,"reward":16082,"idle":12581,"limitMs":24000},{"stage":232,"gate":"大卡","hp":22261,"attack":232,"armor":28,"penetration":66,"interval":1830,"limitMs":38500,"reward":63453,"idle":60171,"chargeMs":20790,"openingAttack":116},{"stage":233,"gate":"普通","hp":3042,"attack":155,"armor":87,"penetration":103,"interval":1620,"reward":13651,"idle":13651,"limitMs":22000},{"stage":234,"gate":"普通","hp":3894,"attack":195,"armor":104,"penetration":84,"interval":1960,"reward":16871,"idle":14811,"limitMs":23000},{"stage":235,"gate":"普通","hp":3339,"attack":209,"armor":64,"penetration":103,"interval":2220,"reward":18932,"idle":14811,"limitMs":24000},{"stage":236,"gate":"普通","hp":3894,"attack":215,"armor":104,"penetration":84,"interval":1800,"reward":20993,"idle":14811,"limitMs":25000},{"stage":237,"gate":"普通","hp":5398,"attack":139,"armor":102,"penetration":123,"interval":1720,"reward":14811,"idle":14811,"limitMs":22000},{"stage":238,"gate":"小卡","hp":7191,"attack":298,"armor":29,"penetration":128,"interval":1880,"limitMs":12000,"reward":43789,"idle":46364},{"stage":239,"gate":"普通","hp":3521,"attack":181,"armor":62,"penetration":105,"interval":1750,"reward":18932,"idle":14811,"limitMs":24000},{"stage":240,"gate":"普通","hp":4109,"attack":215,"armor":104,"penetration":85,"interval":2320,"reward":22777,"idle":16070,"limitMs":25000},{"stage":241,"gate":"普通","hp":4962,"attack":138,"armor":112,"penetration":123,"interval":1710,"reward":16070,"idle":16070,"limitMs":22000},{"stage":242,"gate":"普通","hp":5407,"attack":139,"armor":91,"penetration":141,"interval":1840,"reward":18306,"idle":16070,"limitMs":23000},{"stage":243,"gate":"普通","hp":5482,"attack":157,"armor":119,"penetration":123,"interval":1810,"reward":20541,"idle":16070,"limitMs":24000},{"stage":244,"gate":"大卡","hp":20683,"attack":325,"armor":29,"penetration":68,"interval":2370,"limitMs":33500,"reward":81047,"idle":57292,"chargeMs":18090,"openingAttack":163},{"stage":245,"gate":"普通","hp":3709,"attack":64,"armor":46,"penetration":144,"interval":820,"reward":18918,"idle":18918,"limitMs":22000},{"stage":246,"gate":"普通","hp":4873,"attack":81,"armor":64,"penetration":144,"interval":1160,"reward":21550,"idle":18918,"limitMs":23000},{"stage":247,"gate":"普通","hp":3709,"attack":90,"armor":23,"penetration":144,"interval":1190,"reward":24182,"idle":18918,"limitMs":24000},{"stage":248,"gate":"普通","hp":4873,"attack":85,"armor":64,"penetration":144,"interval":1000,"reward":29093,"idle":20526,"limitMs":25000},{"stage":249,"gate":"普通","hp":6702,"attack":90,"armor":62,"penetration":144,"interval":1250,"reward":20526,"idle":20526,"limitMs":22000},{"stage":250,"gate":"小卡","hp":9193,"attack":256,"armor":30,"penetration":38,"interval":1500,"limitMs":17000,"reward":60685,"idle":64255},{"stage":251,"gate":"普通","hp":3841,"attack":99,"armor":21,"penetration":144,"interval":950,"reward":26237,"idle":20526,"limitMs":24000},{"stage":252,"gate":"普通","hp":5090,"attack":117,"armor":64,"penetration":147,"interval":1520,"reward":29093,"idle":20526,"limitMs":25000},{"stage":253,"gate":"普通","hp":6203,"attack":88,"armor":70,"penetration":147,"interval":1230,"reward":20526,"idle":20526,"limitMs":22000},{"stage":254,"gate":"普通","hp":6563,"attack":72,"armor":49,"penetration":164,"interval":1040,"reward":25369,"idle":22270,"limitMs":23000},{"stage":255,"gate":"普通","hp":6927,"attack":105,"armor":77,"penetration":147,"interval":1360,"reward":28467,"idle":22270,"limitMs":24000},{"stage":256,"gate":"大卡","hp":24597,"attack":207,"armor":30,"penetration":70,"interval":1500,"limitMs":38500,"reward":112320,"idle":160734,"chargeMs":20790,"openingAttack":104},{"stage":257,"gate":"普通","hp":3361,"attack":166,"armor":94,"penetration":130,"interval":1820,"reward":22270,"idle":22270,"limitMs":22000},{"stage":258,"gate":"普通","hp":4388,"attack":210,"armor":108,"penetration":91,"interval":2160,"reward":25369,"idle":22270,"limitMs":23000},{"stage":259,"gate":"普通","hp":3271,"attack":246,"armor":101,"penetration":91,"interval":2030,"reward":36361,"idle":28446,"limitMs":24000},{"stage":260,"gate":"普通","hp":3759,"attack":240,"armor":144,"penetration":91,"interval":2000,"reward":40319,"idle":28446,"limitMs":25000},{"stage":261,"gate":"普通","hp":6080,"attack":148,"armor":106,"penetration":149,"interval":1890,"reward":24163,"idle":24163,"limitMs":22000},{"stage":262,"gate":"小卡","hp":9554,"attack":264,"armor":99,"penetration":139,"interval":2080,"limitMs":17000,"reward":71440,"idle":75642},{"stage":263,"gate":"普通","hp":3470,"attack":269,"armor":98,"penetration":92,"interval":1950,"reward":39452,"idle":30864,"limitMs":24000},{"stage":264,"gate":"普通","hp":3978,"attack":305,"armor":144,"penetration":92,"interval":2520,"reward":43746,"idle":30864,"limitMs":25000},{"stage":265,"gate":"普通","hp":5672,"attack":139,"armor":112,"penetration":152,"interval":1870,"reward":26217,"idle":26217,"limitMs":22000},{"stage":266,"gate":"普通","hp":5355,"attack":155,"armor":127,"penetration":133,"interval":1710,"reward":35158,"idle":30864,"limitMs":23000},{"stage":267,"gate":"普通","hp":6342,"attack":163,"armor":117,"penetration":152,"interval":1980,"reward":33513,"idle":26217,"limitMs":24000},{"stage":268,"gate":"大卡","hp":19815,"attack":526,"armor":31,"penetration":39,"interval":3150,"limitMs":28500,"reward":132227,"idle":155024,"chargeMs":15390,"openingAttack":263},{"stage":269,"gate":"普通","hp":3867,"attack":105,"armor":71,"penetration":158,"interval":1200,"reward":36334,"idle":36334,"limitMs":22000},{"stage":270,"gate":"普通","hp":4974,"attack":128,"armor":91,"penetration":158,"interval":1540,"reward":41389,"idle":36334,"limitMs":23000},{"stage":271,"gate":"普通","hp":4073,"attack":181,"armor":47,"penetration":138,"interval":1800,"reward":46444,"idle":36334,"limitMs":24000},{"stage":272,"gate":"普通","hp":5196,"attack":93,"armor":91,"penetration":158,"interval":1160,"reward":55876,"idle":39422,"limitMs":25000},{"stage":273,"gate":"普通","hp":7169,"attack":125,"armor":89,"penetration":158,"interval":1630,"reward":39422,"idle":39422,"limitMs":22000},{"stage":274,"gate":"小卡","hp":6825,"attack":264,"armor":0,"penetration":70,"interval":1180,"limitMs":17000,"reward":116552,"idle":123408},{"stage":275,"gate":"普通","hp":4209,"attack":139,"armor":44,"penetration":158,"interval":1330,"reward":50391,"idle":39422,"limitMs":24000},{"stage":276,"gate":"普通","hp":5196,"attack":228,"armor":91,"penetration":96,"interval":1900,"reward":55876,"idle":39422,"limitMs":25000},{"stage":277,"gate":"普通","hp":6375,"attack":101,"armor":96,"penetration":158,"interval":1350,"reward":42773,"idle":42773,"limitMs":22000},{"stage":278,"gate":"普通","hp":6841,"attack":120,"armor":74,"penetration":161,"interval":1420,"reward":48724,"idle":42773,"limitMs":23000},{"stage":279,"gate":"普通","hp":7030,"attack":118,"armor":106,"penetration":161,"interval":1460,"reward":54675,"idle":42773,"limitMs":24000},{"stage":280,"gate":"大卡","hp":23607,"attack":217,"armor":32,"penetration":76,"interval":1310,"limitMs":33500,"reward":215723,"idle":252917,"chargeMs":18090,"openingAttack":109},{"stage":281,"gate":"普通","hp":4260,"attack":81,"armor":48,"penetration":161,"interval":920,"reward":50353,"idle":50353,"limitMs":22000},{"stage":282,"gate":"普通","hp":5670,"attack":109,"armor":68,"penetration":161,"interval":1260,"reward":57359,"idle":50353,"limitMs":23000},{"stage":283,"gate":"普通","hp":4260,"attack":126,"armor":23,"penetration":161,"interval":1280,"reward":69835,"idle":54633,"limitMs":24000},{"stage":284,"gate":"普通","hp":5670,"attack":92,"armor":68,"penetration":161,"interval":1100,"reward":77437,"idle":54633,"limitMs":25000},{"stage":285,"gate":"普通","hp":8105,"attack":112,"armor":66,"penetration":161,"interval":1350,"reward":54633,"idle":54633,"limitMs":22000},{"stage":286,"gate":"小卡","hp":11850,"attack":116,"armor":33,"penetration":146,"interval":870,"limitMs":17000,"reward":161524,"idle":171026},{"stage":287,"gate":"普通","hp":4398,"attack":112,"armor":20,"penetration":164,"interval":1050,"reward":69835,"idle":54633,"limitMs":24000},{"stage":288,"gate":"普通","hp":5859,"attack":133,"armor":70,"penetration":164,"interval":1620,"reward":77437,"idle":54633,"limitMs":25000},{"stage":289,"gate":"普通","hp":7189,"attack":104,"armor":75,"penetration":164,"interval":1330,"reward":59277,"idle":59277,"limitMs":22000},{"stage":290,"gate":"普通","hp":7528,"attack":97,"armor":52,"penetration":164,"interval":1140,"reward":67524,"idle":59277,"limitMs":23000},{"stage":291,"gate":"普通","hp":8023,"attack":120,"armor":83,"penetration":164,"interval":1460,"reward":75771,"idle":59277,"limitMs":24000},{"stage":292,"gate":"大卡","hp":24541,"attack":196,"armor":33,"penetration":114,"interval":1380,"limitMs":33500,"reward":298962,"idle":427825,"chargeMs":18090,"openingAttack":98},{"stage":293,"gate":"普通","hp":4142,"attack":110,"armor":83,"penetration":166,"interval":1240,"reward":64315,"idle":64315,"limitMs":22000},{"stage":294,"gate":"普通","hp":5356,"attack":153,"armor":103,"penetration":166,"interval":1820,"reward":73264,"idle":64315,"limitMs":23000},{"stage":295,"gate":"普通","hp":4451,"attack":249,"armor":57,"penetration":145,"interval":2080,"reward":89200,"idle":69782,"limitMs":24000},{"stage":296,"gate":"普通","hp":5583,"attack":138,"armor":103,"penetration":166,"interval":1660,"reward":98909,"idle":69782,"limitMs":25000},{"stage":297,"gate":"普通","hp":7714,"attack":177,"armor":101,"penetration":145,"interval":1910,"reward":69782,"idle":69782,"limitMs":22000},{"stage":298,"gate":"小卡","hp":5631,"attack":574,"armor":34,"penetration":43,"interval":2040,"limitMs":7500,"reward":206313,"idle":218449},{"stage":299,"gate":"普通","hp":4590,"attack":145,"armor":54,"penetration":169,"interval":1350,"reward":89200,"idle":69782,"limitMs":24000},{"stage":300,"gate":"普通","hp":5530,"attack":256,"armor":106,"penetration":103,"interval":2180,"reward":107316,"idle":75714,"limitMs":25000},{"stage":301,"gate":"普通","hp":6804,"attack":149,"armor":111,"penetration":172,"interval":1890,"reward":75714,"idle":75714,"limitMs":22000},{"stage":302,"gate":"普通","hp":7311,"attack":174,"armor":87,"penetration":150,"interval":1700,"reward":86248,"idle":75714,"limitMs":23000},{"stage":303,"gate":"普通","hp":7557,"attack":173,"armor":119,"penetration":172,"interval":2020,"reward":96782,"idle":75714,"limitMs":24000},{"stage":304,"gate":"大卡","hp":24615,"attack":225,"armor":111,"penetration":154,"interval":1760,"limitMs":38500,"reward":381861,"idle":684716,"chargeMs":20790,"openingAttack":113},{"stage":305,"gate":"普通","hp":4065,"attack":121,"armor":106,"penetration":175,"interval":1250,"reward":89132,"idle":89132,"limitMs":22000},{"stage":306,"gate":"普通","hp":5240,"attack":115,"armor":127,"penetration":175,"interval":1340,"reward":101533,"idle":89132,"limitMs":23000},{"stage":307,"gate":"普通","hp":4579,"attack":192,"armor":79,"penetration":153,"interval":1850,"reward":113934,"idle":89132,"limitMs":24000},{"stage":308,"gate":"普通","hp":5468,"attack":136,"armor":127,"penetration":175,"interval":1430,"reward":126335,"idle":89132,"limitMs":25000},{"stage":309,"gate":"普通","hp":7605,"attack":154,"armor":124,"penetration":175,"interval":1680,"reward":89132,"idle":89132,"limitMs":22000},{"stage":310,"gate":"小卡","hp":9906,"attack":187,"armor":35,"penetration":120,"interval":1120,"limitMs":12000,"reward":263521,"idle":279022},{"stage":311,"gate":"普通","hp":4592,"attack":149,"armor":78,"penetration":178,"interval":1380,"reward":123619,"idle":96708,"limitMs":24000},{"stage":312,"gate":"普通","hp":5416,"attack":250,"armor":130,"penetration":132,"interval":1950,"reward":137074,"idle":96708,"limitMs":25000},{"stage":313,"gate":"普通","hp":6678,"attack":152,"armor":135,"penetration":178,"interval":1660,"reward":96708,"idle":96708,"limitMs":22000},{"stage":314,"gate":"普通","hp":7185,"attack":109,"armor":111,"penetration":178,"interval":1230,"reward":110164,"idle":96708,"limitMs":23000},{"stage":315,"gate":"普通","hp":7396,"attack":178,"armor":143,"penetration":157,"interval":1790,"reward":123619,"idle":96708,"limitMs":24000},{"stage":316,"gate":"大卡","hp":27647,"attack":223,"armor":114,"penetration":158,"interval":1710,"limitMs":38500,"reward":487747,"idle":874581,"chargeMs":20790,"openingAttack":112},{"stage":317,"gate":"普通","hp":4984,"attack":80,"armor":58,"penetration":180,"interval":800,"reward":123525,"idle":123525,"limitMs":22000},{"stage":318,"gate":"普通","hp":6600,"attack":92,"armor":80,"penetration":180,"interval":1140,"reward":140711,"idle":123525,"limitMs":23000},{"stage":319,"gate":"普通","hp":4984,"attack":138,"armor":30,"penetration":180,"interval":1400,"reward":171318,"idle":134024,"limitMs":24000},{"stage":320,"gate":"普通","hp":6600,"attack":96,"armor":80,"penetration":183,"interval":980,"reward":189965,"idle":134024,"limitMs":25000},{"stage":321,"gate":"普通","hp":9113,"attack":100,"armor":77,"penetration":205,"interval":1230,"reward":134024,"idle":134024,"limitMs":22000},{"stage":322,"gate":"小卡","hp":12248,"attack":110,"armor":36,"penetration":161,"interval":780,"limitMs":14500,"reward":396246,"idle":419554},{"stage":323,"gate":"普通","hp":4984,"attack":103,"armor":28,"penetration":183,"interval":930,"reward":171318,"idle":134024,"limitMs":24000},{"stage":324,"gate":"普通","hp":6600,"attack":137,"armor":80,"penetration":183,"interval":1500,"reward":189965,"idle":134024,"limitMs":25000},{"stage":325,"gate":"普通","hp":8207,"attack":104,"armor":86,"penetration":183,"interval":1210,"reward":145416,"idle":145416,"limitMs":22000},{"stage":326,"gate":"普通","hp":8651,"attack":86,"armor":62,"penetration":205,"interval":1020,"reward":179728,"idle":157777,"limitMs":23000},{"stage":327,"gate":"普通","hp":9171,"attack":123,"armor":94,"penetration":186,"interval":1340,"reward":185880,"idle":145416,"limitMs":24000},{"stage":328,"gate":"大卡","hp":25344,"attack":86,"armor":36,"penetration":161,"interval":650,"limitMs":28500,"reward":733404,"idle":1049526,"chargeMs":15390,"openingAttack":43},{"stage":329,"gate":"普通","hp":4813,"attack":134,"armor":96,"penetration":189,"interval":1410,"reward":185739,"idle":185739,"limitMs":22000},{"stage":330,"gate":"普通","hp":6250,"attack":152,"armor":118,"penetration":189,"interval":1700,"reward":211580,"idle":185739,"limitMs":23000},{"stage":331,"gate":"普通","hp":5173,"attack":266,"armor":68,"penetration":165,"interval":2280,"reward":237422,"idle":185739,"limitMs":24000},{"stage":332,"gate":"普通","hp":6250,"attack":191,"armor":118,"penetration":189,"interval":1860,"reward":263264,"idle":185739,"limitMs":25000},{"stage":333,"gate":"普通","hp":8650,"attack":176,"armor":116,"penetration":189,"interval":2110,"reward":185739,"idle":185739,"limitMs":22000},{"stage":334,"gate":"小卡","hp":12045,"attack":254,"armor":36,"penetration":125,"interval":1440,"limitMs":14500,"reward":549140,"idle":581442},{"stage":335,"gate":"普通","hp":5186,"attack":225,"armor":66,"penetration":165,"interval":1810,"reward":257603,"idle":201526,"limitMs":24000},{"stage":336,"gate":"普通","hp":6281,"attack":257,"armor":121,"penetration":165,"interval":2380,"reward":285642,"idle":201526,"limitMs":25000},{"stage":337,"gate":"普通","hp":7736,"attack":209,"armor":127,"penetration":189,"interval":2090,"reward":201526,"idle":201526,"limitMs":22000},{"stage":338,"gate":"普通","hp":8286,"attack":171,"armor":101,"penetration":189,"interval":1900,"reward":229565,"idle":201526,"limitMs":23000},{"stage":339,"gate":"普通","hp":8604,"attack":215,"armor":135,"penetration":189,"interval":2220,"reward":257603,"idle":201526,"limitMs":24000},{"stage":340,"gate":"大卡","hp":32988,"attack":264,"armor":37,"penetration":86,"interval":1600,"limitMs":38500,"reward":1016394,"idle":718485,"chargeMs":20790,"openingAttack":132},{"stage":341,"gate":"普通","hp":4503,"attack":108,"armor":138,"penetration":192,"interval":1110,"reward":218656,"idle":218656,"limitMs":22000},{"stage":342,"gate":"普通","hp":5818,"attack":125,"armor":161,"penetration":192,"interval":1390,"reward":249078,"idle":218656,"limitMs":23000},{"stage":343,"gate":"普通","hp":4876,"attack":291,"armor":109,"penetration":116,"interval":1920,"reward":303257,"idle":237242,"limitMs":24000},{"stage":344,"gate":"普通","hp":5818,"attack":150,"armor":161,"penetration":192,"interval":1500,"reward":336265,"idle":237242,"limitMs":25000},{"stage":345,"gate":"普通","hp":8124,"attack":134,"armor":158,"penetration":192,"interval":1470,"reward":237242,"idle":237242,"limitMs":22000},{"stage":346,"gate":"小卡","hp":10985,"attack":293,"armor":119,"penetration":47,"interval":1170,"limitMs":14500,"reward":701411,"idle":742670},{"stage":347,"gate":"普通","hp":4902,"attack":142,"armor":107,"penetration":192,"interval":1220,"reward":303257,"idle":237242,"limitMs":24000},{"stage":348,"gate":"普通","hp":5818,"attack":290,"armor":161,"penetration":116,"interval":2020,"reward":336265,"idle":237242,"limitMs":25000},{"stage":349,"gate":"普通","hp":7097,"attack":165,"armor":171,"penetration":195,"interval":1730,"reward":257407,"idle":257407,"limitMs":22000},{"stage":350,"gate":"普通","hp":7779,"attack":129,"armor":144,"penetration":195,"interval":1290,"reward":293221,"idle":257407,"limitMs":23000},{"stage":351,"gate":"普通","hp":7969,"attack":194,"armor":179,"penetration":195,"interval":1860,"reward":329034,"idle":257407,"limitMs":24000},{"stage":352,"gate":"大卡","hp":35739,"attack":267,"armor":38,"penetration":88,"interval":1580,"limitMs":38500,"reward":1298229,"idle":1231079,"chargeMs":20790,"openingAttack":134},{"stage":353,"gate":"普通","hp":5536,"attack":97,"armor":76,"penetration":195,"interval":900,"reward":303026,"idle":303026,"limitMs":22000},{"stage":354,"gate":"普通","hp":7208,"attack":112,"armor":100,"penetration":195,"interval":1240,"reward":345187,"idle":303026,"limitMs":23000},{"stage":355,"gate":"普通","hp":5600,"attack":147,"armor":47,"penetration":195,"interval":1260,"reward":387347,"idle":303026,"limitMs":24000},{"stage":356,"gate":"普通","hp":7208,"attack":112,"armor":100,"penetration":197,"interval":1080,"reward":429507,"idle":303026,"limitMs":25000},{"stage":357,"gate":"普通","hp":9973,"attack":125,"armor":97,"penetration":197,"interval":1330,"reward":303026,"idle":303026,"limitMs":22000},{"stage":358,"gate":"小卡","hp":13403,"attack":312,"armor":38,"penetration":48,"interval":1480,"limitMs":14500,"reward":895904,"idle":948605},{"stage":359,"gate":"普通","hp":5600,"attack":129,"armor":44,"penetration":197,"interval":1030,"reward":420271,"idle":328784,"limitMs":24000},{"stage":360,"gate":"普通","hp":7208,"attack":153,"armor":100,"penetration":197,"interval":1600,"reward":466015,"idle":328784,"limitMs":25000},{"stage":361,"gate":"普通","hp":8878,"attack":115,"armor":106,"penetration":221,"interval":1310,"reward":328784,"idle":328784,"limitMs":22000},{"stage":362,"gate":"普通","hp":9407,"attack":101,"armor":81,"penetration":221,"interval":1120,"reward":374528,"idle":328784,"limitMs":23000},{"stage":363,"gate":"普通","hp":9974,"attack":145,"armor":117,"penetration":197,"interval":1440,"reward":420271,"idle":328784,"limitMs":24000},{"stage":364,"gate":"大卡","hp":32280,"attack":207,"armor":39,"penetration":90,"interval":1010,"limitMs":33500,"reward":1658214,"idle":1944113,"chargeMs":18090,"openingAttack":104},{"stage":365,"gate":"普通","hp":4975,"attack":215,"armor":138,"penetration":175,"interval":1850,"reward":419952,"idle":419952,"limitMs":22000},{"stage":366,"gate":"普通","hp":6452,"attack":250,"armor":162,"penetration":175,"interval":2190,"reward":440903,"idle":387053,"limitMs":23000},{"stage":367,"gate":"普通","hp":5361,"attack":284,"armor":108,"penetration":175,"interval":2450,"reward":494754,"idle":387053,"limitMs":24000},{"stage":368,"gate":"普通","hp":6452,"attack":298,"armor":162,"penetration":121,"interval":2030,"reward":548605,"idle":387053,"limitMs":25000},{"stage":369,"gate":"普通","hp":9001,"attack":223,"armor":159,"penetration":200,"interval":2280,"reward":419952,"idle":419952,"limitMs":22000},{"stage":370,"gate":"小卡","hp":6611,"attack":606,"armor":39,"penetration":49,"interval":1560,"limitMs":7500,"reward":1347133,"idle":1426376},{"stage":371,"gate":"普通","hp":5374,"attack":250,"armor":107,"penetration":149,"interval":1660,"reward":536808,"idle":419952,"limitMs":24000},{"stage":372,"gate":"普通","hp":6400,"attack":286,"armor":165,"penetration":149,"interval":2550,"reward":595236,"idle":419952,"limitMs":25000},{"stage":373,"gate":"普通","hp":7915,"attack":116,"armor":171,"penetration":200,"interval":1130,"reward":455648,"idle":455648,"limitMs":22000},{"stage":374,"gate":"普通","hp":8486,"attack":186,"armor":144,"penetration":200,"interval":1740,"reward":563161,"idle":494378,"limitMs":23000},{"stage":375,"gate":"普通","hp":8727,"attack":204,"armor":181,"penetration":203,"interval":2010,"reward":631944,"idle":494378,"limitMs":24000},{"stage":376,"gate":"大卡","hp":27883,"attack":383,"armor":40,"penetration":94,"interval":1800,"limitMs":28500,"reward":2118018,"idle":3030957,"chargeMs":15390,"openingAttack":192},{"stage":377,"gate":"普通","hp":5877,"attack":114,"armor":52,"penetration":203,"interval":980,"reward":494378,"idle":494378,"limitMs":22000},{"stage":378,"gate":"普通","hp":8028,"attack":132,"armor":77,"penetration":203,"interval":1320,"reward":563161,"idle":494378,"limitMs":23000},{"stage":379,"gate":"普通","hp":5877,"attack":156,"armor":21,"penetration":203,"interval":1330,"reward":685659,"idle":536400,"limitMs":24000},{"stage":380,"gate":"普通","hp":8028,"attack":128,"armor":77,"penetration":203,"interval":1160,"reward":760289,"idle":536400,"limitMs":25000},{"stage":381,"gate":"普通","hp":11393,"attack":138,"armor":73,"penetration":203,"interval":1410,"reward":494378,"idle":494378,"limitMs":22000},{"stage":382,"gate":"小卡","hp":14470,"attack":213,"armor":40,"penetration":140,"interval":1240,"limitMs":17000,"reward":1720678,"idle":1821894},{"stage":383,"gate":"普通","hp":6027,"attack":135,"armor":19,"penetration":206,"interval":1110,"reward":685659,"idle":536400,"limitMs":24000},{"stage":384,"gate":"普通","hp":8254,"attack":160,"armor":78,"penetration":206,"interval":1680,"reward":824913,"idle":581994,"limitMs":25000},{"stage":385,"gate":"普通","hp":10173,"attack":130,"armor":84,"penetration":206,"interval":1390,"reward":581994,"idle":581994,"limitMs":22000},{"stage":386,"gate":"普通","hp":10364,"attack":121,"armor":56,"penetration":206,"interval":1200,"reward":662967,"idle":581994,"limitMs":23000},{"stage":387,"gate":"普通","hp":11362,"attack":150,"armor":94,"penetration":206,"interval":1520,"reward":807175,"idle":631464,"limitMs":24000},{"stage":388,"gate":"大卡","hp":36832,"attack":258,"armor":41,"penetration":96,"interval":1370,"limitMs":38500,"reward":3184772,"idle":3733871,"chargeMs":20790,"openingAttack":129},{"stage":389,"gate":"普通","hp":5978,"attack":85,"armor":84,"penetration":206,"interval":750,"reward":685138,"idle":685138,"limitMs":22000},{"stage":390,"gate":"普通","hp":7804,"attack":105,"armor":109,"penetration":209,"interval":1090,"reward":780461,"idle":685138,"limitMs":23000},{"stage":391,"gate":"普通","hp":6094,"attack":159,"armor":53,"penetration":209,"interval":1350,"reward":950227,"idle":743375,"limitMs":24000},{"stage":392,"gate":"普通","hp":7804,"attack":101,"armor":109,"penetration":209,"interval":930,"reward":895031,"idle":631464,"limitMs":25000},{"stage":393,"gate":"普通","hp":10812,"attack":116,"armor":106,"penetration":209,"interval":1180,"reward":631464,"idle":631464,"limitMs":22000},{"stage":394,"gate":"小卡","hp":14859,"attack":105,"armor":41,"penetration":188,"interval":650,"limitMs":14500,"reward":1866936,"idle":1976755},{"stage":395,"gate":"普通","hp":6094,"attack":116,"armor":51,"penetration":209,"interval":880,"reward":875785,"idle":685138,"limitMs":24000},{"stage":396,"gate":"普通","hp":7769,"attack":157,"armor":111,"penetration":209,"interval":1450,"reward":1053653,"idle":743375,"limitMs":25000},{"stage":397,"gate":"普通","hp":9573,"attack":122,"armor":118,"penetration":212,"interval":1160,"reward":743375,"idle":743375,"limitMs":22000},{"stage":398,"gate":"普通","hp":10491,"attack":92,"armor":89,"penetration":236,"interval":970,"reward":780461,"idle":685138,"limitMs":23000},{"stage":399,"gate":"普通","hp":11024,"attack":119,"armor":127,"penetration":236,"interval":1290,"reward":875785,"idle":685138,"limitMs":24000},{"stage":400,"gate":"大卡","hp":29905,"attack":327,"armor":42,"penetration":98,"interval":1430,"limitMs":28500,"reward":3749194,"idle":6722692,"chargeMs":15390,"openingAttack":164},{"stage":401,"gate":"普通","hp":5721,"attack":154,"armor":123,"penetration":214,"interval":1340,"reward":949504,"idle":949504,"limitMs":22000},{"stage":402,"gate":"普通","hp":7445,"attack":263,"armor":149,"penetration":130,"interval":1940,"reward":1081609,"idle":949504,"limitMs":23000},{"stage":403,"gate":"普通","hp":6134,"attack":306,"armor":91,"penetration":187,"interval":2200,"reward":1213714,"idle":949504,"limitMs":24000},{"stage":404,"gate":"普通","hp":7445,"attack":171,"armor":149,"penetration":214,"interval":1500,"reward":1345819,"idle":949504,"limitMs":25000},{"stage":405,"gate":"普通","hp":10362,"attack":202,"armor":146,"penetration":214,"interval":2030,"reward":1030212,"idle":1030212,"limitMs":22000},{"stage":406,"gate":"小卡","hp":15380,"attack":509,"armor":42,"penetration":54,"interval":2380,"limitMs":17000,"reward":2807230,"idle":2972362},{"stage":407,"gate":"普通","hp":6185,"attack":263,"armor":87,"penetration":187,"interval":1730,"reward":1316880,"idle":1030212,"limitMs":24000},{"stage":408,"gate":"普通","hp":7445,"attack":300,"armor":149,"penetration":160,"interval":2300,"reward":1460214,"idle":1030212,"limitMs":25000},{"stage":409,"gate":"普通","hp":9196,"attack":183,"armor":156,"penetration":214,"interval":1690,"reward":1030212,"idle":1030212,"limitMs":22000},{"stage":410,"gate":"普通","hp":9831,"attack":196,"armor":126,"penetration":217,"interval":1820,"reward":1173546,"idle":1030212,"limitMs":23000},{"stage":411,"gate":"普通","hp":10568,"attack":214,"armor":165,"penetration":217,"interval":2140,"reward":1316880,"idle":1030212,"limitMs":24000},{"stage":412,"gate":"大卡","hp":23560,"attack":281,"armor":70,"penetration":148,"interval":2060,"limitMs":21500,"reward":5195853,"idle":9316702},{"stage":413,"gate":"普通","hp":5340,"attack":236,"armor":172,"penetration":194,"interval":1500,"reward":1212792,"idle":1212792,"limitMs":22000},{"stage":414,"gate":"普通","hp":6933,"attack":276,"armor":198,"penetration":194,"interval":2130,"reward":1381528,"idle":1212792,"limitMs":23000},{"stage":415,"gate":"普通","hp":5765,"attack":312,"armor":139,"penetration":194,"interval":2390,"reward":1550264,"idle":1212792,"limitMs":24000},{"stage":416,"gate":"普通","hp":6933,"attack":344,"armor":198,"penetration":135,"interval":1970,"reward":1865115,"idle":1315879,"limitMs":25000},{"stage":417,"gate":"普通","hp":9712,"attack":211,"armor":195,"penetration":223,"interval":1860,"reward":1212792,"idle":1212792,"limitMs":22000},{"stage":418,"gate":"小卡","hp":15967,"attack":357,"armor":44,"penetration":55,"interval":1520,"limitMs":14500,"reward":3890425,"idle":4119273},{"stage":419,"gate":"普通","hp":5816,"attack":388,"armor":135,"penetration":135,"interval":1920,"reward":1682036,"idle":1315879,"limitMs":24000},{"stage":420,"gate":"普通","hp":6933,"attack":425,"armor":198,"penetration":135,"interval":2490,"reward":1865115,"idle":1315879,"limitMs":25000},{"stage":421,"gate":"普通","hp":8591,"attack":192,"armor":205,"penetration":223,"interval":1850,"reward":1315879,"idle":1315879,"limitMs":22000},{"stage":422,"gate":"普通","hp":9226,"attack":205,"armor":175,"penetration":223,"interval":1690,"reward":1498958,"idle":1315879,"limitMs":23000},{"stage":423,"gate":"普通","hp":9465,"attack":225,"armor":215,"penetration":226,"interval":1960,"reward":1825010,"idle":1427729,"limitMs":24000},{"stage":424,"gate":"大卡","hp":44030,"attack":493,"armor":44,"penetration":56,"interval":2390,"limitMs":38500,"reward":7200718,"idle":6828267,"chargeMs":20790,"openingAttack":247},{"stage":425,"gate":"普通","hp":6468,"attack":147,"armor":104,"penetration":226,"interval":1170,"reward":1549086,"idle":1549086,"limitMs":22000},{"stage":426,"gate":"普通","hp":8454,"attack":147,"armor":131,"penetration":226,"interval":1270,"reward":1764610,"idle":1549086,"limitMs":23000},{"stage":427,"gate":"普通","hp":6764,"attack":249,"armor":71,"penetration":199,"interval":1770,"reward":2148447,"idle":1680758,"limitMs":24000},{"stage":428,"gate":"普通","hp":8454,"attack":171,"armor":131,"penetration":228,"interval":1350,"reward":2382291,"idle":1680758,"limitMs":25000},{"stage":429,"gate":"普通","hp":11736,"attack":179,"armor":128,"penetration":228,"interval":1600,"reward":1823622,"idle":1823622,"limitMs":22000},{"stage":430,"gate":"小卡","hp":19009,"attack":198,"armor":44,"penetration":151,"interval":1060,"limitMs":17000,"reward":4969197,"idle":5261503},{"stage":431,"gate":"普通","hp":6764,"attack":189,"armor":67,"penetration":228,"interval":1300,"reward":2529205,"idle":1978630,"limitMs":24000},{"stage":432,"gate":"普通","hp":8454,"attack":224,"armor":131,"penetration":228,"interval":1870,"reward":2584786,"idle":1823622,"limitMs":25000},{"stage":433,"gate":"普通","hp":10405,"attack":195,"armor":140,"penetration":199,"interval":1580,"reward":1823622,"idle":1823622,"limitMs":22000},{"stage":434,"gate":"普通","hp":11061,"attack":152,"armor":109,"penetration":228,"interval":1390,"reward":2077344,"idle":1823622,"limitMs":23000},{"stage":435,"gate":"普通","hp":11578,"attack":192,"armor":150,"penetration":228,"interval":1710,"reward":2331065,"idle":1823622,"limitMs":24000},{"stage":436,"gate":"大卡","hp":38043,"attack":272,"armor":44,"penetration":154,"interval":1440,"limitMs":33500,"reward":9197399,"idle":16491887,"chargeMs":18090,"openingAttack":136},{"stage":437,"gate":"普通","hp":6458,"attack":166,"armor":139,"penetration":231,"interval":1290,"reward":2527283,"idle":2527283,"limitMs":22000},{"stage":438,"gate":"普通","hp":8433,"attack":163,"armor":167,"penetration":231,"interval":1630,"reward":2878905,"idle":2527283,"limitMs":23000},{"stage":439,"gate":"普通","hp":6909,"attack":354,"armor":104,"penetration":140,"interval":1890,"reward":3230527,"idle":2527283,"limitMs":24000},{"stage":440,"gate":"普通","hp":8433,"attack":177,"armor":167,"penetration":231,"interval":1470,"reward":3582148,"idle":2527283,"limitMs":25000},{"stage":441,"gate":"普通","hp":11745,"attack":150,"armor":164,"penetration":231,"interval":1440,"reward":2742102,"idle":2742102,"limitMs":22000},{"stage":442,"gate":"小卡","hp":19036,"attack":332,"armor":45,"penetration":157,"interval":1750,"limitMs":17000,"reward":8107083,"idle":8583971},{"stage":443,"gate":"普通","hp":6947,"attack":149,"armor":101,"penetration":231,"interval":1190,"reward":3505121,"idle":2742102,"limitMs":24000},{"stage":444,"gate":"普通","hp":8433,"attack":322,"armor":167,"penetration":140,"interval":1990,"reward":3886631,"idle":2742102,"limitMs":25000},{"stage":445,"gate":"普通","hp":10581,"attack":196,"armor":174,"penetration":231,"interval":1700,"reward":2742102,"idle":2742102,"limitMs":22000},{"stage":446,"gate":"普通","hp":11237,"attack":177,"armor":143,"penetration":231,"interval":1510,"reward":3123612,"idle":2742102,"limitMs":23000},{"stage":447,"gate":"普通","hp":11649,"attack":171,"armor":188,"penetration":234,"interval":1540,"reward":3803057,"idle":2975180,"limitMs":24000},{"stage":448,"gate":"大卡","hp":43897,"attack":208,"armor":46,"penetration":210,"interval":1210,"limitMs":38500,"reward":15005257,"idle":26905978,"chargeMs":20790,"openingAttack":104},{"stage":449,"gate":"普通","hp":6835,"attack":137,"armor":130,"penetration":234,"interval":1220,"reward":3800165,"idle":3800165,"limitMs":22000},{"stage":450,"gate":"普通","hp":8951,"attack":158,"armor":158,"penetration":234,"interval":1500,"reward":4328884,"idle":3800165,"limitMs":23000},{"stage":451,"gate":"普通","hp":7298,"attack":341,"armor":94,"penetration":204,"interval":2050,"reward":4857603,"idle":3800165,"limitMs":24000},{"stage":452,"gate":"普通","hp":8951,"attack":185,"armor":158,"penetration":234,"interval":1630,"reward":5386321,"idle":3800165,"limitMs":25000},{"stage":453,"gate":"普通","hp":12452,"attack":167,"armor":155,"penetration":234,"interval":1580,"reward":4123180,"idle":4123180,"limitMs":22000},{"stage":454,"gate":"小卡","hp":17296,"attack":425,"armor":47,"penetration":60,"interval":1710,"limitMs":14500,"reward":12190270,"idle":12907345},{"stage":455,"gate":"普通","hp":7350,"attack":198,"armor":90,"penetration":237,"interval":1330,"reward":5270499,"idle":4123180,"limitMs":24000},{"stage":456,"gate":"普通","hp":8951,"attack":329,"armor":158,"penetration":176,"interval":2150,"reward":5844159,"idle":4123180,"limitMs":25000},{"stage":457,"gate":"普通","hp":11070,"attack":203,"armor":166,"penetration":237,"interval":1860,"reward":4123180,"idle":4123180,"limitMs":22000},{"stage":458,"gate":"普通","hp":11768,"attack":208,"armor":133,"penetration":237,"interval":1670,"reward":4696839,"idle":4123180,"limitMs":23000},{"stage":459,"gate":"普通","hp":12313,"attack":235,"armor":176,"penetration":237,"interval":1990,"reward":5718492,"idle":4473650,"limitMs":24000},{"stage":460,"gate":"大卡","hp":41546,"attack":483,"armor":48,"penetration":165,"interval":2410,"limitMs":33500,"reward":22562756,"idle":21395717,"chargeMs":18090,"openingAttack":242}]);
const supplyGates = [12,16,22,28,34,40,...expansionMaps.flatMap(map=>[map.elite,map.end])];
const canUseSupply = ()=>ready()&&supplyGates.includes(state.stage)&&
  ['战败','超时','同归于尽'].includes(state.stageOutcome);

function nextUpgradeWait() {
  const live=state;
  state={...live,log:[]};
  try {
    const cost=nextPrice(0);
    let ms=0;
    while (funds()<cost&&ms<180000) {
      const tick=timeToIncome();
      tickIdle(tick);
      ms+=tick;
    }
    return ms;
  } finally {
    state=live;
  }
}

function videoQuote(plan) {
  if (!canUseSupply()||state.adUsed) return null;
  const wait=nextUpgradeWait();
  const watch=plan.seconds*1000;
  const advance=Math.min(wait,(plan.coverage??plan.seconds+plan.bonus)*1000);
  if (!advance||advance-watch<plan.minimum*1000) return null;
  return {wait,watch,advance,net:advance-watch};
}

function beginSupplyVideo(plan) {
  const quote=videoQuote(plan);
  if (!quote) return false;
  ad=quote;
  return true;
}

function advanceSupply(ms) {
  tickIdle(ms);
  state.rewardSavedMs=(state.rewardSavedMs??0)+ms;
}

function closeSupplyVideo(completed,watchedMs) {
  if (!ad) return false;
  const {watch,wait,advance}=ad;
  ad=null;
  const elapsed=completed?watch:Math.min(watch,Math.max(0,Math.round(watchedMs)||0));
  state.clock+=elapsed;
  state.rewardWatchMs=(state.rewardWatchMs??0)+elapsed;
  advanceSupply(completed?advance:Math.min(wait,elapsed));
  if (completed) {
    state.adUsed=true;
    note('视频补给到账');
  }
  save();
  return completed;
}

function voucherQuote(plan) {
  if (!canUseSupply()||!state.vouchers||state.voucherStage===state.stage) return 0;
  const wait=nextUpgradeWait();
  return wait>=plan.minimum*1000?Math.min(wait,plan.seconds*1000):0;
}

function useSupplyVoucher(plan) {
  const ms=voucherQuote(plan);
  if (!ms) return 0;
  state.vouchers--;
  state.voucherStage=state.stage;
  advanceSupply(ms);
  note('使用远征加速券，省 '+Math.ceil(ms/1000)+' 秒攒币');
  save();
  return ms;
}

const modules = {
  rail: {name:'破甲线圈',skill:'强化穿透，适合护甲高的敌舰'},
  shield: {name:'偏转护盾',skill:'增加舰体与护甲，适合扛不住的复战'},
  targeting: {name:'追猎火控',skill:'加快出手并提高暴击伤害，适合超时的复战'},
};

function moduleStats(base,id,power) {
  if (id==='rail') return {...base,attack:base.attack+power,penetration:base.penetration+Math.max(1,Math.floor(power/2))};
  if (id==='shield') return {...base,hp:base.hp+power*8,armor:base.armor+Math.max(1,Math.floor(power/2))};
  if (id==='targeting') return {...base,interval:Math.max(400,Math.round(base.interval*(1-power/50))),
    critMultiplier:base.critMultiplier+power*2};
  return base;
}

function dutyQuote(seconds) {
  if (!canUseSupply()||state.dutyStage===state.stage) return 0;
  const wait=nextUpgradeWait();
  return wait>=20000?Math.min(wait,seconds*1000):0;
}

function useDutySupply(seconds) {
  const ms=dutyQuote(seconds);
  if (ms) {
    state.dutyStage=state.stage;
    advanceSupply(ms);
    note('后勤补给，省 '+Math.ceil(ms/1000)+' 秒攒币');
  }
  return ms;
}


const chapters = [
    {name:'外环警戒区', brief:'校准舰体，穿过外环巡逻线。', ships:['巡线无人机','浮标哨戒艇','碎石清障艇','外环拦截艇','近轨巡逻舰','双翼侦察艇','静默哨舰','边境护卫舰']},
    {name:'碎星航道', brief:'穿过碎石带，夺取通往中继站的航道。', ships:['引航快艇','裂石护卫舰','航道炮艇','断航者','废轨巡防舰','矿环护卫舰','信标巡洋舰','重铸守卫']},
    {name:'失联中继站', brief:'穿越失联阵列，重新接通远航信标。', ships:['阵列侦察舰','中继巡逻舰','回波猎舰','信号扰流艇','频闪护卫舰','沉默信标','中继驱逐舰','远程拦截舰']},
    {name:'磁暴前线', brief:'越过磁暴带，接近中枢的内环防线。', ships:['磁弧快艇','电离护卫舰','前线驱逐舰','风暴壁垒','电幕哨舰','极光巡洋舰','涡流护航舰','内环监视舰']},
    {name:'子午线中枢', brief:'突破最后一层防线，抵达子午线中枢。', ships:['内环猎舰','中枢门卫','轨道护航舰','终端拦截舰','冕环巡洋舰','零点护卫舰','核心屏障舰','子午线守卫']},
  ];
const campaignTotal = setup.enemies.length;
const expansionFirstStage = expansionMaps[0].start;
const expansionMap = stage => expansionMaps.find(map => stage >= map.start && stage <= map.end);
const isExtendedSector = stage => stage >= expansionFirstStage && stage <= campaignTotal;

// Save data keeps progress in the original 5,000-unit batch, including partial legacy batches.
const incomePeriod = target => target?.incomePeriodMs ?? 5000;
const timeToIncome = () => (5000-state.idleMs)*incomePeriod(enemy())/5000;

const regularFight = model.fight;
model.fight = (stats, target, phase, observe) => {
  if (!target.combatTimePercent) return regularFight(stats,target,phase,observe);
  const clock = ms => Math.round(ms*target.combatTimePercent/100);
  const result = regularFight(stats,target,phase,observe && (frame => observe({...frame,t:clock(frame.t)})));
  return {...result,seconds:clock(result.seconds*1000)/1000};
};

function campaignDescriptor(stage) {
  const id = Math.max(1, Math.min(campaignTotal, stage));
  const map = expansionMap(id);
  if (map) return {chapter: chapters.length + expansionMaps.indexOf(map), chapterName: map.name, name: map.ships[id-map.start]};
  const chapter = Math.floor((id-1)/8);
  return {chapter, chapterName: chapters[chapter].name, name: chapters[chapter].ships[(id-1)%8]};
}

function campaignIncome(target) {
  if (!target || !isExtendedSector(target.stage)) return target?.idle ?? 0;
  // Keep an unexpected high-rank build within the same 5-second gold cadence.
  const share = target.gate === '大卡' ? 0.19 : 0.145;
  return Math.max(target.idle, Math.ceil(nextPrice(0) * share));
}

// The native campaign shares the combat model with the original trial.
const $ = nativeField;
const tracks = model.TRACKS;
const labels = {weapon:'火力',hull:'装甲',aim:'校准'};
const removedSaveFields = [
  'expansionDamage','stage16BattleMs','synergyStage','synergyUnlocked','salvageStage','salvageMs',
  'rescuePlan','rescueAccepted','rescueDismissed','firstTrack','earlyHull','eligible28','queued',
  'queueGoal','lateChoice','misbuys','retryGrantUsed','grantUsed',
];
const fresh = () => ({
  stage:1,seed:42,wallet:0,levels:model.initial(),policy:'manual',auto:false,manualFitting:false,speed:1,
  attempt:0,idleMs:0,idleTicks:0,adUsed:false,stageOutcome:null,
  orders:[],skin:'standard',vouchers:0,voucherStage:null,dutyOwned:false,dutyStage:null,log:[],clock:0,
});
// Beyond this price the exponential curve can no longer quote every coin exactly.
const priceCeiling=model.price({weapon:407,hull:0,aim:0});
const upgradePrice=levels=>Math.min(priceCeiling,model.price(levels));
const maxTrackLevel=1000000; // Keeps cent-based critical damage within exact integer arithmetic.
const policies=['manual','balanced','output','defense',...tracks];
const playableSpeed=value=>[1,2,4,12].includes(value);

function cleanGateReport(report,stage,seconds) {
  if (![12,16,220,460].includes(stage) || !report ||
      !Number.isSafeInteger(report.endured) || report.endured<0 ||
      !Number.isFinite(report.enemyMax) || report.enemyMax<=0 ||
      !Array.isArray(report.events) || report.events.length>24) return null;
  const events=[];
  for(const frame of report.events){
    if(!frame || !Number.isSafeInteger(frame.ms) || frame.ms<0 || frame.ms>Math.round(seconds*1000) ||
       ![frame.hp,frame.enemyHp,frame.taken,frame.dealt].every(n=>Number.isFinite(n)&&n>=0)) return null;
    const {ms,hp,enemyHp,taken,dealt}=frame;
    events.push({ms,hp,enemyHp,taken,dealt});
  }
  return {endured:report.endured,enemyMax:report.enemyMax,events};
}

function campaignSaveState(saved) {
  const result={...fresh(),...saved,levels:{...fresh().levels,...saved.levels}};
  if (!Number.isInteger(result.stage) || result.stage<1 || result.stage>campaignTotal+1 ||
      !tracks.every(key=>Number.isInteger(result.levels[key]) && result.levels[key]>=0 && result.levels[key]<=maxTrackLevel) ||
      !playableSpeed(result.speed) || !policies.includes(result.policy) ||
      !['auto','adUsed','dutyOwned','manualFitting'].every(key=>typeof result[key]==='boolean') ||
      !Number.isSafeInteger(result.seed) || !['attempt','idleTicks','vouchers'].every(key=>Number.isSafeInteger(result[key]) && result[key]>=0) ||
      !Number.isFinite(result.clock) || result.clock<0 || !Number.isFinite(result.idleMs) ||
      result.idleMs<0 || result.idleMs>=5000 || !Array.isArray(result.log) ||
      typeof result.skin!=='string' || (result.stageOutcome!==null && typeof result.stageOutcome!=='string') ||
      (result.cooldown!==undefined && (!Number.isFinite(result.cooldown) || result.cooldown<0 || result.cooldown>2000)))
    return null;
  if (!Number.isSafeInteger(result.wallet) || result.wallet<0) {
    // 1.24 serialized an overflowing high-rank wallet as JSON null.
    if (model.rank(result.levels)<408 ||
        !(result.wallet===null || (Number.isInteger(result.wallet) && result.wallet>Number.MAX_SAFE_INTEGER))) return null;
    result.wallet=result.wallet===null ? 0 : Number.MAX_SAFE_INTEGER;
    result.log=[{stage:result.stage,time:result.clock/1000,message:'恢复旧版超限余额：'+result.wallet+' 金币；原强化等级已保留'},...result.log];
  }
  result.levels=Object.fromEntries(tracks.map(key=>[key,result.levels[key]]));
  result.log=result.log.filter(entry=>entry && typeof entry.message==='string' && Number.isInteger(entry.stage) && entry.stage>=1 && entry.stage<=campaignTotal+1 && Number.isFinite(entry.time)).slice(0,240);
  result.orders=Array.isArray(result.orders)?result.orders.filter(order=>order && typeof order.number==='string' &&
    typeof order.product==='string' && Number.isFinite(order.at) &&
    ['priceYuan','commerceVersion','stage','gold'].every(k=>order[k]==null || Number.isSafeInteger(order[k])) &&
    (order.refit==null || typeof order.refit==='string')):[];
  for(const field of removedSaveFields) delete result[field];
  const cleanComparison = value => {
    const validRun = run => run && typeof run.outcome === 'string' &&
      [run.seconds,run.hp,run.enemyHp].every(n=>Number.isFinite(n) && n>=0);
    if (!Number.isInteger(value?.stage) || value.stage<1 || value.stage>setup.enemies.length ||
        !validRun(value.current)) return null;
    const restored = run => {
      const {seconds,hp,enemyHp,outcome}=run;
      const report=cleanGateReport(run.report,value.stage,seconds);
      const bd = run.breakdown;
      const valid = bd && bd.stage === value.stage &&
        ['hits','crits','penetration'].every(k => Number.isSafeInteger(bd[k]) && bd[k]>=0) &&
        ['normalDamage','critDamage','takenDamage','mitigatedDamage','healedHp'].every(k => Number.isFinite(bd[k]) && bd[k]>=0);
      return {seconds,hp,enemyHp,outcome,...(report?{report}:{}),...(valid?{breakdown:bd}:{})};
    };
    return {stage:value.stage,current:restored(value.current),previous:validRun(value.previous)?restored(value.previous):null};
  };
  result.lastComparison=cleanComparison(result.lastComparison);
  if (Array.isArray(result.log)) result.log=result.log.map(row=>row?.comparison ?
    {...row,comparison:row.comparison.stage===row.stage?cleanComparison(row.comparison):null} : row);
  return result;
}
let invalidInitial=false;
function load() {
  if (nativeInitialSave==null) return fresh();
  try {
    const raw=JSON.parse(nativeInitialSave);
    if(raw?.version===1&&Number.isInteger(raw.state?.stage)&&raw.state.stage>=1&&raw.state.stage<=setup.enemies.length+1)
      {
        const saved=campaignSaveState(raw.state);
        if(saved) return saved;
      }
  } catch {}
  invalidInitial=true;
  return fresh();
}
let state=load(), battle=null, ad=null, cooldown=state.cooldown??0;
let fittingHold=false;
const enemy=()=>setup.enemies[state.stage-1];
const canFit=()=>!battle&&!ad&&!!enemy();
const canRetryAfterRefit=()=>Number.isInteger(state.attemptRank)&&model.rank(state.levels)>state.attemptRank;
const ready=(manual=false)=>canFit()&&(cooldown<=0||(manual&&canRetryAfterRefit()));
const canEarn=()=>!!state.stageOutcome&&!!enemy();
const owns=product=>state.orders.some(order=>order.product===product);
const funds=()=>state.wallet;
const nextPrice=offset=>upgradePrice({...state.levels,weapon:state.levels.weapon+offset});

function save() {
  return nativeWrite(JSON.stringify({version:1,state:{...state,cooldown}}));
}
function note(message, comparison) {
  state.log.unshift({stage:state.stage,time:Math.round(state.clock/100)/10,message});
  if(comparison)state.log[0].comparison=comparison;
  if(state.log.length>240)state.log.pop();
}
function buy(track) {
  const cost=nextPrice(0);
  if(state.levels[track]>=maxTrackLevel || funds()<cost)return false;
  state.wallet-=cost;
  state.levels[track]++;
  note('强化 '+labels[track]+' → '+state.levels[track]+' 级，花 '+cost+' 金币');
  return true;
}
function buyManually(track) {
  if (!canFit()) return false;
  const previous=state;
  const trial={...state,levels:{...state.levels},log:[...state.log]};
  if (cooldown>0 && !Number.isInteger(trial.attemptRank)) trial.attemptRank=model.rank(trial.levels);
  state=trial;
  if (buy(track)) {
    if (state.auto) state.manualFitting=true;
    if (save()) return true;
  }
  state=previous;
  return false;
}

function startBattle(manual=false) {
  if(!ready(manual))return false;
  if (state.manualFitting) {
    state.manualFitting=false;
    if (!save()) { state.manualFitting=true; return false; }
  }
  cooldown=0;
  const opponent=enemy();
  const stats=model.player(state.levels), phase=model.phase(state.seed,state.stage,state.attempt+1);
  const frames=[{t:0,hp:stats.hp*100,enemyHp:opponent.hp*100,hits:0,crits:0}];
  const result=model.fight(stats,opponent,phase,frame=>frames.push(frame));
  battle={result,frames,opponent,ms:0,i:0,stats};
  nativeGame.attachMotion(battle);
  state.attemptRank=model.rank(state.levels);
  return true;
}
function finishBattle(result) {
  const previous=state.attempt>0 && state.lastComparison?.stage===state.stage ? state.lastComparison.current : null;
  const {seconds,hp,enemyHp,outcome}=result;
  const breakdown = {stage:state.stage, penetration:battle.stats.penetration,
    hits:result.hits, crits:result.crits, normalDamage:0, critDamage:0,
    mitigatedDamage:0, takenDamage:0, healedHp:0};
  let priorHp = battle.frames[0].hp;
  for (const frame of battle.frames.slice(1)) {
    breakdown[frame.critical ? 'critDamage' : 'normalDamage'] += frame.outgoing / 100;
    breakdown.takenDamage += frame.incoming / 100;
    breakdown.mitigatedDamage += frame.mitigated / 100;
    breakdown.healedHp += (frame.hp - priorHp + frame.incoming) / 100;
    priorHp = frame.hp;
  }
  const current={seconds,hp,enemyHp,outcome,breakdown};
  if ([12,16,220,460].includes(state.stage)) {
    const frames=battle.frames;
    let events=[];
    if (state.stage===220) {
      const first=frames.find(f=>f.t>=battle.opponent.chargeMs && f.incoming>0);
      if (first) events=[first];
    } else if (state.stage===16 || state.stage===460) {
      events=frames.filter(f=>f.t>=Math.round(seconds*1000)-4000 && (f.incoming>0 || f.outgoing>0)).slice(-24);
    }
    current.report={enemyMax:battle.opponent.hp,endured:frames.filter(f=>f.incoming>0 && f.hp>0).length,
      events:events.map(f=>({ms:f.t,hp:f.hp/100,enemyHp:f.enemyHp/100,taken:f.incoming/100,dealt:f.outgoing/100}))};
  }
  battle=null;
  const comparison={stage:state.stage,previous,current};
  state.lastComparison=comparison;
  state.attempt++;
  if(result.win){
    const target=enemy();
    state.wallet=Math.min(Number.MAX_SAFE_INTEGER,state.wallet+target.reward);
    note('胜利 · '+result.seconds.toFixed(1)+' 秒 · 首通 +'+target.reward+' 金币',comparison);
    state.stage++;
    Object.assign(state,{attempt:0,idleMs:0,idleTicks:0,adUsed:false,stageOutcome:null});
    if(!enemy()){
      note('完成全部 '+campaignTotal+' 关');
      state.auto=false;
    }
  }else{
    state.stageOutcome=result.outcome;
    cooldown=2000;
    note(result.outcome+' · '+result.seconds.toFixed(1)+' 秒',comparison);
  }
  save();
}
function tickIdle(ms) {
  if(!canEarn())return;
  state.idleMs+=ms*5000/incomePeriod(enemy());
  while(state.idleMs>=5000){
    state.idleMs-=5000;
    state.idleTicks++;
    state.wallet=Math.min(Number.MAX_SAFE_INTEGER,state.wallet+campaignIncome(enemy()));
  }
}
function autoTrack(levels,policy) {
  const available=tracks.filter(track=>levels[track]<maxTrackLevel);
  if (!available.length) return null;
  if (tracks.includes(policy)) {
    if (model.rank(levels)<3) return policy;
    return available.reduce((lowest,track)=>levels[track]<levels[lowest]?track:lowest);
  }
  const choice=model.choice(levels,policy);
  return available.includes(choice)?choice:available[0];
}

function policyQuote(policy) {
  const levels={...state.levels};
  let balance=funds();
  if (policy!=='manual' && enemy()) {
    let price=upgradePrice(levels);
    while(balance>=price){
      const track=autoTrack(levels,policy);
      if(!track)break;
      balance-=price;
      levels[track]++;
      price=upgradePrice(levels);
    }
  }
  return JSON.stringify({levels,cost:funds()-balance,balance});
}

function automate() {
  if(!ready()||state.manualFitting)return;
  if(state.policy!=='manual'){
    while(funds()>=nextPrice(0)){
      const track=autoTrack(state.levels,state.policy);
      if(!track || !buy(track))break;
    }
  }
  if(!fittingHold&&state.auto&&(!canEarn()||state.attemptRank!==model.rank(state.levels)))startBattle();
}
let interactiveTick = false;
function step(delta) {
  let left=delta;
  while(left>0.000001&&enemy()){
    if(ad)return;
    if(battle){
      const end=Math.round(battle.result.seconds*1000);
      const elapsed=Math.min(left*state.speed,end-battle.ms);
      battle.ms+=elapsed;
      state.clock+=elapsed;
      left-=elapsed/state.speed;
      while(battle.i+1<battle.frames.length&&battle.frames[battle.i+1].t<=battle.ms)battle.i++;
      if(battle.ms===end) {
        const won = battle.result.win;
        finishBattle(battle.result);
        if (interactiveTick && won) return;
      }
      continue;
    }
    if(cooldown>0){
      const elapsed=Math.min(left,cooldown);
      cooldown-=elapsed;
      state.clock+=elapsed;
      left-=elapsed;
      continue;
    }
    automate();
    if(battle)continue;
    const elapsed=canEarn()?Math.min(left,timeToIncome()):left;
    state.clock+=elapsed;
    left-=elapsed;
    tickIdle(elapsed);
  }
}
function render() {
  $('status').textContent=ad?'视频播放中':battle?'交战中':cooldown>0&&!canRetryAfterRefit()?'复战准备':enemy()?(canEarn()?(state.stageOutcome??'待复战'):'待出发'):'已通关';
  $('fight').disabled=!ready(true);
  for(const track of tracks)$(track).disabled=!canFit()||state.levels[track]>=maxTrackLevel||funds()<nextPrice(0);
}
$('fight').onclick=()=>startBattle(true);
$('auto').onchange=e=>{state.auto=e.target.checked;state.manualFitting=false;save();};
$('speed').onchange=e=>{state.speed=Number(e.target.value);save();};
$('policy').onchange=e=>{state.policy=e.target.value;save();};
for(const track of tracks)$(track).onclick=()=>buyManually(track);

setup.video.seconds = 30;
const videoGoldCanApply = ()=>!(model.rank(state.levels)>state.attemptRank);
const legacyDuty = ()=>state.legacyDuty===true||state.orders.some(o=>['firstPurchase','expedition'].includes(o.product)&&o.commerceVersion!==3);
const issueDutySupply=useDutySupply;
useDutySupply=seconds=>legacyDuty()?issueDutySupply(seconds):0;
const originalDutyQuote=dutyQuote;
dutyQuote=seconds=>legacyDuty()?originalDutyQuote(seconds):0;
const singleUpgradeWait=nextUpgradeWait;
function assessVideoSupply() {
  if (ad) return {status:'busy',offer:null};
  const offer = {
    stage:state.stage,watch:setup.video.seconds*1000,
    gold:0,wait:0,advance:0,directAvailable:false,
  };
  if (!enemy()) return {status:'complete',offer};
  if (state.adUsed) return {status:'claimed',offer};

  // Playback is always optional. Only the existing campaign shortage can pay out.
  if (canEarn() && !battle && !wreckBattle && !contractBattle) {
    offer.wait = singleUpgradeWait();
    if (offer.wait>0 && videoGoldCanApply()) {
      const live = state;
      state = {...live};
      try {
        advanceSupply(offer.wait);
        if (Number.isSafeInteger(funds())) {
          offer.gold = state.wallet-live.wallet;
          offer.advance = offer.gold>0 ? offer.wait : 0;
          offer.directAvailable = offer.gold>0;
        }
      } finally {
        state = live;
      }
    }
  }
  return {status:'available',offer};
}

function applyVideoGold(offer) {
  if (offer.advance) advanceSupply(offer.advance);
}

function videoSupplySnapshot() {
  const {status,offer} = assessVideoSupply();
  const empty = {
    status,watchSeconds:setup.video.seconds,waitSeconds:0,waitAfterSeconds:0,
    gold:0,immediateGold:0,upgrades:0,directAvailable:false,
  };
  if (status!=='available') return empty;
  const live = state;
  state = {...live};
  try {
    applyVideoGold(offer);
    let available = funds(), upgrades = 0;
    while (available>=nextPrice(upgrades)) {
      available -= nextPrice(upgrades);
      upgrades++;
    }
    return {
      ...empty,waitSeconds:offer.wait/1000,waitAfterSeconds:offer.wait>0 ? singleUpgradeWait()/1000 : 0,
      gold:offer.gold,immediateGold:offer.gold,upgrades,directAvailable:offer.directAvailable,
    };
  } finally {
    state = live;
  }
}

function settleNativeVideo(completed,watchedMs,{direct=false}={}) {
  if (!ad) return false;
  const offer = ad;
  ad = null;
  if (offer.stage!==state.stage) return false;
  if (!offer.gold) return completed;

  const elapsed = completed ? offer.watch : Math.min(offer.watch,Math.max(0,Math.round(watchedMs)||0));
  const prior = state;
  const priorCooldown = cooldown;
  state = {...prior,log:[...prior.log]};
  const overlap = Math.min(cooldown,elapsed);
  cooldown -= overlap;
  state.clock += elapsed;
  state.rewardWatchMs = (state.rewardWatchMs??0)+elapsed-overlap;
  if (completed) {
    applyVideoGold(offer);
    state.adUsed = true;
    note((direct?'免播':'视频')+'补给到账 +'+offer.gold+' 金币，可自行选择强化');
  } else if (offer.directAvailable) {
    advanceSupply(Math.min(offer.wait,elapsed-overlap));
  }
  if (save()) return completed;
  state = prior;
  cooldown = priorCooldown;
  return false;
}

function snapshot() {
  render();
  const t=enemy();
  const missing=Math.max(0,nextPrice(0)-funds());
  const canWait=canEarn()&&!battle&&!ad&&missing>0;
  const upgradeWaitSeconds=canWait?((Math.ceil(missing/campaignIncome(t))-1)*incomePeriod(t)+timeToIncome()+cooldown)/1000:null;
  const stats=model.player(state.levels);
  const frame=battle?.frames[battle.i];
  const {chapter,chapterName,name}=campaignDescriptor(state.stage);
  return JSON.stringify({
    stage:state.stage,campaignTotal,chapter,chapterName,
    enemyName:t?name:chapterName,
    wallet:state.wallet, price:nextPrice(0), maxTrackLevel, levels:state.levels, stats,
    aimNext:model.player({...state.levels,aim:state.levels.aim+1}),
    attempt:state.attempt,status:$('status').textContent,upgradeWaitSeconds,
    outcome:state.stageOutcome,gate:t?.gate??'',
    reward:t?.reward??0,idle:campaignIncome(t),
    hp:frame?frame.hp/100:stats.hp,maxHp:stats.hp,
    enemyHp:frame?frame.enemyHp/100:t?.hp??0,maxEnemyHp:battle?.opponent.hp??t?.hp??1,
    bossTelemetry:bossTelemetry(), active:!!battle, ms:battle?.ms??0, hitIndex:frame?.hits??0, criticalCount:frame?.crits??0,
    interceptSeconds:(t?.limitMs??0)/1000, chargeSeconds:(t?.chargeMs??0)/1000,
    canFight:!$('fight').disabled,canBuy:tracks.some(track=>!$(track).disabled),
    auto:state.auto,manualFitting:state.auto&&state.manualFitting,speed:state.speed,policy:state.policy,
    log:state.log.slice(0,36), comparison:state.lastComparison, skin:state.skin,
    skins:[{id:'standard',name:'标准涂装'},
      ...(owns('aurora')?[{id:'aurora',name:'极夜'}]:[]),
      ...(owns('firstPurchase')||owns('breakthrough')?[{id:'ember',name:'熔金'}]:[])],
    dutyOwned:state.dutyOwned,dutySeconds:state.dutyOwned?dutyQuote(setup.duty)/1000:0,
    vouchers:state.vouchers,voucherSeconds:voucherQuote(setup.voucher)/1000,
    videoSupply:videoSupplySnapshot(),
    orders:state.orders,
  });
}

function bossTelemetry() {
  if (!battle || ![220,460].includes(state.stage)) return null;
  const {opponent,stats,ms,frames,i}=battle;
  const frame=frames[i];
  const firstHeavyAt=Math.ceil(opponent.chargeMs/opponent.interval)*opponent.interval;
  const first=state.stage===220 && ms>=firstHeavyAt ? frames.find(f=>f.t===firstHeavyAt) : null;
  return {
    firstHeavyAt, firstDamage:first?.incoming/100 || 0, firstHull:first?.hp/100 || 0,
    finalExchange:state.stage===460 && (frame.hp<=stats.hp*30 || frame.enemyHp<=opponent.hp*30),
    playerAt:(Math.floor(ms/stats.interval)+1)*stats.interval,
    enemyAt:(Math.floor(ms/opponent.interval)+1)*opponent.interval,
  };
}

function atlas() {
  return JSON.stringify(setup.enemies.map(e=>{
    const {name,chapterName}=campaignDescriptor(e.stage);
    return {id:e.stage,name,region:chapterName,gate:e.gate,hp:e.hp,attack:e.attack,armor:e.armor,reward:e.reward,idle:e.idle};
  }));
}

function request(action,value) {
  if (action==='fittingHold') { fittingHold=value===true; return true; }
  if (ad&&action!=='adClose') return false;
  render();
  if (['fight',...tracks].includes(action)) {
    const control=$(action);
    if (control.hidden||control.disabled) return false;
    return control.onclick();
  }
  if (['auto','speed','policy'].includes(action)) {
    if (action==='speed'&&!playableSpeed(value)) return false;
    if (action==='policy'&&!policies.includes(value)) return false;
    $(action).onchange({target:{checked:!!value,value}});
    return true;
  }
  if (action==='sample') {
    if (ad||!['new','pack','mid','final'].includes(value)) return false;
    const sample=setup.samples[value];
    const {orders,skin,vouchers,dutyOwned,wreck}=state;
    state={...fresh(),...sample,orders,skin,vouchers,dutyOwned,wreck,policy:'manual'};
    if (sample) state.levels={...sample.levels};
    battle=null;ad=null;fittingHold=false;cooldown=0;
    save();
    return true;
  }
  if (action==='duty') {
    if (!state.dutyOwned||!useDutySupply(setup.duty)) return false;
    save();
    return true;
  }
  if (action==='voucher') return useSupplyVoucher(setup.voucher)>0;
  if (action==='adStart') {
    const {offer}=assessVideoSupply();
    if (!offer) return false;
    ad=offer;
    return true;
  }
  if (action==='adClose') {
    return settleNativeVideo(value?.completed===true,value?.ms);
  }
  if (action==='skin') {
    const available=JSON.parse(snapshot()).skins;
    if (!available.some(s=>s.id===value)) return false;
    state.skin=value;
    save();
    return true;
  }
  return false;
}

function training(stage,id,upgrade) {
  if (!supplyGates.includes(stage)||!Object.hasOwn(modules,id)) return '[]';
  const target=setup.enemies[stage-1];
  const base=model.player(state.levels);
  const hasUpgrade=tracks.includes(upgrade);
  const improved=hasUpgrade?model.player({...state.levels,[upgrade]:state.levels[upgrade]+1}):base;
  const phase=model.phase(state.seed,stage,1);
  const power=setup.gear.find(item=>item.id===id)?.power??6;
  const candidates=[['当前配点',base],...(hasUpgrade?[[labels[upgrade]+' +1',improved]]:[]),
    [modules[id].name,moduleStats(improved,id,power)]];
  return JSON.stringify(candidates.map(([name,stats])=>{
    const result=model.fight(stats,target,phase);
    return {name,outcome:result.outcome,seconds:result.seconds,hp:result.hp,damage:target.hp-result.enemyHp,enemyRemainingPercent:100*result.enemyHp/target.hp};
  }));
}

function restoreJSON(json) {
  let raw;
  try {raw=JSON.parse(json);} catch {return false;}
  const saved=raw && Object.hasOwn(raw,'version') ? (raw.version===1?raw.state:null) : raw;
  if (!saved || !tracks.every(key=>Number.isInteger(saved.levels?.[key])) ||
      !Number.isInteger(saved.stage) || !Number.isInteger(saved.seed) || !Number.isFinite(saved.clock) ||
      !Object.hasOwn(saved,'wallet') || !Array.isArray(saved.log)) return false;
  const candidate=campaignSaveState(saved);
  if (!candidate) return false;
  const prior=state, priorCooldown=cooldown;
  state=candidate;
  if (owns('firstPurchase')) state.dutyOwned=true;
  cooldown=Math.max(0,Math.min(2000,Number(saved.cooldown)||0));
  if (!save()) {state=prior;cooldown=priorCooldown;return false;}
  battle=null;ad=null;fittingHold=false;
  return true;
}
if (owns('firstPurchase')&&!state.dutyOwned) {state.dutyOwned=true;save();}
globalThis.nativeGame={
  snapshot,atlas,request,training,restoreJSON,policyQuote,invalidInitial:()=>invalidInitial,
  tick:step,save,exportJSON:()=>JSON.stringify({version:1,state:{...state,cooldown}},null,2),
  metadata:()=>JSON.stringify({rules:campaignTotal+'关试玩',source:setup.firstOffer}),
};

nativeGame.tickInteractive = delta => {
  interactiveTick = true;
  try { nativeGame.tick(delta); } finally { interactiveTick = false; }
};

'use strict';
const $ = (s) => document.querySelector(s),
  el = (id) => document.getElementById(id);
window.workshopScale = workshopParams.scale;
const labels = {
  winRate: '战斗胜率 %',
  bossRate: 'Boss 胜率 %',
  normalRate: '普通关胜率 %',
  daily: '每日一次',
  frequent: '每天六次',
  online: '持续在线',
  reverse: '反向升级顺序',
  seconds: '单关耗时',
  peak: '最慢关耗时',
  clock: '通关时间',
  calendar: '日历耗时',
  rank: '总等级',
  wallet: '结余金币',
  spread: '策略极差',
  attempts: '尝试次数',
  price: '下次升级价格',
  length: '长度',
  speed: '基础速度',
  caught: '摄食数',
  turn: '转向系数',
  balanced: '均衡',
  defense: '防御',
  output: '输出',
  dense: '高密度',
  sparse: '低密度',
  bot: '机器人',
  configured: '模型策略',
  idle: '补给',
  reward: '奖励',
  rewardScale: '通关奖励倍率',
  costScale: '升级价格倍率',
  incomePerSecond: '每秒收入',
  value: '食物价值',
  hp: '生命',
};
const names = {
  robust: '子午线 · 三策略复验',
  meridian: '子午线 · 双策略探索',
  snake: '深渊游蛇 · 摄食实验',
  workshop: '经典工坊 · 冰霜案例',
};
const tabs = ['实验概览', '方案对比', '参数影响分析', '问题诊断', '稳定性验证', '算法性能对比'];
const games = { snake: '深渊游蛇', meridian: '子午线 · 星海重制版', workshop: '经典工坊' };
const fmt = (x) =>
    Number(x.toFixed(Math.abs(x) < 0.01 ? 5 : 3)).toLocaleString('en-US', { maximumFractionDigits: 5 }),
  label = (k) => {
    const match=/^(hp|idle|reward)([0-9]+)$/.exec(k);
    if(match && C?.game==='meridian') return '第 '+match[2]+' 关'+(match[1]==='hp'?'敌人生命':labels[match[1]]);
    return Object.hasOwn(labels,k)?labels[k]:k;
  };
const panel = (title, sub, body, right = '') =>
  '<section class="panel"><div class="pad row"><div><h2>' +
  title +
  '</h2><p>' +
  sub +
  '</p></div>' +
  right +
  '</div>' +
  body +
  '</section>';
const table = (heads, rows, attr = () => '', wrap = []) =>
  '<div class="table"><table><thead><tr>' +
  heads.map((h) => '<th>' + h + '</th>').join('') +
  '</tr></thead><tbody>' +
  rows
    .map(
      (row, i) =>
        '<tr ' +
        attr(i) +
        '>' +
        row.map((v, j) => '<td class="' + (wrap.includes(j) ? 'wrap' : '') + '">' + v + '</td>').join('') +
        '</tr>',
    )
    .join('') +
  '</tbody></table></div>';
const chart = (id, tall = false) => '<div class="chart ' + (tall ? 'tall' : '') + '" id="' + id + '"></div>';
const opts = (keys, fn = label) =>
  keys.map((k) => '<option value="' + k + '">' + fn(k) + '</option>').join('');
const tag = (t) => '<span class="tag">' + t + '</span>';
let R,
  C,
  A,
  B,
  snake,
  page = 0,
  charts = [],
  historyKey,
  selected,
  bench,
  morris,
  tail;
async function get(path) {
  const res = await fetch(path);
  if (!res.ok) throw Error(res.statusText);
  return res.json();
}
function notice(msg, task) {
  el('notice').textContent = msg;
  el('notice').hidden = false;
  clearTimeout(notice.timer);
  if (task) {
    const meter=document.createElement('progress');
    meter.setAttribute('aria-label','计算进度');
    if(task.total>0 && Number.isFinite(task.done)){
      meter.max=task.total;
      meter.value=task.done;
    }
    el('notice').append(meter);
    return;
  }
  notice.timer = setTimeout(() => (el('notice').hidden = true), 4500);
}
window.onunhandledrejection = (e) => notice(e.reason.message);
function save(data, file) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([typeof data === 'string' ? data : JSON.stringify(data, null, 2)]));
  a.download = file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function modal(title, html) {
  el('modalTitle').textContent = title;
  el('body').innerHTML = html;
  // Keep form actions outside the scroll area so they never cover the last field.
  const actions = el('advancedOptions') || el('run')?.closest('.row');
  if (actions && actions.parentElement === el('body')) {
    const scroller = document.createElement('div');
    scroller.className = 'form-scroll';
    while (el('body').firstChild !== actions) scroller.append(el('body').firstChild);
    actions.before(scroller);
    actions.classList.add('form-actions');
  }
  $('dialog').showModal();
}
el('close').onclick = () => $('dialog').close();
function plot(id, config) {
  const ch = echarts.init(el(id), null, { renderer: 'svg' });
  charts.push(ch);
  ch.setOption({
    animation: false,
    color: ['#1a1917', '#b83324', '#1d6356'],
    textStyle: { fontFamily: getComputedStyle(document.body).fontFamily, color: '#524e46' },
    grid: { left: 53, right: 26, top: 52, bottom: 38 },
    legend: { type:'scroll',left: 12,right:12, top: 7, itemWidth: 18, itemHeight: 8, textStyle:{color:'#554f46',fontSize:13} },
    tooltip: {
      trigger: 'axis',
      renderMode: 'richText',
      confine: true,
      transitionDuration: 0,
      valueFormatter: (v) => fmt(v),
    },
    ...config,
  });
  return ch;
}
window.addEventListener('resize', () => charts.forEach((c) => c.resize()));
function axisNumber(v){
  const n=Math.abs(v);
  if(n && (n<.001 || n>=1e16))return v.toExponential(1);
  for(const [unit,label] of [[1e12,'万亿'],[1e8,'亿'],[1e4,'万']])
    if(n>=unit)return +(v/unit).toPrecision(5)+label;
  return String(v);
}
const axis = { type: 'value',axisLabel:{formatter:axisNumber,hideOverlap:true,color:'#625d54',fontSize:12}, splitLine: { lineStyle: { color: '#dfd9cc', type: 'dashed' } } };
function line(id, key, a, b) {
  const old = echarts.getInstanceByDom(el(id));
  if (old) {
    charts = charts.filter((x) => x !== old);
    old.dispose();
  }
  const tools=el('curveDetail').parentElement;
  tools.hidden=!a.curve.length || a.curve.length!==b.curve.length ||
    a.curve.some((r,i)=>r.stage!==b.curve[i].stage||!Number.isFinite(r[key])||!Number.isFinite(b.curve[i][key]));
  el(id).textContent='';
  if(tools.hidden){
    el(id).textContent='缺少可逐点对照的记录，请切换指标或检查试算范围。';
    return;
  }
  const values = a.curve.map((r,i) => ({
    stage:r.stage, before:r[key], after:b.curve[i][key], delta:b.curve[i][key]-r[key]
  }));
  const time = ['seconds','clock','calendar'].includes(key);
  const unit = time ? ' 秒' : key === 'attempts' ? ' 次' : '';
  const peak = values.reduce((j,v,i) => Math.abs(v.delta)>Math.abs(values[j].delta) ? i : j,0);
  const readout = el('curveDetail');
  const slider = el('curveIndex');
  slider.max = values.length-1;
  slider.disabled = values.length<2;
  const reset = el('curvePeak');
  // Keep all three displayed figures consistent, using extra decimals only when needed.
  function comparison(v) {
    for(let places=3;places<=8;places++){
      const scale=10**places;
      const [x,y,d]=[v.before,v.after,v.delta].map(n=>Math.round(n*scale));
      if([x,y,d].every(Number.isSafeInteger) && y-x===d && (d!==0||v.delta===0)){
        const display=n=>(n/scale||0).toLocaleString('en-US',{maximumFractionDigits:places});
        return [display(x),display(y),display(d)];
      }
    }
    return [v.before,v.after,v.delta].map(n=>n===0?'0':n.toExponential(5));
  }
  function inspect(i) {
    const v=values[i];
    if (!v) return;
    slider.value=i;
    const title = snake ? '第 '+v.stage+' 次遭遇' : '第 '+v.stage+' 关';
    const [before,after,difference]=comparison(v);
    const change = v.delta ? (v.delta>0?'+':'')+difference+unit : '无变化';
    const pair = before+' → '+after+unit;
    readout.children[0].textContent=title;
    readout.children[1].textContent=pair;
    readout.children[2].textContent=change;
    slider.setAttribute('aria-valuetext',title+'，'+label(key)+'，'+pair+'，'+change);
    reset.textContent=i===peak && v.delta ? '最大变化' : '定位最大变化';
    reset.disabled=i===peak;
    reset.hidden=!values[peak].delta;
  }
  const ch=plot(id, {
    grid:{left:53,right:28,top:41,bottom:29},
    tooltip:{trigger:'axis',showContent:false,axisPointer:{type:'line',lineStyle:{color:'#9a8e79',type:'dashed'}}},
    xAxis: {
      type:'category', boundaryGap:false, data:values.map(v=>v.stage),
      axisTick:{show:false}, axisLabel:{hideOverlap:true,color:'#625d54'},
      axisLine:{lineStyle:{color:'#d9d4c7'}}
    },
    yAxis:{...axis,scale:snake,splitNumber:4},
    series:[a,b].map((t,i)=>({
      type:'line',name:i?'优化后':'原始',symbol:i?'circle':'diamond',itemStyle:i?{}:{color:'transparent',borderWidth:1.3,borderColor:'#332e28'},symbolSize:i?5:8,z:i?3:4,
      showSymbol:values.length<=50,
      lineStyle:{color:i?'#b83324':'#332e28',width:i?2.6:1.45,type:i?'solid':[5,5]},
      areaStyle:i?{color:new echarts.graphic.LinearGradient(0,0,0,1,[
        {offset:0,color:'rgba(184,51,36,.15)'},{offset:1,color:'rgba(184,51,36,.01)'}
      ])}:undefined,
      data:t.curve.map(r=>r[key])
    }))
  });
  function locate(i) {
    inspect(i);
    ch.dispatchAction({type:'showTip',seriesIndex:1,dataIndex:i});
  }
  ch.on('updateAxisPointer',e=>{
    const i=e.axesInfo?.find(a=>a.axisDim==='x')?.value;
    if(Number.isInteger(i)) inspect(i);
  });
  slider.oninput=()=>locate(+slider.value);
  slider.onfocus=()=>locate(+slider.value);
  reset.onclick=()=>{locate(peak);slider.focus({preventScroll:true});};
  locate(peak);
}
function scatter(id) {
  const keys = Object.keys(C.objectives),
    points = R.trials.filter((t) => t.valid);
  const groups = [
    points.filter((t) => !R.front.includes(t.id)),
    points.filter((t) => R.front.includes(t.id)),
    [R.trials[selected]],
  ];
  const ch = plot(id, {
    grid: { top: 55, left: 51, right: 25, bottom: 47 },
    tooltip: {
      trigger: 'item',
      confine: true,
      formatter: (p) =>
        '#' +
        p.data[2] +
        '<br>' +
        keys.map((k, i) => label(k) + ' 偏差 ' + fmt(R.trials[p.data[2]].loss[i])).join('<br>'),
    },
    xAxis: { ...axis, scale: true, name: label(keys[0]) + ' 偏差', nameLocation: 'middle', nameGap: 28 },
    yAxis: {
      ...axis,
      scale: true,
      name: label(keys[1]) + ' 偏差',
      nameGap: 8,
      nameTextStyle: { align: 'left' },
    },
    legend: { right: 4, top: 0, itemWidth: 9, itemHeight: 9 },
    series: groups.map((g, i) => ({
      name: ['可行', '入选', '选中'][i],
      type: 'scatter',
      symbolSize: [7, 9, 16][i],
      itemStyle:{opacity:[.55,.94,1][i],borderWidth:i===2?2:1,borderColor:'#fffefa'},
      emphasis:{scale:1.45},
      symbol: i === 2 ? 'diamond' : 'circle',
      data: g.map((t) => [t.loss[0], t.loss[1], t.id]),
    })),
  });
  ch.on('click', (p) => {
    if(p.componentType!=='series'||!Array.isArray(p.data))return;
    selected = p.data[2];
    switchTo(1);
  });
}
function stats(a, b) {
  const keys = snake ? ['length', 'caught', 'turn', 'spread'] : ['clock', 'peak', 'wallet', 'rank'];
  return (
    '<div class="stats">' +
    keys
      .map((k) => {
        const v = b.metrics[k],
          u = a.metrics[k],
          d = v - u;
        return (
          '<div class="stat"><small>' +
          label(k) +
          '</small><b>' +
          fmt(v) +
          '<em>' +
          (['peak', 'clock'].includes(k) ? '秒' : '') +
          '</em></b><small>原始 ' +
          fmt(u) +
          '　<span class="accent">' +
          (d > 0 ? '+' : '') +
          fmt(d) +
          '</span></small></div>'
        );
      })
      .join('') +
    '</div>'
  );
}
function compare(a, b) {
  const keys = Object.keys(a.metrics);
  return table(
    ['指标', '原始', '优化后', '差值', '变化率'],
    keys.map((k) => {
      const u = a.metrics[k],
        v = b.metrics[k];
      return [label(k), fmt(u), fmt(v), fmt(v - u), u ? fmt(((v - u) * 100) / u) + '%' : '—'];
    }),
  );
}
function overview() {
  const keys = snake
    ? ['length', 'caught', 'speed', 'turn']
    : ['seconds', 'wallet', 'rank', 'attempts', 'clock', 'calendar'];
  el('view').innerHTML =
    (C.budget === 1 && Object.values(B.params).every((v) => v === 1)
      ? '<p>基准仿真 · 右侧为相同参数的重复运行，未搜索新方案</p>'
      : '') +
    stats(A, B) +
    '<div class="grid">' +
    panel(
      snake ? '摄食与成长' : '关卡曲线',
      snake ? '横轴为遭遇序号' : '各关跨策略均值 · 时间单位为秒',
      chart('curve') +
        '<div class="curve-tools"><div id="curveDetail"><b></b><span></span><strong></strong></div>' +
        '<button id="curvePeak" type="button">定位最大变化</button>' +
        '<input id="curveIndex" type="range" min="0" step="1" aria-label="逐点对照原始与优化后数值"></div>',
      '<select aria-label="曲线指标" id="field">' + opts(keys) + '</select>',
    ) +
    panel(
      '方案对比',
      selectionSummary(),
      chart('points'),
      '<button id="expand">查看方案</button>',
    ) +
    '</div>' +
    panel(
      '策略对照',
      snake ? '固定遭遇序列 · 终局长度' : '主线通关时间 · 秒',
      policies(A, B),
      tag(C.samples + ' 个训练种子'),
    ) +
    panel('指标明细', '最慢关取每条路线的最大值后求平均', compare(A, B));
  el('field').onchange = (e) => line('curve', e.target.value, A, B);
  el('expand').onclick = () => switchTo(1);
  line('curve', keys[0], A, B);
  scatter('points');
}
function policies(a, b) {
  return table(
    ['策略', '原始', '优化后', '差值', '样本对数'],
    Object.keys(a.means).map((k) => [
      label(k),
      fmt(a.means[k]),
      fmt(b.means[k]),
      fmt(b.means[k] - a.means[k]),
      a.raw.filter((x) => x.policy === k).length,
    ]),
  );
}
function selectionSummary() {
  return R.trials.length + ' 次试验，' + R.front.length + ' 个方案入选。' +
    (C.budget === 1 ? '本次只验证一组参数。' : '综合推荐 #' + R.best + '。点击散点查看取舍。');
}
function frontier() {
  const t = R.trials[selected],
    keys = Object.keys(C.objectives),
    ids = [...R.front, ...R.trials.filter((x) => !R.front.includes(x.id)).map((x) => x.id)];
  el('view').innerHTML =
    '<div class="grid">' +
    panel('方案对比', selectionSummary() + (keys.length > 2 ? '图中只显示前两项目标，筛选时考虑全部目标。' : '坐标越接近零，偏差越小。'), chart('points', true)) +
    panel(
      '方案 #' + selected,
      selected === R.best ? '综合推荐 · 各项目标合起来偏差最小' :
        (!t.valid ? '未满足约束，无法复验' : '与推荐方案 #' + R.best + ' 相比，' +
          keys.map((k,i) => (k === 'spread' ? '不同玩法之间的差距' : label(k) + '偏差') + (t.loss[i] < R.trials[R.best].loss[i] ? '更小' : t.loss[i] > R.trials[R.best].loss[i] ? '更大' : '相同')).join('，')),
      table(
        ['变量', '基准', '候选倍率'],
        Object.entries(t.params).map(([k, v]) => [label(k), 1, v.toFixed(5)]),
      ) + '<div class="pad"><button id="replay" class="primary">固定参数复验</button></div>',
      '<select id="trialPicker" aria-label="按编号选择方案">'+
        R.trials.filter(x=>!x.failed).map(x=>'<option value="'+x.id+'"'+(x.id===selected?' selected':'')+'>#'+x.id+
          (R.front.includes(x.id)?' · 入选':x.valid?' · 可行':' · 未达标')+'</option>').join('')+'</select>',
    ) +
    '</div>' +
    panel(
      '全部试验',
      '点击编号查看参数 · 散点密集时可用上方编号菜单精确选择',
      table(
        ['编号', '状态', ...keys.map(label), '综合距离'],
        ids.map((i) => {
          const x = R.trials[i];
          if (x.failed) return ['#' + i, '未通关', ...keys.map(() => '—'), '—'];
          return [
            '<button>#' + i + '</button>',
            R.front.includes(i) ? tag('入选') : x.valid ? '可行' : x.violated.join(', '),
            ...keys.map((k) => fmt(x.metrics[k])),
            fmt(x.score),
          ];
        }),
        (i) => 'data-id="' + ids[i] + '" class="' + (selected === ids[i] ? 'selected' : '') + '"',
      ),
    );
  scatter('points');
  el('trialPicker').onchange=e=>{
    selected=Number(e.target.value);
    render();
    el('trialPicker').focus({preventScroll:true});
  };
  document.querySelectorAll('[data-id]').forEach(
    (row) =>
      (row.onclick = () => {
        if (R.trials[+row.dataset.id].failed) return;
        selected = +row.dataset.id;
        render();
        el('trialPicker').focus();
        el('trialPicker').closest('.panel').scrollIntoView({block:'nearest'});
      }),
  );
  el('replay').disabled = !t.valid;
  el('replay').onclick = () =>
    submit({
      ...C,
      maxChanges: undefined,
      budget: 1,
      ranges: Object.fromEntries(Object.entries(t.params).map(([k, v]) => [k, [v, v]])),
    });
}
function sensitivity() {
  const keys = Object.keys(B.metrics);
  el('view').innerHTML =
    panel(
      '一次只改一个参数',
      '固定推荐方案 #' + R.best + ' 的其余参数 · 条形表示上界结果减下界结果，按绝对值排序',
      '<p class="reading" id="impact" aria-live="polite"></p>' + chart('sensitivity', true),
      '<select id="metric">' + opts([...new Set([...Object.keys(C.objectives), ...keys])]) + '</select>',
    ) + '<div id="effects"></div>';
  function update() {
    const k = el('metric').value,
      rows = Object.entries(R.effects)
        .filter(([, ends]) => ends.every((t) => !t.failed))
        .map(([name, [l, h]]) => [
          name,
          ...C.ranges[name],
          l.metrics[k],
          h.metrics[k],
          h.metrics[k] - l.metrics[k],
        ])
        .sort((a, b) => Math.abs(b[5]) - Math.abs(a[5]));
    const unit = ['clock','peak','seconds','calendar'].includes(k) || (k === 'spread' && !snake) ? ' 秒' :
      ['winRate','bossRate','normalRate'].includes(k) ? ' 个百分点' : '';
    const top = rows[0];
    el('impact').textContent = !top ? '没有可比较的结果，请检查参数范围和通关情况。' :
      !top[5] ? '所有可比较参数在上下界的结果相同，区间内仍可能有变化。' :
      '在当前范围内，' + label(top[0]) + '的两端差异最大。倍率从 ' + fmt(top[1]) + ' 调到 ' +
      fmt(top[2]) + ' 时，' + label(k) + (top[5] > 0 ? '增加 ' : '减少 ') + fmt(Math.abs(top[5])) + unit + '。';
    const old = echarts.getInstanceByDom(el('sensitivity'));
    if (old) {
      charts = charts.filter((x) => x !== old);
      old.dispose();
    }
    plot('sensitivity', {
      grid: { top: 20, bottom: 35, left: 110, right: 55 },
      xAxis: axis,
      yAxis: { type: 'category', inverse: true, data: rows.map((x) => label(x[0])) },
      series: [
        {
          type: 'bar',
          barMaxWidth: 26,
          data: rows.map((x) => ({
            value: x[5],
            itemStyle: { color: x[5] > 0 ? '#1d6356' : '#b83324' },
          })),
        },
      ],
    });
    el('effects').innerHTML = panel(
      '上下界结果对照',
      label(k) + ' · 未通关的端点组已排除 ' + (Object.keys(R.effects).length - rows.length) + ' 组',
      table(
        ['参数', '下界', '上界', '下界结果', '上界结果', '差值'],
        rows.map(([k, ...v]) => [label(k), ...v.map(fmt)]),
      ),
    );
  }
  if (historyKey === 'robust') {
    el('view').insertAdjacentHTML(
      'beforeend',
      panel(
        '全局敏感性 · Morris',
        '32 条轨迹，6 个水平，2,304 条路线。μ* 衡量平均绝对影响，σ 表示不同背景下的波动。',
        '<div id="global"></div>',
        '<select id="globalKey">' + opts(Object.keys(morris.results)) + '</select>',
      ),
    );
    const screen = () => {
      const rows = morris.results[el('globalKey').value]
        .map((x, i) => [morris.problem.names[i], x.mu_star, x.mu, x.sigma, x.mu_star_conf])
        .sort((a, b) => b[1] - a[1]);
      el('global').innerHTML = table(
        ['参数', 'μ*', 'μ', 'σ', '95% 半宽'],
        rows.map(([k, ...values]) => [k, ...values.map(fmt)]),
      );
    };
    el('globalKey').onchange = screen;
    screen();
  }
  el('metric').onchange = update;
  update();
}
function diagnosis() {
  const d = R.diagnosis;
  const [before, after] = R.checks.unseen;
  const slower = snake
    ? []
    : before.curve
        .map((x, i) => [
          x.stage,
          x.seconds,
          after.curve[i].seconds,
          after.curve[i].seconds - x.seconds,
          after.curve[i].attempts - x.attempts,
        ])
        .filter((r) => r[3] > 0.1)
        .sort((a, b) => b[3] - a[3]);
  el('view').innerHTML =
    (slower.length
      ? panel(
          '留出样本中变慢的关卡',
          '按平均增量降序排列 · 仅列出增加超过 0.1 秒的关卡',
          table(
            ['关卡', '原始 / s', '优化后 / s', '增加 / s', '尝试次数变化'],
            slower.map((r) => r.map(fmt)),
          ),
        )
      : '') +
    panel(
      '异常对照',
      '按均值筛查 · 升级缺口使用上关结余与下次价格，需结合战斗日志判断因果',
      table(
        ['位置', '信号', '变化', '原始', '优化后'],
        d.flags.map((f) => [
          f.stage || '全程',
          f.type,
          f.before ? (f.after ? '持续' : '消失') : '<span class="red">新增</span>',
          f.before || '—',
          f.after || '—',
        ]),
        () => '',
        [3, 4],
      ),
    ) +
    panel(
      '可复验的调整方向',
      '单变量扰动能降低首目标偏差且满足训练约束 · 综合距离越小越好',
      '<div class="pad">' +
        (d.suggestions.length
          ? d.suggestions.map((s) => '<p>' + s + '</p>').join('')
          : '没有找到符合条件的端点') +
        '</div>',
    );
}
function incompleteReport(pair) {
  const rows = pair.flatMap((t, i) =>
    t.failed ? t.failed.map((x) => [i ? '方案' : '原始', label(x.policy), x.seed, x.highest]) : [],
  );
  return (
    '<p>观察期内有路线未通关，无法比较完整路线均值。请检查回访安排和观察时长。</p>' +
    table(['版本', '策略', '种子', '已过关数'], rows)
  );
}
function checks() {
  el('view').innerHTML = Object.entries(R.checks)
    .map(([name, [a, b]]) =>
      a.failed || b.failed
        ? panel('额外策略 · 未完成路线', '以下路线保留原始种子', incompleteReport([a, b]))
        : panel(
            name === 'unseen' ? '未参与搜索的种子' : '未参与搜索的策略',
            '种子 ' +
              ((C.seed + 10000) % 2 ** 32) +
              ' – ' +
              ((C.seed + 9999 + C.validation) % 2 ** 32) +
              ' · ' +
              a.raw.length +
              ' 对路线',
            policies(a, b) + compare(a, b),
            b.valid ? tag('均值满足约束') : '<span class="red">越界 ' + b.violated.join(' / ') + '</span>',
          ),
    )
    .join('');
  if (historyKey === 'robust') {
    const keys = ['prefix', 'tail', 'total', 'peak', 'rank', 'wallet'];
    el('view').insertAdjacentHTML(
      'beforeend',
      panel(
        '460 关全程复验',
        '48 对路线 · 仅前 40 关使用新参数，列值均为优化后减原始',
        table(
          ['区间', '平均差值', '最小', '最大', '增加的路线'],
          keys.map((k, i) => {
            const r = tail.summary[k];
            return [
              ['前 40 关 / s', '41–460 关 / s', '全程 / s', '后段最慢关 / s', '最终等级', '最终余额'][i],
              fmt(r.mean),
              fmt(r.low),
              fmt(r.high),
              r.positive,
            ];
          }),
        ),
        '<a href="/runs/downstream.json" download>原始数据</a>',
      ),
    );
  }
}
function benchmark() {
  const algs = ['Random', 'NSGAII', 'TPE'],
    mean = (a) => a.reduce((x, y) => x + y) / a.length;
  const data = algs.map((k) => {
    const r = bench.filter((x) => x.algorithm === k),
      hv = [0, 1, 2].map((i) => mean(r.map((x) => x.hv[i])));
    return [
      k,
      ...hv,
      Math.sqrt(r.reduce((s, x) => s + (x.hv[2] - hv[2]) ** 2, 0) / 4),
      mean(r.map((x) => x.seconds)),
    ];
  });
  el('view').innerHTML = panel(
    '子午线 · 双目标固定基准',
    '独立于当前任务 · 5 次重复 × 64 个候选 × 8 条路线 · 超体积越大越好',
    chart('hv') +
      table(
        ['算法', '16 次', '32 次', '64 次', '末轮标准差', '耗时 / s'],
        data.map(([k, ...a]) => [k, ...a.map(fmt)]),
      ),
    '<a href="/runs/benchmark.json" download>下载原始记录</a>',
  );
  plot('hv', {
    xAxis: { type: 'category', data: ['16 次', '32 次', '64 次'] },
    yAxis: { ...axis, scale: true },
    series: data.map((r) => ({ name: r[0], type: 'line', data: r.slice(1, 4) })),
  });
}
function render() {
  charts.forEach((c) => c.dispose());
  charts = [];
  el('tabs').innerHTML = tabs
    .map((t, i) => '<button class="' + (page === i ? 'active' : '') + '">' + t + '</button>')
    .join('');
  [...el('tabs').children].forEach((b, i) => (b.onclick = () => switchTo(i)));
  [overview, frontier, sensitivity, diagnosis, checks, benchmark][page]();
  const hints = [
    '',
    '入选的方案各有取舍。先比较目标偏差，再看需要改哪些参数。倍率 1 表示保持原值。',
    '',
    snake ? '对照不同玩法下的表现，检查调整后是否出现退步。' : '检查哪些关卡变慢了，再看尝试次数是否增加。总用时缩短也可能掩盖局部卡关。',
    '用搜索时没见过的随机数或玩法重跑。先看是否越界，再比较各玩法的变化。均值达标不保证每条路线都达标。',
    '这是固定的子午线实验。比较相同试验次数下的曲线，越高越好，再用耗时判断是否值得。'
  ];
  if (hints[page]) el('view').insertAdjacentHTML('afterbegin','<p class="reading">'+hints[page]+'</p>');
}
function switchTo(i) {
  page = i;
  render();
  el('tabs').children[i]?.scrollIntoView({block:'nearest',inline:'nearest'});
  if(matchMedia('(prefers-reduced-motion: no-preference)').matches)
    el('view').animate([{opacity:.55,translate:'0 4px'},{opacity:1,translate:'0 0'}],{duration:165,easing:'ease-out'});
}
async function load(key) {
  const builtin = Object.hasOwn(names, key);
  const next = await get('/' + (builtin ? 'runs' : 'local') + '/' + key + '.json');
  if (next.config.batch) {
    el('history').value = historyKey;
    showBatch(next, key);
    return;
  }
  R = next;
  historyKey = key;
  C = R.config;
  if (C.game === 'workshop') for (const [k, item] of workshopParams.catalog(C.model)) labels[k] = item.title;
  A = R.baseline;
  B = R.chosen;
  snake = C.game === 'snake';
  page = 0;
  selected = R.best;
  el('title').innerHTML =
    '<div class="row"><div><h1>' +
    games[C.game] +
    ' <span class="muted"> / </span> ' +
    C.n +
    (snake ? ' 次遭遇' : ' 关') +
    '</h1><p>' +
    C.algorithm +
    '　/　' +
    C.budget +
    ' 次试验　/　' +
    R.runs +
    ' 条路线　/　' +
    fmt(R.seconds) +
    ' s　/　<span style="white-space:nowrap">种子 ' +
    C.seed +
    '</span>' +
    '</p></div><div class="bar"><button id="readGuide" aria-haspopup="dialog">使用指南</button><button id="export">导出报告</button><button id="edit" class="primary">配置实验</button></div></div>';
  document.body.classList.remove('editing');
  window.scrollTo(0, 0);
  el('history').value = key;
  el('history').title=el('history').selectedOptions[0]?.textContent || '实验记录';
  if(C.game==='workshop')el('title').querySelector('h1').textContent=C.model.name+' · '+C.n+' 关';
  if (C.projectId && C.budget > 1 && !localStorage.getItem('lab-result:' + C.projectId))
    localStorage.setItem('lab-result:' + C.projectId, key);
  describeResult();
  el('edit').textContent = C.game === 'workshop' ? '高级设置' : '配置实验';
  el('edit').onclick = () => edit();
  el('readGuide').onclick = () => showManual(historyKey === 'robust' && !page ? 0 : 3);
  el('export').onclick = exportReport;
  render();
}
async function exportPdf(key, trigger) {
  const title = trigger.textContent;
  trigger.disabled = true;
  trigger.textContent = '正在生成 PDF…';
  try {
    const source = Object.hasOwn(names, key) ? 'runs' : 'local';
    const response = await fetch('/reports/' + source + '/' + key + '.pdf');
    if (!response.ok) throw Error('无法生成 PDF，请确认本地服务已更新并已安装报告依赖。');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await response.blob());
    link.download = 'BalanceLab-' + key + '.pdf';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  } catch (error) {
    notice(error.message);
    if (trigger.closest('dialog')) {
      let msg = el('pdfError');
      if (!msg) {
        msg = document.createElement('p');
        msg.id = 'pdfError';
        trigger.parentElement.after(msg);
      }
      msg.textContent = error.message;
    }
  } finally {
    trigger.disabled = false;
    trigger.textContent = title;
  }
}
function exportReport() {
  modal(
    '导出实验报告',
    '<div class="bar"><button class="primary" id="pdf">可视化报告 PDF</button><button id="json">完整 JSON</button><button id="csv">曲线 CSV</button><button id="config">实验配置</button><button id="md">分析报告 Markdown</button></div>',
  );
  const file = 'BalanceLab-' + historyKey;
  el('pdf').onclick = e => exportPdf(historyKey, e.currentTarget);
  el('json').onclick = () => save(R, file + '.json');
  el('config').onclick = () => save(C, file + '-config.json');
  el('csv').onclick = () =>
    save(
      [
        ['variant', ...Object.keys(A.curve[0])],
        ...[A, B].flatMap((t, i) => t.curve.map((r) => [i ? 'candidate' : 'baseline', ...Object.values(r)])),
      ]
        .map((r) => r.join(','))
        .join('\n'),
      file + '.csv',
    );
  el('md').onclick = () =>
    save(
      [
        '# ' + games[C.game],
        C.algorithm + ' · ' + R.runs + ' 条仿真 · ' + R.seconds + ' s',
        '## 训练均值',
        '|指标|原始|优化后|',
        '|---|---:|---:|',
        ...Object.keys(A.metrics).map(
          (k) => '|' + label(k) + '|' + fmt(A.metrics[k]) + '|' + fmt(B.metrics[k]) + '|',
        ),
        '## 稳定性验证',
        ...Object.entries(R.checks).map(
          ([name, [a, b]]) =>
            name +
            ' 约束越界 ' +
            JSON.stringify(b.violated) +
            '\n\n' +
            JSON.stringify([a.metrics, b.metrics]),
        ),
        '## 诊断',
        ...R.diagnosis.flags.map((x) => [x.type, x.stage, x.before, '→', x.after].join(' ')),
        ...R.diagnosis.suggestions,
        '## 参数',
        JSON.stringify(B.params),
        '## 复现实验',
        JSON.stringify(C),
      ].join('\n'),
      file + '.md',
    );
}
function edit(initial = C) {
  modal(
    '配置实验',
    '<div class="bar"><select id="preset">' +
      opts(Object.keys(names), (k) => names[k]) +
      '</select><button id="import">导入配置或工坊模型</button><input id="file" type="file" accept=".json" hidden></div><div class="form" id="fields"></div><div id="params"></div><details><summary>高级配置 · 添加变量、策略或规则</summary><p>参数倍率 [下界, 上界]　目标 [期望值, 尺度]　约束 [下限, 上限]</p><textarea spellcheck="false" aria-label="模型配置" id="advanced"></textarea></details><div class="row"><span id="error" class="red"></span><div class="bar"><button id="simulate">仅仿真基准</button><button class="primary" id="run">运行实验</button></div></div>',
  );
  const fields = {
    n: '关卡 / 遭遇数',
    seed: '起始种子',
    samples: '每策略样本',
    validation: '每策略留出数',
    workers: '并行进程',
    budget: '试验预算',
    searchSeed: '搜索种子',
    session: '在线秒数',
    gap: '离线秒数',
  };
  function fill(c) {
    const rest = structuredClone(c);
    el('fields').innerHTML =
      '<label>搜索算法<select id="algorithm">' +
      opts(['NSGAII', 'Random', 'TPE']) +
      '</select></label>' +
      Object.entries(fields)
        .filter(([k]) => c.game === 'meridian' || !['session', 'gap'].includes(k))
        .map(([k, name]) => '<label>' + name + '<input type="number" id="f-' + k + '"></label>')
        .join('');
    el('algorithm').value = c.algorithm;
    delete rest.algorithm;
    for (const k in fields)
      if (el('f-' + k)) {
        el('f-' + k).value = c[k];
        delete rest[k];
      }
    el('advanced').value = JSON.stringify(rest, null, 2).replace(
      /\[\s+([\d.]+),\s+([\d.]+)\s+\]/g,
      '[$1, $2]',
    );
    drawParams(rest);
  }
  function drawParams(rest) {
    const root = el('params');
    root.replaceChildren();
    for (const [key, title, l, h] of [
      ['ranges', '优化倍率', '下界', '上界'],
      ['objectives', '目标函数', '期望值', '尺度'],
      ['constraints', '约束', '最小', '最大'],
    ]) {
      const block = document.createElement('details');
      block.open = key === 'ranges';
      const summary = document.createElement('summary');
      summary.textContent = title;
      block.append(summary);
      const grid = document.createElement('div');
      grid.className = 'form pairs';
      block.append(grid);
      for (const text of ['字段', l, h]) {
        const col = document.createElement('small');
        col.textContent = text;
        grid.append(col);
      }
      for (const [k, v] of Object.entries(rest[key])) {
        const name = document.createElement('span');
        name.textContent = label(k);
        if (key === 'objectives' && k === 'clock' && rest.clockMode)
          name.textContent += ' · ' + ({max:'上限',min:'下限',range:'上限（下限 '+rest.clockLower+' 秒）',exact:'期望值'})[rest.clockMode];
        grid.append(name);
        for (const i of [0, 1]) {
          const input = document.createElement('input');
          input.type = 'number';
          input.step = 'any';
          input.value = v[i];
          input.setAttribute('aria-label', k + ' ' + (i ? h : l));
          input.onchange = () => {
            const raw = JSON.parse(el('advanced').value);
            raw[key][k][i] = input.valueAsNumber;
            el('advanced').value = JSON.stringify(raw, null, 2);
          };
          grid.append(input);
        }
      }
      root.append(block);
    }
  }
  el('advanced').onchange = () => {
    try {
      drawParams(JSON.parse(el('advanced').value));
      el('error').textContent = '';
    } catch (err) {
      el('error').textContent = err.message;
    }
  };
  fill(initial);
  el('preset').value = initial === C && Object.hasOwn(names, historyKey) ? historyKey : initial.game;
  el('preset').onchange = async (e) => fill(await get('/configs/' + e.target.value + '.json'));
  el('import').onclick = () => el('file').click();
  el('file').onchange = async (e) => {
    try {
      let d = JSON.parse(await e.target.files[0].text());
      if (d.formDraft || d.draft) throw Error('项目有未保存草稿，请从工坊首页导入后检查');
      if (d.content?.game) d = d.content.game;
      else if (d.game?.world) d = d.game;
      if (d.world && d.economy) {
        const c = await get('/configs/workshop.json');
        c.model = d;
        c.n = d.world.stageCount;
        d = c;
      }
      fill(d);
      el('preset').value = d.game;
    } catch (err) {
      el('error').textContent = err.message;
    }
  };
  el('simulate').onclick = el('run').onclick = async (e) => {
    try {
      const d = JSON.parse(el('advanced').value);
      d.algorithm = el('algorithm').value;
      for (const k in fields) if (el('f-' + k)) d[k] = el('f-' + k).valueAsNumber;
      if (e.target.id === 'simulate') {
        d.budget = 1;
        d.constraints = {};
        d.ranges = Object.fromEntries(Object.keys(d.ranges).map((k) => [k, [1, 1]]));
      }
      await submit(
        d,
        d.projectId &&
          d.game === 'workshop' &&
          d.budget > 1 &&
          d.objectives.wallet &&
          document.body.classList.contains('editing')
          ? showSolution
          : load,
      );
    } catch (err) {
      el('error').textContent = err.message;
    }
  };
}
async function refresh() {
  const tasks = await get('/api/tasks'),
    done = Object.keys(tasks).filter((k) => tasks[k].status === 'complete');
  el('history').replaceChildren(
    ...Object.keys(names).map((k) => new Option(names[k], k)),
    ...done.map((k) => new Option(localStorage.getItem('lab-title:' + k) || '实验 ' + k, k)),
  );
  if (historyKey) el('history').value = historyKey;
  return tasks;
}
async function submit(config, complete = load) {
  const res = await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config),
    }),
    data = await res.json();
  if (!res.ok) throw Error(data.error);
  $('dialog').close();
  const title = config.game === 'workshop' ? config.model.name : games[config.game];
  localStorage.setItem(
    'lab-title:' + data.key,
    title +
      ' · ' +
      (config.batch ? '批量仿真' : config.budget === 1 ? '复验' : '调参') +
      ' ' +
      data.key.slice(0, 4),
  );
  notice('正在计算 ' + title, {});
  const poll = async () => {
    const task = (await refresh())[data.key];
    if (task.status === 'failed') {
      window.labAudio?.play('warning');
      notice(
        task.error.replace('经典工坊观察时长与规则', '「游戏数据」中的观察时长和战斗规则，再运行整体检查'),
      );
      return;
    }
    if (task.status === 'complete') {
      window.labAudio?.play('done');
      el('notice').hidden = true;
      if (config.projectId && config.budget > 1)
        localStorage.setItem('lab-result:' + config.projectId, data.key);
      if (config.projectId && config.batch) localStorage.setItem('lab-batch:' + config.projectId, data.key);
      if ($('dialog').open) {
        notice('任务完成，已保存到本地记录');
        return;
      }
      await complete(data.key);

      return;
    }
    notice('计算中 · ' + task.done + ' / ' + task.total, task);
    await new Promise((resolve) => setTimeout(resolve, 600));
    return poll();
  };
  await poll();
}
el('tasks').onclick = async () => {
  const tasks = await refresh();
  modal(
    '任务记录',
    '<p>本地实验完成后自动保存，可从顶部切换</p>' +
      table(
        ['实验', '状态', '进度'],
        Object.entries(tasks).map(([k, t]) => [k, ({running:'计算中',complete:'已完成',failed:'失败'})[t.status] || '等待中',
          t.total ? t.done + ' / ' + t.total : t.status==='complete' ? '已归档' : '—']),
      ) +
      '<button id="reload">刷新记录</button>',
  );
  el('reload').onclick = () => el('tasks').click();
};
el('history').onchange = (e) => load(e.target.value);
(async () => {
  [bench, morris, tail] = await Promise.all([
    get('/runs/benchmark.json'),
    get('/runs/morris.json'),
    get('/runs/downstream.json'),
  ]);
  await refresh();
  if (location.hash === '#analysis') {
    if (!workspace())
      await new Promise((resolve) => studio.addEventListener('load', resolve, { once: true }));
    await load('robust');
  }
})();

// The editor stays mounted. Switching back preserves the current draft and combat log.
const studio = el('studio');
const workspace = () => studio.contentWindow.workshop;
function returnToEditor() {
  document.body.classList.add('editing');
  studio.focus();
}
el('back').onclick = returnToEditor;
function describeResult(box = el('summary'), result = R, key = historyKey) {
  const { config: C, baseline: A, chosen: B } = result;
  box.replaceChildren();
  if (C.game !== 'workshop') return;
  const model = C.model,
    params = B.params;
  const converted = workspace().scale(model, params);
  const check = result.checks.unseen;
  const heading = document.createElement('h2');
  heading.textContent = model.name + ' · ' + C.n + ' 关';
  if(box===el('summary'))heading.textContent='调优结果';
  box.append(heading);
  const text = document.createElement('p');
  text.className='replay-delta';
  for(const [label,metric,unit] of [['通关用时','clock',' 秒'],['剩余金币','wallet','']]){
    const item=document.createElement('span');
    const caption=document.createElement('small');
    caption.textContent='新种子复测 · '+label;
    const value=document.createElement('strong');
    value.textContent=fmt(check[1].metrics[metric])+unit;
    item.append(caption,fmt(check[0].metrics[metric])+unit+'变为 ',value);
    text.append(item);
  }
  box.append(text);
  if(box===el('summary')){
    const metrics=document.createElement('div');
    metrics.className='report-metrics';
    metrics.append(heading,text);
    if(C.clockMode && C.clockMode!=='exact' && C.objectives.clock){
      const loss=check[1].loss?.[Object.keys(C.objectives).indexOf('clock')];
      if(Number.isFinite(loss)){
        const goal=document.createElement('p');
        goal.textContent='时间目标 '+timeGoal(C)+' 秒 · '+(loss===0?'已达标':'未达标');
        metrics.append(goal);
      }
    }
    box.append(metrics);
  }
  const before = workshopParams.catalog(model),
    after = workshopParams.catalog(converted);
  const changed = Object.keys(params).filter(
    (k) =>
      params[k] !== 1 &&
      before.has(k) &&
      before.get(k).values.some((v, i) => Number(v) !== Number(after.get(k).values[i])),
  );
  const line = document.createElement('p');
  line.textContent = changed.length
    ? changed
        .map(
          (k) =>
            before.get(k).title +
            ' ' +
            before
              .get(k)
              .values.map((v) => fmt(Number(v)))
              .join('–') +
            ' → ' +
            after
              .get(k)
              .values.map((v) => fmt(Number(v)))
              .join('–'),
        )
        .join('　')
    : '本次保留原参数。';
  box.append(line);
  if (result.probes && Object.keys(result.probes).length) {
    const alone = Object.values(result.probes);
    if (
      alone.length > 1 &&
      alone.every((t) => !t.failed && t.metrics.clock === A.metrics.clock) &&
      A.metrics.clock > B.metrics.clock
    ) {
      const explanation = document.createElement('p');
      explanation.textContent =
        '逐项测试时，单改任何一项都没缩短用时。组合后快了 ' +
        fmt(A.metrics.clock - B.metrics.clock) +
        ' 秒。';
      const stage = B.curve.find((x, i) => x.rank > A.curve[i].rank && x.seconds < A.curve[i].seconds);
      if (stage)
        explanation.textContent +=
          '第 ' +
          stage.stage +
          ' 关的平均等级从 ' +
          fmt(A.curve[stage.stage - 1].rank) +
          ' 升到 ' +
          fmt(stage.rank) +
          '，该关用时从 ' +
          fmt(A.curve[stage.stage - 1].seconds) +
          ' 秒降至 ' +
          fmt(stage.seconds) +
          ' 秒。';
      box.append(explanation);
    }
    const rows = Object.entries(result.probes).map(([k, t]) => [
      before.get(k).title,
      ...(t.failed
        ? ['未通关', '—', '—']
        : ['clock', 'wallet', 'winRate'].map((m) => fmt(t.metrics[m] - A.metrics[m]))),
    ]);
    box.insertAdjacentHTML(
      'beforeend',
      '<details><summary>为什么改这些参数？</summary><p>从原版出发，每次仅应用一项改动。表中为同种子下的变化量。</p>' +
        table(['单独改变', '用时 / 秒', '金币', '胜率 / 百分点'], rows) +
        (result.interactions.length
          ? '<p>两项同时修改的变化量减去各自变化量之和，非零说明两项效果相互影响。</p>' +
            table(
              ['组合', '用时 / 秒', '金币'],
              result.interactions.map((x) => [
                x.keys.map((k) => before.get(k).title).join(' × '),
                fmt(x.delta.clock),
                fmt(x.delta.wallet),
              ]),
            )
          : '') +
        '</details>',
    );
  }
  if (result.checks.strategy)
    box.insertAdjacentHTML(
      'beforeend',
      result.checks.strategy.some((t) => t.failed)
        ? incompleteReport(result.checks.strategy)
        : '<h3>额外策略复测 · 通关秒数</h3>' + policies(...result.checks.strategy),
    );
  if(box===el('summary')){
    const rationale=document.createElement('div');
    rationale.className='report-rationale';
    const title=document.createElement('h2');
    title.textContent='参数对照';
    rationale.append(title,...Array.from(box.children).slice(1));
    box.append(rationale);
  }
  const buttons = document.createElement('div');
  buttons.className = 'bar';
  box.append(buttons);
  function add(title, fn, primary = false) {
    const btn = document.createElement('button');
    btn.textContent = title;
    if (primary) btn.className = 'primary';
    btn.onclick = async () => {
      btn.disabled = true;
      try {
        await fn();
      } finally {
        btn.disabled = false;
      }
    };
    buttons.append(btn);
  }
  if (changed.length && Object.values(result.checks).every((pair) => pair[1].valid))
    add(
      '另存为调参副本',
      async () => {
        const next = structuredClone(converted);
        next.name = model.name + ' · 调参副本';
        const newId = await workspace().copyProject(next);
        localStorage.setItem('lab-result:' + newId, key);
        returnToEditor();
        notice('已保存为新项目，原项目保留在「我的项目」');
      },
      true,
    );
  add('继续调参', () => guide({ model, id: C.projectId }, A.metrics));
  add('查看变慢的关卡', async () => {
    if (box !== el('summary')) await load(key);
    switchTo(3);
  });
  if (C.projectId && box === el('summary'))
    add('打开原项目', async () => {
      await workspace().open(C.projectId);
      returnToEditor();
    });
  if (Object.values(result.checks).some((pair) => !pair[1].valid))
    line.textContent += '　复测超出约束，请检查稳定性验证。';
  else if (B.score >= A.score && A.valid)
    line.textContent += '　当前方案没有比原版更接近目标，建议保留原版。';
}
async function settings({ model, id }) {
  const c = await get('/configs/workshop.json');
  c.model = model;
  c.n = model.world.stageCount;
  c.seed = model.simulation.seeds[0];
  c.projectId = id;
  c.budget = 24;
  c.samples = Math.max(1, model.simulation.seeds.length);
  c.ranges = { rewardScale: [0.9, 1.15], costScale: [0.85, 1.1] };
  return c;
}
function batchDialog() {
  const source = workspace().snapshot();
  if (!source) throw Error('请先选择一个项目');
  const { model, id } = source;
  modal(
    '整体检查 · 批量仿真',
    `<h2 id="batchName"></h2>
 <div class="guided"><label>每种策略的路线数<select id="batchCount">${opts([10, 100, 1000, 10000], String)}</select></label><label>起始种子<input id="batchSeed" type="number"></label></div>
 <p>同一组种子下比较策略。每条路线运行至通关或观察期结束，难以通关的项目可先试 10 条。</p>
 <div id="hold" class="bar"></div><p id="batchError" class="red"></p>
 <div class="bar"><button class="primary" id="batchGo">运行批量仿真</button><button id="batchLast">上次结果</button></div>`,
  );
  el('batchName').textContent = model.name;
  el('batchSeed').value = model.simulation.seeds[0];
  el('batchCount').value = '100';
  policyOptions(model, true);
  const last = localStorage.getItem('lab-batch:' + id);
  el('batchLast').hidden = !last;
  el('batchLast').onclick = () => loadBatch(last);
  el('batchGo').onclick = async () => {
    const config = {
      game: 'workshop',
      batch: true,
      model,
      projectId: id,
      n: model.world.stageCount,
      workers: 4,
      samples: Number(el('batchCount').value),
      seed: el('batchSeed').valueAsNumber,
      policies: Array.from(document.querySelectorAll('#hold input:checked'), (x) => x.value),
    };
    el('batchGo').disabled = true;
    try {
      await submit(config, loadBatch);
    } catch (e) {
      if (el('batchError') && $('dialog').open) el('batchError').textContent = e.message;
      else notice(e.message);
    } finally {
      if (el('batchGo')) el('batchGo').disabled = false;
    }
  };
}
async function loadBatch(key) {
  const r = await get('/local/' + key + '.json');
  if (r.config.projectId) localStorage.setItem('lab-batch:' + r.config.projectId, key);
  showBatch(r, key);
}
function showBatch(r, key) {
  const c = r.config;
  modal(
    '整体检查 · 批量仿真结果',
    '<h2 id="batchName"></h2><p>' +
      fmt(r.runs) +
      ' 条路线 · ' +
      fmt(r.seconds) +
      ' 秒 · 起始种子 ' +
      c.seed +
      '</p>' +
      table(
        ['玩家策略', '通关路线', '战斗胜率', '通关时间 P10 / P50 / P90（秒）', '最长停滞（秒）'],
        Object.entries(r.groups).map(([p, g]) => [
          label(p),
          g.completed + ' / ' + g.samples,
          g.winRate === null ? '无完整战斗' : fmt(g.winRate) + '%',
          g.quantiles ? g.quantiles.map(fmt).join(' / ') : '未通关',
          fmt(g.maxGap),
        ]),
      ) +
      '<p>时间只统计通关路线。P50 是中位数，P90 表示九成通关路线在该时间内完成。战斗胜率不含中断场次。</p><div class="bar"><button id="batchPdf">导出 PDF</button><button id="batchExport">导出逐条记录</button><button class="primary" id="batchSolve">查看解决方案</button></div>',
  );
  el('batchName').textContent = c.model.name;
  el('batchPdf').onclick = e => exportPdf(key, e.currentTarget);
  el('batchExport').onclick = () => save(r, 'BalanceLab-batch.json');
  el('batchSolve').hidden = !c.projectId || workspace().projectId() !== c.projectId;
  el('batchSolve').onclick = () => {
    $('dialog').close();
    returnToEditor();
    studio.contentDocument.getElementById('cgResultsTab').click();
  };
}

function policyOptions(g, batch) {
  for (const k of ['configured', 'online', 'daily', 'frequent', 'reverse']) {
    if (k === 'configured' && !batch) continue;
    if (
      (k === 'online' && g.behavior.mode === 'continuous') ||
      (k === 'reverse' && g.strategy.order.length < 2)
    )
      continue;
    el('hold').insertAdjacentHTML(
      'beforeend',
      '<label><input type="checkbox" value="' +
        k +
        '" ' +
        (k === 'configured' ? 'checked' : '') +
        '>' +
        label(k) +
        '</label>',
    );
  }
}
function timeGoal(c) {
  const t = fmt(c.objectives.clock[0]);
  if (c.clockMode === 'range') return fmt(c.clockLower)+' – '+t;
  return (c.clockMode === 'max' ? '≤ ' : c.clockMode === 'min' ? '≥ ' : '接近 ') + t;
}
async function guide(source, metrics) {
  const c = await settings(source),
    g = c.model,
    map = workshopParams.catalog(g);
  const { clock: time, wallet: coins } = metrics;
  const demo = g.name === '冰霜试炼' && time === 5 && coins === 20;
  modal(
    '解决方案 · 按目标调优',
    `
 <h2 id="name"></h2><p id="base"></p>
 <div class="guided"><label>平均通关时间目标<select id="clockMode"><option value="max">不超过</option><option value="exact">尽量接近</option><option value="min">不少于</option><option value="range">落在区间内</option></select></label>
 <label id="lowerBox" hidden>下限（秒）<input id="clockLower" type="number" min="0" step="any"></label>
 <label><span id="clockLabel">上限（秒）</span><input id="targetTime" type="number" min="0.001" step="any"></label><label>通关时希望剩多少金币<input id="targetCoins" min="0" step="any" type="number"></label></div>
 <p id="tip"></p>
 <details open><summary>允许修改的参数 · 倍率 1 表示原值</summary>
 <div id="knobs"><small>名称 / 当前值</small><small>最低倍率</small><small>最高倍率</small></div>
 <label>最多修改几项（留空不限）<input type="number" min="1" max="12" id="limit"></label>
 </details>
 <details><summary>难度要求与玩家行为</summary>
 <div class="guided">
 <label>最慢一关上限（秒）<input type="number" id="peak" step="any" min="0"></label>
 <label>每几关算作 Boss（可留空）<input type="number" id="boss" min="2" max="${c.n}"></label>
 <label>普通关胜率范围 %（留空不限）<span><input id="rateLo" type="number" placeholder="最低"><input id="rateHi" type="number" placeholder="最高"></span></label>
 <label>Boss 胜率范围 %<span><input id="bossLo" type="number" placeholder="最低"><input id="bossHi" type="number" placeholder="最高"></span></label>
 </div><p>胜率按每条路线的过关数 ÷ 战斗次数计算，再取均值。不设 Boss 时普通关覆盖全程。</p>
 <p>用额外策略复测（沿用项目的观察时长和单次在线时长）</p>
 <div class="bar" id="hold"></div></details>
 <p>试算 24 组，每组 ${c.samples} 条路线。换种子复测，原项目保留。</p>
 <div id="advancedOptions" class="row"><button id="custom">自定义范围与算法</button><button class="primary" id="go">开始调优</button></div><p class="red" id="guideError"></p>`,
  );
  el('name').textContent = g.name + ' · ' + c.n + ' 关';
  el('base').textContent = '当前用时 ' + fmt(time) + ' 秒，通关剩余 ' + fmt(coins) + ' 金币';
  el('targetTime').value = demo ? 4 : Math.max(0.001, +(time * 0.9).toFixed(3));
  el('targetCoins').value = demo ? 10 : +coins.toFixed(3);
  el('tip').textContent = demo
    ? '第一关给 10 金币，升级要 11 金币。试试让玩家能在第二关前升一次级。'
    : '默认尝试缩短 10% 用时，保持结余不变。';
  const loTime = g.goals.minCompletionSeconds, hiTime = g.goals.maxCompletionSeconds;
  const mode = el('clockMode');
  mode.value = hiTime != null ? (loTime != null ? 'range' : 'max') : loTime != null ? 'min' : demo ? 'exact' : 'max';
  el('clockLower').value = loTime ?? 0;
  if (hiTime != null || loTime != null) {
    el('targetTime').value = hiTime ?? loTime;
    el('tip').textContent = '已带入项目时间目标，只影响本次调优。';
  }
  mode.onchange = () => {
    el('lowerBox').hidden = mode.value !== 'range';
    el('clockLabel').textContent = (({min:'下限',exact:'期望耗时'})[mode.value] || '上限')+'（秒）';
  };
  mode.onchange();
  el('tip').insertAdjacentHTML('afterend','<details class="score-help"><summary>时间与金币如何评分？</summary><p>按路线均值评分。满足时间上下限或区间要求后，时间偏差为零。搜索还会权衡金币结余，复测时单独显示时间是否达标。</p></details>');
  for (const [k, item] of map) {
    const checked = Object.hasOwn(c.ranges, k) && (k !== 'costScale' || g.upgrades.some((u) => u.enabled));
    if (k === 'costScale' && !checked) continue;
    const [lo, hi] = checked
      ? c.ranges[k]
      : [
          0.9,
          /Chance|Resist|Reduction|percentPen|leech/.test(k)
            ? Math.max(1, Math.min(1.1, 1 / Number(item.values[0])))
            : 1.1,
        ];
    el('knobs').insertAdjacentHTML(
      'beforeend',
      `<label><input type="checkbox" value="${k}" ${checked ? 'checked' : ''}>${item.title} · ${item.values.map((v) => fmt(Number(v))).join('–')}</label><input type="number" step="any" value="${lo}" aria-label="${item.title}最低倍率"><input type="number" step="any" value="${hi}" aria-label="${item.title}最高倍率">`,
    );
  }
  policyOptions(g, false);
  for (const id of ['go', 'custom'])
    el(id).onclick = async () => {
      const d = structuredClone(c),
        t = el('targetTime').valueAsNumber,
        w = el('targetCoins').valueAsNumber;
      const fail = (msg) => (el('guideError').textContent = msg);
      if (!(t > 0 && w >= 0)) return fail('请输入正数时间和非负金币');
      d.clockMode = mode.value;
      delete d.clockLower;
      if (mode.value === 'range') {
        d.clockLower = el('clockLower').valueAsNumber;
        if (!(d.clockLower >= 0 && d.clockLower <= t)) return fail('请填写非负下限，且下限不能高于上限');
      }
      d.objectives = { clock: [t, Math.max(0.001, time * 0.2)], wallet: [w, Math.max(1, coins * 0.5)] };
      d.ranges = {};
      for (const box of document.querySelectorAll('#knobs input:checked')) {
        const a = box.parentElement.nextElementSibling,
          lo = a.valueAsNumber,
          hi = a.nextElementSibling.valueAsNumber;
        if (!(lo >= 0.25 && hi <= 4 && lo <= hi)) return fail('倍率应在 0.25 到 4 之间，最低不能高于最高');
        d.ranges[box.value] = [lo, hi];
      }
      if (!Object.keys(d.ranges).length || Object.keys(d.ranges).length > 12)
        return fail('请选择 1 到 12 项参数');
      if (el('limit').value) {
        d.maxChanges = el('limit').valueAsNumber;
        if (
          !Number.isInteger(d.maxChanges) ||
          d.maxChanges < 1 ||
          d.maxChanges > Object.keys(d.ranges).length
        )
          return fail('最多修改项数须在 1 和勾选项数之间');
      }
      if (el('peak').value) d.constraints.peak = [0, el('peak').valueAsNumber];
      if (el('boss').value) d.bossEvery = el('boss').valueAsNumber;
      for (const prefix of ['rate', 'boss']) {
        const lo = el(prefix + 'Lo'),
          hi = el(prefix + 'Hi');
        if (!lo.value && !hi.value) continue;
        if (prefix === 'boss' && !d.bossEvery) return fail('请先填写 Boss 关卡间隔');
        if (!(lo.valueAsNumber >= 0 && hi.valueAsNumber <= 100 && lo.valueAsNumber <= hi.valueAsNumber))
          return fail('请填写完整的 0–100 胜率范围');
        d.constraints[prefix === 'boss' ? 'bossRate' : d.bossEvery ? 'normalRate' : 'winRate'] = [
          lo.valueAsNumber,
          hi.valueAsNumber,
        ];
      }
      d.hold = Array.from(document.querySelectorAll('#hold input:checked'), (x) => x.value);
      if (id === 'custom') {
        $('dialog').close();
        edit(d);
        return;
      }
      el(id).disabled = true;
      try {
        await submit(d, showSolution);
      } catch (e) {
        if ($('dialog').open) fail(e.message);
        else notice(e.message);
      } finally {
        if (el(id)) el(id).disabled = false;
      }
    };
}
async function tuneCurrent() {
  const source = workspace().snapshot();
  if (!source) throw Error('请先选择一个项目');
  if (source.model.format !== 'idle-connected-game-v2') throw Error('先在游戏数据中把旧配置转换为五通道');
  await guide(source, workspace().baseline(source.model));
}
let showSolution;
const topics = [
  ['看懂示例', '第 28 关快了多少？', '用子午线的 40 关实验练习读图。点下方「打开子午线示例」即可查看已有结果，不会修改你的项目。', [
    ['找到变化最大的关卡',
      '在「实验概览」找到「关卡曲线」，右上角选「单关耗时」，点「定位最大变化」。',
      '看图下方的数字。第 28 关原来需要 79.973 秒，调整后需要 56.869 秒，省了 23.104 秒。拖动滑块到第 27、29 关，检查相邻两关有没有变慢。'],
    ['在两个方案中做选择',
      '进入「方案对比」，用编号菜单先选 #107，再选 #122。下方「全部试验」可以查到每个方案的具体用时。',
      '想让最难的一关更快？选 #107，最慢关约 98.75 秒。想让全程接近 600 秒？#122 用了 606.45 秒，比 #107 的 582.39 秒更接近目标。',
      '切换编号只查看结果。「固定参数复验」会用选中的倍率再跑一次，生成一份独立记录。'],
    ['找出哪个参数最影响通关时间',
      '点「参数影响分析」，在第一张图右上角把「最慢关耗时」换成「通关时间」。先看最长的条形，再到「上下界结果对照」查数字。',
      '其他设置保持不变时，第 40 关敌人生命从原值的 86% 提到 102%，全程平均从 556.54 秒变成 638.83 秒，多用了约 82 秒。想缩短全程，可以先试着降低这项数值。'],
    ['看看省下的时间有没有在后面花回去',
      '点「稳定性验证」，先看换一批随机数后是否仍满足要求，再往下看「460 关全程复验」。',
      '如果前 40 关变快，后面的关卡却变慢了，就比较全程用时，再决定这套改动值不值得保留。']
  ]],
  ['自己的游戏', '从哪里开始检查自己的游戏？', '先选一场你知道结果的战斗。用它确认工坊能算出接近实机的结果，再扩大到整条路线。', [
    ['根据手头的资料选择入口',
      '只有一场战斗的数据，选「单场验算」。填入双方属性后，对照战报逐击检查。第一击就不同，先核对攻防和取整。从某一击开始不同，再看那一击触发了什么技能。',
      '已有数值表、项目或战报，选「导入文件」。以后还会反复更新同一批文件，可以用「检测目录」跟踪变化。',
      '想从零搭建多关游戏，选「新建完整配置」。先填两三关，确认能跑通，再补齐剩余关卡。'],
    ['在「游戏数据」核对关卡之间的衔接',
      '检查初始属性、敌人生命、通关奖励和升级费用。尤其要看第一关结束后，玩家买不买得起下一次升级。',
      '例如玩家初始有 0 金币，首关奖励 10 金币，升级要 11 金币。如果没有其他收入，第二关就得沿用原来的战力。'],
    ['跑一次原始配置，留作比较',
      '点「整体检查 → 开始整体检查」。先看能否通关，再记下总用时、最慢的一关和结余金币。',
      '如果实机能过、模拟却卡住，回到「游戏数据」检查时间单位、奖励发放时机和升级顺序。先让模拟复现问题，再调参数。'],
    ['在「解决方案」选择下一步',
      '卡在某一关，先用「自动修复」查看原因和建议。已经知道想达到的时间或金币目标，选「按目标调优」。',
      '做过调优后，点「深度分析」可重新打开上次报告。没有记录时，先完成一次调优。']
  ]],
  ['按目标调优', '让平均通关时间不超过 3 秒', '这里以一条很短的路线为例。打开「解决方案 → 按目标调优」，先看窗口上方的当前用时和剩余金币。', [
    ['给整条路线设一个时间上限',
      '在「平均通关时间目标」选「不超过」，在「上限（秒）」填 3。这样 2 秒和 3 秒都达标，4 秒则超出 1 秒。',
      '如果太快也不好，改选「尽量接近」并填 3，2 秒和 4 秒就会被同等看待。允许 2 到 3 秒，选「落在区间内」。只想避免太快，选「不少于」。'],
    ['如果你关心的是最慢的一关',
      '展开「难度要求与玩家行为」，把「最慢一关上限（秒）」填为 3。上方的全程目标仍要按整条路线填写。',
      '例如两关各用 2 秒，全程就是 4 秒。最慢一关符合 3 秒要求，全程却超过了 3 秒。多次模拟时，工坊会先取每条路线最慢的一关，再求平均。'],
    ['只允许改动你愿意调整的数值',
      '在「通关时希望剩多少金币」填希望保留的金额。想维持原来的结余，就填窗口上方显示的当前结余。',
      '展开「允许修改的参数」，勾选候选项，取消不希望改动的项。假设某项原值为 100，最低倍率填 0.9、最高填 1.1，工坊就会在 90 到 110 之间尝试。',
      '第一次可以勾选两三项，把「最多修改几项」填 1。这样每套方案最多改一项，容易看出是哪项起了作用。'],
    ['点「开始调优」，先看复测结果',
      '工坊会同时考虑时间和金币。即使某个方案排在第一，也要核对复测平均用时是否真的 ≤ 3 秒，以及金币结余是否能接受。',
      '有参数改动且复测满足约束时，可以「另存为调参副本」，原项目会保留。若仍超时，先看哪项参数影响最大，再稍微放宽它的倍率范围重试。']
  ]],
  ['读懂报告', '推荐方案适合我的游戏吗？', '先确认目标有没有达到，再看有没有哪一关或哪种玩法因此变得更难。日常调参读完前四步就够了。', [
    ['实验概览　先看整体变化',
      '对照「原始」和「优化后」。差值等于优化后减去原始值。耗时差值为 −5 秒，说明快了 5 秒。金币差值为 −5，说明少剩 5 金币。',
      '再看「策略对照」。如果均衡玩法快了，防御玩法却慢了，就要判断这是不是你希望出现的差距。'],
    ['方案对比　为什么会有多个入选方案？',
      '一个方案通关更快，另一个方案更接近金币目标，两者各有优势。如果找不到另一套可行方案能在每个目标上都不差、至少一项还更好，它就会入选。这些方案合起来叫「帕累托前沿」。',
      '散点图的横轴和纵轴表示离目标还差多少，越接近零越好。图只画前两个目标，综合推荐会把所有目标的偏差换算到可比较的尺度后一起计算。'],
    ['参数影响分析　先动哪个数值？',
      '先选你关心的指标。工坊固定其他参数，把一项参数分别调到最低和最高，比较两次结果。这就是这里的「参数敏感性」。',
      '条形越长，两端结果相差越大。不同参数允许改动的范围可能不同，所以不能直接推断它们各增加 1% 的效果。两端相同，中间也可能有变化。'],
    ['问题诊断和稳定性验证　换种玩法还有效吗？',
      '先看「问题诊断」里哪些关卡变慢了。如果尝试次数也增加，优先检查玩家到达该关前能否完成关键升级。',
      '「稳定性验证」用没有参加调参的随机数或额外玩法再跑一次，也叫留出验证。看到「越界」时先核对超出的是哪项限制。均值满足要求，仍可能有个别路线失败。'],
    ['进阶阅读　Morris 和算法性能对比',
      '子午线示例的 Morris 表会换多组参数组合再测试。μ* 越大，平均影响越强。σ 越大，说明同一项改动在不同情况下的效果差别越大。',
      '「算法性能对比」展示固定的子午线实验。选相同的试验次数比较，超体积越大，找到的方案覆盖的有利目标区域越广。再看耗时，判断多花的计算时间是否值得。']
  ]]
];
function showManual(index = 0) {
  modal('使用指南', '<div id="manual"><div class="chapters"></div><section tabindex="0" aria-labelledby="chapterTitle"></section><div class="bar"></div></div>');
  const root = el('manual'), nav = root.firstElementChild, content = root.querySelector("section"), bar = root.lastElementChild;
  function read(i) {
    [...nav.children].forEach((b,j) => b.setAttribute('aria-pressed', String(i === j)));
    const [, title, intro, steps] = topics[i];
    content.innerHTML = '<h3 id="chapterTitle">'+title+'</h3><p>'+intro+'</p><ol>'+steps.map(([name,...paragraphs]) =>
      '<li><h4>'+name+'</h4>'+paragraphs.map(text => '<p>'+text+'</p>').join('')+'</li>').join('')+'</ol>';
    bar.replaceChildren();
    if (i === 0) {
      const open = document.createElement('button');
      open.className = 'primary';
      open.textContent = '打开子午线示例';
      open.onclick = async () => {
        open.disabled = true;
        try { await load('robust'); $('dialog').close(); }
        catch (e) { open.disabled = false; open.textContent = '加载失败，点击重试'; }
      };
      bar.append(open);
    }
    if (i < topics.length-1) {
      const next = document.createElement('button');
      next.textContent = '下一步 · '+topics[i+1][0]+' →';
      next.onclick = () => { read(i+1); nav.children[i+1].focus(); };
      bar.append(next);
    }
    if (i === topics.length-1) {
      const done = document.createElement('button');
      done.textContent = '返回工坊继续操作';
      done.onclick = () => $('dialog').close();
      bar.append(done);
    }
    content.scrollTop = 0;
  }
  topics.forEach(([name],i) => {
    const b = document.createElement('button');
    b.textContent = name;
    b.onclick = () => read(i);
    nav.append(b);
  });
  read(index);
}

function buildWorkspaceHome(doc) {
  const home = doc.getElementById('cgEmpty');
  const entry = home.querySelector('.cg-entry');
  const lead = entry.querySelector('.cg-entry-lead');
  const hero = doc.createElement('div');
  hero.className = 'workshop-title';
  const title = lead.querySelector('h2');
  title.textContent = '数值工坊';
  const description = lead.querySelector('p');
  description.textContent = '验算战斗伤害，模拟关卡成长，比较调参方案。';
  const text = doc.createElement('div');
  text.append(title,description);
  hero.append(text);
  entry.before(hero);

  // Orthographic projection of a continuous surface. Fade the distant grid into the paper.
  const point = (i,j) => {
    const u=i/64,v=j/28;
    const hill=(x,y,w,d)=>Math.exp(-(((u-x)/w)**2+((v-y)/d)**2));
    const z=97*hill(.56,.44,.146,.29)+46*hill(.23,.68,.135,.26)+38*hill(.87,.22,.15,.26);
    return [(36+u*500+(1-v)*114).toFixed(1),(108+v*59-u*13-z).toFixed(1)].join(',');
  };
  const lines = (count,steps,flip) => Array.from({length:count+1},(_,i)=>
    '<polyline points="'+Array.from({length:steps+1},(_,j)=>flip?point(j,i):point(i,j)).join(' ')+'"/>').join('');
  const peak=point(36,12).split(',');
  hero.insertAdjacentHTML('beforeend','<svg viewBox="0 0 700 176" aria-hidden="true" focusable="false">'+
    '<defs><linearGradient id="terrain-ink"><stop stop-color="#ae3824" stop-opacity="0"/><stop offset=".25" stop-color="#c25436" stop-opacity=".65"/><stop offset=".56" stop-color="#b6321c"/><stop offset=".86" stop-color="#bd482e" stop-opacity=".6"/><stop offset="1" stop-color="#bf4928" stop-opacity="0"/></linearGradient></defs>'+
    '<g fill="none" stroke="url(#terrain-ink)" stroke-width=".78"><g opacity=".46">'+lines(64,28,false)+'</g>'+lines(28,64,true)+'</g>'+
    '<circle fill="#b83324" stroke="#f6f4ee" stroke-width="2" cx="'+peak[0]+'" cy="'+peak[1]+'" r="4.2"/></svg>');
  lead.insertAdjacentHTML('afterbegin','<h3>开始工作</h3>');
  const actions = [
    ['cgFolderHome','检测目录','跟踪配置、数值表和战报的变化','M3 8V5h7l2 3h9v11H3z M3 11h18'],
    ['cgHomeImport','导入文件','从数值表、项目或战报开始','M4 14v6h16v-6 M12 3v12m-5-5 5 5 5-5'],
    ['cgCreate','单场验算','输入双方属性，逐击核对伤害','M3 12h5l3-8 4 16 3-8h3'],
    ['cgCreateFull','新建完整配置','设置关卡、升级与离线收益','M12 3 2 8l10 5 10-5z M2 12l10 5 10-5 M2 16l10 5 10-5']
  ];
  for(const [id,label,hint,path] of actions){
    const button=doc.getElementById(id);
    button.classList.remove('primary');
    button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg><span>'+label+'<small>'+hint+'</small></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6"/></svg>';
  }
}

function connectStudio() {
  const doc = studio.contentDocument;
  if (!workspace() || doc.getElementById('labTune')) return;
  const style = doc.createElement('style');
  style.textContent = `

 #connected #cgTop #manualOpen {color:var(--accent);white-space:nowrap;padding-inline:4px}
 @media(max-width:510px){
   #connected #cgTop {column-gap:5px;padding-inline:8px}
   #connected #cgTop #manualOpen {font-size:12px}
   #connected #cgTop :is(#cgFiles,#cgProjects){padding-inline:2px}
 }
 @media(max-width:380px){#connected #cgTop #cgHome svg{display:none}}
 #connected .cg-wordmark::before{display:none}
 #connected .cg-wordmark{gap:6px}


 #connected .cg-top .connected-nav{overflow-x:auto;min-width:0}
 #connected .cg-top .connected-nav button{flex-shrink:0}
 #connected .cg-top>*:not(.connected-nav):not(.cg-top-title){flex-shrink:0}
 @media(max-width:1150px){#connected .cg-top .connected-nav button::before{display:none}}
 @media(max-width:780px){#connected input,#connected textarea,#connected select{font-size:16px}}
 
 #connected #cgSolutions.labActive > :not(#labModes,#labOutput,#cgSolBar),#connected #cgSolutions.labActive #cgSolBar .actions,#connected:has(#cgSolutions.labActive:not([hidden])) #cgActionBar{display:none!important}
 #connected #labOutput{padding:8px 0}
 #connected #labOutput .replay-delta {display:flex;flex-wrap:wrap;gap:18px 55px;margin:20px 0 24px;color:var(--ink-2);font-size:15px}
 #connected #labOutput .replay-delta small {display:block;color:var(--muted);margin-bottom:5px;font-size:12px}
 #connected #labOutput .replay-delta strong {font:600 21px var(--font-mono);color:var(--accent);margin-left:5px}
 @media(max-width:600px){#connected #labOutput .replay-delta {gap:14px 24px;font-size:13px}#connected #labOutput .replay-delta strong{font-size:17px}}
 #connected #labOutput .table{overflow:auto}
 #connected #labOutput .bar{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0}
 #connected #labOutput h3{margin:22px 0 8px}
 #connected #labOutput summary{cursor:pointer;color:var(--accent);padding:12px 0}
 #connected #labOutput table{width:100%;white-space:nowrap}
 #connected #labOutput button{min-height:44px}
 #connected #labOutput .bar{margin-bottom:20px}
 #connected #labOutput .lab-exports {margin-top:22px;gap:12px;border-top:1px solid var(--line);padding-top:18px}
 @media(max-width:540px){#connected #labOutput .lab-exports button{width:100%}}
 #connected #labOutput>p{max-width:75ch;line-height:1.75}
 #connected #labOutput .choices{margin-bottom:18px}
 @media(max-width:600px){
   #connected #labOutput .choices table{display:block;min-width:0;white-space:normal}
   #connected #labOutput .choices thead{display:none}
   #connected #labOutput .choices tbody{display:block}
   #connected #labOutput .choices tr{display:grid;grid-template-columns:repeat(3,1fr);align-items:center;padding:8px 0;border-bottom:1px solid var(--line)}
   #connected #labOutput .choices td{display:block;padding:5px 0;border:none;text-align:left}
   #connected #labOutput .choices td:first-child{grid-column:1 / 3;grid-row:1;font-weight:600}
   #connected #labOutput .choices td:last-child{grid-column:3;grid-row:1}
   #connected #labOutput .choices td[data-label]::before{content:attr(data-label);display:block;font-size:12px;color:var(--muted)}
 }
 #connected #labModes {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px;margin:0 0 22px}
 #connected #labModes button {position:relative;display:block;padding:8px 0 16px;text-align:left;white-space:normal;font:600 16px var(--font-sans);border-radius:0;border:0;border-bottom:1px solid var(--line);background:none;color:var(--ink);box-shadow:none}
 #connected #labModes button::after {position:absolute;content:"";left:0;bottom:-1px;width:0;height:2px;background:var(--accent)}
 #connected #labModes button[aria-pressed=true]::after {width:64px}
 #connected #labModes button:hover,#connected #labModes button[aria-pressed=true] {color:var(--accent)}
 #connected #labModes small {display:block;color:#726c61;font:400 13px/1.55 var(--font-sans);margin-top:6px}
 @media(prefers-reduced-motion:no-preference){#connected #labModes button::after{transition:width .22s ease}}
 @media(max-width:600px){#connected #labModes{gap:8px}#connected #labModes button{font-size:14px;padding:8px 0 12px}#connected #labModes small{display:none}}
 #connected .cg-top .connected-nav{gap:16px}
 #connected .cg-top .connected-nav button{transition:transform .15s,opacity .15s}
 #connected .cg-top .connected-nav button:hover{transform:scale(1.02)}
 #connected .cg-top .connected-nav button:active{transform:scale(.98)}
 #connected:has(#cgEmpty:not([hidden])) #cgFiles{margin-left:auto}
 #connected #cgEmpty {max-width:1060px;padding-top:clamp(4px,4vh,46px);--soft:#736e65;--rule:#dedbd3}
 #connected #cgEmpty .workshop-title {display:flex;align-items:center;position:relative;min-height:clamp(152px,21vh,206px);border-bottom:1px solid var(--line);margin-bottom:36px}
 #connected #cgEmpty .workshop-title h2 {font:700 clamp(40px,4vw,56px)/1.24 var(--font-display);letter-spacing:.04em;margin:0 0 12px}
 #connected #cgEmpty .workshop-title p {margin:0;font:14px/1.7 var(--font-sans);color:#625e56}
 #connected #cgEmpty .workshop-title svg {position:absolute;right:-2%;width:63%;bottom:9%;pointer-events:none}
 #connected #cgEmpty .cg-entry {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0;align-items:start;--gap:clamp(22px,4vw,58px)}
 #connected #cgEmpty .cg-entry-lead {padding:0 var(--gap) 0 0;min-width:0}
 #connected #cgEmpty .cg-home-projects-col {padding:0 0 0 var(--gap);border:none;min-width:0}
 #connected #cgEmpty :is(.cg-entry-lead>h3,.cg-projects-head h3,.cg-quick-links>summary) {font:650 21px/1.5 var(--font-display);margin:0;color:var(--ink)}
 #connected #cgEmpty .cg-entry-lead>.actions {display:flex;flex-direction:column;gap:0;max-width:none;margin:12px 0 0}
 #connected #cgEmpty .cg-entry-lead>.actions>button:not([hidden]) {
   display:grid;grid-template-columns:26px minmax(0,1fr) 22px;gap:18px;align-items:center;text-align:left;
   padding:17px 5px;width:100%;min-height:76px;border:0;border-bottom:1px solid var(--rule);border-radius:0;
   background:none;box-shadow:none;color:var(--ink);font:600 15px/1.45 var(--font-sans);translate:none;scale:1;transform:none
 }
 #connected #cgEmpty .cg-entry-lead>.actions>button:last-child {border-bottom:0}
 #connected #cgEmpty .cg-entry-lead button small {display:block;font:400 12.5px/1.6 var(--font-sans);color:var(--soft);margin-top:3px}
 #connected #cgEmpty .cg-entry-lead button svg {width:23px;height:23px;fill:none;stroke:var(--accent);stroke-width:1.6;stroke-linejoin:round;stroke-linecap:round}
 #connected #cgEmpty .cg-entry-lead button svg:last-child {width:18px;stroke:#8a857c;transition:translate .18s}
 #connected #cgEmpty .cg-entry-lead>.actions>button:is(:hover,:focus-visible):enabled {color:var(--accent);background:none;box-shadow:none}
 #connected #cgEmpty .cg-entry-lead button:is(:hover,:focus-visible) svg:last-child {translate:4px;stroke:var(--accent)}
 #connected #cgEmpty .cg-projects-head {margin:0 0 12px;align-items:center}
 #connected #cgEmpty #cgProjectListState {font:13px/1.8 var(--font-sans);margin:0;padding:16px 0;color:var(--soft)}
 #connected #cgEmpty .cg-project-row {display:grid;position:relative;grid-template-columns:minmax(0,1fr) auto;gap:14px;padding:17px 0;border:0;border-bottom:1px solid var(--rule);background:none}
 #connected #cgEmpty .cg-project-row:last-child {border-bottom:none}
 #connected #cgEmpty .cg-project-row h4 {font:600 15px/1.45 var(--font-sans);margin:0 0 4px}
 #connected #cgEmpty .cg-project-row p {font:12px/1.6 var(--font-sans);color:var(--soft);margin:0}
 #connected #cgEmpty .cg-project-actions {gap:10px;flex-wrap:nowrap}
 #connected #cgEmpty .cg-project-actions button {position:static;transform:none;translate:none;scale:1;padding:4px;border:0;border-radius:0;background:none;box-shadow:none;color:var(--accent);font:550 13px var(--font-sans)}
 #connected #cgEmpty .cg-project-actions [data-project]:hover {position:static;transform:none;translate:none;scale:1}
 #connected #cgEmpty .cg-project-row {cursor:pointer}
 #connected #cgEmpty .cg-project-actions [data-delete-project] {position:relative;color:var(--soft);font-size:12px;font-weight:400}
 #connected #cgEmpty .cg-project-actions [data-delete-project]:hover,#connected #cgEmpty .cg-project-row:hover:not(:has([data-delete-project]:hover)) h4 {color:var(--accent)}
 #connected #cgEmpty .cg-quick-links {max-width:none;margin:26px 0 0;padding:0;border:none;counter-reset:sample}
 #connected #cgEmpty .cg-quick-links>summary {list-style:none;display:flex;align-items:center;justify-content:space-between;padding:0 0 12px}
 #connected #cgEmpty .cg-quick-links summary::-webkit-details-marker {display:none}
 #connected #cgEmpty .cg-quick-links summary::after {content:'+';font:18px var(--font-mono);color:var(--soft)}
 #connected #cgEmpty .cg-quick-links[open] summary::after {content:'−'}
 #connected #cgEmpty .cg-quick-links>button {counter-increment:sample;display:flex;align-items:center;gap:14px;min-height:43px;padding:9px 0;font:500 13.5px/1.5 var(--font-sans);white-space:normal;justify-content:flex-start;border-bottom:1px solid var(--rule);background:none}
 #connected #cgEmpty .cg-quick-links>button:last-child {border:0}
 #connected #cgEmpty .cg-quick-links>button::before {content:counter(sample,decimal-leading-zero);font:11px var(--font-mono);color:var(--soft)}
 #connected #cgEmpty .cg-quick-links>button::after {margin-left:auto;content:'↗'}
 @media(max-width:1050px){#connected .cg-top-title{display:none}}
 @media(max-width:940px){
   #connected #cgEmpty {max-width:640px;padding-top:0}
   #connected #cgEmpty .workshop-title {min-height:138px;margin-bottom:24px}
   #connected #cgEmpty .workshop-title svg {width:56%;right:-3%;bottom:auto}
   #connected #cgEmpty .workshop-title p {max-width:17em;font-size:13px}
   #connected #cgEmpty .cg-entry {grid-template-columns:minmax(0,1fr);gap:28px}
   #connected #cgEmpty .cg-entry-lead,#connected #cgEmpty .cg-home-projects-col {padding:0;border:none}
   #connected #cgEmpty .cg-entry-lead>.actions {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 18px}
   #connected #cgEmpty .cg-entry-lead>.actions>button:is(#cgHomeImport,#cgFolderHome,#cgCreate,#cgCreateFull):not([hidden]) {grid-column:auto;grid-template-columns:22px 1fr;gap:12px;padding:13px 0;border:0}
   #connected #cgEmpty .cg-entry-lead button svg:last-child {display:none}
 }
 @media(max-width:780px){#connected .cg-top .connected-nav{gap:4px;overflow:auto}#connected .cg-top .connected-nav button{min-height:44px}}
 @media(max-width:560px){
   #connected #cgEmpty .workshop-title {min-height:115px}
   #connected #cgEmpty .workshop-title h2 {font-size:32px;margin:0}
   #connected #cgEmpty .workshop-title svg {right:-2%;width:54%}
   #connected #cgEmpty .workshop-title p,#connected #cgEmpty .cg-entry-lead button small {display:none}
   #connected #cgEmpty .cg-entry-lead>.actions>button:is(#cgHomeImport,#cgFolderHome,#cgCreate,#cgCreateFull):not([hidden]) {min-height:50px;gap:8px;font-size:14px}
   #connected #cgEmpty .cg-entry-lead button svg {width:19px}
   #connected #cgEmpty .cg-project-actions {gap:4px}
 }
 @media(prefers-reduced-motion:reduce){#connected #cgEmpty .cg-entry-lead button svg:last-child{transition:none;translate:none}}
 @media(prefers-reduced-motion:reduce){#connected button{transform:none!important;transition:none!important}}`;
  doc.head.append(style);
  const nav = doc.querySelector('.connected-nav'),
    quick = doc.querySelector('.cg-quick-links');
  function button(root, id, text, action) {
    const b = doc.createElement('button');
    b.type = 'button';
    b.id = id;
    b.textContent = text;
    b.onclick = async () => {
      b.disabled = true;
      try {
        await action();
      } catch (e) {
        notice(e.message);
      } finally {
        b.disabled = false;
      }
    };
    root.append(b);
    return b;
  }
  button(doc.querySelector('#cgRun').parentElement, 'labBatch', '批量仿真', batchDialog);
  button(doc.querySelector('#cgResultBar .actions'), 'labRepeat', '批量仿真', batchDialog);
  const brand = doc.getElementById('cgHome');
  brand.textContent = 'BalanceLab';
  brand.prepend(el('brand').querySelector('svg').cloneNode(true));
  buildWorkspaceHome(doc);
  const help = button(doc.getElementById('cgTop'), 'manualOpen', '使用指南', () =>
    showManual(doc.getElementById('cgEmpty').hidden ? 1 : 0));
  help.setAttribute('aria-haspopup','dialog');
  doc.getElementById('cgFiles').before(help);
  doc.getElementById('cgResultsTab').textContent = '解决方案';
  const sol = doc.getElementById('cgSolutions'),
    bar = doc.getElementById('cgSolBar');
  const modes = doc.createElement('div'),
    output = doc.createElement('div');
  modes.id = 'labModes';
  output.id = 'labOutput';
  output.hidden = true;
  bar.after(modes, output);
  const original = doc.getElementById('cgResultsTab');
  const reset = () => {
    sol.classList.remove('labActive');
    output.hidden = true;
    modes
      .querySelectorAll('button')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.id === 'labRepair')));
  };
  button(modes, 'labRepair', '自动修复', reset);
  button(modes, 'labTune', '按目标调优', tuneCurrent);
  button(modes, 'labReport', '深度分析', async () => {
    const id = workspace().projectId(),
      key = id && localStorage.getItem('lab-result:' + id);
    if (key && Object.hasOwn(await refresh(), key)) return load(key);
    modal(
      '深度分析',
      '<section class="report-empty"><h3>还没有调优记录</h3><p>设定通关时间和金币目标，完成首次调优后，这里会显示参数变化、方案对照和新种子复测结果。</p><button class="primary" id="toTune">按目标调优</button></section>',
    );
    el('toTune').onclick = () => {
      $('dialog').close();
      doc.getElementById('labTune').click();
    };
  });
  modes.setAttribute('role','group');
  modes.setAttribute('aria-label','解决方案操作');
  for (const [id, hint] of [['labRepair','查看卡关与修复建议'],['labTune','设置时间与收益目标'],['labReport','打开上次调优报告']]) {
    const control = doc.getElementById(id);
    const caption = doc.createElement('small');
    caption.textContent = hint;
    control.append(caption);
    if(id==='labTune')control.setAttribute('aria-haspopup','dialog');
  }
  reset();
  original.addEventListener('click', reset);
  new MutationObserver(() => {
    if (sol.hidden) reset();
  }).observe(sol, { attributes: true, attributeFilter: ['hidden'] });
  showSolution = async (key) => {
    const result = await get('/local/' + key + '.json'),
      c = result.config;
    if (c.projectId) localStorage.setItem('lab-result:' + c.projectId, key);
    if (workspace().projectId() !== c.projectId) return notice('调优完成，可回原项目的深度分析查看');
    if (!workspace().matches(c.model)) {
      notice('项目已变化，结果已归档至深度分析');
      return;
    }
    returnToEditor();
    original.click();
    modes
      .querySelectorAll('button')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.id === 'labTune')));
    sol.classList.add('labActive');
    output.hidden = false;
    output.replaceChildren();
    describeResult(output, result, key);
    const a = result.baseline.metrics,
      b = result.chosen.metrics;
    output.insertAdjacentHTML(
      'beforeend',
      '<h3>目标对照 · 搜索样本均值</h3>' +
        table(
          ['指标', '目标', '原始', '方案'],
          Object.entries(c.objectives).map(([name, [target]]) => [
            label(name),
            name === 'clock' ? timeGoal(c) : fmt(target),
            fmt(a[name]),
            fmt(b[name]),
          ]),
        ),
    );
    if (c.clockMode && c.clockMode !== 'exact' && c.objectives.clock) {
      const replay = result.checks.unseen[1];
      const gap = replay.loss[Object.keys(c.objectives).indexOf('clock')];
      const detail = doc.createElement('p');
      detail.textContent = '新种子复测 · 平均通关 '+fmt(replay.metrics.clock)+' 秒 · 要求 '+timeGoal(c)+' 秒 · '+(gap === 0 ? '时间达标' : '时间未达标');
      output.append(detail);
    }
    if (Object.keys(c.constraints).length)
      output.insertAdjacentHTML(
        'beforeend',
        '<h3>约束复测 · 新种子均值</h3>' +
          table(
            ['指标', '要求', '原始', '方案'],
            Object.entries(c.constraints).map(([k, bounds]) => [
              label(k),
              bounds.map(fmt).join(' – '),
              ...result.checks.unseen.map((t) => fmt(t.metrics[k])),
            ]),
          ),
      );
    const candidates = result.trials.filter((t) => t.valid);
    const distance = (t) => Object.values(t.params).reduce((s, v) => s + Math.abs(v - 1), 0);
    const alternatives = new Map();
    for (const [title, score] of [
      [
        (result.baseline.valid && result.chosen.score >= result.baseline.score) ||
        !result.checks.unseen[1].valid
          ? '搜索最优'
          : '综合推荐',
        (t) => t.score,
      ],
      ['倍率改动最小', distance],
      ['最慢关最短', (t) => t.metrics.peak],
      ['结余最接近目标', (t) => Math.abs(t.metrics.wallet - c.objectives.wallet[0])],
    ]) {
      const picked = candidates.reduce((x, y) => (score(x) <= score(y) ? x : y));
      if (!alternatives.has(picked)) alternatives.set(picked, []);
      alternatives.get(picked).push(title);
    }
    output.insertAdjacentHTML(
      'beforeend',
      '<h3>其他取舍 · 可行试验</h3>' +
        table(
          ['方案', '通关用时 / 秒', '结余金币', '最慢关 / 秒', ''],
          [...alternatives].map(([t, titles]) => [
            titles.join(' · '),
            fmt(t.metrics.clock),
            fmt(t.metrics.wallet),
            fmt(t.metrics.peak),
            t.id === result.best ? '当前方案' : '<button data-verify="' + t.id + '">换种子复验</button>',
          ]),
        ),
    );
    const choices = output.lastElementChild;
    choices.classList.add('choices');
    for (const tr of choices.querySelectorAll('tbody tr')) {
      for (const i of [1, 2, 3]) tr.cells[i].dataset.label = choices.querySelectorAll('th')[i].textContent;
    }
    output.querySelectorAll('[data-verify]').forEach(
      (btn) =>
        (btn.onclick = async () => {
          const t = result.trials[+btn.dataset.verify];
          btn.disabled = true;
          try {
            await submit({
              ...c,
              maxChanges: undefined,
              budget: 1,
              ranges: Object.fromEntries(Object.entries(t.params).map(([k, v]) => [k, [v, v]])),
            });
          } finally {
            btn.disabled = false;
          }
        }),
    );
    const exports = doc.createElement('div');
    exports.className = 'bar lab-exports';
    output.append(exports);
    const pdf = button(exports, 'labPdf', '导出可视化 PDF', () => exportPdf(key, pdf));
    button(exports, 'labDetail', '查看深度分析与导出报告', () => load(key));
    studio.contentWindow.scrollTo(0, 0);
  };
  el('brand').onclick = () => {
    returnToEditor();
    brand.click();
  };
  for (const [i, entry] of [...nav.children].entries()) {
    const jump = button(el('sections'), 'section' + i, entry.textContent, () => {
      returnToEditor();
      entry.click();
    });
    jump.dataset.num = '0' + (i + 1);
    if (i === 2) jump.setAttribute('aria-current', 'page');
  }
  if (quick) {
    const demo = button(quick, 'labDemo', '体验目标调优 · 两关冰霜试炼', async () => {
      const { model } = await get('/configs/workshop.json');
      model.name = '冰霜试炼';
      model.upgrades[0].enabled = true;
      model.economy.costScale = '1.1';
      await workspace().copyProject(model);
      original.click();
      await tuneCurrent();
    });
    quick.querySelector('h3').replaceWith(demo);
    doc.querySelector('.cg-home-projects-col').append(quick);
    quick.querySelector('summary').textContent='示例与实验';
    quick.open = true;
    button(quick, 'labNative', '子午线 · 查看 40 关调参实验', () => load('robust'));
    button(quick, 'labSnake', '深渊游蛇 · 查看摄食实验', () => load('snake'));
  }
}
studio.addEventListener('load', connectStudio);
if (studio.contentDocument.readyState === 'complete') connectStudio();

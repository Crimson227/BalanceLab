'use strict';
const $ = (s) => document.querySelector(s),
  el = (id) => document.getElementById(id);
const labels = {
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
const tabs = ['实验概览', '帕累托前沿', '参数敏感性', '问题诊断', '留出验证', '算法基准'];
const games = { snake: '深渊游蛇', meridian: '子午线 · 星海重制版', workshop: '经典工坊' };
const fmt = (x) =>
    Number(x.toFixed(Math.abs(x) < 0.01 ? 5 : 3)).toLocaleString('en-US', { maximumFractionDigits: 5 }),
  label = (k) => (Object.hasOwn(labels, k) ? labels[k] : k);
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
        row
          .map((v, j) => '<td class="' + (wrap.includes(j) ? 'wrap' : '') + '">' + v + '</td>')
          .join('') +
        '</tr>',
    )
    .join('') +
  '</tbody></table></div>';
const chart = (id, tall = false) =>
  '<div class="chart ' + (tall ? 'tall' : '') + '" id="' + id + '"></div>';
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
function notice(msg) {
  el('notice').textContent = msg;
  el('notice').hidden = false;
  clearTimeout(notice.timer);
  notice.timer = setTimeout(() => (el('notice').hidden = true), 4500);
}
window.onunhandledrejection = (e) => notice(e.reason.message);
function save(data, file) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(
    new Blob([typeof data === 'string' ? data : JSON.stringify(data, null, 2)]),
  );
  a.download = file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function modal(title, html) {
  el('modalTitle').textContent = title;
  el('body').innerHTML = html;
  $('dialog').showModal();
}
el('close').onclick = () => $('dialog').close();
function plot(id, config) {
  const ch = echarts.init(el(id), null, { renderer: 'svg' });
  charts.push(ch);
  ch.setOption({
    animation: false,
    color: ['#91a0b8', '#145cf5', '#0a2549'],
    textStyle: { fontFamily: '-apple-system, sans-serif', color: '#536580' },
    grid: { left: 53, right: 26, top: 52, bottom: 38 },
    legend: { left: 12, top: 7, itemWidth: 16, itemHeight: 8 },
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
const axis = { type: 'value', splitLine: { lineStyle: { color: '#e8edf4', type: 'dashed' } } };
function line(id, key, a, b) {
  const old = echarts.getInstanceByDom(el(id));
  if (old) {
    charts = charts.filter((x) => x !== old);
    old.dispose();
  }
  plot(id, {
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: a.curve.map((r) => r.stage),
      axisTick: { show: false },
      axisLine: { lineStyle: { color: '#cad4e1' } },
    },
    yAxis: { ...axis, scale: snake },
    series: [a, b].map((t, i) => ({
      type: 'line',
      name: i ? '优化后' : '原始',
      symbol: 'circle',
      symbolSize: 5,
      showSymbol: C.n <= 50,
      lineStyle: { width: i ? 2.4 : 1.8, type: i ? 'solid' : 'dashed' },
      data: t.curve.map((r) => +r[key].toFixed(4)),
    })),
  });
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
      name: ['可行', '前沿', '选中'][i],
      type: 'scatter',
      symbolSize: [7, 9, 15][i],
      symbol: i === 2 ? 'diamond' : 'circle',
      data: g.map((t) => [t.loss[0], t.loss[1], t.id]),
    })),
  });
  ch.on('click', (p) => {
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
          '　<span class="blue">' +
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
      chart('curve'),
      '<select aria-label="曲线指标" id="field">' + opts(keys) + '</select>',
    ) +
    panel(
      '帕累托前沿',
      R.front.length + ' 个非支配方案 · 前两目标投影',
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
function frontier() {
  const t = R.trials[selected],
    keys = Object.keys(C.objectives),
    ids = [...R.front, ...R.trials.filter((x) => !R.front.includes(x.id)).map((x) => x.id)];
  el('view').innerHTML =
    '<div class="grid">' +
    panel(
      '目标空间',
      '距离越小越接近目标 · 全部 ' + keys.length + ' 维参与支配判断',
      chart('points', true),
    ) +
    panel(
      '方案 #' + selected,
      selected === R.best ? '综合距离最小的可行方案' : '综合距离 ' + fmt(t.score),
      table(
        ['变量', '基准', '候选倍率'],
        Object.entries(t.params).map(([k, v]) => [k, 1, v.toFixed(5)]),
      ) + '<div class="pad"><button id="replay" class="primary">固定参数复验</button></div>',
    ) +
    '</div>' +
    panel(
      '全部试验',
      '点击编号切换方案 · 不可行试验仅列入表格',
      table(
        ['编号', '状态', ...keys.map(label), '综合距离'],
        ids.map((i) => {
          const x = R.trials[i];
          return [
            '<button>#' + i + '</button>',
            R.front.includes(i) ? tag('前沿') : x.valid ? '可行' : x.violated.join(', '),
            ...keys.map((k) => fmt(x.metrics[k])),
            fmt(x.score),
          ];
        }),
        (i) => 'data-id="' + ids[i] + '" class="' + (selected === ids[i] ? 'selected' : '') + '"',
      ),
    );
  scatter('points');
  document.querySelectorAll('[data-id]').forEach(
    (row) =>
      (row.onclick = () => {
        selected = +row.dataset.id;
        render();
      }),
  );
  el('replay').disabled = !t.valid;
  el('replay').onclick = () =>
    submit({
      ...C,
      budget: 1,
      ranges: Object.fromEntries(Object.entries(t.params).map(([k, v]) => [k, [v, v]])),
    });
}
function sensitivity() {
  const keys = Object.keys(B.metrics);
  el('view').innerHTML =
    panel(
      '单参数敏感性',
      '固定推荐方案 #' + R.best + ' 的其余参数 · 条形表示上界结果减下界结果，按绝对值排序',
      chart('sensitivity', true),
      '<select id="metric">' + opts([...new Set([...Object.keys(C.objectives), ...keys])]) + '</select>',
    ) + '<div id="effects"></div>';
  function update() {
    const k = el('metric').value,
      rows = Object.entries(R.effects)
        .map(([name, [l, h]]) => [
          name,
          ...C.ranges[name],
          l.metrics[k],
          h.metrics[k],
          h.metrics[k] - l.metrics[k],
        ])
        .sort((a, b) => Math.abs(b[5]) - Math.abs(a[5]));
    const old = echarts.getInstanceByDom(el('sensitivity'));
    if (old) {
      charts = charts.filter((x) => x !== old);
      old.dispose();
    }
    plot('sensitivity', {
      grid: { top: 20, bottom: 35, left: 110, right: 55 },
      xAxis: axis,
      yAxis: { type: 'category', inverse: true, data: rows.map((x) => x[0]) },
      series: [
        {
          type: 'bar',
          barMaxWidth: 26,
          data: rows.map((x) => ({
            value: x[5],
            itemStyle: { color: x[5] > 0 ? '#6a83ac' : '#155af5' },
          })),
        },
      ],
    });
    el('effects').innerHTML = panel(
      '端点复算',
      label(k) + ' · 包含可能越界的端点',
      table(
        ['参数', '下界', '上界', '下界结果', '上界结果', '差值'],
        rows.map(([k, ...v]) => [k, ...v.map(fmt)]),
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
function checks() {
  el('view').innerHTML = Object.entries(R.checks)
    .map(([name, [a, b]]) =>
      panel(
        name === 'unseen' ? '未参与搜索的种子' : '未参与搜索的策略',
        '种子 ' +
          (C.seed + 10000) +
          ' – ' +
          (C.seed + 9999 + C.validation) +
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
}
function switchTo(i) {
  page = i;
  if (document.startViewTransition) document.startViewTransition(render);
  else render();
}
async function load(key) {
  const builtin = Object.hasOwn(names, key);
  R = await get('/' + (builtin ? 'runs' : 'local') + '/' + key + '.json');
  historyKey = key;
  C = R.config;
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
    '</p></div><div class="bar"><button id="export">导出报告</button><button id="edit" class="primary">配置实验</button></div></div>';
  document.body.classList.remove('editing');
  window.scrollTo(0, 0);
  el('history').value = key;
  if (C.projectId && C.budget > 1) localStorage.setItem('lab-result:' + C.projectId, key);
  describeResult();
  el('edit').textContent = C.game === 'workshop' ? '高级设置' : '配置实验';
  el('edit').onclick = () => edit();
  el('export').onclick = exportReport;
  render();
}
function exportReport() {
  modal(
    '导出实验报告',
    '<div class="bar"><button id="json">完整 JSON</button><button id="csv">曲线 CSV</button><button id="config">实验配置</button><button id="md">分析报告 Markdown</button></div>',
  );
  const file = 'BalanceLab-' + historyKey;
  el('json').onclick = () => save(R, file + '.json');
  el('config').onclick = () => save(C, file + '-config.json');
  el('csv').onclick = () =>
    save(
      [
        ['variant', ...Object.keys(A.curve[0])],
        ...[A, B].flatMap((t, i) =>
          t.curve.map((r) => [i ? 'candidate' : 'baseline', ...Object.values(r)]),
        ),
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
        '## 留出验证',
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
      await submit(d);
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
    title + ' · ' + (config.budget === 1 ? '复验' : '调参') + ' ' + data.key.slice(0, 4),
  );
  notice('正在计算 ' + title);
  const poll = async () => {
    const task = (await refresh())[data.key];
    if (task.status === 'failed') {
      notice(
        task.error.replace(
          '经典工坊观察时长与规则',
          '「游戏数据」中的观察时长和战斗规则，再运行整体检查',
        ),
      );
      return;
    }
    if (task.status === 'complete') {
      await complete(data.key);
      notice('已完成 ' + data.key);
      return;
    }
    notice('计算中 ' + task.done + ' / ' + task.total);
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
        Object.entries(tasks).map(([k, t]) => [
          k,
          t.status,
          t.total ? t.done + ' / ' + t.total : '已归档',
        ]),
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
function describeResult() {
  const box = el('summary');
  box.replaceChildren();
  if (C.game !== 'workshop') return;
  const model = C.model,
    params = B.params;
  const converted = workspace().scale(model, params);
  const check = R.checks.unseen;
  const heading = document.createElement('h2');
  heading.textContent = model.name + ' · ' + C.n + ' 关';
  box.append(heading);
  const text = document.createElement('p');
  text.textContent =
    '换一批种子复测，通关用时从 ' +
    fmt(check[0].metrics.clock) +
    ' 秒变为 ' +
    fmt(check[1].metrics.clock) +
    ' 秒，剩余金币从 ' +
    fmt(check[0].metrics.wallet) +
    ' 变为 ' +
    fmt(check[1].metrics.wallet) +
    '。';
  box.append(text);
  const changed = Object.keys(params).filter(
    (k) => Number(converted.economy[k]) !== Number(model.economy[k]),
  );
  const line = document.createElement('p');
  line.textContent = changed.length
    ? changed
        .map((k) => label(k) + ' ' + model.economy[k] + ' → ' + Number(converted.economy[k]))
        .join('　')
    : '本次保留原参数。';
  box.append(line);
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
  if (changed.length)
    add(
      '另存为调参副本',
      async () => {
        const next = structuredClone(converted);
        next.name = model.name + ' · 调参副本';
        const newId = await workspace().copyProject(next);
        localStorage.setItem('lab-result:' + newId, historyKey);
        returnToEditor();
        notice('已保存为新项目，原项目保留在「我的项目」');
      },
      true,
    );
  add('继续调参', () => guide({ model, id: C.projectId }, A.metrics));
  add('查看变慢的关卡', () => switchTo(3));
  if (C.projectId)
    add('打开原项目', async () => {
      await workspace().open(C.projectId);
      returnToEditor();
    });
  if (!check[1].valid) line.textContent += '　复测超出约束，请检查留出验证。';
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
  c.ranges = { rewardScale: [0.9, 1.15], costScale: [0.85, 1.1] };
  return c;
}
async function guide(source, metrics) {
  const c = await settings(source);
  const coins = metrics.wallet,
    time = metrics.clock;
  const demo = c.model.name === '冰霜试炼' && time === 5 && coins === 20;
  modal(
    '自动调参',
    '<h2 id="name"></h2><p id="base"></p><div class="guided"><label>希望多少秒通关<input id="targetTime" type="number" min="0.001" step="any"></label><label>通关时希望剩多少金币<input id="targetCoins" min="0" step="any" type="number"></label></div><p id="tip"></p><p>只调整通关奖励和升级价格。先试算 24 组，再换一批种子复测。原项目保持不变。</p><div id="advancedOptions" class="row"><button id="custom">自定义范围与算法</button><button class="primary" id="go">开始自动调参</button></div><p class="red" id="guideError"></p>',
  );
  el('name').textContent = source.model.name + ' · ' + c.n + ' 关';
  el('base').textContent = '当前用时 ' + fmt(time) + ' 秒，通关剩余 ' + fmt(coins) + ' 金币';
  el('targetTime').value = demo ? 4 : Math.max(0.001, +(time * 0.9).toFixed(3));
  el('targetCoins').value = demo ? 10 : +coins.toFixed(3);
  el('tip').textContent = demo
    ? '第一关给 10 金币，升级要 11 金币。试试让玩家能在第二关前升一次级。'
    : '先试试缩短约 10% 的时间，尽量保持结余不变。';
  for (const id of ['go', 'custom'])
    el(id).onclick = async () => {
      const t = el('targetTime').valueAsNumber,
        w = el('targetCoins').valueAsNumber;
      if (!(t > 0 && w >= 0)) {
        el('guideError').textContent = '请输入大于零的通关时间和非负的金币数';
        return;
      }
      c.objectives = { clock: [t, Math.max(0.001, time * 0.2)], wallet: [w, Math.max(1, coins * 0.5)] };
      if (id === 'custom') {
        $('dialog').close();
        edit(c);
        return;
      }
      el(id).disabled = true;
      try {
        await submit(c);
      } catch (e) {
        if ($('dialog').open) el('guideError').textContent = e.message;
        else notice(e.message);
      } finally {
        if (el(id)) el(id).disabled = false;
      }
    };
}
async function tuneCurrent() {
  const source = workspace().snapshot();
  if (!source) {
    notice('先选择一个项目，或点「体验自动调参」');
    return;
  }
  const c = await settings(source);
  c.ranges = { rewardScale: [1, 1] };
  c.budget = 1;
  c.objectives = { clock: [0, 1], wallet: [0, 1] };
  await submit(c, async (key) => {
    const base = await get('/local/' + key + '.json');
    await guide(source, base.baseline.metrics);
  });
}
function connectStudio() {
  const doc = studio.contentDocument;
  if (!workspace() || doc.getElementById('labTune')) return;
  const style = doc.createElement('style');
  style.textContent = `

 :root{--bg:white;--bg-input:white;--bg-subtle:#f5f8fc;--bg-hover:#eaf0f9;--line:#dfe5ed;--line-strong:#94a3b8;--ink:#101a2c;--ink-2:#344158;--muted:#586981;--accent:#1857e6;--accent-hover:#1449c0;--accent-ink:white;--accent-tint:#edf4ff;--font-sans:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;--font-display:var(--font-sans)}
 #connected .cg-wordmark::before{display:none}
 #connected .cg-wordmark{font-size:19px;letter-spacing:-.6px;gap:6px}
 #connected button.primary{background:var(--accent);border-color:var(--accent);border-radius:5px}
 #connected #labReport::before{content:"05"}
 #connected #cgEmpty h2{font-size:clamp(28px,3vw,40px);letter-spacing:-1px}
 #connected .cg-top .connected-nav{overflow-x:auto;min-width:0}
 #connected .cg-top .connected-nav button{flex-shrink:0}
 #connected .cg-top>*:not(.connected-nav):not(.cg-top-title){flex-shrink:0}
 @media(max-width:1150px){#connected .cg-top .connected-nav button::before{display:none}}
 @media(max-width:780px){#connected input,#connected textarea,#connected select{font-size:16px}}
 
 #connected #labTune::before{content:"04"}
 #connected #labTune,#connected #labDemo{color:#1857e6;font-weight:600}
 #connected .cg-top .connected-nav{gap:16px}
 #connected .cg-top .connected-nav button:hover,#connected .cg-quick-links button:hover{transform:scale(1.02)}
 #connected .cg-top .connected-nav button:active,#connected .cg-quick-links button:active{transform:scale(.98)}
 #connected .cg-top .connected-nav button,#connected .cg-quick-links button{transition:transform .15s,opacity .15s}
 @media(max-width:1050px){#connected .cg-top-title{display:none}}
 @media(max-width:780px){#connected .cg-top .connected-nav{gap:4px;overflow:auto}#connected .cg-top .connected-nav button::before{display:none}#connected .cg-top .connected-nav button,#connected .cg-quick-links button{min-height:44px}}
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
  const brand = doc.getElementById('cgHome');
  brand.textContent = 'BalanceLab';
  brand.prepend(el('brand').querySelector('svg').cloneNode(true));
  const intro = doc.querySelector('#cgEmpty h2');
  intro.innerHTML = '<span>检查游戏数值</span><span>试出更合适的方案</span>';
  doc.querySelector('.cg-entry-lead > p').textContent =
    '从已有项目继续，或导入你的游戏数据。第一次使用可以先试试下方的两关示例。';
  doc.getElementById('cgResultsTab').textContent = '解决方案';
  button(nav, 'labTune', '自动调参', () =>
    workspace().projectId() ? tuneCurrent() : doc.getElementById('labReport').click(),
  );
  button(nav, 'labReport', '方案对比', async () => {
    const id = workspace().projectId();
    const key = id && localStorage.getItem('lab-result:' + id);
    if (key && Object.hasOwn(await refresh(), key)) return load(key);
    modal(
      '方案对比',
      '<p id="hint"></p><div class="bar" id="advancedOptions"><button id="records">浏览实验记录</button><button class="primary" id="toTune"></button></div>',
    );
    el('hint').textContent = id
      ? '这个项目还没有调参记录。先运行一次，就能对照调整前后的结果。'
      : '打开已有项目查看它的调参记录，或用冰霜试炼体验完整流程。';
    el('records').onclick = async () => {
      $('dialog').close();
      await load(historyKey || 'robust');
    };
    el('toTune').textContent = id ? '用当前项目调参' : '体验自动调参';
    el('toTune').onclick = () => {
      $('dialog').close();
      doc.getElementById(id ? 'labTune' : 'labDemo').click();
    };
  });
  el('brand').onclick = () => {
    returnToEditor();
    brand.click();
  };
  for (const [i, entry] of [...nav.children].entries()) {
    const jump = button(el('sections'), 'section' + i, entry.textContent, () => {
      if (i === 4) return switchTo(0);
      if (i === 3)
        return C.game === 'workshop' ? guide({ model: C.model, id: C.projectId }, A.metrics) : edit();
      returnToEditor();
      entry.click();
    });
    jump.dataset.num = '0' + (i + 1);
    if (i === 4) jump.setAttribute('aria-current', 'page');
  }
  if (quick) {
    const demo = button(quick, 'labDemo', '体验自动调参 · 两关冰霜试炼', async () => {
      const { model } = await get('/configs/workshop.json');
      model.name = '冰霜试炼';
      model.upgrades[0].enabled = true;
      model.economy.costScale = '1.1';
      await workspace().copyProject(model);
      await tuneCurrent();
    });
    quick.querySelector('h3').after(demo);
    button(quick, 'labNative', '子午线 · 查看 40 关调参实验', () => load('robust'));
    button(quick, 'labSnake', '深渊游蛇 · 查看摄食实验', () => load('snake'));
  }
}
studio.addEventListener('load', connectStudio);
if (studio.contentDocument.readyState === 'complete') connectStudio();

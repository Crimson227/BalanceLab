(() => {
  /* ========================================================================
     1. HOME WORKSPACE: Left Command Column + Right Recent Projects
        (Moves static bar chart & legacy/tutorial examples out of the home)
     ======================================================================== */
  function rebuildHomeWorkspace() {
    const empty = document.getElementById('cgEmpty');
    const entry = empty?.querySelector('.cg-entry');
    const lead = entry?.querySelector('.cg-entry-lead');
    const index = entry?.querySelector('.cg-entry-index');
    const recent = document.getElementById('cgRecentProjects');
    if (!empty || !entry || !lead || !index || !recent) return;

    // Hide static decorative bar chart
    const figure = index.querySelector('.editorial-preview');
    if (figure) figure.hidden = true;

    // Move secondary/legacy examples into "文件 / 更多" dialog so nothing is lost
    const rulesHome = document.getElementById('cgRulesHome');
    const legacyDetails = Array.from(index.querySelectorAll(':scope > details'));
    const ruleExampleBtn = document.getElementById('cgRuleExample');
    if (rulesHome && !document.getElementById('cgMoreExamples')) {
      const box = document.createElement('details');
      box.id = 'cgMoreExamples';
      box.innerHTML = '<summary>更多内置示例与手算参考</summary><div class="cg-more-examples-body"></div>';
      const body = box.querySelector('.cg-more-examples-body');
      if (ruleExampleBtn) body.append(ruleExampleBtn);
      for (const d of legacyDetails) body.append(d);
      rulesHome.prepend(box);
    }

    // Build clean "快捷入口" inside left column (only 子午线 3.0 & 遗迹守卫)
    const meridianBtn = document.getElementById('cgOpenMeridian');
    const exampleBtn = document.getElementById('cgExample');
    if (!lead.querySelector('.cg-quick-links')) {
      const quick = document.createElement('details');
      quick.className = 'cg-quick-links';
      quick.innerHTML = '<summary>内置示例与调参实验</summary><h3>工坊示例</h3>';
      if (meridianBtn) {
        meridianBtn.textContent = '子午线 3.0 战报与远征';
        quick.append(meridianBtn);
      }
      if (exampleBtn) {
        exampleBtn.textContent = '《遗迹守卫》完整示例';
        quick.append(exampleBtn);
      }
      lead.append(quick);
    }

    // Order primary actions cleanly in left column
    const leadActions = lead.querySelector(':scope > .actions');
    const createBtn = document.getElementById('cgCreate');
    const continueBtn = document.getElementById('cgContinueProject');
    const folder = document.getElementById('cgFolderHome');
    const upload = document.getElementById('cgHomeImport');
    if (leadActions && createBtn && folder && upload) {
      lead.querySelector('p').textContent = '选择游戏目录，配置、数值表和战报有变化时自动复检。也可以导入文件或手动建模。';
      createBtn.classList.remove('primary');
      createBtn.textContent = '手动验算单场';
      folder.classList.add('primary');
      upload.textContent = '导入数值表、项目或战报';
      leadActions.prepend(continueBtn, folder, upload, createBtn);
    }

    // Replace cluttered right column with "我的项目" directly above the fold!
    index.replaceChildren(recent);
    index.classList.add('cg-home-projects-col');
  }

  /* ========================================================================
     2. DATA EDITOR SUB-TABS: 战斗与规则 / 关卡与经济 / 实测核对
     ======================================================================== */
  function setupDataSubtabs() {
    const dataView = document.getElementById('cgData');
    const form = document.getElementById('cgForm');
    if (!dataView || !form || document.getElementById('cgDataSubnav')) return;

    const h2 = dataView.querySelector(':scope > h2');
    const entryMode = document.getElementById('cgEntryMode');
    if (h2 && entryMode && !document.getElementById('cgDataHead')) {
      const head = document.createElement('div');
      head.id = 'cgDataHead';
      head.className = 'cg-page-head cg-data-head';
      h2.before(head);
      head.append(h2, entryMode);
    }

    const subnav = document.createElement('nav');
    subnav.id = 'cgDataSubnav';
    subnav.className = 'cg-subnav';
    subnav.setAttribute('aria-label', '数据分区');
    subnav.innerHTML =
      '<button type="button" data-subtab="combat" aria-pressed="true">战斗与规则</button>' +
      '<button type="button" data-subtab="economy" aria-pressed="false">关卡与经济</button>' +
      '<button type="button" data-subtab="verify" aria-pressed="false">实测核对</button>';

    const headEl = document.getElementById('cgDataHead');
    if (headEl) headEl.after(subnav);
    else if (entryMode) entryMode.after(subnav);
    else form.before(subnav);

    const density=document.createElement('button');
    density.type='button';
    density.id='cgDensity';
    density.textContent='紧凑排列';
    density.title='缩小表单间距，保留全部字段';
    subnav.append(density);
    function setDensity(compact){
      form.classList.toggle('cg-compact',compact);
      density.setAttribute('aria-pressed',String(compact));
    }
    setDensity(false);
    try {setDensity(localStorage.getItem('bl:compact')==='1');} catch {}
    density.onclick=()=>{
      setDensity(!form.classList.contains('cg-compact'));
      try {localStorage.setItem('bl:compact',form.classList.contains('cg-compact')?'1':'0');} catch {}
    };
    let counterpart=null;
    form.addEventListener('focusin',e=>{
      const match=/^cg-(player|enemy)-(.+)$/.exec(e.target.id);
      if(!match)return;
      const opposite=match[1]==='player'?'enemy':'player';
      counterpart=document.getElementById('cg-'+opposite+'-'+match[2])?.closest('label');
      counterpart?.classList.add('cg-counterpart');
    });
    form.addEventListener('focusout',()=>{
      counterpart?.classList.remove('cg-counterpart');
      counterpart=null;
    });
    let activeTab = 'combat';

    function classifyPanels() {
      density.hidden=activeTab==='verify';
      const single = dataView.classList.contains('cg-single-mode');
      const econBtn = subnav.querySelector('[data-subtab="economy"]');
      if (econBtn) econBtn.hidden = single;
      if (single && activeTab === 'economy') activeTab = 'combat';

      for (const btn of subnav.querySelectorAll('[data-subtab]')) {
        btn.setAttribute('aria-pressed', String(btn.dataset.subtab === activeTab));
      }

      const combatPanels = new Set([
        'cgActor-player', 'cgActor-enemy', 'cgMechanisms',
        'cgSingleSettings', 'cgProjectName'
      ]);
      const econPanels = new Set([
        'cgStageRules', 'cgUpgradeRules', 'cgEconomy', 'cgGoals'
      ]);

      // Toggle form children cleanly by sub-tab
      const sample = document.getElementById('cgSample');
      const evidence = document.getElementById('cgRuleEvidence');
      const calibration = document.getElementById('cgCalibration');
      const completion = document.getElementById('cgDataCompletion');
      const nameLabel = document.getElementById('cgName')?.closest('label');
      const lookup = document.getElementById('cgLookup') || form.querySelector('.cg-lookup');

      if (completion) {
        const hasMissing = /还缺\d+项/.test(completion.textContent || '');
        completion.style.display = (single || activeTab === 'verify' || !hasMissing) ? 'none' : '';
      }
      if (sample) sample.style.display = activeTab === 'combat' ? '' : 'none';
      if (evidence) evidence.style.display = activeTab === 'verify' ? '' : 'none';
      if (calibration) {
        calibration.style.display = activeTab === 'verify' ? '' : 'none';
        if (activeTab === 'verify') calibration.open = true;
      }
      if (nameLabel && nameLabel.parentElement === form) {
        nameLabel.style.display = activeTab === 'combat' ? '' : 'none';
      }
      if (lookup) lookup.style.display = activeTab === 'combat' ? '' : 'none';

      // Actors pair
      const actors = form.querySelector('.cg-actors-entry');
      if (actors) actors.style.display = activeTab === 'combat' ? '' : 'none';

      // Direct details inside #cgV2Editor and #cgFieldGroups
      const fieldGroups = document.getElementById('cgFieldGroups');
      const v2 = document.getElementById('cgV2Editor');
      const containers = [fieldGroups, v2].filter(Boolean);
      for (const box of containers) {
        for (const child of box.children) {
          if (child === v2 || child === actors || child === lookup) continue;
          const panel = child.dataset?.panel || child.id || '';
          const isLong = child.classList.contains('cg-longterm-fields') ||
            econPanels.has(panel) ||
            panel.startsWith('cgRule-growth-') ||
            panel === 'cgEconomy';
          const isCombat = combatPanels.has(panel) ||
            panel.startsWith('cgRule-') && !panel.startsWith('cgRule-growth-');
          if (activeTab === 'verify') {
            child.style.display = 'none';
          } else if (activeTab === 'economy') {
            child.style.display = isLong ? '' : 'none';
          } else {
            child.style.display = isLong ? 'none' : (isCombat || !panel ? '' : '');
          }
        }
      }

      const goals = document.getElementById('cgGoals');
      if (goals) goals.style.display = (!single && activeTab === 'economy') ? '' : 'none';

      const projectName = document.getElementById('cgProjectName');
      if (projectName) projectName.style.display = (single && activeTab === 'combat') ? '' : 'none';

      const singleSettings = document.getElementById('cgSingleSettings');
      if (singleSettings) singleSettings.style.display = activeTab === 'combat' ? '' : 'none';

      form.classList.toggle('cg-form-single-col', activeTab !== 'combat');
    }

    subnav.addEventListener('click', e => {
      const btn = e.target.closest('button[data-subtab]');
      if (!btn) return;
      if(activeTab===btn.dataset.subtab)return;
      activeTab = btn.dataset.subtab;
      classifyPanels();
      if(matchMedia('(prefers-reduced-motion: no-preference)').matches)
        form.animate([{opacity:.65},{opacity:1}],{duration:145,easing:'ease-out'});
    });

    // Auto-switch to the right sub-tab if validation/completion focuses a field in another tab
    function activateForElement(el) {
      if (!el || !dataView.contains(el)) return;
      if (el.closest('#cgCalibration, #cgRuleEvidence')) {
        if (activeTab !== 'verify') { activeTab = 'verify'; classifyPanels(); }
      } else if (el.closest('.cg-longterm-fields, [data-panel="cgStageRules"], [data-panel="cgUpgradeRules"], [data-panel="cgEconomy"], #cgGoals, [id^="cgRule-growth-"]')) {
        if (dataView.classList.contains('cg-single-mode') && typeof setEntryMode === 'function') setEntryMode('full');
        if (activeTab !== 'economy') { activeTab = 'economy'; classifyPanels(); }
      } else if (el.closest('#cgForm')) {
        if (activeTab !== 'combat') { activeTab = 'combat'; classifyPanels(); }
      }
    }
    window.__cgActivateDataTabFor = activateForElement;

    dataView.addEventListener('focusin', e => activateForElement(e.target));

    // Completion bar clicks jump directly to the corresponding sub-tab
    document.getElementById('cgDataCompletion')?.addEventListener('click', e => {
      const btn = e.target.closest('button[data-completion]');
      if (!btn) return;
      const target = btn.dataset.completion || '';
      activeTab = target.startsWith('cg-player') ? 'combat' : 'economy';
      classifyPanels();
    }, true);

    let syncing = false;
    const obs = new MutationObserver(() => {
      if (syncing) return;
      syncing = true;
      try {
        const invalid = form.querySelector('[aria-invalid="true"]');
        if (invalid) activateForElement(invalid);
        classifyPanels();
      } finally {
        syncing = false;
      }
    });
    obs.observe(dataView, { attributes: true, attributeFilter: ['class', 'hidden'] });
    const fg = document.getElementById('cgFieldGroups');
    if (fg) obs.observe(fg, { childList: true });
    classifyPanels();
  }

  /* ========================================================================
     3. SIMULATION LAUNCHPAD (#cgSimulation): Spec Strip + Inline Actions
     ======================================================================== */
  function enhanceSimulationLaunchpad() {
    const sim = document.getElementById('cgSimulation');
    const summary = document.getElementById('cgRunSummary');
    if (!sim || !summary) return;

    const runBtn = document.getElementById('cgRun');
    if (runBtn && runBtn.textContent === '帮我整体检查') {
      runBtn.textContent = '开始整体检查';
    }

    let grid = document.getElementById('cgSimSpecs');
    if (!grid) {
      grid = document.createElement('div');
      grid.id = 'cgSimSpecs';
      grid.className = 'cg-sim-specs';
      summary.after(grid);
    }

    const day=document.createElement('section');
    day.id='cgDay';
    day.hidden=true;
    grid.after(day);
    function displayDay(){
      day.hidden=true;
      if(!summary.dataset.schedule)return;
      const [mode,hours,minutes]=JSON.parse(summary.dataset.schedule);
      const duration=String(minutes).split('/').map(Number).reduce((a,b)=>a/b);
      const continuous=mode==='continuous';
      if(!continuous && (!Array.isArray(hours)||!hours.length))return;
      day.innerHTML='<h3>每日上线安排</h3><p></p><div class="day-track" aria-hidden="true"></div><div class="day-axis" aria-hidden="true"></div>';
      day.querySelector('p').textContent=continuous?'持续在线，直到通关或观察结束。':'每天 '+hours.join('、')+' 时上线，每次 '+minutes+' 分钟。';
      const track=day.querySelector('.day-track');
      for(const start of continuous?[0]:hours){
        const segment=document.createElement('i');
        segment.style.left=(100*start/24)+'%';
        segment.style.width=(continuous?100:100*duration/1440)+'%';
        segment.title=continuous?'持续在线':start+' 时上线，持续 '+minutes+' 分钟';
        track.append(segment);
      }
      for(let hour=0;hour<=24;hour+=3){
        const label=document.createElement('span');
        label.textContent=String(hour).padStart(2,'0')+':00';
        day.lastElementChild.append(label);
      }
      day.hidden=false;
    }
    let lastSummary = '';
    function syncSpecs() {
      const text = (summary.textContent || '').trim();
      if (text === lastSummary) return;
      lastSummary = text;
      if (!text) { grid.hidden = day.hidden = true; return; }
      displayDay();
      const sentences = text.split(/[。；]/).map(s => s.trim()).filter(Boolean);
      const firstParts = (sentences[0] || '').split('·').map(s => s.trim()).filter(Boolean);
      const items = [];
      if (firstParts[0]) items.push(['关卡规模', firstParts[0]]);
      if (firstParts[1]) items.push(['观察周期', firstParts[1].replace(/^观察/,'').replace(/小时0分$/,'小时')]);
      if (firstParts[2]) items.push(['试算编号', firstParts[2].replace('个编号',' 个')]);
      if (sentences[1]) {
        const schedule=summary.dataset.schedule && JSON.parse(summary.dataset.schedule);
        items.push(['回访节奏',schedule?.[0]==='visits'?('每天 '+schedule[1].length+' 次'):sentences[1]]);
      }
      if (sentences[2]) items.push(['体验目标', sentences.slice(2).join('；').replace(/^目标：/,'')]);
      if (!items.length) { grid.hidden = true; return; }
      grid.hidden = false;
      grid.replaceChildren(...items.map(([key,value])=>{
        const item=document.createElement('div');
        item.className='cg-sim-spec';
        item.innerHTML='<span></span><strong></strong>';
        item.firstChild.textContent=key;
        item.lastChild.textContent=value;
        return item;
      }));
    }
    syncSpecs();
    new MutationObserver(syncSpecs).observe(summary, { childList: true, characterData: true, subtree: true });

    let head = document.getElementById('cgSimHead');
    if (!head) {
      const h2 = sim.querySelector(':scope > h2');
      const actions = sim.querySelector(':scope > .actions');
      if (h2 && actions) {
        head = document.createElement('div');
        head.id = 'cgSimHead';
        head.className = 'cg-page-head';
        h2.before(head);
        const editBtn = document.getElementById('cgEditData');
        if (editBtn && runBtn) actions.insertBefore(editBtn, runBtn);
        head.append(h2, actions);
      }
    }

    let reordering = false;
    const simObserver = new MutationObserver(() => { if (!reordering) orderSimChildren(); });
    function orderSimChildren() {
      const headEl = document.getElementById('cgSimHead') || sim.querySelector(':scope > h2');
      const progress = document.getElementById('cgProgress');
      const notice = document.getElementById('cgScheduleNotice');
      const anchor = [headEl, notice, summary, grid, progress, day].filter(el => el && el.parentElement === sim);
      if (anchor.every((el, idx) => sim.children[idx] === el)) return;
      reordering = true;
      simObserver.disconnect();
      try {
        for (let i = anchor.length - 1; i >= 0; i--) sim.prepend(anchor[i]);
      } finally {
        reordering = false;
        simObserver.observe(sim, { childList: true });
      }
    }
    orderSimChildren();
    simObserver.observe(sim, { childList: true });
  }

  /* ========================================================================
     4. RESULTS PAGE (#cgResults): Top KPI Metric Strip + Inline Header CTA
     ======================================================================== */
  function enhanceResultsHeader() {
    const results = document.getElementById('cgResults');
    const title = document.getElementById('cgResultTitle');
    const what = document.getElementById('cgWhat');
    if (!results || !title || !what) return;

    if (!document.getElementById('cgResultBar')) {
      const bar = document.createElement('div');
      bar.id = 'cgResultBar';
      bar.className = 'cg-page-head';
      title.before(bar);
      bar.append(title);
      const btns = document.createElement('div');
      btns.className = 'actions';
      btns.innerHTML =
        '<button type="button" id="cgResEditBtn">修改数据</button>' +
        '<button type="button" id="cgResSearchBtn" class="primary">查找解决方案</button>';
      bar.append(btns);
      btns.querySelector('#cgResEditBtn').onclick = () => document.getElementById('cgDataTab')?.click();
      btns.querySelector('#cgResSearchBtn').onclick = () => document.getElementById('cgPrimary')?.click();
    }

    let kpis = document.getElementById('cgResultKpis');
    if (!kpis) {
      kpis = document.createElement('div');
      kpis.id = 'cgResultKpis';
      kpis.className = 'cg-kpi-strip';
      what.before(kpis);
    }

    function syncKpis() {
      const text = (what.textContent || '').trim();
      const gap = text.match(/最长未推进时间([^；。]+)/);
      if (!gap) {
        kpis.hidden=true;
        results.classList.remove('cg-has-kpis');
        return;
      }
      const record=JSON.parse(what.dataset.recordStats || 'null');
      const completed=text.match(/(\d+关全部完成)/);
      const partial=text.match(/(\d+\/\d+完成)/);
      const slowest=text.match(/最慢([^；。]+)/);
      const stop=text.match(/(停在第[^；。]+关)/);
      const cards=[
        ['推进进度',completed?.[1] || partial?.[1] || '已运行'],
        [stop?'停留关卡':'最慢通关',stop?.[1] || slowest?.[1] || '—'],
        ['最长未推进',gap[1]],
        ['失败 / 购买'+(record?' · 编号 '+record.seed:''),record?record.failures+' 场 / '+record.purchases+' 笔':'—']
      ];
      kpis.hidden=false;
      results.classList.toggle('cg-has-kpis',!text.startsWith('已算出'));
      kpis.replaceChildren(...cards.map(([key,value],index)=>{
        const item=document.createElement('div');
        item.className='cg-kpi'+(index===2?' cg-kpi-accent':'');
        item.innerHTML='<span></span><strong></strong>';
        item.firstChild.textContent=key;
        item.lastChild.textContent=value;
        return item;
      }));
    }
    syncKpis();
    new MutationObserver(syncKpis).observe(what,{childList:true,characterData:true,subtree:true,attributeFilter:['data-record-stats']});

  }

  /* ========================================================================
     5. SOLUTIONS PAGE (#cgSolutions): Collapsible Stability Drawer + Header CTA
     ======================================================================== */
  function enhanceSolutionsPage() {
    const sol = document.getElementById('cgSolutions');
    const stability = document.getElementById('cgStability');
    if (sol && !document.getElementById('cgSolBar')) {
      const h2 = sol.querySelector(':scope > h2');
      if (h2) {
        const bar = document.createElement('div');
        bar.id = 'cgSolBar';
        bar.className = 'cg-page-head';
        h2.before(bar);
        bar.append(h2);
        const btns = document.createElement('div');
        btns.className = 'actions';
        btns.innerHTML =
          '<button type="button" id="cgSolBackBtn">返回结果</button>' +
          '<button type="button" id="cgSolPrimaryBtn" class="primary">查找解决方案</button>';
        bar.append(btns);
        btns.querySelector('#cgSolBackBtn').onclick = () => document.getElementById('cgRunTab')?.click();
        btns.querySelector('#cgSolPrimaryBtn').onclick = () => document.getElementById('cgPrimary')?.click();
      }
    }

    // Wrap heavy optional stability verification into a clean collapsible drawer
    if (stability && !stability.closest('.cg-stability-drawer')) {
      const drawer = document.createElement('details');
      drawer.className = 'cg-stability-drawer';
      drawer.innerHTML = '<summary>扩大随机验证（30 / 100 / 300 次配对）</summary>';
      stability.before(drawer);
      drawer.append(stability);
    }
  }

  /* ========================================================================
     6. CONTEXTUAL BOTTOM DOCK: Hide when idle on results/solutions/sim/home
     ======================================================================== */
  function setupContextualActionBar() {
    const bar = document.getElementById('cgActionBar');
    const primary = document.getElementById('cgPrimary');
    const secondary = document.getElementById('cgSecondary');
    const state = document.getElementById('cgActionState');
    const solPrimary = () => document.getElementById('cgSolPrimaryBtn');
    const resSearch = () => document.getElementById('cgResSearchBtn');
    if (!bar || !primary) return;

    function syncBarVisibility() {
      const pText = (primary.textContent || '').trim();
      const sText = secondary && !secondary.hidden ? (secondary.textContent || '').trim() : '';
      const isBusy = pText.includes('停止');
      const isPreview = pText.includes('应用') || sText.includes('取消预览') || sText.includes('撤销');
      const isDirty = (state?.textContent || '').includes('未保存') || sText.includes('撤回');
      const inData = !document.getElementById('cgData')?.hidden;

      // Keep table confirmation accessible even when the project editor is hidden.
      const inIntake = document.getElementById('cgTableIntake')?.hidden === false;
      const dockVisible = inIntake || inData || isBusy || isPreview || isDirty;
      bar.classList.toggle('cg-dock-hidden', !dockVisible);

      // Sync inline header button labels with real primary state, and hide duplicates when bottom dock is active
      if (solPrimary()) {
        solPrimary().textContent = pText || '查找解决方案';
        solPrimary().disabled = primary.disabled;
        solPrimary().hidden = dockVisible;
      }
      if (resSearch() && !document.getElementById('cgResults')?.hidden) {
        resSearch().textContent = pText || '查找解决方案';
        resSearch().disabled = primary.disabled;
        resSearch().hidden = dockVisible;
      }
    }

    syncBarVisibility();
    const obs = new MutationObserver(syncBarVisibility);
    obs.observe(bar, { childList: true, subtree: true, attributes: true, characterData: true });
    for (const id of ['cgEmpty', 'cgData', 'cgSimulation', 'cgResults', 'cgSolutions', 'cgTableIntake']) {
      const el = document.getElementById(id);
      if (el) obs.observe(el, { attributes: true, attributeFilter: ['hidden'] });
    }
  }

  function initArchitecture() {
    const top = document.getElementById('cgTop');
    const rail = document.getElementById('cgRail');
    const nav = rail?.querySelector('.connected-nav') || document.querySelector('#connected .connected-nav');
    const titleBox = top?.querySelector('.cg-top-title');

    if (top && nav && !top.contains(nav)) {
      if (titleBox) titleBox.before(nav);
      else top.append(nav);
    }

    rebuildHomeWorkspace();
    setupDataSubtabs();
    enhanceSimulationLaunchpad();
    enhanceResultsHeader();
    enhanceSolutionsPage();
    setupContextualActionBar();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initArchitecture);
  } else {
    initArchitecture();
  }
})();

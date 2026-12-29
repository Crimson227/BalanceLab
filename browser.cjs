const { chromium } = require('playwright-core'),
  assert = require('node:assert/strict'),
  fs = require('node:fs');
(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const startup = await browser.newPage({ reducedMotion: 'no-preference' });
    const screen = startup.locator('[aria-label="正在启动数值工坊"]');
    await startup.goto('http://127.0.0.1:8765/', {waitUntil:'domcontentloaded'});
    await screen.waitFor({state:'visible',timeout:3000});
    await startup.keyboard.press('Escape');
    await screen.waitFor({state:'detached',timeout:3000});
    await startup.reload();
    assert.equal(await screen.count(), 0);
    await startup.setViewportSize({width:390,height:844});
    await startup.goto('about:blank');
    await startup.goto('http://127.0.0.1:8765/');
    await screen.waitFor({state:'detached',timeout:6000});
    await startup.frameLocator('#studio').locator('#cgFolderHome').waitFor({state:'visible',timeout:5000});
    await startup.close();
    const p = await browser.newPage({ viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce' });
    p.setDefaultTimeout(12000);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    const click = (s) => p.locator(s).click();
    const shot = async (name) => {
      await p.evaluate(() => document.fonts.ready);
      await p.screenshot({ path: 'docs/' + name + '.png', animations: 'disabled' });
    };
    await p.goto('http://127.0.0.1:8765/');
    assert.equal(await p.locator('[aria-label="正在启动数值工坊"]').count(), 0);
    const editor = p.frameLocator('#studio');
    const frameClick = (sel) => editor.locator(sel).click();
    await editor.locator('#labDemo').waitFor({ state: 'attached' });
    for (const width of [2048, 1366, 1024, 941, 940, 768, 390, 320]) {
      await p.setViewportSize({ width, height: 900 });
      const left = await editor.locator('.cg-entry-lead').boundingBox();
      const right = await editor.locator('.cg-home-projects-col').boundingBox();
      const demo = await editor.locator('#labDemo').boundingBox();
      assert.ok(demo && demo.x >= right.x && demo.x + demo.width <= width + 1);
      assert.ok(Math.abs(left.x + right.x + right.width - width) < 2, 'Centered at ' + width);
      if (width > 940) assert.ok(Math.abs(right.x - width/2) < 1, JSON.stringify({width,left,right}));
      else assert.ok(right.y >= left.y + left.height);
    }
    await p.setViewportSize({width:1440,height:960});
    await shot('home');
    async function inspect(pg, name, frame=true, anchor='', widths=[1280,780,390,320]){
      const original=pg.viewportSize(), doc=frame?pg.frameLocator('#studio'):pg;
      for (const width of widths) {
        await pg.setViewportSize({width,height:width===780?590:860});
        const root=doc.locator('body');
        if(anchor)await doc.locator(anchor).first().evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
        const info=await root.evaluate(async b=>{
          const d=b.ownerDocument,w=d.defaultView;
          await d.fonts.ready;
          await new Promise(r=>w.requestAnimationFrame(()=>w.requestAnimationFrame(r)));
          const scope=d.querySelector('dialog[open]')||b;
          const visible=e=>e.checkVisibility()&&e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0;
          const key=e=>e.id||e.className||e.textContent.trim().slice(0,12);
          const controls=[...scope.querySelectorAll('button,input:not([type=hidden]),select,textarea,summary')].filter(visible);
          let errors=[];
          for(const c of controls){
            const r=c.getBoundingClientRect();
            if(c.matches('button,summary') && (c.scrollWidth>c.clientWidth+3||c.scrollHeight>c.clientHeight+3))errors.push('clip '+key(c));
            if((r.x< -2||r.right>w.innerWidth+2)&&!c.closest('.table,.cg-table-scroll,table,nav'))errors.push('out '+key(c));
            if(c.id==='cgRerunSearch'){
              const gap=r.top-d.querySelector('#cgSearchBounds').getBoundingClientRect().bottom;
              if(gap<16)errors.push('search button gap '+gap);
            }
            if(c.closest('#cgIntakeActions') && c.getBoundingClientRect().bottom>w.innerHeight+1 && w.getComputedStyle(d.querySelector('#cgActionBar')).position==='fixed')errors.push('dock '+key(c));
            for(const other of controls){
              if(c===other)break;
              if(other.contains(c)||c.contains(other))continue;
              const o=other.getBoundingClientRect();
              const left=Math.max(0,r.left,o.left), right=Math.min(w.innerWidth,r.right,o.right);
              const top=Math.max(0,r.top,o.top), bottom=Math.min(w.innerHeight,r.bottom,o.bottom);
              if(right-left<=3 || bottom-top<=3)continue;
              // Ignore controls clipped by a scroll container or scrolled behind a fixed toolbar.
              const stack=d.elementsFromPoint((left+right)/2,(top+bottom)/2);
              if(stack.includes(c)&&stack.includes(other)){
                const layer=el=>{
                  for(let n=el;n;n=n.parentElement)
                    if(['fixed','sticky'].includes(w.getComputedStyle(n).position))return n;
                };
                if(layer(c)===layer(other))errors.push('overlap '+key(c)+'/'+key(other));
              }
            }
          }
          if(d.documentElement.scrollWidth>w.innerWidth+1)errors.push('page '+d.documentElement.scrollWidth);
          if(scope.tagName==='DIALOG'&&scope.scrollWidth>scope.clientWidth+2)errors.push('dialog');
          return [...new Set(errors)].slice(0,12);
        });
        if(info.length)errors.push([name,width,...info].join(' '));
        if([1280,390].includes(width))await pg.screenshot({path:'docs/check-'+name+'-'+width+'.png',animations:'disabled'});
      }
      await pg.setViewportSize(original);
    }

    await inspect(p,'home');
    await frameClick('#cgFiles'); await inspect(p,'files');
    await editor.locator('#cgFileDialog details').evaluateAll(es=>es.forEach(e=>e.open=true));
    await inspect(p,'fileExtras',true,'#cgOldCase'); await frameClick('#cgFileClose');
    await frameClick('#cgOpenMeridian'); await inspect(p,'meridian');
    await frameClick('#cgMeridianRun');
    await editor.locator('#cgMeridianResult').waitFor();
    await inspect(p,'expedition',true,'#cgMeridianResult'); await frameClick('#cgMeridianClose');

    await frameClick('#manualOpen');
    await shot('manual');
    await inspect(p,'manual',false);
    for(const [i,title] of ['自己的游戏','按目标调优','读懂报告','看懂示例'].entries()){
      await p.locator('#manual').getByText(title,{exact:true}).click();
      await inspect(p,'help'+i,false);
    }
    await click('#manual .primary');
    await click('#expand');
    await p.selectOption('#trialPicker', '107');
    assert.match(await p.innerText('#view'), /与推荐方案 #122 相比，最慢关耗时偏差更小/);
    await p.getByRole('button',{name:'参数影响分析',exact:true}).click();
    await p.selectOption('#metric','clock');
    assert.match(await p.innerText('#impact'), /第 40 关敌人生命.*通关时间增加 82.294 秒/);
    await click('#readGuide');
    await p.getByRole('button',{name:'按目标调优',exact:true}).click();
    assert.match(await p.innerText('#manual'), /2 秒和 3 秒都达标/);
    await click('#close');
    await click('#back');
    await p.setViewportSize({ width: 390, height: 844 });
    await shot('mobile-home');
    await p.setViewportSize({ width: 1440, height: 960 });
    // Capture a full project in an independent browser profile, without user data.
    const sample = await browser.newPage({ viewport:{width:1440,height:960}, reducedMotion:'reduce' });
    sample.setDefaultTimeout(15000);
    sample.on('pageerror', e=>errors.push(e.message));
    await sample.goto('http://127.0.0.1:8765/');
    const studio=sample.frameLocator('#studio');
    const press=sel=>studio.locator(sel).click();
    const capture=async name=>{
      await studio.locator('body').evaluate(async body=>{
        await body.ownerDocument.fonts.ready;
        body.ownerDocument.defaultView.scrollTo({top:0,behavior:'instant'});
      });
      await sample.mouse.move(1,1);
      await sample.screenshot({path:'docs/'+name+'.png',animations:'disabled'});
    };
    await studio.locator('#labDemo').waitFor();
    await press('#cgExample');
    await press('#cgRun');
    await studio.locator('#cgWalletChart svg').waitFor();
    await studio.locator('#cgProgressChart .cg-interval').waitFor();
    const record=studio.locator('#cgRunSelect');
    assert.match(await record.locator('option:checked').innerText(),/编号43/);
    await capture('results');
    await inspect(sample,'results');
    await inspect(sample,'diagnosis',true,'#cgShowEvidence');
    await studio.locator('#cgGapSummary details').evaluate(d=>d.open=true);
    await inspect(sample,'inlineTime',true,'#cgGapSummary');
    await studio.locator('#cgGapSummary details').evaluate(d=>d.open=false);
    for(const id of ['Evidence','Records','Battle']){
      const sel='#cgShow'+id;
      if(await studio.locator(sel).isVisible() && await studio.locator(sel).isEnabled()){
        await press(sel); await studio.locator('#cgDetailDialog').waitFor({timeout:5000});
        await inspect(sample,id);
        if(id==='Evidence'){
          assert(await studio.locator('#cgTimeRows table').isVisible());
          assert.equal(await studio.locator('#cgTimeRows details').count(),0);
        }else{
          await studio.locator('#cgDetailContent details').evaluateAll(es=>es.forEach(e=>e.open=true));
          await inspect(sample,id+'Extra',true,id==='Battle'?'#cgLogFilter':'#cgPurchaseRows');
          if(id==='Battle')await inspect(sample,'battleChecks',true,'#cgBattleChecks');
        }
        await press('#cgDetailBack');
      }else assert.fail('Missing results dialog '+id);
    }
    await record.selectOption({index:0});
    await press('#cgWorstRecord');
    assert.match(await record.locator('option:checked').innerText(),/编号43/);
    assert(await studio.locator('#cgWorstRecord').isHidden());
    await studio.locator('#cgProgressChart svg').click();
    assert(Number(await studio.locator('#cgProgressChart-point').inputValue())>0);
    await studio.locator('#cgProgressChart-point').press('Home');
    await press('#cgResultsTab');
    await studio.locator('#cgBreakdown .cg-time-key span').first().waitFor();
    assert.match(await studio.locator('.cg-time-key small').first().innerText(),/99[.]5%/);
    const figures=studio.locator('#cgSolutionOverview h3');
    assert.match(await figures.first().innerText(), /3 \/ 3 条路线通关/);
    assert.match(await figures.last().textContent(), /^6\s小时 57\s分 13\s秒$/);
    for(const title of await figures.all()){
      const style=await title.evaluate(e=>[getComputedStyle(e).fontFamily,getComputedStyle(e).fontVariantNumeric]);
      assert(!style[0].includes('Georgia'));
      assert.match(style[1],/lining-nums/);
      assert.match(style[1],/tabular-nums/);
    }
    await capture('repair');
    await inspect(sample,'repair');
    for(const sel of ['#cgSearchSettings','.cg-search-audit','.cg-stability-drawer']){
      const node=studio.locator(sel).first();
      if(await node.isVisible()){
        await node.evaluate(e=>e.open=true);
        await inspect(sample,sel.slice(1),true,sel==='#cgSearchSettings'?'#cgRerunSearch':sel);
        if(sel==='#cgSearchSettings'){
          await studio.locator('#cgSearchTemplates').evaluate(e=>e.open=true);
          await inspect(sample,'templates',true,'#cgTemplateSegments');
        }
        await node.evaluate(e=>e.open=false);
      }
    }
    assert.equal(await studio.locator('.cg-gap-window b').count(),2);
    for(const width of [320,390,768,1024]){
      await sample.setViewportSize({width,height:800});
      assert(await studio.locator('#cgSolutionOverview').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    }
    await sample.setViewportSize({width:1440,height:960});
    await press('#cgDataTab');
    for(const id of ['economy','verify','combat']){
      const sel='[data-subtab="'+id+'"]';
      if(await studio.locator(sel).isVisible()){
        await press(sel);await inspect(sample,id);
        await studio.locator('#cgData details:visible').evaluateAll(ds=>ds.forEach(d=>d.open=true));
        await inspect(sample,id+'More',true,'#cgData details[open]:visible');
        for (const panel of ['cgMechanisms','cgUpgradeRules','cgEconomy','cgGoals']) {
          const target='[data-panel="'+panel+'"] > summary';
          if (await studio.locator(target).isVisible()) await inspect(sample,panel,true,target);
        }
      }
    }
    await press('#cgDensity');
    await press('#cgCalculateSample');
    await studio.locator('#cgSampleOutput .bl-sheet svg').waitFor();
    await capture('editor');
    await inspect(sample,'compact');
    await press('#cgProjects');await inspect(sample,'projects');
    // Exercise populated layouts with disposable, long names.
    const project=studio.locator('#cgProjectList article').first();
    await project.waitFor();
    await studio.locator('#cgProjectList').evaluate(list=>{
      const row=list.querySelector('article');
      row.querySelector('h4').textContent='试算项目-'+ 'longfilename'.repeat(12);
      row.querySelector('p').textContent='模型-'+ 'x'.repeat(100)+'.xlsx';
      for(let i=0;i<3;i++)list.append(row.cloneNode(true));
    });
    for (const width of [320,390,768,1024,1440]) {
      await sample.setViewportSize({width,height:800});
      assert(await project.evaluate(e=>e.scrollWidth<=e.clientWidth+1),'project overflow at '+width);
    }
    await sample.close();
    const intake=await browser.newPage({reducedMotion:'reduce'});
    await intake.goto('http://127.0.0.1:8765/');
    const ed=intake.frameLocator('#studio');
    await ed.locator('#manualOpen').waitFor();
    await ed.locator('#cgImport').setInputFiles({name:'stats.csv',mimeType:'text/csv',buffer:Buffer.from('name,hp,atk\nHero,100,12\nEnemy,40,5')});
    await ed.locator('#cgTableIntake').waitFor({timeout:5000});
    await inspect(intake,'import');
    await inspect(intake,'importEnd',true,'#cgApplyTable');
    await ed.locator('#cgTableSource summary').click();
    await inspect(intake,'rawTable',true,'#cgTableRaw');
    await intake.close();
    // A separate project keeps actual repair searches from changing the editor fixture.
    const repairPage=await browser.newPage({reducedMotion:'reduce',viewport:{width:1366,height:860}});
    repairPage.setDefaultTimeout(10000);
    repairPage.on('pageerror',e=>errors.push(e.message));
    await repairPage.goto('http://127.0.0.1:8765/');
    const repairFrame=repairPage.frameLocator('#studio'), control=id=>repairFrame.locator('#'+id);
    await control('manualOpen').waitFor();
    await control('cgExample').click();
    await inspect(repairPage,'preflight');
    await control('cgRun').click();
    await repairFrame.locator('#cgWalletChart svg').waitFor();
    await control('cgResultsTab').click();
    await control('labReport').click();
    await repairPage.locator('#toTune').waitFor();
    await inspect(repairPage,'emptyReport',false);
    await repairPage.locator('#close').click();
    await control('labRepair').click();
    await repairFrame.locator('#cgSearchSettings>summary').click();
    await control('cgSearchRuns').fill('25');
    await control('cgRerunSearch').click();
    await control('cgSearchProgress').waitFor({state:'hidden',timeout:40000});
    await control('cgSearchSettings').evaluate(e=>e.open=false);
    await inspect(repairPage,'searched',true,'#cgSearchState');
    await repairFrame.locator('.cg-search-audit').evaluate(e=>e.open=true);
    await inspect(repairPage,'history',true,'#cgSearchAudit');
    await repairFrame.locator('.cg-stability-drawer').evaluate(e=>e.open=true);
    if(await control('cgRunStability').isEnabled()){
      await control('cgRunStability').click();
      await control('cgStabilityProgress').waitFor({state:'hidden',timeout:40000});
      await inspect(repairPage,'stabilityResult',true,'#cgStabilityOutput');
    }
    await repairPage.close();

    // Exercise the real worker and polling loop with an isolated origin-private folder.
    await editor.locator('#cgFolderHome').evaluate(async (button) => {
      const win = button.ownerDocument.defaultView;
      const root = await win.navigator.storage.getDirectory();
      const folder = await root.getDirectoryHandle('fixture', { create: true });
      win.showDirectoryPicker = async () => folder;
      const file = await folder.getFileHandle('battle.json', { create: true });
      const writer = await file.createWritable();
      await writer.write(JSON.stringify({
        player: { hp: 100, attack: 10, attackIntervalMs: 1000 },
        enemy: { hp: 30, atk: 5, attacksPerSecond: 1 },
      }));
      await writer.close();
    });
    await frameClick('#cgFolderHome');
    await shot('folder');
    await inspect(p,'folder',true);
    await frameClick('#cfChoose');
    await editor.locator('#cfList').filter({ hasText: '获胜 · 3 秒' }).waitFor();
    await frameClick('#cfClose');
    await editor.locator('#cfIndicator').evaluate(async (button) => {
      const root = await button.ownerDocument.defaultView.navigator.storage.getDirectory();
      const folder = await root.getDirectoryHandle('fixture');
      const file = await folder.getFileHandle('battle.json');
      const data = JSON.parse(await (await file.getFile()).text());
      data.player.attack = 100;
      const writer = await file.createWritable();
      await writer.write(JSON.stringify(data));
      await writer.close();
    });
    await editor.locator('#cfIndicator').filter({ hasText: '1 项变化' }).waitFor({ timeout: 20000 });
    await frameClick('#cfIndicator');
    await inspect(p,'folderDetail');
    await frameClick('#cfFilters [data-mode="diff"]');
    await editor.locator('#cfList').filter({ hasText: '缩短 2 秒' }).waitFor();
    await frameClick('#cfPause');
    await frameClick('#cfForget');
    await frameClick('#cfClose');
    await frameClick('#labDemo');
    await p.waitForSelector('#targetTime');
    assert.equal(await p.inputValue('#targetTime'), '4');
    await shot('guide');
    await inspect(p,'guide',false);
    await p.locator('#body details').evaluateAll(es=>es.forEach(e=>e.open=true));
    await inspect(p,'limits',false,'#peak');
    await click('#go');
    await editor.locator('#labOutput h2').waitFor();
    assert.match(await editor.locator('#labOutput').innerText(), /5 秒变为 4 秒/);
    assert.match(await editor.locator('#labOutput').innerText(), /组合后快了 1 秒/);
    await shot('solutions');
    await inspect(p,'solutions',true);

    await p.setViewportSize({ width: 390, height: 844 });
    await shot('mobile-solutions');
    assert(await editor.locator('#labModes').evaluate((e) => e.getBoundingClientRect().top >= 0));
    assert(
      await editor
        .locator('body')
        .evaluate((e) => e.scrollWidth <= e.ownerDocument.documentElement.clientWidth),
    );
    await p.setViewportSize({ width: 1440, height: 960 });
    await inspect(p,'solutionsEnd',true,'#labDetail');
    await frameClick('#labDetail');
    await p.waitForSelector('#summary h2');
    assert.match(await p.innerText('#summary'), /5 秒变为 4 秒/);
    await shot('compare');
    await inspect(p,'compare',false);
    assert.equal(await p.locator('#sections button').count(), 3);
    await p.getByText('继续调参', { exact: true }).click();
    await p.waitForSelector('#targetCoins');
    await click('#close');
    await p.getByText('另存为调参副本', { exact: true }).click();
    await editor.locator('#cgGameTitle').filter({ hasText: '调参副本' }).waitFor();
    await frameClick('#cgResultsTab');
    await frameClick('#labReport');
    await p.getByText('打开原项目', { exact: true }).click();
    await editor
      .locator('#cgGameTitle')
      .filter({ hasText: /^冰霜试炼$/ })
      .waitFor();
    await frameClick('#cgResultsTab');
    await frameClick('#labTune');
    await p.waitForSelector('#base');
    assert.match(await p.innerText('#base'), /当前用时 5 秒/);
    await click('#close');
    await frameClick('#cgRunTab');
    await frameClick('#labBatch');
    await inspect(p,'batchForm',false);
    await p.selectOption('#batchCount', '10');
    await click('#batchGo');
    await p.waitForSelector('#batchExport');
    assert.match(await p.innerText('dialog'), /10 \/ 10/);
    await shot('batch');
    await inspect(p,'batch',false);
    await click('#batchSolve');
    await frameClick('#labRepair');
    await editor.locator('#cgSearchState').waitFor();
    await frameClick('#cgHome');
    await editor.locator('#cgEmpty').waitFor();
    if (!(await editor.locator('.cg-quick-links').evaluate((details) => details.open))) {
      await frameClick('.cg-quick-links > summary');
    }
    await frameClick('#labNative');
    await p.waitForSelector('#points svg');
    await shot('overview');
    await inspect(p,'overview',false);
    await click('#tasks');await p.waitForSelector('#reload');await inspect(p,'tasks',false);await click('#close');
    const detail=await p.locator('#curveDetail').innerText();
    assert.match(detail,/第 28 关/);
    const [before,after,diff]=detail.match(/-?\d+\.\d+/g).map(Number);
    assert(Math.abs(after-before-diff)<1e-9);
    const scrub=p.locator('#curveIndex');
    const peak=await scrub.inputValue();
    await scrub.press('Home');
    await scrub.press('ArrowRight');
    assert.match(await p.locator('#curveDetail').innerText(),/第 2 关/);
    await scrub.press('End');
    if(await scrub.inputValue()===peak) await scrub.press('Home');
    await click('#curvePeak');
    assert.equal(await scrub.inputValue(),peak);
    for(const width of [1024,768,390,320]){
      await p.setViewportSize({width,height:844});
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
        document.querySelector('.curve-tools').scrollWidth<=document.querySelector('.curve-tools').clientWidth+1));
    }
    await p.setViewportSize({width:1440,height:960});
    await p.selectOption('#field', 'wallet');
    await p.selectOption('#field', 'rank');
    await p.evaluate(()=>{
      const input={curve:[{stage:1,seconds:1e12},{stage:2,seconds:1e-9}]};
      line('curve','seconds',input,input);
    });
    assert.match(await p.locator('#curveDetail').innerText(),/无变化/);
    await p.evaluate(()=>line('curve','seconds',{curve:[]},{curve:[]}));
    assert(await p.locator('#curveIndex').isHidden());
    assert.match(await p.locator('#curve').innerText(),/缺少/);
    await p.selectOption('#field','seconds');
    for (const [i, sel] of [
      '#replay',
      '#sensitivity svg',
      '#view table',
      '#view table',
      '#hv svg',
    ].entries()) {
      await click('nav button:nth-child(' + (i + 2) + ')');
      await p.waitForSelector('nav button:nth-child(' + (i + 2) + ').active');
      await p.waitForSelector(sel);
      await inspect(p,'report'+i,false);
      if (i === 0) {
        await shot('frontier');
        assert.match(await p.locator('.panel:has(#trialPicker)').innerText(),/第 28 关敌人生命/);
        const picker=p.locator('#trialPicker');
        const original=await picker.inputValue();
        await picker.selectOption({index:0});
        assert.equal(await p.locator('tr.selected').getAttribute('data-id'),await picker.inputValue());
        await picker.selectOption(original);
        await p.setViewportSize({width:320,height:800});
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        await p.setViewportSize({width:1440,height:960});
      }
      if (i === 1) {
        await p.selectOption('#metric', 'rank');
        await p.selectOption('#globalKey', 'wallet');
      }
      if (i === 3) await p.waitForSelector("h2:has-text('460 关全程复验')");
    }
    await p.selectOption('#history', 'snake');
    await p.waitForSelector('h1:has-text("深渊游蛇")');
    await p.setViewportSize({ width: 390, height: 844 });
    await shot('mobile');
    await inspect(p,'mobile',false);
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await click('#edit');
    await inspect(p,'advanced',false);
    await p.locator('#body details').evaluateAll(es=>es.forEach(e=>e.open=true));
    await inspect(p,'json',false,'#advanced');
    await p.setInputFiles('#file', 'source/connected-core/冰霜手算案例.json');
    await p.waitForFunction(() => document.querySelector('#f-n').value === '2');
    await p.fill('#f-budget', '0');
    await click('#run');
    await p.waitForSelector('#error:not(:empty)');
    await p.fill('#f-budget', '4');
    await click('#run');
    await p.waitForSelector('h1:has-text("两关冰霜升级例子")');
    await click('#export');
    await inspect(p,'export',false);
    const download = p.waitForEvent('download');
    await click('#json');
    const report = JSON.parse(fs.readFileSync(await (await download).path(), 'utf8'));
    assert.equal(report.trials.length, 4);
    assert.equal(report.baseline.metrics.clock, 5);
    await p.goto('http://127.0.0.1:8765/classic.html');
    assert(await p.evaluate(() => typeof XLSX === 'object'));
    // Exercise the same editor used by both desktop builds.
    await p.setViewportSize({width: 1366, height: 900});
    if (!(await p.locator('.cg-quick-links').evaluate(d=>d.open))) await click('.cg-quick-links > summary');
    await click('#cgExample');
    await click('#cgDataTab');
    await click('[data-entry-mode="battle"]');
    await inspect(p,'battleForm',false);
    await click('#cgCalculateSample');
    const sheet = p.locator('#cgSample .bl-sheet');
    await sheet.locator('header b').filter({hasText: '2秒'}).waitFor();
    assert.equal(await sheet.locator('svg g path').count(), 2);
    await click('#cgSampleOutput > details > summary');
    await p.locator('#cgSampleOutput .hit-hint').waitFor();
    await inspect(p,'hits',false,'#cgSampleOutput > details');
    await p.fill('#cg-enemy-hp', '150');
    await p.locator('#cgSample.cg-sample-stale').waitFor();
    await click('#cgCalculateSample');
    await sheet.locator('header b').filter({hasText: '7秒'}).waitFor();
    assert.equal(await p.locator('#cgSample.cg-sample-stale').count(), 0);
    for (const width of [1366, 940, 390, 320]) {
      await p.setViewportSize({width, height: 844});
      assert(await sheet.evaluate(e => e.scrollWidth <= e.clientWidth + 1), 'Readout overflow at ' + width);
      assert(await sheet.locator('svg').isVisible());
    }
    assert.deepEqual(errors, []);
    console.log('All views, mobile, import, validation, execution, export and Classic passed');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

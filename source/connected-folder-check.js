// Runs in a dedicated worker with the same engine and table reader as the editor.
const folderCheck = (() => {
  const C = ConnectedCore, T = ConnectedIntake;
  const show = n => Number(C.number(String(n)).toFixed(4)).toLocaleString('zh-CN');
  const result = (kind, summary, details = [], warning = false, open = true) =>
    ({kind, summary, details:details.slice(0,60), warning, open});
  const outcome = {win:'获胜',death:'战败',draw:'同归于尽',timeout:'超时'};
  const battleText = b => (outcome[b.outcome] || b.outcome) + ' · ' + show(b.time) +
    ' 秒 · 双方剩余生命 ' + show(b.playerHp) + ' / ' + show(b.enemyHp);

  const number=x=>C.number(String(x));
  function same(a,b) {
    if(a===b) return true;
    if(!a || !b || typeof a!=='object' || typeof b!=='object' || Array.isArray(a)!==Array.isArray(b)) return false;
    const keys=Object.keys(a);
    return keys.length===Object.keys(b).length && keys.every(k=>Object.hasOwn(b,k)&&same(a[k],b[k]));
  }
  function projectValues(game){
    const inputs={};
    function visit(x,path){
      if(x && typeof x==='object'){
        for(const [key,v] of Object.entries(x)) visit(v,path+'.'+key);
      }else if(x!=null && (typeof x==='boolean'||typeof x==='number'||typeof x==='string'))inputs[path]=String(x).slice(0,160);
    }
    for(const key of ['player','world','economy','upgrades','rules','ruleLibrary','types','mechanisms','goals','strategy','behavior','simulation'])
      if(game[key])visit(game[key],key);
    return inputs;
  }
  function campaign(data,stageOverrides=null) {
    const project = data.format === 'idle-workshop-project-1' ? data.content : data;
    if (!project || data.draft?.dirty || data.formDraft?.dirty)
      return result('工坊草稿','含未确认的编辑，请在工坊核对后再试算',[],true);
    const game = project.game || project;
    C.compile(game);
    const saved = [...(project.baseRuns || []), ...(project.candidateRuns || [])];
    for(const r of saved){
      if(!C.verifyLedger(r)) throw Error('已存结果的收支不一致');
      C.assertResultTrace(r);
    }
    const seeds=game.simulation.seeds, scope=C.rules.coverage(game);
    const info=scope.missing.map(x=>'未覆盖 · '+x.name+' · '+x.detail);
    if(saved.length) info.push('已核对 '+saved.length+' 份已存结果的账本与时间线');
    const goals=Object.values(game.goals).some(x=>x!=null);
    let passed=0, battles=0, wins=0, spent=0, worst=null, highest=Infinity;
    const times=[],stops=new Map(),stageMeans=[];
    const reasons={funding_blocked:'金币不足且无法继续积累',policy_blocked:'购买策略无法继续',structural_block:'强化到顶仍无法获胜',budget_exhausted:'观察时间用尽'};
    for(const seed of seeds){
      const r=C.run(game,seed,{stageOverrides});
      const complete=r.status==='completed';
      for(const stage of r.stages){
        if(stage.passedAt==null)break;
        const i=stage.stage-1;
        const total=stageMeans[i]??={sum:0,n:0};
        total.sum+=number(stage.noProgressSeconds);total.n++;
      }
      if(!complete)info.push('编号 '+seed+' · 第 '+(r.highest+1)+' 关 · '+(reasons[r.status]||'未完成'));
      if(complete) times.push(number(r.completionSeconds));
      highest=Math.min(highest,r.highest);
      battles+=r.battles.length;
      wins+=r.battles.filter(b=>b.outcome==='win').length;
      spent+=number(r.spent);
      const gap=r.longestGap;
      if(gap && (!worst || number(gap.seconds)>number(worst.seconds))) worst=gap;
      if(r.firstBlock)stops.set(r.firstBlock.stage,(stops.get(r.firstBlock.stage)||0)+1);
      const failed=Object.keys(r.goals).filter(k=>r.goals[k]===false)
        .map(k=>({completion:'通关时间',wait:'最长等待',visits:'回访推进'}[k]||k));
      if(complete && !failed.length && scope.complete) passed++;
      info.push('编号 '+seed+' · '+(complete?'通关 '+show(r.completionSeconds)+' 秒':'通过 '+r.highest+' 关')+
        (failed.length?' · 未达目标（'+failed.join('、')+'）':'')+' · 支出 '+show(r.spent)+' 金币');
    }
    const n=seeds.length, cleared=times.length;
    const mean=cleared?times.reduce((a,b)=>a+b,0)/cleared:null;
    const rate=battles?100*wins/battles:null;
    const metrics={'通关组数':cleared+' / '+n,'平均通关耗时':cleared?show(mean)+' 秒':'无通关样本',
      '战斗胜率':rate==null?'无战斗':show(rate)+'%','平均支出':show(spent/n)+' 金币',
      '最长停滞':worst?'第 '+worst.stage+' 关 · '+show(worst.seconds)+' 秒'+(worst.censored?'（截至观察结束）':''):'无',
      '首次失败关':stops.size?[...stops].sort((a,b)=>a[0]-b[0]).map(([k,v])=>k+' 关 × '+v).join('、'):'无'};
    if(goals && scope.complete) metrics['达标组数']=passed+' / '+n;
    const title=n===1?highest+' / '+game.world.stageCount+' 关 · '+(cleared?'通关 '+show(mean)+' 秒':'尚未通关'):
      '通关 '+cleared+' / '+n+' 组'+(cleared?' · 通关组平均 '+show(mean)+' 秒':'');
    const verdict=!scope.complete?' · 仅检查已建模部分':!goals?'':n===1?(passed?' · 达标':' · 未达目标'):' · 达标 '+passed+' / '+n+' 组';
    info.unshift('已复算 '+n+' / '+n+' 个编号 · 共 '+battles+' 场战斗，胜 '+wins+' 场 · 平均用时只计通关组');
    return {...result(saved.length?'工坊结果':'游戏配置',title+verdict,info,passed<n || !scope.complete),
      stageTimes:stageMeans.map(x=>x.n===n?Number((x.sum/n).toFixed(4)):null),
      metrics,inputs:projectValues(game),series:[...seeds].sort((a,b)=>a-b).join(','),scope:'试算覆盖 '+n+' / '+n+' 组 · '+scope.label};
  }

  function report(data) {
    const audit = load('./子午线.cjs').audit(data);
    const notes = audit.discrepancies.map(x=>x.label+' · 实测 '+x.actual+'，复算 '+x.expected);
    if (!audit.completeHistory) notes.unshift('只核对文件中留存的战斗');
    if (audit.legacyFights) notes.unshift(audit.legacyFights+' 场旧版战斗未逐击核对');
    if (audit.floating.length) notes.unshift(audit.floating.length+' 场有浮点残血');
    return {...result('子午线 3.0 战报',audit.battles+' 场 · '+audit.turns+' 击 · '+audit.differenceCount+' 处差异',notes,notes.length>0),
      scope:'战斗覆盖 '+audit.battles+' / '+(audit.battles+audit.legacyFights)+' 场',
      metrics:{'已核对战斗':String(audit.battles),'逐击数':String(audit.turns),'差异数':String(audit.differenceCount)}};
  }
  function replay(data) {
    const actual = C.multi.run(data.input,data.cutoffSeconds ?? undefined).exact;
    const diff = Object.keys(actual.battle).filter(k=>actual.battle[k]!==data.executed.battle[k]);
    const details = diff.map(k=>k+' · 记录 '+data.executed.battle[k]+'，复算 '+actual.battle[k]);
    if (!same(actual.steps,data.executed.steps)) details.push('逐击记录与复算不同');
    return {...result('逐击回放',battleText(actual.battle),details,!!details.length,false),
      scope:'已核对 '+actual.steps.length+' 个事件时刻',metrics:{'战斗用时':show(actual.battle.time)+' 秒','差异项':String(details.length)}};
  }

  // The remaster stores strict JSON literals in Rules.js. Never evaluate game code.
  function meridian(source) {
    const m = source.match(/^\s*const\s+setup\s*=\s*(\{[^\r\n]*\})\s*;/m);
    if (!m && source.includes('setup.enemies') && source.includes('STAGE_COUNT')) throw Error('未能读取完整的关卡配置');
    if (!m || !m[1].includes('"enemies"')) return null;
    const rows = JSON.parse(m[1]).enemies;
    if (!Array.isArray(rows) || !rows.length) throw Error('关卡列表为空或格式不支持');
    const chunks = [...source.matchAll(/^\s*setup\.enemies\.push\(\s*\.\.\.(\[[^\r\n]*\])\s*\);/gm)];
    if ((source.match(/setup\.enemies\.push/g)||[]).length!==chunks.length)
      throw Error('扩展关卡不是可直接读取的 JSON，无法完整检查');
    for (const c of chunks) for (const row of JSON.parse(c[1])) rows.push(row);
    return stages(rows, '子午线 · 关卡配置', true);
  }
  const clean=k=>String(k??'').trim().toLowerCase().replace(/[\s_()（）./-]/g,'');
  const roleKey=k=>clean(k).replace(/^(enemy|monster|敌人|怪物|敌方)/,'');
  const stageNames={
    stage:['stage','level','stageid','关卡','关号','关卡编号','关卡id'],hp:['hp','生命','血量','生命值','maxhp','最大生命','生命上限'],
    attack:['attack','atk','攻击','攻击力','物理伤害','hitdamage'],armor:['armor','护甲','防御','防御力'],
    penetration:['penetration','flatpen','穿透','固定穿透'],interval:['interval','attackinterval','攻击间隔','出手间隔'],
    intervalMs:['attackintervalms','intervalms','攻击间隔毫秒','攻击间隔ms','出手间隔毫秒'],
    intervalSeconds:['attackintervalseconds','intervalseconds','攻击间隔秒','攻击间隔s'],
    frequency:['frequency','攻速','攻击速度','攻击频率'],aps:['attackspersecond','aps','攻速次秒','攻击频率次秒','每秒攻击次数'],
    reward:['reward','firstreward','奖励','首通奖励','金币奖励'],idle:['idle','挂机收益','被动收益'],
    limitMs:['limitms','timeoutms','时限毫秒','战斗时限毫秒']
  };
  const stageAlias=new Map(Object.entries(stageNames).flatMap(([name,labels])=>labels.map(label=>[label,name])));
  const safeLabel=/^(id|name|名称|名字|描述|备注|comment|note|description|label|version|版本|projectid|project|项目|项目编号|stageid|chapter|章节)$/i;
  const limitedNames=keys=>[...new Set(keys)].slice(0,16).join('、');
  const coverage=(recognized,total,used)=>({recognized,total,used});
  function stages(rows,kind,strict=false,extra=[],fields=null) {
    const issues=[],jumps=[],unused=[...extra];
    let previous=null,max=null;
    const checked=['hp','attack','interval','intervalMs','intervalSeconds','frequency','aps','reward','idle','armor','penetration','limitMs'];
    const positive=new Set(['hp','interval','intervalMs','intervalSeconds','frequency','aps','limitMs']);
    const keys=fields||[...new Set(rows.flatMap(r=>Object.keys(r)))];
    const known=keys.filter(k=>k==='stage'||checked.includes(k));
    if(strict) unused.push(...keys.filter(k=>!known.includes(k)));
    for(const [i,row] of rows.entries()){
      const n=Number(row.stage),hp=Number(row.hp);
      if(!['number','string'].includes(typeof row.stage)|| !Number.isSafeInteger(n) || n<1 ||
         (previous && n!==previous.n+1) || (strict && i===0 && n!==1))
        issues.push('第 '+(i+1)+' 行关号无效或不连续 · '+row.stage);
      for(const k of checked){
        if(!Object.hasOwn(row,k) && !(k==='hp'||strict && ['attack','interval','reward','idle'].includes(k))) continue;
        const raw=row[k],v=typeof raw==='number'||typeof raw==='string'?Number(raw):NaN;
        if(!String(raw).trim() || !Number.isFinite(v) || v<0 || (!v && positive.has(k)))
          issues.push('第 '+n+' 关 · '+k+' 数值无效（'+raw+'）');
      }
      if(previous?.hp>0 && hp>0 && Number.isFinite(hp/previous.hp)) jumps.push({n,ratio:hp/previous.hp});
      if(Number.isFinite(hp)&&hp>0&&(!max||hp>max.hp))max={n,hp};
      previous={n,hp};
    }
    jumps.sort((a,b)=>b.ratio-a.ratio);
    const lines=['检查关号、生命和已识别列的数值范围，倍率仅供观察。'];
    if(unused.length)lines.push('未检查列 · '+limitedNames(unused));
    for(const j of jumps.slice(0,3))lines.push('第 '+j.n+' 关生命为上一关的 '+show(j.ratio)+' 倍');
    if(max)lines.push('生命最高 · 第 '+max.n+' 关，'+show(max.hp));
    const unknown=unused.filter(x=>!safeLabel.test(clean(x)));
    const row=result(kind,rows.length+' 关 · '+issues.length+' 处异常'+(unused.length?' · '+unused.length+' 列未检查':''),
      issues.concat(lines),!!(issues.length||unknown.length),false);
    row.coverage=coverage(known.length,known.length+unused.length,known.length);
    row.unit='列';
    row.inputs=Object.fromEntries(rows.slice(0,1000).flatMap(r=>known.filter(k=>k!=='stage' && r[k]!=null).map(k=>['第 '+r.stage+' 关 / '+k,String(r[k]).slice(0,64)])));
    row.metrics={'关卡数':String(rows.length),'异常数':String(issues.length),'生命峰值':max?show(max.hp)+'（第 '+max.n+' 关）':'无'};
    if(!strict)row.parts=[{rows,coverage:row.coverage,invalid:!!issues.length,unknown}];
    return row;
  }
  function stageTable(sheet) {
    if(!Array.isArray(sheet.rows[0]) || sheet.rows.length<2) return null;
    const headers=Array.from(sheet.rows[0],x=>stageAlias.get(roleKey(x)));
    if(!headers.includes('stage')||!headers.includes('hp'))return null;
    const known=headers.filter(Boolean);
    if(new Set(known).size!==known.length) return {...result('关卡表','多列对应同一属性，无法确定取值',[],true,false),parts:[{invalid:true}]};
    const rows=sheet.rows.slice(1).map(row=>Object.fromEntries(headers.flatMap((k,i)=>k?[[k,row[i]]]:[])));
    const unknown=sheet.rows[0].filter((k,i)=>k && !headers[i]);
    return stages(rows,'关卡表',false,unknown,known);
  }

  // Only carry recognized numeric inputs and field names between files. Never copy unrelated values.
  function attributes(sheet,base,fileName){
    const list=T.targets(base),targets=new Map(list.map(t=>[t.id,t]));
    const items=T.entries([sheet]);
    const hint=[sheet.name,fileName.replace(/\.[^.]+$/,'')].find(n=>/^(玩家|角色|主角|player|hero|enemy|monster|敌人|怪物|敌方|升级|强化|upgrades?)(?:[_. -]?(?:stats?|config|属性|数据|配置|表))?$/i.test(n));
    for(const item of items){
      if(hint && (!item.owner || item.owner===sheet.name || /^(stats?|属性|基础属性)$/i.test(item.owner))) item.owner=hint;
      if(hint && /upgrade|强化|升级/i.test(hint) && !/upgrade|强化|升级/i.test(item.owner))item.owner=hint+' / '+item.owner;
      item.owner=item.owner.replace(/^主角/,'角色').replace(/^敌方/,'敌人');
    }
    const mappings=T.suggestAll(items,list),notes=[],inputs=[],unmatched=[],unknown=[];
    const identity={};
    for(const item of items){
      const k=clean(item.name);
      if(/^(projectid|项目编号|version|版本)$/.test(k) && item.value!=null)
        identity[/version|版本/.test(k)?'version':'projectId']=String(item.value).trim().slice(0,120);
    }
    let count=0;
    for(const [i,m] of mappings.entries()){
      const item=items[i],name=(item.owner?item.owner+' / ':'')+item.name;
      if(!m.target){
        unmatched.push(name);
        if(!safeLabel.test(clean(item.name)))unknown.push(name);
        continue;
      }
      count++;
      const target=targets.get(m.target);
      m.unit=T.inferUnit(item,target);
      try{
        const v=T.convert(item,target,m.unit);
        if(notes.length<36)notes.push(target.label+' · '+v.text);
        inputs.push({target:m.target,value:v.value});
      }catch{ /* T.inspect includes the source row and reason. */ }
    }
    const issues=T.inspect(list,mappings,items);
    if(!count && !issues.length && !hint && !unknown.some(k=>/dodge|invincib|evasion|闪避|无敌|免疫|shield|护盾/i.test(k)))return null;
    if(sheet.formulas?.length)notes.unshift('使用 '+sheet.formulas.length+' 个公式单元格的缓存值，请先在表格软件中重新计算并保存。');
    if(unmatched.length)notes.unshift('未匹配 · '+limitedNames(unmatched));
    const matched=count+' / '+items.length+' 项匹配';
    const part={identity,inputs,coverage:coverage(count,items.length,0),unknown,invalid:!!issues.length};
    const out=issues.length?result('数值表',matched+' · '+issues.length+' 处待确认',
      issues.map(x=>items[x.index].source+' · '+items[x.index].name+' · '+x.message).concat(notes),true):
      preview([part],base,false,notes);
    out.parts=[part];out.coverage??=part.coverage;
    return out;
  }
  const isPlayer=x=>x.target.startsWith('player.');
  const isEnemy=x=>x.target.startsWith('world.enemy.');
  const hasGrowth=x=>!isPlayer(x)&&!isEnemy(x)&&!x.target.startsWith('rules.');
  // The editor represents a linear series. Offer a copy only if every row is exactly reproducible.
  function editorModel(game,overrides){
    if(!overrides)return game;
    const g=structuredClone(game),q=C.rules.q;
    for(const k of [...Object.keys(overrides[0].enemy),'reward']){
      if(k==='reward' && overrides[0].reward==null)continue;
      const values=overrides.map(r=>q(k==='reward'?r.reward:r.enemy[k]));
      const step=(values[1]||values[0]).sub(values[0]);
      if(step.cmp(q(0))<0 || values.some((v,i)=>!v.eq(values[0].add(step.mul(q(i))))))return null;
      if(k==='reward'){
        g.world.rewardBase=values[0].toString();g.world.rewardStep=step.toString();
      }else if(!step.eq(q(0)))g.world.steps[k]=step.toString();
    }
    try{C.compile(g);return g;}catch{return null;}
  }
  function preview(parts,base,linked,notes=[]){
    const inputs=parts.flatMap(p=>p.inputs||[]),maps=parts.filter(p=>p.rows);
    const label=linked?'关联检测':'数值表';
    const cov=coverage(0,0,0);
    for(const p of parts)if(p.coverage){
      cov.total+=p.coverage.total;cov.recognized+=p.coverage.recognized;
    }
    const fail=(message,more=[])=>({...result(label,message,[...more,...notes],true,!linked),coverage:cov});
    for(const key of ['projectId','version']){
      const ids=new Set(parts.map(p=>p.identity?.[key]).filter(Boolean));
      if(ids.size>1)return fail((key==='version'?'版本':'项目编号')+'冲突，未自动合并');
    }
    if(parts.some(p=>p.invalid))return fail('来源有错误，暂停合并');
    if(maps.length>1)return fail('存在多份关卡表，请按版本分目录');
    const unknown=parts.flatMap(p=>p.unknown||[]);
    if(unknown.length)return fail('存在未支持的字段，暂不判定胜负',['未参与计算 · '+limitedNames(unknown)]);
    const list=T.targets(base),targets=new Map(list.map(t=>[t.id,t]));
    const mappings=inputs.map(x=>({target:x.target,unit:({percent:'ratio',frequency:'perSecond',seconds:'seconds',minutes:'minutes',hours:'hours'})[targets.get(x.target)?.kind]||'number'}));
    const items=inputs.map(x=>({value:x.value,unit:'',name:'',owner:''}));
    // Values are already normalized. Use neutral names for conversion instead of labels carrying % or time units.
    const conflicts=T.inspect(list,mappings,items);
    if(conflicts.length) return fail('字段冲突，未自动合并',conflicts.map(x=>targets.get(inputs[x.index].target).label+' · '+x.message));
    let g;
    try{g=T.apply(base,list,mappings,items).game;}catch(e){return fail(e.message);}
    const rows=maps[0]?.rows;
    const growth=!!rows || inputs.some(hasGrowth);
    const missing=[];
    let overrides=null;
    if(rows){
      if(rows[0].stage!=1 || rows.length>1000) return fail('推关试算需要从第 1 关开始，最多 1000 关');
      if(g.world.stageCount!=null && g.world.stageCount!==rows.length)return fail('关卡数量与配置不一致');
      if(inputs.some(x=>x.target.startsWith('world.steps.')))return fail('同时提供关卡表和每关增量，请只保留一种');
      g.world.stageCount=rows.length;
      if(rows.some(r=>r.interval!=null || r.frequency!=null))return fail('关卡攻速缺少单位，请使用 intervalMs 或 attacksPerSecond');
      if(rows.some(r=>r.idle!=null || r.limitMs!=null))return fail('逐关收入或时限仅支持静态检查，未计入推关');
      if(rows.some(r=>r.reward!=null) && (g.world.rewardBase!=null||g.world.rewardStep!=null))return fail('关卡表和经济表重复指定奖励');
      if(rows.some(r=>[r.intervalMs,r.intervalSeconds,r.aps].filter(x=>x!=null).length>1))return fail('同一关存在多种攻速来源');
      for(const x of inputs.filter(isEnemy)){
        const k=x.target.split('.').pop().replace('physicalPair','physicalMin');
        const spec=C.multi.FIELDS.find(f=>f[0]===k);
        if(spec && (number(x.value)<spec[2] || number(x.value)>spec[3]))return fail('敌人模板 '+spec[1]+' 超出范围');
      }
      if(rows.some(r=>r.armor!=null||r.penetration!=null))g.mechanisms.armor=true;
      overrides=rows.map(r=>{
        const enemy={hp:String(r.hp)};
        if(r.attack!=null)enemy.physicalMin=enemy.physicalMax=String(r.attack);
        if(r.armor!=null)enemy.armor=String(r.armor);
        if(r.penetration!=null)enemy.flatPen=String(r.penetration);
        if(r.intervalMs!=null)enemy.frequency=C.fraction('1000',String(r.intervalMs));
        if(r.intervalSeconds!=null)enemy.frequency=C.fraction('1',String(r.intervalSeconds));
        if(r.aps!=null)enemy.frequency=String(r.aps);
        return {stage:Number(r.stage),enemy,reward:r.reward==null?null:String(r.reward)};
      });
      const replaced=Object.keys(overrides[0].enemy).filter(k=>g.world.enemy[k]!=null);
      if(replaced.length)notes.unshift('逐关列优先于敌人模板 · '+replaced.join('、'));
      Object.assign(g.world.enemy,overrides[0].enemy);
    }
    for(const [actor,side] of [[g.player,'角色'],[g.world.enemy,'敌人']]){
      for(const [k,name,min,max] of C.multi.enabledFields(g)){
        if(actor[k]==null){
          if(['hp','frequency','physicalMin','physicalMax'].includes(k))missing.push(side+name);
          continue;
        }
        const value=number(actor[k]);
        if(value<min||value>max)return fail(side+name+' 超出范围 '+min+'–'+max);
      }
      if(actor.physicalMin!=null && actor.physicalMax!=null && number(actor.physicalMin)>number(actor.physicalMax))return fail(side+'最小物伤高于最大物伤');
      if(actor.critChance!=null && number(actor.critChance)>0 && actor.critBonus==null)missing.push(side+'暴击加成');
    }
    if(g.world.stageCount!=null && g.world.stageCount<1)return fail('总关数必须大于 0');
    if(missing.length) return {...fail(cov.recognized+' / '+cov.total+' 项匹配 · 缺少单场参数',['缺少 '+missing.join('、')]),incomplete:true};
    for(const actor of [g.player,g.world.enemy])for(const k of Object.keys(actor))actor[k]??='0';
    g.name='目录关联试算';
    g.world.stageCount??=1;
    g.world.rewardBase??='0';g.world.rewardStep??='0';
    for(const k of Object.keys(g.world.steps)) g.world.steps[k]??='0';
    g.economy.initialCoins??='0';g.economy.incomePerSecond??='0';
    if(!inputs.some(x=>x.target.startsWith('behavior.')))g.behavior.mode='continuous';
    g.simulation.seeds=[42];
    const assumptions=['按工坊默认规则估算 · 编号 42 · 攻击力按固定物伤，未填可选战斗属性按 0，时限 '+g.rules.battleTimeoutSeconds+' 秒'];
    if(growth)assumptions.push('未提供的收入和奖励按 0，默认持续在线、换关 1 秒，按工坊顺序购买强化。');
    for(const u of g.upgrades.filter(u=>u.enabled)){
      if(u.increment==null||u.costBase==null||u.maxLevel==null)return fail(u.name+'强化缺少增量、首次费用或等级上限');
      if(u.costStep==null){u.costStep='0';assumptions.push(u.name+'强化按固定价格估算');}
    }
    try{
      let out;
      if(growth){
        out=campaign(g,overrides);
        out.kind=linked?'关联推关估算':'推关估算';
        out.scope='按已识别数据估算';
      }else{
        const b=C.multi.run({format:'multi-exact-battle-v2',game:g,player:g.player,enemy:g.world.enemy,seed:42,
          rules:{armorK:g.rules.armorK,timeoutSeconds:g.rules.battleTimeoutSeconds}}).exact.battle;
        out=result(linked?'关联单场估算':'单场估算',battleText(b),[],b.outcome!=='win');
        out.metrics={'战斗结果':outcome[b.outcome]||b.outcome,'战斗用时':show(b.time)+' 秒','角色余血':show(b.playerHp),'敌人余血':show(b.enemyHp)};
      }
      out.details=[...assumptions,...out.details,...notes].slice(0,60);
      cov.used=cov.recognized;
      if(rows){
        const overridden=inputs.filter(x=>isEnemy(x)&&Object.hasOwn(overrides[0].enemy,x.target.split('.').pop().replace('physicalPair','physicalMin')));
        cov.used-=overridden.length;
        if(overridden.length)out.overridden=overridden.map(x=>targets.get(x.target).label);
      }
      out.coverage=cov;
      out.inputs=Object.fromEntries(inputs.map(x=>[targets.get(x.target).label,x.value]));
      if(linked){
        out.open=false;
        out.model=editorModel(g,overrides);
        if(!out.model)out.details.unshift('本次按逐关原值计算。编辑器无法无损表示这条曲线，因此仅提供检测结果。');
      }
      return out;
    }catch(e){return fail('配置无法试算 · '+e.message);}
  }

  function combine(matches,base,names=[]){
    const parts=matches.flatMap(x=>x.parts||[]);
    const inputs=parts.flatMap(p=>p.inputs||[]);
    if(parts.length<2 || !inputs.some(isPlayer) || !(inputs.some(isEnemy)||parts.some(p=>p.rows)))return null;
    const out=preview(parts,base,true);
    out.sources=names;
    if(out.metrics){
      for(const part of parts.filter(p=>p.rows))for(const r of part.rows)for(const [k,v] of Object.entries(r))
        if(k!=='stage')out.inputs['第 '+r.stage+' 关 / '+k]=String(v).slice(0,64);
    }
    return out;
  }
  async function check({file,base,sheets,readerURL,links}){
    if(links)return combine(links,base,links.map(x=>x.path));
    if(readerURL) importScripts(readerURL);
    if(!sheets && /\.(csv|tsv|xlsx?)$/i.test(file.name)) sheets=(await T.readFile(file,self.XLSX)).sheets;
    if(/^rules\.js$/i.test(file.name))return meridian(await file.text());
    let nested=false,identity={};
    if(!sheets){
      const {data}=await T.readFile(file,null);
      if(/^idle-(connected-(game-v[12]|workbench-(results|project)-v1)|workshop-project-1)$/.test(data?.format))return campaign(data);
      if(data?.format==='meridian-expedition-record-v1')return report(data);
      if(data?.input?.format==='multi-exact-battle-v2' && data.executed?.battle)return replay(data);
      if(data?.format==='idle-connected-result-v1'){
        C.assertResultTrace(data);
        if(!C.verifyLedger(data)) throw Error('收支不一致');
        return result('试算记录','已核对账本与时间线 · '+data.highest+' 关',[],false,false);
      }
      if(!data||typeof data!=='object'||!Object.keys(data).length)return null;
      const sections=[],rest={};
      if(!Array.isArray(data)){
        for(const [k,v] of Object.entries(data))if(/^(projectid|项目编号|version|版本)$/.test(clean(k)) && ['string','number'].includes(typeof v))
          identity[/version|版本/.test(clean(k))?'version':'projectId']=String(v).trim().slice(0,120);
      }
      if(Array.isArray(data) && /^(upgrades?|强化|升级)(表)?[.]/i.test(file.name) && data.length && data.every(u=>u && !Array.isArray(u) && (u.id||u.name||u.field||u.type))){
        const rows=[['对象','属性','数值','单位']];
        for(const u of data)for(const [field,v]of Object.entries(u))if(!['id','name','field','type'].includes(field))rows.push(['升级 / '+(u.id||u.name||u.field||u.type),field,v,'']);
        sections.push({name:'升级',rows});
      }
      if(!Array.isArray(data)){
        for(const [key,value] of Object.entries(data)){
          if(['stages','levels','enemies','关卡'].includes(key) && Array.isArray(value) && value.length && value.every(x=>x&&typeof x==='object')){
            const sheet=T.fromJSON(value)[0];
            if(stageTable(sheet)){sections.push({...sheet,name:key});continue;}
          }
          if(['upgrades','强化','升级'].includes(key)&&Array.isArray(value)&&value.length){
            const rows=[['对象','属性','数值','单位']];
            for(const [i,u] of value.entries()){
              if(!u||typeof u!=='object'){rows.push(['升级',key,u,'']);continue;}
              const id=u.id||u.name||u.type||u.field||i;
              for(const [field,v] of Object.entries(u))if(!['id','name','field','type'].includes(field))rows.push(['升级 / '+id,field,v,'']);
            }
            sections.push({name:key,rows});continue;
          }
          if(key!=='__proto__')rest[key]=value;
        }
      }
      if(sections.length){
        nested=true;
        sheets=[...sections,...(Object.keys(rest).length?T.fromJSON(rest):[])];
      }else sheets=T.fromJSON(data);
    }
    const matches=[];
    for(const [index,sheet] of sheets.entries()){
      if(sheet.rows?.length<2)continue;
      try{
        const row=stageTable(sheet)||attributes(sheet,base,file.name);
        for(const p of row?.parts||[]) p.identity={...identity,...p.identity};
        if(row)matches.push({...row,index,sheet:sheet.name});
      }catch(e){matches.push({...result('数值表',e.message,[],true),parts:[{invalid:true}],index,sheet:sheet.name});}
    }
    if(!matches.length)return null;
    if(matches.length===1 && (nested||sheets.length===1))return matches[0];
    const linked=combine(matches,base,matches.map(x=>x.sheet));
    if(linked){
      linked.parts=matches.flatMap(x=>x.parts||[]);
      return linked;
    }
    const summary=matches.map(x=>x.sheet+' · '+x.summary);
    const warnings=matches.filter(x=>x.warning);
    const out=result(nested?'组合配置':'多工作表',matches.length+' / '+sheets.length+' 张匹配'+(warnings.length?' · '+warnings.length+' 张需关注':''),
      summary.concat(matches.flatMap(x=>x.details.map(note=>x.sheet+' · '+note))),!!warnings.length,!nested&&matches.some(x=>x.open));
    out.parts=matches.flatMap(x=>x.parts||[]);
    out.coverage=matches.reduce((a,x)=>{
      if(x.coverage)for(const k of Object.keys(a))a[k]+=x.coverage[k];
      return a;
    },coverage(0,0,0));
    return out;
  }
  return check;
})();
self.onmessage=async ({data})=>{
  try{self.postMessage({row:await folderCheck(data)});}
  catch(e){self.postMessage({error:String(e.message||e).slice(0,260)});}
};

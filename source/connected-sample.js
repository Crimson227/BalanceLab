let sampleWorking=false,sampleFingerprint='',sampleResult=null,sampleStatusText='';
const sampleSection=make('section','cgSample','<div class="cg-section-heading"><h3>单场战斗测算</h3><button type="button" id="cgCalculateSample">开始测算</button></div><p id="cgSampleState" role="status">按当前双方属性与规则即时验算。</p><div id="cgSampleOutput" aria-live="polite"></div>');sampleSection.className='cg-battle-sample';by('cgData').querySelector('h2').after(sampleSection);
const completionSection=make('nav','cgDataCompletion');completionSection.setAttribute('aria-label','填写进度');completionSection.className='cg-data-completion';sampleSection.before(completionSection);
function refreshCompletion(){if(!formReady||workspaceView!=='data')return;const groups=[['角色和敌人',['cgActor-player','cgActor-enemy'],'cg-player-hp'],['关卡和升级',['cgStageRules','cgUpgradeRules'],'cg-stageCount'],['奖励和回访',[],'cg-income']];completionSection.innerHTML=groups.map(([name,panels,focus])=>{const inputs=panels.length?panels.flatMap(panel=>Array.from(by('cgForm').querySelectorAll('[data-panel="'+panel+'"] input:not([type=checkbox]),[data-panel="'+panel+'"] select[id$="-rank"]'))):['cg-rewardBase','cg-rewardStep','cg-initialCoins','cg-income','cg-session','cg-cap','cg-hours'].map(by).filter(Boolean),missing=inputs.filter(e=>!e.disabled&&e.value.trim()==='').length;return '<button type="button" data-completion="'+focus+'"><span>'+name+'</span><strong>'+(missing?'还缺'+missing+'项':'已填写，可检查')+'</strong></button>';}).join('');}
completionSection.onclick=e=>{const b=e.target.closest('[data-completion]');if(b)revealField(b.dataset.completion);};
function effectiveSampleK(g,value=g.rules.armorK){return g.mechanisms.armor&&ConnectedCore.rules.defense(g)==='armor_k'?value:'1';}
function sampleInput(){
 if(!ConnectedV2.is(game)&&!by('cgV2Editor'))throw Error('这份旧配置保留原结算，请先使用原战斗过程，或明确转换为五通道规则');if(!formReady)drawForm(!game);
 validateFormFields('combat');assertIntakeReady('combat');const g=ConnectedV2.draft();ConnectedRules.read(g,'combat');ConnectedCore.multi.validateGame(g);const issues=ConnectedCore.scope.issues(g).filter(x=>x.affects.includes('combat'));if(issues.length){const error=Error(ConnectedCore.scope.message(issues));error.fieldId='cgRule-missing';throw error;}
 // 算例只需战斗数据，升级费用和奖励可以稍后补齐。
 const checked=copy(g);checked.upgrades=[];checked.world={...checked.world,stageCount:1,rewardBase:'0',rewardStep:'0'};if(checked.ruleLibrary)checked.ruleLibrary.growth={upgrades:{},reward:{id:'linear'}};ConnectedCore.rules.validate(checked);
 const timeout=by('cg-timeout').value,armorK=effectiveSampleK(g,by('cg-armorK').value),seedRaw=by('cg-seeds').value.split(',')[0].trim(),seed=Number(seedRaw);if(!seedRaw||!Number.isInteger(seed)||seed<0||seed>4294967295)invalidField('cg-seeds','请填写0至4294967295之间的整数作为试算编号');ConnectedCore.rules.bounded(timeout,1,120,'每场战斗时限');ConnectedCore.rules.bounded(armorK,1,10000,'护甲换算尺度');
 return {format:'multi-exact-battle-v2',game:{types:g.types,mechanisms:g.mechanisms,...(g.ruleLibrary?{ruleLibrary:g.ruleLibrary}:{})},seed,player:g.player,enemy:g.world.enemy,rules:{armorK,timeoutSeconds:timeout}};
}
function battleSampleKey(input){
 const C=ConnectedCore,context={...input.game,rules:{armorK:input.rules.armorK},player:input.player,world:{enemy:input.enemy},upgrades:[]},r=C.rules.config(context)||C.rules.initial(context);
 const normalize=value=>Array.isArray(value)?value.map(normalize):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).filter(k=>k!=='name').sort().map(k=>[k,normalize(value[k])])):typeof value==='number'||typeof value==='string'?(()=>{try{return C.rules.q(value).toString();}catch{return value;}})():value;
 const actor=side=>Object.fromEntries(Object.entries(C.multi.actor(input[side],input.game,side==='player'?'角色':'敌人')).map(([k,v])=>[k,v.toString()]));
 const rules=Object.fromEntries(['damage','shield','recovery','dot','states','reactions','triggers','attackOrder','criticalOrder','rounding','modules','lifecycle'].map(k=>[k,r[k]]));rules.defense=input.game.mechanisms.armor?r.defense.id:'off';rules.critical=input.game.mechanisms.critical?r.critical:null;
 return fingerprint(normalize({types:input.game.types,mechanisms:input.game.mechanisms,player:actor('player'),enemy:actor('enemy'),seed:Number(input.seed),timeout:C.rules.q(input.rules.timeoutSeconds).toString(),armorK:C.rules.q(input.rules.armorK).toString(),rules}));
}
function currentSampleInput(){if(formReady&&by('cgV2Editor'))return sampleInput();if(!ConnectedV2.is(game))throw Error('还没有当前战斗数据');return {format:'multi-exact-battle-v2',game:{types:game.types,mechanisms:game.mechanisms,...(game.ruleLibrary?{ruleLibrary:game.ruleLibrary}:{})},seed:game.simulation.seeds[0],player:game.player,enemy:game.world.enemy,rules:{armorK:effectiveSampleK(game),timeoutSeconds:game.rules.battleTimeoutSeconds}};}
function staleSample(){if(!sampleResult)return;const stale=sampleOutdated();sampleSection.classList.toggle('cg-sample-stale',stale);by('cgSampleState').textContent=stale?'战斗数据已改，下面是上次算例。请重新计算再核对。':sampleStatusText;}
function renderSample(input,result){by('cgCalculateSample').textContent='重新测算';const steps=result.steps,step=steps.find(s=>s.attacks.some(a=>a.side===0))||steps.find(s=>s.attacks.length),attacks=step?.attacks.filter(a=>a.side===0),hit=attacks?.[0]||step?.attacks[0];if(!hit){by('cgSampleOutput').innerHTML=battleConclusion(input,result)+'<p>本场没有直接伤害事件，可检查状态、行动与战斗时限。</p>';bindBattlePlot(input,result);sampleStatusText='本场使用编号'+input.seed+'，按填写的当前属性计算。';by('cgSampleState').textContent=sampleStatusText;return;}
 const sum=key=>ConnectedCore.multi.TYPES.reduce((n,t)=>ConnectedCore.offset(n,ConnectedCore.scaled(hit.channels[t]?.[key]||'0','-1')),'0'),g={...input.game,rules:input.rules};
 const mech=input.game.mechanisms,rule=ConnectedCore.rules.config(g),labels=[['本笔原始伤害',sum('raw')]];if(mech.bonuses)labels.push(['增强后',ConnectedCore.fraction(sum('boosted'),hit.criticalMultiplier)]);if(mech.armor&&hit.afterArmorBeforeCritical!==undefined){
  const enhancedTotal=ConnectedCore.fraction(sum('boosted'),hit.criticalMultiplier);
  const reduction=ConnectedCore.offset(ConnectedCore.fraction(hit.channels.physical.boosted,hit.criticalMultiplier),hit.afterArmorBeforeCritical);
  const defended=ConnectedCore.offset(enhancedTotal,reduction);
  labels.push(['物理防御后',defended]);
  if(mech.critical)labels.push(['暴击判断后',ConnectedCore.scaled(defended,hit.criticalMultiplier)]);
 }else{
  if(mech.critical)labels.push(['暴击判断后',sum('boosted')]);
  if(mech.armor){const physical=hit.channels.physical.boosted,defended=ConnectedCore.scaled(physical,hit.armorFactor);labels.push(['物理防御后',ConnectedCore.offset(sum('boosted'),ConnectedCore.offset(physical,defended))]);}
 }
 if(mech.resistance)labels.push(['各类抗性后',sum('mitigated')]);if(mech.block)labels.push(['格挡后',hit.rounding?.before||hit.attempted]);if(hit.rounding)labels.push(['取整后',hit.attempted]);if(hit.shieldAbsorbed||rule?.shield&&(num(rule.shield.player)>0||num(rule.shield.enemy)>0))labels.push(['护盾吸收',hit.shieldAbsorbed||'0']);labels.push(['实际扣血',hit.actualHpLost]);
 by('cgSampleState').textContent=(hit.side===0?'角色造成的这笔伤害':'角色出手前已倒下，展示敌人第一笔伤害')+'：第'+f(step.time)+'秒，编号'+input.seed+'。'+(hit.critical?'这次暴击。':'这次未暴击。')+(hit.blocked?'对方触发格挡。':'')+(attacks?.length>1?'同一时刻有'+attacks.length+'笔角色伤害，下列展示第一笔。':'');
 const hitSummary=by('cgSampleState').textContent;
 sampleStatusText='';by('cgSampleState').textContent='';
 by('cgSampleOutput').innerHTML=battleConclusion(input,result)+'<details><summary>核对第一笔伤害</summary><p class="hit-hint">'+escape(hitSummary)+'</p><ol class="cg-damage-chain">'+labels.map(([name,value])=>'<li><span>'+name+'</span><strong>'+f(value)+'</strong></li>').join('')+'</ol><div class="actions"><button type="button" data-sample-setting="cg-player-physicalMin">修改角色伤害</button><button type="button" data-sample-setting="cg-enemy-hp">修改敌人属性</button><button type="button" data-sample-rules>查看结算规则</button><button type="button" id="cgExportSample">导出这笔算例</button></div><details><summary>查看各类伤害和精确值</summary><p>'+escape(ConnectedCore.rules.describe(g))+'。实际顺序：基础伤害 → 增强 → 按所选顺序计算暴击与物理防御 → 抗性 → 格挡 → 取整 → 护盾 → 扣血。</p><p>本笔尝试伤害 '+f(hit.attempted)+'，实际扣血最多等于目标当时剩余生命；回血、吸血和命中后的效果随后结算。</p><div class="cg-table-scroll" tabindex="0"><table><thead><tr><th>类型</th><th>基础</th><th>增强与暴击（未计防御）</th><th>防御、暴击与抗性结算后</th><th>格挡与取整后</th><th>实际扣血</th></tr></thead><tbody>'+ConnectedCore.multi.TYPES.filter(t=>input.game.types[t]).map(t=>'<tr><th>'+escape(ConnectedCore.multi.NAMES[t])+'</th>'+['raw','boosted','mitigated','final','actualHpLost'].map(k=>'<td>'+escape(hit.channels[t][k])+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></details></details>';
 bindBattlePlot(input,result);
 by('cgExportSample').onclick=()=>download('当前战斗算例.json',{format:'idle-workshop-battle-sample-1',calculationRevision:ConnectedCore.CALCULATION_REVISION,input,result});
}
async function calculateSingleBattle(){if(sampleWorking||busy)return;sampleWorking=true;lock(true);by('cgCalculateSample').disabled=true;by('cgSampleState').textContent='正在按当前规则计算整场战斗…';try{clearFieldErrors();const input=sampleInput(),result=await callWorker({type:'singleBattle',input});sampleFingerprint=battleSampleKey(input);sampleResult={input,result,scope:'singleBattle'};renderSample(input,result);staleSample();window.labAudio?.play('done');sampleSection.scrollIntoView({block:'start',behavior:'instant'});await persistProject();}catch(error){window.labAudio?.play('warning');clearSample();by('cgSampleState').textContent=error.message;showFieldError(error);}finally{sampleWorking=false;lock(false);by('cgCalculateSample').disabled=false;}}
by('cgCalculateSample').onclick=calculateSingleBattle;
sampleSection.onclick=e=>{const b=e.target.closest('button');if(b?.dataset.sampleSetting){show('data');const firstType=ConnectedCore.multi.TYPES.find(t=>by('cg-player-'+(t==='physical'?'physicalMin':t))),fallback='cg-player-'+(firstType==='physical'?'physicalMin':firstType||'hp'),id=by(b.dataset.sampleSetting)?b.dataset.sampleSetting:fallback;revealField(id);}else if(b?.hasAttribute('data-sample-rules')){show('data');if(by('cgRule-damage-id'))revealField('cgRule-damage-id');else{const summary=by('cgV2Editor')?.querySelector('[data-panel="cgMechanisms"] summary');if(summary){summary.parentElement.open=true;summary.scrollIntoView({block:'center'});summary.focus();}}}};
const showBeforeSample=show;show=function(view,options){showBeforeSample(view,options);if(['data','simulation'].includes(view)){(view==='data'?by('cgForm'):by('cgSimulation')).prepend(sampleSection);if(view==='simulation'&&game&&!formReady)drawForm(false);}if(view==='data'){refreshCompletion();syncEntryLayout();}};
const drawBeforeSample=drawForm;drawForm=function(...args){const value=drawBeforeSample(...args);staleSample();refreshCompletion();return value;};
by('cgForm').addEventListener('input',()=>{staleSample();refreshCompletion();});by('cgForm').addEventListener('change',()=>{staleSample();refreshCompletion();});by('cgForm').addEventListener('click',e=>{if(e.target.closest('button'))queueMicrotask(refreshCompletion);});
function sampleOutdated(){try{return battleSampleKey(currentSampleInput())!==sampleFingerprint;}catch{return true;}}
const projectBeforeSample=project;project=function(includeResults=false){return {...projectBeforeSample(includeResults),...(sampleResult?{battleSample:{...copy(sampleResult),stale:sampleOutdated(),version:'battle-sample-1.0.0'}}:{})};};
function clearSample(){by('cgCalculateSample').textContent='开始测算';sampleResult=null;sampleFingerprint='';sampleStatusText='';by('cgSampleOutput').textContent='';by('cgSampleState').textContent='按当前双方属性与规则即时验算。';sampleSection.classList.remove('cg-sample-stale');}
const resetBeforeSample=resetWorkspace;resetWorkspace=function(...args){clearSample();return resetBeforeSample(...args);};
const installBeforeSample=install;install=function(...args){clearSample();return installBeforeSample(...args);};
let checkedConflict='',pendingConflictRun=false;
const scheduleNotice=make('section','cgScheduleNotice','<h3>目标与上线安排有冲突</h3><p id="cgScheduleMeaning"></p><div class="actions"><button type="button" id="cgScheduleEdit">修改上线安排或目标</button><button type="button" id="cgScheduleRun">仍检查实际节奏</button></div>');scheduleNotice.hidden=true;scheduleNotice.className='cg-schedule-notice';by('cgGoals').after(scheduleNotice);
function showScheduleConflict(g){let conflict;try{conflict=ConnectedSearch.scheduleConflict(g);}catch{return null;}scheduleNotice.hidden=!conflict;if(!conflict)return null;by('cgScheduleMeaning').textContent='按当前上线安排，即使算上跨下线的战斗，也至少有'+gapTime(conflict.gap)+'没有新关，超过你填的'+gapTime(conflict.allowed)+'。你又要求至少'+gapTime(conflict.minimum)+'才全部打完，所以这段离线无法避开。可调整安排；也可保留原目标检查实际差距。';return conflict;}
function checkDraftSchedule(){if(!formReady||by('cgGoalMode').value!=='set')return scheduleNotice.hidden=true;try{const g=ConnectedV2.draft();g.name=by('cgName').value;g.behavior={...g.behavior,mode:by('cg-behavior').value,visitHours:by('cg-hours').value.split(',').map(Number),sessionMinutes:by('cg-session').value};g.simulation={...g.simulation,observationSeconds:ConnectedCore.scaled(by('cg-budget').value,'3600')};g.goals={...g.goals,minCompletionSeconds:by('cgGoalMin').value?ConnectedCore.scaled(by('cgGoalMin').value,String(units[by('cgGoalUnit').value])):null,maxGapSeconds:by('cgGoalGap').value?ConnectedCore.scaled(by('cgGoalGap').value,String(units[by('cgWaitUnit').value])):null};showScheduleConflict(g);}catch{scheduleNotice.hidden=true;}}
by('cgScheduleEdit').onclick=()=>openSetting('cg-hours');by('cgScheduleRun').onclick=()=>{checkedConflict=fingerprint(game);simulate(pendingConflictRun);};
const simulateBeforeScheduleNotice=simulate;simulate=async function(compare=false){if(game&&showScheduleConflict(game)&&checkedConflict!==fingerprint(game)){pendingConflictRun=compare;show('simulation');by('cgSimulation').prepend(scheduleNotice);scheduleNotice.scrollIntoView({block:'center',behavior:'instant'});return;}return simulateBeforeScheduleNotice(compare);};
const showBeforeScheduleNotice=show;show=function(view,options){showBeforeScheduleNotice(view,options);if(view==='data'){by('cgGoals').after(scheduleNotice);checkDraftSchedule();}else if(view==='simulation'&&game){by('cgSimulation').prepend(scheduleNotice);showScheduleConflict(game);}else scheduleNotice.hidden=true;};
by('cgForm').addEventListener('input',e=>{if(/^cgGoal|^cgWait|^cg-(behavior|hours|session|budget)/.test(e.target.id))checkDraftSchedule();});by('cgForm').addEventListener('change',checkDraftSchedule);

function battleConclusion(input,result){
 const b=result.battle;
 if(b.outcome==='interrupted_budget')return '<p>已恢复旧版单击算例，重新测算可查看整场战斗。</p>';
 const title={win:'角色获胜',death:'角色阵亡',draw:'同归于尽'}[b.outcome]||'战斗超时';
 const start=[input.player,input.enemy].map(a=>num(a.hp??a.maxHp));
 const end=[num(b.playerHp),num(b.enemyHp)], duration=num(b.time);
 // Share one absolute HP scale. Post-event samples include recovery and life steal.
 const points=[[0,...start],...result.steps.map(s=>[num(s.time),num(s.after?.[0]),num(s.after?.[1])]),[duration,...end]];
 let graph='';
 if(duration>0&&points.length>2&&points.every(p=>p.every(Number.isFinite))){
   const max=points.reduce((m,p)=>Math.max(m,p[1],p[2]),1);
   const x=t=>4+292*t/duration,y=h=>82-76*h/max;
   const lines=start.map((v,i)=>{
     let d='M4 '+y(v);
     for(const p of points)d+='H'+x(p[0])+'V'+y(p[i+1]);
     return '<defs><linearGradient class="bl-team'+i+'" id="wash'+i+'" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".13"/><stop offset="1" stop-color="currentColor" stop-opacity=".01"/></linearGradient></defs><path class="bl-team'+i+'" style="stroke:none;fill:url(#wash'+i+')" d="'+d+'V82H4Z"/><g class="bl-team'+i+'"><circle class="bl-probe" r=".1"/><path d="'+d+'"/><circle cx="296" cy="'+y(end[i])+'" r=".1"/></g>';
   }).join('');
   graph='<svg viewBox="0 0 300 90" preserveAspectRatio="none" tabindex="0" role="slider" aria-valuemin="0" aria-valuemax="'+duration+'" data-max="'+max+'" aria-label="左右方向键查看双方生命随时间变化，纵轴从零到'+f(max)+'"><path class="guides" d="M4 6H296 M4 44H296 M4 82H296"/>'+lines+'<line y1="4" y2="83"/></svg><div class="bl-axis"><span>0 秒</span><span>'+time(duration)+'</span></div>';
 }
 const legend=start.map((v,i)=>'<div class="bl-team'+i+'"><span>'+(i?'敌人':'角色')+'</span><b>'+f(end[i])+'</b> / '+f(v)+'</div>').join('');
 return '<section class="bl-sheet" aria-label="单场战斗结果"><header><strong>'+title+'</strong><b>'+time(duration)+'</b></header><div class="bl-label" aria-live="off">剩余生命 / 初始生命</div><div class="bl-legend" aria-live="off">'+legend+'</div>'+graph+'<small>试算编号 '+escape(input.seed)+' · 不含经济与离线周期</small></section>';
}
const entryModePanel=make('nav','cgEntryMode','<p id="cgEntryScope"></p><div class="actions"><button type="button" data-entry-mode="battle">单场战斗</button><button type="button" data-entry-mode="full">完整配置</button></div>');entryModePanel.setAttribute('aria-label','本次检查范围');completionSection.before(entryModePanel);
const fieldFix=make('div','cgFieldFix');fieldFix.hidden=true;fieldFix.setAttribute('role','alert');by('cgForm').before(fieldFix);
const pendingIntakeNote=make('section','cgPendingIntake','<p id="cgPendingIntakeText"></p><button type="button" id="cgReviewIntake">处理导入中的待确认项</button>');pendingIntakeNote.hidden=true;entryModePanel.after(pendingIntakeNote);
function entryMode(){return projectMeta.entryMode||(game?'full':'battle');}
function syncEntryLayout(){
 if(!formReady||!by('cgV2Editor')){entryModePanel.hidden=true;return;}
 entryModePanel.hidden=false;const single=entryMode()==='battle',root=by('cgFieldGroups');
 let settings=by('cgSingleSettings');if(!settings){settings=make('details','cgSingleSettings','<summary>战斗时限与试算编号</summary><p>单场默认使用第一个试算编号。</p><div class="fields"></div>');root.append(settings);for(const id of ['cg-timeout','cg-armorK','cg-seeds'])settings.querySelector('.fields').append(by(id).closest('label'));}
 for(const node of Array.from(root.children))if(node.tagName==='DETAILS'&&node!==settings)node.classList.add('cg-longterm-fields');
 for(const panel of ['cgStageRules','cgUpgradeRules','cgEconomy'])by('cgV2Editor').querySelector('[data-panel="'+panel+'"]')?.classList.add('cg-longterm-fields');
 by('cgGoals').classList.add('cg-longterm-fields');for(const node of by('cgV2Editor').querySelectorAll('[data-panel^="cgRule-growth-"]'))node.classList.add('cg-longterm-fields');
 by('cgData').classList.toggle('cg-single-mode',single);completionSection.hidden=single;by('cgEntryScope').textContent=single?'仅填战斗属性，快速验算单场胜负与耗时。':'含关卡成长、强化经济与回访节奏。';
 for(const button of entryModePanel.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.entryMode===entryMode()));
 const nameLabel=by('cgName').closest('label');nameLabel.firstChild.textContent=single?'项目名称（可空，不参与单场计算）':'游戏名称';
 let namePanel=by('cgProjectName');if(!namePanel){namePanel=make('details','cgProjectName','<summary>项目名称（可选）</summary>');by('cgFieldGroups').after(namePanel);}namePanel.hidden=!single;if(single){namePanel.append(nameLabel);if(namePanel.nextElementSibling!==sampleSection)namePanel.after(sampleSection);}else{by('cgFieldGroups').before(nameLabel);if(by('cgForm').firstElementChild!==sampleSection)by('cgForm').prepend(sampleSection);}
 by('cgData').querySelector('h2').textContent=single?'先查一场战斗':'我的游戏数据';
 const pending=projectMeta.intake?.pending||[];pendingIntakeNote.hidden=!pending.length;by('cgPendingIntakeText').textContent=pending.length+'项导入信息待确认：'+pending.filter(x=>x.affects==='combat').length+'项影响单场战斗，其余仅影响长期检查。';
}
function setEntryMode(mode){projectMeta.entryMode=mode==='battle'?'battle':'full';syncEntryLayout();updateChrome();scheduleProjectSave();}
entryModePanel.onclick=e=>{const button=e.target.closest('[data-entry-mode]');if(button&&!busy)setEntryMode(button.dataset.entryMode);};
function assertIntakeReady(scope='all'){const pending=(projectMeta.intake?.pending||[]).filter(x=>scope!=='combat'||x.affects==='combat');if(!pending.length)return;const error=Error('还有'+pending.length+'项导入信息影响本次计算，请先处理字段对应或单位');error.fieldId='cgReviewIntake';throw error;}
const createFullProject=make('button','cgCreateFull','新建完整配置');createFullProject.type='button';by('cgCreate').after(createFullProject);createFullProject.onclick=async()=>{if(busy)return;const previous=activeProjectId;await by('cgCreate').onclick();if(activeProjectId&&activeProjectId!==previous&&formReady){setEntryMode('full');revealField('cgName');}};
by('cgReviewIntake').onclick=()=>{const saved=projectMeta.intake;if(!saved?.source)return;tableIntake={source:copy(saved.source),base:intakeBase(),targets:ConnectedIntake.targets(intakeBase()),previous:'data',destination:'current',sheet:saved.sheet||0,items:[],mappings:[],page:0};chooseIntakeSheet(tableIntake.sheet);show('import');};
const revealBeforeEntry=revealField;revealField=function(id){if(workspaceView!=='data'&&by('cgForm').contains(by(id)))show('data');return revealBeforeEntry(id);};
const errorBeforeEntry=showFieldError;showFieldError=function(error){if(error.fieldId==='cgReviewIntake'){show('data');pendingIntakeNote.hidden=false;by('cgReviewIntake').focus();pendingIntakeNote.scrollIntoView({block:'center',behavior:'instant'});return true;}const shown=errorBeforeEntry(error);if(shown){fieldFix.hidden=false;fieldFix.dataset.field=error.fieldId||by('cgForm').querySelector('[aria-invalid=true]')?.id;fieldFix.innerHTML='<p>'+escape(error.message)+'</p><button type="button">前往修改这一项</button>';fieldFix.querySelector('button').onclick=()=>revealField(fieldFix.dataset.field);}return shown;};
const clearBeforeEntry=clearFieldErrors;clearFieldErrors=function(target){clearBeforeEntry(target);if(!target||target.id===fieldFix.dataset.field||!by(fieldFix.dataset.field)?.hasAttribute('aria-invalid')){fieldFix.hidden=true;fieldFix.textContent='';}};
const readBeforeEntry=readForm;readForm=function(){try{assertIntakeReady();}catch(error){showFieldError(error);throw error;}return readBeforeEntry();};
const chromeBeforeEntry=updateChrome;updateChrome=function(){chromeBeforeEntry();syncEntryLayout();if(!busy&&!previewState&&workspaceView==='data'&&by('cgV2Editor')&&entryMode()==='battle'){by('cgPrimary').textContent='计算这场战斗';by('cgSecondary').hidden=false;by('cgSecondary').textContent='继续补长期配置';by('cgActionState').textContent=sampleWorking?'正在计算单场战斗…':'只需当前战斗参数';}by('cgCalculateSample').disabled=busy||sampleWorking;};
const primaryBeforeEntry=by('cgPrimary').onclick;by('cgPrimary').onclick=e=>{if(!busy&&!previewState&&workspaceView==='data'&&by('cgV2Editor')&&entryMode()==='battle')return calculateSingleBattle();return primaryBeforeEntry(e);};
const secondaryBeforeEntry=by('cgSecondary').onclick;by('cgSecondary').onclick=e=>{if(!busy&&!previewState&&workspaceView==='data'&&by('cgV2Editor')&&entryMode()==='battle')return setEntryMode('full');return secondaryBeforeEntry(e);};
const drawBeforeEntry=drawForm;drawForm=function(...args){const result=drawBeforeEntry(...args);syncEntryLayout();return result;};
const submitBeforeEntry=by('cgForm').onsubmit;by('cgForm').onsubmit=e=>{if(by('cgV2Editor')&&entryMode()==='battle'){e.preventDefault();return calculateSingleBattle();}return submitBeforeEntry(e);};
const resetBeforeEntry=resetWorkspace;resetWorkspace=function(...args){fieldFix.hidden=true;pendingIntakeNote.hidden=true;return resetBeforeEntry(...args);};
function restoreSingleBattle(saved){if(!saved?.input||!saved?.result?.battle||!Array.isArray(saved.result.steps))return;sampleResult=copy(saved);sampleFingerprint=battleSampleKey(saved.input);renderSample(saved.input,saved.result);staleSample();}
const draftBeforeEntry=formDraft;formDraft=function(){const draft=draftBeforeEntry();if(draft&&sampleResult)draft.battleSample=copy(sampleResult);return draft;};
const restoreDraftBeforeEntry=restoreFormDraft;restoreFormDraft=function(draft){restoreDraftBeforeEntry(draft);if(draft?.battleSample)restoreSingleBattle(draft.battleSample);syncEntryLayout();};
const loadBeforeEntry=loadProject;loadProject=function(data){const value=loadBeforeEntry(data);if(data?.battleSample?.result?.battle)restoreSingleBattle(data.battleSample);syncEntryLayout();return value;};

function bindBattlePlot(input,result){
 const sheet=by('cgSampleOutput').querySelector('.bl-sheet');
 const svg=sheet?.querySelector('svg');
 if(!svg)return;
 const values=sheet.querySelectorAll('.bl-legend b'), label=sheet.querySelector('.bl-label');
 const cursor=svg.querySelector('line'), dots=svg.querySelectorAll('.bl-probe');
 const duration=num(result.battle.time),max=Number(svg.dataset.max);
 const rows=[[0,num(input.player.hp??input.player.maxHp),num(input.enemy.hp??input.enemy.maxHp)],...result.steps.map(s=>[num(s.time),num(s.after[0]),num(s.after[1])]),[duration,num(result.battle.playerHp),num(result.battle.enemyHp)]];
 let index=rows.length-1;
 function showAt(i,t,active){
   index=i;
   const x=4+292*t/duration;
   cursor.setAttribute('x1',x);cursor.setAttribute('x2',x);
   svg.classList.toggle('inspecting',active);
   label.textContent=active?time(+t.toFixed(2))+' · 当前生命 / 初始生命':'剩余生命 / 初始生命';
   values.forEach((el,k)=>{
     const hp=rows[i][k+1];
     el.textContent=f(hp);
     dots[k].setAttribute('cx',x);dots[k].setAttribute('cy',82-76*hp/max);
   });
   svg.setAttribute('aria-valuenow',t);
   svg.setAttribute('aria-valuetext',time(t)+'，角色 '+values[0].textContent+'，敌人 '+values[1].textContent);
 }
 function inspect(e){
   const box=svg.getBoundingClientRect(),t=duration*Math.max(0,Math.min(1,((e.clientX-box.left)*300/box.width-4)/292));
   let l=0,r=rows.length;
   while(l+1<r){const m=(l+r)>>1;if(rows[m][0]<=t)l=m;else r=m;}
   showAt(l,t,true);
 }
 const reset=()=>showAt(rows.length-1,duration,false);
 svg.onpointerdown=svg.onpointermove=inspect;
 svg.onpointerleave=svg.onblur=reset;
 svg.onkeydown=e=>{
   if(e.key==='Escape')return reset();
   const i={ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:rows.length-1}[e.key];
   if(i===undefined)return;
   e.preventDefault();
   let next=Math.max(0,Math.min(rows.length-1,i));
   if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
     while(next>0&&next<rows.length-1&&rows[next][0]===rows[index][0])next+=e.key==='ArrowLeft'?-1:1;
   }
   showAt(next,rows[next][0],true);
 };
 reset();
}

// Folder monitoring stays separate from editor and search worker state.
(() => {
  const key='folder-check-v1', live=typeof window.showDirectoryPicker==='function';
  const home=make('button','cgFolderHome','自动检测目录');
  const more=make('button','cgFolderMore','自动检测目录');
  home.type=more.type='button';
  homeImport.after(home);
  by('cgFileImport').append(more);
  const shell=by('connected');
  const indicator=make('button','cfIndicator');
  indicator.type='button';
  by('cgTop').append(indicator);
  const panel=make('section','cgFolder',`
    <header class="cf-heading">
      <button id="cfClose">← 返回工坊</button>
      <h2 id="cgFolderTitle" tabindex="-1">目录检测</h2>
      <div class="actions">
        <button id="cfRefresh" hidden>立即复检</button>
        <button id="cfPause" hidden>暂停</button>
        <button id="cfChoose" class="primary">选择游戏目录</button>
        <button id="cfForget" hidden>断开目录</button>
        <input type="file" id="cfFiles" webkitdirectory multiple hidden>
      </div>
    </header>
    <div class="cf-body">
      <section id="cfStart">
        <svg viewBox="0 0 164 114" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round">
          <path d="M18 87V24h39l11 11h70v52z" fill="#eee4d9"/>
          <path d="M34 72V16h87v56z" fill="#fffefa"/>
          <path d="M44 28h18m-18 7h26m11 9 8-7 7 3 12-13"/>
          <path d="M18 93l13-43h119l-13 43z" fill="#faf4eb"/>
          <path d="M45 84h31m-26-6v-5m9 5V67m9 11V61"/>
          <circle cx="112" cy="75" r="18" fill="#fffefa"/><path d="m125 88 15 15" stroke-width="4" stroke-linecap="round"/>
          <path d="m103 76 6 5 11-13" stroke-width="2.6"/>
        </svg>
        <div><h3>选择项目所在的文件夹</h3><p id="cfIntro"></p><div id="cfStartAction"></div></div>
      </section>
      <div id="cfState"></div>
      <div id="cfGuide">
        <div><b data-index="01">游戏配置</b><span>读取项目 JSON、Unity .asset 和 Godot .tres 中的静态属性。</span></div>
        <div><b data-index="02">数值表</b><span>识别 Excel、CSV 和 TSV 中的角色、敌人与关卡数据。</span></div>
        <div><b data-index="03">战报</b><span>用子午线 3.0 战报逐击核对伤害，并检查金币收支。</span></div>
      </div>
      <div id="cfStats" hidden>
        <div id="cfCounts" role="status"></div>
        <div class="cf-tools">
          <div id="cfFilters" role="group" aria-label="结果筛选">
            <button data-mode="all">全部</button>
            <button data-mode="warn">需关注</button>
            <button data-mode="diff">本次变化</button>
          </div>
          <input type="search" aria-label="搜索文件、字段或结果" id="cfSearch" placeholder="搜索文件、字段或结果">
          <button id="cfExpand">全部展开</button>
        </div>
      </div>
      <div id="cfList"></div>
      <details id="cfHistory" hidden><summary>本机复检记录</summary>
        <p>最近 20 次有数值变化的复检，保存在此浏览器。断开或重新选择目录后清除。</p>
        <ol></ol>
      </details>
      <details id="cfHelp"><summary>能检测哪些数据？</summary>
        <p>工坊项目复算所有试算编号，分别统计通关率与目标达成情况。子午线 3.0 战报核对逐击与账目，重制版 Rules.js 只检查关卡字段和生命变化。同目录和角色、敌人、关卡、强化、经济等子目录可自动关联。请将不同版本分目录存放，重复来源会提示冲突。</p>
        <p>支持 Unity 单对象文本 .asset 与 Godot .tres 的静态属性（每份最多 2 MiB）。不执行脚本或解析外部引用。JSON、Excel、CSV、TSV 可识别双方属性和关卡表。单场估算需要双方生命、物理伤害和带单位的攻速，按工坊默认规则试算，攻击力视为固定物理伤害。Excel 公式使用已保存的值。字段有歧义时点「打开核对」。识别率统计字段匹配比例，关联试算按属性项与关卡列计数。战斗胜率按全部试算中获胜战斗的占比计算。恢复已授权目录时会读取上次有效结果。逐关耗时包含等待，只比较所有编号均已通过的关卡。</p>
        <p>仅在本机只读检查。跳过隐藏目录、依赖和常见工具文件。最多遍历 20,000 项、检查 500 份文件，单份自动检测上限 15 MiB。更大的 JSON 可通过原入口导入。</p>
      </details>
    </div>`);
  panel.hidden=true;
  panel.setAttribute('aria-labelledby','cgFolderTitle');
  by('connected').append(panel);
  const choose=by('cfChoose'),headerActions=choose.parentElement;
  const placeChooser=connected=>{
    by('cfStart').hidden=!!connected;
    if(connected && choose.parentElement!==headerActions)by('cfForget').before(choose);
    if(!connected && choose.parentElement!==by('cfStartAction'))by('cfStartAction').append(choose);
  };
  placeChooser(false);
  by('cfIntro').textContent=live
    ? '工坊会查找配置、数值表和战报。页面打开期间每 5 秒检查一次变化，仅读取本机文件。'
    : '当前浏览器仅支持单次目录扫描。持续复检请用桌面 Chrome 或 Edge 打开本地工坊。';
  let returnFocus,returnY=0,monitorY=0,mode='all';
  const status=msg=>{
    const node=by('cfState');
    if(node.textContent!==msg)node.textContent=msg;
  };
  function openPanel(){
    filesDialog.close();
    returnY=window.scrollY;
    returnFocus=document.activeElement===more?by('cgFiles'):document.activeElement;
    panel.hidden=false;
    shell.classList.add('cf-active');
    by('cgFolderTitle').focus({preventScroll:true});
    window.scrollTo({top:monitorY,behavior:'instant'});
  }
  function leavePanel(restore=true){
    monitorY=window.scrollY;
    shell.classList.remove('cf-active');
    panel.hidden=true;
    if(restore)returnFocus?.focus({preventScroll:true});
    window.scrollTo({top:restore?returnY:0,behavior:'instant'});
  }
  home.onclick=more.onclick=indicator.onclick=openPanel;
  by('cfClose').onclick=()=>leavePanel();
  panel.addEventListener('keydown',e=>{
    if(e.key==='Escape' && !(e.target===by('cfSearch') && e.target.value))leavePanel();
  });
  const filters=[...by('cfFilters').children];
  function updateList(){
    if(session)render(session);
    if(by('cfStats').getBoundingClientRect().top<=0)by('cfStats').scrollIntoView({block:'start',behavior:'instant'});
  }
  for(const button of filters)button.onclick=()=>{mode=button.dataset.mode;updateList();};
  by('cfSearch').oninput=updateList;
  function expandLabel(){
    const button=by('cfExpand'),nodes=by('cfList').querySelectorAll('details');
    button.disabled=!nodes.length;
    button.textContent=nodes.length&&[...nodes].every(n=>n.open)?'全部收起':'全部展开';
  }
  by('cfExpand').onclick=()=>{
    const open=by('cfExpand').textContent==='全部展开';
    for(const n of by('cfList').querySelectorAll('details'))n.open=open;
    expandLabel();
  };
  let scheduled=false;
  by('cfList').addEventListener('toggle',()=>{
    if(scheduled)return;
    scheduled=true;
    requestAnimationFrame(()=>{scheduled=false;expandLabel();});
  },true);
  const ignored=/^(node_modules|__pycache__|venv|vendor|pods|target|deriveddata|library|temp|obj|coverage|cache)$/i;
  const accepts=name=>!/^([.~]|package(-lock)?\.json$|tsconfig.*\.json$|composer\.json$|manifest\.json$|credentials?\.json$|secrets?\.json$)/i.test(name)
    && (/\.(json|xlsx?|csv|tsv|asset|tres)$/i.test(name) || /^rules\.js$/i.test(name));
  let session=null, revision=0, saving=Promise.resolve();
  const current=s=>session===s && !s.paused;
  function controls(){
    const s=session;
    by('cfPause').hidden=by('cfRefresh').hidden=!s?.root;
    by('cfRefresh').disabled=!!(s?.running || s?.paused);
    // Let the cancelled directory walk unwind before starting another one.
    by('cfPause').disabled=!!(s?.paused && s.running);
    by('cfPause').textContent=s?.paused?'继续检测':'暂停';
    by('cfChoose').textContent=s?'更换目录':'选择游戏目录';
    by('cfForget').hidden=!s;
    const label=!s?'自动检测目录':s.paused?'检测已暂停':s.root?'自动检测中':'目录检测结果';
    const extra=(s?.partial?' · 扫描不完整':'')+(s?.warnings?' · '+s.warnings+' 项需关注':'')+(s?.changes?' · '+s.changes+' 项变化':'');
    more.textContent=label+extra;
    const caption=home.querySelector('small');
    if(caption)caption.textContent=s?label+extra:'跟踪配置、数值表和战报的变化';
    else home.textContent=label+extra;
    indicator.hidden=!s;
    shell.classList.toggle('cf-connected',!!s);
    by('cfIntro').hidden=!!s;
    placeChooser(s);
    if(!s)return;
    const text=[label+extra,s.time,s.name].filter(Boolean).join(' · ');
    indicator.textContent=text;
    indicator.title=text+' · 查看目录检测';
    indicator.classList.toggle('warn',!!(s.paused||s.partial||s.warnings));
  }
  // Keep compact comparison data only. No File, editor model or combat log is persisted.
  function checkpoint(s){
    if(!s.root)return;
    const entries=[];
    let budget=2000000;
    s.truncated=false;
    for(const item of [...s.groups.values(),...s.cache.values()]){
      const valid=item.row?.metrics?item.row:item.valid;
      if(!valid)continue;
      const {kind,series,inputs,metrics,stageTimes}=valid;
      const {before,changed,slower}=item;
      const entry=[itemKey(item),{row:{kind,series,inputs,metrics,stageTimes},before,changed,slower}];
      const size=JSON.stringify(entry).length;
      if(size>budget){s.truncated=true;continue;}
      budget-=size;
      entries.push(entry);
    }
    s.snapshot={entries,latest:[...(s.latest||[])],history:s.history};
    remember(s);
  }
  function historyView(s){
    const box=by('cfHistory'),list=box.querySelector('ol');
    list.replaceChildren();
    box.hidden=!s?.history.length;
    for(const line of s?.history||[])add(list,'li',line);
  }
  function remember(s) {
    const data=s?.root?{root:s.root,paused:s.paused,snapshot:s.snapshot}:null;
    saving=saving.then(()=>projectTransaction('readwrite',tx=>{
      const meta=tx.objectStore('meta');
      if(data) meta.put(data,key); else meta.delete(key);
    })).catch(()=>{
      if(s) s.volatile=true;
      else status('本次已断开，本机目录记录清除失败。');
    });
  }
  function stop(s){
    clearTimeout(s.timer);
    s.paused=true;
    s.cancel?.();
    s.worker?.terminate();
    s.worker=null;
  }
  function reset(){
    revision++;
    if(session) stop(session);
    session=null;historyView(null);
    mode='all';monitorY=0;by('cfSearch').value='';
    by('cfList').replaceChildren();
    by('cfStats').hidden=true;
    status('尚未连接目录');
    controls();
  }
  function connect(root,files=null,paused=false,persist=true,snapshot=null) {
    reset();
    const name=root?.name || files?.[0]?.webkitRelativePath.split('/')[0] || '所选目录';
    session={name,root,files,paused,cache:new Map(),groups:new Map(),warnings:0};
    session.snapshot=snapshot;
    session.saved=new Map(snapshot?.entries||[]);
    session.latest=new Set(snapshot?.latest||[]);
    session.history=snapshot?.history||[];
    if(persist) remember(session);
    controls();
    if(paused) status(name+' · 已暂停，点击「继续检测」恢复目录访问');
    else scan(session);
  }
  by('cfForget').onclick=()=>{reset();remember(null);};
  by('cfChoose').onclick=async()=>{
    if(!live){by('cfFiles').click();return;}
    try{connect(await window.showDirectoryPicker({mode:'read',id:'workshop-game'}));}
    catch(e){if(e.name!=='AbortError') status('无法打开目录，请用独立窗口打开工坊并允许读取。'+e.message);}
  };
  by('cfFiles').onchange=e=>{
    const files=[...e.target.files];
    if(files.length) connect(null,files);
    e.target.value='';
  };
  by('cfRefresh').onclick=()=>scan(session,true);
  by('cfPause').onclick=async()=>{
    const s=session;
    if(!s) return;
    if(!s.paused){
      stop(s); remember(s); controls(); status(s.name+' · 已暂停，列表保留上次结果'); return;
    }
    try{
      const granted=await s.root.requestPermission({mode:'read'});
      if(session!==s) return;
      if(granted!=='granted') throw Error();
      s.paused=false;remember(s);controls();scan(s,true);
    }catch{if(session===s)status('未获得目录读取权限，请重新选择目录。');}
  };
  async function inventory(s) {
    const files=[];
    let visited=0,limited=false,unreadable=0;
    function full() {
      if(++visited>20000 || files.length>=500) limited=true;
      return limited || !current(s);
    }
    if(!s.root){
      for(const file of s.files){
        if(full()) break;
        const parts=file.webkitRelativePath.split('/').slice(1);
        if(accepts(file.name) && !parts.slice(0,-1).some(p=>p.startsWith('.')||ignored.test(p)))
          files.push({path:parts.join('/'),file});
      }
    }else{
      const queue=[{dir:s.root,prefix:''}];
      for(let i=0;i<queue.length && !limited && current(s);i++){
        const {dir,prefix}=queue[i];
        try{
          for await(const [name,handle] of dir.entries()){
            if(full()) break;
            if(name.startsWith('.')) continue;
            const path=prefix+name;
            if(handle.kind==='directory'){
              if(!ignored.test(name)) queue.push({dir:handle,prefix:path+'/'});
            }else if(accepts(name)){
              try{ files.push({path,file:await handle.getFile()}); }
              catch(e){if(e.name==='NotAllowedError') throw e; unreadable++;}
            }
          }
        }catch(e){if(!i || e.name==='NotAllowedError') throw e;unreadable++;}
      }
    }
    return {files,limited,unreadable};
  }
  const base=ConnectedV2.blank();
  // The standalone build may be opened via file:// where workers cannot import local scripts.
  const reader = [...document.scripts].find(tag=>tag.src.endsWith('/xlsx.full.min.js') || tag.src.startsWith('data:text/javascript;charset=utf-8;base64,'));
  const readerURL=reader && /^(https?:|data:)/.test(reader.src) ? reader.src : null;
  async function check(s,file,links=null) {
    if(file?.size>15*1024*1024) return {kind:'已跳过',summary:'超过 15 MiB 自动检测上限',warning:true,open:false};
    const table=/\.(csv|tsv|xlsx?)$/i.test(file?.name);
    const sheets=table && !readerURL?(await ConnectedIntake.readFile(file,window.XLSX)).sheets:null;
    if(!current(s)) return null;
    if(!s.worker){
      s.readerSent=false;
      const url=URL.createObjectURL(new Blob(['(()=>{\n',CONNECTED_WORKER_SOURCE,'\n',FOLDER_WORKER,'\n})();'],{type:'text/javascript'}));
      try{s.worker=new Worker(url);}finally{URL.revokeObjectURL(url);}
    }
    return new Promise((resolve,reject)=>{
      const worker=s.worker;
      const done=(error,row)=>{
        clearTimeout(timer);
        s.cancel=null;
        worker.onerror=worker.onmessage=worker.onmessageerror=null;
        if(error){worker.terminate();s.worker=null;reject(Error(error));}
        else resolve(row);
      };
      const timer=setTimeout(()=>done('复检超过 15 秒，已停止本文件'),15000);
      s.cancel=()=>done(null,null);
      worker.onerror=worker.onmessageerror=e=>done(e.message||'检测线程中断');
      worker.onmessage=({data})=>done(data.error,data.row);
      try{worker.postMessage({file,base,sheets,links,readerURL:table && !sheets && !s.readerSent?readerURL:null});if(table) s.readerSent=true;}catch(e){done(e.message);}
    });
  }
  async function openRow(s,item){
    if(session!==s) return;
    if(busy || projectOpening){status('请等当前计算或项目切换结束后再打开。');return;}
    try{
      if(activeProjectId && await persistProject()===false) throw Error('请先保存当前项目');
      if(session!==s || (item.members?s.groups:s.cache).get(item.path)!==item) throw Error('文件已变化，请重新选择');
      if(item.row.model){
        const model=copy(item.row.model);
        model.name=('关联试算 · '+(item.members?item.path:item.file.name)).slice(0,110);
        loadProject(model);
        projectMeta.folderSource=s.name+' / '+item.path;
        tableIntake=null;
        notice('已新建关联试算项目，后续目录变化不会覆盖此副本。');
      }else await openTableFile(item.file);
      leavePanel(false);
      if(tableIntake) notice('请核对字段，确认后再填入项目。');
    }catch(e){status('打开失败，请复检后再试。'+e.message);}
  }
  function groupKey(path){
    const parts=path.split('/');
    parts.pop();
    if(/^(players?|heroes|enem(?:y|ies)|monsters?|stages?|levels?|economy|upgrades?|角色|玩家|敌人|怪物|关卡|经济|升级|强化)$/i.test(parts.at(-1)||''))parts.pop();
    return parts.join('/') || '当前目录';
  }
  function comparison(item,prev){
    const row=item.row, before=prev?.row;
    if(!row)return item;
    if(!row.metrics){
      if(before?.metrics || prev?.valid)item.valid=before?.metrics?before:prev.valid;
      return item;
    }
    const old=before?.metrics?before:prev?.valid;
    if(!old || old.kind!==row.kind)return item;
    if(old.series!==row.series){
      item.fresh=true;
      item.difference='试算编号已变化，未与上次结果直接比较。';return item;
    }
    const fields=new Set([...Object.keys(old.inputs||{}),...Object.keys(row.inputs||{})]);
    const changed=[...fields].filter(k=>old.inputs?.[k]!==row.inputs?.[k]);
    const metrics=[...new Set([...Object.keys(old.metrics),...Object.keys(row.metrics)])].some(k=>row.metrics[k]!==old.metrics[k]);
    const slower=[];
    for(const [i,seconds] of (row.stageTimes||[]).entries()){
      const was=old.stageTimes?.[i];
      if(was!=null && seconds!=null && seconds>was)
        slower.push({stage:i+1,was,seconds,delta:Number((seconds-was).toFixed(4))});
    }
    if(changed.length || metrics || slower.length){
      item.slower=slower.sort((a,b)=>b.delta-a.delta);
      item.fresh=true;item.before=old.metrics;
      item.changed=changed.slice(0,30).map(k=>k+' · '+(old.inputs?.[k]??'无')+' → '+(row.inputs?.[k]??'无'));
      if(changed.length>30)item.changed.push('另有 '+(changed.length-30)+' 项变更');
    }else if(prev?.before){
      item.before=prev.before;item.changed=prev.changed;item.slower=prev.slower;
    }
    return item;
  }
  async function associate(s,next,force,limited){
    const groups=new Map(),out=new Map();
    if(limited)return out;
    for(const item of next.values()){
      const key=groupKey(item.path);
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(item);
    }
    for(const [path,group] of groups){
      if(!current(s))return out;
      const members=group.filter(x=>x.row?.parts?.length).sort((a,b)=>a.path.localeCompare(b.path));
      if(members.length<2)continue;
      const prior=s.groups.get(path)||s.saved.get("group:"+path);
      if(!force && prior?.row?.metrics && prior.members?.length===members.length &&
          prior.members.every((x,i)=>x===members[i]) && !group.some(x=>x.row?.kind==='未完成'||x.row?.kind==='已跳过')){
        out.set(path,prior);continue;
      }
      const links=members.map(x=>({path:x.path,parts:x.row.parts}));
      if(!links.some(x=>x.parts.some(p=>p.inputs?.some(i=>i.target.startsWith('player.')))))continue;
      if(!links.some(x=>x.parts.some(p=>p.rows || p.inputs?.some(i=>i.target.startsWith('world.enemy.')))))continue;
      if(members.every(x=>x.row.metrics && !x.row.parts.some(p=>p.rows)))continue;
      const blocked=group.filter(x=>['未完成','已跳过'].includes(x.row?.kind));
      let row;
      try{
        if(blocked.length)throw Error('同目录有未读完的文件 · '+blocked.slice(0,3).map(x=>x.path).join('、'));
        if(links.reduce((n,x)=>n+x.parts.reduce((sum,p)=>sum+(p.rows?.length||p.inputs?.length||0),0),0)>10000)
          throw Error('关联数据超过 10,000 项，请按版本分目录');
        row=await check(s,null,links);
      }catch(e){row={kind:'关联检测',summary:'本次未合并',warning:true,details:[e.message],sources:members.map(x=>x.path)};}
      if(row)out.set(path,comparison({path,members,row,time:Date.now()},prior));
    }
    return out;
  }
  const itemKey=item=>(item.members?'group:':'file:')+item.path;
  function add(parent,tag,text,cls=''){
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!=null)node.textContent=text;
    parent.append(node);return node;
  }
  function delta(key,a,b){
    if(key==='达标组数'||key==='通关组数'){
      const left=a.split(' / '),right=b.split(' / ');
      if(left[1]===right[1] && left[1])return +right[0]>+left[0]?'增加':'减少';
    }
    if(key==='差异数'||key==='差异项'||key==='异常数')return +b<+a?'减少':'增加';
    if(!['平均通关耗时','战斗用时','最长停滞','平均支出'].includes(key))return '';
    const pattern=/^(.*?)([\d,.]+) (秒|金币)$/;
    const x=pattern.exec(a),y=pattern.exec(b);
    if(!x||!y||x[1]!==y[1]||x[3]!==y[3])return '';
    const base=Number(x[2].replaceAll(',','')),diff=Number(y[2].replaceAll(',',''))-base;
    if(!Number.isFinite(diff)||!diff)return '';
    const action=x[3]==='秒'?(diff<0?'缩短':'延长'):(diff<0?'减少':'增加');
    return action+' '+Math.abs(diff).toLocaleString('zh-CN',{maximumFractionDigits:4})+' '+x[3]+
      (base>0?'（'+(100*Math.abs(diff)/base).toLocaleString('zh-CN',{maximumFractionDigits:1})+'%）':'');
  }
  function render(s){
    const rows=[...s.cache.values()].filter(x=>x.row);
    const joined=[...s.groups.values()].filter(x=>x.row);
    const resolved=new Set(joined.filter(x=>x.row.metrics).flatMap(x=>x.members));
    const flagged=x=>!!x.slower?.length || (!!x.row.warning&&!(resolved.has(x)&&x.row.incomplete));
    const changed=x=>!!(x.before||x.difference)&&s.latest?.has(itemKey(x));
    const all=[...joined,...rows];
    s.warnings=all.filter(flagged).length;
    const matched=rows.filter(x=>!['未完成','已跳过'].includes(x.row.kind)).length;
    s.changes=all.filter(changed).length;
    by('cfStats').hidden=false;
    by('cfCounts').textContent='已识别 '+matched+' / '+s.cache.size+' 份　关联试算 '+joined.filter(x=>x.row.metrics).length+' 组';
    filters[1].textContent='需关注 '+s.warnings;
    filters[2].textContent='本次变化 '+s.changes;
    filters[2].title='最近一次产生数值差异的复检';
    for(const b of filters)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
    const list=by('cfList'),expanded=new Set([...list.querySelectorAll('details[open]')].map(n=>n.dataset.item));
    const focus=list.contains(document.activeElement)?document.activeElement:null;
    const anchor=focus?.closest('article,details');
    const offset=focus?.getBoundingClientRect().top;
    const query=by('cfSearch').value.trim().toLowerCase();
    const matches=x=>!query||[x.path,x.row.kind,x.row.summary,...(x.row.sources||[]),...(x.changed||[]),...(x.row.details||[]),...Object.keys(x.row.inputs||{}),...Object.keys(x.row.metrics||{})].some(v=>String(v).toLowerCase().includes(query));
    const visible=all.filter(x=>(mode==='all'||(mode==='warn'?flagged(x):changed(x)))&&matches(x));
    const nested=new Set(visible.flatMap(x=>x.members||[]).filter(x=>!flagged(x)&&!changed(x)&&!(query&&matches(x))));
    const rank=x=>Number(flagged(x))*4+Number(!!changed(x))*2+Number(!!x.members);
    visible.sort((a,b)=>rank(b)-rank(a)||b.time-a.time||a.path.localeCompare(b.path,'zh-CN'));
    list.replaceChildren();
    function disclosure(parent,key,title){
      const node=add(parent,'details',null,'cf-wide');
      node.dataset.item=key;
      node.open=expanded.has(key);
      add(node,'summary',title);
      return node;
    }
    function display(parent,item){
      const row=item.row,linked=!!item.members,source=resolved.has(item)&&row.incomplete,key=itemKey(item);
      const el=add(parent,'article',null,(flagged(item)?'warn ':'')+(linked?'cf-joined':''));
      el.dataset.item=key;
      const head=add(el,'div');
      add(head,'small',(flagged(item)?'需关注 · ':'')+(changed(item)?'本次变化 · ':'')+row.kind+'　'+item.path);
      add(head,'strong',source?'已用于本组试算':row.summary);
      if(row.warning && !source && row.details?.length && !row.metrics)
        add(head,'div',row.details[0].slice(0,125),'cf-muted');
      if(row.open||row.model){
        const button=add(el,'button',row.model?'另存为项目副本':'打开核对');
        button.onclick=()=>openRow(s,item);
        if(row.model)button.title='独立编辑，目录复检不会覆盖副本';
      }
      if(item.difference)add(el,'div',item.difference,'cf-wide cf-muted');
      if(item.before){
        const compare=add(el,'div',null,'cf-compare cf-wide');
        add(compare,'b',changed(item)?'上次有效结果 → 本次':'历史对比 · 最近两次不同的结果');
        if(item.changed?.length)add(compare,'div',item.changed[0]+(item.changed.length>1?' 等 '+item.changed.length+' 项':''),'cf-input');
        if(item.slower?.length){
          const first=item.slower[0];
          const detail=disclosure(compare,key+':slower',item.slower.length+' 关耗时增加 · 第 '+first.stage+' 关增加最多（+'+first.delta+' 秒）');
          detail.querySelector('summary').className='worse';
          add(detail,'div','按相同编号的平均耗时比较，包含等待，只统计两次均全数通过的关卡。','cf-muted');
          for(const x of item.slower)add(detail,'div','第 '+x.stage+' 关 · '+x.was+' 秒 → '+x.seconds+' 秒（+'+x.delta+' 秒）');
        }
        const same=[];
        for(const k of new Set([...Object.keys(item.before),...Object.keys(row.metrics)])){
          const v=row.metrics[k]??'—',old=item.before[k]??'—';
          if(old===v){same.push(k+' · '+v);continue;}
          const line=add(compare,'div',null,'cf-change');
          add(line,'span',k);add(line,'span',old);add(line,'span','→');add(line,'span',v);
          const text=delta(k,old,v);
          const goal=['通关组数','达标组数'].includes(k),issues=['差异数','差异项','异常数'].includes(k);
          const tone=(goal||issues)&&text?((goal?text==='增加':text==='减少')?'better':'worse'):'';
          add(line,'span',text,tone);
        }
        if(same.length){
          const d=disclosure(compare,key+':same','未变化 '+same.length+' 项 · '+same.slice(0,2).map(v=>v.split(' · ')[0]).join('、'));
          for(const v of same)add(d,'div',v);
        }
      }else if(row.metrics?.['战斗胜率']){
        add(el,'div',['战斗胜率','最长停滞','平均支出'].map(k=>k+' '+row.metrics[k]).join('　'),'cf-wide cf-muted');
      }
      const c=row.coverage;
      const facts=[];
      if(c?.total){
        facts.push('识别 '+c.recognized+' / '+c.total+' '+(row.unit||'项')+'（'+Math.round(100*c.recognized/c.total)+'%）');
        facts.push(source?'参与情况见关联结果':row.unit==='列'?'静态检查':'参与试算 '+c.used+' 项');
        if(row.overridden?.length)facts.push('关卡表覆盖 '+row.overridden.length+' 项（'+row.overridden.join('、')+'）');
        if(c.total>c.recognized)facts.push('未识别 '+(c.total-c.recognized)+' 项');
      }
      if(row.scope)facts.push(row.scope);
      if(row.model)facts.push('项目副本不会随目录更新');
      if(facts.length)add(el,'div',facts.join(' · '),'cf-wide cf-muted');
      const notes=[...(item.changed||[]),...(row.metrics&&!item.before?Object.entries(row.metrics).map(([k,v])=>k+' · '+v):[]),...(row.details||[])];
      if(notes.length){
        const d=disclosure(el,key+':notes',item.changed?.length?'查看改动字段与依据':'查看依据');
        const ul=add(d,'ul');
        for(const line of notes)add(ul,'li',line);
      }
      if(!linked && row.sources?.length)add(el,'div','来源工作表 · '+row.sources.join('、'),'cf-wide cf-muted');
      if(linked){
        const d=disclosure(el,key+':files','来源文件 · '+item.members.length+' 份');
        for(const file of item.members){
          if(nested.has(file))display(d,file);
          else add(d,'div',file.path+(visible.includes(file)?' · 见独立结果':' · 切换到全部查看'),'cf-muted');
        }
      }
    }
    for(const item of visible)if(!nested.has(item))display(list,item);
    if(!visible.length)add(list,'p',!rows.length?'未识别到可检测的数据。请检查目录范围、表头和文件格式。':
      query?'没有匹配的结果，请调整搜索或筛选条件。':mode==='diff'?'暂无可对比的数值变化。保留当前连接并修改配置后，将在这里显示差异。':'当前结果没有需关注的项目。');
    const ignoredFiles=[...s.cache.values()].filter(x=>!x.row&&x.path.toLowerCase().includes(query));
    if(mode==='all'&&ignoredFiles.length){
      const details=disclosure(list,'unknown','未识别文件 · '+ignoredFiles.length+' 份');
      const ul=add(details,'ul');for(const item of ignoredFiles)add(ul,'li',item.path);
    }
    expandLabel();
    if(anchor){
      const replacement=[...list.querySelectorAll('[data-item]')].find(n=>n.dataset.item===anchor.dataset.item)?.querySelector(':scope > '+focus.tagName);
      if(replacement?.getClientRects().length){
        replacement.focus({preventScroll:true});
        window.scrollBy(0,replacement.getBoundingClientRect().top-offset);
      }else by('cfSearch').focus();
    }
  }

  async function scan(s,force=false){
    if(!s || !current(s) || s.running) return;
    clearTimeout(s.timer);
    s.running=true;
    controls();
    try{
      if(!s.ready || force) status(s.name+' · 正在查找文件…');
      const {files,limited,unreadable}=await inventory(s);
      if(!current(s))return;
      const next=new Map();
      let checked=0;
      for(const {path,file} of files){
        if(!current(s)) return;
        const prev=s.cache.get(path)||s.saved.get("file:"+path);
        const stamp=file.size+':'+file.lastModified;
        if(!force && prev?.stamp===stamp && !prev.retry){ next.set(path,prev);continue; }
        checked++;
        status(s.name+' · 正在检测 '+(next.size+1)+' / '+files.length+' · '+path);
        let row,retry=0;
        try{ row=await check(s,file); }
        catch(e){
          retry=prev?.stamp===stamp && prev.retry ? 0 : 1;
          row={kind:'未完成',warning:true,summary:e.message,open:false};
        }
        if(!current(s)) return;
        next.set(path,comparison({file,path,stamp,row,retry,time:Date.now()},prev));
      }
      if(!current(s)) return;
      const removed=[...s.cache.keys()].filter(k=>!next.has(k)).length;
      const partial=limited||!!unreadable;
      if(!s.ready || checked || removed || force || partial!==s.partial){
        const groups=await associate(s,next,force,partial);
        if(!current(s))return;
        const batch=[...next.values(),...groups.values()].filter(x=>x.fresh);
        if(batch.length){
          s.latest=new Set(batch.map(itemKey));
          const lines=batch.slice(0,5).map(x=>{
            const changes=Object.entries(x.row.metrics||{}).filter(([k,v])=>x.before && v!==x.before[k])
              .map(([k,v])=>k+' '+(x.before[k]??'—')+' → '+v);
            return x.path+' · '+(x.difference||changes.slice(0,3).join('，')||x.changed?.[0]||'逐关耗时变化');
          });
          s.history=[new Date().toLocaleString('zh-CN')+' · '+batch.length+' 项变化 · '+lines.join(' / ').slice(0,600),...s.history].slice(0,20);
          for(const x of batch)delete x.fresh;
        }
        s.cache=next;s.groups=groups;s.partial=partial;
        s.saved.clear();
        checkpoint(s);
        historyView(s);
        render(s);
      }
      if(checked || removed || force || !s.ready) s.last='最近复检 '+checked+' 份'+(removed?'，移除 '+removed+' 份':'');
      s.ready=true;
      s.time=new Date().toLocaleTimeString('zh-CN');
      status([s.name,s.root?'每 5 秒自动复检':'单次扫描',s.time,s.last,
        limited?'已达扫描上限，跨文件关联暂停，请缩小目录':'',unreadable?unreadable+' 项无法读取，跨文件关联暂停':'',s.truncated?'部分结果超过本地对比容量，刷新后无法恢复全部记录':'',s.volatile?'仅本次有效':''].filter(Boolean).join(' · '));
    }catch(e){
      if(current(s)){
        stop(s);
        status(s.name+' · 检测已中断，列表为上次结果。请恢复授权或更换目录。'+e.message);
      }
    }finally{
      s.running=false;
      if(session===s) controls();
      if(current(s) && s.root) s.timer=setTimeout(()=>scan(s),5000);
    }
  }
  reset();
  const token=revision;
  projectTransaction('readonly',tx=>{
    const req=tx.objectStore('meta').get(key);
    return ()=>req.result;
  }).then(async saved=>{
    if(!saved?.root || token!==revision) return;
    let granted=false;
    try{ granted=await saved.root.queryPermission({mode:'read'})==='granted'; }catch{}
    if(token===revision) connect(saved.root,null,saved.paused||!granted,false,saved.snapshot);
  }).catch(()=>{});
})();

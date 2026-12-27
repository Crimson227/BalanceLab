(() => {
  // Both workspaces share one context, one rate limiter and one preference.
  if(parent!==window && location.ancestorOrigins?.[0]===location.origin && parent.labAudio){
    window.labAudio=parent.labAudio;
    labAudio.attach(document);
    return;
  }
  const native=window.desktopAudio;
  let enabled=native?.enabled??true,context,buffer,output,loading,last=-Infinity,serial=0;
  if(!native)try{enabled=localStorage.getItem('bl-sound')!=='off'}catch{}
  const clips={tap:0,on:1,off:2,open:3,done:4,warning:5,tab:6};
  const controls=new Set();
  const preview=new Audio('/launch.wav');
  function stopPreview(){preview.pause();preview.currentTime=0;}
  function ready(){
    if(!enabled||!window.AudioContext)return;
    try{
      if(!context){
        context=new AudioContext();
        output=context.createGain();output.connect(context.destination);
      }
      if(context.state==='suspended')context.resume().catch(()=>{});
      if(!loading)loading=fetch('/controls.wav').then(r=>r.arrayBuffer())
        .then(b=>context.decodeAudioData(b)).then(b=>buffer=b).catch(()=>{loading=null});
    }catch{}
  }
  function play(name){
    if(!enabled||!(name in clips))return;
    ready();
    const now=performance.now(),important=name==='done'||name==='warning';
    if(!important && now-last<85)return;
    const ticket=++serial;
    function start(){
      if(!enabled||!buffer||context.state!=='running'||ticket!==serial||performance.now()-now>180)return;
      try{
        const node=context.createBufferSource();
        node.buffer=buffer;
        node.connect(output);
        node.start(0,clips[name]*.32,.315);
        last=performance.now();
      }catch{}
    }
    if(buffer)start();else loading?.then(start);
  }
  function update(){
    for(const b of controls){
      b.parentNode.querySelector('.listen').disabled=!enabled;
      b.setAttribute('aria-checked',String(enabled));
      b.querySelector('span').textContent=enabled?'已开启':'已关闭';
    }
  }
  function toggle(){
    stopPreview();
    enabled=!enabled;
    ++serial;
    if(output)output.gain.setTargetAtTime(enabled?1:0,context.currentTime,.006);
    try{localStorage.setItem('bl-sound',enabled?'on':'off')}catch{}
    native?.setEnabled(enabled);
    update();
    if(enabled)play('on');
  }
  function attach(doc){
    const init=()=>{
      const mount=doc.getElementById('cgFileActions');
      if(!mount)return;
      const row=doc.createElement('div');
      row.className='bl-sound';
      row.innerHTML='<div>界面音效<small>启动动画、操作和计算反馈</small></div><button type="button" class="listen">试听启动音</button><button type="button" role="switch" aria-label="界面音效"><span></span><i></i></button>';
      mount.before(row);
      const listen=row.querySelector('.listen');
      listen.onclick=()=>{
        if(!preview.paused)return stopPreview();
        preview.play().catch(()=>{listen.textContent='无法播放'});
      };
      preview.onplay=()=>listen.textContent='停止试听';
      preview.onpause=()=>listen.textContent='试听启动音';
      row.closest('dialog')?.addEventListener('close',stopPreview);
      const b=row.querySelector('[role=switch]');controls.add(b);b.onclick=toggle;update();
    };
    if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',init,{once:true});else init();
    doc.addEventListener('pointerdown',ready,true);
    doc.addEventListener('keydown',e=>{
      if(!e.repeat&&['Enter',' ','Escape'].includes(e.key))ready();
      if(e.key==='Escape'&&doc.querySelector('dialog[open]'))play('off');
    },true);
    doc.addEventListener('change',e=>{
      if(!e.isTrusted)return;
      if(e.target.matches('input[type=checkbox],input[type=radio]'))play(e.target.checked?'on':'off');
      else if(e.target.matches('select,input[type=range]'))play('tab');
    },true);
    doc.addEventListener('click',e=>{
      if(!e.isTrusted)return;
      const b=e.target.closest('button,summary,a[download]');
      if(!b||b.disabled||b.closest('.bl-sound')||b.matches('[aria-current=page],[aria-pressed=true]'))return;
      if(b.matches('summary'))return play(b.parentElement.open?'off':'open');
      if(b.matches('#cgFiles,#tasks,#cgHome,#cgProjects,#cgFolderHome,[aria-haspopup]'))return play('open');
      if(b.matches('#close,#cgFileClose,[id$=Close]'))return play('off');
      if(b.closest('nav,#sections,#cgEntryMode'))return play('tab');
      if(b.matches('#cgSave,#cgCalculateSample,#go,#run'))return;
      if(b.id==='cgPrimary'&&/计算这场战斗|开始整体检查|重新检查|开始搜索/.test(b.textContent))return;
      play('tap');
    },true);
  }
  window.labAudio={play,attach,get enabled(){return enabled}};
  attach(document);
})();

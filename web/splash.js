(() => {
  const ink = '#181819', paper = '#f6f4ee', red = '#f44322';
  const clamp = x => Math.min(1, Math.max(0, x));
  const ease = x => { const v = clamp(x); return v*v*(3-2*v); };
  const out = x => 1-(1-clamp(x))**4;
  const duration = 2.82;
  const mark = [
    [[-14,9],[-5,-9],[1,-9],[-8,9]],
    [[-5,9],[4,-9],[10,-9],[1,9]],
    [[4,9],[9,-1],[14,9]]
  ];

  function draw(c,w,h,t) {
    const mid = w/2, y = h/2, u = Math.min(w,h), step = u/10;
    const fill = (color,x=0,top=0,width=w,height=h) => {
      c.fillStyle=color; c.fillRect(x,top,width,height);
    };
    function polygon(color,points) {
      c.beginPath();
      points.forEach(([x,y],i) => i ? c.lineTo(x,y) : c.moveTo(x,y));
      c.closePath();
      c.fillStyle=color;
      c.fill();
    }
    function dot(color,x,y,r) {
      c.beginPath(); c.arc(x,y,r,0,2*Math.PI); c.fillStyle=color; c.fill();
    }
    // A measured growth curve becomes the diagonal of the workshop mark.
    if (t < 1.58) {
      fill(ink);
      c.save();
      c.translate(mid,y);
      c.globalAlpha=out(t/.5);
      for(let i=-Math.ceil(mid/step);i<=mid/step;i++) {
        fill('#2d2c2a',Math.round(i*step),-y,1,h);
        for(let j=-Math.floor(y/step);j<=y/step;j++) {
          if(!i) fill('#2d2c2a',-mid,Math.round(j*step),w,1);
          fill('#5a554e',i*step-1,j*step-1,2,2);
        }
        fill('#aaa296',i*step,-3,1,7);
      }
      fill('#625e55',-mid,0,w,1);
      const tip = -mid+(mid+u*.22)*ease(t/.91);
      const curve = x => .31*u*Math.tanh(-6.45*x/u);
      const cy = curve(tip);
      c.strokeStyle=red; c.lineWidth=Math.max(3,u*.007); c.beginPath();
      for(let x=-mid;x<tip;x+=2) c.lineTo(x,curve(x));
      c.lineTo(tip,cy); c.stroke();
      for(let i=-3;i<=2;i++) {
        const x=i*.2*u;
        if(x<tip) dot(paper,x,curve(x),u*.007);
      }
      fill('#f3b143',tip,-y,1,h);
      dot('#ffb333',tip,cy,u*.019);
      dot(ink,tip,cy,u*.008);
      c.restore();
    }
    // A full-bleed colour pass, followed by the three pieces locking together.
    const sweep = ease((t-.74)/.83);
    const cut = -h*.27+(w+.54*h)*sweep;
    if (sweep===1) fill(paper);
    else if(sweep>0) {
      for(const [color,d] of [['#ffad30',.18],[red,.10],[paper,0]]) {
        const x = cut+d*u;
        polygon(color,[[-1,-1],[x+h*.25,-1],[x-h*.25,h+1],[-1,h+1]]);
      }
    }
    if (t<.55) return;
    const shrink = ease((t-1.14)/.92);
    const lock = out((t-1.90)/.57);
    const size = Math.min(w/7.65,h*.142);
    const fontSize = size*.875;
    c.font='bold '+fontSize+'px Georgia, "Times New Roman", serif';
    const title='BalanceLab';
    const gap=-fontSize*.046;
    const widths=Array.from(title,ch=>c.measureText(ch).width+gap);
    const textWidth=widths.reduce((a,b)=>a+b,0)-gap;
    const offset = size*.245;
    const center = mid-lock*(textWidth+offset)/2;
    const scale = Math.exp((1-shrink)*Math.log(Math.max(w/22,h/13))+shrink*Math.log(size/28));
    c.save();
    c.translate(center,y);
    c.scale(scale,scale);
    mark.forEach((points,i)=>{
      const fly=(1-ease((t-.55-i*.103)/.58))*(16+h/scale);
      c.save();
      c.translate(-fly*.5,fly);
      polygon([red,'#ff752f','#ffb333'][i],points);
      c.globalAlpha=ease((t-1.42)/.56);
      polygon('#ba3323',points);
      c.restore();
    });
    c.restore();
    if(lock>0) {
      c.save();
      let x=center+size/2+offset;
      const metrics=c.measureText(title);
      const baseline=y+(metrics.actualBoundingBoxAscent-metrics.actualBoundingBoxDescent)/2;
      c.fillStyle=ink;
      c.beginPath(); c.rect(x-2,y-size,size*7,size*2); c.clip();
      for(let i=0;i<title.length;i++) {
        const a=out((t-1.93-.023*i)/.39);
        c.globalAlpha=a;
        c.fillText(title[i],x+size*.31*(1-a),baseline);
        x+=widths[i];
      }
      c.restore();
    }
  }
  if (typeof module !== 'undefined' && typeof document==='undefined') {
    module.exports={draw,duration};
    return;
  }
  const native = location.protocol==='file:';
  if (!native && /Electron\//.test(navigator.userAgent)) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!native && (reduced || performance.getEntriesByType('navigation')[0]?.type==='reload')) return;
  const screen=document.createElement('canvas');
  const ctx=screen.getContext('2d',{alpha:false});
  if(!ctx) return;
  screen.setAttribute('role','status');
  screen.setAttribute('aria-label','正在启动数值工坊');
  screen.style.cssText='position:fixed;inset:0;width:100%;height:100%;z-index:2147483647;background:'+ink;
  document.body.append(screen);
  const start=performance.now();
  let cue;
  if(!reduced && (native ? new URLSearchParams(location.search).get('sound')!=='off' : window.labAudio?.enabled)){
    cue=new Audio('launch.wav');
    cue.addEventListener('canplay',()=>{
      if(!cue)return;
      const elapsed=(performance.now()-start)/1000;
      if(elapsed>.15)cue.currentTime=Math.min(elapsed,duration);
      if(elapsed<.45)cue.play().catch(()=>{});
    },{once:true});
  }
  function silence(){
    if(cue){cue.pause();cue=null;}
  }
  let ready=false, skipped=reduced, frame, timeout, resolve;
  const done=new Promise(r=>{resolve=r;});
  function paint(now) {
    const ratio=Math.min(devicePixelRatio,2);
    const w=innerWidth,h=innerHeight;
    if(w && h) {
      if(screen.width!==Math.round(w*ratio)) screen.width=Math.round(w*ratio);
      if(screen.height!==Math.round(h*ratio)) screen.height=Math.round(h*ratio);
      ctx.setTransform(ratio,0,0,ratio,0,0);
      draw(ctx,w,h,skipped?duration:(now-start)/1000);
    }
    if(!skipped && now-start<duration*1000) frame=requestAnimationFrame(paint);
  }
  const resize=()=>{cancelAnimationFrame(frame);paint(performance.now());};
  function remove() {
    silence();
    clearTimeout(timeout);
    cancelAnimationFrame(frame);
    window.removeEventListener('resize',resize);
    window.removeEventListener('keydown',escape);
    screen.remove();
    resolve();
  }
  function skip() {
    silence();
    skipped=true;
    if(ready) remove();
    else resize();
  }
  function escape(e){ if(e.key==='Escape') skip(); }
  function finish() {
    ready=true;
    if(skipped) remove();
    else {
      clearTimeout(timeout);
      timeout=setTimeout(()=>{
        if (!screen.animate) return remove();
        screen.animate([{opacity:1},{opacity:0}],{duration:320,easing:'ease-out'}).finished.then(remove,remove);
      },Math.max(0,duration*1000-performance.now()+start));
    }
    return done;
  }
  screen.onclick=skip;
  window.addEventListener('keydown',escape);
  window.addEventListener('resize',resize);
  resize();
  if(native) window.workshopReady=finish;
  else {
    window.addEventListener('load',finish,{once:true});
    timeout=setTimeout(remove,10000);
  }
})();

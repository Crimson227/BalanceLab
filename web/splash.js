(() => {
  const native = location.protocol === 'file:';
  if (!native && /Electron\//.test(navigator.userAgent)) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!native && (reduced || performance.getEntriesByType('navigation')[0]?.type === 'reload')) return;
  const start = performance.now();
  const screen = document.createElement('div');
  screen.setAttribute('role', 'status');
  screen.setAttribute('aria-label', '正在启动数值工坊');
  const root = screen.attachShadow({mode:'open'});
  root.innerHTML = `
    <style>
      :host{position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;
        background:#08090b;color:#fafafa;cursor:default;user-select:none}
      div{display:grid;justify-items:center;transform:translateY(-2vh)}
      svg{width:clamp(78px,10vw,112px);overflow:visible;fill:currentColor}
      path{animation:arrive .73s cubic-bezier(.2,.75,.22,1) backwards}
      path:nth-child(2){animation-delay:.095s}
      path:nth-child(3){animation-delay:.19s}
      @keyframes arrive{from{opacity:0;transform:translate(-2px,4px);filter:blur(1.6px)}}
      span{margin-top:44px;width:clamp(154px,18vw,216px);height:4px;background:#353639;border-radius:6px;overflow:hidden}
      i{display:block;height:100%;border-radius:inherit;background:currentColor;
        transform-origin:left;transform:scaleX(.12);transition:transform .38s cubic-bezier(.22,.7,.38,1)}
      @media(prefers-reduced-motion:reduce){path,i{animation:none;transition:none}}
    </style>
    <div><svg viewBox="0 0 30 26" aria-hidden="true">
      <path d="M1 22 10 4h6L7 22z"/><path d="M10 22 19 4h6l-9 18z"/><path d="M19 22 24 12l5 10z"/>
    </svg><span><i></i></span></div>`;
  document.body.append(screen);
  const bar = root.querySelector('i');
  let ready = false, skipped = false;
  const progress = value => { bar.style.transform = 'scaleX(' + value + ')'; };
  const wait = ms => new Promise(resolve => setTimeout(resolve, Math.max(0, ms)));
  const skip = () => { skipped = true; if (ready) screen.remove(); };
  screen.onclick = skip;
  const escape = e => { if (e.key === 'Escape') skip(); };
  window.addEventListener('keydown', escape);
  async function finish() {
    ready = true;
    if (!reduced && !skipped) {
      await wait(790 - (performance.now() - start));
      progress(1);
      await wait(450);
      if (screen.isConnected) await screen.animate([{opacity:1},{opacity:0}],{duration:380,easing:'ease-in-out'}).finished;
    }
    window.removeEventListener('keydown', escape);
    screen.remove();
  }
  if (native) {
    window.engineReady = () => progress(.65);
    window.workshopReady = finish;
  } else {
    window.addEventListener('DOMContentLoaded', () => progress(.65), {once:true});
    window.addEventListener('load', finish, {once:true});
    setTimeout(() => screen.remove(), 8000);
  }
})();

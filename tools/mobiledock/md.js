/* ================= mobile dock (phone, in a room) =================
   The screen sits on top and a chat dock is fixed below it, so the line input never scrolls away.
   스탠딩 has two dock tabs, 말하기 (the standing line bar: faces, effect chips, speaker, line) and 잡담 (the 잡담 panel);
   every other screen shows 잡담 only. The dock only re-seats the tool's own line bar and 잡담 panel (CSS, md.css),
   so their handlers stay as they are. Same switch as the game-feel layer: localStorage vp.gf='0' keeps the old layout. */
(()=>{
const MQ=matchMedia('(max-width:760px)');
const gfOn=()=>{try{return localStorage.getItem('vp.gf')!=='0'}catch(e){return true}};
const inRoom=()=>{try{return !!(S.settings.room&&document.querySelector('#app .pl-top'))}catch(e){return false}};
const on=()=>MQ.matches&&gfOn()&&inRoom()&&typeof PL!=='undefined'&&!!PL.ui;
let want='talk';// the dock tab chosen on 스탠딩 (other screens always show 잡담)
let lastSig='';
function dock(){
  const host=document.querySelector('#app .pl');if(!host)return null;
  let d=document.getElementById('vpDock');
  if(!d||d.parentElement!==host){d?.remove();d=document.createElement('nav');d.id='vpDock';d.setAttribute('aria-label','대화 패널');
    d.innerHTML='<button type="button" data-k="talk">말하기</button><button type="button" data-k="ooc">잡담<i></i></button>';
    d.addEventListener('click',e=>{const b=e.target.closest('[data-k]');if(!b)return;want=b.dataset.k;sync()});host.append(d)}
  return d}
function layout(talk){
  const R=document.documentElement,vv=window.visualViewport,vh=vv?vv.height:innerHeight,top0=vv?vv.offsetTop:0;
  const kb=innerHeight-vh-top0>120;// on-screen keyboard (it shrinks the visual viewport only)
  R.classList.toggle('vp-md-kb',kb);
  const mini=document.getElementById('plMini'),miniH=!kb&&mini&&mini.getClientRects().length?mini.offsetHeight:0;
  const hdr=document.querySelector('#app .pl-top')?.offsetHeight||0;
  const tabs=40,dockH=Math.round(Math.max(170,vh*(kb?.6:talk?.5:.42)));
  const bot=Math.max(0,innerHeight-(top0+vh))+miniH,top=innerHeight-bot-dockH;
  const sig=[hdr,tabs,dockH,bot,top,kb].join();if(sig===lastSig)return;lastSig=sig;
  R.style.setProperty('--md-hdr',hdr+'px');R.style.setProperty('--md-tabs',tabs+'px');R.style.setProperty('--md-dock',dockH+'px');
  R.style.setProperty('--md-bot',bot+'px');R.style.setProperty('--md-top',top+'px');R.style.setProperty('--md-main',Math.max(90,top-hdr)+'px');
  dispatchEvent(new Event('resize'));// stages re-fit (the tool's own resize handlers)
}
let busy=false;
function sync(){
  if(busy)return;busy=true;
  try{
    const R=document.documentElement,o=on();
    if(!o){if(R.classList.contains('vp-md')){R.classList.remove('vp-md','vp-md-ooc','vp-md-talk','vp-md-on-talk','vp-md-kb','vp-md-watch');lastSig='';document.getElementById('vpDock')?.remove();dispatchEvent(new Event('resize'))}return}
    R.classList.add('vp-md');
    const d=dock();if(!d)return;
    const talk=PL.tab==='talk',ooc=!talk||want==='ooc';
    R.classList.toggle('vp-md-on-talk',talk);R.classList.toggle('vp-md-ooc',ooc);R.classList.toggle('vp-md-talk',!ooc);
    d.classList.toggle('one',!talk);
    // battle held upright: watch only (the battle controls are hidden by md.css); sideways the phone is wider than 760px and plays as usual
    const watch=PL.tab==='battle';R.classList.toggle('vp-md-watch',watch);
    if(watch){const st=document.getElementById('btStage');if(st&&!st.querySelector(':scope>#vpWatch')){const w=document.createElement('div');w.id='vpWatch';w.innerHTML='<b>관전 중</b> · 폰을 가로로 돌리면 직접 조작';st.append(w)}}
    d.querySelectorAll('[data-k]').forEach(b=>{const x=(b.dataset.k==='ooc')===ooc;b.classList.toggle('on',x);b.setAttribute('aria-pressed',String(x))});
    // the 잡담 panel draws its list only while it is "open": open it while the dock shows it
    if(!!PL.ui.ooc!==ooc){PL.ui.ooc=ooc;try{plSaveUI()}catch(e){}PL.oocJump=true;try{plOocPaint();plMini()}catch(e){}}
    const n=ooc?0:(PL.oocUnread||0),i=d.querySelector('i'),t=n?(n>99?'99+':String(n)):'';if(i.textContent!==t)i.textContent=t;
    layout(talk);
  }catch(e){console.warn('[mobile dock]',e)}finally{busy=false}
}
if(typeof plPaint==='function'){const p0=plPaint;plPaint=function(){const out=p0.apply(this,arguments);sync();return out}}
if(typeof plOocPaint==='function'){const o0=plOocPaint;plOocPaint=function(){const out=o0.apply(this,arguments);if(!busy)sync();return out}}
// a 잡담 line sent from the dock keeps the keyboard; Shift+Z / the old toggle switch the dock tab instead of hiding the panel
if(typeof A!=='undefined'&&A.plOocToggle){const t0=A.plOocToggle;A.plOocToggle=function(){if(!on())return t0.apply(this,arguments);if(PL.tab==='talk'){want=want==='ooc'?'talk':'ooc';sync()}}}
addEventListener('resize',()=>{if(on())layout(PL.tab==='talk')});
window.visualViewport?.addEventListener('resize',()=>{if(on())layout(PL.tab==='talk')});
MQ.addEventListener?.('change',sync);
setInterval(sync,700);// entering / leaving a room, the shell being rebuilt
window.__VP_md={sync,get want(){return want},set want(v){want=v;sync()}};
})();
/* ================= end mobile dock */

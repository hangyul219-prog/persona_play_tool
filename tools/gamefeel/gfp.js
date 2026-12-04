/* ================= game feel (Persona play): web chrome out, a pause menu in */
// In a room the small top-right web buttons (room · connection · GM · BGM · tutorial · settings · exit), the floating
// 「접기」 tab and the key-hint boxes are hidden; Esc opens a pause menu drawn with the battle card stack's own art
// (the #vdUI card rules are cloned for #vpMenu at start, so P3/P4/P5 look the same as the action cards). Every menu item
// clicks the real (hidden) button, so all existing handlers stay in charge. localStorage vp.gf='0' brings the old layout back.
(()=>{
const ON=()=>{try{return localStorage.getItem('vp.gf')!=='0'}catch(e){return true}};
const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const G={menu:null,sel:0,items:[],cloned:false};
// the card look: copy every #vdUI rule as a #vpMenu rule (no art is duplicated: the card pictures are html-level variables)
function clone(){if(G.cloned)return;const out=[];
  for(const sh of document.styleSheets){let rs;try{rs=sh.cssRules}catch(e){continue}
    const walk=(L,wrap)=>{for(const r of L){if(r.cssRules&&r.conditionText!=null){walk(r.cssRules,x=>wrap(`@media ${r.conditionText}{${x}}`));continue}
      if(r.selectorText&&r.selectorText.includes('#vdUI'))out.push(wrap(r.cssText.split('#vdUI').join('#vpMenu')))}};
    walk(rs,x=>x)}
  if(!out.length)return;const st=document.createElement('style');st.id='vp-gf-clone';st.textContent=out.join('\n');
  document.getElementById('vp-gf-css')?.before(st);G.cloned=true}// before our own rules, so the menu layout below wins
const inRoom=()=>{try{return !!(S.settings.room&&document.querySelector('.pl-top'))}catch(e){return false}};
const typing=t=>t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
// anything else that Esc already closes, or a screen that owns the keyboard
const busy=()=>{try{return (typeof M!=='undefined'&&M.open)||(typeof DV!=='undefined'&&DV.open)||(typeof CHAT!=='undefined'&&CHAT.open)||(typeof TOUR!=='undefined'&&TOUR.on)||
  (typeof PL!=='undefined'&&(PL.talkLog||PL.ui?.ooc))||!!window.__VP_bhud?.H?.menu||document.body.classList.contains('vgx-con-open')||[...document.querySelectorAll('#gx-guide,#gx-spot,[class^=gg-]')].some(e=>e.checkVisibility?.())||
  !!document.querySelector('#vr,.gate,#wizroot,.modal-bg.on,.modal.on,.vp11-ov')}catch(e){return true}};
const click=s=>{const b=document.querySelector(s);if(b){b.click();return true}return false};
const net=()=>[...document.querySelectorAll('#plRight .pl-chip')].map(c=>c.textContent.trim()).find(t=>/연결|오프라인/.test(t))||'';
const TABEN={talk:'SCENE',battle:'BATTLE',town:'TOWN MAP',cal:'CALENDAR'};
function items(){const gm=(()=>{try{return plIsGM()}catch(e){return false}})(),room=(()=>{try{return S.settings.room}catch(e){return ''}})();return[
  ['RESUME','계속하기','',()=>{}],
  // screens (the hidden top tab row) and this screen's GM tool row, each card clicks the real hidden button
  ...[...document.querySelectorAll('#plTabs .pl-tab:not([disabled]):not(.vt-go)')].map(b=>[TABEN[b.dataset.v]||'ARCHIVE',b.textContent.trim(),b.classList.contains('on')?'지금 화면':'',()=>b.click()]),
  ...[...document.querySelectorAll('#plTabs .vt-go:not([disabled])')].map(b=>['SHOW ALL',b.textContent.replace(/^[●»>\s]+/,'').trim(),'',()=>b.click()]),
  ...[...document.querySelectorAll(document.documentElement.classList.contains('vp-md-watch')?'.tk-tools button':'.tk-tools button,.bx-tools button')].filter(b=>b.getClientRects().length&&!b.disabled&&b.dataset.a!=='plTalkLog').map(b=>[gm?'GM TOOL':'TOOL',b.textContent.trim(),'',()=>b.click()]),
  ['CHAT','잡담','Shift+Z',()=>A.plOocToggle()],
  // the stage's 📜 기록 button opens this same log, so it is folded into this one card
  ['LOG','대화 기록','Shift+X',()=>{if(PL.tab!=='talk'){PL.talkLog=true;A.plTab({dataset:{v:'talk'}})}else A.plTalkLog()}],
  ['BGM','배경음악','',()=>click('[data-a=plBgm]')],
  ['HELP','튜토리얼','',()=>click('.gx-guide-btn')],
  ['ONLINE','연결 · 방 '+esc(room),esc(net()),()=>click('[data-a=plSettings]')],
  gm&&['GM','GM 도구','',()=>click('[data-a=vgxGm]')],
  ['SETTINGS','설정','',()=>click('[data-a=plSettings]')],
  ['CLASSIC','예전 화면으로','',()=>{try{localStorage.setItem('vp.gf','0')}catch(e){}location.reload()}],
  ['EXIT','나가기','',()=>click('[data-a=plExit]')]].filter(Boolean)}
function paint(){const m=G.menu;if(!m)return;
  m.querySelectorAll('.vc').forEach((c,i)=>{const d=i-G.sel,a=Math.abs(d);c.classList.toggle('on',!d);c.dataset.dist=String(Math.min(a,3));
    c.style.transform=`translate(${-a*a*3}px,calc(${d*74}px - 50%)) rotate(-6deg) scale(${d?1-a*.04:1.06})`;c.style.opacity=a>3?0:1;c.style.pointerEvents=a>3?"none":"";c.style.zIndex=String(20-a)})}
function open(){clone();close();G.items=items();G.sel=0;const m=document.createElement('div');m.id='vpMenu';m.className='vp-gf-menu';
  m.innerHTML=`<div class="vp-gf-dim"></div><div class="vd-back"></div><div class="vd-head"><small>PAUSE</small><b>MENU</b></div><div class="vd-cards">${G.items.map(([en,ko,k],i)=>`<div class="vc" data-i="${i}"><span class="vc-no">${String(i+1).padStart(2,'0')}</span><span class="vc-kind">${en}</span><b class="vc-t">${ko}</b><span class="vc-sub">${k}</span></div>`).join('')}</div>`;
  m.addEventListener('click',e=>{const c=e.target.closest('.vc');if(!c){if(e.target.classList.contains('vp-gf-dim'))close();return}const i=+c.dataset.i;if(i===G.sel)pick();else{G.sel=i;paint()}});
  m.addEventListener('wheel',e=>{e.preventDefault();move(e.deltaY>0?1:-1)},{passive:false});
  document.body.append(m);G.menu=m;paint()}
function close(){G.menu?.remove();G.menu=null}
function move(n){G.sel=(G.sel+n+G.items.length)%G.items.length;paint()}
function pick(){const it=G.items[G.sel];close();it&&it[3]()}
addEventListener('keydown',e=>{if(e.isComposing||!ON())return;
  if(G.menu){if(e.key==='Escape')close();else if(e.key==='ArrowDown'||e.key==='ArrowUp')move(e.key==='ArrowDown'?1:-1);else if(e.key==='Enter'||e.key===' ')pick();
    e.preventDefault();e.stopImmediatePropagation();return}
  if(e.key==='Escape'&&inRoom()&&!(typing(e.target)&&e.target.value)&&!busy()&&!document.fullscreenElement){e.preventDefault();e.stopImmediatePropagation();e.target.blur?.();open()}/* an empty, auto-focused line box doesn't block the menu; a half-written line does */},true);
// in-room flag drives the CSS that hides the web chrome; the MENU button takes the place of the hidden buttons
setInterval(()=>{const on=ON()&&inRoom();
  for(const c of document.querySelectorAll('#plRight .pl-chip'))c.classList.toggle('vp-gf-keep',/오프라인/.test(c.textContent));
  {const r=document.getElementById('plRight');if(r&&!ON()&&inRoom()&&!r.querySelector('.vp-gf-back')){const b=document.createElement('button');b.type='button';b.className='pl-chip vp-gf-back';b.textContent='게임 화면';b.onclick=()=>{try{localStorage.removeItem('vp.gf')}catch(x){}location.reload()};r.append(b)}}document.documentElement.classList.toggle('vp-gf',on);if(!on&&G.menu)close();
  const r=document.getElementById('plRight');if(r&&!r.querySelector('.vp-gf-btn')){const b=document.createElement('button');b.type='button';b.className='vp-gf-btn';b.innerHTML='<b>MENU</b><small>ESC</small>';b.onclick=open;r.append(b)}},500);
// 잡담: scrolling up to read must win over the "jump to newest after my send" flag (it could stay on and yank the reader down on the next line)
document.addEventListener('scroll',e=>{const L=e.target;if(L&&L.id==='ocList'&&typeof PL!=='undefined'&&L.scrollHeight-L.scrollTop-L.clientHeight>60)PL.oocJump=false},true);
window.__VP_gf={open,close,get menu(){return G.menu},get sel(){return G.sel}};
})();
/* ================= end game feel */

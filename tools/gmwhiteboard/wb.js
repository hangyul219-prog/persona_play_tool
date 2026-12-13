/* GM 계획 화이트보드 — 시트 GM 보드 탭 아래 + 플레이툴 GM 콘솔(진행 탭)에서 크게 열기
   메모 카드(끌기 · 크기 · 색) · 펜 · 지우개 · 여러 장 · 되돌리기 · 확대 · 파일 저장/불러오기
   저장: 이 기기 브라우저(localStorage 'vwb.v1.<아이디>'). 방(Firebase)에는 올리지 않아 플레이어에게 안 보인다. */
(()=>{
'use strict';
if(window.__VWB||typeof PANES==='undefined'||typeof render!=='function')return;window.__VWB=1;
const W=2400,H=1500,MAXP=12,MAXC=200,MAXS=1500,ZS=[.4,.6,.8,1,1.25,1.5];
const INK={w:'#f4f1ea',y:'#ffd166',p:'#ff7aa8',b:'#5cc8ff',g:'#6ff0b0',v:'#b996ff'};
const NAME={w:'흰색',y:'노랑',p:'분홍',b:'파랑',g:'초록',v:'보라',n:'투명 (글자만)'};
const CARDC=['y','p','b','g','v','w','n'];
const say=(m,bad)=>{try{toast(m,bad?1:0)}catch(_){}};
const me=()=>{try{return ME()||'_'}catch(_){return '_'}};
const uid=()=>Math.random().toString(36).slice(2,9)+Date.now().toString(36).slice(-3);
const num=(v,lo,hi,d)=>{v=+v;return Number.isFinite(v)?Math.min(hi,Math.max(lo,v)):d};
const blank=n=>({id:uid(),name:n||'계획 1',cards:[],strokes:[]});
function clean(raw){
  const pages=[],ids=new Set();
  (Array.isArray(raw&&raw.pages)?raw.pages:[]).slice(0,MAXP).forEach((p,i)=>{
    if(!p||typeof p!=='object')return;
    let id=String(p.id||'').slice(0,24)||uid();if(ids.has(id))id=uid();ids.add(id);
    const cards=(Array.isArray(p.cards)?p.cards:[]).slice(0,MAXC).filter(c=>c&&typeof c==='object').map(c=>({id:String(c.id||'').slice(0,24)||uid(),x:num(c.x,0,W-60,40),y:num(c.y,0,H-40,40),w:num(c.w,90,900,210),h:num(c.h,60,900,140),c:CARDC.includes(c.c)?c.c:'y',t:String(c.t==null?'':c.t).slice(0,4000)}));
    const strokes=(Array.isArray(p.strokes)?p.strokes:[]).slice(0,MAXS).filter(s=>s&&typeof s==='object').map(s=>{const d=(Array.isArray(s.d)?s.d:[]).slice(0,8000).map(v=>Math.round(num(v,-40,W+40,0)));if(d.length%2)d.pop();return{id:String(s.id||'').slice(0,24)||uid(),c:INK[s.c]?s.c:'w',w:num(s.w,1,24,3),d}}).filter(s=>s.d.length>=4);
    pages.push({id,name:String(p.name||('계획 '+(i+1))).slice(0,30),cards,strokes});
  });
  if(!pages.length)pages.push(blank());
  const cur=pages.some(p=>p.id===(raw&&raw.cur))?raw.cur:pages[0].id;
  return{v:1,cur,pages};
}
const ST={data:null,key:'',tool:'sel',col:'y',ink:'w',size:3,z:1,sel:null,undo:[],redo:[],root:null,ov:null,saveT:0,big:false,menu:false,typing:null,act:null};
const KEY=()=>'vwb.v1.'+me();
function load(){const k=KEY();if(ST.data&&ST.key===k)return false;if(ST.saveT)saveNow();ST.key=k;let raw=null;try{raw=JSON.parse(localStorage.getItem(k)||'null')}catch(_){}ST.data=clean(raw);ST.undo=[];ST.redo=[];ST.sel=null;return true}
function saveNow(){clearTimeout(ST.saveT);ST.saveT=0;if(!ST.data||!ST.key)return;try{localStorage.setItem(ST.key,JSON.stringify(ST.data))}catch(_){say('화이트보드를 저장할 공간이 부족해요. ⋯ 메뉴의 파일로 저장을 써 주세요',1)}}
function saveSoon(){clearTimeout(ST.saveT);ST.saveT=setTimeout(saveNow,350)}
addEventListener('pagehide',()=>{if(ST.saveT)saveNow()});
const page=()=>ST.data.pages.find(p=>p.id===ST.data.cur)||ST.data.pages[0];
const cardOf=id=>page().cards.find(c=>c.id===id);
function snap(){ST.undo.push(JSON.stringify(ST.data));if(ST.undo.length>30)ST.undo.shift();ST.redo=[]}
function back(from,to){if(!from.length)return;to.push(JSON.stringify(ST.data));ST.data=clean(JSON.parse(from.pop()));ST.sel=null;ST.typing=null;saveSoon();paint()}

/* ---------- DOM ---------- */
const $q=(s,el=ST.root)=>el.querySelector(s);
const tb=(w,label,title,extra='')=>`<button type="button" class="vwb-b" data-w="${w}" title="${title}" aria-label="${title}" ${extra}>${label}</button>`;
function build(){
  const r=document.createElement('div');r.className='vwb';r.tabIndex=-1;
  r.innerHTML=`<div class="vwb-top">
    <div class="vwb-pages" role="tablist" aria-label="화이트보드 장"></div>
    <div class="vwb-tools">
      <div class="vwb-grp" role="group" aria-label="도구">${tb('tool:sel','↖ 선택','선택 · 메모 옮기기')}${tb('tool:memo','🗒 메모','메모 붙이기')}${tb('tool:pen','✎ 펜','펜으로 그리기')}${tb('tool:era','⌫ 지우개','선 지우기')}</div>
      <div class="vwb-grp vwb-sw" role="group" aria-label="색">${CARDC.map(k=>tb('col:'+k,`<i class="sw-${k}"></i>`,NAME[k])).join('')}</div>
      <div class="vwb-grp vwb-sz" role="group" aria-label="펜 굵기">${tb('size:2','<i style="width:4px;height:4px"></i>','가는 펜')}${tb('size:4','<i style="width:7px;height:7px"></i>','보통 펜')}${tb('size:9','<i style="width:12px;height:12px"></i>','굵은 펜')}</div>
      <div class="vwb-grp" role="group" aria-label="되돌리기">${tb('undo','↶','되돌리기 (Ctrl+Z)')}${tb('redo','↷','다시 하기 (Ctrl+Y)')}</div>
      <div class="vwb-grp" role="group" aria-label="확대">${tb('zout','−','축소')}${tb('z1','100%','100%로')}${tb('zin','＋','확대')}</div>
      <div class="vwb-grp vwb-end">${tb('menu','⋯','더 보기',' aria-haspopup="true"')}${tb('big','⛶ 크게','크게 보기')}</div>
    </div></div>
    <div class="vwb-menu" hidden role="menu">
      ${tb('ren','✎ 이 장 이름 바꾸기','이 장 이름 바꾸기')}${tb('shadows','👁 GM 보드 섀도를 메모로','GM 보드의 섀도를 메모로 붙이기')}
      ${tb('clr','🧹 이 장 비우기','이 장의 메모와 그림 모두 지우기')}${tb('delpage','🗑 이 장 삭제','이 장 삭제')}
      <hr>${tb('exp','📤 파일로 저장','모든 장을 파일로 저장')}${tb('imp','📥 파일 불러오기','파일의 장을 추가')}
    </div>
    <div class="vwb-vp"><div class="vwb-sf"><div class="vwb-in"><div class="vwb-cards"></div><svg class="vwb-ink" viewBox="0 0 ${W} ${H}" aria-hidden="true"></svg></div></div></div>
    <div class="vwb-tip" aria-live="polite"></div>
    <input type="file" accept=".json,application/json" hidden>`;
  r.addEventListener('click',onClick);
  r.addEventListener('dblclick',onDbl);
  r.addEventListener('pointerdown',onDown);
  r.addEventListener('keydown',onKey);
  r.addEventListener('input',onInput);
  r.addEventListener('focusin',ev=>{const t=ev.target.closest('.vwb-card textarea');if(!t)return;const id=t.closest('.vwb-card').dataset.id;if(ST.typing!==id){snap();ST.typing=id}select(id)});
  r.addEventListener('focusout',ev=>{if(ev.target.closest('.vwb-card textarea'))ST.typing=null});
  $q('input[type=file]',r).addEventListener('change',onFile);
  ST.root=r;return r;
}
function ensure(){if(!ST.root)build();return ST.root}

const TIPS={sel:'빈 곳을 두 번 누르면 메모 · 메모 윗줄을 끌어 옮기고, 오른쪽 아래 모서리로 크기 조절 · 고른 메모는 Delete로 지워요',memo:'메모를 놓을 곳을 누르세요',pen:'끌어서 그려요 · 색과 굵기는 위에서 골라요',era:'지울 선 위를 문지르세요'};
function paint(){
  const r=ST.root;if(!r||!ST.data)return;const P=page();
  r.className='vwb t-'+ST.tool+(ST.big?' big':'');
  // pages
  const pg=$q('.vwb-pages');pg.textContent='';
  ST.data.pages.forEach(p=>{const b=document.createElement('button');b.type='button';b.className='vwb-pg'+(p.id===P.id?' on':'');b.dataset.w='page:'+p.id;b.setAttribute('role','tab');b.setAttribute('aria-selected',String(p.id===P.id));b.title=p.id===P.id?'두 번 누르면 이름 바꾸기':'이 장 열기';b.textContent=p.name;pg.appendChild(b)});
  if(ST.data.pages.length<MAXP){const a=document.createElement('button');a.type='button';a.className='vwb-pg add';a.dataset.w='addpage';a.title='새 장';a.setAttribute('aria-label','새 장 만들기');a.textContent='＋';pg.appendChild(a)}
  // tool states
  r.querySelectorAll('[data-w^="tool:"]').forEach(b=>b.classList.toggle('on',b.dataset.w==='tool:'+ST.tool));
  const cur=ST.tool==='pen'?ST.ink:(ST.sel&&cardOf(ST.sel)?cardOf(ST.sel).c:ST.col);
  r.querySelectorAll('[data-w^="col:"]').forEach(b=>{const k=b.dataset.w.slice(4);b.classList.toggle('on',k===cur);b.hidden=ST.tool==='pen'&&k==='n'});
  r.querySelectorAll('[data-w^="size:"]').forEach(b=>b.classList.toggle('on',+b.dataset.w.slice(5)===ST.size));
  $q('.vwb-sz').hidden=ST.tool!=='pen'&&ST.tool!=='era';
  $q('[data-w="undo"]').disabled=!ST.undo.length;$q('[data-w="redo"]').disabled=!ST.redo.length;
  $q('[data-w="z1"]').textContent=Math.round(ST.z*100)+'%';
  $q('[data-w="zout"]').disabled=ST.z<=ZS[0];$q('[data-w="zin"]').disabled=ST.z>=ZS[ZS.length-1];
  const bg=$q('[data-w="big"]');bg.textContent=ST.big?'✕ 닫기':'⛶ 크게';bg.title=ST.big?'닫기 (Esc)':'크게 보기';bg.setAttribute('aria-label',bg.title);
  $q('[data-w="delpage"]').disabled=ST.data.pages.length<2;
  $q('.vwb-menu').hidden=!ST.menu;$q('[data-w="menu"]').setAttribute('aria-expanded',String(ST.menu));
  $q('.vwb-tip').textContent=TIPS[ST.tool]+' · 이 기기 브라우저에만 저장돼요 (플레이어에게 안 보임)';
  // surface
  const sf=$q('.vwb-sf'),inn=$q('.vwb-in');sf.style.width=W*ST.z+'px';sf.style.height=H*ST.z+'px';inn.style.transform=`scale(${ST.z})`;
  // cards
  const box=$q('.vwb-cards'),keep=document.activeElement;
  const have=new Map([...box.children].map(el=>[el.dataset.id,el]));
  P.cards.forEach(c=>{let el=have.get(c.id);have.delete(c.id);if(!el){el=cardEl(c);}
    el.className='vwb-card c-'+c.c+(c.id===ST.sel?' sel':'');Object.assign(el.style,{left:c.x+'px',top:c.y+'px',width:c.w+'px',height:c.h+'px'});
    const ta=el.querySelector('textarea');if(ta.value!==c.t&&ta!==keep)ta.value=c.t;if(el.parentNode!==box)box.appendChild(el)});
  have.forEach(el=>el.remove());
  // ink
  const svg=$q('.vwb-ink');svg.textContent='';
  P.strokes.forEach(s=>svg.appendChild(pathEl(s)));
  if(keep&&r.contains(keep)&&document.activeElement!==keep)keep.focus({preventScroll:true});
}
function cardEl(c){const el=document.createElement('div');el.dataset.id=c.id;
  el.innerHTML='<div class="vwb-grip" title="끌어서 옮기기"><span aria-hidden="true">⠿</span><button type="button" data-w="cdel" title="메모 지우기" aria-label="메모 지우기">✕</button></div><textarea maxlength="4000" placeholder="메모" aria-label="메모 내용"></textarea><i class="vwb-rs" title="크기 조절"></i>';
  el.querySelector('textarea').value=c.t;return el}
const SVGNS='http://www.w3.org/2000/svg';
function pathD(d){if(d.length<4)return '';let s=`M${d[0]} ${d[1]}`;if(d.length===4)return s+`L${d[2]} ${d[3]}`;
  for(let i=2;i<d.length-2;i+=2){const mx=(d[i]+d[i+2])/2,my=(d[i+1]+d[i+3])/2;s+=`Q${d[i]} ${d[i+1]} ${mx} ${my}`}
  return s+`L${d[d.length-2]} ${d[d.length-1]}`}
function pathEl(s){const p=document.createElementNS(SVGNS,'path');p.setAttribute('d',pathD(s.d));p.setAttribute('stroke',INK[s.c]||INK.w);p.setAttribute('stroke-width',s.w);p.dataset.id=s.id;return p}

/* ---------- actions ---------- */
function select(id){if(ST.sel===id)return;ST.sel=id;ST.root.querySelectorAll('.vwb-card').forEach(el=>el.classList.toggle('sel',el.dataset.id===id));
  const c=id&&cardOf(id);ST.root.querySelectorAll('[data-w^="col:"]').forEach(b=>b.classList.toggle('on',b.dataset.w.slice(4)===(c?c.c:ST.col)))}
function addCard(x,y,t){const P=page();if(P.cards.length>=MAXC)return say('한 장에 메모는 '+MAXC+'개까지예요',1);snap();
  const c={id:uid(),x:Math.round(num(x-20,0,W-220,40)),y:Math.round(num(y-12,0,H-150,40)),w:210,h:140,c:ST.col,t:t||''};P.cards.push(c);ST.sel=c.id;saveSoon();return c}
function focusCard(id){const el=[...ST.root.querySelectorAll('.vwb-card')].find(e=>e.dataset.id===id),ta=el&&el.querySelector('textarea');if(ta)ta.focus({preventScroll:true})}
function delCard(id){const P=page(),i=P.cards.findIndex(c=>c.id===id);if(i<0)return;snap();P.cards.splice(i,1);if(ST.sel===id)ST.sel=null;saveSoon();paint();ST.root.focus({preventScroll:true})}
function zoom(nz){const vp=$q('.vwb-vp'),cx=(vp.scrollLeft+vp.clientWidth/2)/ST.z,cy=(vp.scrollTop+vp.clientHeight/2)/ST.z;ST.z=nz;paint();vp.scrollLeft=cx*nz-vp.clientWidth/2;vp.scrollTop=cy*nz-vp.clientHeight/2}
function shadowsToCards(){const list=(typeof S!=='undefined'&&S.gm&&Array.isArray(S.gm.shadows))?S.gm.shadows:[];if(!list.length)return say('GM 보드에 섀도가 없어요',1);
  const vp=$q('.vwb-vp'),x0=vp.scrollLeft/ST.z+30,y0=vp.scrollTop/ST.z+30,P=page();if(P.cards.length+list.length>MAXC)return say('한 장에 메모는 '+MAXC+'개까지예요',1);snap();
  list.forEach((s,i)=>{const t=[String(s.name||'섀도'),`${s.arcana||''}${s.ap!=null?'-'+s.ap:''}${s.greater?' · 상급':''}`,s.weak&&s.weak!=='없음'?'약점 '+s.weak:'',s.res?'내성 '+s.res:''].filter(Boolean).join('\n');
    P.cards.push({id:uid(),x:Math.round(num(x0+(i%5)*225,0,W-220,40)),y:Math.round(num(y0+Math.floor(i/5)*160,0,H-150,40)),w:210,h:140,c:'p',t:t.slice(0,4000)})});
  saveSoon();paint();say(list.length+'개를 메모로 붙였어요')}
function onClick(ev){
  const b=ev.target.closest('[data-w]');if(!b||!ST.root.contains(b))return;ev.preventDefault();ev.stopPropagation();
  const w=b.dataset.w,[k,v]=[w.split(':')[0],w.slice(w.indexOf(':')+1)];
  if(k!=='menu')ST.menu=false;
  switch(k){
    case 'tool':ST.tool=v;if(v!=='sel')ST.sel=null;break;
    case 'col':if(ST.tool==='pen'||ST.tool==='era'){if(v!=='n'){ST.ink=v;ST.tool='pen'}}else{ST.col=v;const c=ST.sel&&cardOf(ST.sel);if(c&&c.c!==v){snap();c.c=v;saveSoon()}}break;
    case 'size':ST.size=+v;if(ST.tool==='era')ST.tool='pen';break;
    case 'undo':return back(ST.undo,ST.redo);
    case 'redo':return back(ST.redo,ST.undo);
    case 'zin':return zoom(ZS.find(z=>z>ST.z+.001)||ST.z);
    case 'zout':return zoom([...ZS].reverse().find(z=>z<ST.z-.001)||ST.z);
    case 'z1':return zoom(1);
    case 'menu':ST.menu=!ST.menu;break;
    case 'big':return ST.big?closeBig():openBig();
    case 'page':if(ST.data.cur!==v){ST.data.cur=v;ST.sel=null;saveSoon();$q('.vwb-vp').scrollTo(0,0)}break;
    case 'addpage':{snap();const p=blank('계획 '+(ST.data.pages.length+1));ST.data.pages.push(p);ST.data.cur=p.id;ST.sel=null;saveSoon();break}
    case 'ren':return rename();
    case 'clr':{const P=page();if(!P.cards.length&&!P.strokes.length)break;if(!confirm(`“${P.name}” 장의 메모와 그림을 모두 지울까요? (↶로 되돌릴 수 있어요)`))break;snap();P.cards=[];P.strokes=[];ST.sel=null;saveSoon();break}
    case 'delpage':{if(ST.data.pages.length<2)break;const P=page();if(!confirm(`“${P.name}” 장을 삭제할까요? (↶로 되돌릴 수 있어요)`))break;snap();const i=ST.data.pages.indexOf(P);ST.data.pages.splice(i,1);ST.data.cur=ST.data.pages[Math.max(0,i-1)].id;ST.sel=null;saveSoon();break}
    case 'exp':return exportFile();
    case 'imp':return $q('input[type=file]').click();
    case 'shadows':return shadowsToCards();
    case 'cdel':{const el=b.closest('.vwb-card');if(el)return delCard(el.dataset.id);break}
  }
  paint();
}
function rename(){const P=page(),n=prompt('이 장의 이름',P.name);if(n==null)return paint();const t=n.trim().slice(0,30);if(!t||t===P.name)return paint();snap();P.name=t;saveSoon();paint()}
function onDbl(ev){
  if(ev.target.closest('.vwb-pg.on')){ev.preventDefault();return rename()}
  if(ST.tool!=='sel'||ev.target.closest('.vwb-card,.vwb-top,.vwb-menu')||!ev.target.closest('.vwb-in'))return;
  const p=pt(ev),c=addCard(p.x,p.y);if(c){paint();focusCard(c.id)}
}
function pt(ev){const r=$q('.vwb-in').getBoundingClientRect();return{x:(ev.clientX-r.left)/ST.z,y:(ev.clientY-r.top)/ST.z}}
function onDown(ev){
  if(ev.button>0)return;
  if(ST.menu&&!ev.target.closest('.vwb-menu,[data-w="menu"]')){ST.menu=false;$q('.vwb-menu').hidden=true}
  const inn=ev.target.closest('.vwb-in');if(!inn)return;
  if(ST.tool==='pen')return startPen(ev);
  if(ST.tool==='era')return startErase(ev);
  if(ST.tool==='memo'){ev.preventDefault();const p=pt(ev),c=addCard(p.x,p.y);ST.tool='sel';paint();if(c)focusCard(c.id);return}
  const card=ev.target.closest('.vwb-card');
  if(!card){select(null);if(!ev.target.closest('textarea'))ST.root.focus({preventScroll:true});return}
  select(card.dataset.id);
  if(ev.target.closest('[data-w]'))return;
  const grip=ev.target.closest('.vwb-grip'),rs=ev.target.closest('.vwb-rs');
  if(!grip&&!rs)return;
  ev.preventDefault();const c=cardOf(card.dataset.id);if(!c)return;
  const s=pt(ev),o={x:c.x,y:c.y,w:c.w,h:c.h};let moved=false;
  card.classList.add('drag');
  drag(ev,e=>{const p=pt(e),dx=p.x-s.x,dy=p.y-s.y;if(!moved&&Math.abs(dx)+Math.abs(dy)<3)return;if(!moved){snap();moved=true}
      if(rs){c.w=Math.round(num(o.w+dx,90,Math.min(900,W-c.x),o.w));c.h=Math.round(num(o.h+dy,60,Math.min(900,H-c.y),o.h));card.style.width=c.w+'px';card.style.height=c.h+'px'}
      else{c.x=Math.round(num(o.x+dx,0,W-60,o.x));c.y=Math.round(num(o.y+dy,0,H-40,o.y));card.style.left=c.x+'px';card.style.top=c.y+'px'}},
    ()=>{card.classList.remove('drag');if(moved){saveSoon();paint()}});
}
function drag(ev,move,end){const id=ev.pointerId;ST.act=true;
  const mv=e=>{if(e.pointerId===id)move(e)},up=e=>{if(e.pointerId!==id)return;removeEventListener('pointermove',mv);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);ST.act=null;end(e)};
  addEventListener('pointermove',mv);addEventListener('pointerup',up);addEventListener('pointercancel',up)}
function startPen(ev){ev.preventDefault();const P=page();if(P.strokes.length>=MAXS)return say('한 장에 선은 '+MAXS+'개까지예요. 새 장을 써 주세요',1);
  const p0=pt(ev),s={id:uid(),c:ST.ink,w:ST.size,d:[Math.round(p0.x),Math.round(p0.y)]},el=pathEl({...s,d:[...s.d,...s.d]});$q('.vwb-ink').appendChild(el);let raf=0;
  drag(ev,e=>{if(s.d.length>=8000)return;const p=pt(e),x=Math.round(num(p.x,-40,W+40,0)),y=Math.round(num(p.y,-40,H+40,0)),lx=s.d[s.d.length-2],ly=s.d[s.d.length-1];if(Math.hypot(x-lx,y-ly)<2.5/ST.z)return;s.d.push(x,y);
      if(!raf)raf=requestAnimationFrame(()=>{raf=0;el.setAttribute('d',pathD(s.d))})},
    ()=>{cancelAnimationFrame(raf);if(s.d.length<4)s.d.push(s.d[0]+.5,s.d[1]);snap();P.strokes.push(s);saveSoon();paint()});
}
function segDist(px,py,ax,ay,bx,by){const dx=bx-ax,dy=by-ay,l=dx*dx+dy*dy;let t=l?((px-ax)*dx+(py-ay)*dy)/l:0;t=Math.max(0,Math.min(1,t));return Math.hypot(px-ax-t*dx,py-ay-t*dy)}
function startErase(ev){ev.preventDefault();const P=page();let done=false;
  const hit=e=>{const p=pt(e),r=8/ST.z;const keep=P.strokes.filter(s=>{for(let i=0;i<s.d.length-2;i+=2)if(segDist(p.x,p.y,s.d[i],s.d[i+1],s.d[i+2],s.d[i+3])<=r+s.w/2)return false;return true});
    if(keep.length!==P.strokes.length){if(!done){snap();done=true}P.strokes=keep;const svg=$q('.vwb-ink');svg.textContent='';keep.forEach(s=>svg.appendChild(pathEl(s)))}};
  hit(ev);drag(ev,hit,()=>{if(done){saveSoon();paint()}})}
function onInput(ev){const ta=ev.target.closest('.vwb-card textarea');if(!ta)return;ev.stopPropagation();const c=cardOf(ta.closest('.vwb-card').dataset.id);if(c){c.t=ta.value.slice(0,4000);saveSoon()}}
function onKey(ev){
  const typing=!!ev.target.closest('textarea,input');
  const mod=ev.ctrlKey||ev.metaKey;
  if(ev.key==='Escape'){if(ST.menu){ST.menu=false;paint();ev.stopPropagation();return}if(typing){ev.target.blur();ST.root.focus({preventScroll:true});ev.stopPropagation();return}if(ST.big){ev.preventDefault();ev.stopPropagation();closeBig()}return}
  if(!typing&&mod&&(ev.key==='z'||ev.key==='Z')){ev.preventDefault();ev.shiftKey?back(ST.redo,ST.undo):back(ST.undo,ST.redo)}
  else if(!typing&&mod&&(ev.key==='y'||ev.key==='Y')){ev.preventDefault();back(ST.redo,ST.undo)}
  else if(!typing&&(ev.key==='Delete'||ev.key==='Backspace')&&ST.sel){ev.preventDefault();delCard(ST.sel)}
  if(/^F\d+$/.test(ev.key)||ev.key==='Tab')return;
  ev.stopPropagation(); // 화이트보드 안에서 누른 키는 툴의 단축키로 새지 않게
}
function exportFile(){saveNow();const d=new Date(),n=`계획보드-${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}.json`,data=JSON.stringify({app:'velvet-wb',v:1,pages:ST.data.pages});
  if(typeof download==='function')download(n,data);else{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:'application/json'}));a.download=n;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1e3)}
  say('모든 장을 파일로 저장했어요')}
function onFile(ev){const f=ev.target.files&&ev.target.files[0];ev.target.value='';if(!f)return;if(f.size>8e6)return say('파일이 너무 커요',1);
  f.text().then(t=>{let raw;try{raw=JSON.parse(t)}catch(_){throw Error('화이트보드 파일이 아니에요')}if(!raw||!Array.isArray(raw.pages)||!raw.pages.length)throw Error('화이트보드 파일이 아니에요');
    const got=clean({pages:raw.pages}).pages,room=MAXP-ST.data.pages.length;if(room<=0)throw Error('장은 '+MAXP+'개까지예요. 안 쓰는 장을 지워 주세요');
    snap();const add=got.slice(0,room).map(p=>({...p,id:uid()}));ST.data.pages.push(...add);ST.data.cur=add[0].id;ST.sel=null;saveSoon();paint();
    say(add.length+'개 장을 불러왔어요'+(got.length>add.length?` (${got.length-add.length}개는 자리가 없어 뺐어요)`:''))
  }).catch(e=>say(e.message||'불러오기 실패',1))}

/* ---------- 자리 잡기 ---------- */
function openBig(){load();ensure();if(!ST.ov){ST.ov=document.createElement('div');ST.ov.id='vwbOv';ST.ov.className='vp11-ov'; /* 플레이툴이 '전체 화면 창'으로 알아보게: Esc 메뉴를 열지 않고, 창·알림을 이 위로 올린다 */ST.ov.setAttribute('role','dialog');ST.ov.setAttribute('aria-modal','true');ST.ov.setAttribute('aria-label','계획 화이트보드');
    ST.ov.addEventListener('pointerdown',ev=>{if(ev.target===ST.ov)closeBig()})}
  document.body.appendChild(ST.ov);ST.ov.appendChild(ST.root);ST.big=true;ST.menu=false;paint();ST.root.focus({preventScroll:true})}
function closeBig(){ST.big=false;ST.menu=false;if(ST.ov)ST.ov.remove();if(ST.root&&ST.root.parentNode===ST.ov)ST.root.remove();place();if(ST.root&&ST.root.isConnected){paint();ST.root.focus({preventScroll:true})}}
function place(){
  if(ST.big){if(load())paint();return}
  const host=document.getElementById('vwbHost');
  if(!host){if(ST.root&&ST.root.isConnected)ST.root.remove();return}
  const changed=load();ensure();
  if(ST.root.parentNode!==host){host.appendChild(ST.root);paint()}else if(changed)paint();
}
document.addEventListener('keydown',ev=>{if(ST.big&&ev.key==='Escape'&&!ST.menu&&!(ev.target.closest&&ev.target.closest('.vwb textarea'))){ev.preventDefault();ev.stopImmediatePropagation();closeBig()}},true);

// 시트 GM 보드 탭 아래에 붙인다
const prevGm=PANES.gm;
PANES.gm=function(){const html=prevGm.apply(this,arguments);
  return html+`<div class="panel vwb-panel noprint"><div class="ph"><h3>📋 계획 화이트보드</h3><span class="sub">세션 계획 · 던전 구상 · 떡밥 정리 — 이 기기에만 저장, 플레이어에게 안 보여요</span></div><div id="vwbHost" class="vwb-host"></div></div>`};
// 시트가 다시 그려질 때 같은 보드를 다시 끼운다 (쓰던 글, 커서, 스크롤 유지)
const prevRender=render;
render=function(){
  const ae=document.activeElement,keep=ST.root&&ae&&ST.root.contains(ae)?{el:ae,s:ae.selectionStart,e:ae.selectionEnd}:null,sy=scrollY;
  const out=prevRender.apply(this,arguments);
  try{place();if(Math.abs(scrollY-sy)>2&&!ST.big)scrollTo(0,sy);
    if(keep&&keep.el.isConnected&&document.activeElement!==keep.el){keep.el.focus({preventScroll:true});try{if(keep.s!=null)keep.el.setSelectionRange(keep.s,keep.e)}catch(_){}}}
  catch(e){console.warn('vwb',e)}
  return out};
if(typeof A!=='undefined'){A.vwbOpen=()=>openBig();if(typeof RO_OK!=='undefined'&&RO_OK.add)RO_OK.add('vwbOpen')}
window.VWB={open:openBig,close:closeBig,get data(){load();return ST.data}};

// 플레이툴 GM 콘솔 '진행' 탭에 여는 버튼
function conHook(){const el=document.getElementById('vgxCon');if(!el)return;const body=el.querySelector('.vgx-body');if(!body||body.querySelector('.vwb-consec'))return;
  const tab=(el.querySelector('.vgx-tab.on')||{}).dataset;if(tab&&tab.v&&tab.v!=='run')return;
  const s=document.createElement('section');s.className='vgx-sec vwb-consec';s.innerHTML='<h4>계획</h4><div class="vgx-grid"><button type="button" class="vgx-b" data-a="vwbOpen"><b>📋 계획 화이트보드</b><small>시트 GM 보드의 그 보드 · 크게 열기</small></button></div>';body.appendChild(s)}
setInterval(()=>{try{conHook()}catch(_){}},900);
try{place()}catch(e){console.warn('vwb',e)}
})();

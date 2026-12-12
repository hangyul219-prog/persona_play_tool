/* VELVET Declare UX — turn-aware radial menu, camera focusing with manual unlock,
   left/right target cycling with status/HP/affinity HUD, bottom-right confirm & multi-action queue,
   and declare-order hover breakdown + Combat Zine p.5 tie-breaking. */
(()=>{
const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const num=(v,d=0)=>{const n=Number(v);return Number.isFinite(n)?n:d};
const NEEDS_TARGET=new Set(['attack','ailment','heal','useful','analyze','negotiate','guard','defense']);
const BUFF_KEYS=['라쿠카쟈','스쿠카쟈','타루카쟈'];
const DEBUFF_KEYS=['라쿤다','스쿤다','타룬다'];

const DUX={
  stage:'idle',          // 'idle' | 'picking_action' | 'picking_target' | 'reviewing'
  manualOpen:false,
  lastTurnKey:'',
  camUnlocked:false,
  camFocusId:'',
  targetList:[],
  targetIdx:0,
  tipMeta:new Map(),
  swapBusy:false
};

const B=()=>window.__VP_oreBridge||null;
const oreData=()=>B()?.getData?.()||null;
const inOreDeclare=()=>!!(window.__VP_ORE_flowActive?.()&&oreData()?.phase==='declare');
const isDialOn=()=>{try{return localStorage.getItem('vp.dial')!=='0'}catch(_){return true}};

/* ---------- 1. Declare Order Breakdown & Combat Zine p.5 Tie-Breaking ---------- */
function orderBreakdown(o,M,tieInfo){
  const r=plBtFind(o.id,M),gm=!!M?.gm;
  const mod=num(o.modOrder,0);
  const base=o.baseV!=null?o.baseV:(o.v-mod);
  let calc='',rule='낮은 수치부터 먼저 선언 (Combat Zine p.5)';
  if(r?.kind==='c'){
    const c=r.c||{};
    const kBase=num(c.stats?.['지식'],0);
    const dmg=c.statDmg?.['지식']||{};
    const ds=num(dmg.s,0),dx=num(dmg.x,0);
    const kEff=Math.max(0,kBase-ds-dx);
    const strat=num(c.skills?.['지략'],0);
    const kPart=(ds||dx)?`지식 ${kEff} (기본 ${kBase}${ds?` − 쇼크 ${ds}`:''}${dx?` − 상흔 ${dx}`:''})`:`지식 ${kEff}`;
    calc=`${kPart} + 지략 ${strat} = ${base}`;
    if(mod)calc+=` ${mod>0?'+':'−'} 보정 ${Math.abs(mod)} → ${o.v}`;
  }else if(r?.kind==='s'){
    const parts=r.s?.parts||[];
    const brainParts=parts.filter(p=>p.brains!=null);
    if(gm){
      if(brainParts.length){
        const names=brainParts.map(p=>`${p.name||'부위'}(${p.brains}d)`).join(', ');
        calc=`두뇌(Brains) 부위: ${names} → ${base}`;
      }else{
        const maxD=Math.max(0,...parts.map(p=>num(p.dice,0)));
        calc=`두뇌 미지정 폴백: 최대 부위 ${maxD}d − 2 = ${base}`;
      }
    }else{
      const scanned=typeof plSeenAll==='function'&&plSeenAll(r.s);
      if(scanned&&brainParts.length){
        const names=brainParts.map(p=>`${p.name||'부위'}(${p.brains}d)`).join(', ');
        calc=`두뇌(Brains) 부위: ${names} → ${base}`;
      }else{
        calc=`두뇌(Brains) 부위 주사위 풀 = ${base}`;
      }
    }
    if(mod)calc+=` ${mod>0?'+':'−'} 보정 ${Math.abs(mod)} → ${o.v}`;
  }else{
    calc=`선언 수치 = ${o.v}`;
  }
  let tieHtml='';
  if(tieInfo&&tieInfo.ids.length>1){
    if(tieInfo.allPc){
      tieHtml=`⚡ 동점 (${tieInfo.ids.length}명 · 구사자 간): 플레이어들이 먼저 선언할 순서를 결정해요. (Combat Zine p.5)`;
    }else{
      tieHtml=`⚡ 동점 (${tieInfo.ids.length}명 · 섀도 포함): GM이 조우 위험도에 따라 순서를 결정해요. (Combat Zine p.5)`;
    }
  }
  return {name:o.n||r?.name||o.id,v:o.v,calc,rule,tieHtml,tieInfo};
}

function getOrderedList(M){
  const base=(M.order||[]).filter(o=>plBtFind(o.id,M)?.dep);
  const d=oreData();
  if(inOreDeclare()&&Array.isArray(d?.order)&&d.order.length){
    const byId=new Map(base.map(o=>[o.id,o]));
    const out=[];
    for(const item of d.order){
      const found=byId.get(item.id);
      if(found){out.push(found);byId.delete(item.id)}
    }
    for(const rest of byId.values())out.push(rest);
    return out;
  }
  return base;
}

function computeTieGroups(list){
  const groups=new Map();
  for(const o of list){
    const k=String(o.v);
    if(!groups.has(k))groups.set(k,{v:o.v,ids:[],allPc:true});
    const g=groups.get(k);
    g.ids.push(o.id);
    if(!o.pc)g.allPc=false;
  }
  return groups;
}

function ensureTip(){
  let el=document.getElementById('vpDuxOrderTip');
  if(!el){el=document.createElement('div');el.id='vpDuxOrderTip';el.setAttribute('role','tooltip');document.body.appendChild(el)}
  return el;
}

function showTip(fm){
  const id=fm?.dataset?.v;if(!id)return;
  const info=DUX.tipMeta.get(id);if(!info)return;
  const tip=ensureTip();
  tip.innerHTML=`<div class="dt-hd"><b>${esc(info.name)}</b><span>선언 ${esc(info.v)}</span></div>`+
    `<div class="dt-calc">${esc(info.calc)}</div>`+
    `<div class="dt-rule">${esc(info.rule)}</div>`+
    (info.tieHtml?`<div class="dt-tie">${esc(info.tieHtml)}</div>`:'');
  const r=fm.getBoundingClientRect();
  tip.classList.add('on');
  const tw=tip.offsetWidth||250,th=tip.offsetHeight||90;
  let left=Math.max(8,Math.min(innerWidth-tw-8,r.left+r.width/2-tw/2));
  let top=r.bottom+10;
  if(top+th>innerHeight-8)top=Math.max(8,r.top-th-10);
  tip.style.left=Math.round(left)+'px';
  tip.style.top=Math.round(top)+'px';
}
function hideTip(){document.getElementById('vpDuxOrderTip')?.classList.remove('on')}

/* Wrap plBtFilmHTML to respect ORE tie-swapped order, attach hover breakdown & tie controls */
if(typeof plBtFilmHTML==='function'){
  const origFilm=plBtFilmHTML;
  plBtFilmHTML=function(M){
    const ordered=getOrderedList(M);
    const M2=inOreDeclare()?{...M,order:ordered}:M;
    const html=origFilm.call(this,M2);
    const tieGroups=computeTieGroups(ordered);
    DUX.tipMeta.clear();
    const gm=!!M.gm;
    const tmp=document.createElement('div');
    tmp.innerHTML=html;
    tmp.querySelectorAll('.fm').forEach(el=>{
      const id=el.dataset.v;
      const o=ordered.find(x=>x.id===id);
      if(!o)return;
      const tg=tieGroups.get(String(o.v));
      const meta=orderBreakdown(o,M,tg);
      DUX.tipMeta.set(id,meta);
      el.removeAttribute('title'); // replace delayed native title with instant custom tooltip
      if(tg&&tg.ids.length>1){
        el.classList.add('dux-tie');
        const tag=document.createElement('span');
        tag.className='dux-tie-tag';tag.textContent='TIE';
        el.appendChild(tag);
        const idxInTie=tg.ids.indexOf(id);
        const canSwap=inOreDeclare()&&(tg.allPc||gm)&&idxInTie<tg.ids.length-1;
        if(canSwap){
          const nextId=tg.ids[idxInTie+1];
          const btn=document.createElement('button');
          btn.type='button';btn.className='dux-tie-swap';
          btn.dataset.a='duxTieSwap';btn.dataset.a1=id;btn.dataset.a2=nextId;
          btn.title='동점 순서 바꾸기 (Combat Zine p.5)';
          btn.textContent='⇄';
          el.appendChild(btn);
        }
      }
    });
    return tmp.innerHTML;
  };
}

/* Hover listeners on #btFilm */
document.addEventListener('pointerover',e=>{
  const fm=e.target?.closest?.('#btFilm .fm');
  if(fm)showTip(fm);
},true);
document.addEventListener('pointerout',e=>{
  const fm=e.target?.closest?.('#btFilm .fm');
  if(fm&&!fm.contains(e.relatedTarget))hideTip();
},true);

/* ---------- 2. Camera Focusing & Manual Unlock ---------- */
function tokenPos(id){
  const r=id&&plBtFind(id);
  return r?.dep&&Array.isArray(r.pos)?[num(r.pos[0],.5),num(r.pos[1],.8)]:null;
}
function focusCameraOn(id,zoom=1.32,force=false){
  if(!id)return;
  if(DUX.camUnlocked&&!force)return;
  const p=tokenPos(id);
  if(!p||!window.__VPD?.want)return;
  DUX.camFocusId=id;
  window.__VPD.want(p[0],p[1]-.03,zoom,{prio:1,hold:600000,k:6});
}
function frameCameraOn(ids,force=false){
  if(DUX.camUnlocked&&!force)return;
  const valid=(ids||[]).filter(id=>!!tokenPos(id));
  if(!valid.length||!window.__VPD?.frameIds)return;
  DUX.camFocusId=valid[0];
  window.__VPD.frameIds(valid,{prio:1,hold:600000,k:5,max:1.22});
}
function releaseCamera(manual=false){
  if(manual)DUX.camUnlocked=true;
  DUX.camFocusId='';
  if(window.__VPD?.CAM){window.__VPD.CAM.prio=0;window.__VPD.home?.(5);}
  paintDuxOverlays();
}
function toggleCameraLock(){
  if(DUX.camUnlocked){
    DUX.camUnlocked=false;
    const tid=DUX.stage==='picking_target'?DUX.targetList[DUX.targetIdx]:activeActorId();
    if(tid)focusCameraOn(tid,DUX.stage==='picking_target'?1.36:1.3,true);
    toast?.('카메라 포커스 켜짐');
  }else{
    releaseCamera(true);
    toast?.('카메라 포커스 해제 (자유 시점)');
  }
  paintDuxOverlays();
}

/* ---------- 3. Turn Detection & Active Actor ---------- */
function activeTurnInfo(){
  const bridge=B();
  if(!bridge||!inOreDeclare())return {active:false,isMyTurn:false,actor:'',curId:'',tiedEligible:false};
  const d=oreData(),gm=plIsGM(),myId=bridge.ownActor(),curId=bridge.currentDeclaration();
  if(!curId)return {active:true,isMyTurn:false,actor:myId,curId:'',tiedEligible:false};
  const ord=d.order||[];
  const curEntry=ord.find(o=>o.id===curId);
  const myEntry=ord.find(o=>o.id===myId);
  const myDeclared=!!d.actors?.[myId];
  // Combat Zine p.5: PCs tied with current declarer can choose who goes first
  const tiedPcEligible=!!(myId&&!myDeclared&&curEntry&&myEntry&&curEntry.pc&&myEntry.pc&&num(curEntry.base)===num(myEntry.base)&&curId!==myId);
  if(curId===myId&&bridge.canDeclare(myId)){
    return {active:true,isMyTurn:true,actor:myId,curId,tiedEligible:false};
  }
  if(gm&&curId.startsWith('s_')&&bridge.canDeclare(curId)){
    return {active:true,isMyTurn:true,actor:curId,curId,tiedEligible:false};
  }
  if(tiedPcEligible&&bridge.canDeclare(myId)){
    return {active:true,isMyTurn:true,actor:myId,curId,tiedEligible:true};
  }
  return {active:true,isMyTurn:false,actor:gm&&PL.sel?.startsWith('s_')?PL.sel:myId,curId,tiedEligible:false};
}

function activeActorId(){
  const bridge=B();
  if(!bridge)return '';
  const info=activeTurnInfo();
  if(info.active&&info.isMyTurn)return info.actor;
  return bridge.declarationActor?.()||bridge.ownActor?.()||'';
}

function getDraftActions(actor){
  const bridge=B();
  if(!bridge||!actor)return [];
  return bridge.getPending?.()?.[actor]?.actions||[];
}

/* ---------- 4. Target List & Cycling ---------- */
function buildTargetList(actor,type){
  const bridge=B(),M=plBtModel();
  if(!bridge||!M)return [];
  const valid=(M.order||[])
    .map(o=>o.id)
    .filter(id=>plBtFind(id,M)?.dep&&bridge.isValidTarget(actor,id,type));
  valid.sort((a,b)=>{
    const pa=tokenPos(a)||[.5,.5],pb=tokenPos(b)||[.5,.5];
    return pa[0]-pb[0]||pa[1]-pb[1];
  });
  return valid;
}

function enterTargetPicking(actor){
  const actions=getDraftActions(actor);
  const act=actions[actions.length-1];
  if(!act){DUX.stage='picking_action';paintDuxOverlays();return;}
  if(!NEEDS_TARGET.has(act.type)){
    DUX.stage='reviewing';
    paintDuxOverlays();
    return;
  }
  const list=buildTargetList(actor,act.type);
  if(!list.length){
    toast?.('지정할 수 있는 유효한 대상이 없어',1);
    DUX.stage='reviewing';
    paintDuxOverlays();
    return;
  }
  DUX.targetList=list;
  let idx=act.target?list.indexOf(act.target):-1;
  if(idx<0&&['guard','defense','heal'].includes(act.type))idx=list.indexOf(actor);
  DUX.targetIdx=Math.max(0,idx);
  DUX.stage='picking_target';
  applySelectedTarget(actor,true);
}

function applySelectedTarget(actor,moveCam=true){
  const tid=DUX.targetList[DUX.targetIdx];
  if(!tid)return;
  B()?.selectTarget?.(tid);
  PL.sel=tid;
  if(moveCam)focusCameraOn(tid,1.36);
  paintDuxOverlays();
}

function cycleTarget(delta){
  if(DUX.stage!=='picking_target'||!DUX.targetList.length)return;
  const n=DUX.targetList.length;
  DUX.targetIdx=((DUX.targetIdx+delta)%n+n)%n;
  try{window.__VPSfx?.('cursor')}catch(_){}
  applySelectedTarget(activeActorId(),true);
}

/* ---------- 5. Target Info HUD Rendering ---------- */
function targetBuffBadges(r){
  const out=[];
  if(r.down)out.push('<span class="dux-st down">DOWN</span>');
  if(r.ail)out.push(`<span class="dux-st ail">${esc(r.ail)}</span>`);
  const buffs=r.kind==='s'?(r.s?.buffs||{}):(r.P?.buffs||r.c?.combat?.buffs||{});
  for(const k of BUFF_KEYS)if(num(buffs[k])>0)out.push(`<span class="dux-st buff">${esc(k)} ×${num(buffs[k])}</span>`);
  for(const k of DEBUFF_KEYS)if(num(buffs[k])>0)out.push(`<span class="dux-st debuff">${esc(k)} ×${num(buffs[k])}</span>`);
  return out.join('');
}

function targetPartsHtml(r){
  if(!r.hpVis)return '';
  if(r.kind==='s'){
    return (r.s?.parts||[]).map(p=>{
      const cur=Math.max(0,num(p.hp)+num(p.over)-num(p.dmg));
      const max=num(p.hp);
      return `<span class="dux-part ${cur<=0?'broken':''}">${esc(p.name||'부위')} ${cur}/${max}</span>`;
    }).join('');
  }
  if(r.kind==='c'&&r.P?.parts?.length){
    return r.P.parts.map(p=>{
      const cur=typeof partHP==='function'?partHP(r.P,p):Math.max(0,num(p.hp)-num(p.dmg));
      const max=typeof partMaxHP==='function'?partMaxHP(r.P,p):num(p.hp);
      return `<span class="dux-part ${cur<=0?'broken':''}">${esc(p.name||'부위')} ${cur}/${max}</span>`;
    }).join('');
  }
  return '';
}

function targetAffHtml(r,M,actElem){
  if(r.kind==='x')return '';
  const gm=!!M.gm;
  const elems=typeof ELEMENTS!=='undefined'?ELEMENTS.map(e=>e.k):['물리','화염','빙결','전격','질풍','염동','핵열','축복','주원'];
  const base=typeof PL_BASE!=='undefined'?PL_BASE:elems.slice(0,7);
  const shown=elems.filter(k=>base.includes(k)||r.aff?.[k]||k===actElem);
  return shown.map(k=>{
    const v=r.aff?.[k]||'';
    const vis=r.kind!=='s'||(typeof plSeen==='function'&&plSeen(r.s,k));
    const cls=vis?(v==='weak'?'weak':v==='res'?'res':''):(gm&&v?v+' unk':'unk');
    const mark=vis?(v==='weak'?'약':v==='res'?'내':'－'):(gm&&v?(v==='weak'?'(약)':'(내)'):'?');
    const hit=actElem&&k===actElem?' hit':'';
    return `<span class="dux-af ${cls}${hit}" title="${esc(k)}">${esc(k)} <b>${mark}</b></span>`;
  }).join('');
}

function actionElementOf(actor,act){
  if(!act)return '';
  const td=B()?.traitData?.(actor,act);
  if(td?.trait?.elem)return td.trait.elem;
  if(act.type==='attack')return '물리';
  return '';
}

function renderTargetHud(wrap,M,actor){
  let hud=document.getElementById('vpDuxTargetHud');
  if(!hud){hud=document.createElement('div');hud.id='vpDuxTargetHud';wrap.appendChild(hud);}
  if(DUX.stage!=='picking_target'||!DUX.targetList.length){
    hud.classList.remove('on');if(hud.innerHTML)hud.innerHTML='';return;
  }
  const tid=DUX.targetList[DUX.targetIdx];
  const r=plBtFind(tid,M);
  if(!r){hud.classList.remove('on');return;}
  const actions=getDraftActions(actor),act=actions[actions.length-1];
  const actElem=actionElementOf(actor,act);
  let matchHtml='';
  if(actElem&&r.kind!=='x'){
    const vis=r.kind!=='s'||(typeof plSeen==='function'&&plSeen(r.s,actElem));
    const v=r.aff?.[actElem]||'';
    if(vis&&v==='weak')matchHtml=`<div class="dux-tc-match weak">⚡ ${esc(actElem)} 상성: WEAK (약점 · 1MORE!)</div>`;
    else if(vis&&v==='res')matchHtml=`<div class="dux-tc-match res">🛡 ${esc(actElem)} 상성: RES (내성 · 경직 무시)</div>`;
    else if(vis)matchHtml=`<div class="dux-tc-match">• ${esc(actElem)} 상성: 통상</div>`;
    else matchHtml=`<div class="dux-tc-match">? ${esc(actElem)} 상성: 미공개</div>`;
  }
  const [hpCur,hpMax]=r.hp||[0,0];
  const pct=hpMax?Math.max(0,Math.min(100,Math.round(hpCur/hpMax*100))):0;
  const hpHtml=r.hpVis
    ?`<div class="dux-hp-row"><div class="dux-hp-bar"><div class="dux-hp-fill ${pct<=30?'low':''}" style="width:${pct}%"></div></div><span class="dux-hp-txt">HP ${hpCur} / ${hpMax}</span></div>`
    :`<div class="dux-hp-hidden">HP 비공개 (분석으로 공개 가능)</div>`;
  const parts=targetPartsHtml(r);
  const status=targetBuffBadges(r);
  const affs=targetAffHtml(r,M,actElem);
  const multi=DUX.targetList.length>1;
  hud.innerHTML=`<button type="button" class="dux-nav" data-a="duxTgtPrev" ${multi?'':'disabled'} title="이전 대상 (←)">◀</button>`+
    `<div class="dux-tcard">`+
      `<div class="dux-tc-top"><div><span class="dux-tc-name">${esc(r.name)}</span><span class="dux-tc-sub">${esc(r.sub||'')}</span></div>`+
      `<span class="dux-tc-idx">${DUX.targetIdx+1} / ${DUX.targetList.length}</span></div>`+
      matchHtml+hpHtml+
      (parts?`<div class="dux-parts">${parts}</div>`:'')+
      (status?`<div class="dux-status">${status}</div>`:'')+
      (affs?`<div class="dux-affs">${affs}</div>`:'')+
      `<div class="dux-hint">← / → 대상 변경 · Enter 대상 확정 · F 카메라 포커스 토글</div>`+
    `</div>`+
    `<button type="button" class="dux-nav" data-a="duxTgtNext" ${multi?'':'disabled'} title="다음 대상 (→)">▶</button>`;
  hud.classList.add('on');
}

/* ---------- 6. Bottom-Right Confirm & Action Queue HUD ---------- */
function renderBottomRightHud(wrap,M,actor,turnInfo){
  let br=document.getElementById('vpDuxBrHud');
  if(!br){br=document.createElement('div');br.id='vpDuxBrHud';wrap.appendChild(br);}
  const bridge=B();
  const canAct=inOreDeclare()&&isDialOn()&&actor&&bridge?.canDeclare?.(actor);
  const show=canAct&&(DUX.stage==='picking_target'||DUX.stage==='reviewing'||(DUX.stage==='picking_action'&&getDraftActions(actor).length>0));
  if(!show){
    const rec=actor&&bridge?.actorData?.(actor);
    if(inOreDeclare()&&isDialOn()&&rec&&(plIsGM()||actor===bridge.ownActor())){
      br.innerHTML=`<div class="dux-qbox"><div class="dux-qhd"><span>선언 완료</span><small>${esc(plBtFind(actor,M)?.name||actor)}</small></div>`+
        `<div class="dux-qlist">${(rec.actions||[]).map((a,i)=>`<div class="dux-qitem"><div><b>${i+1}. ${esc(a.label)}</b> <span>${a.target?'→ '+esc(plBtFind(a.target,M)?.name||a.target):''}</span></div></div>`).join('')}</div></div>`+
        `<div class="dux-btns"><button type="button" class="dux-btn warn" data-a="duxRevoke">선언 취소 · 다시 선택</button></div>`;
      br.classList.add('on');return;
    }
    br.classList.remove('on');if(br.innerHTML)br.innerHTML='';return;
  }

  const actions=getDraftActions(actor);
  const nonWait=actions.filter(a=>a.type!=='wait').length;
  const multiPen=Math.max(0,nonWait-1);
  const listHtml=actions.map((a,i)=>{
    const isPending=DUX.stage==='picking_target'&&i===actions.length-1;
    const tName=a.target?(plBtFind(a.target,M)?.name||a.target):(NEEDS_TARGET.has(a.type)?'대상 선택 중…':'대상 없음');
    return `<div class="dux-qitem ${isPending?'pending':''}"><div><b>${i+1}. ${esc(a.label)}</b> <span>→ ${esc(tName)}</span></div>`+
      `<button type="button" class="dux-qdel" data-a="duxDelAct" data-i="${i}" title="이 행동 제거">✕</button></div>`;
  }).join('');

  let btns='';
  if(DUX.stage==='picking_target'){
    const last=actions[actions.length-1];
    btns=`<button type="button" class="dux-btn sec" data-a="duxBackAct">← 행동 다시 고르기</button>`+
      `<button type="button" class="dux-btn pri" data-a="duxConfirmTgt" ${last?.target?'':'disabled'}><small>CONFIRM TARGET</small>대상 확정</button>`;
  }else if(DUX.stage==='reviewing'){
    btns=`<button type="button" class="dux-btn sec" data-a="duxAddMore">＋ 추가 행동</button>`+
      `<button type="button" class="dux-btn pri" data-a="duxCommitAll" ${actions.length?'':'disabled'}><small>DECLARE</small>선언 확정 (${actions.length})</button>`;
  }else if(DUX.stage==='picking_action'&&actions.length>0){
    btns=`<button type="button" class="dux-btn sec" data-a="duxCancelAdd">추가 취소</button>`;
  }

  br.innerHTML=(actions.length?`<div class="dux-qbox"><div class="dux-qhd"><span>선택된 행동 목록</span><small>${multiPen?`복수 행동 −${multiPen}d`:'단일 행동'}</small></div><div class="dux-qlist">${listHtml}</div></div>`:'')+
    `<div class="dux-btns">${btns}</div>`;
  br.classList.add('on');
}

/* ---------- 7. Left Tab & Camera Pill & #vdUI Visibility ---------- */
function renderLeftTab(wrap,M,turnInfo,uiFolded){
  let tab=document.getElementById('vpDuxTab');
  if(!tab){tab=document.createElement('button');tab.type='button';tab.id='vpDuxTab';tab.dataset.a='duxToggleMenu';wrap.appendChild(tab);}
  if(!inOreDeclare()||!isDialOn()||!uiFolded){tab.classList.remove('on');return;}
  const curName=turnInfo.curId?(plBtFind(turnInfo.curId,M)?.name||turnInfo.curId):'';
  const myRec=B()?.actorData?.(turnInfo.actor);
  tab.className='on'+(turnInfo.isMyTurn?'':' waiting');
  if(DUX.stage==='picking_target'){
    tab.innerHTML='<span class="dux-tab-dot"></span><div><b>◀ 행동 메뉴</b><small>대상 지정 중</small></div>';
  }else if(DUX.stage==='reviewing'){
    tab.innerHTML='<span class="dux-tab-dot"></span><div><b>◀ 행동 메뉴</b><small>행동 목록 확인 중</small></div>';
  }else if(myRec){
    tab.innerHTML='<span class="dux-tab-dot"></span><div><b>✓ 선언 완료</b><small>메뉴 열기</small></div>';
  }else if(turnInfo.isMyTurn){
    tab.innerHTML='<span class="dux-tab-dot"></span><div><b>▶ 내 선언 차례!</b><small>행동 메뉴 열기</small></div>';
  }else{
    tab.innerHTML=`<span class="dux-tab-dot"></span><div><b>⏳ ${esc(curName||'대기 중')} 선언 중</b><small>차례 대기 · 클릭 시 열기</small></div>`;
  }
}

function renderCamBar(wrap){
  let bar=document.getElementById('vpDuxCamBar');
  if(!bar){bar=document.createElement('div');bar.id='vpDuxCamBar';wrap.appendChild(bar);}
  const show=inOreDeclare()&&(DUX.stage!=='idle'||!!DUX.camFocusId||DUX.camUnlocked);
  if(!show){bar.classList.remove('on');return;}
  bar.classList.add('on');
  bar.innerHTML=DUX.camUnlocked
    ?`<button type="button" data-a="duxCamToggle" title="현재 토큰으로 카메라 포커스 (F)">🎥 토큰 포커스 (F)</button>`
    :`<button type="button" class="locked" data-a="duxCamToggle" title="카메라 포커스 해제 (F)">🎥 포커스 중 · 해제 (F)</button>`;
}

function paintDuxOverlays(){
  const wrap=document.getElementById('btWrap'),ui=document.getElementById('vdUI');
  if(!wrap)return;
  const declareActive=inOreDeclare()&&isDialOn();
  wrap.classList.toggle('dux-active',isDialOn()&&!!ui);
  wrap.classList.toggle('dux-declare-hud',declareActive);

  if(!declareActive){
    ui?.classList.remove('dux-folded','dux-pop');
    document.getElementById('vpDuxTab')?.classList.remove('on');
    document.getElementById('vpDuxTargetHud')?.classList.remove('on');
    document.getElementById('vpDuxBrHud')?.classList.remove('on');
    document.getElementById('vpDuxCamBar')?.classList.remove('on');
    DUX.stage='idle';DUX.manualOpen=false;DUX.lastTurnKey='';
    return;
  }

  const M=plBtModel(),d=oreData(),turnInfo=activeTurnInfo();
  const turnKey=`${d.epoch}:${d.round}:${turnInfo.curId}:${turnInfo.isMyTurn?1:0}`;

  // Detect turn transition -> auto-pop radial menu & focus camera on own token!
  if(turnKey!==DUX.lastTurnKey){
    DUX.lastTurnKey=turnKey;
    DUX.manualOpen=false;
    if(turnInfo.isMyTurn){
      // If GM's shadow turn, focus that shadow in ORE + PL.sel so #vdUI shows that shadow's actions
      if(plIsGM()&&turnInfo.actor.startsWith('s_')&&PL.sel!==turnInfo.actor){
        PL.sel=turnInfo.actor;
        B()?.setFocus?.(turnInfo.actor);
      }
      DUX.camUnlocked=false;
      const existingDraft=getDraftActions(turnInfo.actor);
      DUX.stage=existingDraft.length?'reviewing':'picking_action';
      if(ui&&DUX.stage==='picking_action'){
        ui.classList.remove('dux-pop');void ui.offsetWidth;ui.classList.add('dux-pop');
      }
      focusCameraOn(turnInfo.actor,1.3,true);
    }else{
      DUX.stage='idle';
      if(DUX.camFocusId)releaseCamera(false);
    }
  }

  const actor=activeActorId();
  const shouldShowWheel=(DUX.stage==='picking_action')||DUX.manualOpen;
  if(ui){
    ui.classList.toggle('dux-folded',!shouldShowWheel);
  }
  renderLeftTab(wrap,M,turnInfo,!shouldShowWheel);
  renderTargetHud(wrap,M,actor);
  renderBottomRightHud(wrap,M,actor,turnInfo);
  renderCamBar(wrap);
}

/* ---------- 8. Hook plActSel, Token Clicks, plBattlePaint & Actions ---------- */
const origActSel=A.plActSel;
A.plActSel=function(e){
  const wasDeclare=inOreDeclare()&&isDialOn();
  const actorBefore=activeActorId();
  const countBefore=getDraftActions(actorBefore).length;
  const ret=origActSel.apply(this,arguments);
  if(wasDeclare){
    const actor=activeActorId()||actorBefore;
    const actions=getDraftActions(actor);
    if(actions.length>0&&(actions.length>=countBefore)){
      DUX.manualOpen=false;
      enterTargetPicking(actor);
    }
  }
  return ret;
};

const origTokClick=window.__VPBattleTargetClick;
window.__VPBattleTargetClick=function(id){
  const ret=origTokClick?.apply(this,arguments);
  if(inOreDeclare()&&isDialOn()&&DUX.stage==='picking_target'){
    const idx=DUX.targetList.indexOf(String(id));
    if(idx>=0){
      DUX.targetIdx=idx;
      applySelectedTarget(activeActorId(),true);
    }
  }
  return ret;
};

if(typeof plBattlePaint==='function'){
  const origPaint=plBattlePaint;
  plBattlePaint=function(){
    const r=origPaint.apply(this,arguments);
    try{paintDuxOverlays()}catch(e){console.warn('vp-dux',e)}
    return r;
  };
}

/* Register DUX actions on global A */
A.duxTieSwap=async e=>{
  if(DUX.swapBusy)return;
  const a1=e?.dataset?.a1,a2=e?.dataset?.a2;if(!a1||!a2)return;
  DUX.swapBusy=true;
  try{await B()?.swapTieOrder?.(a1,a2)}finally{DUX.swapBusy=false}
};
A.duxTgtPrev=()=>cycleTarget(-1);
A.duxTgtNext=()=>cycleTarget(1);
A.duxConfirmTgt=()=>{
  const actor=activeActorId(),actions=getDraftActions(actor),last=actions[actions.length-1];
  if(!last?.target)return toast?.('대상을 먼저 선택해 줘',1);
  DUX.stage='reviewing';
  frameCameraOn([actor,last.target]);
  paintDuxOverlays();
};
A.duxBackAct=()=>{
  const actor=activeActorId(),actions=getDraftActions(actor);
  if(actions.length)B()?.removeDraftAction?.(actor,actions.length-1);
  if(actions.length>1)B()?.setAppend?.(true);
  DUX.stage='picking_action';
  focusCameraOn(actor,1.3);
  paintDuxOverlays();
};
A.duxAddMore=()=>{
  const actor=activeActorId();
  B()?.setAppend?.(true);
  DUX.stage='picking_action';
  focusCameraOn(actor,1.3);
  paintDuxOverlays();
};
A.duxCancelAdd=()=>{
  B()?.setAppend?.(false);
  DUX.stage='reviewing';
  paintDuxOverlays();
};
A.duxDelAct=e=>{
  const actor=activeActorId(),idx=Number(e?.dataset?.i);
  B()?.removeDraftAction?.(actor,idx);
  const left=getDraftActions(actor);
  if(!left.length){
    B()?.setAppend?.(false);
    DUX.stage='picking_action';
    focusCameraOn(actor,1.3);
  }else if(DUX.stage==='picking_target'){
    DUX.stage='reviewing';
  }
  paintDuxOverlays();
};
A.duxCommitAll=async()=>{
  await A.oreDeclare?.();
  DUX.stage='idle';
  DUX.manualOpen=false;
  releaseCamera(false);
  paintDuxOverlays();
};
A.duxRevoke=async()=>{
  await A.oreRevoke?.();
  const actor=activeActorId();
  DUX.stage='picking_action';
  focusCameraOn(actor,1.3);
  paintDuxOverlays();
};
A.duxToggleMenu=()=>{
  const ui=document.getElementById('vdUI');
  if(DUX.stage==='picking_target'||DUX.stage==='reviewing'){
    DUX.stage='picking_action';
    focusCameraOn(activeActorId(),1.3);
  }else{
    DUX.manualOpen=!DUX.manualOpen;
    if(DUX.manualOpen&&ui){ui.classList.remove('dux-pop');void ui.offsetWidth;ui.classList.add('dux-pop');}
  }
  paintDuxOverlays();
};
A.duxCamToggle=()=>toggleCameraLock();

/* Keyboard navigation: ←/→ target cycle, Enter confirm, Esc back/unlock, F camera toggle */
addEventListener('keydown',e=>{
  if(!inOreDeclare()||!isDialOn()||e.isComposing)return;
  if(e.target?.closest?.('input,textarea,select,[contenteditable]')||document.querySelector('.modal-bg.on,.modal.on'))return;
  if(e.key==='f'||e.key==='F'){
    e.preventDefault();toggleCameraLock();return;
  }
  if(DUX.stage==='picking_target'){
    if(e.key==='ArrowLeft'){e.preventDefault();cycleTarget(-1);return}
    if(e.key==='ArrowRight'){e.preventDefault();cycleTarget(1);return}
    if(e.key==='Enter'){e.preventDefault();A.duxConfirmTgt();return}
    if(e.key==='Escape'){e.preventDefault();A.duxBackAct();return}
  }else if(e.key==='Escape'&&!DUX.camUnlocked&&DUX.camFocusId){
    e.preventDefault();releaseCamera(true);
  }
},true);

/* Double-clicking empty stage background unlocks camera smoothly */
document.addEventListener('dblclick',e=>{
  if(!inOreDeclare())return;
  if(e.target?.closest?.('#btMap')&&!e.target.closest('.tk2')){
    if(!DUX.camUnlocked&&DUX.camFocusId)releaseCamera(true);
  }
});

window.__VP_dux=DUX;
})();

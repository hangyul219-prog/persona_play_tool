/* VELVET Declare UX v2 — turn-aware radial menu, selected-card left peek,
   camera focusing with manual unlock, target tint+frame, left/right target cycling,
   chat-aware bottom-right unified button (대상 확정 ↔ 굴리기/선언 확정 + action stack + dice/-nd),
   and declare-order hover breakdown (DOM + PixiJS HUD) + Combat Zine p.5 tie-breaking. */
(()=>{
const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const num=(v,d=0)=>{const n=Number(v);return Number.isFinite(n)?n:d};
const NEEDS_TARGET=new Set(['attack','ailment','heal','useful','analyze','negotiate','guard','defense']);
const BUFF_KEYS=['라쿠카쟈','스쿠카쟈','타루카쟈'];
const DEBUFF_KEYS=['라쿤다','스쿤다','타룬다'];

const DUX={
  stage:'idle',          // 'idle' | 'picking_action' | 'picking_target'
  manualOpen:false,
  tempFolded:false,
  detailActionId:'',
  lastTurnKey:'',
  camUnlocked:false,
  camFocusId:'',
  pickedKey:'',
  editIdx:-1,            // >= 0 when re-targeting an existing confirmed action
  previewTarget:'',      // candidate target being previewed; only committed on 대상 확정
  pickedTargets:[],      // multi-target selection for Area (범위) skills
  downOnUiOrTok:false,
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
function getOrderedList(M){
  const base=(M?.order||[]).filter(o=>plBtFind(o.id,M)?.dep);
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
window.__VP_duxOrderList=getOrderedList;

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
    if(gm||(typeof plSeenAll==='function'&&plSeenAll(r.s))){
      if(brainParts.length){
        const names=brainParts.map(p=>`${p.name||'부위'}(${p.brains}d)`).join(', ');
        calc=`두뇌(Brains) 부위: ${names} → ${base}`;
      }else{
        const maxD=Math.max(0,...parts.map(p=>num(p.dice,0)));
        calc=`두뇌 미지정 폴백: 최대 부위 ${maxD}d − 2 = ${base}`;
      }
    }else{
      calc=`두뇌(Brains) 부위 주사위 풀 = ${base}`;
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

function rebuildTipMeta(M){
  const ordered=getOrderedList(M);
  const tieGroups=computeTieGroups(ordered);
  DUX.tipMeta.clear();
  for(const o of ordered){
    DUX.tipMeta.set(o.id,orderBreakdown(o,M,tieGroups.get(String(o.v))));
  }
  return {ordered,tieGroups};
}

function ensureTip(){
  let el=document.getElementById('vpDuxOrderTip');
  if(!el){el=document.createElement('div');el.id='vpDuxOrderTip';el.setAttribute('role','tooltip');document.body.appendChild(el)}
  return el;
}

function showTipAt(id,anchorX,anchorY){
  if(!id){hideTip();return}
  const tip=ensureTip();
  if(id.startsWith('resolve:')){
    const qid=id.slice(8),d=oreData(),q=(d?.queue||[]).find(x=>x.id===qid);
    if(!q){hideTip();return}
    const bridge=B(),isCtrl=!!bridge?.isEarlyControl?.(q);
    const ex=bridge?.actionEx?.(q.actor,q)||{},fast=num(ex['고속'],0);
    const spd=q.speed??q.w,diff=spd-q.w;
    const parts=[`세트 폭 ${q.w}`];
    if(fast>0)parts.push(`⚡ 고속 +${fast}`);
    const rest=diff-fast;
    if(rest>0)parts.push(`속도 보정 +${rest}`);
    else if(rest<0)parts.push(`속도 감소 ${rest}`);
    const calc=isCtrl?'제어(Control) 유용 특성 · 속도 무관 최우선 처리':`${parts.join(' ')} = 속도 ${spd} · 높이 ${q.h}`;
    tip.innerHTML=`<div class="dt-hd"><b>${esc(q.name||'')} · ${esc(q.label||'행동')}</b><span>${isCtrl?'⚡ 최우선 제어':`속도 ${spd}`}</span></div>`+
      `<div class="dt-calc">${esc(calc)}</div>`+
      `<div class="dt-rule">처리 순서: 속도(폭+고속) 높은 순 → 동속 시 높이(H) 높은 순</div>`;
    tip.classList.add('on');
    const tw=tip.offsetWidth||260,th=tip.offsetHeight||88;
    let left=Math.max(8,Math.min(innerWidth-tw-8,anchorX-tw/2));
    let top=anchorY+18;
    if(top+th>innerHeight-8)top=Math.max(8,anchorY-th-14);
    tip.style.left=Math.round(left)+'px';
    tip.style.top=Math.round(top)+'px';
    return;
  }
  if(!DUX.tipMeta.has(id)&&typeof plBtModel==='function')rebuildTipMeta(plBtModel());
  const info=DUX.tipMeta.get(id);if(!info){hideTip();return}
  tip.innerHTML=`<div class="dt-hd"><b>${esc(info.name)}</b><span>선언 ${esc(info.v)}</span></div>`+
    `<div class="dt-calc">${esc(info.calc)}</div>`+
    `<div class="dt-rule">${esc(info.rule)}</div>`+
    (info.tieHtml?`<div class="dt-tie">${esc(info.tieHtml)}</div>`:'');
  tip.classList.add('on');
  const tw=tip.offsetWidth||250,th=tip.offsetHeight||90;
  let left=Math.max(8,Math.min(innerWidth-tw-8,anchorX-tw/2));
  let top=anchorY+18;
  if(top+th>innerHeight-8)top=Math.max(8,anchorY-th-14);
  tip.style.left=Math.round(left)+'px';
  tip.style.top=Math.round(top)+'px';
}
function hideTip(){document.getElementById('vpDuxOrderTip')?.classList.remove('on')}
window.__VP_duxHoverOrder=(id,x,y)=>{if(id)showTipAt(id,x,y);else hideTip()};

if(typeof plBtFilmHTML==='function'){
  const origFilm=plBtFilmHTML;
  plBtFilmHTML=function(M){
    const {ordered}=rebuildTipMeta(M);
    const M2=inOreDeclare()?{...M,order:ordered}:M;
    return origFilm.call(this,M2);
  };
}

/* Clicking PixiJS TIE badge swaps this combatant with the next tied combatant (Combat Zine p.5) */
window.__VP_duxTieClick=async id=>{
  if(DUX.swapBusy||!inOreDeclare())return;
  const ordered=getOrderedList(plBtModel());
  const idx=ordered.findIndex(o=>o.id===id);
  if(idx<0)return;
  const v=ordered[idx].v;
  const tied=ordered.filter(o=>o.v===v);
  if(tied.length<2)return;
  const pos=tied.findIndex(o=>o.id===id);
  const partner=tied[(pos+1)%tied.length];
  if(!partner||partner.id===id)return;
  DUX.swapBusy=true;
  try{await B()?.swapTieOrder?.(id,partner.id)}finally{DUX.swapBusy=false}
};

document.addEventListener('pointerover',e=>{
  const fm=e.target?.closest?.('#btFilm .fm');
  if(fm){const r=fm.getBoundingClientRect();showTipAt(fm.dataset.v,r.left+r.width/2,r.bottom)}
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
function focusCameraOn(id,zoom=1.18,force=false){
  if(!id)return;
  if(DUX.camUnlocked&&!force)return;
  const run=()=>{
    const p=tokenPos(id);
    if(!p||!window.__VPD?.want)return;
    DUX.camFocusId=id;
    // Keep vertical focus framed cleanly so bottom-row tokens stay unclipped
    const fy=Math.min(.68,Math.max(.35,p[1]-.04));
    window.__VPD.want(p[0],fy,zoom,{prio:1,hold:600000,k:4.2});
    ensureArrowLoop();
  };
  run();
  requestAnimationFrame(run);
}
function syncOocInset(){
  const open=document.body.classList.contains('ooc-open');
  const el=open&&document.querySelector('#plOoc,.pl-ooc');
  const w=el?Math.max(0,Math.ceil(el.getBoundingClientRect().width)):0;
  document.documentElement.style.setProperty('--dux-ooc-w',w+'px');
}
function relayoutRibbonsLater(){
  for(const ms of [80,220,450,800])setTimeout(()=>window.__VP_layoutTokenRibbons?.(),ms);
}
function releaseCamera(manual=false){
  if(manual)DUX.camUnlocked=true;
  DUX.camFocusId='';
  if(window.__VPD?.home){window.__VPD.home(2.4);}
  relayoutRibbonsLater();
  paintDuxOverlays();
  ensureArrowLoop();
}
window.__VP_duxBgUnlock=()=>{
  const ph=oreData()?.phase||'';
  if(!['declare','roll','resolve'].includes(ph))return;
  DUX.camUnlocked=true;
  DUX.camFocusId='';
  paintDuxOverlays();
  ensureArrowLoop();
};
function toggleCameraLock(){
  if(DUX.camUnlocked){
    DUX.camUnlocked=false;
    const tid=DUX.stage==='picking_target'?DUX.targetList[DUX.targetIdx]:activeActorId();
    if(tid)focusCameraOn(tid,DUX.stage==='picking_target'?1.34:1.26,true);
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
  const tiedPcEligible=!!(myId&&!myDeclared&&curEntry&&myEntry&&curEntry.pc&&myEntry.pc&&num(curEntry.base)===num(myEntry.base)&&curId!==myId);
  if(curId===myId&&bridge.canDeclare(myId))return {active:true,isMyTurn:true,actor:myId,curId,tiedEligible:false};
  if(gm&&curId.startsWith('s_')&&bridge.canDeclare(curId))return {active:true,isMyTurn:true,actor:curId,curId,tiedEligible:false};
  if(tiedPcEligible&&bridge.canDeclare(myId))return {active:true,isMyTurn:true,actor:myId,curId,tiedEligible:true};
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

/* Confirmed actions = all draft actions except the last one while picking a NEW action's target */
function getConfirmedDrafts(actor){
  const all=getDraftActions(actor);
  if(DUX.stage==='picking_target'&&DUX.editIdx<0&&all.length)return all.slice(0,-1);
  return all;
}
function activePickingAction(actor){
  const all=getDraftActions(actor);
  if(!all.length)return null;
  if(DUX.editIdx>=0&&DUX.editIdx<all.length)return all[DUX.editIdx];
  return all[all.length-1];
}

/* ---------- 4. Target List, Area Rules, Token Highlight & Cycling ---------- */
function actionAreaInfo(actor,act){
  if(!act)return {rank:0,isAreaAttack:false,maxTargets:1};
  const rank=Math.max(0,num(B()?.actionEx?.(actor,act)?.['범위'],0));
  if(rank<=0)return {rank:0,isAreaAttack:false,maxTargets:1};
  if(act.type==='attack')return {rank,isAreaAttack:true,maxTargets:99};
  if(['heal','useful','guard','defense','ailment'].includes(act.type))return {rank,isAreaAttack:false,maxTargets:1+rank};
  return {rank:0,isAreaAttack:false,maxTargets:1};
}
function getActionTargetIds(actor,a){
  if(!a)return [];
  const ai=actionAreaInfo(actor,a);
  if(ai.isAreaAttack){
    return Array.isArray(a.targets)&&a.targets.length?a.targets:buildTargetList(actor,a.type);
  }
  if(Array.isArray(a.targets)&&a.targets.length)return a.targets;
  return a.target?[a.target]:[];
}
function formatActionTargets(actor,a,M){
  const ai=actionAreaInfo(actor,a);
  if(ai.isAreaAttack){
    const cnt=Array.isArray(a.targets)&&a.targets.length?a.targets.length:buildTargetList(actor,a.type).length;
    return `적 전원 (${cnt}명)`;
  }
  if(Array.isArray(a.targets)&&a.targets.length>1){
    return a.targets.map(id=>plBtFind(id,M)?.name||id).join(', ');
  }
  return a.target?(plBtFind(a.target,M)?.name||a.target):'대상 없음';
}
function applyTargetTokenHighlight(focusIds,pickedIds=[]){
  const toks=document.getElementById('btToks');if(!toks)return;
  const fSet=new Set(Array.isArray(focusIds)?focusIds:(focusIds?[focusIds]:[]));
  const pSet=new Set(Array.isArray(pickedIds)?pickedIds:[]);
  toks.querySelectorAll('.tk2.dux-tgt-focus').forEach(el=>{
    if(!fSet.has(el.dataset.tid))el.classList.remove('dux-tgt-focus');
  });
  toks.querySelectorAll('.tk2.dux-tgt-picked').forEach(el=>{
    if(!pSet.has(el.dataset.tid))el.classList.remove('dux-tgt-picked');
  });
  for(const id of fSet){
    const el=PL.tokEls?.get(id)||toks.querySelector(`[data-tid="${CSS.escape(id)}"]`);
    el?.classList.add('dux-tgt-focus');
  }
  for(const id of pSet){
    const el=PL.tokEls?.get(id)||toks.querySelector(`[data-tid="${CSS.escape(id)}"]`);
    el?.classList.add('dux-tgt-picked');
  }
}
function updateDeclTurnShadowVec(el){
  if(!el||!el.isConnected)return;
  const r=el.getBoundingClientRect();
  if(!r.width&&!r.height)return;
  const tx=r.left+r.width*.5,ty=r.top+r.height*.5;
  const cx=window.innerWidth*.5,cy=window.innerHeight*.5;
  const dx=tx-cx,dy=ty-cy,len=Math.hypot(dx,dy);
  const ux=(len<12?-0.707:(dx/len)).toFixed(3);
  const uy=(len<12?-0.707:(dy/len)).toFixed(3);
  if(el.style.getPropertyValue('--dux-ds-x')!==ux)el.style.setProperty('--dux-ds-x',ux);
  if(el.style.getPropertyValue('--dux-ds-y')!==uy)el.style.setProperty('--dux-ds-y',uy);
}
let declShadowRaf=0,declShadowUntil=0;
function tickDeclTurnShadow(){
  declShadowRaf=0;
  const el=document.querySelector('#btToks .tk2[data-dux-turn="1"]');
  if(!el)return;
  updateDeclTurnShadowVec(el);
  if(PL.drag||performance.now()<declShadowUntil){
    declShadowRaf=requestAnimationFrame(tickDeclTurnShadow);
  }
}
function scheduleDeclShadowSync(ms=0){
  if(ms>0)declShadowUntil=Math.max(declShadowUntil,performance.now()+ms);
  if(!declShadowRaf)declShadowRaf=requestAnimationFrame(tickDeclTurnShadow);
}
function syncDeclTurnToken(curId){
  const toks=document.getElementById('btToks');if(!toks)return;
  toks.querySelectorAll('.tk2[data-dux-turn="1"]').forEach(el=>{
    if(el.dataset.tid!==curId){
      delete el.dataset.duxTurn;
      el.style.removeProperty('--dux-ds-x');
      el.style.removeProperty('--dux-ds-y');
    }
  });
  if(curId){
    const el=PL.tokEls?.get(curId)||toks.querySelector(`[data-tid="${CSS.escape(curId)}"]`);
    if(el){
      if(el.dataset.duxTurn!=='1')el.dataset.duxTurn='1';
      updateDeclTurnShadowVec(el);
    }
  }
}

function buildTargetList(actor,type,act){
  const bridge=B(),M=plBtModel();
  if(!bridge||!M)return [];
  const valid=(M.order||[])
    .map(o=>o.id)
    .filter(id=>plBtFind(id,M)?.dep&&bridge.isValidTarget(actor,id,type,act));
  valid.sort((a,b)=>{
    const pa=tokenPos(a)||[.5,.5],pb=tokenPos(b)||[.5,.5];
    return pa[0]-pb[0]||pa[1]-pb[1];
  });
  return valid;
}

function isSelfOnlyAction(act){
  const s=String(act?.label||act?.name||'').trim();
  return act?.type==='useful'&&(/^(?:제어)(?:\s|[\[(（]|$)|위력\s*증강|차지|컨센트레이트|전투의\s*함성|만트라|투명화|은신|은폐|굴착|특수\s*이동|벽\s*통과|수중\s*기동/.test(s));
}

function enterTargetPicking(actor,editIdx=-1){
  const actions=getDraftActions(actor);
  DUX.editIdx=editIdx;
  const act=editIdx>=0&&editIdx<actions.length?actions[editIdx]:actions[actions.length-1];
  if(!act){DUX.stage='picking_action';DUX.pickedKey='';DUX.editIdx=-1;paintDuxOverlays();return;}
  DUX.pickedKey=act.key||'';
  if(!NEEDS_TARGET.has(act.type)||isSelfOnlyAction(act)){
    const selfAct=isSelfOnlyAction(act);
    if(selfAct){act.target=actor;delete act.targets;B()?.selectTarget?.(actor);}
    B()?.setAppend?.(true);
    DUX.stage='picking_action';
    DUX.pickedKey='';DUX.editIdx=-1;
    paintDuxOverlays();
    if(selfAct||!NEEDS_TARGET.has(act.type)){
      const lbl=String(act.label||act.name||'행동');
      requestAnimationFrame(()=>{
        const vc=document.querySelector('#vdUI .vc.on');
        if(vc){
          vc.classList.remove('vc-hit');void vc.offsetWidth;vc.classList.add('vc-hit');
          setTimeout(()=>vc.classList.remove('vc-hit'),420);
        }
        const items=document.querySelectorAll('#vpDuxBrHud .dux-qitem');
        const lastEl=items[items.length-1];
        if(lastEl){lastEl.classList.remove('just-added');void lastEl.offsetWidth;lastEl.classList.add('just-added');}
        const tok=PL.tokEls?.get(actor)||document.querySelector(`#btToks [data-tid="${CSS.escape(actor)}"]`);
        if(tok){
          const tag=document.createElement('div');
          tag.className='dux-self-pop';
          tag.textContent=(selfAct?'⚡ ':'✓ ')+lbl;
          tok.appendChild(tag);
          setTimeout(()=>tag.remove(),950);
        }
      });
    }
    return;
  }
  const list=buildTargetList(actor,act.type,act);
  if(!list.length){
    toast?.('지정할 수 있는 유효한 대상이 없어',1);
    B()?.setAppend?.(true);
    DUX.stage='picking_action';
    DUX.pickedKey='';DUX.editIdx=-1;
    paintDuxOverlays();
    return;
  }
  DUX.targetList=list;
  const ai=actionAreaInfo(actor,act);
  let idx=act.target?list.indexOf(act.target):-1;
  if(idx<0&&(['guard','defense','heal'].includes(act.type)||list.includes(actor)))idx=list.indexOf(actor);
  DUX.targetIdx=Math.max(0,idx);
  if(ai.isAreaAttack){
    DUX.pickedTargets=[...list];
  }else if(ai.maxTargets>1){
    const prev=DUX.editIdx>=0&&Array.isArray(act.targets)&&act.targets.length?act.targets.filter(id=>list.includes(id)):[];
    DUX.pickedTargets=prev.slice(0,ai.maxTargets);
  }else{
    DUX.pickedTargets=[];
  }
  DUX.stage='picking_target';
  DUX.camUnlocked=false;
  if(ai.isAreaAttack){
    // Show whole enemy formation on Area Attack!
    DUX.previewTarget=list[DUX.targetIdx];
    PL.sel=DUX.previewTarget;
    DUX.camFocusId='';
    if(window.__VPD?.home)window.__VPD.home(2.4);
    applyTargetTokenHighlight(list,list);
    paintDuxOverlays();
    ensureArrowLoop();
  }else{
    applySelectedTarget(actor,true);
  }
}

function applySelectedTarget(actor,moveCam=true){
  const tid=DUX.targetList[DUX.targetIdx];
  if(!tid)return;
  const act=activePickingAction(actor),ai=actionAreaInfo(actor,act);
  // Preview only! Do NOT mutate act.target until user clicks 대상 확정 / 대상 변경 확정
  DUX.previewTarget=tid;
  PL.sel=tid;
  if(ai.isAreaAttack){
    applyTargetTokenHighlight(DUX.targetList,DUX.targetList);
  }else if(ai.maxTargets>1){
    applyTargetTokenHighlight([tid,...DUX.pickedTargets],DUX.pickedTargets);
    if(moveCam)focusCameraOn(tid,1.22);
  }else{
    applyTargetTokenHighlight(tid);
    if(moveCam)focusCameraOn(tid,1.22);
  }
  paintDuxOverlays();
  ensureArrowLoop();
}

function togglePickedTarget(actor,tid){
  const act=activePickingAction(actor),ai=actionAreaInfo(actor,act);
  if(ai.isAreaAttack||ai.maxTargets<=1||!tid||!DUX.targetList.includes(tid))return;
  const ix=DUX.pickedTargets.indexOf(tid);
  if(ix>=0){
    DUX.pickedTargets.splice(ix,1);
  }else{
    if(DUX.pickedTargets.length>=ai.maxTargets){
      toast?.(`최대 ${ai.maxTargets}명까지 선택할 수 있어요 (범위 ${ai.rank})`,1);
      return;
    }
    DUX.pickedTargets.push(tid);
  }
  try{window.__VPSfx?.('cursor')}catch(_){}
  applySelectedTarget(actor,false);
}

function cycleTarget(delta){
  if(DUX.stage!=='picking_target'||!DUX.targetList.length)return;
  const n=DUX.targetList.length;
  DUX.targetIdx=((DUX.targetIdx+delta)%n+n)%n;
  DUX.camUnlocked=false;
  try{window.__VPSfx?.('cursor')}catch(_){}
  applySelectedTarget(activeActorId(),true);
}

/* ---------- 5. Target Info HUD ---------- */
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
      const cur=Math.max(0,num(p.hp)+num(p.over)-num(p.dmg)),max=num(p.hp);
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

let cardTrackRaf=0;
function positionTargetCardOverToken(){
  const hud=document.getElementById('vpDuxTargetHud'),wrap=document.getElementById('btWrap');
  if(!hud||!wrap||DUX.stage!=='picking_target'||!DUX.targetList.length){cardTrackRaf=0;return;}
  const wr=wrap.getBoundingClientRect();
  const oocEl=document.body.classList.contains('ooc-open')&&document.querySelector('#plOoc,.pl-ooc');
  const oocW=oocEl?Math.max(0,innerWidth-oocEl.getBoundingClientRect().left):0;
  if(hud.classList.contains('dux-area-mode')){
    hud.style.left='0px';hud.style.top='0px';
    const cards=[...hud.querySelectorAll('.dux-tcard-mini[data-tid]')];
    const items=[];
    for(const card of cards){
      const id=card.dataset.tid;
      const tok=PL.tokEls?.get(id)||document.querySelector(`#btToks [data-tid="${CSS.escape(id)}"]`);
      if(!tok||!tok.isConnected){card.style.display='none';continue;}
      card.style.display='';
      const tr=tok.getBoundingClientRect();
      const cw=card.offsetWidth||248,ch=card.offsetHeight||106;
      const maxRight=Math.max(cw+16,wr.width-oocW-12);
      const left=Math.max(12,Math.min(maxRight-cw,tr.left+tr.width/2-wr.left-cw/2));
      const top=Math.max(94,Math.min(wr.height-ch-92,tr.top-wr.top-ch-28));
      items.push({card,left,top,cw,maxRight});
    }
    items.sort((a,b)=>a.left-b.left);
    for(let i=1;i<items.length;i++){
      const prev=items[i-1],cur=items[i];
      if(Math.abs(cur.top-prev.top)<90&&cur.left<prev.left+prev.cw+8){
        cur.left=Math.min(cur.maxRight-cur.cw,prev.left+prev.cw+8);
      }
    }
    for(const it of items){
      it.card.style.left=Math.round(it.left)+'px';
      it.card.style.top=Math.round(it.top)+'px';
    }
    cardTrackRaf=requestAnimationFrame(positionTargetCardOverToken);
    return;
  }
  const tid=DUX.targetList[DUX.targetIdx];
  const tok=PL.tokEls?.get(tid)||document.querySelector(`#btToks [data-tid="${CSS.escape(tid)}"]`);
  if(tok&&tok.isConnected){
    const tr=tok.getBoundingClientRect();
    const cw=hud.offsetWidth||348,ch=hud.offsetHeight||130;
    const maxRight=Math.max(cw+16,wr.width-oocW-12);
    const left=Math.max(12,Math.min(maxRight-cw,tr.left+tr.width/2-wr.left-cw/2));
    const top=Math.max(96,Math.min(wr.height-ch-92,tr.top-wr.top-ch-34));
    hud.style.left=Math.round(left)+'px';
    hud.style.top=Math.round(top)+'px';
  }
  cardTrackRaf=requestAnimationFrame(positionTargetCardOverToken);
}

function buildTargetCardHtml(r,M,actElem,idxText,mini=false,active=false){
  let matchHtml='';
  if(actElem&&r.kind!=='x'){
    const vis=r.kind!=='s'||(typeof plSeen==='function'&&plSeen(r.s,actElem));
    const v=r.aff?.[actElem]||'';
    if(vis&&v==='weak')matchHtml=`<div class="dux-tc-match weak">⚡ ${esc(actElem)} WEAK (약점 · 1MORE!)</div>`;
    else if(vis&&v==='res')matchHtml=`<div class="dux-tc-match res">🛡 ${esc(actElem)} RES (내성 · 경직 무시)</div>`;
    else if(vis)matchHtml=`<div class="dux-tc-match">• ${esc(actElem)} 상성: 통상</div>`;
    else matchHtml=`<div class="dux-tc-match">? ${esc(actElem)} 상성: 미공개</div>`;
  }
  const [hpCur,hpMax]=r.hp||[0,0];
  const pct=hpMax?Math.max(0,Math.min(100,Math.round(hpCur/hpMax*100))):0;
  const hpHtml=r.hpVis
    ?`<div class="dux-hp-row"><div class="dux-hp-bar"><div class="dux-hp-fill ${pct<=30?'low':''}" style="width:${pct}%"></div></div><span class="dux-hp-txt">HP ${hpCur}/${hpMax}</span></div>`
    :`<div class="dux-hp-hidden">HP 비공개 (분석으로 공개 가능)</div>`;
  const parts=mini?'':targetPartsHtml(r);
  const status=targetBuffBadges(r);
  const affs=targetAffHtml(r,M,actElem);
  const cls=mini?`dux-tcard dux-tcard-mini${active?' active':''}`:'dux-tcard';
  return `<div class="${cls}" data-tid="${esc(r.id)}">`+
    `<div class="dux-tc-top"><div><span class="dux-tc-name">${esc(r.name)}</span><span class="dux-tc-sub">${esc(r.sub||'')}</span></div>`+
    `<span class="dux-tc-idx">${esc(idxText)}</span></div>`+
    matchHtml+hpHtml+
    (parts?`<div class="dux-parts">${parts}</div>`:'')+
    (status?`<div class="dux-status">${status}</div>`:'')+
    (affs?`<div class="dux-affs">${affs}</div>`:'')+
  `</div>`;
}

function buildNativeTpHtml(r,M,active){
  const gm=!!M?.gm,[h,t]=r.hp||[0,0],pct=t?Math.max(0,Math.min(1,h/t)):0;
  const elems=typeof ELEMENTS!=='undefined'?ELEMENTS:[];
  const base=typeof PL_BASE!=='undefined'?PL_BASE:elems.slice(0,7).map(e=>e.k);
  const svgMap=typeof PL_EL_SVG!=='undefined'?PL_EL_SVG:{};
  const aff=r.kind==='x'?'':`<div class="tp-aff">${elems.map(e=>e.k).filter(k=>base.includes(k)||r.aff?.[k]).map(k=>{
    const e=elems.find(x=>x.k===k)||{c:'#ccc'},v=r.aff?.[k]||'',vis=r.kind!=='s'||(typeof plSeen==='function'&&plSeen(r.s,k));
    const mark=v==='weak'?'약':v==='res'?'내':'－';
    return `<span class="ta ${vis?v:gm?v+' gmv':'unk'}" title="${esc(k)}"><svg viewBox="0 0 32 32" fill="currentColor" style="color:${e.c}">${svgMap[k]||'<circle cx="16" cy="16" r="10"/>'}</svg><em>${vis||gm?mark:'?'}</em></span>`;
  }).join('')}</div>`;
  const stHtml=typeof window.__VP_statusRowHtml==='function'?window.__VP_statusRowHtml(r,r.id):'';
  return `<div class="tp ${r.kind}${active?' dux-tp-focus':''}" data-tid="${esc(r.id)}">`+
    `<div class="tp-nm"><span>${esc(r.name||'토큰')}</span></div>`+
    (r.kind!=='x'?`<div class="tp-hp"><b>HP</b><i class="tp-bar ${r.hpVis?'':'unk'}"><i style="width:${r.hpVis?pct*100:100}%"></i></i><em>${r.hpVis&&t?`${h}/${t}`:'???'}</em></div>`:'')+
    stHtml+aff+
  `</div>`;
}

function positionAreaTpCards(){
  const box=document.getElementById('vpDuxAreaTgt'),st=document.getElementById('btStage');
  if(!box||!st||!box.classList.contains('on'))return;
  const sr=st.getBoundingClientRect();
  const oocEl=document.body.classList.contains('ooc-open')&&document.querySelector('#plOoc,.pl-ooc');
  const oocW=oocEl?Math.max(0,sr.right-oocEl.getBoundingClientRect().left):0;
  const cards=[...box.querySelectorAll(':scope > .tp[data-tid]')];
  const items=[];
  for(const card of cards){
    const id=card.dataset.tid;
    const tok=PL.tokEls?.get(id)||document.querySelector(`#btToks [data-tid="${CSS.escape(id)}"]`);
    if(!tok||!tok.isConnected){card.style.display='none';continue;}
    card.style.display='';
    const tr=tok.getBoundingClientRect();
    const cw=card.offsetWidth||220,ch=card.offsetHeight||92;
    const maxX=Math.max(12,sr.width-oocW-cw-12);
    const left=Math.max(12,Math.min(maxX,tr.left-sr.left+tr.width/2-cw/2));
    const top=Math.max(88,Math.min(sr.height-ch-96,tr.top-sr.top-ch-26));
    items.push({card,left,top,cw,maxX});
  }
  items.sort((a,b)=>a.left-b.left);
  for(let i=1;i<items.length;i++){
    const prev=items[i-1],cur=items[i];
    if(Math.abs(cur.top-prev.top)<86&&cur.left<prev.left+prev.cw+10){
      cur.left=Math.min(cur.maxX,prev.left+prev.cw+10);
    }
  }
  for(const it of items){
    it.card.style.left=Math.round(it.left)+'px';
    it.card.style.top=Math.round(it.top)+'px';
  }
}

function renderTargetHud(wrap,M,actor){
  let hud=document.getElementById('vpDuxTargetHud');
  if(!hud){hud=document.createElement('div');hud.id='vpDuxTargetHud';wrap.appendChild(hud);}
  let nav=document.getElementById('vpDuxNavBar');
  if(!nav){nav=document.createElement('div');nav.id='vpDuxNavBar';wrap.appendChild(nav);}
  const st=document.getElementById('btStage')||wrap;
  let areaBox=document.getElementById('vpDuxAreaTgt');
  if(!areaBox){areaBox=document.createElement('div');areaBox.id='vpDuxAreaTgt';st.appendChild(areaBox);}
  else if(areaBox.parentNode!==st)st.appendChild(areaBox);
  if(DUX.stage!=='picking_target'||!DUX.targetList.length){
    hud.classList.remove('on','dux-area-mode');if(hud.innerHTML)hud.innerHTML='';
    areaBox.classList.remove('on');if(areaBox.innerHTML)areaBox.innerHTML='';
    wrap.classList.remove('dux-area-tgt-on');
    nav.classList.remove('on');if(nav.innerHTML)nav.innerHTML='';
    if(cardTrackRaf){cancelAnimationFrame(cardTrackRaf);cardTrackRaf=0;}
    applyTargetTokenHighlight('');
    return;
  }
  const tid=DUX.targetList[DUX.targetIdx];
  const act=activePickingAction(actor);
  const ai=actionAreaInfo(actor,act);
  if(ai.isAreaAttack)applyTargetTokenHighlight(DUX.targetList,DUX.targetList);
  else if(ai.maxTargets>1)applyTargetTokenHighlight([tid,...DUX.pickedTargets],DUX.pickedTargets);
  else applyTargetTokenHighlight(tid);
  const r=plBtFind(tid,M);
  if(!r){hud.classList.remove('on','dux-area-mode');areaBox.classList.remove('on');wrap.classList.remove('dux-area-tgt-on');nav.classList.remove('on');return;}
  const multi=DUX.targetList.length>1;

  hud.classList.remove('on','dux-area-mode');
  if(hud.innerHTML)hud.innerHTML='';
  if(cardTrackRaf){cancelAnimationFrame(cardTrackRaf);cardTrackRaf=0;}
  if(PL.sel!==tid||PL.tokenOnlySelection){
    PL.sel=tid;
    PL.tokenOnlySelection=false;
  }

  if(ai.isAreaAttack&&DUX.targetList.length>1){
    // Show native .tp stat boxes above ALL area targets simultaneously
    wrap.classList.add('dux-area-tgt-on');
    areaBox.innerHTML=DUX.targetList.map((id,i)=>{
      const tr=plBtFind(id,M);
      return tr?buildNativeTpHtml(tr,M,i===DUX.targetIdx):'';
    }).join('');
    areaBox.classList.add('on');
    positionAreaTpCards();
  }else{
    wrap.classList.remove('dux-area-tgt-on');
    areaBox.classList.remove('on');
    if(areaBox.innerHTML)areaBox.innerHTML='';
    if(typeof plTgtPaint==='function')plTgtPaint(M);
  }

  const midSub=ai.isAreaAttack
    ?`범위 공격 · 적 전원 (${DUX.targetList.length}명) · ←/→ 정보 확인`
    :ai.maxTargets>1
      ?`범위 ${ai.rank} · 선택 ${DUX.pickedTargets.length}/${ai.maxTargets}명 · ←/→ 전환`
      :`${DUX.targetIdx+1} / ${DUX.targetList.length} · ← / → 전환`;
  nav.innerHTML=`<button type="button" class="dux-nav" data-a="duxTgtPrev" ${multi?'':'disabled'} title="이전 대상 (←)">◀</button>`+
    `<div class="dux-nav-mid"><b>${esc(r.name)}</b><small>${midSub}</small></div>`+
    `<button type="button" class="dux-nav" data-a="duxTgtNext" ${multi?'':'disabled'} title="다음 대상 (→)">▶</button>`;
  nav.classList.add('on');
}

/* ---------- 6. Bottom-Right Unified Confirm / Roll HUD ---------- */
function diceSummaryHtml(actor,actions){
  if(!actions.length)return '';
  const pools=actions.map(a=>{
    let p=null;try{p=window.__VP_orePool?.(actor,a)}catch(_){}
    return {label:a.label,type:a.type,pool:p};
  });
  const nonWait=actions.filter(a=>a.type!=='wait').length;
  const pen=Math.max(0,nonWait-1);
  const rollPools=pools.map(x=>x.pool).filter(n=>n!=null);
  const minPool=rollPools.length?Math.min(...rollPools):null;
  const finalDice=minPool!=null?Math.max(0,minPool-pen):null;
  const names=pools.map(x=>esc(x.label)+(x.pool!=null?`(${x.pool}d)`:'')).join(' + ');
  const rally=Number(window.__VP_oreRallyBonus?.(actor))||0;
  const downB=Number(window.__VP_oreDownBonus?.(actor))||0;
  const modDice=Number(window.__VPModGet?.(actor)?.dice)||0;
  const ub=typeof window.__VP_usefulDiceBonus==='function'?window.__VP_usefulDiceBonus(actor,actions):{total:0,allowOver10:false};
  const bonusSum=rally+(actions.some(a=>a.type==='attack')?downB:0)+modDice+ub.total;
  const capDice=ub.allowOver10?20:10;
  const adjDice=finalDice!=null?Math.max(0,Math.min(capDice,finalDice+bonusSum)):null;
  const impactHtml=typeof window.__VP_declareImpactHtml==='function'?window.__VP_declareImpactHtml(actor,actions):'';
  if(pen>0){
    const diceLine=adjDice!=null
      ?`굴림 <b>${adjDice}d</b> (최소 풀 ${minPool}d, <span class="dux-pen">복수 행동 −${pen}d</span>${bonusSum?`, 보정 ${bonusSum>0?'+':''}${bonusSum}d`:''})`
      :`<span class="dux-pen">복수 행동 −${pen}d</span>`;
    return `<div class="dux-subinfo"><b>복수 행동 (${actions.length}개)</b> · ${names}<br>${diceLine}${impactHtml}</div>`;
  }
  const singleDice=adjDice!=null?`<b>${adjDice}d</b>${bonusSum?` (기본 ${minPool}d ${bonusSum>0?'+':''}${bonusSum}d)`:''}`:'굴림 없음';
  return `<div class="dux-subinfo"><b>${esc(actions[0].label)}</b> · 주사위 ${singleDice}${impactHtml}</div>`;
}

function renderBottomRightHud(wrap,M,actor){
  let br=document.getElementById('vpDuxBrHud');
  if(!br){br=document.createElement('div');br.id='vpDuxBrHud';wrap.appendChild(br);}
  const bridge=B();
  const canAct=inOreDeclare()&&isDialOn()&&actor&&bridge?.canDeclare?.(actor);
  const confirmed=getConfirmedDrafts(actor);
  const allDrafts=getDraftActions(actor);

  // Check if all participants have confirmed their declarations
  const d=oreData(),ord=d?.order||[];
  const declCount=ord.filter(o=>d?.actors?.[o.id]).length;
  const allDeclared=inOreDeclare()&&ord.length>0&&declCount>=ord.length;
  const gmAdvanceBtn=allDeclared&&plIsGM()
    ?`<button type="button" class="dux-btn pri" data-a="oreAdvance"><small>NEXT PHASE</small>▶ 굴림 단계로 진행</button>`
    :'';
  const allDoneNote=allDeclared
    ?`<div class="dux-subinfo"><b>✓ 전원 선언 완료 (${declCount}/${ord.length})</b>${plIsGM()?' · 굴림 단계로 넘어갈 수 있어요':' · GM이 굴림 단계로 넘어가길 대기 중'}</div>`
    :'';

  // Already declared -> show recall button (hover links to battlefield ribbon; click opens skill detail)
  const rec=actor&&bridge?.actorData?.(actor);
  if(inOreDeclare()&&isDialOn()&&rec&&(plIsGM()||actor===bridge.ownActor())&&DUX.stage==='idle'){
    br.innerHTML=`<div class="dux-qbox"><div class="dux-qhd"><span>선언 완료</span><small>${esc(plBtFind(actor,M)?.name||actor)} · 클릭 시 상세</small></div>`+
      `<div class="dux-qlist">${(rec.actions||[]).map((a,i)=>{
        const isAct=DUX.detailActionId&&DUX.detailActionId===a.id;
        return `<div class="dux-qitem dux-done-item${isAct?' active':''}" data-a="duxShowDetail" data-actor="${esc(actor)}" data-action-id="${esc(a.id||'')}" data-idx="${i}" title="호버: 대상 화살표 · 클릭: 스킬 상세"><div><b>${i+1}. ${esc(a.label)}</b> <span>→ ${esc(formatActionTargets(actor,a,M))}</span></div></div>`;
      }).join('')}</div></div>`+
      `<div class="dux-btns"><button type="button" class="dux-btn warn" data-a="duxRevoke">선언 취소 · 다시 선택</button>${gmAdvanceBtn}</div>${allDoneNote}`;
    br.classList.add('on');return;
  }

  // All declared & GM viewing (even if no own actor selected) -> show prominent Next Phase button!
  if(allDeclared&&plIsGM()&&DUX.stage==='idle'){
    br.innerHTML=`<div class="dux-btns">${gmAdvanceBtn}</div>${allDoneNote}`;
    br.classList.add('on');return;
  }

  // When nothing is confirmed AND not picking a target, still show active buff/debuff/control impact if present!
  if(!canAct||(DUX.stage!=='picking_target'&&!confirmed.length)){
    const imp=canAct&&typeof window.__VP_declareImpactHtml==='function'?window.__VP_declareImpactHtml(actor,[]):'';
    if(imp){
      br.innerHTML=`<div class="dux-subinfo"><b>현재 적용 효과 (${esc(plBtFind(actor,M)?.name||actor)})</b>${imp}</div>`;
      br.classList.add('on');return;
    }
    br.classList.remove('on');if(br.innerHTML)br.innerHTML='';return;
  }

  const stackHtml=confirmed.length
    ?`<div class="dux-qbox"><div class="dux-qhd"><span>확정된 행동 (${confirmed.length})</span><small>${confirmed.length>1?`복수 행동 −${Math.max(0,confirmed.filter(a=>a.type!=='wait').length-1)}d`:'클릭 시 대상 수정'}</small></div>`+
      `<div class="dux-qlist">${confirmed.map((a,i)=>{
        const tName=formatActionTargets(actor,a,M);
        const tIds=getActionTargetIds(actor,a).join(',');
        const isEd=DUX.stage==='picking_target'&&DUX.editIdx===i;
        return `<div class="dux-qitem${isEd?' editing':''}" data-a="duxEditAct" data-i="${i}" data-target="${esc(a.target||'')}" data-targets="${esc(tIds)}" title="클릭하여 대상 수정"><div><b>${i+1}. ${esc(a.label)}</b> <span>→ ${esc(tName)}</span></div><button type="button" class="dux-qdel" data-a="duxDelAct" data-i="${i}" title="행동 삭제">✕</button></div>`;
      }).join('')}</div></div>`
    :'';

  let btns='',sub='',extraTop='';
  if(DUX.stage==='picking_target'){
    const last=activePickingAction(actor),ai=actionAreaInfo(actor,last);
    const prevTid=DUX.previewTarget||DUX.targetList[DUX.targetIdx]||'';
    const isPicked=!!prevTid&&DUX.pickedTargets.includes(prevTid);
    const full=DUX.pickedTargets.length>=ai.maxTargets;
    if(ai.isAreaAttack){
      btns=`<button type="button" class="dux-btn sec" data-a="duxBackAct">← 취소</button>`+
        `<button type="button" class="dux-btn pri" data-a="duxConfirmTgt" ${DUX.targetList.length?'':'disabled'}><small>CONFIRM TARGET</small>적 전원 확정 (${DUX.targetList.length}명)</button>`;
    }else if(ai.maxTargets>1){
      if(isPicked){
        const pName=plBtFind(prevTid,M)?.name||prevTid;
        extraTop=`<div class="dux-multi-rem"><button type="button" class="dux-btn-mini" data-a="duxRemoveMultiTgt">✕ ${esc(pName)} 대상 제거</button></div>`;
      }
      if(!isPicked&&!full){
        const confirmBtn=DUX.pickedTargets.length
          ?`<button type="button" class="dux-btn sec" data-a="duxConfirmTgt">✓ 확정 (${DUX.pickedTargets.length}명)</button>`
          :'';
        btns=`<button type="button" class="dux-btn sec" data-a="duxBackAct">← 취소</button>`+
          confirmBtn+
          `<button type="button" class="dux-btn pri" data-a="duxAddMultiTgt" ${prevTid?'':'disabled'}><small>ADD TARGET · ${DUX.pickedTargets.length}/${ai.maxTargets}</small>＋ 대상 추가</button>`;
      }else{
        btns=`<button type="button" class="dux-btn sec" data-a="duxBackAct">← 취소</button>`+
          `<button type="button" class="dux-btn pri" data-a="duxConfirmTgt" ${DUX.pickedTargets.length?'':'disabled'}><small>CONFIRM TARGET</small>${DUX.editIdx>=0?'대상 변경':'대상 확정'} (${DUX.pickedTargets.length}/${ai.maxTargets}명)</button>`;
      }
    }else{
      btns=`<button type="button" class="dux-btn sec" data-a="duxBackAct">← 취소</button>`+
        `<button type="button" class="dux-btn pri" data-a="duxConfirmTgt" ${prevTid?'':'disabled'}><small>CONFIRM TARGET</small>${DUX.editIdx>=0?'대상 변경 확정':'대상 확정'}</button>`;
    }
    const tName=ai.isAreaAttack
      ?`적 전원 (${DUX.targetList.map(id=>plBtFind(id,M)?.name||id).join(', ')})`
      :ai.maxTargets>1
        ?(DUX.pickedTargets.length?DUX.pickedTargets.map(id=>plBtFind(id,M)?.name||id).join(', '):`미선택 (최대 ${ai.maxTargets}명)`)
        :(prevTid?(plBtFind(prevTid,M)?.name||prevTid):'대상 선택 중');
    sub=`<div class="dux-subinfo"><b>${esc(last?.label||'행동')}</b> → ${esc(tName)}</div>`;
  }else{
    // picking_action with >= 1 confirmed action -> unified ROLL / DECLARE button!
    btns=`<button type="button" class="dux-btn pri" data-a="duxCommitAll"><small>ROLL · DECLARE</small>굴리기 · 선언 확정</button>`;
    sub=diceSummaryHtml(actor,confirmed);
  }

  br.innerHTML=stackHtml+extraTop+`<div class="dux-btns">${btns}</div>`+sub;
  br.classList.add('on');
}

/* ---------- 7. Left Tab, Camera Pill & #vdUI State ---------- */
function syncCloseBtn(ui,shouldFold){
  if(!ui)return;
  const hd=ui.querySelector('.vd-head');if(!hd)return;
  let btn=hd.querySelector('.dux-close-wheel');
  const show=inOreDeclare()&&!shouldFold&&DUX.stage!=='picking_target';
  if(show){
    if(!btn){
      btn=document.createElement('button');btn.type='button';btn.className='dux-close-wheel';
      btn.addEventListener('click',e=>{
        e.stopPropagation();
        if(DUX.stage==='picking_action')DUX.tempFolded=true;
        else DUX.manualOpen=false;
        paintDuxOverlays();
      });
      hd.appendChild(btn);
    }
    btn.textContent=DUX.stage==='picking_action'?'◀ 잠시 접기':'✕ 닫기';
    btn.title=DUX.stage==='picking_action'?'메뉴를 잠시 접어 뒤쪽 토큰을 조작해요 (Esc)':'행동 메뉴 닫기 (Esc)';
  }else if(btn){
    btn.remove();
  }
}

function syncPickedCardClass(ui,shouldFold){
  syncCloseBtn(ui,shouldFold);
  if(!ui)return;
  const items=window.__VP_dial?.items||[];
  const cards=[...ui.querySelectorAll('.vc')];
  cards.forEach((el,i)=>{
    const key=items[i]?.k||'';
    const isPicked=DUX.stage==='picking_target'&&!!DUX.pickedKey&&key===DUX.pickedKey;
    el.classList.toggle('dux-picked-card',isPicked);
  });
}

function renderLeftTab(wrap,M,turnInfo,uiFolded){
  let tab=document.getElementById('vpDuxTab');
  if(!tab){tab=document.createElement('button');tab.type='button';tab.id='vpDuxTab';tab.dataset.a='duxToggleMenu';wrap.appendChild(tab);}
  if(!inOreDeclare()||!isDialOn()||!uiFolded||DUX.stage==='picking_target'){tab.classList.remove('on');return;}
  const curName=turnInfo.curId?(plBtFind(turnInfo.curId,M)?.name||turnInfo.curId):'';
  const myRec=B()?.actorData?.(turnInfo.actor);
  tab.className='on'+(turnInfo.isMyTurn?'':' waiting');
  if(myRec){
    tab.innerHTML='<span class="dux-tab-dot"></span><div><b>✓ 선언 완료</b><small>메뉴 열기</small></div>';
  }else if(turnInfo.isMyTurn){
    tab.innerHTML='<span class="dux-tab-dot"></span><div><b>▶ 내 선언 차례!</b><small>행동 메뉴 열기</small></div>';
  }else{
    tab.innerHTML=`<span class="dux-tab-dot"></span><div><b>⏳ ${esc(curName||'대기 중')} 선언 중</b><small>차례 대기 · 클릭 시 열기</small></div>`;
  }
}

function renderCamBar(){
  document.getElementById('vpDuxCamBar')?.remove();
}

function paintDuxOverlays(){
  const wrap=document.getElementById('btWrap'),ui=document.getElementById('vdUI');
  if(!wrap)return;
  const omWheelOpen=document.body.classList.contains('rsx-om-wheel-open');
  const declareActive=inOreDeclare()&&isDialOn();
  wrap.classList.toggle('dux-active',(isDialOn()||omWheelOpen)&&!!ui);
  wrap.classList.toggle('dux-declare-hud',declareActive||omWheelOpen);

  // Even outside ORE declare, hide ROLL button if no action is selected yet
  const hasSel=!!ui?.querySelector('.vc.sel');
  wrap.classList.toggle('dux-hide-roll',!declareActive&&!omWheelOpen&&!hasSel);

  const curPhase=oreData()?.phase||'';
  const phaseChanged=curPhase!==DUX.lastPhase;
  DUX.lastPhase=curPhase;

  syncDeclTurnToken(inOreDeclare()?(activeTurnInfo().curId||''):'');

  if(!declareActive){
    if(!omWheelOpen)ui?.classList.remove('dux-folded','dux-pop','dux-picking-target');
    applyTargetTokenHighlight('');
    document.getElementById('vpDuxTab')?.classList.remove('on');
    document.getElementById('vpDuxTargetHud')?.classList.remove('on');
    const areaEl=document.getElementById('vpDuxAreaTgt');if(areaEl){areaEl.classList.remove('on');areaEl.innerHTML='';}
    wrap.classList.remove('dux-area-tgt-on');
    document.getElementById('vpDuxNavBar')?.classList.remove('on');
    document.getElementById('vpDuxBrHud')?.classList.remove('on');
    document.getElementById('vpDuxCamBar')?.classList.remove('on');
    if(phaseChanged){
      if(DUX.camFocusId){DUX.camFocusId='';if(window.__VPD?.home)window.__VPD.home(2.4);}
      clearRibbonVisuals();
    }
    DUX.stage='idle';DUX.manualOpen=false;DUX.lastTurnKey='';DUX.pickedKey='';DUX.previewTarget='';DUX.pickedTargets=[];
    return;
  }

  const M=plBtModel(),d=oreData(),turnInfo=activeTurnInfo();
  rebuildTipMeta(M);
  const turnKey=`${d.epoch}:${d.round}:${turnInfo.curId}:${turnInfo.isMyTurn?1:0}`;

  if(turnKey!==DUX.lastTurnKey){
    DUX.lastTurnKey=turnKey;
    DUX.manualOpen=false;
    DUX.tempFolded=false;
    if(turnInfo.isMyTurn){
      if(plIsGM()&&turnInfo.actor.startsWith('s_')&&PL.sel!==turnInfo.actor){
        PL.sel=turnInfo.actor;
        B()?.setFocus?.(turnInfo.actor);
      }
      DUX.camUnlocked=false;
      DUX.stage='picking_action';
      DUX.pickedKey='';
      const existing=getDraftActions(turnInfo.actor);
      B()?.setAppend?.(existing.length>0);
      if(ui){ui.classList.remove('dux-pop');void ui.offsetWidth;ui.classList.add('dux-pop');}
      focusCameraOn(turnInfo.actor,1.26,true);
    }else{
      DUX.stage='idle';DUX.pickedKey='';
      if(DUX.camFocusId)releaseCamera(false);
    }
  }

  const actor=activeActorId();
  const isPickingTarget=DUX.stage==='picking_target';
  const shouldFold=!isPickingTarget&&(DUX.stage==='picking_action'?DUX.tempFolded:!DUX.manualOpen);
  if(ui){
    ui.classList.toggle('dux-folded',shouldFold);
    ui.classList.toggle('dux-picking-target',isPickingTarget);
    syncPickedCardClass(ui,shouldFold);
  }
  renderLeftTab(wrap,M,turnInfo,shouldFold);
  renderTargetHud(wrap,M,actor);
  renderBottomRightHud(wrap,M,actor);
  renderCamBar(wrap);
}

/* ---------- 8. Hooks & Actions ---------- */
let lockNoticeTimer=0;
function showLockedDeclNotice(){
  const ui=document.getElementById('vdUI');
  if(ui){ui.classList.remove('dux-shake-lock');void ui.offsetWidth;ui.classList.add('dux-shake-lock');}
  let el=document.getElementById('vpDuxLockNotice');
  if(!el){el=document.createElement('div');el.id='vpDuxLockNotice';document.body.appendChild(el);}
  el.innerHTML='🔒 이미 선언이 확정됐어요!<small>행동을 바꾸려면 우측 하단의 선언 취소를 눌러주세요.</small>';
  el.style.display='';
  clearTimeout(lockNoticeTimer);
  lockNoticeTimer=setTimeout(()=>{el.remove();ui?.classList.remove('dux-shake-lock');},1700);
}

const origActSel=A.plActSel;
A.plActSel=function(e){
  const wasDeclare=inOreDeclare()&&isDialOn();
  const actorBefore=activeActorId();
  if(wasDeclare&&actorBefore&&B()?.actorData?.(actorBefore)){
    showLockedDeclNotice();
    return;
  }
  const ret=origActSel.apply(this,arguments);
  if(wasDeclare){
    const actor=activeActorId()||actorBefore;
    const actions=getDraftActions(actor);
    if(actions.length>0){
      DUX.manualOpen=false;
      enterTargetPicking(actor);
    }
  }
  return ret;
};

const origBtSel=A.plBtSel;
A.plBtSel=function(e){
  const ret=origBtSel?.apply(this,arguments);
  const tid=String(e?.dataset?.v||'');
  if(inOreDeclare()&&isDialOn()&&DUX.stage==='picking_action'){
    if(tid&&DUX.camUnlocked)DUX.camUnlocked=false;
    if(!DUX.camUnlocked)setTimeout(()=>focusCameraOn(tid||activeActorId(),1.2,true),30);
  }
  return ret;
};

const origTokClick=window.__VPBattleTargetClick;
window.__VPBattleTargetClick=function(id){
  const tid=String(id||'');
  if(inOreDeclare()&&isDialOn()){
    if(DUX.stage==='picking_target'){
      // Preview target / focus camera ONLY — never mutate confirmed act.target until 대상 확정!
      const actor=activeActorId(),act=activePickingAction(actor),ai=actionAreaInfo(actor,act);
      const idx=DUX.targetList.indexOf(tid);
      DUX.camUnlocked=false;
      if(idx>=0){
        DUX.targetIdx=idx;
        applySelectedTarget(actor,!ai.isAreaAttack);
      }else if(tid){
        // Clicked a non-target token (e.g., ally while targeting attack) -> just focus it, do NOT cancel action
        focusCameraOn(tid,1.2,true);
        paintDuxOverlays();
      }
      return;
    }
    const ret=origTokClick?.apply(this,arguments);
    if(tid){
      DUX.camUnlocked=false;
      setTimeout(()=>focusCameraOn(tid,1.2,true),20);
      paintDuxOverlays();
    }
    return ret;
  }
  const ph=oreData()?.phase||'';
  if(['roll','resolve'].includes(ph)&&tid){
    const ret=origTokClick?.apply(this,arguments);
    DUX.camUnlocked=false;
    DUX.camFocusId=tid;
    setTimeout(()=>focusCameraOn(tid,1.2,true),20);
    ensureArrowLoop();
    return ret;
  }
  return origTokClick?.apply(this,arguments);
};

/* Clicking the peeking left card while picking target cancels back to action wheel */
document.addEventListener('click',e=>{
  if(DUX.stage!=='picking_target')return;
  const picked=e.target?.closest?.('#vdUI.dux-picking-target .vc.dux-picked-card');
  if(picked){e.stopPropagation();e.preventDefault();A.duxBackAct();}
},true);

if(typeof plBattlePaint==='function'){
  const origPaint=plBattlePaint;
  plBattlePaint=function(){
    const r=origPaint.apply(this,arguments);
    try{paintDuxOverlays()}catch(e){console.warn('vp-dux',e)}
    return r;
  };
}

A.duxTieSwap=async e=>{
  if(DUX.swapBusy)return;
  const a1=e?.dataset?.a1,a2=e?.dataset?.a2;if(!a1||!a2)return;
  DUX.swapBusy=true;
  try{await B()?.swapTieOrder?.(a1,a2)}finally{DUX.swapBusy=false}
};
A.duxTgtPrev=()=>cycleTarget(-1);
A.duxTgtNext=()=>cycleTarget(1);
A.duxAddMultiTgt=()=>{
  const actor=activeActorId(),tid=DUX.previewTarget||DUX.targetList[DUX.targetIdx];
  const act=activePickingAction(actor),ai=actionAreaInfo(actor,act);
  if(!tid||ai.isAreaAttack||ai.maxTargets<=1)return;
  if(!DUX.pickedTargets.includes(tid)){
    if(DUX.pickedTargets.length>=ai.maxTargets){toast?.(`최대 ${ai.maxTargets}명까지 선택할 수 있어요`,1);return;}
    DUX.pickedTargets.push(tid);
    try{window.__VPSfx?.('cursor')}catch(_){}
    applySelectedTarget(actor,false);
  }
};
A.duxRemoveMultiTgt=()=>{
  const actor=activeActorId(),tid=DUX.previewTarget||DUX.targetList[DUX.targetIdx];
  const ix=DUX.pickedTargets.indexOf(tid);
  if(ix>=0){
    DUX.pickedTargets.splice(ix,1);
    try{window.__VPSfx?.('cursor')}catch(_){}
    applySelectedTarget(actor,false);
  }
};
A.duxToggleMultiTgt=()=>{
  const tid=DUX.previewTarget||DUX.targetList[DUX.targetIdx];
  if(tid)togglePickedTarget(activeActorId(),tid);
};

/* Confirm Target -> commit previewTarget / pickedTargets onto action, stack it, re-pop left radial wheel! */
A.duxConfirmTgt=()=>{
  const actor=activeActorId(),last=activePickingAction(actor);
  const ai=actionAreaInfo(actor,last);
  if(!last)return;
  if(ai.isAreaAttack){
    if(!DUX.targetList.length)return toast?.('유효한 적이 없어',1);
    last.target=DUX.targetList[0];
    last.targets=[...DUX.targetList];
    if(DUX.editIdx<0)B()?.selectTarget?.(last.target);
  }else if(ai.maxTargets>1){
    if(!DUX.pickedTargets.length)return toast?.('대상을 1명 이상 선택해 줘',1);
    last.target=DUX.pickedTargets[0];
    last.targets=[...DUX.pickedTargets];
    if(DUX.editIdx<0)B()?.selectTarget?.(last.target);
  }else{
    const tid=DUX.previewTarget||DUX.targetList[DUX.targetIdx]||'';
    if(!tid)return toast?.('대상을 먼저 선택해 줘',1);
    if(DUX.editIdx>=0){
      if(B()?.isValidTarget?.(actor,tid,last.type))last.target=tid;
    }else{
      B()?.selectTarget?.(tid);
      last.target=tid;
    }
    delete last.targets;
  }
  applyTargetTokenHighlight('');
  DUX.pickedKey='';
  DUX.previewTarget='';
  DUX.pickedTargets=[];
  DUX.editIdx=-1;
  DUX.stage='picking_action';
  DUX.tempFolded=false;
  B()?.setAppend?.(true);
  const ui=document.getElementById('vdUI');
  if(ui){ui.classList.remove('dux-pop');void ui.offsetWidth;ui.classList.add('dux-pop');}
  focusCameraOn(actor,1.18);
  paintDuxOverlays();
};

/* Cancel current target selection -> if adding new action, remove it; if editing existing, leave original target untouched */
A.duxBackAct=()=>{
  const actor=activeActorId(),actions=getDraftActions(actor);
  if(DUX.editIdx<0&&actions.length)B()?.removeDraftAction?.(actor,actions.length-1);
  const left=getDraftActions(actor);
  B()?.setAppend?.(left.length>0);
  applyTargetTokenHighlight('');
  DUX.pickedKey='';
  DUX.previewTarget='';
  DUX.editIdx=-1;
  DUX.stage='picking_action';
  DUX.tempFolded=false;
  focusCameraOn(actor,1.18);
  paintDuxOverlays();
};

A.duxEditAct=e=>{
  const actor=activeActorId(),idx=Number(e?.dataset?.i);
  if(!Number.isInteger(idx)||idx<0)return;
  enterTargetPicking(actor,idx);
};

A.duxDelAct=e=>{
  const actor=activeActorId(),idx=Number(e?.dataset?.i);
  B()?.removeDraftAction?.(actor,idx);
  const left=getDraftActions(actor);
  B()?.setAppend?.(left.length>0);
  if(DUX.editIdx===idx)DUX.editIdx=-1;
  else if(DUX.editIdx>idx)DUX.editIdx--;
  if(!left.length){
    applyTargetTokenHighlight('');
    DUX.pickedKey='';DUX.editIdx=-1;
    DUX.stage='picking_action';
    focusCameraOn(actor,1.18);
  }
  paintDuxOverlays();
};

A.duxCommitAll=async()=>{
  await A.oreDeclare?.();
  applyTargetTokenHighlight('');
  DUX.pickedKey='';
  DUX.previewTarget='';
  DUX.editIdx=-1;
  DUX.stage='idle';
  DUX.manualOpen=false;
  releaseCamera(false);
  relayoutRibbonsLater();
  paintDuxOverlays();
};

A.duxRevoke=async()=>{
  await A.oreRevoke?.();
  const actor=activeActorId();
  B()?.setAppend?.(false);
  DUX.pickedKey='';
  DUX.stage='picking_action';
  DUX.tempFolded=false;
  closeActionDetail();
  focusCameraOn(actor,1.26);
  paintDuxOverlays();
};

A.duxToggleMenu=()=>{
  const ui=document.getElementById('vdUI');
  if(DUX.stage==='picking_action'){
    DUX.tempFolded=!DUX.tempFolded;
    if(!DUX.tempFolded&&ui){ui.classList.remove('dux-pop');void ui.offsetWidth;ui.classList.add('dux-pop');}
  }else{
    DUX.manualOpen=!DUX.manualOpen;
    if(DUX.manualOpen&&ui){ui.classList.remove('dux-pop');void ui.offsetWidth;ui.classList.add('dux-pop');}
  }
  paintDuxOverlays();
};
A.duxCamToggle=()=>toggleCameraLock();

function closeActionDetail(){
  DUX.detailActionId='';
  document.getElementById('vpDuxActDetail')?.remove();
  document.querySelectorAll('#vpDuxBrHud .dux-done-item.active,#btStage .vp-ore-ribbon.is-detail-open').forEach(el=>el.classList.remove('active','is-detail-open'));
}
function actionRuleDesc(act,tr,ex){
  const lbl=String(tr?.name||act?.label||'').trim();
  if(/^제어(?:\s|[\[(（]|$)/.test(lbl)){
    const m=lbl.match(/[\[(（]\s*([^\])）]+?)\s*[\])）]/);
    const el=act?.controlElem||tr?.elem||(m?m[1]:'')||'해당 속성';
    return `처리 단계 시작 시 즉시 발동 · 다음 ${el} 공격 또는 ${el}에 대한 방어 1회 판정에서 남는 주사위를 폭−1회 조정할 수 있는 제어 어썸을 얻습니다.`;
  }
  if(/위력\s*증강|차지|컨센트레이트|전투의\s*함성|만트라/.test(lbl)){
    return '위력 증강: 다음 지정 행동에 세트 폭만큼 보너스 주사위를 축적합니다. 주사위 풀 10d 상한을 초과해 굴릴 수 있습니다! (우선 행동)';
  }
  if(/이동\s*봉쇄|속박|구속/.test(lbl)){
    const r=Number(ex?.['범위'])||0;
    return `이동 봉쇄: 폭−1라운드 동안 대상의 모든 방어 세트 높이를 이동 봉쇄 세트의 폭만큼 감소시키고, 비행·굴착 등 이동 기반 유용 특성을 비활성화합니다.${r>0?` (범위 ×${r}: 최대 ${1+r}명)`:''}`;
  }
  if(/투명화|은신|은폐/.test(lbl)){
    return '투명화: 폭−1라운드 동안 공격 대상이 되지 않으며, 알아차리지 못한 적을 공격할 때 +1d를 얻습니다. 공격하거나 뚜렷한 유용 특성을 사용하면 해제됩니다.';
  }
  if(/^유발(?:\s|[\[(（]|$)|유발\s*[\[(（]|^(?:매혹|혼란|공포|격노)$/.test(lbl)){
    return '유발(정신 효과): 폭−1라운드 동안 정신 상태를 부여합니다 · 매혹(시전자 공격 불가) · 혼란(공격 시 1d10: 1~3 아군 오폭, 4~6 무작위 적) · 공포(연속·복수 공격 불가, 방어/도주 +2d) · 격노(공격만 가능, 피격 경직 2 무시).';
  }
  if(/굴착|특수\s*이동|벽\s*통과|수중\s*기동/.test(lbl)){
    return '특수 이동(굴착): 이번 턴 복수 행동 또는 다음 턴에 전술적 우위를 얻습니다 · 공격 시 상대는 먼저 특수 이동 세트를 상쇄해야 하며, 방어 시 특수 이동 세트의 폭 또는 높이를 보강합니다. (이동 봉쇄 중 사용 불가)';
  }
  if(/특이\s*감각|가치\s*판별/.test(lbl)){
    return '특이 감각: 대상의 투명화 등 은폐 세트를 높이와 무관하게 폭으로 상쇄하며, 폭−1라운드 동안 포착한 대상에 대한 모든 비-범위 공격에 +2d 보너스 주사위를 얻습니다.';
  }
  if(/비행|공중\s*기동|활강/.test(lbl)){
    return '비행: 공중에 떠올라 범위 공격에 면역이 되며, 자신에게 향하는 공격과 지상 대상 공격 모두 폭−1d 페널티를 받습니다. (비행+공격 복수 행동으로 급강하 시 페널티 회피)';
  }
  if(/숙련|달인|비스트\s*아이/.test(lbl)){
    return '숙련: 폭−1라운드 동안 관련 행동에 +1d를 얻고, 매 라운드 복수 행동 1회를 주사위 페널티 없이 선언할 수 있습니다.';
  }
  if(/교섭|설득|회화|유혹|위협/.test(lbl)){
    return '교섭: 세트 성공 시 적대적인 섀도와 즉시 대화를 개시해 설득·협상을 진행할 수 있습니다.';
  }
  if(/속성\s*동조|동조|가드\s*킬|브레이크|월(?:\s|$)/.test(lbl)){
    return '속성 동조(Break/Wall): 폭−1회 피격 동안 아군에게는 해당 속성 내성 방향(+1단계), 적에게는 약점 방향(−1단계)으로 상성을 바꿉니다.';
  }
  if(/물체\s*생성|생성|소환물/.test(lbl)){
    return '물체 생성: 전장에 구조물·아이템을 생성해 세트 폭만큼의 전술 이점 보너스 주사위(+폭d)를 만듭니다.';
  }
  if(/치명적인\s*힘|심연의\s*응시|즉사|하마|무드/.test(lbl)){
    return '치명적인 힘(하마/무드): 난이도(약점 3 / 보통 5 / 내성 7 + 권능) 달성 시 일반 섀도 즉사 또는 상급 섀도 부위 1개 즉시 파괴! 대신 시전자도 반동 피해를 입습니다.';
  }
  if(/흡수|흡혈|흡마|드레인/.test(lbl)){
    return '흡수: 다음 공격(또는 동시 복수 행동)이 가한 피해 이내에서 폭−1만큼 자신의 HP를 즉시 흡수 회복합니다.';
  }
  if(/거대화|거인화/.test(lbl)){
    return '거대화: 이번 라운드 동안 모든 부위에 폭−1 강인함, 모든 공격에 폭−1 위력을 얻는 대신 모든 행동 속도가 폭−1 감소합니다.';
  }
  if(/불운\s*부여|불운|저주\s*방해/.test(lbl)){
    return '불운 부여: 대상에게 주사위 페널티(지속 −1d×폭R 또는 강렬 −폭d×1R)를 주고, 투명화·비행·굴착 등 상대의 활용 효과를 즉시 상쇄합니다.';
  }
  if(/내비게이션|내비|유도\s*표식/.test(lbl)){
    return '내비게이션: 적 또는 아군 1명에게 폭 회짜리 표식을 남깁니다. 적 표식을 공격하거나 아군 표식을 도울 때마다 행동자가 1 HP를 회복합니다.';
  }
  if(/무효화|테트라칸|마카라칸/.test(lbl)){
    return '무효화: 지정 속성의 적 공격을 상쇄 판정 없이 완전히 취소합니다(효과 강화당 사용 횟수 +1). 정신/상태이상 무효화 시 즉시 해제 및 폭−1R 보호.';
  }
  if(/오버드라이브|히트라이저|한계\s*돌파/.test(lbl)){
    return '오버드라이브(히트라이저): 다음 폭−1회 행동에 고속×1 · 위력×1 · 중량×1을 부여하는 대신, 매 행동 종료 시 오버드라이브 부위에 1 반동 피해를 입습니다.';
  }
  if(/변신|석화|황금의\s*손길|변이/.test(lbl)){
    return '변신: 난이도 5 달성 시 폭−1라운드 동안 대상을 무해한 형태로 바꿔 모든 속성 내성·약점을 없앱니다. (석화/얼음 등 고정형은 행동 불가 + 강인함 +2)';
  }
  if(/부활|리캄|사마리캄|소생/.test(lbl)){
    return '부활(리캄): HP 0으로 파괴된 부위를 폭 + 보유 치유 등급만큼 복구합니다. 사용마다 난이도가 0→3→6→9로 오르며, 난이도 9에서는 폭×2 반동 피해를 입습니다.';
  }
  if(/초인적인\s*힘|괴력/.test(lbl)){
    return '초인적인 힘: 속성 약점을 맞히지 않고도 대상을 즉시 다운(폭−1R)시킵니다.';
  }
  if(/진정|수면|도르미나|자장가/.test(lbl)){
    return '진정(수면): 대상 두뇌 난이도 돌파 시 폭−1라운드 동안 재웁니다. 잠든 대상은 방어 불가, 공격자는 어썸 +1(+1d) 획득. 피해를 받으면 즉시 깨어납니다.';
  }
  if(/워프|순간\s*이동|텔레포트|트래리스트/.test(lbl)){
    return '워프: 전술 이점 보너스 주사위(+폭d)를 만들거나, 범위 등급만큼 동료를 데리고 전투에서 비상 탈출합니다.';
  }
  if(/^(?:분석|탐지)(?:\s|[\[(（]|$)/.test(lbl)||act?.type==='analyze'){
    return '섀도의 정보를 공개합니다 · 높이 1~3: 약점/내성/특성 1개 · 높이 4~6: 모든 약점/내성 또는 부위 1개 모든 특성 · 높이 7~9: 모든 약점·내성 또는 상급 기믹 1개 · 높이 10: 모든 기믹.';
  }
  if(/^(?:강화\s*효과\s*해제|강화\s*해제|해제|데카쟈)(?:\s|[\[(（]|$)|데카쟈|강화\s*(?:효과\s*)?해제/.test(lbl)){
    const r=Number(ex?.['범위'])||0;
    return `적 대상에게 적용된 모든 버프(타루/라쿠/스쿠카쟈)의 지속 횟수를 폭−1만큼 줄이고 0 이하 시 즉시 해제합니다.${r>0?` (범위 ×${r}: 대상 최대 ${1+r}명)`:''}`;
  }
  if(/^(?:갱신|정화|데쿤다)(?:\s|[\[(（]|$)|데쿤다|정화/.test(lbl)){
    const r=Number(ex?.['범위'])||0;
    return `아군 대상에게 적용된 모든 디버프(타룬/라쿤/스쿤다)의 지속 횟수를 폭−1만큼 줄이고 0 이하 시 즉시 해제합니다.${r>0?` (범위 ×${r}: 대상 최대 ${1+r}명)`:''}`;
  }
  if(lbl==='상태이상 치료'||/상태이상\s*(?:치료|회복|해제)/.test(lbl)){
    const r=Number(ex?.['범위'])||0;
    return `아군 대상의 상태이상을 즉시 해제합니다.${r>0?` (범위 ×${r}: 대상 최대 ${1+r}명)`:''}`;
  }
  if(typeof BUFFS==='object'&&BUFFS){
    const bk=Object.keys(BUFFS).find(k=>lbl.includes(k));
    if(bk){
      const ext=BUFFS[bk].t==='buff'?'아군에게 부여합니다. 중첩 시 가산되지 않고 더 큰 지속 횟수로 덮어씁니다.':'적에게 부여합니다. 중첩 시 가산되지 않고 더 큰 지속 횟수로 덮어씁니다.';
      return `${bk}: ${BUFFS[bk].d}. (${ext})`;
    }
  }
  if(act?.type==='attack'){
    const r=Number(ex?.['범위'])||0,pw=Number(ex?.['위력'])||0;
    return r>0
      ?`범위 공격(범위 ×${r}): 적 전원에게 폭−1+${r}개의 무작위 부위 타격 주사위를 굴려 피해를 줍니다.${pw?` (강인함 ${pw} 무시)`:''}`
      :`단일 공격: 폭−1${pw?` + 위력 ${pw}`:''} 대미지를 주며, 세트 높이로 피격 부위가 결정됩니다.`;
  }
  if(['guard','defense'].includes(act?.type)){
    const cnt=Number(ex?.['반격 피해'])||0;
    return `방어: 세트 폭만큼 상쇄 주사위를 생성해 적의 공격 세트를 약화·파괴합니다.${cnt?` 완전 방어 시 반격 피해 ${cnt} 발동.`:''}`;
  }
  if(act?.type==='heal'){
    const rk=Number(ex?.['치유']||tr?.rank)||1;
    return `치유 ×${rk}: 대상 부위의 체력을 회복합니다. (폭과 치유 단계에 따라 회복량 배분)`;
  }
  if(act?.type==='ailment'){
    return `상태이상(${tr?.ail||lbl}): 대상에게 상태이상을 부여합니다. 지속 라운드는 폭−1 + 등급입니다.`;
  }
  if(act?.type==='wait')return '대기: 이번 라운드에 행동을 보류합니다.';
  if(act?.type==='stand')return '일어나기: 다운 상태에서 회복합니다.';
  if(act?.type==='escape')return '도주: 전투 이탈을 시도합니다.';
  return '';
}
function openActionDetail(actor,actionId,idx){
  if(!actor)return;
  const rec=B()?.actorData?.(actor);
  const actions=rec?.actions||[];
  const act=(actionId&&actions.find(a=>a.id===actionId))||(Number.isInteger(idx)&&actions[idx])||null;
  if(!act){closeActionDetail();return;}
  if(DUX.detailActionId&&DUX.detailActionId===act.id){closeActionDetail();return;}
  DUX.detailActionId=act.id||String(idx);
  const M=plBtModel();
  const td=B()?.traitData?.(actor,act)||{};
  const tr=td.trait||{};
  const part=td.part||null;
  const ex=B()?.actionEx?.(actor,act)||{};
  const pex=part?.pex||td.partExtras||{};
  const fl=tr.fl||part?.pfl||{};
  const typeNames={attack:'공격',ailment:'상태이상',heal:'치유',useful:'유용 / 보조',guard:'방어',defense:'방어',analyze:'분석',negotiate:'교섭',escape:'도주',wait:'대기',item:'아이템'};
  const kindStr=tr.type||typeNames[act.type]||act.type||'행동';
  const elemStr=tr.elem||(act.type==='attack'?'물리':'');
  const tName=act.target?(plBtFind(act.target,M)?.name||act.target):'대상 없음';
  let pool=null;try{pool=window.__VP_orePool?.(actor,act)}catch(_){}
  const pills=[];
  pills.push(`<span class="dux-ad-pill">${esc(kindStr)}${elemStr?` · ${esc(elemStr)}`:''}</span>`);
  if(part?.name)pills.push(`<span class="dux-ad-pill">부위: ${esc(part.name)}</span>`);
  if(pool!=null)pills.push(`<span class="dux-ad-pill">주사위 풀 ${pool}d</span>`);
  pills.push(`<span class="dux-ad-pill">대상: ${esc(tName)}</span>`);
  if(tr.buff)pills.push(`<span class="dux-ad-pill">버프/디버프: ${esc(tr.buff)}</span>`);
  if(tr.ail)pills.push(`<span class="dux-ad-pill">상태이상: ${esc(tr.ail)}</span>`);
  const exEntries=[...Object.entries(ex),...Object.entries(pex)].filter(([,v])=>v&&Number(v)!==0&&v!==false);
  const flEntries=Object.entries(fl).filter(([,v])=>v&&Number(v)!==0&&v!==false);
  const tagsHtml=(exEntries.length||flEntries.length)
    ?`<div class="dux-ad-tags">`+
      exEntries.map(([k,v])=>`<span class="dux-ad-ex">✦ ${esc(k)}${v===true?'':` ${esc(v)}`}</span>`).join('')+
      flEntries.map(([k,v])=>`<span class="dux-ad-fl">▾ ${esc(k)}${v===true?'':` ${esc(v)}`}</span>`).join('')+
      `</div>`
    :`<div class="dux-ad-tags"><span class="dux-ad-ex" style="opacity:.6">추가 특성(고속·위력·범위 등) 없음</span></div>`;
  const customNote=tr.note||tr.desc||'';
  const ruleNote=actionRuleDesc(act,tr,ex);
  const note=ruleNote&&customNote?`${ruleNote}\n${customNote}`:(ruleNote||customNote);
  const noteHtml=note?`<div class="dux-ad-note">${esc(note)}</div>`:'';
  let box=document.getElementById('vpDuxActDetail');
  if(!box){box=document.createElement('div');box.id='vpDuxActDetail';document.body.appendChild(box);}
  const br=document.getElementById('vpDuxBrHud');
  if(br&&br.classList.contains('on')){const r=br.getBoundingClientRect();box.style.bottom=Math.max(120,Math.round(innerHeight-r.top+10))+'px';}
  else box.style.bottom='116px';
  const impactBar=typeof window.__VP_declareImpactHtml==='function'?window.__VP_declareImpactHtml(actor,[act]):'';
  box.innerHTML=`<div class="dux-ad-hd"><div><div class="dux-ad-title">${esc(act.label||act.key||'행동')}</div><div class="dux-ad-sub">${esc(plBtFind(actor,M)?.name||actor)}의 선언 행동 상세</div></div><button type="button" class="dux-ad-x" data-a="duxCloseDetail" title="닫기">✕</button></div>`+
    `<div class="dux-ad-meta">${pills.join('')}</div>${tagsHtml}${impactBar}${noteHtml}`;
  document.querySelectorAll('#vpDuxBrHud .dux-done-item').forEach(el=>el.classList.toggle('active',el.dataset.actionId===DUX.detailActionId));
  document.querySelectorAll('#btStage .vp-ore-ribbon').forEach(el=>el.classList.toggle('is-detail-open',el.dataset.actionId===DUX.detailActionId));
}
A.duxShowDetail=e=>{
  openActionDetail(e?.dataset?.actor||activeActorId(),e?.dataset?.actionId||'',Number(e?.dataset?.idx));
};
A.duxCloseDetail=()=>closeActionDetail();

/* Live skill description card while action wheel (#vdUI) is pointing at an action */
// Closing the command wheel only slides it out (opacity 0), so offsetParent alone still says "visible"
function wheelShown(ui){return !!(ui&&ui.isConnected&&ui.offsetParent&&!document.getElementById('btWrap')?.classList.contains('vt-cmd-off')&&(!document.body.classList.contains('rux-hide-wheel')||document.body.classList.contains('rsx-om-wheel-open')));}
function syncWheelInfo(item,ui){
  let box=document.getElementById('vpDuxWheelInfo');
  const wrap=document.getElementById('btWrap');
  const visible=!!(wheelShown(ui)&&item&&!wrap?.classList.contains('dux-picking-target')&&!wrap?.classList.contains('dux-folded')&&!ui.classList.contains('dux-picking-target'));
  if(!visible){box?.classList.remove('on');return;}
  const actor=activeActorId()||B()?.ownActor?.()||'';
  const k=String(item.k||''),raw=k.startsWith('sh:')?k.slice(3):k,parts=raw.split(':');
  const type=parts[0]||'';
  const ctx=window.__VP_actCtx?.();
  let act=ctx?.list?.find?.(x=>x.key===k)||null;
  if(!act&&actor){
    const M=plBtModel(),r=M&&plBtFind(actor,M);
    if(r?.kind==='s'&&r.s){
      const pi=Number(parts[1]),ti=Number(parts[2]);
      const sp=r.s.parts?.[pi],ts=sp&&typeof parseQualities==='function'?parseQualities(sp.q||'').traits||[]:[];
      const tr=ts[ti];
      act={key:k,type:type==='공격'?'attack':type,label:item.label||tr?.name||'',partIndex:Number.isInteger(pi)?pi:null,traitIndex:Number.isInteger(ti)?ti:null};
    }
  }
  act=act||{key:k,type,label:item.label||''};
  const td=(actor&&B()?.traitData?.(actor,act))||{};
  const tr=td.trait||{};
  const part=td.part||null;
  const ex=(actor&&B()?.actionEx?.(actor,act))||tr.ex||{};
  const typeNames={attack:'공격',ailment:'상태이상',heal:'치유',useful:'유용 / 보조',guard:'방어',defense:'방어',analyze:'분석',negotiate:'교섭',escape:'도주',wait:'대기',item:'아이템',stand:'일어나기',down:'다운',baton:'배턴 터치',cure:'상태이상 치료'};
  const kindStr=tr.type||typeNames[act.type]||item.m?.kind||'행동';
  const elemStr=tr.elem||(act.type==='attack'?'물리':'');
  const customDesc=tr.note||tr.desc||'';
  const ruleDesc=actionRuleDesc(act,tr,ex);
  const desc=ruleDesc&&customDesc?`${ruleDesc} · ${customDesc}`:(ruleDesc||customDesc);
  const exEntries=Object.entries(ex||{}).filter(([,v])=>v&&Number(v)!==0&&v!==false);
  const EX_HELP={
    '위력':v=>`공격 대미지 +${v} (범위 공격 시 강인함 ${v} 무시)`,
    '고속':v=>`행동 처리 속도 +${v}`,
    '범위':v=>act.type==='attack'?`적 전원에게 폭−1+${v}d 타격 주사위`:`최대 ${1+Number(v)}명에게 동시 적용`,
    '효과 강화':v=>`유용·방어 세트의 폭 +1 또는 높이 +2 선택 강화 (${v}회)`,
    '유연성':v=>`세트 폭 ±1 ↔ 높이 ∓2 조정 (최대 ${v}단계)`,
    '항상 성공':()=>'굴림에 실패해도 2×1 기본 세트로 성공 가능 (현기증 시 무효)',
    '반격 피해':v=>`완전 방어 또는 피격 시 물리 반격 ${v}d`,
    '치유':v=>`회복 단계 ×${v}`,
    '강인함':v=>`피격 대미지 −${v}`,
    '중량':v=>`피격 경직 ${v}회 흡수`,
    '치명타':v=>`추가 치명타 주사위 +${v}d`
  };
  const exDetails=exEntries.map(([ek,ev])=>{
    const fn=EX_HELP[ek];
    const txt=fn?fn(ev):(typeof EXTRAS==='object'&&EXTRAS[ek]?.d?EXTRAS[ek].d:'');
    return txt?`<div><b>✦ ${esc(ek)}${ev===true?'':` ×${esc(ev)}`}</b> — ${esc(txt)}</div>`:'';
  }).filter(Boolean);
  const pills=[
    part?.name?`<span class="dwi-pill">부위: ${esc(part.name)}</span>`:'',
    item.m?.pool?`<span class="dwi-pill">풀 ${esc(item.m.pool)}</span>`:'',
    ...exEntries.map(([ek,ev])=>`<span class="dwi-pill ex">✦ ${esc(ek)}${ev===true?'':` ${esc(ev)}`}</span>`)
  ].filter(Boolean);
  const imp=actor&&typeof window.__VP_declareImpactHtml==='function'?window.__VP_declareImpactHtml(actor,[act]):'';
  if(!desc&&!pills.length&&!imp){box?.classList.remove('on');return;}
  if(!box){box=document.createElement('div');box.id='vpDuxWheelInfo';document.body.appendChild(box);}
  const qd=document.getElementById('vpRsxQuickDock');
  const qdRect=qd&&qd.classList.contains('on')&&qd.offsetHeight>0?qd.getBoundingClientRect():null;
  box.style.bottom=(qdRect?Math.max(22,Math.round(innerHeight-qdRect.top+10)):22)+'px';
  box.innerHTML=`<div class="dwi-hd"><span class="dwi-title">${esc(item.label||act.label||'행동')}</span><span class="dwi-kind">${esc(kindStr)}${elemStr?` · ${esc(elemStr)}`:''}</span></div>`+
    (pills.length?`<div class="dwi-meta">${pills.join('')}</div>`:'')+
    (desc?`<div class="dwi-desc">${esc(desc)}</div>`:'')+
    (exDetails.length?`<div class="dwi-exlist">${exDetails.join('')}</div>`:'')+
    imp;
  box.classList.add('on');
}
window.__VP_onDialFocus=syncWheelInfo;
setInterval(()=>{
  const box=document.getElementById('vpDuxWheelInfo');
  if(!box||!box.classList.contains('on'))return;
  const ui=document.getElementById('vdUI'),wrap=document.getElementById('btWrap');
  if(!wheelShown(ui)||wrap?.classList.contains('dux-picking-target')||wrap?.classList.contains('dux-folded')||ui.classList.contains('dux-picking-target'))box.classList.remove('on');
},250);

/* Clicking any declared action ribbon on the battlefield opens its skill/rule explanation */
document.addEventListener('click',e=>{
  const rib=e.target?.closest?.('#btStage .vp-ore-ribbon[data-action-id]');
  if(rib){
    const actor=rib.dataset.actor||'';
    const aid=rib.dataset.actionId||'';
    if(actor&&aid){e.stopPropagation();openActionDetail(actor,aid);}
    return;
  }
  if(DUX.detailActionId&&!e.target?.closest?.('#vpDuxActDetail,#vpDuxBrHud .dux-done-item')){
    closeActionDetail();
  }
},true);
addEventListener('keydown',e=>{
  if(e.key==='Escape'&&DUX.detailActionId&&!e.isComposing){
    e.preventDefault();e.stopImmediatePropagation();closeActionDetail();
  }
},true);

addEventListener('keydown',e=>{
  if(!inOreDeclare()||!isDialOn()||e.isComposing)return;
  if(e.target?.closest?.('input,textarea,select,[contenteditable]')||document.querySelector('.modal-bg.on,.modal.on'))return;
  if(e.key==='f'||e.key==='F'){e.preventDefault();toggleCameraLock();return}
  if(DUX.stage==='picking_target'){
    if(e.key==='ArrowLeft'){e.preventDefault();cycleTarget(-1);return}
    if(e.key==='ArrowRight'){e.preventDefault();cycleTarget(1);return}
    if(e.key===' '||e.code==='Space'){e.preventDefault();A.duxToggleMultiTgt();return}
    if(e.key==='Enter'){
      e.preventDefault();
      const actor=activeActorId(),ai=actionAreaInfo(actor,activePickingAction(actor));
      const tid=DUX.previewTarget||DUX.targetList[DUX.targetIdx];
      if(!ai.isAreaAttack&&ai.maxTargets>1&&tid&&!DUX.pickedTargets.includes(tid)&&DUX.pickedTargets.length<ai.maxTargets)A.duxAddMultiTgt();
      else A.duxConfirmTgt();
      return;
    }
    if(e.key==='Escape'){e.preventDefault();A.duxBackAct();return}
  }else if(e.key==='Escape'&&DUX.detailActionId){
    e.preventDefault();closeActionDetail();return;
  }else if(e.key==='Escape'&&DUX.stage==='picking_action'&&!DUX.tempFolded){
    e.preventDefault();DUX.tempFolded=true;paintDuxOverlays();return;
  }else if(e.key==='Escape'&&DUX.manualOpen){
    e.preventDefault();DUX.manualOpen=false;paintDuxOverlays();return;
  }else if(e.key==='Escape'&&!DUX.camUnlocked&&DUX.camFocusId){
    e.preventDefault();releaseCamera(true);
  }
},true);

document.addEventListener('dblclick',e=>{
  if(!inOreDeclare())return;
  if(e.target?.closest?.('#btMap')&&!e.target.closest('.tk2')){
    if(!DUX.camUnlocked&&DUX.camFocusId)releaseCamera(true);
  }
});

/* Track whether pointerdown began on a token or HUD so token clicks never fire empty-background cancel */
document.addEventListener('pointerdown',e=>{
  DUX.downOnUiOrTok=!!e.target?.closest?.('.tk2,#vpDuxTargetHud,#vpDuxNavBar,#vpDuxBrHud,#vdUI,#vpDuxCamBar,#vpOtBar,#plOoc');
},true);

/* Clicking genuinely empty battlefield background during target selection cancels the current action selection */
document.addEventListener('click',e=>{
  if(!inOreDeclare()||DUX.stage!=='picking_target')return;
  if(DUX.downOnUiOrTok)return;
  if(!e.target?.closest?.('#btMap'))return;
  if(e.target.closest('.tk2,#vpDuxTargetHud,#vpDuxNavBar,#vpDuxBrHud,#vdUI,#vpDuxCamBar,#vpOtBar,#plOoc'))return;
  A.duxBackAct();
});

/* Hovering a confirmed action in the bottom-right stack shows the lock-on reticle on its target (or simulates ribbon hover when declared) */
let simHoverRib=null;
function clearSimRibbonHover(){
  if(simHoverRib){simHoverRib.classList.remove('dux-rib-hover-sim');if(hoverRib===simHoverRib)hoverRib=null;simHoverRib=null;ensureArrowLoop();}
}
document.addEventListener('pointerover',e=>{
  const doneItem=e.target?.closest?.('#vpDuxBrHud .dux-done-item');
  if(doneItem){
    const aid=doneItem.dataset.actionId||'';
    const rib=aid&&document.querySelector(`#btStage .vp-ore-ribbon[data-action-id="${CSS.escape(aid)}"]`);
    if(simHoverRib&&simHoverRib!==rib)simHoverRib.classList.remove('dux-rib-hover-sim');
    if(rib){
      simHoverRib=rib;
      rib.classList.add('dux-rib-hover-sim');
      hoverRib=rib;
      ensureArrowLoop();
    }
    return;
  }
  if(!inOreDeclare()||DUX.stage==='picking_target')return;
  const item=e.target?.closest?.('#vpDuxBrHud .dux-qitem');
  if(item){
    const ids=(item.dataset.targets||item.dataset.target||'').split(',').map(s=>s.trim()).filter(Boolean);
    if(ids.length)applyTargetTokenHighlight(ids,ids.length>1?ids:[]);
  }
},true);
document.addEventListener('pointerout',e=>{
  const doneItem=e.target?.closest?.('#vpDuxBrHud .dux-done-item');
  if(doneItem&&!doneItem.contains(e.relatedTarget)){clearSimRibbonHover();return;}
  if(!inOreDeclare()||DUX.stage==='picking_target')return;
  const item=e.target?.closest?.('#vpDuxBrHud .dux-qitem');
  if(item&&!item.contains(e.relatedTarget))applyTargetTokenHighlight('');
},true);

/* Clicking a battlefield ribbon also opens its skill detail popover; clicking outside closes it */
document.addEventListener('click',e=>{
  const rib=e.target?.closest?.('#btStage .vp-ore-ribbon');
  if(rib&&rib.dataset.actor&&rib.dataset.actionId){
    e.stopPropagation();
    openActionDetail(rib.dataset.actor,rib.dataset.actionId,-1);
    return;
  }
  if(DUX.detailActionId&&!e.target?.closest?.('#vpDuxActDetail,#vpDuxBrHud .dux-done-item,#btStage .vp-ore-ribbon')){
    closeActionDetail();
  }
},true);

/* Hovering a declared action ribbon OR focusing a token draws vivid crimson arrows */
let hoverRib=null,hoverArrowRaf=0;
function buildArrowSvg(rib,tid,actorId,withRing,ox=0,oy=0){
  const tok=PL.tokEls?.get(tid)||document.querySelector(`#btToks [data-tid="${CSS.escape(tid)}"]`);
  if(!tok||!tok.isConnected)return '';
  const rr=rib.getBoundingClientRect(),tr=tok.getBoundingClientRect();
  const tx=tr.left-ox+tr.width/2,ty=tr.top-oy+tr.height/2;
  const rad=Math.min(tr.width,tr.height)*.48;
  const isSelf=tid===actorId;
  let sx,sy,ex,ey,cx,cy;
  if(isSelf){
    sx=rr.left-ox+18;sy=rr.top-oy+rr.height*.35;
    ex=tx+rad*.68;ey=ty-rad*.68;
    cx=(sx+ex)/2;cy=Math.min(sy,ey)-52;
  }else{
    const rcx=rr.left-ox+rr.width/2,rcy=rr.top-oy+rr.height/2;
    sx=tx>=rcx?rr.right-ox-12:rr.left-ox+12;
    sy=rcy;
    const dx=tx-sx,dy=ty-sy,dist=Math.hypot(dx,dy)||1;
    const pad=Math.min(rad+12,dist*.45);
    ex=tx-dx/dist*pad;ey=ty-dy/dist*pad;
    const sdx=ex-sx,sdy=ey-sy,segDist=Math.hypot(sdx,sdy)||1;
    const mx=(sx+ex)/2,my=(sy+ey)/2;
    const bend=segDist<65?0:Math.min(72,(segDist-55)*.22);
    let nx=-sdy/segDist,ny=sdx/segDist;
    if(ny>0){nx=-nx;ny=-ny;}
    cx=mx+nx*bend;cy=my+ny*bend;
  }
  const ang=Math.atan2(ey-cy,ex-cx),hl=27,hw=13;
  const bx=ex-Math.cos(ang)*hl,by=ey-Math.sin(ang)*hl;
  const px=-Math.sin(ang)*hw,py=Math.cos(ang)*hw;
  const head=`${ex.toFixed(1)},${ey.toFixed(1)} ${(bx+px).toFixed(1)},${(by+py).toFixed(1)} ${(bx-px).toFixed(1)},${(by-py).toFixed(1)}`;
  const d=`M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
  const isFig=tok.classList.contains('figure');
  const ringSvg=!withRing?'':isFig
    ?`<g class="dux-fig-reticle"><circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="16" fill="rgba(12,10,16,.28)" stroke="#ff1e38" stroke-width="2.6" stroke-dasharray="6 4"/><circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="4.5" fill="#ff1e38" stroke="#fff" stroke-width="1.8"/><line x1="${(tx-23).toFixed(1)}" y1="${ty.toFixed(1)}" x2="${(tx-11).toFixed(1)}" y2="${ty.toFixed(1)}" stroke="#fff" stroke-width="2" stroke-linecap="round"/><line x1="${(tx+11).toFixed(1)}" y1="${ty.toFixed(1)}" x2="${(tx+23).toFixed(1)}" y2="${ty.toFixed(1)}" stroke="#fff" stroke-width="2" stroke-linecap="round"/><line x1="${tx.toFixed(1)}" y1="${(ty-23).toFixed(1)}" x2="${tx.toFixed(1)}" y2="${(ty-11).toFixed(1)}" stroke="#fff" stroke-width="2" stroke-linecap="round"/><line x1="${tx.toFixed(1)}" y1="${(ty+11).toFixed(1)}" x2="${tx.toFixed(1)}" y2="${(ty+23).toFixed(1)}" stroke="#fff" stroke-width="2" stroke-linecap="round"/></g>`
    :`<circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="${(rad+6).toFixed(1)}" fill="none" stroke="rgba(255,30,56,.85)" stroke-width="3" stroke-dasharray="10 6"/>`;
  return ringSvg+
    `<path d="${d}" fill="none" stroke="rgba(255,20,52,.42)" stroke-width="11" stroke-linecap="round"/>`+
    `<path d="${d}" fill="none" stroke="#ff1e38" stroke-width="4.2" stroke-linecap="round"/>`+
    `<path class="dux-arr-dash" d="${d}" fill="none" stroke="#ffe4e8" stroke-width="2" stroke-linecap="round" stroke-dasharray="9 15"/>`+
    `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="4.5" fill="#ff1e38" stroke="#fff" stroke-width="1.8"/>`+
    `<polygon points="${head}" fill="#ff1e38" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/>`;
}
function clearRibbonVisuals(){
  document.getElementById('vpDuxHoverArrow')?.remove();
  document.querySelectorAll('#btToks .tk2.dux-hover-tgt').forEach(el=>el.classList.remove('dux-hover-tgt'));
  document.querySelectorAll('#btStage .vp-ore-ribbon.dux-rib-dim,#btStage .vp-ore-ribbon.dux-rib-focused').forEach(el=>el.classList.remove('dux-rib-dim','dux-rib-focused'));
}
function buildTokenToTokenArrowSvg(fromId,toId,theme='blue',ox=0,oy=0){
  const fTok=PL.tokEls?.get(fromId)||document.querySelector(`#btToks [data-tid="${CSS.escape(fromId)}"]`);
  const tTok=PL.tokEls?.get(toId)||document.querySelector(`#btToks [data-tid="${CSS.escape(toId)}"]`);
  if(!fTok?.isConnected||!tTok?.isConnected)return '';
  const fr=fTok.getBoundingClientRect(),tr=tTok.getBoundingClientRect();
  const fx=fr.left-ox+fr.width/2,fy=fr.top-oy+fr.height/2;
  const tx=tr.left-ox+tr.width/2,ty=tr.top-oy+tr.height/2;
  const frad=Math.min(fr.width,fr.height)*.48,trad=Math.min(tr.width,tr.height)*.48;
  const isSelf=fromId===toId;
  let sx,sy,ex,ey,cx,cy;
  if(isSelf){
    // Bold unmistakable loop on the right side of the token (clear of stat card above)
    sx=fx+frad*.55;sy=fy-frad*.85;
    ex=fx+frad*.92;ey=fy+frad*.55;
    cx=fx+frad*2.75;cy=fy-frad*.15;
  }else{
    const dx=tx-fx,dy=ty-fy,dist=Math.hypot(dx,dy)||1;
    sx=fx+dx/dist*Math.min(frad+6,dist*.3);
    sy=fy+dy/dist*Math.min(frad+6,dist*.3);
    ex=tx-dx/dist*Math.min(trad+14,dist*.4);
    ey=ty-dy/dist*Math.min(trad+14,dist*.4);
    const sdx=ex-sx,sdy=ey-sy,segDist=Math.hypot(sdx,sdy)||1;
    const mx=(sx+ex)/2,my=(sy+ey)/2;
    const bend=segDist<65?0:Math.min(72,(segDist-55)*.22);
    let nx=-sdy/segDist,ny=sdx/segDist;
    if(ny>0){nx=-nx;ny=-ny;}
    cx=mx+nx*bend;cy=my+ny*bend;
  }
  const ang=Math.atan2(ey-cy,ex-cx),hl=27,hw=13;
  const bx=ex-Math.cos(ang)*hl,by=ey-Math.sin(ang)*hl;
  const px=-Math.sin(ang)*hw,py=Math.cos(ang)*hw;
  const head=`${ex.toFixed(1)},${ey.toFixed(1)} ${(bx+px).toFixed(1)},${(by+py).toFixed(1)} ${(bx-px).toFixed(1)},${(by-py).toFixed(1)}`;
  const d=`M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
  const glow=theme==='blue'?'rgba(56,189,248,.42)':'rgba(255,20,52,.42)';
  const main=theme==='blue'?'#18a8ff':'#ff1e38';
  const dash=theme==='blue'?'#e0f7ff':'#ffe4e8';
  return `<path d="${d}" fill="none" stroke="${glow}" stroke-width="11" stroke-linecap="round"/>`+
    `<path d="${d}" fill="none" stroke="${main}" stroke-width="4.2" stroke-linecap="round"/>`+
    `<path class="dux-arr-dash" d="${d}" fill="none" stroke="${dash}" stroke-width="2" stroke-linecap="round" stroke-dasharray="9 15"/>`+
    `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="4.5" fill="${main}" stroke="#fff" stroke-width="1.8"/>`+
    `<polygon points="${head}" fill="${main}" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/>`;
}
function paintFocusAndRibbonArrows(){
  hoverArrowRaf=0;
  const activeTurnTok=document.querySelector('#btToks .tk2[data-dux-turn="1"]');
  if(activeTurnTok)updateDeclTurnShadowVec(activeTurnTok);
  const stage=document.getElementById('btStage');
  const camActive=!!stage?.classList.contains('vpd-cam');
  const fid=DUX.camFocusId||'';
  const picking=inOreDeclare()&&DUX.stage==='picking_target';
  const rsxAct=oreData()?.phase==='resolve'?window.__VP_rsxActive:null;
  if(hoverRib&&!hoverRib.isConnected)hoverRib=null;
  if(!hoverRib&&!fid&&!camActive&&!picking&&!rsxAct){clearRibbonVisuals();return;}
  if(camActive||picking){
    if(camActive)window.__VP_layoutTokenRibbons?.();
    if(typeof plTgtPos==='function')plTgtPos();
    positionAreaTpCards();
  }
  const sr=stage?stage.getBoundingClientRect():{left:0,top:0};
  const ox=sr.left,oy=sr.top;
  const ribs=stage?[...stage.querySelectorAll('.vp-ore-ribbon')]:[];
  const parts=[];
  const hoverTgts=new Set();
  if(picking){
    const actor=activeActorId(),act=activePickingAction(actor),ai=actionAreaInfo(actor,act);
    // Keep incoming crimson arrows targeting YOURSELF (actor), without cluttering the target being chosen
    if(actor){
      for(const r of ribs){
        const ids=(r.dataset.targets||'').split(',').map(s=>s.trim()).filter(Boolean);
        const hits=ids.includes(actor);
        r.classList.toggle('dux-rib-focused',hits);
        r.classList.toggle('dux-rib-dim',!hits);
        if(hits)parts.push(buildArrowSvg(r,actor,r.dataset.actor||'',false,ox,oy));
      }
    }else{
      for(const r of ribs)r.classList.remove('dux-rib-dim','dux-rib-focused');
    }
    // Show blue arrows for already-stacked draft actions (not yet final-declared)
    const confirmed=getConfirmedDrafts(actor);
    for(const ca of confirmed){
      if(DUX.editIdx>=0&&ca===act)continue;
      for(const tid of getActionTargetIds(actor,ca))parts.push(buildTokenToTokenArrowSvg(actor,tid,'blue',ox,oy));
    }
    // And draw vivid blue preview arrow(s) for the action currently being targeted
    const tgts=ai.isAreaAttack
      ?DUX.targetList
      :ai.maxTargets>1
        ?[...new Set([...DUX.pickedTargets,...(DUX.previewTarget?[DUX.previewTarget]:[])])]
        :(DUX.previewTarget?[DUX.previewTarget]:[]);
    for(const tid of tgts)parts.push(buildTokenToTokenArrowSvg(actor,tid,'blue',ox,oy));
  }else if(hoverRib){
    const ids=(hoverRib.dataset.targets||'').split(',').map(s=>s.trim()).filter(Boolean);
    const aid=hoverRib.dataset.actor||'';
    for(const r of ribs){r.classList.toggle('dux-rib-focused',r===hoverRib);r.classList.toggle('dux-rib-dim',!!fid&&r!==hoverRib);}
    for(const tid of ids){
      hoverTgts.add(tid);
      const tok=PL.tokEls?.get(tid)||document.querySelector(`#btToks [data-tid="${CSS.escape(tid)}"]`);
      tok?.classList.add('dux-hover-tgt');
      parts.push(buildArrowSvg(hoverRib,tid,aid,true,ox,oy));
    }
  }else if(fid){
    let ringDrawn=false;
    for(const r of ribs){
      const ids=(r.dataset.targets||'').split(',').map(s=>s.trim()).filter(Boolean);
      const hits=ids.includes(fid);
      r.classList.toggle('dux-rib-focused',hits);
      r.classList.toggle('dux-rib-dim',!hits);
      if(hits){
        parts.push(buildArrowSvg(r,fid,r.dataset.actor||'',!ringDrawn&&DUX.stage!=='picking_target',ox,oy));
        ringDrawn=true;
      }
    }
    // Also show blue arrows for the current actor's stacked draft actions before final declaration!
    if(inOreDeclare()&&DUX.stage==='picking_action'){
      const actor=activeActorId();
      for(const ca of getConfirmedDrafts(actor)){
        for(const tid of getActionTargetIds(actor,ca))parts.push(buildTokenToTokenArrowSvg(actor,tid,'blue',ox,oy));
      }
    }
  }else if(rsxAct&&rsxAct.targets?.length){
    const actRib=ribs.find(r=>r.dataset.actionId===rsxAct.actionId);
    for(const tid of rsxAct.targets){
      if(actRib)parts.push(buildArrowSvg(actRib,tid,rsxAct.actor,false,ox,oy));
      else parts.push(buildTokenToTokenArrowSvg(rsxAct.actor,tid,'red',ox,oy));
    }
  }else{
    for(const r of ribs)r.classList.remove('dux-rib-dim','dux-rib-focused');
  }
  document.querySelectorAll('#btToks .tk2.dux-hover-tgt').forEach(el=>{if(!hoverTgts.has(el.dataset.tid))el.classList.remove('dux-hover-tgt')});
  const html=parts.filter(Boolean).join('');
  if(html){
    let svg=document.getElementById('vpDuxHoverArrow');
    if(!svg){svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.id='vpDuxHoverArrow';}
    const host=stage||document.body;
    if(svg.parentNode!==host)host.appendChild(svg);
    svg.innerHTML=html;
  }else{
    document.getElementById('vpDuxHoverArrow')?.remove();
  }
  hoverArrowRaf=requestAnimationFrame(paintFocusAndRibbonArrows);
}
function ensureArrowLoop(){
  if(!hoverArrowRaf)hoverArrowRaf=requestAnimationFrame(paintFocusAndRibbonArrows);
}
window.__VP_duxEnsureArrow=ensureArrowLoop;
document.addEventListener('pointerover',e=>{
  const rib=e.target?.closest?.('.vp-ore-ribbon');
  if(!rib)return;
  hoverRib=rib;
  ensureArrowLoop();
},true);
document.addEventListener('pointerout',e=>{
  const rib=e.target?.closest?.('.vp-ore-ribbon');
  if(!rib||rib!==hoverRib)return;
  if(!rib.contains(e.relatedTarget)){hoverRib=null;ensureArrowLoop();}
},true);

/* Sync live chat drawer width (--dux-ooc-w) whenever body.ooc-open toggles or window resizes */
new MutationObserver(()=>{
  syncOocInset();
  for(const ms of [50,150,300])setTimeout(syncOocInset,ms);
  if(typeof plDirty==='function'&&PL?.tab==='battle')plDirty('battle');
}).observe(document.body,{attributes:true,attributeFilter:['class']});
addEventListener('resize',()=>{syncOocInset();relayoutRibbonsLater();scheduleDeclShadowSync(220)});
addEventListener('pointermove',()=>{if(PL?.drag||document.querySelector('#btToks .tk2[data-dux-turn="1"]'))scheduleDeclShadowSync()},{passive:true});
addEventListener('pointerup',()=>{if(document.querySelector('#btToks .tk2[data-dux-turn="1"]'))scheduleDeclShadowSync(260)},{passive:true});
syncOocInset();

window.__VP_dux=DUX;
})();

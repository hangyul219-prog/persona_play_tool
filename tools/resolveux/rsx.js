
/* VELVET Resolve Phase UX — GM-paced step-by-step control, Early Control badges,
   and Shared Visual Gobble-Dice Tower Clash visible to all players in real time. */
(()=>{
const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const num=(v,d=0)=>{const n=Number(v);return Number.isFinite(n)?n:d};

const B=()=>window.__VP_oreBridge||null;
const oreData=()=>B()?.getData?.()||null;
const inResolve=()=>!!(window.__VP_ORE_flowActive?.()&&oreData()?.phase==='resolve');
const inDone=()=>!!(window.__VP_ORE_flowActive?.()&&oreData()?.phase==='done');

function setHtmlIfChanged(el,html){
  if(el&&el._rsxH!==html){el.innerHTML=html;el._rsxH=html;}
}

const seenOneMore=new Set();
let omFxTimer=0,omWaitTimer=0;
function buildP4OneMoreHtml(actorName,reason){
  const starSvg=`<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 0L15.2 8.8L24 12L15.2 15.2L12 24L8.8 15.2L0 12L8.8 8.8Z"/></svg>`;
  const sparkles=[
    {x:'20%',y:'36%',s:50,c:'#fff200',d:'.20s'},
    {x:'50%',y:'24%',s:68,c:'#fff200',d:'.16s'},
    {x:'74%',y:'52%',s:58,c:'#fff200',d:'.24s'},
    {x:'42%',y:'60%',s:36,c:'#ffffff',d:'.28s'},
    {x:'65%',y:'20%',s:40,c:'#ff70d9',d:'.30s'},
    {x:'84%',y:'32%',s:46,c:'#ffffff',d:'.25s'},
    {x:'14%',y:'64%',s:34,c:'#ffb700',d:'.22s'}
  ].map(sp=>`<i class="p4-om-star" style="left:${sp.x};top:${sp.y};width:${sp.s}px;height:${sp.s}px;color:${sp.c};animation-delay:${sp.d}">${starSvg}</i>`).join('');
  const confCols=['#22ff44','#00e5ff','#ff4dc4','#ffe000','#ff9500','#84ff00'];
  const confetti=Array.from({length:18},(_,i)=>{
    const col=confCols[i%confCols.length];
    const x=14+((i*4.8)%72);
    const y=24+((i*17)%48);
    const dx=((i%2?1:-1)*(65+(i*23)%125));
    const dy=(-75-((i*27)%95))+(i%3===0?155:0);
    const rot=((i%2?1:-1)*(120+(i*37)%180));
    const w=14+(i%3)*6,h=16+(i%2)*10;
    const dl=(0.16+(i%6)*0.036).toFixed(2);
    return `<i class="p4-om-conf" style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;width:${w}px;height:${h}px;background:${col};--cx:${dx}px;--cy:${dy}px;--cr:${rot}deg;animation-delay:${dl}s"></i>`;
  }).join('');
  return `<div class="p4-om-wrap">`+
    `<div class="p4-om-track">`+
      `<span class="p4-om-guide"></span>`+
      `<span class="p4-om-ring r1"></span><span class="p4-om-ring r2"></span><span class="p4-om-ring r3"></span>`+
      `<span class="p4-pill p4-pill-orange"></span>`+
      `<span class="p4-pill p4-pill-lime"></span>`+
      `<span class="p4-pill p4-pill-yellow"></span>`+
      `<span class="p4-line p4-line-mag"></span>`+
      `<span class="p4-line p4-line-red"></span>`+
      `<span class="p4-line p4-line-cyan"></span>`+
      `<div class="p4-om-word">`+
        `<svg class="p4-om-svg" viewBox="0 0 820 220" overflow="visible" aria-hidden="true">`+
          `<defs>`+
            `<linearGradient id="p4OmGrad" x1="0%" y1="0%" x2="100%" y2="100%">`+
              `<stop offset="0%" stop-color="#ffb800"/>`+
              `<stop offset="48%" stop-color="#ff6a00"/>`+
              `<stop offset="100%" stop-color="#ff3300"/>`+
            `</linearGradient>`+
          `</defs>`+
          `<g class="p4-om-txt-layer">`+
            `<text class="p4-t1" x="155" y="176">1</text>`+
            `<text class="p4-tmore" x="262" y="164">MORE</text>`+
          `</g>`+
        `</svg>`+
      `</div>`+
      `<div class="p4-om-meta"><span class="p4-om-who">${esc(actorName)}</span><span class="p4-om-rsn">${esc(reason||'추가 행동 획득')}</span></div>`+
    `</div>`+
    `<div class="p4-om-fx">${sparkles}${confetti}</div>`+
  `</div>`;
}

function buildP3OneMoreHtml(actorName,reason){
  return `<div class="p3-om-wrap">`+
    `<div class="p3-om-beam-wrap">`+
      `<span class="p3-om-beam"></span>`+
      `<span class="p3-om-cross"><i></i><b></b></span>`+
    `</div>`+
    `<div class="p3-om-cluster">`+
      `<span class="p3-tri t1"></span>`+
      `<span class="p3-tri t2"></span>`+
      `<span class="p3-tri t3"></span>`+
      `<span class="p3-tri t4"></span>`+
      `<span class="p3-tri t5"></span>`+
      `<div class="p3-om-word">`+
        `<div class="p3-om-main"><span class="p3-w1">1</span><span class="p3-wmore">MORE</span></div>`+
        `<div class="p3-om-reflect" aria-hidden="true"><span class="p3-w1">1</span><span class="p3-wmore">MORE</span></div>`+
        `<div class="p3-om-meta"><span class="p3-om-who">${esc(actorName)}</span><span class="p3-om-rsn">${esc(reason||'추가 행동 획득')}</span></div>`+
      `</div>`+
    `</div>`+
  `</div>`;
}

function buildP5OneMoreHtml(actorName,reason){
  const starPath=`M12 0L15.1 8.2L24 9.1L17.2 14.8L19.4 23.5L12 18.7L4.6 23.5L6.8 14.8L0 9.1L8.9 8.2Z`;
  const stars=[
    {x:'20%',y:'26%',s:42,c:'#ffffff',d:'.14s',r:-18},
    {x:'78%',y:'22%',s:50,c:'#e60012',d:'.18s',r:22},
    {x:'16%',y:'68%',s:36,c:'#e60012',d:'.22s',r:-28},
    {x:'82%',y:'66%',s:40,c:'#ffffff',d:'.20s',r:16},
    {x:'34%',y:'18%',s:26,c:'#09090c',d:'.25s',r:12},
    {x:'66%',y:'74%',s:30,c:'#09090c',d:'.24s',r:-14}
  ].map(st=>`<i class="p5-om-star" style="left:${st.x};top:${st.y};width:${st.s}px;height:${st.s}px;color:${st.c};--sr:${st.r}deg;animation-delay:${st.d}"><svg viewBox="0 0 24 24" fill="currentColor"><path d="${starPath}"/></svg></i>`).join('');
  const shards=Array.from({length:12},(_,i)=>{
    const x=22+((i*5.4)%56),y=28+((i*13)%44);
    const dx=((i%2?1:-1)*(160+(i*53)%240));
    const dy=((i%3-1)*(110+(i*37)%160));
    const rot=((i%2?1:-1)*(95+(i*47)%180));
    const col=i%3===0?'#e60012':i%3===1?'#ffffff':'#09090c';
    const w=22+(i%4)*14,h=10+(i%3)*9;
    const dl=(0.08+(i%5)*0.028).toFixed(2);
    return `<i class="p5-shard" style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;width:${w}px;height:${h}px;background:${col};--sx:${dx}px;--sy:${dy}px;--sr:${rot}deg;animation-delay:${dl}s"></i>`;
  }).join('');
  const logoSvg=`<svg class="p5-om-logo-svg" viewBox="0 0 640 420" overflow="visible" aria-hidden="true">`+
    `<g class="p5-logo-1">`+
      `<polygon points="154,32 238,16 254,40 198,388 112,374 152,150 104,158 112,92" fill="#08080b" transform="translate(15,15)"/>`+
      `<polygon points="154,32 238,16 254,40 198,388 112,374 152,150 104,158 112,92" fill="#ffffff"/>`+
      `<polygon points="134,142 152,150 142,202 124,195" fill="#e60012"/>`+
    `</g>`+
    `<g class="p5-logo-more" transform="translate(192,162) rotate(-13)">`+
      `<polygon points="-14,-22 396,-38 416,128 -2,148" fill="#08080b" transform="translate(12,13)"/>`+
      `<polygon points="-10,-16 392,-32 410,122 2,142" fill="#ffffff"/>`+
      `<polygon points="0,-6 106,-14 114,118 8,128" fill="#08080b"/>`+
      `<polygon points="4,-2 102,-10 108,112 12,122" fill="#ffffff"/>`+
      `<text x="12" y="102" font-family="'Anton','Impact',sans-serif" font-weight="900" font-size="112" fill="#08080b" transform="skewX(-6)">M</text>`+
      `<g transform="translate(162,56)">`+
        `<ellipse cx="0" cy="0" rx="54" ry="60" fill="#08080b"/>`+
        `<ellipse cx="0" cy="0" rx="41" ry="46" fill="#ffffff"/>`+
        `<ellipse cx="2" cy="4" rx="28" ry="31" fill="#08080b"/>`+
        `<ellipse cx="4" cy="7" rx="15" ry="17" fill="#ffffff"/>`+
        `<circle cx="5" cy="9" r="7" fill="#08080b"/>`+
      `</g>`+
      `<g transform="translate(222,-18)">`+
        `<polygon points="0,4 94,-4 102,126 6,132" fill="#08080b"/>`+
        `<text x="12" y="114" font-family="'Anton','Impact',sans-serif" font-weight="900" font-size="116" fill="#ffffff" transform="skewX(-5)">R</text>`+
        `<polygon points="48,26 54,42 71,42 57,52 62,68 48,58 34,68 39,52 25,42 42,42" fill="#ffffff"/>`+
      `</g>`+
      `<g transform="translate(316,-14) rotate(4)">`+
        `<polygon points="0,0 82,-6 88,118 6,124" fill="#ffffff" stroke="#08080b" stroke-width="6"/>`+
        `<text x="14" y="102" font-family="'Anton','Impact',sans-serif" font-weight="900" font-size="108" fill="#08080b" transform="skewX(-6)">E</text>`+
      `</g>`+
    `</g>`+
  `</svg>`;
  return `<div class="p5-om-wrap">`+
    `<div class="p5-slash-stage">`+
      `<span class="p5-band p5-band-white"></span>`+
      `<span class="p5-band p5-band-black"></span>`+
      `<span class="p5-band p5-band-red"></span>`+
      `<span class="p5-band p5-band-sub"></span>`+
    `</div>`+
    `<div class="p5-om-reveal">`+
      `<span class="p5-om-burst-w"></span>`+
      `<span class="p5-om-burst"></span>`+
      `<div class="p5-om-logo">${logoSvg}</div>`+
      `<div class="p5-om-meta"><span class="p5-om-who">${esc(actorName)}</span><span class="p5-om-rsn">${esc(reason||'추가 행동 획득')}</span></div>`+
      `<span class="p5-om-vline"></span>`+
    `</div>`+
    `<div class="p5-om-fx">${stars}${shards}</div>`+
  `</div>`;
}

function triggerOneMoreCutIn(actorName,reason){
  clearTimeout(omFxTimer);
  document.getElementById('vpRsxOneMoreFx')?.remove();
  const theme=document.documentElement.dataset.theme||'p5';
  const el=document.createElement('div');
  el.id='vpRsxOneMoreFx';
  if(theme==='p4'){
    el.className='om-p4';
    el.innerHTML=buildP4OneMoreHtml(actorName,reason);
    document.body.appendChild(el);
    try{window.__VPSfx?.('stamp')}catch(_){}
    omFxTimer=setTimeout(()=>el.remove(),1840);
    return;
  }
  if(theme==='p3'){
    el.className='om-p3';
    el.innerHTML=buildP3OneMoreHtml(actorName,reason);
    document.body.appendChild(el);
    try{window.__VPSfx?.('stamp')}catch(_){}
    omFxTimer=setTimeout(()=>el.remove(),1920);
    return;
  }
  el.className='om-p5';
  el.innerHTML=buildP5OneMoreHtml(actorName,reason);
  document.body.appendChild(el);
  try{window.__VPSfx?.('stamp')}catch(_){}
  omFxTimer=setTimeout(()=>el.remove(),1880);
}
window.__VP_previewOneMore=(who='유카리',reason='약점 명중')=>triggerOneMoreCutIn(who,reason);

function scheduleOneMoreCutIn(actorName,reason){
  clearTimeout(omWaitTimer);
  const started=Date.now();
  const poll=()=>{
    const elapsed=Date.now()-started;
    const hasHitFx=!!document.querySelector('#btStage .vp-damage-pop');
    // Wait briefly for the hit popup to land, then fire 1MORE snappily (min 520ms, max 1550ms)
    if(elapsed<520||(hasHitFx&&elapsed<1550)){
      omWaitTimer=setTimeout(poll,80);
      return;
    }
    triggerOneMoreCutIn(actorName,reason);
  };
  omWaitTimer=setTimeout(poll,200);
}

function checkOneMoreTriggers(d,M){
  if(!d?.oneMore)return;
  for(const [actor,rec] of Object.entries(d.oneMore)){
    for(const [srcKey,info] of Object.entries(rec?.sources||{})){
      const uid=`${d.epoch}:${d.round}:${actor}:${srcKey}`;
      if(seenOneMore.has(uid))continue;
      seenOneMore.add(uid);
      if(num(rec.credits)>0){
        const nm=actorLabel(actor,M);
        const tgt=info?.target?` (${actorLabel(info.target,M)})`:'';
        scheduleOneMoreCutIn(nm,(info?.reason||'1MORE 발동')+tgt);
      }
    }
  }
}

function oneMoreSetInfo(d,actor){
  const bridge=B(),rec=d?.oneMore?.[actor];
  const sets=bridge?.unusedRollSets?bridge.unusedRollSets(d,actor):[];
  const free=!sets.length&&!rec?.freeUsed;
  return {sets,free,canUse:sets.length>0||free};
}

function oneMorePanelHtml(d,M){
  if(!d?.oneMore)return '';
  const me=B()?.ownActor?.()||'',gm=plIsGM();
  const active=Object.entries(d.oneMore).filter(([,rec])=>num(rec?.credits)>0);
  if(!active.length)return '';
  return active.map(([actor,rec])=>{
    const nm=actorLabel(actor,M);
    const reasons=[...new Set(Object.values(rec.sources||{}).map(s=>s?.reason).filter(Boolean))].join(' · ');
    const canAct=gm||actor===me;
    const {sets,free,canUse}=oneMoreSetInfo(d,actor);
    const setSummary=sets.length
      ?`미사용 세트 ${sets.map(s=>`${s.w}×${s.h}`).join(', ')}`
      :(free?'무료 2×1 세트 사용 가능 (라운드당 1회)':'사용 가능한 세트 없음');
    return `<div class="rsx-om-card">`+
      `<div class="rsx-om-card-hd"><span>⚡ ${esc(nm)} · 1 MORE! ×${num(rec.credits)}</span><small style="font-size:10.5px;color:#cbd5e1">${esc(setSummary)}</small></div>`+
      (reasons?`<div class="rsx-om-card-why">원인: ${esc(reasons)}</div>`:'')+
      (!canUse?`<div class="rsx-om-card-warn">⚠ 미사용 세트와 무료 2×1 세트를 모두 소진해 추가 행동을 할 수 없어요.</div>`:'')+
      (canAct
        ?`<div class="rsx-btns">`+
          `<button type="button" class="rsx-btn gold" data-a="oreBonusOpen" data-actor="${esc(actor)}" ${canUse?'':'disabled'}>⚡ 1MORE 행동 선택</button>`+
          `<button type="button" class="rsx-btn sec" data-a="oreBonusPass" data-actor="${esc(actor)}">사용 안함</button>`+
        `</div>`
        :`<div class="rsx-wait">⏳ ${esc(nm)}이(가) 1MORE 행동을 선택 중…</div>`)+
    `</div>`;
  }).join('');
}

/* ---------- 1 MORE! Radial Wheel + Target + Set Flow ---------- */
const OM={open:false,actor:'',step:'action',idx:0,choice:null,target:'',targets:[],pickedTargets:[],setIdx:null};

function omAreaInfo(actor,act){
  if(!act)return {rank:0,isAreaAttack:false,maxTargets:1};
  const rank=Math.max(0,num(B()?.actionEx?.(actor,act)?.['범위'],0));
  if(rank<=0)return {rank:0,isAreaAttack:false,maxTargets:1};
  if(act.type==='attack')return {rank,isAreaAttack:true,maxTargets:99};
  if(['heal','useful','guard','defense','ailment'].includes(act.type))return {rank,isAreaAttack:false,maxTargets:1+rank};
  return {rank:0,isAreaAttack:false,maxTargets:1};
}

function omEligibleTargets(d,actor,choice){
  const bridge=B();
  if(!bridge?.bonusTargets||!choice)return [];
  let list=bridge.bonusTargets(actor,choice.type)||[];
  const ai=omAreaInfo(actor,choice);
  if(choice.type==='attack'&&!ai.isAreaAttack){
    const credit=d?.oneMore?.[actor];
    const ban=credit?.lastTarget||credit?.victims?.at(-1);
    if(ban)list=list.filter(t=>t!==ban);
  }
  return list;
}

function omChoiceMeta(d,actor,a){
  const kindMap={down:'1MORE 전용',baton:'1MORE 전용',cure:'1MORE 전용',attack:'공격',guard:'방어',useful:'유용',heal:'치유',ailment:'상태이상'};
  const descMap={
    down:'1MORE 유발 대상에게 (폭−1) 경직 + 다운 부여',
    baton:actor.startsWith('s_')?'자신에게 (폭−1) 어썸 부여':'아군 1명에게 (폭−1) 어썸 부여',
    cure:'자신의 상태이상 정화'
  };
  const tgts=omEligibleTargets(d,actor,a);
  let warn='';
  if(!tgts.length){
    if(a.type==='down')warn='다운 가능한 유발 대상 없음';
    else if(a.type==='attack')warn='다른 공격 대상 없음 (같은 적 연속 불가)';
    else if(a.type==='baton')warn='배턴 터치할 아군 없음';
    else warn='선택 가능한 대상 없음';
  }
  const ex=B()?.actionEx?.(actor,a)||{};
  const exTxt=Object.entries(ex).filter(([,v])=>v&&Number(v)!==0).map(([k,v])=>v===true?k:`${k} ${v}`).join(' · ');
  return {
    kind:kindMap[a.type]||a.type,
    special:['down','baton','cure'].includes(a.type),
    sub:descMap[a.type]||exTxt||'보유 특성 사용',
    targets:tgts,
    disabled:!tgts.length,
    warn
  };
}

function omCameraFocus(tid,zoom=1.28){
  if(!tid||!window.__VPD?.want)return;
  const r=typeof plBtFind==='function'?plBtFind(tid):null;
  const p=r?.dep&&Array.isArray(r.pos)?[num(r.pos[0],.5),num(r.pos[1],.8)]:null;
  if(!p)return;
  const fy=Math.min(.68,Math.max(.35,p[1]-.04));
  window.__VPD.want(p[0],fy,zoom,{prio:1,hold:600000,k:4.2});
}

function closeOneMoreFlow(restoreCam=true){
  if(!OM.open)return;
  OM.open=false;OM.actor='';OM.step='action';OM.choice=null;OM.target='';OM.targets=[];OM.pickedTargets=[];OM.setIdx=null;OM.lastVdSig='';
  document.body.classList.remove('rsx-om-wheel-open');
  document.getElementById('btWrap')?.classList.remove('dux-active','dux-declare-hud');
  window.__VP_dial?.setOneMore?.(null);
  document.getElementById('vpOmNav')?.classList.remove('on');
  document.getElementById('vpOmHud')?.classList.remove('on');
  document.querySelectorAll('#btToks .tk2.om-tgt-focus').forEach(el=>el.classList.remove('om-tgt-focus'));
  if(restoreCam)try{window.__VPD?.home?.(2.4);}catch(_){}
  paintResolveBar();
}

function openOneMoreFlow(actor){
  const d=oreData(),bridge=B();
  if(!d||!['resolve','done'].includes(d.phase))return;
  const me=bridge?.ownActor?.()||'',gm=plIsGM();
  if(actor!==me&&!gm)return;
  if(num(d.oneMore?.[actor]?.credits)<1)return;
  const {sets,free,canUse}=oneMoreSetInfo(d,actor);
  if(!canUse){
    toast?.('사용 가능한 미사용 세트와 무료 2×1 세트를 모두 소진했어요.',1);
    return;
  }
  OM.open=true;
  OM.actor=actor;
  OM.step='action';
  OM.choice=null;
  OM.target='';
  OM.targets=[];
  OM.setIdx=sets.length?sets[0].index:-3;
  const actions=bridge?.bonusActions?.(actor)||[];
  const firstOk=actions.findIndex(a=>!omChoiceMeta(d,actor,a).disabled);
  OM.idx=firstOk>=0?firstOk:0;
  clearResolveSpotlight();
  window.__VP_duxEnsureArrow?.();
  omCameraFocus(actor,1.24);
  paintOneMoreFlow();
  paintResolveBar();
}

function omFocusTarget(tid){
  OM.target=tid||'';
  if(tid){
    PL.sel=tid;
    if(typeof plDirty==='function')plDirty('battle');
    if(typeof plPaint==='function')plPaint();
    omCameraFocus(tid,1.34);
  }
}

function omPickAction(idx){
  const d=oreData(),bridge=B();
  if(!OM.open||!d)return;
  const actions=bridge?.bonusActions?.(OM.actor)||[];
  const a=actions[idx];
  if(!a)return;
  const meta=omChoiceMeta(d,OM.actor,a);
  if(meta.disabled){toast?.(meta.warn||'선택할 수 없는 행동이에요',1);return;}
  OM.idx=idx;
  OM.choice=a;
  OM.targets=meta.targets;
  const ai=omAreaInfo(OM.actor,a);
  OM.pickedTargets=ai.isAreaAttack?[...meta.targets]:(ai.maxTargets>1&&meta.targets[0]?[meta.targets[0]]:[]);
  OM.step='target';
  const {sets,free}=oneMoreSetInfo(d,OM.actor);
  if(sets.length){
    if(!sets.some(s=>s.index===OM.setIdx))OM.setIdx=sets[0].index;
  }else if(free){
    OM.setIdx=-3;
  }else{
    OM.setIdx=null;
  }
  OM.target=meta.targets[0]||'';
  paintOneMoreFlow();
  if(!ai.isAreaAttack)omFocusTarget(OM.target);
}

function omCycleTarget(delta){
  if(!OM.open||OM.step!=='target'||!OM.targets.length)return;
  const curIdx=OM.targets.indexOf(OM.target);
  const nextIdx=curIdx<0?0:(curIdx+delta+OM.targets.length)%OM.targets.length;
  omFocusTarget(OM.targets[nextIdx]);
  paintOneMoreFlow();
}

function paintOneMoreFlow(){
  const d=oreData(),bridge=B(),M=plBtModel();
  let nav=document.getElementById('vpOmNav');
  let hud=document.getElementById('vpOmHud');
  if(!OM.open||!d||!['resolve','done'].includes(d.phase)||num(d.oneMore?.[OM.actor]?.credits)<1){
    if(OM.open)closeOneMoreFlow(false);
    return;
  }
  const {sets,free,canUse}=oneMoreSetInfo(d,OM.actor);
  if(!canUse){closeOneMoreFlow(true);return;}

  if(!nav){nav=document.createElement('div');nav.id='vpOmNav';document.body.appendChild(nav);}
  if(!hud){hud=document.createElement('div');hud.id='vpOmHud';document.body.appendChild(hud);}

  const actions=bridge?.bonusActions?.(OM.actor)||[];
  if(OM.idx>=actions.length)OM.idx=0;
  const actorNm=actorLabel(OM.actor,M);
  const setBadge=sets.length?`${sets[0].w}×${sets[0].h}`:(free?'2×1':'');

  // Drive the NATIVE #vdUI wheel directly (only push when signature changes so 1s clock ticks never flicker it!)
  document.body.classList.add('rsx-om-wheel-open');
  document.getElementById('btWrap')?.classList.add('dux-active','dux-declare-hud');
  const vdItems=actions.map(a=>{
    const meta=omChoiceMeta(d,OM.actor,a);
    const ex=bridge?.actionEx?.(OM.actor,a)||{};
    const bits=[];
    if(meta.warn)bits.push('FL:'+meta.warn);
    else if(meta.special)bits.push(meta.sub);
    else{
      for(const [k,v] of Object.entries(ex))if(v&&Number(v)!==0)bits.push('EX:'+(v===true?k:`${k} ${v}`));
      if(!bits.length)bits.push(meta.sub);
    }
    return {
      k:a.key,label:a.label,sub:meta.special?'1MORE 전용':'',sel:false,special:meta.special,
      m:{kind:meta.kind,pool:meta.disabled?'불가':setBadge,bits,off:meta.disabled}
    };
  });
  const pickingKey=OM.step==='target'&&OM.choice?OM.choice.key:'';
  const vdSig=`${OM.actor}|${pickingKey}|${setBadge}|${vdItems.map(x=>x.k+':'+x.m.off).join(',')}`;
  if(OM.lastVdSig!==vdSig||!window.__VP_dial?.om){
    OM.lastVdSig=vdSig;
    window.__VP_dial?.setOneMore?.({
      actorName:actorNm,
      items:vdItems,
      startIdx:OM.idx,
      pickingKey,
      onPick:(_,idx)=>omPickAction(idx),
      onBack:()=>A.rsxOmBack(),
      onClose:()=>closeOneMoreFlow(true)
    });
  }

  // Target reticle & bottom nav + bottom-right set/confirm HUD (supports Area Attack & Multi-Target Support!)
  document.querySelectorAll('#btToks .tk2.om-tgt-focus').forEach(t=>t.classList.remove('om-tgt-focus'));
  if(OM.step==='target'&&OM.choice){
    const ai=omAreaInfo(OM.actor,OM.choice);
    const validTgt=ai.isAreaAttack?OM.targets.length>0:(ai.maxTargets>1?OM.pickedTargets.length>0:!!(OM.target&&OM.targets.includes(OM.target)));
    const activeReticles=ai.isAreaAttack?OM.targets:(ai.maxTargets>1?[...new Set([...OM.pickedTargets,...(OM.targets.includes(OM.target)?[OM.target]:[])])]:(validTgt?[OM.target]:[]));
    for(const tid of activeReticles){
      document.querySelector(`#btToks .tk2[data-tid="${CSS.escape(tid)}"]`)?.classList.add('om-tgt-focus');
    }
    window.__VP_rsxActive=activeReticles.length?{actor:OM.actor,actionId:'',targets:activeReticles}:null;
    window.__VP_duxEnsureArrow?.();

    const tName=ai.isAreaAttack
      ?`적 전원 (${OM.targets.length}체)`
      :(ai.maxTargets>1
        ?(OM.pickedTargets.length?OM.pickedTargets.map(id=>actorLabel(id,M)).join(', '):'대상 미선택')
        :(OM.target?actorLabel(OM.target,M):'대상 없음'));
    const curTgtName=OM.target?actorLabel(OM.target,M):'대상 없음';
    const posIdx=OM.targets.indexOf(OM.target);
    if(ai.isAreaAttack){
      setHtmlIfChanged(nav,`<span class="om-nav-who">🔥 범위 공격 · 적 전원 (${OM.targets.length}체) 동시 타격</span>`);
    }else{
      setHtmlIfChanged(nav,`<button type="button" data-a="rsxOmDir" data-dir="-1" ${OM.targets.length<=1?'disabled':''}>◀ 이전 대상</button>`+
        `<span class="om-nav-who">🎯 ${esc(curTgtName)}${posIdx>=0?` (${posIdx+1}/${OM.targets.length})`:''}</span>`+
        `<button type="button" data-a="rsxOmDir" data-dir="1" ${OM.targets.length<=1?'disabled':''}>다음 대상 ▶</button>`);
    }
    nav.classList.add('on');

    const setBtns=sets.length
      ?sets.map(s=>`<button type="button" class="om-set-btn${OM.setIdx===s.index?' on':''}" data-a="rsxOmSet" data-set="${s.index}">${s.w}×${s.h}</button>`).join('')
      :(free?`<button type="button" class="om-set-btn free${OM.setIdx===-3?' on':''}" data-a="rsxOmSet" data-set="-3">✨ 무료 2×1 세트</button>`:'');

    const isPickedNow=OM.pickedTargets.includes(OM.target);
    const canAddMore=OM.targets.includes(OM.target)&&!isPickedNow&&OM.pickedTargets.length<ai.maxTargets;
    const multiPickBtn=ai.maxTargets>1&&!ai.isAreaAttack&&OM.targets.includes(OM.target)
      ?(isPickedNow
        ?`<button type="button" class="rsx-btn sec" data-a="rsxOmToggleTgt">✕ ${esc(curTgtName)} 제거</button>`
        :`<button type="button" class="rsx-btn" data-a="rsxOmToggleTgt" ${canAddMore?'':'disabled'}>＋ ${esc(curTgtName)} 추가 (${OM.pickedTargets.length}/${ai.maxTargets})</button>`)
      :'';

    setHtmlIfChanged(hud,`<div class="om-hud-hd"><span>⚡ 1 MORE! 대상 · 세트 확정</span><span>${sets.length?'미사용 세트 선택':'라운드 무료 1회'}</span></div>`+
      `<div class="om-hud-act">${esc(actorNm)} · ${esc(OM.choice.label)}${ai.rank>0?` <small style="color:#fde047">[범위 ×${ai.rank}]</small>`:''}</div>`+
      `<div class="om-hud-tgt">대상: <b>${esc(tName)}</b>${!validTgt?' <span style="color:#fca5a5">(선택 불가 대상)</span>':''}</div>`+
      `<div class="om-sets">${setBtns}</div>`+
      `<div class="rsx-btns" style="flex-wrap:wrap">`+
        multiPickBtn+
        `<button type="button" class="rsx-btn sec" data-a="rsxOmBack">← 행동 변경</button>`+
        `<button type="button" class="rsx-btn gold" data-a="rsxOmCommit" ${validTgt&&OM.setIdx!=null?'':'disabled'}>⚡ 대상 · 1MORE 확정</button>`+
      `</div>`);
    hud.classList.add('on');
  }else{
    clearResolveSpotlight();
    window.__VP_duxEnsureArrow?.();
    nav.classList.remove('on');
    hud.classList.remove('on');
  }
}

A.rsxOmDir=e=>{if(e?.dataset)omCycleTarget(Number(e.dataset.dir||1));};
A.rsxOmSet=e=>{if(e?.dataset){OM.setIdx=Number(e.dataset.set);paintOneMoreFlow();}};
A.rsxOmToggleTgt=()=>{
  if(!OM.open||!OM.choice||!OM.targets.includes(OM.target))return;
  const ai=omAreaInfo(OM.actor,OM.choice);
  const idx=OM.pickedTargets.indexOf(OM.target);
  if(idx>=0)OM.pickedTargets.splice(idx,1);
  else if(OM.pickedTargets.length<ai.maxTargets)OM.pickedTargets.push(OM.target);
  paintOneMoreFlow();
};
A.rsxOmBack=()=>{
  if(!OM.open)return;
  OM.step='action';
  window.__VP_rsxActive=null;
  window.__VP_duxEnsureArrow?.();
  document.querySelectorAll('#btToks .tk2.om-tgt-focus').forEach(t=>t.classList.remove('om-tgt-focus'));
  omCameraFocus(OM.actor,1.24);
  paintOneMoreFlow();
};
A.rsxOmCommit=async()=>{
  if(!OM.open||!OM.choice)return;
  const ai=omAreaInfo(OM.actor,OM.choice);
  const finalTargets=ai.isAreaAttack?[...OM.targets]:(ai.maxTargets>1?[...OM.pickedTargets]:(OM.targets.includes(OM.target)?[OM.target]:[]));
  if(!finalTargets.length)return;
  const ok=await B()?.commitBonus?.({actor:OM.actor,key:OM.choice.key,target:finalTargets[0],targets:finalTargets.length>1||ai.isAreaAttack?finalTargets:null,set:OM.setIdx});
  if(ok)closeOneMoreFlow(true);
};

// Keyboard support while 1MORE target selection or Escape is active (#vdUI handles wheel/↑↓/Enter natively!)
addEventListener('keydown',e=>{
  if(!OM.open||e.target?.closest?.('input,textarea,select,[contenteditable]'))return;
  if(e.key==='Escape'){e.preventDefault();closeOneMoreFlow(true);return;}
  if(OM.step==='target'){
    if(e.key==='ArrowLeft'||e.key==='a'){e.preventDefault();omCycleTarget(-1);}
    else if(e.key==='ArrowRight'||e.key==='d'){e.preventDefault();omCycleTarget(1);}
    else if(e.key==='Enter'){e.preventDefault();void A.rsxOmCommit();}
  }
},true);

// Hook battlefield token tap/click (window.__VPBattleTargetClick) so clicking ANY token during 1MORE selects & focuses it!
const origOmTokClick=window.__VPBattleTargetClick;
window.__VPBattleTargetClick=function(id){
  if(OM.open&&OM.step==='target'&&id){
    omFocusTarget(String(id));
    paintOneMoreFlow();
    return true;
  }
  return origOmTokClick?.apply(this,arguments);
};

let omDownOnUi=false;
document.addEventListener('pointerdown',e=>{
  omDownOnUi=!!e.target?.closest?.('.tk2,#vdUI,#vpOmNav,#vpOmHud,#vpOtBar,#plOoc,#btTgt');
},true);

document.addEventListener('click',e=>{
  if(!OM.open||OM.step!=='target')return;
  if(omDownOnUi)return;
  if(!e.target?.closest?.('#btMap'))return;
  if(e.target.closest('.tk2,#vdUI,#vpOmNav,#vpOmHud,#vpOtBar,#plOoc,#btTgt'))return;
  OM.step='action';
  window.__VP_rsxActive=null;
  window.__VP_duxEnsureArrow?.();
  document.querySelectorAll('#btToks .tk2.om-tgt-focus').forEach(t=>t.classList.remove('om-tgt-focus'));
  omCameraFocus(OM.actor,1.24);
  paintOneMoreFlow();
});

A.oreBonusOpen=e=>{
  const actor=String(e?.dataset?.actor||B()?.ownActor?.()||'');
  if(actor)openOneMoreFlow(actor);
};

function actorLabel(id,M){
  return plBtFind(id,M)?.name||id||'대상 없음';
}

function clearResolveSpotlight(){
  window.__VP_rsxActive=null;
  document.getElementById('vpRsxTopBanner')?.classList.remove('on');
  document.querySelectorAll('#btToks .tk2.rsx-tok-dim,#btToks .tk2.rsx-tok-in,#btToks .tk2.rsx-tok-tgt').forEach(el=>el.classList.remove('rsx-tok-dim','rsx-tok-in','rsx-tok-tgt'));
  document.querySelectorAll('#btStage .vp-ore-ribbon.rsx-rib-dim,#btStage .vp-ore-ribbon.rsx-rib-active').forEach(el=>el.classList.remove('rsx-rib-dim','rsx-rib-active'));
  requestAnimationFrame(()=>window.__VP_layoutTokenRibbons?.());
  setTimeout(()=>window.__VP_layoutTokenRibbons?.(),420);
}

function getResolveTargets(cur,M){
  if(!cur)return [];
  const bridge=B(),ex=bridge?.actionEx?.(cur.actor,cur)||{};
  if(cur.type==='attack'&&num(ex['범위'])>0){
    const mySide=cur.actor.startsWith('s_')?'s':'c';
    return (M?.order||[]).map(o=>o.id).filter(id=>plBtFind(id,M)?.dep&&(id.startsWith('s_')?'s':'c')!==mySide&&!cur.excludedTargets?.includes(id));
  }
  if(Array.isArray(cur.targets)&&cur.targets.length)return cur.targets;
  return cur.target?[cur.target]:[];
}

function paintResolveSpotlight(cur,M){
  let top=document.getElementById('vpRsxTopBanner');
  if(!inResolve()||!cur){
    clearResolveSpotlight();
    return;
  }
  if(!top){top=document.createElement('div');top.id='vpRsxTopBanner';document.body.appendChild(top);}
  const bridge=B(),isCtrl=!!bridge?.isEarlyControl?.(cur);
  const tgts=getResolveTargets(cur,M);
  const tNames=tgts.length?tgts.map(id=>actorLabel(id,M)).join(', '):'대상 없음';
  const spdTxt=isCtrl?'⚡ 최우선 제어':`SPD ${cur.speed??cur.w} · ${cur.w}×${cur.h}`;
  top.innerHTML=`<span class="rsx-tb-spd${isCtrl?' ctrl':''}">${esc(spdTxt)}</span>`+
    `<span class="rsx-tb-main">${esc(cur.name||actorLabel(cur.actor,M))}의 <em>[${esc(cur.label)}]</em> 처리 단계</span>`+
    `<span class="rsx-tb-tgt">→ ${esc(tNames)}</span>`;
  top.classList.add('on');

  // Dim all unrelated tokens; highlight acting token + affected target tokens!
  const tgtSet=new Set(tgts);
  const involved=new Set([cur.actor,...tgts]);
  document.querySelectorAll('#btToks .tk2[data-tid]').forEach(el=>{
    const id=el.dataset.tid;
    const isIn=involved.has(id);
    el.classList.toggle('rsx-tok-in',isIn);
    el.classList.toggle('rsx-tok-tgt',tgtSet.has(id)&&id!==cur.actor);
    el.classList.toggle('rsx-tok-dim',!isIn);
  });

  // Highlight active action ribbon; dim other ribbons!
  const actId=cur.originAction||cur.id;
  document.querySelectorAll('#btStage .vp-ore-ribbon').forEach(r=>{
    const hit=r.dataset.actionId===actId;
    r.classList.toggle('rsx-rib-active',hit);
    r.classList.toggle('rsx-rib-dim',!hit);
  });

  // Expose active resolve action so dux.js arrow loop draws the crimson arrow continuously!
  window.__VP_rsxActive={actor:cur.actor,actionId:actId,targets:tgts};
  window.__VP_duxEnsureArrow?.();
}

function tiltingHtml(cur,M,gm,me){
  if(!cur||cur.type!=='attack'||cur.status!=='ready'||cur.failed||cur.execution)return '';
  const bridge=B(),ex=bridge?.actionEx?.(cur.actor,cur)||{};
  if(num(ex['범위'])>0)return '';
  const targetMine=gm||cur.target===me;
  let chips=[];
  if(targetMine&&cur.target){
    const r=plBtFind(cur.target,M);
    const p=r?.kind==='c'?PER(r.c):r?.s;
    const guardParts=[];
    for(const [i,part] of (p?.parts||[]).entries()){
      const traits=r.kind==='c'?(part.traits||[]):(parseQualities(part.q||'').traits||[]);
      const curHp=r.kind==='c'?partHP(p,part):num(part.hp)+num(part.over)-num(part.dmg);
      const maxHp=r.kind==='c'?partHPMax(p,part):num(part.hp)+num(part.over);
      if(curHp>0&&traits.some(t=>t.type==='방어'&&!t.sac)){
        const pex=r.kind==='c'?(part.pex||{}):(parseQualities(part.q||'').pex||{});
        const rec=num(pex['반격 피해'],0);
        guardParts.push({i,name:part.name||`부위 ${i+1}`,curHp,maxHp,rec});
      }
    }
    if(guardParts.length){
      const curTilt=cur.tiltPart==null||cur.tiltPart===''?null:Number(cur.tiltPart);
      chips.push(`<button type="button" class="rsx-tilt-chip${curTilt==null&&!cur.interceptDefense?' on':''}" data-a="rsxTiltPart" data-action="${esc(cur.id)}" data-part="">원래 피격 부위 (H${cur.h})</button>`);
      for(const gp of guardParts){
        chips.push(`<button type="button" class="rsx-tilt-chip${curTilt===gp.i?' on':''}" data-a="rsxTiltPart" data-action="${esc(cur.id)}" data-part="${gp.i}">🛡 ${esc(gp.name)} (${gp.curHp}/${gp.maxHp}${gp.rec?` · ⚡반격×${gp.rec}`:''})</button>`);
      }
    }
  }
  const guards=(!cur.sprayGroup&&bridge?.interceptChoices?bridge.interceptChoices(cur):[]).filter(g=>gm||g.actor===me);
  for(const g of guards){
    const td=bridge?.traitData?.(g.actor,g);
    const pName=td?.part?.name||'방어 부위';
    const on=cur.interceptDefense===g.id;
    chips.push(`<button type="button" class="rsx-tilt-chip${on?' on':''}" data-a="rsxIntercept" data-action="${esc(cur.id)}" data-defense="${on?'':esc(g.id)}">🛡 대신 받기: ${esc(g.name)} (${esc(pName)})</button>`);
  }
  if(!chips.length)return '';
  const activeTilt=cur.tiltPart!=null&&cur.tiltPart!==''||!!cur.interceptDefense;
  return `<div class="rsx-tilt-box">`+
    `<div class="rsx-tilt-hd"><span>🛡 판세 기울이기 (수동 방어)</span>${activeTilt?'<small>적용 중!</small>':''}</div>`+
    `<div class="rsx-tilt-chips">${chips.join('')}</div>`+
    (activeTilt?`<div class="rsx-tilt-note">⚠ 내성 무시 · 강인함 절반 · 부위 수동 반격 정상 발동</div>`:'')+
  `</div>`;
}

// 아직 차례가 오지 않은 치유도 미리 배분할 수 있게, 나와 관계있는 치유를 이어서 보여 준다
function pendingHealsHtml(cur,d,M,me){
  if(!me)return '';
  return (d?.queue||[]).filter(a=>a.id!==cur?.id&&a.type==='heal'&&a.status==='ready'&&(a.actor===me||(B()?.supportTargets?.(a)||[]).includes(me)))
    .map(a=>resolveControlsHtml(a,d,M,false,me)).join('');
}
function resolveControlsHtml(cur,d,M,gm,me){
  if(!cur||!(cur.status==='ready'||cur.type==='heal'&&cur.status==='error')||cur.failed&&cur.type!=='heal'||cur.execution)return '';
  const bridge=B(),own=gm||cur.actor===me;
  const blocks=[];

  // 1. Heal part HP distribution & ailment cure
  if(cur.type==='heal'&&bridge?.healingChoices&&bridge?.supportTargets){
    const h=bridge.healingChoices(cur),tgts=bridge.supportTargets(cur);
    if(own||tgts.includes(me)){
    let rows='',usedCost=0;
    for(const e of h.entries||[]){if(e.amount>0)usedCost+=e.mode==='cure'||e.dead?h.per+Math.max(0,(e.amount||1)-1):e.amount;}
    for(const t of tgts){
      const canEdit=own||t===me;   // 치유받는 쪽은 자기 부위 배분만 바꿀 수 있다
      const r=plBtFind(t,M),p=r?.kind==='c'?PER(r.c):r?.s;
      const choices=(h.entries||[]).filter(e=>e.target===t);
      rows+=`<div style="font:800 11px/1.2 sans-serif;color:#7dd3fc;margin-top:2px">${esc(actorLabel(t,M))}</div>`;
      for(const [pi,part] of (p?.parts||[]).entries()){
        const val=cur.healSlices?.[t]?.[pi]??(choices.find(e=>e.part===pi&&e.mode!=='cure')?.amount||0);
        const curHp=r.kind==='c'?partHP(p,part):num(part.hp)+num(part.over)-num(part.dmg);
        const maxHp=r.kind==='c'?partHPMax(p,part):num(part.hp)+num(part.over);
        rows+=`<div class="rsx-rule-row"><span>${esc(part.name||`부위 ${pi+1}`)} (${curHp}/${maxHp})</span><span class="rsx-rule-step">`+
          `<button type="button" data-a="rsxHealSlice" data-action="${esc(cur.id)}" data-target="${esc(t)}" data-part="${pi}" data-v="${Math.max(0,val-1)}" ${!canEdit||val<=0?'disabled':''}>−</button>`+
          `<b>+${val}</b>`+
          `<button type="button" data-a="rsxHealSlice" data-action="${esc(cur.id)}" data-target="${esc(t)}" data-part="${pi}" data-v="${Math.min(h.budget,val+1)}" ${!canEdit||val>=h.budget?'disabled':''}>+</button>`+
        `</span></div>`;
      }
      const cured=!!cur.healCures?.[t];
      rows+=`<div class="rsx-rule-row"><span>상태이상 치료 (1단계 소모)</span><button type="button" class="rsx-tilt-chip${cured?' on':''}" data-a="rsxHealCure" data-action="${esc(cur.id)}" data-target="${esc(t)}" data-v="${cured?0:1}" ${!own?'disabled':''}>${cured?'✓ 치료 적용':'치료 안 함'}</button></div>`;
    }
    const spendRow=h.rank>1&&own
      ?`<div class="rsx-rule-row"><span>치유 단계 (총 ${h.budget} HP)</span><span class="rsx-rule-step">`+
        `<button type="button" data-a="rsxHealSpend" data-action="${esc(cur.id)}" data-v="${Math.max(1,h.spend-1)}" ${h.spend<=1?'disabled':''}>−</button>`+
        `<b>${h.spend}/${h.rank}</b>`+
        `<button type="button" data-a="rsxHealSpend" data-action="${esc(cur.id)}" data-v="${Math.min(h.rank,h.spend+1)}" ${h.spend>=h.rank?'disabled':''}>+</button>`+
      `</span></div>`
      :`<div class="rsx-tilt-note">배분 ${usedCost}/${h.budget} HP${usedCost>h.budget?' · ⚠ 총량 초과!':''}</div>`;
    blocks.push(`<div class="rsx-tilt-box"><div class="rsx-tilt-hd"><span>💚 ${cur.actor!==me||gm?esc(actorLabel(cur.actor,M))+'의 ':''}치유 배분</span><small style="${usedCost>h.budget?'color:#fca5a5':''}">${usedCost}/${h.budget} HP</small></div>${!own?'<div class="rsx-tilt-note">내가 회복할 부위를 고를 수 있어요. ＋를 누르면 다른 부위 몫에서 옮겨 와요.</div>':''}${spendRow}${rows}</div>`);
    }
  }

  // 2. Early Control element selector
  if(own&&bridge?.isEarlyControl?.(cur)){
    const elems=['물리','화염','빙결','전격','질풍','염동','핵열','축복','주원','만능'];
    const curEl=cur.controlElem||bridge?.controlElement?.(cur)||'';
    blocks.push(`<div class="rsx-tilt-box"><div class="rsx-tilt-hd"><span>⚡ 제어 속성 선택</span><small>${esc(curEl||'미선택')}</small></div><div class="rsx-tilt-chips">${elems.map(el=>`<button type="button" class="rsx-tilt-chip${curEl===el?' on':''}" data-a="rsxRuleChip" data-action="${esc(cur.id)}" data-field="controlElem" data-v="${el}">${el}</button>`).join('')}</div></div>`);
  }

  // 3. Analyze weak/res reveal choice
  const tr=bridge?.oreTrait?.(cur.actor,cur)?.trait||{};
  if(own&&(cur.type==='analyze'||['분석','탐지'].includes(tr.name))){
    const opts=cur.h<=3?[['weak','약점 1개'],['res','내성 1개'],['trait','특성 1개']]:cur.h<=6?[['weak','모든 약점'],['res','모든 내성'],['trait','부위 1개 특성']]:cur.h<=9?[['aff','모든 약점·내성'],['gimmick','기믹 1개']]:[['gimmick','모든 기믹 (전체 분석)'],['aff','약점·내성·특성']];
    const ak=opts.some(([k])=>k===cur.analysisKind)?cur.analysisKind:cur.h>=10?'gimmick':cur.h>=7?'aff':'weak';
    blocks.push(`<div class="rsx-tilt-box"><div class="rsx-tilt-hd"><span>🔍 분석 공개 항목</span></div><div class="rsx-tilt-chips">${opts.map(([k,l])=>`<button type="button" class="rsx-tilt-chip${ak===k?' on':''}" data-a="rsxRuleChip" data-action="${esc(cur.id)}" data-field="analysisKind" data-v="${k}">${l}</button>`).join('')}</div></div>`);
  }

  // 4. Cursed Weakness resistance suppression element
  if(own&&tr.ail==='저주성 약화'){
    const elems=['물리','화염','빙결','전격','질풍','염동','핵열','축복','주원'];
    const curEl=cur.ailResElem||'';
    blocks.push(`<div class="rsx-tilt-box"><div class="rsx-tilt-hd"><span>☠ 억제할 저항 속성</span></div><div class="rsx-tilt-chips">${elems.map(el=>`<button type="button" class="rsx-tilt-chip${curEl===el?' on':''}" data-a="rsxRuleChip" data-action="${esc(cur.id)}" data-field="ailResElem" data-v="${el}">${el}</button>`).join('')}</div></div>`);
  }

  // 5. GM manual approval prompt when actionRequiresGM is active
  const manualReason=gm&&bridge?.actionRequiresGM?bridge.actionRequiresGM({...cur,manualApproved:false}):'';
  if(manualReason){
    blocks.push(`<div class="rsx-tilt-box" style="border-left-color:#ffd400"><div class="rsx-tilt-hd"><span>👑 GM 판정 확인 필요</span></div><div class="rsx-tilt-note">${esc(manualReason)}</div><input class="rsx-manual-in" id="oreManualNote_${esc(cur.id)}" placeholder="GM 판정 메모 (선택)" value="${esc(cur.manualNote||'')}"><div class="rsx-btns"><button type="button" class="rsx-btn gold" data-a="oreManualApprove" data-action="${esc(cur.id)}">✓ GM 결과 반영 확인</button></div></div>`);
  }

  return blocks.join('');
}

function staggerChoiceHtml(cur,d,M,gm,me){
  if(!cur||cur.type!=='attack'||cur.status!=='ready'||cur.failed||cur.cancelled)return '';
  const bridge=B();
  const ex=bridge?.actionEx?.(cur.actor,cur)||{};
  let targets=[];
  if(num(ex['범위'])>0){
    const excl=new Set(cur.excludedTargets||[]);
    targets=(M?.order||[]).map(o=>o.id).filter(id=>(id.startsWith('s_')?'s':'c')!==(cur.actor.startsWith('s_')?'s':'c')&&!excl.has(id));
  }else if(cur.target){
    targets=[cur.target];
  }
  const rows=[];
  for(const tid of targets){
    if(!gm&&tid!==me)continue;
    if(!d.actors?.[tid])continue;
    const atkSets=(d.queue||[]).filter(a=>a.actor===tid&&a.type==='attack'&&a.status==='ready'&&!a.failed&&a.w>=(a.allowSingle?1:2));
    if(atkSets.length<2)continue;
    const pref=d.actors[tid].staggerChoice==='width'?'width':'height';
    rows.push(`<div class="rsx-tilt-box"><div class="rsx-tilt-hd"><span>💫 ${esc(actorLabel(tid,M))} 경직 우선 제거</span><small>피격 시 내 공격 세트 1개 약화</small></div>`+
      `<div class="rsx-tilt-chips">`+
        `<button type="button" class="rsx-tilt-chip${pref==='height'?' on':''}" data-a="rsxStaggerSet" data-actor="${esc(tid)}" data-val="height">가장 높은 높이</button>`+
        `<button type="button" class="rsx-tilt-chip${pref==='width'?' on':''}" data-a="rsxStaggerSet" data-actor="${esc(tid)}" data-val="width">가장 넓은 폭</button>`+
      `</div></div>`);
  }
  return rows.join('');
}

function rallyDistributionHtml(d,M,gm,me){
  const bridge=B();
  const pools=bridge?.rallyPools?bridge.rallyPools(d):[];
  if(!pools.length)return '';
  const awards=bridge?.rallyAwards?bridge.rallyAwards(d):{};
  const cards=pools.map(p=>{
    const canEdit=gm||p.actor===me;
    const allies=(M?.order||[]).filter(o=>(o.id.startsWith('s_')?'s':'c')===(p.actor.startsWith('s_')?'s':'c'));
    const used=allies.reduce((s,o)=>s+num(d.rallyAllocation?.[p.id]?.[o.id]??(p.actor===o.id?Math.min(3,p.amount):0)),0);
    const rem=Math.max(0,p.amount-used);
    const rows=allies.map(o=>{
      const v=num(d.rallyAllocation?.[p.id]?.[o.id]??(p.actor===o.id?Math.min(3,p.amount):0));
      return `<div class="rsx-rule-row"><span>${esc(o.n)}</span><span class="rsx-rule-step">`+
        (canEdit
          ?`<button type="button" data-a="rsxRallyStep" data-pool="${esc(p.id)}" data-target="${esc(o.id)}" data-v="${Math.max(0,v-1)}" ${v<=0?'disabled':''}>−</button><b>+${v}d</b><button type="button" data-a="rsxRallyStep" data-pool="${esc(p.id)}" data-target="${esc(o.id)}" data-v="${Math.min(3,v+1)}" ${v>=3||rem<=0?'disabled':''}>+</button>`
          :`<b>+${v}d</b>`)+
      `</span></div>`;
    }).join('');
    return `<div class="rsx-tilt-box"><div class="rsx-tilt-hd"><span>🛡 ${esc(p.name)} 재정비 ${p.amount}d 배분</span><small>남음 ${rem}d (1인 최대 3d)</small></div>${rows}</div>`;
  }).join('');
  const sumTxt=Object.entries(awards).map(([id,n])=>`${actorLabel(id,M)} +${n}d`).join(' · ')||'없음';
  return cards+`<div class="rsx-tilt-note" style="text-align:right">다음 라운드 수령 예정: ${esc(sumTxt)}</div>`;
}

/* Player → GM "조정 완료" signal */
function readyRowHtml(d,M,gm,me){
  const ids=B()?.readyActors?.()||[];
  if(gm)return ids.length?`<div class="rsx-tilt-note">✅ 조정 완료: ${esc(ids.map(id=>actorLabel(id,M)).join(', '))}</div>`:'';
  if(!me||!d?.actors?.[me])return '';
  const on=ids.includes(me);
  return `<div class="rsx-btns"><button type="button" class="rsx-btn sec" data-a="vpReadyToggle">${on?'✅ 조정 완료 알림 보냄 (취소)':'✔ 조정 완료 — GM에게 알리기'}</button></div>`;
}

/* GM override for the action on deck: fix its result, fail it, skip it, or end the phase */
const GMJ={open:false,id:'',w:2,h:5};
function gmJudgeHtml(cur,d,gm){
  if(!gm||!cur)return '';
  if(GMJ.id!==cur.id){GMJ.id=cur.id;GMJ.w=Math.max(2,num(cur.w,2));GMJ.h=Math.max(1,Math.min(10,num(cur.h,0)||5));}
  const stuck=(d.pendingDefense||[]).length||(d.pendingControl||[]).length||Object.keys(d.editing||{}).length||cur.status==='blocked';
  const skip=stuck?`<div class="rsx-btns"><button type="button" class="rsx-btn sec" data-a="oreGmSkipChoices">⏭ 선택 기다리지 않고 진행</button></div>`:'';
  const step=(k,l,v)=>`<span class="rsx-rule-step"><i style="font-style:normal">${l}</i><button type="button" data-a="rsxGmStep" data-k="${k}" data-d="-1">−</button><b>${v}</b><button type="button" data-a="rsxGmStep" data-k="${k}" data-d="1">+</button></span>`;
  return skip+`<div class="rsx-btns"><button type="button" class="rsx-mini${GMJ.open?' on':''}" data-a="rsxGmToggle" aria-expanded="${GMJ.open}">👑 GM 임의 판정 ${GMJ.open?'▾':'▸'}</button></div>`+
    (GMJ.open?`<div class="rsx-tilt-box" style="border-left-color:#ffd400"><div class="rsx-rule-row"><span>결과 세트</span><span style="display:flex;gap:10px">${step('w','폭',GMJ.w)}${step('h','높이',GMJ.h)}</span></div>`+
      `<div class="rsx-btns" style="flex-wrap:wrap"><button type="button" class="rsx-btn gold" data-a="rsxGmJudge" data-mode="set">✓ ${GMJ.w}×${GMJ.h} 성공으로</button><button type="button" class="rsx-btn sec" data-a="rsxGmJudge" data-mode="fail">✕ 실패로</button><button type="button" class="rsx-btn sec" data-a="rsxGmJudge" data-mode="skip">⏭ 이 행동 건너뛰기</button><button type="button" class="rsx-btn sec" data-a="rsxGmEnd">⏹ 남은 행동 모두 종료</button></div></div>`:'');
}
A.rsxGmToggle=()=>{GMJ.open=!GMJ.open;paintResolveBar();};
A.rsxGmStep=e=>{const k=e.dataset.k==='h'?'h':'w';GMJ[k]=Math.max(k==='w'?2:1,Math.min(k==='w'?20:10,GMJ[k]+Number(e.dataset.d||0)));paintResolveBar();};
A.rsxGmJudge=async e=>{await B()?.gmJudge?.(GMJ.id,{mode:e.dataset.mode,w:GMJ.w,h:GMJ.h});paintResolveBar();};
A.rsxGmEnd=()=>{if(confirm('남은 행동과 1MORE를 효과 없이 끝내고 라운드를 정산할까?'))void B()?.gmForcePhase?.();};

function paintResolveBar(){
  let bar=document.getElementById('vpRsxBar');
  if(!inResolve()&&!inDone()){
    if(OM.open)closeOneMoreFlow(false);
    bar?.classList.remove('on');
    clearResolveSpotlight();
    return;
  }
  if(OM.open){
    bar?.classList.remove('on');
    paintOneMoreFlow();
    return;
  }
  if(!bar){
    bar=document.createElement('div');bar.id='vpRsxBar';document.body.appendChild(bar);
    let drag=null;
    // The bar is CSS-zoomed (--vp-ui-k): rects are screen px while style.left/top are multiplied by the zoom.
    // pos is the place the user dropped it, in screen px; it is the only source for left/top, so repaints never move it.
    let pos=null;
    const place=()=>{
      if(!pos)return;
      const r=bar.getBoundingClientRect();if(!r.width)return;
      const k=bar.currentCSSZoom||parseFloat(getComputedStyle(bar).zoom)||1;
      const x=Math.max(8,Math.min(innerWidth-r.width-8,pos[0])),y=Math.max(8,Math.min(innerHeight-r.height-8,pos[1]));
      bar.style.left=(x/k).toFixed(1)+'px';bar.style.top=(y/k).toFixed(1)+'px';
    };
    bar.addEventListener('pointerdown',e=>{
      if(e.button!==0||e.target.closest('button,input,select,textarea,a,label'))return;
      const r=bar.getBoundingClientRect();
      drag={id:e.pointerId,ox:e.clientX-r.left,oy:e.clientY-r.top,sx:e.clientX,sy:e.clientY,moved:false};
      bar.setPointerCapture?.(e.pointerId);
    });
    bar.addEventListener('pointermove',e=>{
      if(!drag||e.pointerId!==drag.id)return;
      if(!drag.moved&&Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)<4)return;
      drag.moved=true;
      bar.classList.add('rsx-dragging','rsx-moved');
      pos=[e.clientX-drag.ox,e.clientY-drag.oy];place();
    });
    const endDrag=e=>{
      if(!drag||(e&&e.pointerId!=null&&e.pointerId!==drag.id))return;
      bar.classList.remove('rsx-dragging');
      try{bar.releasePointerCapture?.(drag.id);}catch(_){}
      drag=null;
    };
    bar.addEventListener('pointerup',endDrag);
    bar.addEventListener('pointercancel',endDrag);
    bar.addEventListener('dblclick',e=>{
      if(e.target.closest('.rsx-hd')){pos=null;bar.classList.remove('rsx-moved');bar.style.left='';bar.style.top='';}
    });
    bar._clamp=()=>{
      if(bar.classList.contains('rsx-moved'))place();
    };
    addEventListener('resize',bar._clamp);
  }
  const d=oreData(),bridge=B(),M=plBtModel(),gm=plIsGM();
  checkOneMoreTriggers(d,M);
  const omHtml=oneMorePanelHtml(d,M);
  const q=d?.queue||[];

  const me=bridge?.ownActor?.()||'';
  const allOutBtn=gm&&bridge?.allOutEligible?.()
    ?`<div class="rsx-btns"><button type="button" class="rsx-btn crimson" data-a="oreAllOut">💥 총공격!</button></div>`
    :'';

  if(inDone()){
    clearResolveSpotlight();
    const rallyHtml=rallyDistributionHtml(d,M,gm,me);
    setHtmlIfChanged(bar,omHtml+allOutBtn+`<div class="rsx-hd"><span class="rsx-pill done">✓ 라운드 ${d.round} 처리 완료</span><span class="rsx-prog">${q.length}/${q.length}</span></div>`+
      `<div class="rsx-now"><div class="rsx-now-who">라운드 정산 단계</div><div class="rsx-now-tgt">${rallyHtml?'남은 방어 주사위를 아군에게 재정비 주사위로 배분하세요.':'다음 라운드로 진행할 수 있어요.'}</div></div>`+
      rallyHtml+readyRowHtml(d,M,gm,me)+
      (gm
        ?`<div class="rsx-btns"><button type="button" class="rsx-btn" data-a="oreAdvance">▶ 다음 라운드 시작</button></div>`
        :`<div class="rsx-wait">⏳ GM이 다음 라운드를 시작할 때까지 대기 중</div>`));
    bar.classList.add('on');
    requestAnimationFrame(()=>bar._clamp?.());
    return;
  }

  const doneCnt=q.filter(a=>a.status==='done').length;
  const cur=q.find(a=>a.status==='processing'||a.status==='blocked'||a.status==='error')||q.find(a=>a.status==='ready');
  const pendingDef=(d.pendingDefense||[]).length>0;
  const pendingCtrl=(d.pendingControl||[]).some(c=>{
    const p=d.controlPools?.[c.pool],a=d.queue?.find(x=>x.id===c.action);
    return p&&a&&!p.used&&!p.preparedFor;
  });

  if(!cur){
    clearResolveSpotlight();
    bar.innerHTML=omHtml+`<div class="rsx-hd"><span class="rsx-pill done">처리 마무리</span><span class="rsx-prog">${doneCnt}/${q.length}</span></div>`+
      `<div class="rsx-now"><div class="rsx-now-who">모든 행동 처리 완료!</div><div class="rsx-now-tgt">라운드 정산으로 넘어갈 수 있어요.</div></div>`+
      (gm
        ?`<div class="rsx-btns"><button type="button" class="rsx-btn" data-a="oreAdvance">▶ 라운드 정산으로</button></div>`
        :`<div class="rsx-wait">⏳ GM의 정산을 기다리는 중</div>`);
    bar.classList.add('on');
    requestAnimationFrame(()=>bar._clamp?.());
    return;
  }

  paintResolveSpotlight(cur,M);

  const isCtrl=!!bridge?.isEarlyControl?.(cur);
  const ex=bridge?.actionEx?.(cur.actor,cur)||{};
  const exTags=Object.entries(ex).filter(([,v])=>v&&Number(v)!==0).map(([k,v])=>`<span class="rsx-tag">${esc(k)}${v===true?'':` ${v}`}</span>`);
  if(cur.type==='useful'&&(cur.naturalH??cur.h)>=8)exTags.push('<span class="rsx-tag gold">✨ 유용 탁월함 1MORE!</span>');
  if(cur.oneMore)exTags.push('<span class="rsx-tag gold">⚡ 1MORE 즉발</span>');
  if(cur.status==='error')exTags.push(`<span class="rsx-tag" style="border-color:#f87171;color:#fecaca">⚠ ${esc(cur.error||'오류')}</span>`);

  const pillCls=cur.status==='blocked'?'rsx-pill ctrl':isCtrl?'rsx-pill ctrl':'rsx-pill';
  const pillTxt=cur.status==='blocked'?'🛡 방어에 막힘 · 보조 세트 선택':isCtrl?'⚡ 최우선 제어 (속도 무관)':`속도 ${cur.speed??cur.w} · ${cur.w}×${cur.h}`;
  const tName=cur.type==='attack'&&num(ex['범위'])>0?'적 전원':actorLabel(cur.target,M);

  let btnHtml='';
  if(cur.status==='blocked'){
    const canDecide=gm||cur.actor===me;
    const cands=bridge?.backupCandidates?bridge.backupCandidates(d,cur,false):[];
    const wearFn=bridge?.setWear||(()=>0);
    if(canDecide){
      const swapBtns=cands.map(s=>{
        const wNow=s.w-wearFn(d,cur.actor,s.index);
        return `<button type="button" class="rsx-btn gold" data-a="rsxBackupUse" data-action="${esc(cur.id)}" data-set="${s.index}">↻ ${wNow}×${s.h} 보조 세트</button>`;
      }).join('');
      btnHtml=`<div class="rsx-now-tgt" style="color:#fde68a;margin-top:2px">공격이 방어에 막혔어요. 남은 보조 세트로 재공격하거나 넘길 수 있어요.</div>`+
        `<div class="rsx-btns" style="flex-wrap:wrap">`+
          swapBtns+
          `<button type="button" class="rsx-btn sec" data-a="rsxBackupPass" data-action="${esc(cur.id)}">⏭ 이 공격 넘기기</button>`+
        `</div>`;
    }else{
      btnHtml=`<div class="rsx-wait">⏳ ${esc(cur.name||actorLabel(cur.actor,M))}이(가) 보조 세트 사용 여부를 결정 중…</div>`;
    }
  }else{
    btnHtml=gm
      ?`<div class="rsx-btns">`+
        (cur.status==='error'?`<button type="button" class="rsx-btn sec" data-a="oreRetry">↻ 재시도</button>`:'')+
        `<button type="button" class="rsx-btn" data-a="oreAdvance" ${pendingDef||pendingCtrl?'disabled':''}>${pendingDef?'🛡 상쇄 선택 대기 중…':pendingCtrl?'⚡ 제어 어썸 대기 중…':'▶ 이 행동 처리 (다음)'}</button>`+
      `</div>`
      :`<div class="rsx-wait">${pendingDef?'🛡 방어 상쇄 주사위 선택 중…':pendingCtrl?'⚡ 제어 어썸 선택 중…':'⏳ GM이 다음 행동을 처리할 때까지 대기 중'}</div>`;
  }

  const tiltHtml=tiltingHtml(cur,M,gm,me);
  const stagHtml=staggerChoiceHtml(cur,d,M,gm,me);
  const extraCtrlHtml=resolveControlsHtml(cur,d,M,gm,me)+pendingHealsHtml(cur,d,M,me);
  const myRec=me?d.actors?.[me]:null;
  const canPostAw=!!(myRec?.rolled&&num(bridge?.entityCombat?.(me)?.awesome)>0&&(d.queue||[]).filter(a=>a.actor===me).every(a=>a.status==='ready'&&!a.oneMore));
  const postAwBtn=canPostAw?`<button type="button" class="rsx-btn sec" data-a="orePostAwesome" data-actor="${esc(me)}">✨ 남은 주사위 어썸</button>`:'';

  setHtmlIfChanged(bar,omHtml+allOutBtn+`<div class="rsx-hd"><span class="${pillCls}">${pillTxt}</span><span class="rsx-prog">${doneCnt+1} / ${q.length}번째 행동</span></div>`+
    `<div class="rsx-now"><div class="rsx-now-who">${esc(cur.name||actorLabel(cur.actor,M))} · ${esc(cur.label)}</div>`+
    `<div class="rsx-now-tgt">→ ${esc(tName)}</div>`+
    (exTags.length?`<div class="rsx-now-tags">${exTags.join('')}</div>`:'')+
    `</div>`+readyRowHtml(d,M,gm,me)+tiltHtml+stagHtml+extraCtrlHtml+(postAwBtn?`<div class="rsx-btns">${postAwBtn}</div>`:'')+btnHtml+gmJudgeHtml(cur,d,gm));
  bar._clamp?.();
  bar.classList.add('on');
}

const CLASH={armedDef:'',armedSlot:0,lastHitAttack:''};

function playGobbleImpactFx(fromEl,toEl,dieVal){
  try{window.__VPSfx?.('block');}catch(_){}
  if(!toEl)return;
  const tr=toEl.getBoundingClientRect();
  const tx=tr.left+tr.width/2,ty=tr.top+tr.height/2;
  const fr=fromEl?.getBoundingClientRect?.();
  const sx=fr?fr.left+fr.width/2:tx;
  const sy=fr?fr.top+fr.height/2:ty+140;

  const fly=document.createElement('div');
  fly.className='rsx-fly-die';
  fly.textContent=String(dieVal||'');
  fly.style.left=sx+'px';fly.style.top=sy+'px';
  document.body.appendChild(fly);
  const dx=tx-sx,dy=ty-sy;
  const anim=fly.animate([
    {transform:'translate(0,0) scale(1.15) rotate(0deg)',opacity:1},
    {transform:`translate(${dx*.55}px,${dy*.55-26}px) scale(1.25) rotate(220deg)`,opacity:1,offset:.58},
    {transform:`translate(${dx}px,${dy}px) scale(.85) rotate(420deg)`,opacity:.95}
  ],{duration:210,easing:'cubic-bezier(.2,.85,.3,1)',fill:'forwards'});
  anim.onfinish=()=>{
    fly.remove();
    const ring=document.createElement('div');
    ring.className='rsx-clash-ring';
    ring.style.left=tx+'px';ring.style.top=ty+'px';
    const slash=document.createElement('div');
    slash.className='rsx-clash-slash';
    slash.style.left=tx+'px';slash.style.top=ty+'px';
    document.body.append(ring,slash);
    setTimeout(()=>{ring.remove();slash.remove();},400);
  };
}

function paintSharedClash(){
  let box=document.getElementById('vpRsxClash');
  const d=oreData(),bridge=B(),M=plBtModel();
  const defs=(inResolve()&&Array.isArray(d?.pendingDefense)?d.pendingDefense:[]).filter(p=>{
    const a=d.queue?.find(x=>x.id===p.attack),g=d.queue?.find(x=>x.id===p.defense);
    return a&&g&&a.status==='ready';
  });
  const ctrls=(inResolve()&&Array.isArray(d?.pendingControl)?d.pendingControl:[]).filter(c=>{
    const p=d.controlPools?.[c.pool],a=d.queue?.find(x=>x.id===c.action);
    return p&&a&&!p.used&&!p.preparedFor;
  });

  if(!defs.length&&!ctrls.length){
    CLASH.armedDef='';CLASH.lastHitAttack='';
    box?.classList.remove('on');
    return;
  }
  if(!box){box=document.createElement('div');box.id='vpRsxClash';document.body.appendChild(box);}
  const me=bridge?.ownActor?.()||'',gm=plIsGM();

  let html='';

  /* 1. Unified Attack Towers + Multi-Defender Shared Gobble Dice Dock */
  if(defs.length){
    // Gather unique defenders & their remaining gobble dice
    const defList=[];
    const defMap=new Map();
    for(const req of defs){
      if(!defMap.has(req.defense)){
        const g=d.queue.find(x=>x.id===req.defense);
        if(!g)continue;
        const canEdit=gm||g.actor===me;
        const totalW=Math.max(0,(num(bridge.actionEx?.(g.actor,g)?.['범위'])?g.rawW:g.w));
        const alreadySpent=Object.values(g.spent||{}).reduce((s,v)=>s+num(v),0);
        const myReqs=defs.filter(r=>r.defense===req.defense);
        const chosenSum=myReqs.reduce((s,r)=>s+Math.max(0,num(g.defenseChoices?.[r.key],0)),0);
        const availTotal=Math.max(0,totalW-alreadySpent);
        const remain=Math.max(0,availTotal-chosenSum);
        const info={g,canEdit,availTotal,remain,natH:g.naturalH??g.h};
        defMap.set(req.defense,info);
        defList.push(info);
      }
    }

    // Auto-arm first editable defender with remaining dice if none armed
    const curArmed=defMap.get(CLASH.armedDef);
    if(!curArmed||!curArmed.canEdit||curArmed.remain<=0){
      const firstAvail=defList.find(x=>x.canEdit&&x.remain>0);
      CLASH.armedDef=firstAvail?firstAvail.g.id:'';
      CLASH.armedSlot=0;
    }
    const armedInfo=defMap.get(CLASH.armedDef)||null;

    // Group by unique ATTACK + TARGET so overlapping defenses share ONE unified tower!
    const atkGroups=new Map();
    for(const req of defs){
      const ak=`${req.attack}|${req.target}`;
      if(!atkGroups.has(ak))atkGroups.set(ak,{attack:req.attack,target:req.target,reqs:[]});
      atkGroups.get(ak).reqs.push(req);
    }

    const towersHtml=[...atkGroups.values()].map(grp=>{
      const a=d.queue.find(x=>x.id===grp.attack);if(!a)return '';
      // Combine gobbles contributed by ALL overlapping defenders on this single attack tower!
      const contrib=[];
      let totalChosen=0;
      for(const req of grp.reqs){
        const info=defMap.get(req.defense);if(!info)continue;
        const val=info.g.defenseChoices?.[req.key];
        const c=val==null?0:num(val,0);
        totalChosen+=c;
        for(let k=0;k<c;k++)contrib.push({req,info,chosen:c});
      }
      const remW=Math.max(0,a.w-totalChosen);
      const isBroken=remW<=1&&totalChosen>0;
      const perfAny=grp.reqs.some(req=>{
        const info=defMap.get(req.defense);
        return info&&(info.natH===10||info.natH>=(a.naturalH??a.h)+3);
      });

      // Check if the currently armed defender can hit this attack tower
      const armedReq=armedInfo?grp.reqs.find(r=>r.defense===armedInfo.g.id):null;
      const armedCur=armedReq?num(armedInfo.g.defenseChoices?.[armedReq.key],0):0;
      const armedCap=armedReq?(bridge.defenseChoiceCapacity?bridge.defenseChoiceCapacity(d,armedInfo.g,a,grp.target):armedInfo.availTotal):0;
      const canBlast=!!(armedReq&&armedInfo.canEdit&&armedInfo.remain>0&&remW>0&&armedCur<Math.min(armedCap,a.w));

      const blocks=Array.from({length:a.w},(_,bi)=>{
        const isGob=bi>=remW;
        if(isGob){
          const owner=contrib[bi-remW];
          const canRefund=!!(owner&&owner.info.canEdit);
          const tag=defList.length>1&&owner?`<small>${esc((owner.info.g.name||'').slice(0,3))}</small>`:'';
          const justHit=CLASH.lastHitAttack===grp.attack&&bi===remW?' just-blasted':'';
          return `<div class="rsx-tw-blk gobbled${justHit}" ${canRefund?`data-a="rsxGobStep" data-defense="${esc(owner.req.defense)}" data-attack="${esc(a.id)}" data-target="${esc(grp.target)}" data-val="${Math.max(0,owner.chosen-1)}" title="클릭하여 ${esc(owner.info.g.name)} 상쇄 주사위 회수"`:''}>${a.h}${tag}</div>`;
        }
        return `<div class="rsx-tw-blk" ${canBlast?`data-a="rsxGobBlast" data-defense="${esc(armedReq.defense)}" data-attack="${esc(a.id)}" data-target="${esc(grp.target)}" data-val="${armedCur+1}" data-die="${armedInfo.g.h}" title="💥 클릭하여 ${esc(armedInfo.g.name)} 상쇄 주사위로 날리기!"`:''}>${a.h}</div>`;
      }).join('');

      // Check pass state for editable defenders on this tower
      const passReq=armedReq||grp.reqs.find(r=>defMap.get(r.defense)?.canEdit);
      const passVal=passReq?defMap.get(passReq.defense)?.g.defenseChoices?.[passReq.key]:null;
      const anyEdit=grp.reqs.some(r=>defMap.get(r.defense)?.canEdit);
      const justTowerHit=CLASH.lastHitAttack===grp.attack?' just-hit':'';

      return `<div class="rsx-tower-card${isBroken?' broken':''}${justTowerHit}" data-clash-atk="${esc(a.id)}">`+
        `<div class="rsx-tw-plate"><b>${esc(a.name)} · ${esc(a.label)}</b><small>${a.w}×${a.h} → ${esc(actorLabel(grp.target,M))}</small></div>`+
        (perfAny?`<span class="rsx-perf-tag">✨ 완전 방어 가능 (1MORE!)</span>`:'')+
        `<div class="rsx-tw-stack${canBlast?' armed-target':''}">${blocks}${isBroken?'<div class="rsx-broken-stamp">🛡 BREAK! 무효화</div>':''}</div>`+
        `<div class="rsx-tw-foot">`+
          `<span class="rsx-tw-rem">남은 폭 ${remW}×${a.h}</span>`+
          (anyEdit&&passReq
            ?`<button type="button" class="rsx-mini${passVal===0&&totalChosen===0?' on':''}" data-a="rsxGobPassAll" data-attack="${esc(a.id)}" data-target="${esc(grp.target)}">넘기기</button>`
            :`<span class="rsx-spec-note">${totalChosen>0?`${totalChosen}개 상쇄`:'⏳ 선택 중…'}</span>`)+
        `</div>`+
      `</div>`;
    }).join('');

    const defsRowHtml=defList.map(info=>{
      const {g,canEdit,availTotal,remain}=info;
      const isArmed=canEdit&&CLASH.armedDef===g.id&&remain>0;
      const chips=Array.from({length:availTotal},(_,i)=>{
        const spent=i>=remain;
        const armedHere=isArmed&&i===Math.min(CLASH.armedSlot,remain-1);
        return `<button type="button" class="rsx-gdie${spent?' spent':''}${armedHere?' armed':''}" ${!spent&&canEdit?`data-a="rsxGobArm" data-defense="${esc(g.id)}" data-slot="${i}"`:'disabled'} title="${spent?'사용됨':'클릭해 장전 후 위 상대 탑 클릭!'}">${g.h}</button>`;
      }).join('');
      return `<div class="rsx-def-box">`+
        `<div class="rsx-def-who">🛡 ${esc(g.name)} · ${esc(g.label)}<b>남은 상쇄 ${remain}/${availTotal}</b></div>`+
        `<div class="rsx-gobbles">${chips}</div>`+
      `</div>`;
    }).join('');

    // Ready to confirm if every attack tower is either broken (<=1 left) OR has all defenders chosen
    const readyToCommit=[...atkGroups.values()].every(grp=>{
      const a=d.queue.find(x=>x.id===grp.attack);if(!a)return true;
      const totalC=grp.reqs.reduce((s,r)=>s+Math.max(0,num(defMap.get(r.defense)?.g.defenseChoices?.[r.key],0)),0);
      if(totalC>0&&a.w-totalC<=1)return true;
      return grp.reqs.every(r=>defMap.get(r.defense)?.g.defenseChoices?.[r.key]!=null);
    });

    html+=`<div class="rsx-cl-hd"><div><div class="rsx-cl-title">🛡 방어 상쇄 (Gobble Dice)</div><div class="rsx-cl-sub">${defList.length>1?'방어 2개 이상 중첩 — 원하는 방어 주사위를 선택해 하나의 공격 탑에 나눠 투입하거나 아낄 수 있어요!':'아래 내 상쇄 주사위를 누르고, 위 상대 공격 탑을 클릭해 날려버리세요!'}</div></div><span class="rsx-cl-badge">${readyToCommit?'확정 가능':'직접 선택'}</span></div>`+
      `<div class="rsx-cl-group">`+
        `<div class="rsx-towers">${towersHtml}</div>`+
        `<div class="rsx-defs-row">${defsRowHtml}</div>`+
        `<div class="rsx-rally-hint">${armedInfo?`💥 ${esc(armedInfo.g.name)} 주사위 장전됨 — 위 공격 탑 블록을 클릭해 날려버리세요! (날린 블록 클릭 시 회수)`:'✦ 미사용 상쇄 주사위는 다음 라운드 재정비(+1d)로 이월'}</div>`+
      `</div>`+
      `<div class="rsx-cl-foot">`+
      (gm?`<button type="button" class="rsx-btn" data-a="rsxGobCommit" ${readyToCommit?'':'disabled'}>▶ 상쇄 확정 · 처리 진행</button>`:`<span class="rsx-spec-note">${readyToCommit?'선택 완료! GM 진행 대기 중…':'방어자가 상쇄 주사위를 배치 중…'}</span>`)+
      `</div>`;
  }

  /* 2. Shared Early Control Awesome Choice */
  if(ctrls.length){
    html+=ctrls.map(c=>{
      const p=d.controlPools?.[c.pool],a=d.queue?.find(x=>x.id===c.action);
      if(!p||!a)return '';
      const canEdit=gm||c.actor===me;
      return `<div class="rsx-cl-hd"><div><div class="rsx-cl-title">⚡ 제어 [${esc(p.elem)}] 어썸 ${p.amount}</div><div class="rsx-cl-sub">${esc(a.name)} · ${esc(a.label)} 판정에 1회 적용</div></div>`+
        (canEdit
          ?`<div class="rsx-btns"><button type="button" class="rsx-btn" data-a="oreControlOpen" data-pool="${esc(p.id)}" data-action="${esc(a.id)}">어썸 조정</button><button type="button" class="rsx-btn sec" data-a="oreControlPass" data-pool="${esc(p.id)}" data-action="${esc(a.id)}">조정 없이 진행</button></div>`
          :`<span class="rsx-spec-note">⏳ 대상 플레이어 선택 중…</span>`)+
      `</div>`;
    }).join('');
  }

  setHtmlIfChanged(box,html);
  box.classList.add('on');
  if(CLASH.lastHitAttack){
    const hitId=CLASH.lastHitAttack;
    setTimeout(()=>{if(CLASH.lastHitAttack===hitId)CLASH.lastHitAttack='';},360);
  }
}

A.rsxGobArm=e=>{
  if(!e?.dataset)return;
  CLASH.armedDef=e.dataset.defense||'';
  CLASH.armedSlot=Number(e.dataset.slot||0);
  paintSharedClash();
};

A.rsxGobBlast=async e=>{
  if(!e?.dataset)return;
  const fromEl=document.querySelector('#vpRsxClash .rsx-gdie.armed');
  playGobbleImpactFx(fromEl,e,e.dataset.die);
  CLASH.lastHitAttack=e.dataset.attack||'';
  setTimeout(async()=>{
    await A.oreDefenseChoice?.({
      dataset:{defense:e.dataset.defense,attack:e.dataset.attack,target:e.dataset.target},
      value:String(e.dataset.val)
    });
    paintSharedClash();
    paintResolveBar();
  },180);
};

A.rsxGobPassAll=async e=>{
  if(!e?.dataset)return;
  const d=oreData(),atk=e.dataset.attack,tgt=e.dataset.target,me=B()?.ownActor?.()||'',gm=plIsGM();
  for(const req of (d?.pendingDefense||[])){
    if(req.attack!==atk||req.target!==tgt)continue;
    const g=d.queue?.find(x=>x.id===req.defense);
    if(g&&(gm||g.actor===me)){
      await A.oreDefenseChoice?.({dataset:{defense:req.defense,attack:atk,target:tgt},value:'0'});
    }
  }
  paintSharedClash();
  paintResolveBar();
};

A.rsxGobCommit=async()=>{
  const d=oreData();
  // Auto-fill 0 (save for Rally!) for any unchosen overlapping defender once the attack tower is already broken
  for(const req of (d?.pendingDefense||[])){
    const g=d.queue?.find(x=>x.id===req.defense);
    if(g&&g.defenseChoices?.[req.key]==null){
      await A.oreDefenseChoice?.({dataset:{defense:req.defense,attack:req.attack,target:req.target},value:'0'});
    }
  }
  await A.oreAdvance?.();
};

A.rsxGobStep=async e=>{
  if(!e?.dataset)return;
  await A.oreDefenseChoice?.({
    dataset:{defense:e.dataset.defense,attack:e.dataset.attack,target:e.dataset.target},
    value:String(e.dataset.val)
  });
  paintSharedClash();
  paintResolveBar();
};

A.rsxBackupUse=async e=>{
  if(!e?.dataset)return;
  await A.oreBackup?.({dataset:{action:e.dataset.action},value:String(e.dataset.set)});
  paintResolveBar();
};

A.rsxBackupPass=async e=>{
  if(!e?.dataset)return;
  await A.oreBackupPass?.({dataset:{action:e.dataset.action}});
  if(plIsGM())await A.oreAdvance?.();
  paintResolveBar();
};

A.rsxTiltPart=async e=>{
  if(!e?.dataset)return;
  await A.oreRuleConfig?.({dataset:{action:e.dataset.action,field:'tiltPart'},type:'select',value:String(e.dataset.part??'')});
  paintResolveBar();
};

A.rsxIntercept=async e=>{
  if(!e?.dataset)return;
  await A.oreIntercept?.({dataset:{action:e.dataset.action},value:String(e.dataset.defense??'')});
  paintResolveBar();
};
A.rsxHealSlice=async e=>{
  if(!e?.dataset)return;
  await A.oreHealSlice?.({dataset:{action:e.dataset.action,target:e.dataset.target,part:e.dataset.part},value:String(e.dataset.v)});
  paintResolveBar();
};
A.rsxHealCure=async e=>{
  if(!e?.dataset)return;
  await A.oreHealCure?.({dataset:{action:e.dataset.action,target:e.dataset.target},checked:e.dataset.v==='1'});
  paintResolveBar();
};
A.rsxHealSpend=async e=>{
  if(!e?.dataset)return;
  await A.oreHealSpend?.({dataset:{action:e.dataset.action},value:String(e.dataset.v)});
  paintResolveBar();
};
A.rsxRuleChip=async e=>{
  if(!e?.dataset)return;
  await A.oreRuleConfig?.({dataset:{action:e.dataset.action,field:e.dataset.field},type:'select',value:String(e.dataset.v??'')});
  paintResolveBar();
};
A.rsxRallyStep=async e=>{
  if(!e?.dataset)return;
  await A.oreRally?.({dataset:{pool:e.dataset.pool,target:e.dataset.target},value:String(e.dataset.v)});
  paintResolveBar();
};

/* ---------- Sequential Counter-Attack FX (plays AFTER BLOCK finishes, BEFORE counter damage!) ---------- */
window.__VP_rsxPlayCounterFx=async function(defense,attack,level){
  // 1. Wait for prior BLOCK / hit popup to finish so animations never overlap!
  const t0=Date.now();
  while(Date.now()-t0<1450){
    const elapsed=Date.now()-t0;
    const hasPop=!!document.querySelector('#btStage .vp-damage-pop');
    if(elapsed>=720&&!hasPop)break;
    await new Promise(r=>setTimeout(r,100));
  }
  // 2. Fire directional counter slash beam from defender -> attacker + COUNTER stamp!
  document.getElementById('vpRsxCounterFx')?.remove();
  const fTok=PL.tokEls?.get?.(defense.actor)||document.querySelector(`#btToks .tk2[data-tid="${CSS.escape(defense.actor)}"]`);
  const tTok=PL.tokEls?.get?.(attack.actor)||document.querySelector(`#btToks .tk2[data-tid="${CSS.escape(attack.actor)}"]`);
  const fr=fTok?.getBoundingClientRect?.(),tr=tTok?.getBoundingClientRect?.();
  const sx=fr?fr.left+fr.width/2:innerWidth*.35,sy=fr?fr.top+fr.height/2:innerHeight*.65;
  const tx=tr?tr.left+tr.width/2:innerWidth*.65,ty=tr?tr.top+tr.height/2:innerHeight*.45;
  const mx=(sx+tx)/2,my=(sy+ty)/2-24;
  const fx=document.createElement('div');
  fx.id='vpRsxCounterFx';
  fx.innerHTML=`<svg viewBox="0 0 ${innerWidth} ${innerHeight}"><path class="rsx-cnt-beam" d="M${sx} ${sy} Q${mx} ${my-36} ${tx} ${ty}"/></svg>`+
    `<div class="rsx-cnt-tag" style="left:${mx}px;top:${my}px">⚡ COUNTER!<small>${esc(defense.name||'방어자')} 반격 ×${level}</small></div>`;
  document.body.appendChild(fx);
  try{window.__VPSfx?.('hit');}catch(_){}
  await new Promise(r=>setTimeout(r,640));
  fx.remove();
};

/* ---------- Active Guard Shields on Protected Tokens & Hitstun Set-Break FX ---------- */
const prevQState=new Map();
let prevQEpoch='';

function spawnSetBreakFx(q,oldW,newW){
  const rib=document.querySelector(`#btStage .vp-ore-ribbon[data-action-id="${CSS.escape(q.originAction||q.id)}"]`);
  if(!rib)return;
  rib.classList.remove('rsx-rib-shatter');void rib.offsetWidth;rib.classList.add('rsx-rib-shatter');
  const chips=[...rib.querySelectorAll('.vp-rux-chip-grp i')];
  const lostCount=Math.max(1,oldW-newW);
  // Blast off the EXACT visual die chips already sitting under this action ribbon!
  for(let k=0;k<lostCount;k++){
    const idx=Math.max(0,Math.min(chips.length-1,newW+k));
    const chip=chips[idx]||rib;
    const r=chip.getBoundingClientRect();
    if(!r.width)continue;
    const cx=r.left+r.width/2,cy=r.top+r.height/2;
    const fly=document.createElement('div');
    fly.className='rsx-chip-fly';
    fly.textContent=String(q.h||'?');
    fly.style.left=cx+'px';fly.style.top=cy+'px';
    const ring=document.createElement('div');
    ring.className='rsx-clash-ring';
    ring.style.left=cx+'px';ring.style.top=cy+'px';
    ring.style.borderColor='#ff2a55';
    document.body.append(fly,ring);
    setTimeout(()=>{fly.remove();ring.remove();},560);
  }
  try{window.__VPSfx?.('block');}catch(_){}
}

function detectSetBreaks(d){
  if(!d||d.phase!=='resolve'){prevQState.clear();prevQEpoch='';return;}
  const ep=`${d.epoch}:${d.round}`;
  if(ep!==prevQEpoch){prevQState.clear();prevQEpoch=ep;}
  for(const q of d.queue||[]){
    const prev=prevQState.get(q.id);
    if(prev&&prev.w>=2&&(q.w<prev.w||(!prev.failed&&q.failed))){
      spawnSetBreakFx(q,prev.w,Math.max(0,num(q.w)),!!q.failed||num(q.w)<2);
    }
    prevQState.set(q.id,{w:num(q.w),failed:!!q.failed});
  }
}

function paintGuardShields(){
  const d=oreData(),bridge=B();
  const byTarget=new Map();
  // Only show active guard shield AFTER that guard action has actually resolved (status === 'done')!
  if(d&&d.phase==='resolve'){
    for(const q of d.queue||[]){
      if(!['guard','defense'].includes(q.type)||q.status!=='done'||q.failed||q.cancelled||q.w<2)continue;
      const totalW=Math.max(0,(num(bridge?.actionEx?.(q.actor,q)?.['범위'])?q.rawW:q.w));
      const spent=Object.values(q.spent||{}).reduce((s,v)=>s+num(v),0);
      const rem=Math.max(0,totalW-spent);
      if(rem<=0)continue;
      const tgts=Array.isArray(q.targets)&&q.targets.length?q.targets:[q.target||q.actor];
      for(const t of tgts){
        if(!byTarget.has(t))byTarget.set(t,[]);
        byTarget.get(t).push({rem,h:q.h,who:q.name||''});
      }
    }
  }
  document.querySelectorAll('#btToks .tk2[data-tid]').forEach(el=>{
    const tid=el.dataset.tid;
    const list=byTarget.get(tid);
    const hasGuard=!!(list&&list.length);
    el.classList.toggle('rsx-guarded',hasGuard);
    let b=el.querySelector(':scope > .vp-rsx-guard-badge');
    if(!hasGuard){b?.remove();return;}
    if(!b){b=document.createElement('div');b.className='vp-rsx-guard-badge';el.appendChild(b);}
    const txt=list.map(g=>`${g.rem}×${g.h}`).join(' · ');
    const tot=list.reduce((s,g)=>s+g.rem,0);
    b.innerHTML=`🛡 ${esc(txt)}${list.length>1?` <small>(${tot}d)</small>`:''}`;
  });
}

let AFF_OPEN=false;

function paintAffScreen(inBattle){
  let tab=document.getElementById('vpRsxAffTab');
  let dim=document.getElementById('vpRsxAffDim');
  let scr=document.getElementById('vpRsxAffScreen');
  if(!inBattle){
    AFF_OPEN=false;
    tab?.classList.remove('on');
    dim?.classList.remove('open');
    scr?.classList.remove('open');
    return;
  }
  if(!tab){
    tab=document.createElement('button');
    tab.type='button';tab.id='vpRsxAffTab';tab.dataset.a='rsxAffToggle';
    tab.title='위에서 상성표 스크린 내리기';
    document.body.appendChild(tab);
  }
  tab.innerHTML=AFF_OPEN?'▲ 상성표 닫기':'▼ 상성표';
  tab.classList.add('on');
  if(!dim){
    dim=document.createElement('div');
    dim.id='vpRsxAffDim';dim.dataset.a='rsxAffClose';
    document.body.appendChild(dim);
  }
  if(!window.__VP_rsxAffOutBound){
    window.__VP_rsxAffOutBound=true;
    document.addEventListener('pointerdown',e=>{
      if(!AFF_OPEN)return;
      if(e.target?.closest?.('#vpRsxAffScreen .rsx-aff-canvas,#vpRsxAffScreen .rsx-aff-bar,#vpRsxAffTab,#plOoc,.pl-ooc'))return;
      AFF_OPEN=false;paintAffScreen(true);
    },true);
  }
  if(!scr){
    scr=document.createElement('div');
    scr.id='vpRsxAffScreen';
    scr.innerHTML='<div class="rsx-aff-canvas"><div class="rsx-aff-hd"><div><b>📊 상성표</b><small>클릭으로 상세 확인 · GM은 칸 클릭으로 공개/숨김</small></div><button type="button" class="rsx-mini" data-a="rsxAffClose">✕ 닫기</button></div><div class="rsx-aff-body"></div></div><button type="button" class="rsx-aff-bar" data-a="rsxAffClose">▲ 상성표 스크린 올리기</button>';
    document.body.appendChild(scr);
  }
  if(AFF_OPEN&&typeof plBattleHTML==='function'){
    const body=scr.querySelector('.rsx-aff-body');
    if(body)setHtmlIfChanged(body,plBattleHTML());
  }
  dim.classList.toggle('open',AFF_OPEN);
  scr.classList.toggle('open',AFF_OPEN);
}

A.rsxAffToggle=()=>{AFF_OPEN=!AFF_OPEN;paintAffScreen(true);};
A.rsxAffClose=()=>{if(!AFF_OPEN)return;AFF_OPEN=false;paintAffScreen(true);};
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&AFF_OPEN){e.preventDefault();e.stopImmediatePropagation();AFF_OPEN=false;paintAffScreen(true);}
},true);

function paintQuickDock(){
  let dock=document.getElementById('vpRsxQuickDock');
  const inBattle=typeof PL!=='undefined'&&PL.tab==='battle'&&PL.ui?.bview!=='table'&&!!document.getElementById('btWrap')&&!document.getElementById('plvBattle')?.hidden&&document.getElementById('plvBattle')?.style?.display!=='none';
  paintAffScreen(inBattle);
  if(!inBattle){dock?.classList.remove('on');return;}
  const gm=plIsGM();
  if(!gm){dock?.classList.remove('on');return;}
  if(!dock){dock=document.createElement('div');dock.id='vpRsxQuickDock';document.body.appendChild(dock);}
  const live=!!(typeof PL!=='undefined'&&PL.map?.combat);
  const btns=[];
  btns.push(`<button type="button" class="rsx-qd-btn ${live?'red':'gold'}" data-a="plCombatToggle">${live?'■ 전투 종료':'⚔ 전투 시작'}</button>`);
  if(live)btns.push(`<button type="button" class="rsx-qd-btn gold" data-a="plAoaQuick" title="총공격 연출 즉시 실행">⚡ 총공격</button>`);
  btns.push(`<button type="button" class="rsx-qd-btn gm" data-a="plMapSet">🖼 맵</button>`);
  btns.push(`<button type="button" class="rsx-qd-btn gm" data-a="vgxGm">🛠 GM</button>`);
  setHtmlIfChanged(dock,btns.join(''));
  dock.classList.add('on');
}

A.rsxStaggerSet=el=>{
  const actor=el?.dataset?.actor||'',value=el?.dataset?.val||'height';
  if(actor&&typeof A.oreStaggerChoice==='function')A.oreStaggerChoice({dataset:{actor},value});
};

function cleanupNonBattleOverlays(){
  const inBattle=typeof PL!=='undefined'&&PL.tab==='battle'&&PL.ui?.bview!=='table'&&!!document.getElementById('btWrap')&&!document.getElementById('plvBattle')?.hidden&&document.getElementById('plvBattle')?.style?.display!=='none';
  if(inBattle)return;
  document.getElementById('vpRsxQuickDock')?.classList.remove('on');
  document.getElementById('vpRsxBar')?.classList.remove('on');
  document.getElementById('vpRsxTopBanner')?.classList.remove('on');
  document.getElementById('vpRsxClash')?.classList.remove('on');
  document.getElementById('vpOmNav')?.classList.remove('on');
  document.getElementById('vpOmHud')?.classList.remove('on');
  document.getElementById('vpDuxWheelInfo')?.classList.remove('show');
  document.getElementById('vpDuxActDetail')?.remove();
  if(AFF_OPEN){AFF_OPEN=false;paintAffScreen(false);}
  else document.getElementById('vpRsxAffScreen')?.classList.remove('open');
}

if(typeof A==='object'&&typeof A.plTab==='function'){
  const origTab=A.plTab;
  A.plTab=function(){
    const r=origTab.apply(this,arguments);
    try{cleanupNonBattleOverlays();paintQuickDock();}catch(e){console.warn('vp-rsx tab',e)}
    return r;
  };
}
if(typeof plPaint==='function'){
  const origPlPaint=plPaint;
  plPaint=function(){
    const r=origPlPaint.apply(this,arguments);
    try{cleanupNonBattleOverlays();}catch(e){console.warn('vp-rsx paint',e)}
    return r;
  };
}
setInterval(()=>{try{if(typeof PL!=='undefined'&&PL.tab!=='battle')cleanupNonBattleOverlays();}catch(_){}},500);

if(typeof plBattlePaint==='function'){
  const origPaint=plBattlePaint;
  plBattlePaint=function(){
    const r=origPaint.apply(this,arguments);
    try{detectSetBreaks(oreData());paintResolveBar();paintSharedClash();paintGuardShields();paintQuickDock();}catch(e){console.warn('vp-rsx',e)}
    return r;
  };
}
})();

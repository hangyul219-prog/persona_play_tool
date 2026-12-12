/* VELVET Resolve Phase UX — GM-paced step-by-step control, Early Control badges,
   and Shared Visual Gobble-Dice Tower Clash visible to all players in real time. */
(()=>{
const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const num=(v,d=0)=>{const n=Number(v);return Number.isFinite(n)?n:d};

const B=()=>window.__VP_oreBridge||null;
const oreData=()=>B()?.getData?.()||null;
const inResolve=()=>!!(window.__VP_ORE_flowActive?.()&&oreData()?.phase==='resolve');
const inDone=()=>!!(window.__VP_ORE_flowActive?.()&&oreData()?.phase==='done');

const seenOneMore=new Set();
let omFxTimer=0;
function triggerOneMoreCutIn(actorName,reason){
  clearTimeout(omFxTimer);
  document.getElementById('vpRsxOneMoreFx')?.remove();
  const el=document.createElement('div');
  el.id='vpRsxOneMoreFx';
  el.innerHTML=`<div class="rsx-om-band">`+
    `<div class="rsx-om-row"><span class="rsx-om-who">${esc(actorName)}</span><span class="rsx-om-title">1 MORE!</span></div>`+
    `<div class="rsx-om-reason"><small>⚡ TRIGGER</small>${esc(reason||'추가 행동 획득')}</div>`+
  `</div>`;
  document.body.appendChild(el);
  try{window.__VPSfx?.('stamp')}catch(_){}
  omFxTimer=setTimeout(()=>el.remove(),1620);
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
        triggerOneMoreCutIn(nm,(info?.reason||'1MORE 발동')+tgt);
      }
    }
  }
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
    return `<div class="rsx-om-card">`+
      `<div class="rsx-om-card-hd"><span>⚡ ${esc(nm)} · 1 MORE! ×${num(rec.credits)}</span></div>`+
      (reasons?`<div class="rsx-om-card-why">원인: ${esc(reasons)}</div>`:'')+
      (canAct
        ?`<div class="rsx-btns"><button type="button" class="rsx-btn gold" data-a="oreBonusOpen" data-actor="${esc(actor)}">⚡ 1MORE 행동 선택</button><button type="button" class="rsx-btn sec" data-a="oreBonusPass" data-actor="${esc(actor)}">넘기기</button></div>`
        :`<div class="rsx-wait">⏳ ${esc(nm)}이(가) 1MORE 행동을 선택 중…</div>`)+
    `</div>`;
  }).join('');
}

function actorLabel(id,M){
  return plBtFind(id,M)?.name||id||'대상 없음';
}

function clearResolveSpotlight(){
  window.__VP_rsxActive=null;
  document.getElementById('vpRsxTopBanner')?.classList.remove('on');
  document.querySelectorAll('#btToks .tk2.rsx-tok-dim,#btToks .tk2.rsx-tok-in,#btToks .tk2.rsx-tok-tgt').forEach(el=>el.classList.remove('rsx-tok-dim','rsx-tok-in','rsx-tok-tgt'));
  document.querySelectorAll('#btStage .vp-ore-ribbon.rsx-rib-dim,#btStage .vp-ore-ribbon.rsx-rib-active').forEach(el=>el.classList.remove('rsx-rib-dim','rsx-rib-active'));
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

function paintResolveBar(){
  let bar=document.getElementById('vpRsxBar');
  if(!inResolve()&&!inDone()){
    bar?.classList.remove('on');
    clearResolveSpotlight();
    return;
  }
  if(!bar){bar=document.createElement('div');bar.id='vpRsxBar';document.body.appendChild(bar);}
  const d=oreData(),bridge=B(),M=plBtModel(),gm=plIsGM();
  checkOneMoreTriggers(d,M);
  const omHtml=oneMorePanelHtml(d,M);
  const q=d?.queue||[];

  if(inDone()){
    clearResolveSpotlight();
    bar.innerHTML=omHtml+`<div class="rsx-hd"><span class="rsx-pill done">✓ 라운드 ${d.round} 처리 완료</span><span class="rsx-prog">${q.length}/${q.length}</span></div>`+
      `<div class="rsx-now"><div class="rsx-now-who">라운드 정산 단계</div><div class="rsx-now-tgt">남은 방어 주사위는 다음 라운드 재정비 주사위(Rally)로 이월돼요.</div></div>`+
      (gm
        ?`<div class="rsx-btns"><button type="button" class="rsx-btn" data-a="oreAdvance">▶ 다음 라운드 시작</button></div>`
        :`<div class="rsx-wait">⏳ GM이 다음 라운드를 시작할 때까지 대기 중</div>`);
    bar.classList.add('on');
    return;
  }

  const doneCnt=q.filter(a=>a.status==='done').length;
  const cur=q.find(a=>a.status==='processing'||a.status==='blocked'||a.status==='error')||q.find(a=>a.status==='ready');
  const pendingDef=(d.pendingDefense||[]).length>0;
  const pendingCtrl=(d.pendingControl||[]).length>0;

  if(!cur){
    clearResolveSpotlight();
    bar.innerHTML=omHtml+`<div class="rsx-hd"><span class="rsx-pill done">처리 마무리</span><span class="rsx-prog">${doneCnt}/${q.length}</span></div>`+
      `<div class="rsx-now"><div class="rsx-now-who">모든 행동 처리 완료!</div><div class="rsx-now-tgt">라운드 정산으로 넘어갈 수 있어요.</div></div>`+
      (gm
        ?`<div class="rsx-btns"><button type="button" class="rsx-btn" data-a="oreAdvance">▶ 라운드 정산으로</button></div>`
        :`<div class="rsx-wait">⏳ GM의 정산을 기다리는 중</div>`);
    bar.classList.add('on');
    return;
  }

  paintResolveSpotlight(cur,M);

  const isCtrl=!!bridge?.isEarlyControl?.(cur);
  const ex=bridge?.actionEx?.(cur.actor,cur)||{};
  const exTags=Object.entries(ex).filter(([,v])=>v&&Number(v)!==0).map(([k,v])=>`<span class="rsx-tag">${esc(k)}${v===true?'':` ${v}`}</span>`);
  if(cur.type==='useful'&&(cur.naturalH??cur.h)>=8)exTags.push('<span class="rsx-tag gold">✨ 유용 탁월함 1MORE!</span>');
  if(cur.oneMore)exTags.push('<span class="rsx-tag gold">⚡ 1MORE 즉발</span>');
  if(cur.status==='error')exTags.push(`<span class="rsx-tag" style="border-color:#f87171;color:#fecaca">⚠ ${esc(cur.error||'오류')}</span>`);

  const pillCls=isCtrl?'rsx-pill ctrl':'rsx-pill';
  const pillTxt=isCtrl?'⚡ 최우선 제어 (속도 무관)':`속도 ${cur.speed??cur.w} · ${cur.w}×${cur.h}`;
  const tName=cur.type==='attack'&&num(ex['범위'])>0?'적 전원':actorLabel(cur.target,M);

  const btnHtml=gm
    ?`<div class="rsx-btns">`+
      (cur.status==='error'?`<button type="button" class="rsx-btn sec" data-a="oreRetry">↻ 재시도</button>`:'')+
      `<button type="button" class="rsx-btn" data-a="oreAdvance" ${pendingDef||pendingCtrl?'disabled':''}>${pendingDef?'🛡 상쇄 선택 대기 중…':pendingCtrl?'⚡ 제어 어썸 대기 중…':'▶ 이 행동 처리 (다음)'}</button>`+
    `</div>`
    :`<div class="rsx-wait">${pendingDef?'🛡 방어 상쇄 주사위 선택 중…':pendingCtrl?'⚡ 제어 어썸 선택 중…':'⏳ GM이 다음 행동을 처리할 때까지 대기 중'}</div>`;

  bar.innerHTML=omHtml+`<div class="rsx-hd"><span class="${pillCls}">${pillTxt}</span><span class="rsx-prog">${doneCnt+1} / ${q.length}번째 행동</span></div>`+
    `<div class="rsx-now"><div class="rsx-now-who">${esc(cur.name||actorLabel(cur.actor,M))} · ${esc(cur.label)}</div>`+
    `<div class="rsx-now-tgt">→ ${esc(tName)}</div>`+
    (exTags.length?`<div class="rsx-now-tags">${exTags.join('')}</div>`:'')+
    `</div>`+btnHtml;
  bar.classList.add('on');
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
    box?.classList.remove('on');
    return;
  }
  if(!box){box=document.createElement('div');box.id='vpRsxClash';document.body.appendChild(box);}
  const me=bridge?.ownActor?.()||'',gm=plIsGM();

  let html='';

  /* 1. Shared Gobble-Dice Tower Clash UI (visible to ALL players!) */
  if(defs.length){
    // Group by defender set so defender sees their Gobble Dice pool on left & all attack towers on right
    const byDef=new Map();
    for(const req of defs){
      if(!byDef.has(req.defense))byDef.set(req.defense,[]);
      byDef.get(req.defense).push(req);
    }
    const allChosen=defs.every(p=>{
      const g=d.queue.find(x=>x.id===p.defense);
      return g?.defenseChoices?.[p.key]!=null;
    });

    const groupsHtml=[...byDef.entries()].map(([defId,reqs])=>{
      const g=d.queue.find(x=>x.id===defId);if(!g)return '';
      const canEdit=gm||g.actor===me;
      const totalW=Math.max(0,(num(bridge.actionEx?.(g.actor,g)?.['범위'])?g.rawW:g.w));
      const alreadySpent=Object.values(g.spent||{}).reduce((s,v)=>s+num(v),0);
      const chosenSum=reqs.reduce((s,r)=>s+Math.max(0,num(g.defenseChoices?.[r.key],0)),0);
      const availTotal=Math.max(0,totalW-alreadySpent);
      const remain=Math.max(0,availTotal-chosenSum);
      const natH=g.naturalH??g.h;

      const gobbleChips=Array.from({length:availTotal},(_,i)=>
        `<span class="rsx-gdie${i>=remain?' spent':''}" title="높이 ${g.h} 상쇄 주사위">${g.h}</span>`
      ).join('');

      const towersHtml=reqs.map(req=>{
        const a=d.queue.find(x=>x.id===req.attack);if(!a)return '';
        const val=g.defenseChoices?.[req.key];
        const chosen=val==null?0:num(val,0);
        const cap=bridge.defenseChoiceCapacity?bridge.defenseChoiceCapacity(d,g,a,req.target):availTotal;
        const maxCan=Math.min(cap,a.w);
        const needBreak=Math.max(1,a.w-1);
        const remW=Math.max(0,a.w-chosen);
        const isBroken=remW<=1&&chosen>0;
        const perfCond=natH===10||(natH>=(a.naturalH??a.h)+3);

        const blocks=Array.from({length:a.w},(_,bi)=>{
          const isGob=bi>=remW;
          return `<div class="rsx-tw-blk${isGob?' gobbled':''}">${a.h}</div>`;
        }).join('');

        const ctrlRow=canEdit
          ?`<div class="rsx-tw-ctrls">`+
            `<button type="button" class="rsx-mini" data-a="rsxGobStep" data-defense="${esc(g.id)}" data-attack="${esc(a.id)}" data-target="${esc(req.target)}" data-val="${Math.max(0,chosen-1)}" ${chosen<=0?'disabled':''}>−1</button>`+
            `<button type="button" class="rsx-mini" data-a="rsxGobStep" data-defense="${esc(g.id)}" data-attack="${esc(a.id)}" data-target="${esc(req.target)}" data-val="${Math.min(maxCan,chosen+1)}" ${chosen>=maxCan?'disabled':''}>＋1</button>`+
            (needBreak<=maxCan?`<button type="button" class="rsx-mini brk${chosen===needBreak?' on':''}" data-a="rsxGobStep" data-defense="${esc(g.id)}" data-attack="${esc(a.id)}" data-target="${esc(req.target)}" data-val="${needBreak}">💥 깨뜨리기 (${needBreak}개)</button>`:'')+
            `<button type="button" class="rsx-mini pass${val===0?' on':''}" data-a="rsxGobStep" data-defense="${esc(g.id)}" data-attack="${esc(a.id)}" data-target="${esc(req.target)}" data-val="0">넘기기</button>`+
          `</div>`
          :`<div class="rsx-spec-note">${val==null?'⏳ 방어자 선택 중…':val===0?'상쇄 없이 넘김':`상쇄 주사위 ${val}개 투입`}</div>`;

        return `<div class="rsx-tower-card${isBroken?' broken':''}">`+
          `<div class="rsx-tw-hd"><b>${esc(a.name)} · ${esc(a.label)}</b><small>${a.w}×${a.h} (S${a.speed??a.w})</small></div>`+
          `<div class="rsx-tw-meta">대상: ${esc(actorLabel(req.target,M))} · 남은 폭 <b>${remW}×${a.h}</b></div>`+
          (perfCond?`<span class="rsx-perf-tag">✨ 완전 방어 조건 충족 (전부 깨면 1MORE!)</span>`:'')+
          `<div class="rsx-tw-stack">${blocks}${isBroken?'<div class="rsx-broken-stamp">🛡 깨짐! (무효화)</div>':''}</div>`+
          ctrlRow+
        `</div>`;
      }).join('');

      return `<div class="rsx-cl-group">`+
        `<div class="rsx-def-box">`+
          `<div class="rsx-def-who">🛡 ${esc(g.name)} · ${esc(g.label)}</div>`+
          `<div class="rsx-def-set">방어 세트 ${g.w}×${g.h} (속도 ${g.speed??g.w})<br>남은 상쇄 주사위: <b>${remain} / ${availTotal}개</b></div>`+
          `<div class="rsx-gobbles">${gobbleChips}</div>`+
          `<div class="rsx-rally-hint">✦ 미사용 상쇄 주사위는 다음 라운드 재정비(+1d)로 이월</div>`+
        `</div>`+
        `<div class="rsx-towers">${towersHtml}</div>`+
      `</div>`;
    }).join('');

    html+=`<div class="rsx-cl-hd"><div><div class="rsx-cl-title">🛡 방어 상쇄 (Gobble Dice)</div><div class="rsx-cl-sub">방어 세트의 상쇄 주사위를 공격 탑에 투입해 폭을 1× 이하로 무너뜨리세요. (전원 공유 화면)</div></div><span class="rsx-cl-badge">${allChosen?'선택 완료':'선택 진행 중'}</span></div>`+
      groupsHtml+
      `<div class="rsx-cl-foot"><span class="rsx-spec-note">${allChosen?'모든 상쇄 선택이 완료됐어요!':'각 공격 탑에 상쇄 주사위 개수 또는 넘기기를 선택해 주세요.'}</span>`+
      (gm?`<button type="button" class="rsx-btn" data-a="oreAdvance" ${allChosen?'':'disabled'}>▶ 상쇄 확정 · 처리 진행</button>`:'')+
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

  box.innerHTML=html;
  box.classList.add('on');
}

A.rsxGobStep=async e=>{
  if(!e?.dataset)return;
  await A.oreDefenseChoice?.({
    dataset:{defense:e.dataset.defense,attack:e.dataset.attack,target:e.dataset.target},
    value:String(e.dataset.val)
  });
  paintSharedClash();
  paintResolveBar();
};

if(typeof plBattlePaint==='function'){
  const origPaint=plBattlePaint;
  plBattlePaint=function(){
    const r=origPaint.apply(this,arguments);
    try{paintResolveBar();paintSharedClash();}catch(e){console.warn('vp-rsx',e)}
    return r;
  };
}
})();

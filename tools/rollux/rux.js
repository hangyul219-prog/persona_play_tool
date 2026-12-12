/* VELVET Roll Phase UX — translucent 2D flat dice tray on the left,
   toss + ascending-sort animation, Awesome down-adjust, visual set assignment,
   and remaining/loose dice spread cleanly underneath tokens. */
(()=>{
const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const num=(v,d=0)=>{const n=Number(v);return Number.isFinite(n)?n:d};
const SET_COLORS=['#38bdf8','#ff3b5c','#fbbf24','#a78bfa','#34d399','#fb923c','#f472b6','#22d3ee'];

const RUX={
  gmActor:'',
  stashes:{},     // actorId -> { epoch, round, phase:'tossing'|'sorted', dice:[{id,val,x,y,rot,awMod}], awSel:-1 }
  selSet:-1,      // currently selected set index for click-to-assign
  folded:false,   // tray folded out of the way (auto-folds on assignment complete, or manual toggle)
  autoFoldKey:'', // prevents re-auto-folding if user manually re-opened tray
  lastSig:'',
  looseRaf:0
};

const B=()=>window.__VP_oreBridge||null;
const oreData=()=>B()?.getData?.()||null;
const inRoll=()=>!!(window.__VP_ORE_flowActive?.()&&oreData()?.phase==='roll');
const inPostDeclare=()=>!!(window.__VP_ORE_flowActive?.()&&['roll','resolve','done'].includes(oreData()?.phase));

function calcSets(values){
  const cnt={};
  for(const v of values)cnt[v]=(cnt[v]||0)+1;
  const sets=Object.entries(cnt).filter(([,w])=>w>=2).map(([h,w])=>({w,h:+h,naturalH:+h,ok:true})).sort((a,b)=>b.w-a.w||b.h-a.h);
  const loose=values.filter(v=>cnt[v]===1).sort((a,b)=>a-b);
  return {sets,loose,cnt};
}

function setColorMap(sets){
  const m=new Map();
  sets.forEach((s,i)=>m.set(s.naturalH??s.h,SET_COLORS[i%SET_COLORS.length]));
  return m;
}

function activeRollActor(){
  const d=oreData(),bridge=B();
  if(!d||!bridge)return '';
  const ord=d.order||[];
  if(plIsGM()){
    if(RUX.gmActor&&ord.some(o=>o.id===RUX.gmActor))return RUX.gmActor;
    const unrolledShadow=ord.find(o=>o.id.startsWith('s_')&&!d.actors?.[o.id]?.rolled);
    const anyShadow=ord.find(o=>o.id.startsWith('s_'));
    const unrolledAny=ord.find(o=>!d.actors?.[o.id]?.rolled);
    RUX.gmActor=(unrolledShadow||anyShadow||unrolledAny||ord[0])?.id||'';
    return RUX.gmActor;
  }
  return bridge.ownActor?.()||'';
}

function poolBreakdown(actor){
  const bridge=B(),d=oreData(),rec=bridge?.actorData?.(actor);
  if(!bridge||!d||!rec)return {base:0,multi:0,rally:0,down:0,total:0,canNoRoll:false};
  const actions=rec.actions||[];
  const minP=bridge.minimumPool?.(actor);
  const multi=bridge.multiPenalty?.(actor)||0;
  const rally=num(d.rallyBonus?.[actor],0);
  const down=actions.some(a=>['attack','humanAttack'].includes(a.type)&&a.target&&bridge.entityCombat?.(a.target)?.down)?1:0;
  const canNoRoll=actions.length>0&&actions.every(a=>['wait','item','heal','stand'].includes(a.type));
  const total=minP==null?0:Math.max(1,Math.min(10,minP-multi+rally+down));
  return {base:minP??0,multi,rally,down,total,noPool:minP==null,canNoRoll};
}

function getStash(actor){
  const d=oreData(),st=RUX.stashes[actor];
  if(!d||!st)return null;
  if(st.epoch!==d.epoch||st.round!==d.round){delete RUX.stashes[actor];return null;}
  return st;
}

/* Compute clean ascending-sorted coordinates inside the compact 2D flat tray */
function sortedSlotPos(i,n,W,H){
  const cols=Math.min(n,n<=5?n:5);
  const rows=Math.ceil(n/cols);
  const r=Math.floor(i/cols),c=i%cols;
  const inRow=r===rows-1?(n-r*cols):cols;
  const stepX=Math.min(54,(W-40)/Math.max(1,inRow));
  const startX=(W-(inRow-1)*stepX)/2;
  const stepY=rows>1?Math.min(48,(H-34)/rows):0;
  const startY=rows>1?(H-(rows-1)*stepY)/2:H/2;
  return {x:startX+c*stepX,y:startY+r*stepY};
}

function renderArenaDice(arena,diceArr,awAvail,awSel,canAw){
  const W=arena.clientWidth||340,H=arena.clientHeight||186;
  const vals=diceArr.map(d=>d.val);
  const {sets,cnt}=calcSets(vals);
  const cMap=setColorMap(sets);
  // Ensure existing DOM nodes match diceArr by id so CSS transitions animate smoothly!
  const existing=new Map([...arena.querySelectorAll('.rux-die[data-did]')].map(el=>[el.dataset.did,el]));
  const alive=new Set();
  const sortedOrder=[...diceArr].sort((a,b)=>a.val-b.val||a.id-b.id);
  const rankMap=new Map(sortedOrder.map((d,idx)=>[d.id,idx]));

  for(const d of diceArr){
    const key=String(d.id);alive.add(key);
    let el=existing.get(key);
    if(!el){
      el=document.createElement('div');
      el.className='rux-die';
      el.dataset.did=key;
      el.style.left='-24px';
      el.style.top=(H*0.5)+'px';
      arena.appendChild(el);
    }
    const isSet=cnt[d.val]>=2;
    const col=cMap.get(d.val)||'';
    el.textContent=String(d.val);
    el.style.setProperty('--set-col',col||'#38bdf8');
    el.classList.toggle('is-set',isSet);
    el.classList.toggle('is-loose',!isSet);
    el.classList.toggle('aw-mod',!!d.awMod);
    const pickable=canAw&&awAvail>0&&d.val>1;
    el.classList.toggle('aw-pickable',pickable);
    el.classList.toggle('aw-sel',pickable&&awSel===d.id);
    el.dataset.a=pickable?'ruxPickDie':'';
    el.title=pickable?'클릭하여 어썸으로 눈금 낮추기':'';
    if(d.phase==='tossing'){
      el.classList.add('tossing');
      el.style.left=Math.round(d.x)+'px';
      el.style.top=Math.round(d.y)+'px';
      el.style.transform=`rotate(${d.rot}deg)`;
    }else{
      el.classList.remove('tossing');
      const pos=sortedSlotPos(rankMap.get(d.id)||0,diceArr.length,W,H);
      el.style.left=Math.round(pos.x)+'px';
      el.style.top=Math.round(pos.y)+'px';
      el.style.transform='rotate(0deg)';
    }
  }
  for(const [k,el] of existing.entries())if(!alive.has(k))el.remove();
}

function triggerRoll(actor){
  const d=oreData(),pb=poolBreakdown(actor);
  if(!d||!pb.total)return;
  const arena=document.querySelector('#vpRuxTray .rux-arena');
  const W=arena?.clientWidth||310,H=arena?.clientHeight||126;
  const finalVals=Array.from({length:pb.total},()=>1+Math.floor(Math.random()*10));
  const dice=finalVals.map((fv,i)=>({
    id:i,
    val:1+Math.floor(Math.random()*10),
    finalVal:fv,
    x:48+Math.random()*(W-96),
    y:28+Math.random()*(H-56),
    rot:Math.round(Math.random()*720-360),
    phase:'tossing',
    awMod:false
  }));
  const st={epoch:d.epoch,round:d.round,phase:'tossing',dice,awSel:-1};
  RUX.stashes[actor]=st;
  try{window.__VPSfx?.('dice')}catch(_){}
  paintRollTray(true);

  // Rapid face tumbling while dice roll across the flat tray (~900ms)
  const tumbleIv=setInterval(()=>{
    if(getStash(actor)!==st||st.phase!=='tossing'){clearInterval(tumbleIv);return;}
    for(const die of st.dice)die.val=1+Math.floor(Math.random()*10);
    const ar=document.querySelector('#vpRuxTray .rux-arena');
    if(ar)renderArenaDice(ar,st.dice,0,-1,false);
  },90);

  // Second bounce / skid at 380ms for realistic rolling momentum
  setTimeout(()=>{
    if(getStash(actor)!==st)return;
    const ar=document.querySelector('#vpRuxTray .rux-arena');
    const w2=ar?.clientWidth||W,h2=ar?.clientHeight||H;
    for(const die of st.dice){
      die.x=Math.max(26,Math.min(w2-26,die.x+(Math.random()*90-45)));
      die.y=Math.max(24,Math.min(h2-24,die.y+(Math.random()*54-27)));
      die.rot+=Math.round(Math.random()*320-160);
    }
    if(ar)renderArenaDice(ar,st.dice,0,-1,false);
  },380);

  // Land on true rolled faces at 880ms
  setTimeout(()=>{
    clearInterval(tumbleIv);
    if(getStash(actor)!==st)return;
    for(const die of st.dice)die.val=die.finalVal;
    const ar=document.querySelector('#vpRuxTray .rux-arena');
    if(ar)renderArenaDice(ar,st.dice,0,-1,false);
  },880);

  // Glide smoothly into ascending sorted order at 1080ms!
  setTimeout(()=>{
    if(getStash(actor)!==st)return;
    st.phase='sorted';
    for(const die of st.dice)die.phase='sorted';
    paintRollTray(true);
  },1080);
}

async function applyAwesomeToDie(actor,newVal){
  const st=getStash(actor);
  if(!st||st.awSel<0)return;
  const die=st.dice.find(x=>x.id===st.awSel);
  if(!die||newVal<1||newVal>=die.val)return;
  const ok=await B()?.spendAwesome?.(actor);
  if(!ok){toast?.('어썸이 부족하거나 사용할 수 없어요',1);return;}
  die.val=newVal;
  die.awMod=true;
  st.awSel=-1;
  try{window.__VPSfx?.('cursor')}catch(_){}
  toast?.(`✨ 어썸 적용! 주사위를 ${newVal}(으)로 낮췄어요`);
  paintRollTray(true);
}

let bannerTimer=0;
function showRollBanner(who,label,diceVals,sets){
  clearTimeout(bannerTimer);
  document.getElementById('vpRuxBanner')?.remove();
  const sorted=[...(diceVals||[])].sort((a,b)=>a-b);
  const {sets:calcS,cnt}=calcSets(sorted);
  const finalSets=Array.isArray(sets)&&sets.length?sets:calcS;
  const resTxt=finalSets.length?finalSets.map(s=>`${s.w}×${s.h}`).join(' · '):'일치 없음';
  const el=document.createElement('div');
  el.id='vpRuxBanner';
  el.innerHTML=`<div class="rux-bn-who"><b>${esc(who||'전투원')}</b><small>${esc(label||'굴림')} · ${sorted.length}d</small></div>`+
    `<div class="rux-bn-dice">${sorted.map(v=>`<span class="rux-bn-die${cnt[v]>=2?' m':''}">${v}</span>`).join('')}</div>`+
    `<div class="rux-bn-res">${esc(resTxt)}</div>`;
  document.body.appendChild(el);
  bannerTimer=setTimeout(()=>{
    el.classList.add('out');
    setTimeout(()=>el.remove(),260);
  },2000);
}

async function commitRoll(actor){
  const st=getStash(actor),bridge=B(),rec=bridge?.actorData?.(actor);
  if(!st||!bridge||!rec)return;
  const rawVals=[...st.dice].sort((a,b)=>a.val-b.val).map(d=>d.val);
  const {sets}=calcSets(rawVals);
  const first=rec.actions?.[0];
  const ok=await bridge.recordRoll(actor,{
    dice:rawVals,
    sets,
    widthShift:0,
    heightShift:0,
    key:first?.key||'',
    extraFast:0,
    power:0
  });
  if(ok){
    delete RUX.stashes[actor];
    RUX.selSet=sets.length?0:-1;
    const nm=plBtFind(actor)?.name||actor;
    showRollBanner(nm,(rec.actions||[]).map(a=>a.label).join(' / ')||'굴림',rawVals,sets);
    toast?.('✔ 굴림 확정! 이제 세트를 행동에 배정해 주세요.');
    paintRollTray(true);
    paintLooseDiceUnderTokens();
  }
}

/* Render remaining / unassigned dice cleanly underneath every rolled token */
function paintLooseDiceUnderTokens(){
  const stage=document.getElementById('btStage');
  if(!stage)return;
  if(!inPostDeclare()){
    stage.querySelectorAll('.vp-rux-loose').forEach(el=>el.remove());
    return;
  }
  const d=oreData(),bridge=B();
  const actors=d?.actors||{};
  const sr=stage.getBoundingClientRect();
  const alive=new Set();
  for(const [id,rec] of Object.entries(actors)){
    if(!rec?.rolled||!Array.isArray(rec.roll?.dice)||!rec.roll.dice.length)continue;
    const tok=PL.tokEls?.get(id)||document.querySelector(`#btToks [data-tid="${CSS.escape(id)}"]`);
    if(!tok||!tok.isConnected)continue;
    // Subtract dice consumed by currently assigned sets so only remaining dice lie under the token
    const rem=[...rec.roll.dice];
    const sets=rec.roll.sets||[];
    const usedIdx=new Set();
    for(const a of rec.actions||[]){
      if(a.setIndex!=null&&a.setIndex>=0)usedIdx.add(a.setIndex);
      if(Array.isArray(a.extraSets))for(const ei of a.extraSets)if(ei!=null&&ei>=0)usedIdx.add(ei);
    }
    for(const si of usedIdx){
      const s=sets[si];if(!s)continue;
      const h=s.naturalH??s.h;
      for(let k=0;k<s.w;k++){
        const pos=rem.indexOf(h);
        if(pos>=0)rem.splice(pos,1);
      }
    }
    rem.sort((a,b)=>a-b);
    if(!rem.length)continue;
    alive.add(id);
    let box=stage.querySelector(`.vp-rux-loose[data-actor="${CSS.escape(id)}"]`);
    if(!box){
      box=document.createElement('div');
      box.className='vp-rux-loose';
      box.dataset.actor=id;
      stage.appendChild(box);
    }
    const html=rem.map(v=>`<span class="vp-rux-loose-die" title="남은 주사위 ${v}">${v}</span>`).join('');
    if(box._h!==html){box.innerHTML=html;box._h=html;}
    const tr=tok.getBoundingClientRect();
    box.style.left=Math.round(tr.left+tr.width/2-sr.left)+'px';
    box.style.top=Math.round(tr.bottom-sr.top+18)+'px';
  }
  stage.querySelectorAll('.vp-rux-loose').forEach(el=>{if(!alive.has(el.dataset.actor))el.remove();});
}

function paintGmBar(){
  let bar=document.getElementById('vpRuxGmBar');
  if(!bar){bar=document.createElement('div');bar.id='vpRuxGmBar';document.body.appendChild(bar);}
  if(!inRoll()||!plIsGM()){bar.classList.remove('on');return;}
  const d=oreData(),ord=d?.order||[];
  const rolledCnt=ord.filter(o=>d.actors?.[o.id]?.rolled).length;
  const allRolled=ord.length>0&&rolledCnt>=ord.length;
  bar.innerHTML=`<div class="rux-gm-stat">🎲 굴림 완료: <b>${rolledCnt} / ${ord.length}명</b>${allRolled?' · 처리 단계로 넘어갈 수 있어요':''}</div>`+
    `<button type="button" class="rux-btn pri" data-a="oreAdvance" ${allRolled?'':'disabled'}>▶ 처리 단계로 진행</button>`;
  bar.classList.add('on');
}

function isActorAssignDone(actor){
  const rec=B()?.actorData?.(actor);
  if(!rec?.rolled)return false;
  const sets=rec.roll?.sets||[];
  const acts=(rec.actions||[]).filter(a=>!['wait','item','stand'].includes(a.type));
  if(!sets.length||!acts.length)return true;
  const assignedCnt=acts.filter(a=>a.setIndex!=null&&a.setIndex>=0).length;
  return assignedCnt>=Math.min(sets.length,acts.length);
}

function paintRollTab(actor){
  let tab=document.getElementById('vpRuxTab');
  if(!tab){
    tab=document.createElement('button');tab.type='button';tab.id='vpRuxTab';tab.dataset.a='ruxToggleTray';
    document.body.appendChild(tab);
  }
  if(!inRoll()||!RUX.folded){tab.classList.remove('on');return;}
  const done=isActorAssignDone(actor);
  tab.innerHTML=done
    ?`<div><b>✓ 배정 완료</b><small>굴림 트레이 열기</small></div>`
    :`<div><b>🎲 굴림 트레이</b><small>클릭해서 열기</small></div>`;
  tab.classList.add('on');
}

function paintRollTray(force=false){
  document.body.classList.toggle('rux-hide-wheel',inPostDeclare());
  paintLooseDiceUnderTokens();
  paintGmBar();

  let tray=document.getElementById('vpRuxTray');
  if(!inRoll()){
    tray?.classList.remove('on','folded');
    document.getElementById('vpRuxTab')?.classList.remove('on');
    RUX.folded=false;RUX.autoFoldKey='';
    return;
  }
  if(!tray){tray=document.createElement('div');tray.id='vpRuxTray';document.body.appendChild(tray);}
  tray.classList.add('on');
  tray.classList.toggle('folded',RUX.folded);

  const d=oreData(),bridge=B(),M=plBtModel();
  const actor=activeRollActor();
  paintRollTab(actor);
  const rec=actor&&bridge?.actorData?.(actor);
  if(!actor||!rec){
    tray.innerHTML='<div class="rux-hd"><div class="rux-hd-who">굴림 단계</div></div><div class="rux-arena"><div class="rux-arena-empty">굴림할 선언 행동이 없어요.</div></div>';
    return;
  }

  const nm=plBtFind(actor,M)?.name||actor;
  const aw=num(bridge.entityCombat?.(actor)?.awesome,0);
  const pb=poolBreakdown(actor);
  const st=getStash(actor);
  const rolled=!!rec.rolled;

  // Build GM actor tabs if GM
  const ord=d.order||[];
  const gmTabs=plIsGM()
    ?`<div class="rux-gm-tabs">${ord.map(o=>`<button type="button" class="rux-gm-tab${o.id===actor?' on':''}${d.actors?.[o.id]?.rolled?' done':''}" data-a="ruxPickActor" data-id="${esc(o.id)}">${esc(plBtFind(o.id,M)?.name||o.id)}</button>`).join('')}</div>`
    :'';

  const poolDesc=pb.noPool
    ?'굴림 없는 행동'
    :`기본 ${pb.base}d${pb.multi?` − 복수 ${pb.multi}d`:''}${pb.rally?` + 재정비 ${pb.rally}d`:''}${pb.down?' + 다운 1d':''} = ${pb.total}d`;

  // Preserve .rux-arena DOM element across repaints so CSS dice animations glide smoothly!
  let arena=tray.querySelector('.rux-arena');
  const prevActor=tray.dataset.actor;
  const needShell=force||!arena||prevActor!==actor||tray.dataset.rolled!==String(rolled);

  // Build body HTML outside the arena
  let awHtml='',ctrlHtml='',assignHtml='';

  if(!rolled){
    if(!st){
      ctrlHtml=`<div class="rux-ctrls">`+
        (pb.total>0?`<button type="button" class="rux-btn pri" data-a="ruxRollNow">🎲 ${pb.total}d 트레이에 굴리기</button>`:'')+
        (pb.canNoRoll?`<button type="button" class="rux-btn" data-a="oreNoRoll">굴림 없는 행동 확정</button>`:'')+
        `</div>`;
    }else if(st.phase==='sorted'){
      if(st.awSel>=0&&aw>0){
        const die=st.dice.find(x=>x.id===st.awSel);
        if(die&&die.val>1){
          const curVals=new Set(st.dice.filter(x=>x.id!==die.id).map(x=>x.val));
          const vals=Array.from({length:die.val-1},(_,k)=>k+1);
          awHtml=`<div class="rux-aw-bar"><div class="rux-aw-bar-hd"><span>✨ 어썸 적용 — ${die.val} → 낮출 눈금 선택</span><button type="button" class="rux-act-clear" data-a="ruxCancelAw">✕</button></div>`+
            `<div class="rux-aw-vals">${vals.map(v=>`<button type="button" class="rux-aw-val${curVals.has(v)?' match-hint':''}" data-a="ruxApplyAw" data-v="${v}">${v}</button>`).join('')}</div></div>`;
        }
      }else if(aw>0){
        awHtml=`<div class="rux-aw-bar"><div class="rux-aw-bar-hd"><span>✨ 어썸 ${aw} 보유 — 트레이 위 주사위를 클릭해 눈금을 낮출 수 있어요 (아래로만)</span></div></div>`;
      }
      const {sets}=calcSets(st.dice.map(x=>x.val));
      const setSummary=sets.length?sets.map(s=>`${s.w}×${s.h}`).join(', '):'일치 세트 없음';
      ctrlHtml=`<div class="rux-ctrls"><button type="button" class="rux-btn gold" data-a="ruxCommitRoll">✔ 최종 굴림 확정 (${esc(setSummary)})</button></div>`;
    }else{
      ctrlHtml=`<div class="rux-ctrls"><button type="button" class="rux-btn pri" disabled>🎲 주사위 굴리는 중…</button></div>`;
    }
  }else{
    // Rolled & confirmed -> Visual Set Assignment!
    const sets=rec.roll?.sets||[];
    const cMap=setColorMap(sets);
    const usedBy=new Map();
    for(const a of rec.actions||[]){
      if(a.setIndex!=null&&a.setIndex>=0)usedBy.set(a.setIndex,a.label);
    }
    if(RUX.selSet>=sets.length)RUX.selSet=sets.length?0:-1;

    const setsHtml=sets.length
      ?sets.map((s,i)=>{
        const col=cMap.get(s.naturalH??s.h)||SET_COLORS[i%SET_COLORS.length];
        const used=usedBy.has(i);
        return `<button type="button" class="rux-set-card${RUX.selSet===i?' sel':''}${used?' used':''}" style="--set-col:${col}" data-a="ruxSelSet" data-i="${i}">`+
          `<b>${s.w}×${s.h}</b><small>${used?esc(usedBy.get(i)):'미배정'}</small></button>`;
      }).join('')
      :`<div style="font-size:11.5px;color:#94a3b8">일치 세트가 없어요.</div>`;

    const actsHtml=(rec.actions||[]).map((a,i)=>{
      const si=a.setIndex;
      const hasSet=si!=null&&si>=0&&sets[si];
      const s=hasSet?sets[si]:null;
      const col=s?(cMap.get(s.naturalH??s.h)||'#38bdf8'):'';
      const tName=a.target?(plBtFind(a.target,M)?.name||a.target):'대상 없음';
      const readyDrop=RUX.selSet>=0&&si!==RUX.selSet;
      return `<div class="rux-act-row${readyDrop?' ready-drop':''}" data-a="ruxAssignAct" data-action="${esc(a.id)}" title="선택한 세트를 이 행동에 배정">`+
        `<div><b>${i+1}. ${esc(a.label)}</b><small>→ ${esc(tName)}</small></div>`+
        `<div style="display:flex;align-items:center;gap:4px">`+
          `<span class="rux-act-badge${hasSet?' assigned':''}" ${col?`style="--set-col:${col}"`:''}>${hasSet?`${s.w}×${s.h}`:'미배정'}</span>`+
          (hasSet?`<button type="button" class="rux-act-clear" data-a="ruxUnassignAct" data-action="${esc(a.id)}" title="배정 해제">✕</button>`:'')+
        `</div></div>`;
    }).join('');

    assignHtml=`<div class="rux-sec-hd"><span>1. 배정할 세트 선택</span><small>${sets.length}개 세트</small></div>`+
      `<div class="rux-sets">${setsHtml}</div>`+
      `<div class="rux-sec-hd"><span>2. 행동 클릭으로 세트 배정</span><small>행동바에 즉시 반영</small></div>`+
      `<div class="rux-acts">${actsHtml}</div>`;
  }

  // Update tray DOM while keeping .rux-arena element intact if same actor
  if(!arena||prevActor!==actor){
    tray.dataset.actor=actor;
    tray.innerHTML=`<div class="rux-hd"><div><div class="rux-hd-who">${esc(nm)} · 굴림</div><div class="rux-hd-sub">${esc(poolDesc)}</div></div><div class="rux-hd-r"><span class="rux-aw-pill">✨ 어썸 ${aw}</span><button type="button" class="rux-fold-btn" data-a="ruxToggleTray" title="트레이 접기">◀ 접기</button></div></div>`+
      gmTabs+`<div class="rux-arena"></div><div class="rux-dyn"></div>`;
    arena=tray.querySelector('.rux-arena');
  }else{
    tray.querySelector('.rux-hd-who').textContent=`${nm} · 굴림`;
    tray.querySelector('.rux-hd-sub').textContent=poolDesc;
    tray.querySelector('.rux-aw-pill').textContent=`✨ 어썸 ${aw}`;
    const tabsEl=tray.querySelector('.rux-gm-tabs');
    if(tabsEl&&gmTabs)tabsEl.outerHTML=gmTabs;
  }
  tray.dataset.rolled=String(rolled);
  const dyn=tray.querySelector('.rux-dyn');
  if(dyn)dyn.innerHTML=awHtml+ctrlHtml+assignHtml;

  // Populate / animate dice inside the flat translucent arena!
  if(!rolled&&!st){
    arena.innerHTML=`<div class="rux-arena-empty"><div>🎲 <b>${pb.total}d</b> 주사위 준비 완료</div><div style="opacity:.75;font-size:11px">아래 버튼을 누르면 트레이에 주사위가 굴러가며 오름차순으로 정렬돼요.</div></div>`;
  }else if(!rolled&&st){
    arena.querySelector('.rux-arena-empty')?.remove();
    renderArenaDice(arena,st.dice,aw,st.awSel,st.phase==='sorted');
  }else if(rolled){
    arena.querySelector('.rux-arena-empty')?.remove();
    const vals=rec.roll?.dice||[];
    if(vals.length){
      const diceObjs=vals.map((v,i)=>({id:i,val:v,phase:'sorted',awMod:false}));
      renderArenaDice(arena,diceObjs,0,-1,false);
    }else{
      arena.innerHTML=`<div class="rux-arena-empty"><div>✔ 굴림 없는 행동으로 확정됨</div></div>`;
    }
  }
}

/* Actions */
A.ruxToggleTray=()=>{
  RUX.folded=!RUX.folded;
  paintRollTray(true);
};
A.ruxPickActor=e=>{
  const id=String(e?.dataset?.id||'');if(!id)return;
  RUX.gmActor=id;RUX.selSet=-1;RUX.folded=false;
  paintRollTray(true);
};
A.ruxRollNow=()=>{const a=activeRollActor();if(a)triggerRoll(a);};
A.ruxPickDie=e=>{
  const a=activeRollActor(),st=getStash(a);if(!st||st.phase!=='sorted')return;
  const did=Number(e?.dataset?.did);
  st.awSel=st.awSel===did?-1:did;
  paintRollTray(true);
};
A.ruxCancelAw=()=>{const a=activeRollActor(),st=getStash(a);if(st){st.awSel=-1;paintRollTray(true);}};
A.ruxApplyAw=e=>{const a=activeRollActor(),v=Number(e?.dataset?.v);if(a&&v)void applyAwesomeToDie(a,v);};
A.ruxCommitRoll=()=>{const a=activeRollActor();if(a)void commitRoll(a);};
A.ruxSelSet=e=>{
  const i=Number(e?.dataset?.i);
  RUX.selSet=RUX.selSet===i?-1:i;
  paintRollTray(true);
};
A.ruxAssignAct=async e=>{
  const a=activeRollActor(),actId=String(e?.dataset?.action||'');
  if(!a||!actId||RUX.selSet<0)return;
  await B()?.assign?.({dataset:{id:a,action:actId,slot:'0'},value:String(RUX.selSet)});
  paintRollTray(true);
  paintLooseDiceUnderTokens();
  // Auto-fold tray smoothly once all sets/actions for this actor are assigned (for players)
  const d=oreData(),fk=`${d?.epoch}:${d?.round}:${a}`;
  if(!plIsGM()&&isActorAssignDone(a)&&RUX.autoFoldKey!==fk){
    RUX.autoFoldKey=fk;
    setTimeout(()=>{if(inRoll()&&isActorAssignDone(a)){RUX.folded=true;paintRollTray(true);}},460);
  }
};
A.ruxUnassignAct=async e=>{
  const a=activeRollActor(),actId=String(e?.dataset?.action||'');
  if(!a||!actId)return;
  await B()?.assign?.({dataset:{id:a,action:actId,slot:'0'},value:''});
  paintRollTray(true);
  paintLooseDiceUnderTokens();
};

/* Hook battle repaints & token ribbon relayout so tray and loose dice stay glued */
if(typeof plBattlePaint==='function'){
  const origPaint=plBattlePaint;
  plBattlePaint=function(){
    const r=origPaint.apply(this,arguments);
    try{paintRollTray(false)}catch(e){console.warn('vp-rux',e)}
    return r;
  };
}
const origLayoutRib=window.__VP_layoutTokenRibbons;
if(typeof origLayoutRib==='function'){
  window.__VP_layoutTokenRibbons=function(){
    const r=origLayoutRib.apply(this,arguments);
    try{paintLooseDiceUnderTokens()}catch(_){}
    return r;
  };
}
addEventListener('resize',()=>paintLooseDiceUnderTokens());

/* Route any legacy plPlayDice broadcast during Roll/Resolve through our clean non-blocking ribbon banner */
if(typeof window.plPlayDice==='function'){
  const origPlayDice=window.plPlayDice;
  window.plPlayDice=function(pkt){
    if(inPostDeclare()&&pkt&&Array.isArray(pkt.dice)){
      showRollBanner(pkt.who||'전투원',pkt.label||'굴림',pkt.dice,pkt.matches||[]);
      return;
    }
    return origPlayDice.apply(this,arguments);
  };
}

window.__VP_rux=RUX;
})();

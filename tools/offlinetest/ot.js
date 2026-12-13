/* VELVET Offline Combat Test Harness
   Provides an in-memory Firebase Realtime Database shim (FB.ref) populated with real
   PCs (S.chars), Shadows (gm.shadows), tokens (play/tok), scan states (play/scan),
   and starts a genuine ORE combat round so players/GMs can test Declare UX locally
   without needing any external server or Firebase project.
   Trigger: URL ?offlineTest=1 or clicking the floating "🧪 오프라인 전투 테스트" button. */
(()=>{
const clone=v=>v===undefined?null:JSON.parse(JSON.stringify(v));

/* ---------- 1. In-Memory Firebase RTDB Ref Shim ---------- */
function createMemDB(){
  const root={};
  const listeners=[]; // {path, ev, fn}

  function normPath(p){return String(p||'').replace(/^\/+|\/+$/g,'')}
  function parts(p){const n=normPath(p);return n?n.split('/'):[]}
  function getAt(p){
    let cur=root;
    for(const k of parts(p)){
      if(cur==null||typeof cur!=='object')return null;
      cur=cur[k];
    }
    return cur===undefined?null:clone(cur);
  }
  function setAt(p,val){
    const ps=parts(p);
    if(!ps.length){
      for(const k of Object.keys(root))delete root[k];
      if(val&&typeof val==='object')Object.assign(root,clone(val));
      return;
    }
    let cur=root;
    for(let i=0;i<ps.length-1;i++){
      const k=ps[i];
      if(!cur[k]||typeof cur[k]!=='object')cur[k]={};
      cur=cur[k];
    }
    const last=ps[ps.length-1];
    if(val===null||val===undefined)delete cur[last];
    else cur[last]=clone(val);
  }
  function snap(p){
    const val=getAt(p),ps=parts(p);
    return {
      key:ps[ps.length-1]||null,
      val:()=>val,
      exists:()=>val!==null&&val!==undefined
    };
  }
  function capturePrev(){
    const map=new Map();
    for(const L of listeners)if(L.ev!=='value'&&!map.has(L.path))map.set(L.path,getAt(L.path));
    return map;
  }
  function notifyAll(p,prevByPath){
    const cp=normPath(p);
    for(const L of [...listeners]){
      const lp=L.path;
      if(L.ev==='value'){
        if(!lp||!cp||lp===cp||cp.startsWith(lp+'/')||lp.startsWith(cp+'/')){
          try{L.fn(snap(lp))}catch(e){console.warn('memDB listener',lp,e)}
        }
      }else if(L.ev==='child_added'||L.ev==='child_changed'||L.ev==='child_removed'){
        if(!cp||cp===lp||cp.startsWith(lp+'/')){
          const prevObj=prevByPath.get(lp);
          const curObj=getAt(lp);
          const curKeys=curObj&&typeof curObj==='object'?Object.keys(curObj):[];
          const prevKeys=prevObj&&typeof prevObj==='object'?Object.keys(prevObj):[];
          if(L.ev==='child_added'){
            for(const k of curKeys)if(!prevKeys.includes(k))try{L.fn(snap(lp?lp+'/'+k:k))}catch(e){console.warn('memDB child_added',e)}
          }else if(L.ev==='child_changed'){
            for(const k of curKeys)if(prevKeys.includes(k)&&JSON.stringify(curObj[k])!==JSON.stringify(prevObj[k]))try{L.fn(snap(lp?lp+'/'+k:k))}catch(e){console.warn('memDB child_changed',e)}
          }else if(L.ev==='child_removed'){
            for(const k of prevKeys)if(!curKeys.includes(k))try{L.fn({key:k,val:()=>prevObj[k],exists:()=>false})}catch(e){console.warn('memDB child_removed',e)}
          }
        }
      }
    }
  }
  let pushSeq=1;
  function makeRef(path){
    const p=normPath(path);
    const ref={
      key:parts(p).slice(-1)[0]||null,
      child:sub=>makeRef(p?p+'/'+normPath(sub):normPath(sub)),
      once:(ev,cb)=>{
        const s=snap(p);
        if(typeof cb==='function')queueMicrotask(()=>cb(s));
        return Promise.resolve(s);
      },
      on:(ev,fn)=>{
        listeners.push({path:p,ev,fn});
        if(ev==='value')queueMicrotask(()=>{try{fn(snap(p))}catch(e){console.warn('memDB init',p,e)}});
        else if(ev==='child_added')queueMicrotask(()=>{
          const obj=getAt(p);
          if(obj&&typeof obj==='object')for(const k of Object.keys(obj)){try{fn(snap(p?p+'/'+k:k))}catch(e){console.warn('memDB init child',p,k,e)}}
        });
        return fn;
      },
      off:(ev,fn)=>{
        for(let i=listeners.length-1;i>=0;i--){
          const L=listeners[i];
          if(L.path===p&&(!ev||L.ev===ev)&&(!fn||L.fn===fn))listeners.splice(i,1);
        }
      },
      set:val=>{const prev=capturePrev(p);setAt(p,val);notifyAll(p,prev);return Promise.resolve()},
      update:obj=>{
        if(obj&&typeof obj==='object'){
          const prev=capturePrev(p);
          for(const [k,v] of Object.entries(obj))setAt(p?p+'/'+normPath(k):normPath(k),v);
          notifyAll(p,prev);
        }
        return Promise.resolve();
      },
      remove:()=>{const prev=capturePrev(p);setAt(p,null);notifyAll(p,prev);return Promise.resolve()},
      push:val=>{
        const id='mem_'+(Date.now().toString(36))+'_'+(pushSeq++);
        const childRef=makeRef(p?p+'/'+id:id);
        const prom=val!==undefined?childRef.set(val).then(()=>childRef):Promise.resolve(childRef);
        childRef.then=(ok,no)=>prom.then(ok,no);
        childRef.catch=no=>prom.catch(no);
        childRef.finally=fn=>prom.finally(fn);
        return childRef;
      },
      transaction:(fn,onComplete)=>{
        const cur=getAt(p);
        const next=fn(cur);
        if(next===undefined){
          const res={committed:false,snapshot:snap(p)};
          if(typeof onComplete==='function')queueMicrotask(()=>onComplete(null,false,res.snapshot));
          return Promise.resolve(res);
        }
        const prev=capturePrev(p);
        setAt(p,next);
        notifyAll(p,prev);
        const s=snap(p);
        const res={committed:true,snapshot:s};
        if(typeof onComplete==='function')queueMicrotask(()=>onComplete(null,true,s));
        return Promise.resolve(res);
      },
      orderByChild:()=>ref,
      orderByKey:()=>ref,
      orderByValue:()=>ref,
      orderByPriority:()=>ref,
      limitToLast:()=>ref,
      limitToFirst:()=>ref,
      equalTo:()=>ref,
      startAt:()=>ref,
      endAt:()=>ref,
      startAfter:()=>ref,
      endBefore:()=>ref,
      onDisconnect:()=>({remove:()=>Promise.resolve(),set:()=>Promise.resolve(),cancel:()=>Promise.resolve()})
    };
    ref.ref=ref;
    return ref;
  }
  return {root,ref:makeRef('velvet/rooms/offline-test'),makeRef};
}

/* ---------- 2. Real-Schema Sample PCs & Shadows ---------- */
function buildSamplePCs(room){
  // PC 1: 마코토 (오르페우스) — 지식 3(쇼크 1 → 유효 2) + 지략 2 = 선언 순서 4
  const c1=blankChar();
  c1.id='ot_makoto';c1.room=room;c1.owner='test_player';c1.ownerName='Ryang_D';
  c1.info={...c1.info,name:'마코토',arcana:'광대',player:'Ryang_D',concept:'SEES 리더',creation:false};
  c1.stats={끈기:2,배짱:3,재주:3,지식:3,전달력:2};
  c1.statDmg={끈기:{s:0,x:0},배짱:{s:0,x:0},재주:{s:0,x:0},지식:{s:1,x:0},전달력:{s:0,x:0}};
  c1.skills={...c1.skills,지략:2,격투:2,조준:1,관찰:2,체육:1,막기:1,반사신경:2};
  const p1=blankPersona(3);
  p1.id='ot_p_orpheus';p1.name='오르페우스';p1.arcana='광대';p1.fav='음악 감상';
  p1.aff={화염:'res',전격:'weak',주원:'weak'};p1.awesome=1;
  p1.buffs={타룬다:2};p1.ailment='독';p1.ailRounds=2;
  p1.parts=[
    {...mkPart('하프의 팔',3),id:'ot_m_p1',diceAdj:7,traits:[
      {id:'ot_m_t1',type:'공격',name:'아기',elem:'화염',ex:{위력:1,유연성:2}},
      {id:'ot_m_t2',type:'유용',name:'타루카쟈',elem:'',ex:{'효과 강화':1,'항상 성공':1}},
      {id:'ot_m_t7',type:'유용',name:'제어(화염)',elem:'화염',ex:{'효과 강화':1}}
    ]},
    {...mkPart('강철 몸통',3),id:'ot_m_p2',diceAdj:7,traits:[
      {id:'ot_m_t3',type:'방어',name:'가드',elem:'',ex:{'효과 강화':2,'반격 피해':2}},
      {id:'ot_m_t4',type:'공격',name:'돌격',elem:'물리',ex:{}},
      {id:'ot_m_t8',type:'유용',name:'강화 해제',elem:'',ex:{범위:1}}
    ]},
    {...mkPart('불꽃 망토',2),id:'ot_m_p3',diceAdj:8,traits:[
      {id:'ot_m_t5',type:'공격',name:'마하라기',elem:'화염',ex:{범위:2}},
      {id:'ot_m_t9',type:'유용',name:'라쿤다',elem:'',ex:{}}
    ]},
    {...mkPart('가면',2),id:'ot_m_p4',diceAdj:8,traits:[
      {id:'ot_m_t6',type:'치유',name:'디아',elem:'',ex:{치유:2,'효과 강화':1}},
      {id:'ot_m_t10',type:'유용',name:'분석',elem:'',ex:{}}
    ]}
  ];
  c1.personas=[p1];c1.ap=0;

  // PC 2: 유카리 (이오) — 지식 2 + 지략 2 = 선언 순서 4 (마코토와 구사자 간 동점!)
  const c2=blankChar();
  c2.id='ot_yukari';c2.room=room;c2.owner='test_ally';c2.ownerName='유카리(아군)';
  c2.info={...c2.info,name:'유카리',arcana:'연인',player:'아군 PC',concept:'궁도부 힐러',creation:false};
  c2.stats={끈기:2,배짱:2,재주:3,지식:2,전달력:3};
  c2.statDmg={끈기:{s:0,x:0},배짱:{s:0,x:0},재주:{s:0,x:0},지식:{s:0,x:0},전달력:{s:0,x:0}};
  c2.skills={...c2.skills,지략:2,조준:3,매혹:2,관찰:1,반사신경:2};
  const p2=blankPersona(3);
  p2.id='ot_p_io';p2.name='이오';p2.arcana='연인';p2.fav='궁도';
  p2.aff={질풍:'res',전격:'weak'};p2.awesome=1;
  p2.parts=[
    {...mkPart('바람의 활',3),id:'ot_y_p1',diceAdj:7,pex:{'반격 피해':2},traits:[
      {id:'ot_y_t1',type:'공격',name:'갈',elem:'질풍',ex:{고속:1}},
      {id:'ot_y_t5',type:'유용',name:'제어(질풍)',elem:'질풍',ex:{}}
    ]},
    {...mkPart('날개',3),id:'ot_y_p2',diceAdj:7,pex:{'반격 피해':2},traits:[
      {id:'ot_y_t2',type:'방어',name:'바람 장막',elem:'',ex:{}},
      {id:'ot_y_t6',type:'유용',name:'상태이상 치료',elem:'',ex:{범위:1}}
    ]},
    {...mkPart('빛의 고리',2),id:'ot_y_p3',diceAdj:8,traits:[
      {id:'ot_y_t3',type:'치유',name:'메디아',elem:'',ex:{치유:3,범위:1}},
      {id:'ot_y_t7',type:'유용',name:'정화',elem:'',ex:{범위:1}}
    ]},
    {...mkPart('이오의 왕관',2),id:'ot_y_p4',diceAdj:8,traits:[
      {id:'ot_y_t4',type:'유용',name:'스쿠카쟈',elem:'',ex:{'항상 성공':1}}
    ]}
  ];
  c2.personas=[p2];c2.ap=0;

  return [c1,c2];
}

function buildSampleShadows(){
  return [
    {
      id:'ot_sh_frost',name:'잭 프로스트',arcana:'마법사',ap:9,greater:false,awesome:0,
      weak:'화염',res:'빙결',fav:'농담',down:false,ailment:'',buffs:{라쿠카쟈:2},
      extra:'기믹: 얼음 방벽 — 빙결 공격 성공 시 다음 피격 −1',
      parts:[
        {lo:1,hi:5,name:'얼음 몸통',dice:7,hp:5,dmg:1,over:0,q:'공격(빙결, 위력 x2, 고속 x1), 공격(화염, 고속 x1), 방어',brains:null},
        {lo:6,hi:10,name:'개구쟁이 얼굴',dice:6,hp:5,dmg:0,over:0,q:'유용: 라쿠카쟈',brains:5}
      ]
    },
    {
      id:'ot_sh_pixie',name:'픽시',arcana:'연인',ap:6,greater:false,awesome:0,
      weak:'주원',res:'전격',fav:'장난',down:false,ailment:'',buffs:{},
      parts:[
        {lo:1,hi:5,name:'요정의 날개',dice:6,hp:4,dmg:0,over:0,q:'공격(전격), 치유 x2',brains:5},
        {lo:6,hi:10,name:'작은 몸',dice:6,hp:4,dmg:0,over:0,q:'방어, 유용: 스쿠카쟈',brains:null}
      ]
    },
    {
      id:'ot_sh_slime',name:'슬라임',arcana:'전차',ap:4,greater:false,awesome:0,
      weak:'화염, 빙결',res:'물리',fav:'습기',down:true,ailment:'화상',buffs:{타룬다:1},
      parts:[
        {lo:1,hi:6,name:'점액 몸체',dice:6,hp:6,dmg:2,over:0,q:'공격(물리, 위력 x1), 방어',brains:null},
        {lo:7,hi:10,name:'핵',dice:6,hp:3,dmg:0,over:0,q:'상태이상: 독 x2',brains:6}
      ]
    }
  ];
}

/* ---------- 3. Launch Offline Test Session ---------- */
const OT={active:false,db:null,role:'player',room:'offline-test'};

function ensureToolbar(){
  let bar=document.getElementById('vpOtBar');
  if(!bar){
    bar=document.createElement('div');
    bar.id='vpOtBar';
    bar.style.cssText='position:fixed;top:6px;left:50%;translate:-50% 0;z-index:9998;display:flex;align-items:center;gap:5px;padding:4px 10px;background:rgba(12,13,18,.92);border:1.5px solid #ffd400;box-shadow:3px 3px 0 rgba(0,0,0,.7);color:#fff;font:700 11.5px/1.2 sans-serif;';
    document.body.appendChild(bar);
  }
  const btnStyle=on=>on
    ?'border:1.5px solid #fff;background:#ffd400;color:#0a0b10;padding:3px 8px;cursor:pointer;font:900 11px sans-serif'
    :'border:1px solid rgba(255,255,255,.45);background:#1e293b;color:#e2e8f0;padding:3px 8px;cursor:pointer;font:700 11px sans-serif';
  const cur=OT.role==='gm'?'gm':(OT.pcId||'ot_makoto');
  bar.innerHTML=`<span style="color:#ffd400">🧪 오프라인 테스트</span>`+
    `<button type="button" data-ot-who="ot_makoto" style="${btnStyle(cur==='ot_makoto')}">🎮 마코토</button>`+
    `<button type="button" data-ot-who="ot_yukari" style="${btnStyle(cur==='ot_yukari')}">🎮 유카리</button>`+
    `<button type="button" data-ot-who="gm" style="${btnStyle(cur==='gm')}">👑 GM</button>`+
    `<button type="button" id="otRollResetBtn" style="border:1px solid #38bdf8;background:#0c4a6e;color:#fff;padding:3px 8px;cursor:pointer;font:700 11px sans-serif">🎲 굴림부터</button>`+
    `<button type="button" id="otResetBtn" style="border:1px solid #ff4d5e;background:#7f1d1d;color:#fff;padding:3px 8px;cursor:pointer;font:700 11px sans-serif">↻ 선언부터</button>`;
  bar.querySelectorAll('[data-ot-who]').forEach(b=>{b.onclick=()=>void switchView(b.dataset.otWho)});
  bar.querySelector('#otRollResetBtn').onclick=()=>void restartRound(true);
  bar.querySelector('#otResetBtn').onclick=()=>void restartRound(false);
}

async function startOfflineTest(){
  const room=OT.room;
  OT.active=true;
  OT.role='player';

  // Close VT title/intro/login overlay cleanly
  try{window.VT?.close?.(true)}catch(_){}
  document.querySelectorAll('.vt-root,#vt,#vtGate,#titleGate,.vt-gate,.modal-bg.on').forEach(el=>{
    el.classList.remove('on');if(el.matches('.vt-root,#vt,#vtGate,.vt-gate')){el.hidden=true;el.style.display='none'}
  });
  document.body.classList.remove('vt-title-on','vt-back');
  document.documentElement.classList.remove('vt-boot');
  try{sessionStorage.setItem('vt.in','1')}catch(_){}

  S.settings.userId='test_player';
  S.settings.room=room;
  if(typeof S.tab==='string')S.tab='play';
  try{localStorage.setItem('vp.dial','1')}catch(_){}

  const mem=createMemDB();
  OT.db=mem;
  const pcs=buildSamplePCs(room);
  OT.pcs=pcs;
  OT.pcId=pcs[0].id;
  const shadows=buildSampleShadows();

  // Populate real S.chars (own PC only) & clear stale test entries
  for(const k of Object.keys(S.chars||{}))if(S.chars[k]?.room===room)delete S.chars[k];
  for(const k of Object.keys(S.remote||{}))if(S.remote[k]?.room===room)delete S.remote[k];
  S.chars[pcs[0].id]=pcs[0];
  S.remote=S.remote||{};
  S.remote[pcs[1].id]=pcs[1];
  S.cur=pcs[0].id;
  S.picker=false;
  S.gm={...(S.gm||{}),by:'offline_gm',round:1,shadows};

  // Deduplicate plBtModel allies/order by id (plParty is const so we wrap mutable plBtModel)
  if(typeof plBtModel==='function'&&!plBtModel._otDedup){
    const origModel=plBtModel;
    plBtModel=function(){
      const m=origModel.apply(this,arguments);
      if(!m)return m;
      const dedup=arr=>{const seen=new Set();return (arr||[]).filter(x=>{if(!x||seen.has(x.id))return false;seen.add(x.id);return true;})};
      m.allies=dedup(m.allies);
      m.foes=dedup(m.foes);
      m.order=dedup(m.order);
      return m;
    };
    plBtModel._otDedup=true;
  }

  // Seed in-memory Firebase RTDB with the exact same paths used in live rooms
  const ref=mem.ref;
  await ref.child('gm').set({by:'offline_gm',round:1,shadows});
  await ref.child('play/gm').set('offline_gm');
  for(const c of pcs){
    await ref.child('chars/'+c.id).set(c);
    await mem.makeRef('velvet/users/'+c.owner+'/chars/'+c.id).set(c);
  }
  await ref.child('play/tok').set({
    c_ot_makoto:{on:true,x:.32,y:.84,sz:1,view:'circle'},
    c_ot_yukari:{on:true,x:.62,y:.86,sz:1,view:'circle'},
    s_ot_sh_frost:{on:true,x:.25,y:.56,sz:1.05,view:'circle'},
    s_ot_sh_pixie:{on:true,x:.52,y:.52,sz:1,view:'circle'},
    s_ot_sh_slime:{on:true,x:.76,y:.58,sz:1,view:'circle'}
  });
  // Reveal 잭 프로스트 fully (HP + affinities), 슬라임 partially (화염 only), 픽시 hidden
  await ref.child('play/scan').set({
    ot_sh_frost:{all:true,el:{화염:true,빙결:true,물리:true,전격:true,질풍:true}},
    ot_sh_slime:{all:false,el:{화염:true}}
  });
  await ref.child('play/combat').set({active:true,epoch:String(Date.now()),round:1});
  await ref.child('play/map').set({combat:true,name:'타르타로스 테스트 층'});
  await ref.child('play/screen').set('battle');

  // Attach mock FB.ref & FB.db and run real bindings!
  FB.db={ref:p=>mem.makeRef(p||'velvet/rooms/'+room)};
  FB.ref=ref;
  FB.status='on';
  FB.msg='오프라인 테스트 DB';
  PL.gmId='offline_gm';
  PL.gmBoard={by:'offline_gm',round:1,shadows};
  PL.map={...(PL.map||{}),combat:true,name:'타르타로스 테스트 층'};
  PL.tab='battle';

  if(typeof render==='function')render();
  if(typeof plBind==='function')plBind();
  window.__VPImpactV3?.bind?.();
  window.__VP_oreBridge?.bind?.();
  installOfflineImpactHook(ref);

  // Switch to battle tab and render
  PL.tab='battle';
  if(typeof PL.dirty?.add==='function')PL.dirty.add('all');
  if(typeof plPaint==='function')plPaint();

  // Wait a tick for memDB initial 'value'/'child_added' callbacks, start ORE round & seed straight into Roll phase!
  setTimeout(async()=>{
    await ref.child('play/gm').set('test_player');
    PL.gmId='test_player';
    if(typeof A?.oreBegin==='function'){
      await A.oreBegin();
    }
    setTimeout(async()=>{
      await seedRollPhasePreset(ref);
      await ref.child('play/gm').set('offline_gm');
      PL.gmId='offline_gm';
      OT.role='player';
      S.cur='ot_makoto';
      if(typeof plDirty==='function')plDirty('battle');
      if(typeof plPaint==='function')plPaint();
      ensureToolbar();
      toast?.('🎲 굴림 단계 프리셋 준비 완료! 마코토·유카리(방어+공격) vs 섀도 3체 바로 굴려보세요.');
    },260);
  },220);
}

function syncOtPcsFromState(){
  const pcs=OT.pcs||[];
  for(let i=0;i<pcs.length;i++){
    const id=pcs[i]?.id;
    if(!id)continue;
    const latest=S.chars?.[id]||S.remote?.[id];
    if(latest)pcs[i]=latest;
  }
}

let otImpactChain=Promise.resolve();
function installOfflineImpactHook(ref){
  const imp=window.__VPImpactV3;
  if(!imp||typeof imp.applyOne!=='function')return;
  if(!imp._otOrigApplyOne){
    const origApplyOne=imp.applyOne.bind(imp);
    imp._otOrigApplyOne=origApplyOne;
    imp.applyOne=function(key,e){
      if(!OT.active||!e||e.result)return origApplyOne(key,e);
      const rawTgt=String(e.target||'').replace(/^v5:/,'');
      if(!rawTgt.startsWith('c_')){
        otImpactChain=otImpactChain.catch(()=>{}).then(()=>origApplyOne(key,e));
        return otImpactChain;
      }
      const cid=rawTgt.slice(2);
      const run=async()=>{
        syncOtPcsFromState();
        const pc=S.chars?.[cid]||S.remote?.[cid]||(OT.pcs||[]).find(c=>c.id===cid);
        if(!pc||!pc.owner)return origApplyOne(key,e);
        if(S.chars?.[cid]?.owner===S.settings.userId){
          return origApplyOne(key,e);
        }
        const prevUser=S.settings.userId;
        const hadInChars=Object.prototype.hasOwnProperty.call(S.chars||{},cid);
        const prevChar=S.chars?.[cid];
        try{
          S.settings.userId=pc.owner;
          S.chars[cid]=pc;
          return await origApplyOne(key,e);
        }finally{
          const updated=S.chars?.[cid];
          if(updated){
            const idx=(OT.pcs||[]).findIndex(c=>c.id===cid);
            if(idx>=0)OT.pcs[idx]=updated;
            if(!hadInChars){
              delete S.chars[cid];
              S.remote=S.remote||{};
              S.remote[cid]=updated;
            }
          }else if(!hadInChars){
            delete S.chars[cid];
          }else{
            S.chars[cid]=prevChar;
          }
          S.settings.userId=prevUser;
        }
      };
      otImpactChain=otImpactChain.catch(()=>{}).then(run);
      return otImpactChain;
    };
  }
  if(ref&&!ref._otImpactBound){
    ref._otImpactBound=true;
    ref.child('play/combatImpacts').on('child_added',snap=>{
      const ev=snap?.val?.();
      if(OT.active&&ev&&!ev.result)void window.__VPImpactV3?.applyOne?.(snap.key,ev);
    });
  }
}

async function switchView(who){
  if(!OT.active)return;
  syncOtPcsFromState();
  const pcs=OT.pcs||[];
  const room=OT.room;
  if(who==='gm'){
    OT.role='gm';
    S.settings.userId='test_player';
    for(const k of Object.keys(S.chars||{}))if(S.chars[k]?.room===room)delete S.chars[k];
    for(const k of Object.keys(S.remote||{}))if(S.remote[k]?.room===room)delete S.remote[k];
    S.remote=S.remote||{};
    for(const c of pcs){
      if(c.owner==='test_player')S.chars[c.id]=c;
      else S.remote[c.id]=c;
    }
    if(pcs[0])S.cur=pcs[0].id;
    await OT.db?.ref?.child('play/gm').set('test_player');
    PL.gmId='test_player';
    toast?.('👑 GM 시점으로 전환 (섀도 조작 · 동점 순서 조정 가능)');
  }else{
    const targetPc=pcs.find(c=>c.id===who)||pcs[0];
    if(!targetPc)return;
    OT.role='player';
    OT.pcId=targetPc.id;
    S.settings.userId=targetPc.owner;
    for(const k of Object.keys(S.chars||{}))if(S.chars[k]?.room===room)delete S.chars[k];
    for(const k of Object.keys(S.remote||{}))if(S.remote[k]?.room===room)delete S.remote[k];
    S.remote=S.remote||{};
    for(const c of pcs){
      if(c.id===targetPc.id)S.chars[c.id]=c;
      else S.remote[c.id]=c;
    }
    S.cur=targetPc.id;
    await OT.db?.ref?.child('play/gm').set('offline_gm');
    PL.gmId='offline_gm';
    PL.sel='';
    window.__VP_oreBridge?.setFocus?.('');
    toast?.(`🎮 ${targetPc.info?.name||targetPc.id} 시점으로 전환했어요`);
  }
  if(typeof plDirty==='function')plDirty('all');
  if(typeof plPaint==='function')plPaint();
  ensureToolbar();
}

async function seedRollPhasePreset(ref){
  const nowTs=Date.now();
  const actors={
    c_ot_makoto:{
      id:'c_ot_makoto',name:'마코토',declaredAt:nowTs,rolled:false,
      actions:[
        {id:'ot_a_m1',actor:'c_ot_makoto',key:'useful:0:2',type:'useful',label:'제어(화염)',target:'c_ot_makoto',partIndex:0,traitIndex:2,personaId:'ot_p_orpheus',partId:'ot_m_p1',traitId:'ot_m_t7'},
        {id:'ot_a_m2',actor:'c_ot_makoto',key:'attack:0:0',type:'attack',label:'아기',target:'s_ot_sh_frost',partIndex:0,traitIndex:0,personaId:'ot_p_orpheus',partId:'ot_m_p1',traitId:'ot_m_t1'},
        {id:'ot_a_m3',actor:'c_ot_makoto',key:'useful:1:2',type:'useful',label:'강화 해제',target:'s_ot_sh_frost',partIndex:1,traitIndex:2,personaId:'ot_p_orpheus',partId:'ot_m_p2',traitId:'ot_m_t8'}
      ]
    },
    c_ot_yukari:{
      id:'c_ot_yukari',name:'유카리',declaredAt:nowTs+1,rolled:false,
      actions:[
        {id:'ot_a_y1',actor:'c_ot_yukari',key:'useful:2:1',type:'useful',label:'정화',target:'c_ot_makoto',partIndex:2,traitIndex:1,personaId:'ot_p_io',partId:'ot_y_p3',traitId:'ot_y_t7'},
        {id:'ot_a_y2',actor:'c_ot_yukari',key:'useful:1:1',type:'useful',label:'상태이상 치료',target:'c_ot_makoto',partIndex:1,traitIndex:1,personaId:'ot_p_io',partId:'ot_y_p2',traitId:'ot_y_t6'},
        {id:'ot_a_y3',actor:'c_ot_yukari',key:'useful:3:0',type:'useful',label:'스쿠카쟈',target:'c_ot_yukari',partIndex:3,traitIndex:0,personaId:'ot_p_io',partId:'ot_y_p4',traitId:'ot_y_t4'}
      ]
    },
    s_ot_sh_frost:{
      id:'s_ot_sh_frost',name:'잭 프로스트',declaredAt:nowTs+2,rolled:false,
      actions:[
        {id:'ot_a_f1',actor:'s_ot_sh_frost',key:'sh:attack:0:0',type:'attack',label:'빙결 공격',target:'c_ot_makoto',partIndex:0,traitIndex:0}
      ]
    },
    s_ot_sh_pixie:{
      id:'s_ot_sh_pixie',name:'픽시',declaredAt:nowTs+3,rolled:false,
      actions:[
        {id:'ot_a_p1',actor:'s_ot_sh_pixie',key:'sh:attack:0:0',type:'attack',label:'전격 공격',target:'c_ot_yukari',partIndex:0,traitIndex:0}
      ]
    },
    s_ot_sh_slime:{
      id:'s_ot_sh_slime',name:'슬라임',declaredAt:nowTs+4,rolled:false,
      actions:[
        {id:'ot_a_s1',actor:'s_ot_sh_slime',key:'sh:attack:0:0',type:'attack',label:'물리 공격',target:'c_ot_makoto',partIndex:0,traitIndex:0}
      ]
    }
  };
  await ref.child('play/oreFlow').transaction(cur=>{
    if(!cur)return cur;
    cur.actors=actors;
    cur.phase='roll';
    cur.revision=(Number(cur.revision)||0)+1;
    return cur;
  });
}

async function restartRound(toRoll=true){
  if(!OT.active)return;
  const prevWho=OT.role==='gm'?'gm':(OT.pcId||'ot_makoto');
  S.settings.userId='test_player';
  await OT.db?.ref?.child('play/gm').set('test_player');
  PL.gmId='test_player';
  // Bump combat epoch so A.oreBegin() always initializes a brand-new Round 1 in Declare phase
  await OT.db?.ref?.child('play/combatImpacts').remove();
  await OT.db?.ref?.child('play/oreRandom').remove();
  await OT.db?.ref?.child('play/combat').set({active:true,epoch:String(Date.now())+'_'+Math.random().toString(36).slice(2,6),round:1});
  await A?.oreBegin?.();
  setTimeout(async()=>{
    if(toRoll)await seedRollPhasePreset(OT.db.ref);
    await switchView(prevWho);
    toast?.(toRoll?'🎲 굴림 단계 프리셋으로 초기화했어요':'↻ 라운드 1 선언 단계로 초기화했어요');
  },240);
}

/* ---------- 4. Floating Launch Button & URL Trigger ---------- */
function injectLauncher(){
  if(OT.active||document.getElementById('vpOtLaunch'))return;
  const b=document.createElement('button');
  b.id='vpOtLaunch';b.type='button';
  b.textContent='🧪 오프라인 전투 테스트';
  b.title='Firebase 없이 샘플 PC·섀도 토큰으로 ORE 전투를 바로 테스트합니다';
  b.style.cssText='position:fixed;right:14px;bottom:14px;z-index:99999;padding:8px 14px;border:2px solid #ffd400;background:rgba(12,13,18,.94);color:#ffd400;font:900 12.5px/1.2 sans-serif;cursor:pointer;box-shadow:4px 4px 0 rgba(0,0,0,.75);';
  b.onclick=()=>{b.remove();void startOfflineTest()};
  document.body.appendChild(b);
}

window.__VP_startOfflineTest=startOfflineTest;

function boot(){
  if(/[?&]offlineTest=1\b/.test(location.search)){
    setTimeout(()=>void startOfflineTest(),450);
  }else{
    injectLauncher();
  }
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);
else boot();
})();

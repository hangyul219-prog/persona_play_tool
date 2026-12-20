/* VELVET dice cinematic: replaces plPlayDice with a cel-shaded three.js d10 roll and a per-series (P3/P4/P5) result cut-in.
   Presentation only: the packet (dice values, matches, verdict) is decided before this runs and reaches every window the
   same way as before (play/fxEvents); the tumble is seeded from the packet id so all windows see the same throw. */
(()=>{
'use strict';
if(typeof window.plPlayDice!=='function')return;
const ART=window.__DC_ART||{};
const THREE_URL='https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js';
const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const series=()=>{const t=document.documentElement.dataset.theme;return t==='p3'||t==='p4'?t:'p5'};
// per series: loose die body, its outline, the colours matched sets take (set order), and the numeral style on the faces
//  P5 black dice with a red outline and ransom-note numerals, P4 TV-yellow dice with chunky black numerals,
//  P3 midnight-blue dice with a cyan halo and thin italic numerals
const LOOK={
  p5:{body:'#151515',line:'#e60012',setLine:'#000000',sets:['#e60012','#ffd400','#00b7ff','#b388ff','#ffffff'],face:'ransom'},
  p4:{body:'#ffd600',line:'#111111',setLine:'#111111',sets:['#ff3b1f','#1a1a1a','#00a2ff','#ff4fa0','#33d17a'],face:'tv'},
  p3:{body:'#14328f',line:'#030b2e',setLine:'#030b2e',sets:['#5ff4ff','#ffffff','#ffcc33','#ff5aa0','#9b7bff'],face:'tide',glow:'#5ff4ff'}};
const WORD={win:'SUCCESS',crit:'CRITICAL',fail:'MISS',fumble:'FUMBLE'};
const art=k=>ART[series()+'/'+k]||ART[k]||'';

// ORE has no natural 20 / natural 1: a set of width 3+ that meets the difficulty is the critical, no set at all is the fumble
function tierOf(v){
  const m=(Array.isArray(v.matches)?v.matches:[]).filter(Boolean),ok=m.filter(s=>s.ok!==false),w=s=>+s.w||+s.rawWidth||0;
  if(ok.some(s=>w(s)>=3))return'crit';
  if(ok.length||v.always||v.kind==='heal')return'win';
  return m.length||!v.dice.length?'fail':'fumble';
}

/* ---------------- sound: short synthesized hits, only when the table's sound is on ---------------- */
let AC=null;
// PL and S are top-level consts of the app script: global bindings, not window properties
const PLref=()=>{try{return PL}catch(e){return{}}};
const soundOff=()=>{try{return S.settings.playSound===false}catch(e){return false}};
function sfx(kind){
  try{
    if(soundOff())return;
    AC=AC||new (window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume();
    const t=AC.currentTime,out=AC.createGain();out.gain.value=.32;out.connect(AC.destination);
    const noise=(dur,f,q,g0,type='bandpass')=>{const b=AC.createBuffer(1,AC.sampleRate*dur|0,AC.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*(1-i/d.length)**2;
      const s=AC.createBufferSource(),fl=AC.createBiquadFilter(),g=AC.createGain();s.buffer=b;fl.type=type;fl.frequency.value=f;fl.Q.value=q;g.gain.value=g0;s.connect(fl).connect(g).connect(out);s.start(t)};
    const tone=(f0,f1,dur,type,g0,at=0)=>{const o=AC.createOscillator(),g=AC.createGain();o.type=type;o.frequency.setValueAtTime(f0,t+at);o.frequency.exponentialRampToValueAtTime(f1,t+at+dur);
      g.gain.setValueAtTime(g0,t+at);g.gain.exponentialRampToValueAtTime(.001,t+at+dur);o.connect(g).connect(out);o.start(t+at);o.stop(t+at+dur+.02)};
    if(kind==='land'){noise(.07,2400+Math.random()*1600,3,.9);tone(180,90,.06,'triangle',.25)}
    else if(kind==='whoosh')noise(.35,900,.7,.7,'lowpass');
    else if(kind==='win'){noise(.18,3000,1,.5);tone(660,660,.09,'square',.12);tone(990,990,.22,'square',.12,.08)}
    else if(kind==='crit'){noise(.6,1800,.5,1);tone(220,880,.25,'sawtooth',.16);tone(880,880,.4,'square',.1,.22);tone(1320,1320,.45,'square',.08,.3)}
    else if(kind==='fail'){tone(330,150,.45,'triangle',.25)}
    else if(kind==='fumble'){tone(110,40,.55,'sine',.7);noise(.5,5200,1.5,.6,'highpass')}
  }catch(e){}
}

/* ---------------- three.js: cel-shaded d10 (toon ramp + inverted-hull outline) ---------------- */
const G={T:null,ld:null,R:null,scene:null,cam:null,geo:null,ramp:null,tex:new Map,fail:false};
function load(){
  if(G.fail)return Promise.resolve(null);
  return G.ld||=import(THREE_URL).then(T=>(G.T=T)).catch(e=>{console.warn('dice cinematic: three.js off',e);G.ld=null;G.fail=true;return null});
}
function init(){
  if(G.R)return true;const T=G.T;
  try{
    const R=new T.WebGLRenderer({alpha:true,antialias:true,premultipliedAlpha:true});R.setPixelRatio(Math.min(2,devicePixelRatio||1));R.setClearColor(0,0);
    R.domElement.className='dcx-gl';R.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();G.fail=true;G.R=null});
    const sc=new T.Scene(),cam=new T.PerspectiveCamera(18,1,10,20000);
    sc.add(new T.AmbientLight(0xffffff,.55));const k=new T.DirectionalLight(0xffffff,2.1);k.position.set(-.6,1,1.2);sc.add(k);
    G.ramp=new T.DataTexture(new Uint8Array([70,150,255]),3,1,T.RedFormat);G.ramp.minFilter=G.ramp.magFilter=T.NearestFilter;G.ramp.needsUpdate=true;
    Object.assign(G,{R,scene:sc,cam});return true;
  }catch(e){console.warn('dice cinematic: WebGL off',e);G.fail=true;return false}
}
// pentagonal trapezohedron, radius ~1; faces grouped by normal, each with centre, upright direction and inner radius
function d10(){
  if(G.geo)return G.geo;const T=G.T,e=.105,c=Math.cos(Math.PI/5),h=e*(1+c)/(1-c),r=[];
  for(let i=0;i<10;i++){const a=i*Math.PI/5;r.push([Math.cos(a),i%2?-e:e,Math.sin(a)])}
  const P=[],tri=(a,b,c2)=>{const v=[a,b,c2].map(x=>new T.Vector3(...x)),n=new T.Vector3().subVectors(v[1],v[0]).cross(new T.Vector3().subVectors(v[2],v[0]));if(n.dot(v[0].clone().add(v[1]).add(v[2]))<0)v.reverse();for(const x of v)P.push(x.x,x.y,x.z)};
  for(let k=0;k<5;k++){const a=r[2*k],b=r[2*k+1],c2=r[(2*k+2)%10],d2=r[(2*k+3)%10];tri([0,h,0],a,b);tri([0,h,0],b,c2);tri([0,-h,0],b,c2);tri([0,-h,0],c2,d2)}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.computeVertexNormals();
  const p=g.attributes.position,F=[];
  for(let i=0;i<p.count;i+=3){const a=new T.Vector3().fromBufferAttribute(p,i),b=new T.Vector3().fromBufferAttribute(p,i+1),c2=new T.Vector3().fromBufferAttribute(p,i+2),n=new T.Vector3().subVectors(b,a).cross(new T.Vector3().subVectors(c2,a)).normalize();
    let f=F.find(x=>x.n.dot(n)>.999);if(!f){f={n,v:[]};F.push(f)}for(const x of[a,b,c2])if(!f.v.some(y=>y.distanceTo(x)<1e-4))f.v.push(x)}
  for(const f of F){const ap=f.v.reduce((m,x)=>Math.abs(x.y)>Math.abs(m.y)?x:m);f.c=f.v.reduce((s,x)=>s.add(x),new T.Vector3()).multiplyScalar(1/f.v.length).lerp(ap,.18);
    const up=ap.clone().sub(f.c);f.u=up.sub(f.n.clone().multiplyScalar(up.dot(f.n))).normalize();f.r=Math.min(...f.v.map(x=>x.distanceTo(f.c)))}
  return G.geo={g,F};// non-indexed, so normals are per facet: hard edges read as cel shading
}
function label(n,ink,face){
  const k=face+ink+n;let t=G.tex.get(k);if(t)return t;const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d'),s=String(n),dark=ink!=='#ffffff';
  g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';
  if(face==='ransom'){// each numeral cut from a different "magazine": its own box colour, font and tilt
    const box=[['#ffffff','#000000'],['#000000','#ffffff'],['#e60012','#ffffff'],['#ffffff','#e60012']][n%4],font=["900 84px 'Times New Roman',serif","400 88px Anton,sans-serif","400 86px 'Black Han Sans',sans-serif","900 italic 80px Georgia,serif"][(n*3)%4];
    g.translate(64,66);g.rotate(((n*37)%17-8)*Math.PI/180);g.font=font;const w=Math.max(58,g.measureText(s).width+22);
    g.fillStyle='#000';g.fillRect(-w/2-4,-50,w+8,100);g.fillStyle=box[0];g.fillRect(-w/2,-46,w,92);g.fillStyle=box[1];g.fillText(s,0,4);
  }else if(face==='tv'){
    g.font=`400 ${s.length>1?84:100}px 'Bebas Neue',Anton,sans-serif`;g.lineWidth=12;g.strokeStyle=dark?'#ffffff':'#111111';g.strokeText(s,64,72);g.fillStyle=ink;g.fillText(s,64,72);
    g.fillStyle=ink;for(let y=20;y<112;y+=9)g.fillRect(100,y,14,3);// a little TV scanline tag
  }else{
    g.font=`700 italic ${s.length>1?74:92}px Rajdhani,'Gothic A1',sans-serif`;g.shadowColor=dark?'transparent':'#5ff4ff';g.shadowBlur=14;g.fillStyle=ink;g.fillText(s,62,70);g.shadowBlur=0;g.fillText(s,62,70);
  }
  if(n===6||n===9){g.setTransform(1,0,0,1,0,0);g.fillStyle=face==='ransom'?'#e60012':ink;g.fillRect(44,116,40,6)}
  t=new G.T.CanvasTexture(c);t.colorSpace=G.T.SRGBColorSpace;t.anisotropy=4;G.tex.set(k,t);return t;
}
const lum=h=>{const n=parseInt(h.slice(1),16);return(.299*(n>>16)+.587*(n>>8&255)+.114*(n&255))/255};
function die(look,setColor){
  const T=G.T,{g,F}=d10(),body=setColor||look.body,ink=lum(body)>.55?'#111111':'#ffffff';
  const m=new T.Mesh(g,new T.MeshToonMaterial({color:new T.Color(body),gradientMap:G.ramp}));
  const hull=new T.Mesh(g,new T.MeshBasicMaterial({color:new T.Color(setColor?look.setLine:look.line),side:T.BackSide}));hull.scale.setScalar(1.08);m.add(hull);
  if(look.glow){const halo=new T.Mesh(g,new T.MeshBasicMaterial({color:new T.Color(setColor||look.glow),side:T.BackSide,transparent:true,opacity:.32,blending:T.AdditiveBlending,depthWrite:false}));halo.scale.setScalar(1.2);m.add(halo)}
  F.forEach((f,i)=>{const p=new T.Mesh(new T.PlaneGeometry(f.r*1.3,f.r*1.3),new T.MeshBasicMaterial({map:label(i+1,ink,look.face),transparent:true,alphaTest:.3,polygonOffset:true,polygonOffsetFactor:-2,depthWrite:false}));
    const x=new T.Vector3().crossVectors(f.u,f.n);p.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,f.u,f.n));p.position.copy(f.c).addScaledVector(f.n,.004);m.add(p)});
  m.userData.F=F;return m;
}
function drop(m){G.scene.remove(m);m.traverse(o=>{if(o!==m&&o.geometry&&o.geometry!==G.geo?.g)o.geometry.dispose();o.material?.dispose()})}
// orientation that turns face i to the viewer, number upright, with a small twist
function rest(F,i,V,tw){
  const T=G.T,f=F[i],U=new T.Vector3(Math.sin(tw),Math.cos(tw),0);U.sub(V.clone().multiplyScalar(U.dot(V))).normalize();
  const Bs=new T.Matrix4().makeBasis(new T.Vector3().crossVectors(f.u,f.n),f.u,f.n),Bd=new T.Matrix4().makeBasis(new T.Vector3().crossVectors(U,V),U,V);
  return new T.Quaternion().setFromRotationMatrix(Bd.multiply(Bs.transpose()));
}
function seeded(id){let a=0;const s=String(id||Date.now());for(let i=0;i<s.length;i++)a=Math.imul(a^s.charCodeAt(i),2654435761)>>>0;
  return()=>{a=a+0x6D2B79F5>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}

/* ---------------- 2D sparks (landing dust, verdict shards) ---------------- */
function sparks(cv){
  const P=[],ctx=cv.getContext('2d');
  return{burst(x,y,n,cols,speed=1,size=1){for(let i=0;i<n;i++){const a=Math.random()*Math.PI*2,v=(2+Math.random()*9)*speed;P.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-2*speed,r:Math.random()*6,vr:(Math.random()-.5)*.5,l:1,d:.012+Math.random()*.02,s:(4+Math.random()*12)*size,c:cols[i%cols.length]})}},
    frame(){const W=cv.width=innerWidth,H=cv.height=innerHeight;ctx.clearRect(0,0,W,H);
      for(const p of P){p.x+=p.vx;p.y+=p.vy;p.vy+=.35;p.vx*=.985;p.r+=p.vr;p.l-=p.d;if(p.l<=0)continue;
        ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.r);ctx.globalAlpha=Math.min(1,p.l*1.6);ctx.fillStyle=p.c;ctx.strokeStyle='#000';ctx.lineWidth=2;
        ctx.beginPath();ctx.moveTo(0,-p.s);ctx.lineTo(p.s*.38,p.s*.5);ctx.lineTo(-p.s*.32,p.s*.36);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore()}
      for(let i=P.length-1;i>=0;i--)if(P[i].l<=0)P.splice(i,1);return P.length}};
}

/* ---------------- the cut-in ---------------- */
let live=null;
function play(v){
  if(!v||!Array.isArray(v.dice)||v.dice.some(n=>!Number.isInteger(n)||n<1||n>10))return;
  const PL=PLref();const seen=PL.dicePlayedIds||=new Set;if(v.id&&seen.has(v.id))return;
  if(v.id){seen.add(v.id);if(seen.size>80)seen.delete(seen.values().next().value)}
  PL.diceCancel?.();
  const th=series(),look=LOOK[th],dice=[...v.dice],tier=tierOf(v),matches=(Array.isArray(v.matches)?v.matches:[]).filter(Boolean).map((s,i)=>({...s,color:look.sets[i%look.sets.length]}));
  const fast=!!window.__VP_ORE_flowActive?.(),calm=reduced(),rnd=seeded(v.id||v.t);
  const n=dice.length,cols=n<=7?Math.max(1,n):Math.ceil(n/(n<=14?2:3)),rows=Math.max(1,Math.ceil(n/cols));
  const colorOf=val=>matches.find(s=>+(s.value??s.h)===val)?.color||'';
  const root=document.createElement('section');root.id='dcx-fx';root.className=`th-${th} t-${tier}${fast?' fast':''}${calm?' calm':''}`;root.dataset.roll=v.id||'';
  root.style.setProperty('--cols',cols);root.style.setProperty('--rows',rows);
  const word=k=>art('w-'+k)?`<img class="dcx-word w-${k}" src="${art('w-'+k)}" alt="${WORD[k]}" draggable="false">`:`<b class="dcx-word w-${k} txt">${WORD[k]}</b>`;
  const setsHtml=matches.map((s,i)=>`<span class="dcx-set" style="--c:${esc(s.color||'#fff')};--i:${i}">${art('burst')?`<img src="${art('burst')}" alt="" draggable="false">`:''}<b>${Number(s.w)||Number(s.rawWidth)||0}<small>×</small>${Number(s.h)||Number(s.value)||0}</b><small>폭 × 높이${s.dmg!=null?' · 대미지 '+Number(s.dmg):''}</small></span>`).join('')
    ||(v.always&&!matches.length?'<span class="dcx-set" style="--c:#fff;--i:0"><b>2<small>×</small>1</b><small>항상 성공</small></span>':'');
  root.innerHTML=`<div class="dcx-stage"><div class="dcx-shade"></div>${art('deco')?`<img class="dcx-deco" src="${art('deco')}" alt="" draggable="false">`:''}
<div class="dcx-band">${art('band')?`<img src="${art('band')}" alt="" draggable="false">`:''}</div>
<header class="dcx-head"><b class="dcx-kick">DICE ROLL</b><span class="dcx-who">${esc(v.who||'')}</span><span class="dcx-pool">${n}D10</span></header>
<div class="dcx-label">${esc(v.label||'자유 굴림')}</div>
<div class="dcx-row">${dice.map((val,i)=>`<i class="dcx-slot" style="--d:${i}" data-v="${val}"${colorOf(val)?` data-set style="--d:${i};--c:${esc(colorOf(val))}"`:''}><span>${val}</span></i>`).join('')||'<p class="dcx-none">굴릴 주사위가 없어요</p>'}</div>
<div class="dcx-verdict">${tier==='crit'?word('win'):''}${word(tier)}<span class="dcx-sub">${esc(v.verdict||'')}</span></div>
<div class="dcx-sets">${setsHtml}</div>
${tier==='fumble'&&art('crack')?`<img class="dcx-crack" src="${art('crack')}" alt="" draggable="false">`:''}
<canvas class="dcx-pfx"></canvas></div><div class="dcx-flash"></div>
<button class="dcx-x" type="button" aria-label="주사위 연출 닫기">×</button>
<p class="dcx-sr" role="status" aria-live="polite"></p>`;
  document.body.appendChild(root);if(performance.now()-M.mine<2500)document.body.classList.add('dcx-on');
  const stage=root.querySelector('.dcx-stage'),slots=[...root.querySelectorAll('.dcx-slot')],fx=sparks(root.querySelector('.dcx-pfx'));
  const timers=[],later=(ms,fn)=>timers.push(setTimeout(fn,ms));
  let raf=0,shake=0,freeze=0,frozenAt=0,set3d=null;
  const cancel=()=>{timers.forEach(clearTimeout);cancelAnimationFrame(raf);set3d?.forEach(x=>drop(x.m));set3d=null;root.remove();document.body.classList.remove('dcx-on');window.plSfxStop?.('dice');if(PL.diceCancel===cancel)PL.diceCancel=null;if(live===api)live=null};
  PL.diceCancel=cancel;root.querySelector('.dcx-x').addEventListener('click',cancel);
  if(n)window.plSfxPlay?.('dice');

  // beats (ms): dice land by `landed`, verdict at `verdict`, gone at `end`
  const base=calm?0:fast?520:950,step=calm?0:Math.min(fast?40:70,(fast?320:620)/Math.max(1,n-1));
  const landed=base+Math.max(0,n-1)*step+(calm?0:120),verdict=landed+(calm?0:fast?140:320),hold=calm?3200:fast?950:(tier==='crit'?3300:2700);
  const end=verdict+(tier==='crit'&&!calm?420:0)+hold;

  // 3D if three.js is ready; the 2D tiles are the fallback (and the reduced-motion view)
  const use3d=!calm&&n>0&&G.T&&init();
  if(use3d){
    const cv=G.R.domElement;stage.insertBefore(cv,root.querySelector('.dcx-verdict'));root.classList.add('d3');
    set3d=dice.map((val,i)=>{const m=die(look,colorOf(val));G.scene.add(m);
      return{m,val,i,ax:new G.T.Vector3(rnd()-.5,rnd()-.5,rnd()-.5).normalize(),spin:(6+rnd()*5)*Math.PI*(rnd()<.5?-1:1),tw:(rnd()-.5)*.6,
        dur:base+i*step,from:{x:.55+rnd()*.25,y:-.25-rnd()*.3},hit:0,set:!!colorOf(val)}});
  }else if(!G.T&&!calm)load();
  const t0=performance.now();
  const frame=now=>{
    raf=0;let t=now-t0;if(freeze&&now<freeze)t=frozenAt;// hit-stop
    const W=innerWidth,H=innerHeight;
    if(shake>.2){stage.style.transform=`translate(${(Math.random()-.5)*shake}px,${(Math.random()-.5)*shake}px)`;shake*=.86}else if(shake){shake=0;stage.style.transform=''}
    if(set3d){
      const R=G.R,cam=G.cam;if(R.domElement.width!==Math.round(W*R.getPixelRatio())||R.domElement.height!==Math.round(H*R.getPixelRatio()))R.setSize(W,H,false);
      cam.aspect=W/H;cam.position.set(0,0,H/2/Math.tan(cam.fov*Math.PI/360));cam.lookAt(0,0,0);cam.updateProjectionMatrix();
      for(const x of set3d){
        const b=slots[x.i].getBoundingClientRect(),r=b.height*.48,fx2=b.left+b.width/2-W/2,fy=H/2-(b.top+b.height/2),k=Math.min(1,t/x.dur);
        // thrown in from the lower right: a long arc, a hard first impact, two shrinking hops, settle
        const hop=k<.5?(1-((k/.5)*2-1)**2)*1.9:k<.7?Math.sin((k-.5)/.2*Math.PI)*.5:k<.86?Math.sin((k-.7)/.16*Math.PI)*.14:0,e=1-(1-Math.min(1,k/.86))**3;
        x.m.position.set(fx2+(x.from.x*W)*(1-e),fy+hop*r*1.4+(x.from.y*H)*(1-Math.min(1,k/.5))**2,0);
        let s=r;if(x.pop){const q=(t-x.pop)/260;s=r*(q<1?1+.32*Math.sin(Math.min(1,q)*Math.PI):1.06)}if(x.dim)s=r*.86;x.m.scale.setScalar(Math.max(.001,s));
        const V=new G.T.Vector3().subVectors(cam.position,x.m.position).normalize();x.q=x.q||rest(x.m.userData.F,x.val-1,V,x.tw);
        x.m.quaternion.copy(x.q).multiply(new G.T.Quaternion().setFromAxisAngle(x.ax,x.spin*(1-Math.min(1,k/.86))**2.4));
        if(!x.hit&&k>=.5){x.hit=1;shake=Math.max(shake,fast?4:7);sfx('land');fx.burst(b.left+b.width/2,b.top+b.height*.9,6,['#fff','#ddd'],.6,.5)}
      }
      G.R.render(G.scene,cam);
    }
    const alive=fx.frame();
    if(root.isConnected&&(set3d||alive||shake))raf=requestAnimationFrame(frame);
  };
  const kick=()=>{if(!raf&&root.isConnected)raf=requestAnimationFrame(frame)};
  if(!calm){later(30,()=>sfx('whoosh'));kick()}

  // 2D tiles: land one by one (also the face values for screen readers)
  slots.forEach((el,i)=>later(base+i*step,()=>{el.classList.add('in');if(!set3d&&!calm){sfx('land');shake=Math.max(shake,5);kick()}}));
  later(landed,()=>{
    root.classList.add('settled');
    // matched dice pop in set order, the rest step back
    if(set3d){matches.forEach((s,si)=>set3d.filter(x=>x.val===+(s.value??s.h)).forEach(x=>later(si*90,()=>{x.pop=performance.now()-t0})));set3d.filter(x=>!x.set).forEach(x=>x.dim=1);kick()}
  });
  const sr=root.querySelector('.dcx-sr');
  const reveal=()=>{
    root.classList.add('v-on');sr.textContent=`${WORD[tier]} ${v.verdict||''} · ${dice.join(', ')}`;
    const cx=innerWidth/2,cy=innerHeight*.5;
    if(calm)return;
    if(tier==='win'){shake=10;sfx('win');fx.burst(cx,cy,26,th==='p4'?['#ffd600','#111','#fff']:th==='p3'?['#7ff3ff','#fff','#1d5bff']:['#e60012','#fff','#111'],1.1)}
    else if(tier==='fail'){sfx('fail')}
    else if(tier==='fumble'){shake=16;sfx('fumble');fx.burst(cx,cy,30,['#fff','#cfd8e3','#7a8696'],1.3,.8)}
    kick();
  };
  if(tier==='crit'&&!calm){
    // fake-out: it reads as a plain success for a beat, then hit-stop, white flash and the critical lands
    later(verdict,()=>{root.classList.add('v-pre');sfx('win');shake=8;kick()});
    later(verdict+420,()=>{freeze=performance.now()+130;frozenAt=performance.now()-t0;root.classList.add('v-crit');reveal();shake=22;sfx('crit');
      const cx=innerWidth/2,cy=innerHeight*.5,cols=th==='p4'?['#ffd600','#111','#fff','#ff3b00']:th==='p3'?['#7ff3ff','#fff','#1d5bff','#c9f8ff']:['#e60012','#fff','#111','#ffe600'];
      fx.burst(cx,cy,70,cols,1.8,1.2);later(160,()=>{fx.burst(cx*.5,cy,30,cols,1.3);fx.burst(cx*1.5,cy,30,cols,1.3);kick()})});
  }else later(verdict,reveal);
  later(end,()=>root.classList.add('out'));
  later(end+(calm?0:340),cancel);
  const api={root,tier,state:()=>set3d?set3d.map(x=>{const V=new G.T.Vector3().subVectors(G.cam.position,x.m.position).normalize();let bi=0,bd=-2;
    x.m.userData.F.forEach((f,i)=>{const d=f.n.clone().applyQuaternion(x.m.quaternion).dot(V);if(d>bd){bd=d;bi=i}});return{val:x.val,face:bi+1,dot:+bd.toFixed(3)}}):null};
  live=api;
}
window.plPlayDice=play;

/* ---------------- the roll window: a live series die over the panel, series art behind it, a kick on ROLL ---------------- */
const M={R:null,scene:null,cam:null,m:null,th:'',raf:0,spin:0,t:0,mine:-1e9,open:false,n:null};
function mini(){
  if(!G.T||!init())return null;const T=G.T;
  if(!M.R){try{M.R=new T.WebGLRenderer({alpha:true,antialias:true});M.R.setPixelRatio(Math.min(2,devicePixelRatio||1));M.R.setSize(132,132);M.R.setClearColor(0,0);M.R.domElement.className='dcx-mini';
    M.scene=new T.Scene();M.scene.add(new T.AmbientLight(0xffffff,.55));const k=new T.DirectionalLight(0xffffff,2.1);k.position.set(-.6,1,1.2);M.scene.add(k);
    M.cam=new T.PerspectiveCamera(30,1,.1,50);M.cam.position.set(0,0,6.2)}catch(e){M.R=null;return null}}
  const th=series();if(M.th!==th){if(M.m){M.scene.remove(M.m)}M.m=die(LOOK[th],'');M.scene.add(M.m);M.th=th}
  return M.R.domElement;
}
function miniLoop(now){
  M.raf=0;const cv=M.R?.domElement;if(!cv?.isConnected||document.hidden)return;
  const dt=Math.min(.05,(now-(M.t||now))/1000);M.t=now;M.spin=Math.max(0,M.spin-dt*2.2);const w=.9+M.spin*14;
  M.m.rotation.x+=dt*w*.7;M.m.rotation.y+=dt*w;M.m.position.y=Math.sin(now/420)*.12+(M.spin>0?Math.sin(M.spin*Math.PI)*.6:0);
  M.R.render(M.scene,M.cam);M.raf=requestAnimationFrame(miniLoop);
}
// The roll window is rebuilt as a game command menu. The app's own controls (data-a buttons, data-r inputs) are moved, not
// copied, into the new layout: the app's document-level click/change handlers keep driving them exactly as before.
const KICK={p5:'ORE ROLL',p4:'ORE ROLL',p3:'ORE ROLL'};
function kickHtml(th){// P5 cuts each letter from a different "magazine"; P4/P3 set it as one word
  const t=KICK[th];return th==='p5'?[...t].map((c,i)=>c===' '?'<i class="sp"></i>':`<i class="k${(i*7)%4}">${esc(c)}</i>`).join(''):esc(t);
}
function labelOf(s){const st=s.querySelector('.step');let t='';s.childNodes.forEach(n=>{if(n!==st)t+=n.textContent});return t.trim()}
function rebuild(r){
  if(r.querySelector(':scope>.vr-top'))return;
  const th=series(),kids=[...r.children],head=kids.find(k=>k.querySelector('[data-a="rClose"]'));
  const roll=r.querySelector('[data-a="rRoll"]'),rollRow=roll&&kids.find(k=>k.contains(roll));
  const isOpt=k=>k!==head&&k!==rollRow&&k.matches('.row')&&k.querySelector('.step,label.chk,select[data-r],.tag');
  const opts=kids.filter(isOpt),after=kids.filter(k=>k!==head&&k!==rollRow&&!opts.includes(k));
  const steps=opts.flatMap(o=>[...o.querySelectorAll(':scope>span')].filter(x=>x.querySelector('.step'))),pool=steps.find(x=>x.querySelector('[data-p="n"]'));
  const el=(tag,cls,html)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(html!=null)e.innerHTML=html;return e};
  const img=(cls,src)=>{const i=el('img',cls);i.src=src;i.alt='';i.draggable=false;return i};
  const f=document.createDocumentFragment();
  if(art('panel'))f.append(img('vr-plate',art('panel')));
  const top=el('div','vr-top');top.append(el('span','vr-kick',kickHtml(th)));const ctl=el('div','vr-ctl');head?.querySelectorAll('button').forEach(b=>ctl.append(b));top.append(ctl);
  f.append(top,el('div','vr-title',esc(head?.querySelector('b')?.textContent||'')));
  if(pool){// the big counter shows the pool that will be thrown; the arrows step the base pool
    const [dn,up]=pool.querySelectorAll('button'),base=pool.querySelector('.step b')?.textContent||'0',total=roll?.querySelector('b')?.firstChild?.textContent?.trim()||base;
    const p=el('div','vr-pool');dn&&p.append(dn);const n=el('div','vr-num',`<b>${esc(total)}</b><small>D10</small><em>기본 ${esc(base)}</em>`);if(art('burst'))n.prepend(img('',art('burst')));p.append(n);up&&p.append(up);f.append(p);
  }
  const list=el('ul','vr-list');
  steps.filter(x=>x!==pool).forEach(x=>{const li=el('li','vr-row vr-st');li.append(el('span','vr-k',esc(labelOf(x))));const v=el('span','vr-v');[...x.querySelector('.step').childNodes].forEach(n=>v.append(n));li.append(v);list.append(li)});
  opts.forEach(o=>o.querySelectorAll('select[data-r]').forEach(sel=>{const li=el('li','vr-row');li.append(el('span','vr-k','관계'),sel);list.append(li)}));
  opts.forEach(o=>o.querySelectorAll('label.chk').forEach(c=>{const li=el('li','vr-row vr-tog');c.append(el('i','vr-on'));li.append(c);list.append(li)}));
  const tags=opts.flatMap(o=>[...o.querySelectorAll('.tag')]);if(tags.length){const li=el('li','vr-row vr-tags');tags.forEach(t=>li.append(t));list.append(li)}
  f.append(list);
  if(roll){roll.classList.add('vr-roll');if(art('rollbtn'))roll.prepend(img('vr-btnart',art('rollbtn')));f.append(roll)}
  if(after.length){const a=el('div','vr-after');after.forEach(k=>a.append(k));f.append(a);
    // the app colours sets from its own list; repaint them with the series palette the cut-in uses
    const pal=LOOK[th].sets,map={};
    a.querySelectorAll('.setr[data-i]').forEach(x=>{const m=/border-left:\s*5px solid ([^;]+)/.exec(x.getAttribute('style')||'');const c=pal[+x.dataset.i%pal.length];if(m)map[m[1].trim()]=c;x.style.setProperty('--sc',c)});
    a.querySelectorAll('.die.set').forEach(d=>{const c=map[d.style.getPropertyValue('--dx-match').trim()];if(c)d.style.setProperty('--dx-match',c);if(/^#fff(fff)?$/i.test(c||''))d.classList.add('vr-white')})}
  r.classList.remove('gx-roller');r.classList.add('dcx-roller','th-'+th);r.replaceChildren(f);
}
function dressRoller(){
  const dock=document.getElementById('dock'),r=dock?.querySelector('.roller');
  if(!r){dock?.querySelectorAll(':scope>.dcx-rdeco,:scope>.dcx-mini').forEach(x=>x.remove());M.open=false;return}
  rebuild(r);const enter=!M.open;M.open=true;if(enter)r.classList.add('dcx-enter');
  const nb=r.querySelector('.vr-num b');if(nb){if(M.n!==null&&M.n!==nb.textContent)nb.classList.add('pop');M.n=nb.textContent}
  if(reduced())return;
  const d=dock.getBoundingClientRect(),b=r.getBoundingClientRect();
  let deco=dock.querySelector(':scope>.dcx-rdeco');const src=art('deco');
  if(src){if(!deco){deco=document.createElement('img');deco.className='dcx-rdeco';deco.alt='';deco.draggable=false;dock.prepend(deco)}if(deco.getAttribute('src')!==src)deco.src=src;if(enter){deco.classList.remove('dcx-enter');void deco.offsetWidth;deco.classList.add('dcx-enter')}
    Object.assign(deco.style,{left:b.left-d.left-b.width*.45+'px',top:b.top-d.top-b.height*.2+'px',width:b.width*1.9+'px',height:b.height*1.4+'px'})}
  const cv=mini(),pool=r.querySelector('.vr-pool')?.getBoundingClientRect()||b;if(cv){if(cv.parentNode!==dock)dock.append(cv);if(enter){cv.classList.remove('dcx-enter');void cv.offsetWidth;cv.classList.add('dcx-enter')}
    Object.assign(cv.style,{left:b.left-d.left-112+'px',top:pool.top-d.top+pool.height/2-66+'px'});if(!M.raf)M.raf=requestAnimationFrame(miniLoop)}
}
if(typeof window.renderDock==='function'){const rd=window.renderDock;window.renderDock=function(){const out=rd.apply(this,arguments);try{dressRoller()}catch(e){console.warn('dice roller dress',e)}return out}}
addEventListener('resize',()=>{try{dressRoller()}catch(e){}});
// ROLL: the panel jolts and flashes and the floating die spins up as the cut-in takes over
document.addEventListener('click',e=>{const b=e.target.closest?.('#dock [data-a="rRoll"]');if(!b)return;const r=b.closest('.roller');M.spin=1;M.mine=performance.now();
  if(r&&!reduced()){r.classList.remove('dcx-kick');void r.offsetWidth;r.classList.add('dcx-kick');setTimeout(()=>r.classList.remove('dcx-kick'),420)}},true);
window.__VP_diceCine={play,tierOf,live:()=>live,load,ready:()=>!!G.T};
// fetch three.js early so the first roll already tumbles in 3D
setTimeout(()=>{if(!reduced())load().then(()=>{try{
  // first roll would stall on shader compilation: compile the toon dice once now
  if(G.T&&init()){const m=die(LOOK[series()],'');G.scene.add(m);G.R.compile(G.scene,G.cam);drop(m)}dressRoller()}catch(e){}})},1200);
})();

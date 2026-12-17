
/* VELVET Roll Phase UX — Three.js 3D physical D10 dice rolling inside a compact
   translucent Persona tray, ascending sort glide, Awesome 3D click-to-adjust,
   visual set assignment, sleek non-blocking top banner, and loose dice under tokens. */
(()=>{
const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const num=(v,d=0)=>{const n=Number(v);return Number.isFinite(n)?n:d};
const SET_COLORS=['#38bdf8','#ff3b5c','#fbbf24','#a78bfa','#34d399','#fb923c','#f472b6','#22d3ee'];
const THREE_CDN='https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js';

const RUX={
  gmActor:'',
  stashes:{},     // actorId -> { epoch, round, phase:'tossing'|'sorted', dice:[{id,val,finalVal,awMod}], awSel:-1 }
  selSet:-1,
  folded:false,
  autoFoldKey:'',
  threeMod:null,
  threeLoading:null,
  scene3d:null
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

/* ---------- Three.js 3D Physical D10 Engine ---------- */
function loadThree(){
  if(RUX.threeMod)return Promise.resolve(RUX.threeMod);
  if(!RUX.threeLoading){
    RUX.threeLoading=import(THREE_CDN).then(m=>{RUX.threeMod=m;return m;}).catch(e=>{
      console.warn('Three.js load fallback to 2D:',e);return null;
    });
  }
  return RUX.threeLoading;
}

function makeD10Data(THREE){
  // Mathematically true pentagonal trapezohedron (10 kite faces, numbers 1..10)
  const R=0.95,H=1.02,d=0.108;
  const top=new THREE.Vector3(0,H,0),bot=new THREE.Vector3(0,-H,0);
  const ring=[];
  for(let k=0;k<10;k++){
    const ang=(k*Math.PI)/5;
    ring.push(new THREE.Vector3(Math.cos(ang)*R,(k%2===0?d:-d),Math.sin(ang)*R));
  }
  const pos=[],uvs=[],normals=[],faceQuats={};
  const geo=new THREE.BufferGeometry();
  const upZ=new THREE.Vector3(0,0,1);

  const pushTri=(a,b,c,ua,ub,uc)=>{
    pos.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z);
    uvs.push(ua[0],ua[1],ub[0],ub[1],uc[0],uc[1]);
  };

  // 5 upper kites (odd faces 1,3,5,7,9) and 5 lower kites (even faces 2,4,6,8,10)
  const faces=[];
  for(let i=0;i<5;i++){
    const a=ring[(2*i)%10],b=ring[(2*i+1)%10],c=ring[(2*i+2)%10];
    faces.push({val:2*i+1,v0:top,v1:c,v2:b,v3:a});
  }
  for(let i=0;i<5;i++){
    const a=ring[(2*i+1)%10],b=ring[(2*i+2)%10],c=ring[(2*i+3)%10];
    faces.push({val:2*i+2,v0:bot,v1:a,v2:b,v3:c});
  }

  faces.sort((a,b)=>a.val-b.val);
  let vertCursor=0;
  for(let fi=0;fi<faces.length;fi++){
    const f=faces[fi];
    // Split kite (v0=apex, v1=right, v2=bottom, v3=left) into 2 triangles with upright UVs
    pushTri(f.v0,f.v1,f.v2,[0.5,0.92],[0.92,0.44],[0.5,0.06]);
    pushTri(f.v0,f.v2,f.v3,[0.5,0.92],[0.5,0.06],[0.08,0.44]);
    geo.addGroup(vertCursor,6,fi);
    vertCursor+=6;

    // Compute exact face normal & upright tangent so face `val` points straight at +Z camera, upright along +Y!
    const e1=new THREE.Vector3().subVectors(f.v1,f.v0);
    const e2=new THREE.Vector3().subVectors(f.v2,f.v0);
    const n=new THREE.Vector3().crossVectors(e1,e2).normalize();
    const upDir=new THREE.Vector3().subVectors(f.v0,f.v2).normalize();
    // Orthonormal basis in local die space: xAxis = upDir × n, yAxis = upDir, zAxis = n
    const xAxis=new THREE.Vector3().crossVectors(upDir,n).normalize();
    const yAxis=new THREE.Vector3().crossVectors(n,xAxis).normalize();
    const m=new THREE.Matrix4().makeBasis(xAxis,yAxis,n);
    // Inverse rotation aligns local (xAxis, yAxis, n) with world (+X, +Y, +Z)!
    const q=new THREE.Quaternion().setFromRotationMatrix(m).invert();
    faceQuats[f.val]=q;
    normals.push(n);
  }
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  geo.computeVertexNormals();
  return {geo,faceQuats};
}

const matCache=new Map();
function getD10Materials(THREE,hexColor,isSet,isSel,isAwMod){
  const key=`v2|${hexColor}|${isSet?1:0}|${isSel?1:0}|${isAwMod?1:0}`;
  if(matCache.has(key))return matCache.get(key);
  const mats=[];
  const lightBg=isSel||!isSet||hexColor==='#fbbf24'||hexColor==='#ffd400'||hexColor==='#34d399';
  const bg=isSel?'#ffd400':(isSet?hexColor:'#f1f5f9');
  const fg=lightBg?'#090d16':'#ffffff';
  for(let v=1;v<=10;v++){
    const cv=document.createElement('canvas');
    cv.width=256;cv.height=256;
    const ctx=cv.getContext('2d');
    // Clean solid Persona flat color
    ctx.fillStyle=bg;
    ctx.fillRect(0,0,256,256);
    // Huge, ultra-readable centered numeral
    ctx.fillStyle=fg;
    ctx.font='900 116px Rajdhani, "Noto Sans KR", sans-serif';
    ctx.textAlign='center';ctx.textBaseline='middle';
    if(!lightBg){
      ctx.lineWidth=10;ctx.strokeStyle='#05070e';
      ctx.strokeText(String(v),128,136);
    }
    ctx.fillText(String(v),128,136);
    if(v===6||v===9){
      ctx.fillRect(92,190,72,10);
    }
    if(isAwMod){
      ctx.fillStyle=lightBg?'#e60012':'#ffd400';
      ctx.font='900 42px sans-serif';
      ctx.fillText('★',128,46);
    }
    const tex=new THREE.CanvasTexture(cv);
    tex.colorSpace=THREE.SRGBColorSpace;
    tex.anisotropy=4;
    mats.push(new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide}));
  }
  matCache.set(key,mats);
  return mats;
}

class ThreeDiceTray{
  constructor(THREE,arena){
    this.THREE=THREE;
    this.arena=arena;
    this.d10=makeD10Data(THREE);
    this.edgeGeo=new THREE.EdgesGeometry(this.d10.geo,15);
    this.edgeMatDark=new THREE.LineBasicMaterial({color:0x090d16});
    this.edgeMatLight=new THREE.LineBasicMaterial({color:0xffffff});
    this.scene=new THREE.Scene();
    this.W=arena.clientWidth||310;
    this.H=arena.clientHeight||148;
    const aspect=this.W/Math.max(1,this.H);
    this.viewH=3.5;
    this.viewW=this.viewH*aspect;
    this.cam=new THREE.PerspectiveCamera(34,aspect,0.1,60);
    this.cam.position.set(0,0,7.2);
    this.cam.lookAt(0,0,0);

    this.renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'});
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
    this.renderer.setSize(this.W,this.H,false);
    this.renderer.domElement.className='rux-3d';
    arena.appendChild(this.renderer.domElement);
    arena.classList.add('has-3d');

    // Studio Persona lighting
    this.scene.add(new THREE.AmbientLight(0xdbeafe,0.95));
    const key=new THREE.DirectionalLight(0xffffff,1.45);
    key.position.set(3.5,5.5,9.5);
    this.scene.add(key);
    const rim=new THREE.DirectionalLight(0x38bdf8,0.85);
    rim.position.set(-5,-4,6);
    this.scene.add(rim);

    this.ray=new THREE.Raycaster();
    this.bodies=[];
    this.raf=0;
    this.mode='idle';
    this.t0=0;
    this.onDieClick=null;

    this.renderer.domElement.addEventListener('pointerdown',e=>{
      if(!this.onDieClick||!this.bodies.length)return;
      const r=this.renderer.domElement.getBoundingClientRect();
      const nx=((e.clientX-r.left)/r.width)*2-1;
      const ny=-((e.clientY-r.top)/r.height)*2+1;
      this.ray.setFromCamera({x:nx,y:ny},this.cam);
      const hits=this.ray.intersectObjects(this.bodies.map(b=>b.mesh),false);
      if(hits.length){
        const hitObj=hits[0].object;
        const body=this.bodies.find(b=>b.mesh===hitObj);
        if(body)this.onDieClick(body.id);
      }
    });
  }

  resize(){
    if(!this.arena?.isConnected)return;
    const w=this.arena.clientWidth||310,h=this.arena.clientHeight||148;
    if(Math.abs(w-this.W)<2&&Math.abs(h-this.H)<2)return;
    this.W=w;this.H=h;
    const aspect=w/Math.max(1,h);
    this.viewW=this.viewH*aspect;
    this.cam.aspect=aspect;
    this.cam.updateProjectionMatrix();
    this.renderer.setSize(w,h,false);
    this.renderOnce();
  }

  clearBodies(){
    for(const b of this.bodies)this.scene.remove(b.mesh);
    this.bodies=[];
    this.renderOnce();
  }

  slot3D(rank,n){
    const cols=Math.min(n,n<=5?n:5);
    const rows=Math.ceil(n/cols);
    const r=Math.floor(rank/cols),c=rank%cols;
    const inRow=r===rows-1?(n-r*cols):cols;
    const halfW=this.viewW*0.52,halfH=this.viewH*0.33;
    const stepX=Math.min(1.48,(halfW*2-0.75)/Math.max(1,inRow-1||1));
    const startX=-(inRow-1)*stepX/2;
    const stepY=rows>1?Math.min(1.52,(halfH*2-0.25)/Math.max(1,rows-1)):0;
    const startY=rows>1?(rows-1)*stepY/2:0;
    return {x:startX+c*stepX,y:startY-r*stepY,z:0.65};
  }

  makeDieMesh(scale,mats,lightEdge=false){
    const mesh=new this.THREE.Mesh(this.d10.geo,mats);
    mesh.scale.setScalar(scale);
    const edges=new this.THREE.LineSegments(this.edgeGeo,lightEdge?this.edgeMatLight:this.edgeMatDark);
    edges.scale.setScalar(1.006);
    mesh.add(edges);
    mesh.userData.edges=edges;
    return mesh;
  }

  launchRoll(diceArr,onDieStop,onAllDone){
    this.clearBodies();
    this.resize();
    const THREE=this.THREE;
    const n=diceArr.length;
    const scale=n>7?0.68:n>5?0.74:0.84;
    const halfW=this.viewW*0.54,halfH=this.viewH*0.35;

    // Give each die a staggered stop time so they pop into spiky starbursts one by one!
    const order=Array.from({length:n},(_,i)=>i).sort(()=>Math.random()-0.5);
    this.bodies=diceArr.map((d,i)=>{
      const col=SET_COLORS[i%SET_COLORS.length];
      const mats=getD10Materials(THREE,col,true,false,false);
      const mesh=this.makeDieMesh(scale,mats,true);
      const sx=-halfW-0.5-(i%3)*0.35;
      const sy=(Math.random()-0.5)*halfH*1.3;
      const sz=1.4+Math.random()*1.1;
      mesh.position.set(sx,sy,sz);
      mesh.rotation.set(Math.random()*6,Math.random()*6,Math.random()*6);
      this.scene.add(mesh);
      const stopAt=0.58+order[i]*0.15+Math.random()*0.10;
      return {
        id:d.id,
        val:d.finalVal,
        awMod:false,
        mesh,
        rad:scale*0.95,
        stopAt,
        stopped:false,
        vx:5.4+Math.random()*4.2,
        vy:(Math.random()-0.5)*4.6,
        vz:1.2+Math.random()*1.8,
        wx:(Math.random()*16+9)*(Math.random()<.5?-1:1),
        wy:(Math.random()*16+9)*(Math.random()<.5?-1:1),
        wz:(Math.random()*14+6)*(Math.random()<.5?-1:1),
        targetPos:new THREE.Vector3(),
        targetQuat:this.d10.faceQuats[d.finalVal].clone()
      };
    });

    this.mode='rolling';
    this.t0=performance.now();
    this.lastT=this.t0;
    this.onDieStop=onDieStop;
    this.onAllDone=onAllDone;
    this.startLoop();
  }

  syncSorted(diceArr,awSel){
    const THREE=this.THREE;
    this.resize();
    const vals=diceArr.map(d=>d.val);
    const {sets,cnt}=calcSets(vals);
    const cMap=setColorMap(sets);
    const sortedOrder=[...diceArr].sort((a,b)=>a.val-b.val||a.id-b.id);
    const rankMap=new Map(sortedOrder.map((d,idx)=>[d.id,idx]));
    const n=diceArr.length;
    const scale=n>7?0.58:n>5?0.64:0.74;

    if(this.bodies.length!==n){
      this.clearBodies();
      this.bodies=diceArr.map(d=>{
        const mesh=this.makeDieMesh(scale,getD10Materials(THREE,'#38bdf8',false,false,false),false);
        const pos=this.slot3D(rankMap.get(d.id)||0,n);
        mesh.position.set(pos.x,pos.y,pos.z);
        mesh.quaternion.copy(this.d10.faceQuats[d.val]);
        this.scene.add(mesh);
        return {
          id:d.id,val:d.val,awMod:!!d.awMod,mesh,rad:scale*0.95,
          targetPos:new THREE.Vector3(pos.x,pos.y,pos.z),
          targetQuat:this.d10.faceQuats[d.val].clone()
        };
      });
    }

    for(const d of diceArr){
      const b=this.bodies.find(x=>x.id===d.id);
      if(!b)continue;
      const isSet=cnt[d.val]>=2;
      const col=cMap.get(d.val)||'#38bdf8';
      const isSel=awSel===d.id;
      b.val=d.val;
      b.awMod=!!d.awMod;
      b.mesh.material=getD10Materials(THREE,col,isSet,isSel,!!d.awMod);
      if(b.mesh.userData.edges)b.mesh.userData.edges.material=isSet&&!isSel?this.edgeMatLight:this.edgeMatDark;
      const pos=this.slot3D(rankMap.get(d.id)||0,n);
      b.targetPos.set(pos.x,pos.y,isSel?pos.z+0.55:pos.z);
      b.targetQuat=this.d10.faceQuats[d.val].clone();
      b.mesh.scale.setScalar(isSel?scale*1.16:scale);
    }

    if(this.mode!=='rolling'){
      this.mode='gliding';
      this.glideEnd=performance.now()+560;
      this.startLoop();
    }
  }

  startLoop(){
    if(this.raf)return;
    const step=(now)=>{
      this.raf=0;
      if(!this.arena?.isConnected){this.destroy();return;}
      const dt=Math.min(0.033,Math.max(0.004,(now-(this.lastT||now))/1000));
      this.lastT=now;
      const elapsed=(now-this.t0)/1000;
      const halfW=this.viewW*0.54,halfH=this.viewH*0.35;

      if(this.mode==='rolling'){
        const grav=-26;
        let activeCount=0;
        for(const b of this.bodies){
          if(b.stopped)continue;
          const p=b.mesh.position;
          b.vz+=grav*dt;
          p.x+=b.vx*dt;p.y+=b.vy*dt;p.z+=b.vz*dt;
          if(p.z<b.rad){
            p.z=b.rad;
            if(Math.abs(b.vz)>0.6){b.vz=-b.vz*0.48;b.vx*=0.82;b.vy*=0.82;}
            else{b.vz=0;b.vx*=Math.pow(0.08,dt);b.vy*=Math.pow(0.08,dt);}
            b.wx*=Math.pow(0.18,dt);b.wy*=Math.pow(0.18,dt);b.wz*=Math.pow(0.18,dt);
          }
          if(p.x>halfW-b.rad){p.x=halfW-b.rad;b.vx=-Math.abs(b.vx)*0.62;}
          if(p.x<-halfW+b.rad&&elapsed>0.18){p.x=-halfW+b.rad;b.vx=Math.abs(b.vx)*0.62;}
          if(p.y>halfH-b.rad){p.y=halfH-b.rad;b.vy=-Math.abs(b.vy)*0.62;}
          if(p.y<-halfH+b.rad){p.y=-halfH+b.rad;b.vy=Math.abs(b.vy)*0.62;}

          if(elapsed<b.stopAt-0.22){
            const dq=new this.THREE.Quaternion().setFromEuler(new this.THREE.Euler(b.wx*dt,b.wy*dt,b.wz*dt));
            b.mesh.quaternion.premultiply(dq);
          }else{
            b.mesh.quaternion.slerp(b.targetQuat,Math.min(1,dt*12));
          }

          if(elapsed>=b.stopAt){
            b.stopped=true;
            b.mesh.visible=false;
            // Project 3D landing point to exact 2D pixel coords inside .rux-arena!
            const v=p.clone().project(this.cam);
            const px=Math.max(28,Math.min(this.W-28,(v.x*0.5+0.5)*this.W));
            const py=Math.max(28,Math.min(this.H-28,(-v.y*0.5+0.5)*this.H));
            this.onDieStop?.(b.id,px,py);
          }else{
            activeCount++;
          }
        }
        for(let i=0;i<this.bodies.length;i++){
          const a=this.bodies[i];if(a.stopped)continue;
          for(let j=i+1;j<this.bodies.length;j++){
            const b=this.bodies[j];if(b.stopped)continue;
            const dx=b.mesh.position.x-a.mesh.position.x,dy=b.mesh.position.y-a.mesh.position.y;
            const dist=Math.hypot(dx,dy)||0.001,minD=(a.rad+b.rad)*0.96;
            if(dist<minD){
              const nx=dx/dist,ny=dy/dist,push=(minD-dist)*0.52;
              a.mesh.position.x-=nx*push;a.mesh.position.y-=ny*push;
              b.mesh.position.x+=nx*push;b.mesh.position.y+=ny*push;
              const rvx=b.vx-a.vx,rvy=b.vy-a.vy,vn=rvx*nx+rvy*ny;
              if(vn<0){
                const imp=-vn*0.65;
                a.vx-=imp*nx;a.vy-=imp*ny;b.vx+=imp*nx;b.vy+=imp*ny;
              }
            }
          }
        }
        this.renderOnce();
        if(activeCount===0){
          this.mode='idle';
          this.clearBodies();
          this.arena?.classList.remove('rolling-3d');
          if(this.onAllDone){const cb=this.onAllDone;this.onAllDone=null;setTimeout(cb,220);}
          return;
        }
        this.raf=requestAnimationFrame(step);
        return;
      }

      if(this.mode==='gliding'){
        const k=Math.min(1,dt*11);
        for(const b of this.bodies){
          b.mesh.position.lerp(b.targetPos,k);
          b.mesh.quaternion.slerp(b.targetQuat,k);
        }
        this.renderOnce();
        if(now<this.glideEnd){
          this.raf=requestAnimationFrame(step);
        }else{
          for(const b of this.bodies){b.mesh.position.copy(b.targetPos);b.mesh.quaternion.copy(b.targetQuat);}
          this.renderOnce();
          this.mode='idle';
        }
      }
    };
    this.raf=requestAnimationFrame(step);
  }

  renderOnce(){
    this.renderer.render(this.scene,this.cam);
  }

  destroy(){
    if(this.raf){cancelAnimationFrame(this.raf);this.raf=0;}
    try{this.renderer.dispose();this.renderer.domElement.remove();}catch(_){}
    this.arena?.classList.remove('has-3d');
  }
}

/* ---------- Roll Phase State & UI ---------- */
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
  const ub=typeof window.__VP_usefulDiceBonus==='function'?window.__VP_usefulDiceBonus(actor,actions):{total:0,allowOver10:false};
  const canNoRoll=actions.length>0&&(minP==null||actions.every(a=>['wait','item','heal','stand'].includes(a.type)));
  const mod=Math.trunc(num(window.__VPModGet?.(actor)?.dice,0));
  const total=minP==null?0:Math.max(1,Math.min(ub.allowOver10?20:10,minP-multi+rally+down+mod+ub.total));
  return {base:minP??0,multi,rally,down,mod,usefulBonus:ub.total,allowOver10:ub.allowOver10,total,noPool:minP==null,canNoRoll};
}

function getStash(actor){
  const d=oreData(),st=RUX.stashes[actor];
  if(!d||!st)return null;
  if(st.epoch!==d.epoch||st.round!==d.round){delete RUX.stashes[actor];return null;}
  return st;
}

function sortedSlotPos2D(i,n,W,H){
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

function renderArenaSpikyDice(arena,diceArr,awAvail,awSel,canAw){
  const W=arena.clientWidth||310,H=arena.clientHeight||148;
  const vals=diceArr.map(d=>d.val);
  const {sets,cnt}=calcSets(vals);
  const cMap=setColorMap(sets);
  const art=typeof DICE_VALUE_ART!=='undefined'?DICE_VALUE_ART:'';
  const existing=new Map([...arena.querySelectorAll('.rux-die[data-did]')].map(el=>[el.dataset.did,el]));
  const alive=new Set();
  const sortedOrder=[...diceArr].sort((a,b)=>a.val-b.val||a.id-b.id);
  const rankMap=new Map(sortedOrder.map((d,idx)=>[d.id,idx]));

  for(const d of diceArr){
    const key=String(d.id);alive.add(key);
    let el=existing.get(key);
    if(!el){
      el=document.createElement('div');el.className='rux-die';el.dataset.did=key;
      el.innerHTML=(art?`<img class="rux-die-art" src="${art}" alt="">`:'')+`<span class="rux-die-val"></span>`;
      arena.appendChild(el);
    }
    const isSet=cnt[d.val]>=2;
    el.querySelector('.rux-die-val').textContent=String(d.val);
    el.style.setProperty('--set-col',cMap.get(d.val)||'#38bdf8');
    el.classList.toggle('is-set',isSet);
    el.classList.toggle('is-loose',!isSet);
    el.classList.toggle('aw-mod',!!d.awMod);
    const pickable=canAw&&awAvail>0&&d.val>1;
    el.classList.toggle('aw-pickable',pickable);
    el.classList.toggle('aw-sel',pickable&&awSel===d.id);
    el.dataset.a=pickable?'ruxPickDie':'';
    el.title=pickable?'클릭하여 어썸으로 눈금 낮추기':'';
    const pos=sortedSlotPos2D(rankMap.get(d.id)||0,diceArr.length,W,H);
    el.style.left=Math.round(pos.x)+'px';
    el.style.top=Math.round(pos.y)+'px';
    el.style.transform='rotate(0deg)';
  }
  for(const [k,el] of existing.entries())if(!alive.has(k))el.remove();
}

async function ensure3DScene(arena){
  if(RUX.scene3d&&RUX.scene3d.arena===arena)return RUX.scene3d;
  if(RUX.scene3d){RUX.scene3d.destroy();RUX.scene3d=null;}
  const THREE=await loadThree();
  if(!THREE||!arena?.isConnected)return null;
  try{
    const s3=new ThreeDiceTray(THREE,arena);
    s3.onDieClick=(did)=>{
      const a=activeRollActor(),st=getStash(a);
      if(!st||st.phase!=='sorted')return;
      const aw=num(B()?.entityCombat?.(a)?.awesome,0);
      const die=st.dice.find(x=>x.id===did);
      if(aw<=0||!die||die.val<=1)return;
      st.awSel=st.awSel===did?-1:did;
      paintRollTray(true);
    };
    RUX.scene3d=s3;
    return s3;
  }catch(e){
    console.warn('WebGL 3D tray unavailable, using 2D fallback:',e);
    return null;
  }
}

function popSingleSpikyDie(arena,die,px,py){
  if(!arena?.isConnected)return;
  const art=typeof DICE_VALUE_ART!=='undefined'?DICE_VALUE_ART:'';
  let el=arena.querySelector(`.rux-die[data-did="${die.id}"]`);
  if(!el){
    el=document.createElement('div');
    el.className='rux-die just-popped';
    el.dataset.did=String(die.id);
    el.innerHTML=(art?`<img class="rux-die-art" src="${art}" alt="">`:'')+`<span class="rux-die-val">${die.val}</span>`;
    el.style.left=Math.round(px)+'px';
    el.style.top=Math.round(py)+'px';
    arena.appendChild(el);
    try{window.__VPSfx?.('tick')}catch(_){}
  }
}

async function triggerRoll(actor){
  const d=oreData(),pb=poolBreakdown(actor);
  if(!d||!pb.total)return;
  const finalVals=Array.from({length:pb.total},()=>1+Math.floor(Math.random()*10));
  const dice=finalVals.map((fv,i)=>({id:i,val:fv,finalVal:fv,phase:'tossing',awMod:false}));
  const st={epoch:d.epoch,round:d.round,phase:'tossing',dice,awSel:-1};
  RUX.stashes[actor]=st;
  try{window.__VPSfx?.('dice')}catch(_){}
  paintRollTray(true);

  const arena=document.querySelector('#vpRuxTray .rux-arena');
  arena?.querySelectorAll('.rux-die').forEach(el=>el.remove());
  const s3=arena?await ensure3DScene(arena):null;
  if(s3){
    arena.classList.add('rolling-3d');
    s3.launchRoll(st.dice,
      (did,px,py)=>{
        if(getStash(actor)!==st)return;
        const die=st.dice.find(x=>x.id===did);
        if(die)popSingleSpikyDie(arena,die,px,py);
      },
      ()=>{
        if(getStash(actor)!==st)return;
        st.phase='sorted';
        for(const die of st.dice)die.phase='sorted';
        paintRollTray(true);autoCommit(actor,st);
      }
    );
  }else{
    setTimeout(()=>{
      if(getStash(actor)!==st)return;
      st.phase='sorted';
      for(const die of st.dice)die.phase='sorted';
      paintRollTray(true);autoCommit(actor,st);
    },900);
  }
}

/* No awesome left to spend: nothing to decide, so confirm the roll on its own */
function autoCommit(actor,st){
  setTimeout(()=>{
    if(getStash(actor)!==st||st.phase!=='sorted'||st.committing||!inRoll()||B()?.actorData?.(actor)?.rolled)return;
    if(num(B()?.entityCombat?.(actor)?.awesome,0)>0)return;
    void commitRoll(actor);
  },700);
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
  paintRollTray(true);autoCommit(actor,st);
}

function colorizeCutinSets(knownVals){
  const fx=document.getElementById('pl-dice-fx');
  if(!fx)return;
  const dies=[...fx.querySelectorAll('.dx-die')];
  const vals=Array.isArray(knownVals)&&knownVals.length===dies.length
    ?knownVals.map(Number)
    :dies.map(el=>Number(el.querySelector('.dx-value')?.textContent?.trim()));
  const {sets}=calcSets(vals.filter(Number.isFinite));
  const cMap=setColorMap(sets);
  dies.forEach((el,i)=>{
    const col=cMap.get(vals[i]);
    if(col){
      el.classList.add('rux-m');
      el.style.setProperty('--rux-mcol',col);
      el.style.setProperty('--dx-match',col);
    }else{
      el.classList.remove('rux-m');
    }
  });
}

let fxTrimTimer=0;
const cutinQueue=[];
let cutinBusy=false;
const seenRollKeys=new Set();
let seenRollScope='';

function runCutinQueue(){
  if(cutinBusy||!cutinQueue.length)return;
  const item=cutinQueue.shift();
  cutinBusy=true;
  try{
    if(typeof plPlayDice==='function'){
      plPlayDice({
        type:'dice',id:'rux_'+Date.now()+'_'+Math.random().toString(36).slice(2,5),t:Date.now(),who:item.nm,
        label:item.label||'굴림',
        dice:item.rawVals,
        matches:(item.sets||[]).map(s=>({...s,value:s.h})),
        verdict:(item.sets||[]).length?item.sets.map(s=>`${s.w}×${s.h}`).join(' · '):'일치 없음'
      });
      for(const ms of [0,120,420,820])setTimeout(()=>colorizeCutinSets(item.rawVals),ms);
      clearTimeout(fxTrimTimer);
      fxTrimTimer=setTimeout(()=>{
        const fx=document.getElementById('pl-dice-fx');
        if(fx)fx.remove();
        cutinBusy=false;
        if(cutinQueue.length)setTimeout(runCutinQueue,90);
      },2400);
      return;
    }
  }catch(_){}
  cutinBusy=false;
}

function triggerCleanCutin(nm,label,rawVals,sets){
  cutinQueue.push({nm,label,rawVals,sets});
  runCutinQueue();
}

function watchRemoteRolls(){
  const d=oreData();
  if(!d||!d.active){seenRollScope='';seenRollKeys.clear();return;}
  const scope=`${d.epoch||''}:${d.round||0}`;
  if(seenRollScope!==scope){
    seenRollScope=scope;
    seenRollKeys.clear();
    // Seed already-rolled actors on initial join/refresh so old rolls don't replay
    for(const [aid,rec] of Object.entries(d.actors||{})){
      if(rec?.rolled&&Array.isArray(rec.roll?.dice)&&rec.roll.dice.length)seenRollKeys.add(`${scope}:${aid}`);
    }
    return;
  }
  if(!['roll','resolve'].includes(d.phase))return;
  for(const [aid,rec] of Object.entries(d.actors||{})){
    if(!rec?.rolled||!Array.isArray(rec.roll?.dice)||!rec.roll.dice.length)continue;
    const k=`${scope}:${aid}`;
    if(seenRollKeys.has(k))continue;
    seenRollKeys.add(k);
    const nm=plBtFind(aid)?.name||rec.name||aid;
    const lbl=(rec.actions||[]).map(a=>a.label).join(' / ')||'굴림';
    const rawVals=[...rec.roll.dice].sort((a,b)=>a-b);
    const sets=Array.isArray(rec.roll.sets)?rec.roll.sets:calcSets(rawVals).sets;
    triggerCleanCutin(nm,lbl,rawVals,sets);
  }
}

async function commitRoll(actor){
  const st=getStash(actor),bridge=B(),rec=bridge?.actorData?.(actor);
  if(!st||!bridge||!rec||st.committing)return;
  st.committing=true;
  const rawVals=[...st.dice].sort((a,b)=>a.val-b.val).map(d=>d.val);
  const {sets}=calcSets(rawVals);
  const first=rec.actions?.[0];
  let ok=false;
  try{
    ok=await bridge.recordRoll(actor,{
      dice:rawVals,sets,widthShift:0,heightShift:0,
      key:first?.key||'',extraFast:0,power:0
    });
  }finally{st.committing=false;}
  if(ok){
    delete RUX.stashes[actor];
    RUX.selSet=sets.length?0:-1;
    const dNow=oreData();
    if(dNow)seenRollKeys.add(`${dNow.epoch||''}:${dNow.round||0}:${actor}`);
    const nm=plBtFind(actor)?.name||actor;
    triggerCleanCutin(nm,(rec.actions||[]).map(a=>a.label).join(' / ')||'굴림',rawVals,sets);
    toast?.('✔ 굴림 확정! 이제 세트를 행동에 배정해 주세요.');
    paintRollTray(true);
    paintLooseDiceUnderTokens();
  }
}

/* Render remaining / unassigned dice directly inside each rolled token right below its .tk2-nm nameplate */
function paintLooseDiceUnderTokens(){
  const toks=document.getElementById('btToks');
  // Clean up any legacy stage-level loose dice
  document.querySelectorAll('#btStage > .vp-rux-loose').forEach(el=>el.remove());
  if(!toks)return;
  if(!inPostDeclare()){
    toks.querySelectorAll('.vp-rux-loose').forEach(el=>el.remove());
    return;
  }
  const d=oreData(),actors=d?.actors||{},alive=new Set();
  for(const [id,rec] of Object.entries(actors)){
    if(!rec?.rolled||!Array.isArray(rec.roll?.dice)||!rec.roll.dice.length)continue;
    const tok=PL.tokEls?.get(id)||toks.querySelector(`[data-tid="${CSS.escape(id)}"]`);
    if(!tok||!tok.isConnected)continue;
    const rem=[...rec.roll.dice],sets=rec.roll.sets||[],usedIdx=new Set();
    for(const a of rec.actions||[]){
      if(a.setIndex!=null&&a.setIndex>=0)usedIdx.add(a.setIndex);
      if(Array.isArray(a.extraSets))for(const ei of a.extraSets)if(ei!=null&&ei>=0)usedIdx.add(ei);
    }
    for(const si of usedIdx){
      const s=sets[si];if(!s)continue;
      const h=s.naturalH??s.h;
      for(let k=0;k<s.w;k++){const pos=rem.indexOf(h);if(pos>=0)rem.splice(pos,1);}
    }
    rem.sort((a,b)=>a-b);
    if(!rem.length)continue;
    alive.add(id);
    let box=tok.querySelector(':scope > .vp-rux-loose');
    if(!box){box=document.createElement('div');box.className='vp-rux-loose';box.dataset.actor=id;tok.appendChild(box);}
    const html=rem.map(v=>`<span class="vp-rux-loose-die" title="남은 주사위 ${v}">${v}</span>`).join('');
    if(box._h!==html){box.innerHTML=html;box._h=html;}
  }
  toks.querySelectorAll('.vp-rux-loose').forEach(el=>{if(!alive.has(el.dataset.actor))el.remove();});
}

function paintGmBar(){
  let bar=document.getElementById('vpRuxGmBar');
  if(!bar){bar=document.createElement('div');bar.id='vpRuxGmBar';document.body.appendChild(bar);}
  const d=oreData(),ord=d?.order||[],declaring=!!(window.__VP_ORE_flowActive?.()&&d?.phase==='declare');
  bar.classList.toggle('declaring',declaring);
  if(!plIsGM()||!declaring&&!inRoll()){bar.classList.remove('on');return;}
  const name=id=>plBtFind(id)?.name||ord.find(o=>o.id===id)?.name||id;
  const draw=h=>{if(bar._h!==h){const keep=document.activeElement?.id==='vpRuxGmRoll';bar.innerHTML=h;bar._h=h;const inp=document.getElementById('vpRuxGmRoll');if(inp){inp.value=RUX.gmTxt||'';if(keep)inp.focus();}}bar.classList.add('on');};
  if(declaring){
    const left=ord.filter(o=>!d.actors?.[o.id]);
    if(!left.length){bar.classList.remove('on');return;}
    return draw(`<div class="rux-gm-stat">📝 선언 전: <b>${esc(left.map(o=>name(o.id)).join(', '))}</b></div>`+
      `<button type="button" class="rux-btn" data-a="ruxForcePhase">⏭ 미선언 ${left.length}명 대기 처리 · 굴림으로</button>`);
  }
  const rolledCnt=ord.filter(o=>d.actors?.[o.id]?.rolled).length;
  const allRolled=ord.length>0&&rolledCnt>=ord.length;
  const readyIds=B()?.readyActors?.()||[],who=activeRollActor(),rec=who?d.actors?.[who]:null;
  const waiting=ord.filter(o=>!d.actors?.[o.id]?.rolled||!isActorAssignDone(o.id)).length;
  draw((rec?`<div class="rux-gm-judge"><label for="vpRuxGmRoll">👑 ${esc(name(who))} 굴림 직접 정하기</label><div><input id="vpRuxGmRoll" autocomplete="off" placeholder="3x8, 2x5 또는 1 4 4 7" oninput="__VP_rux.gmTxt=this.value" onkeydown="if(event.key==='Enter')A.ruxGmRoll()"><button type="button" class="rux-btn" data-a="ruxGmRoll">확정</button><button type="button" class="rux-btn" data-a="ruxGmFail" title="세트 없음으로 확정">실패</button></div></div>`:'')+
    (readyIds.length?`<div class="rux-gm-stat">✅ 조정 완료: <b>${esc(readyIds.map(name).join(', '))}</b></div>`:'')+
    `<div class="rux-gm-stat">🎲 굴림 완료: <b>${rolledCnt} / ${ord.length}명</b>${allRolled?' · 처리 단계로 넘어갈 수 있어요':''}</div>`+
    `<button type="button" class="rux-btn pri" data-a="oreAdvance" ${allRolled?'':'disabled'}>▶ 처리 단계로 진행</button>`+
    (waiting?`<button type="button" class="rux-btn" data-a="ruxForcePhase">⏭ 기다리지 않고 처리 단계로</button>`:''));
}

function hasUnspentEnhance(actor,rec){
  const bridge=B(),sets=rec?.roll?.sets||[];
  for(const a of rec?.actions||[]){
    if(a.setIndex==null||a.setIndex<0||!sets[a.setIndex])continue;
    if(!['useful','guard','defense'].includes(a.type))continue;
    const ex=bridge?.actionEx?.(actor,a)||{},eff=Math.max(0,num(ex['효과 강화'],0));
    if(eff<=0)continue;
    const areaG=['guard','defense'].includes(a.type)&&num(ex['범위'],0)>0;
    const ew=areaG?0:Math.min(eff,Math.max(0,num(a.mods?.enhanceW,0)));
    const eh=Math.min(eff-ew,Math.max(0,num(a.mods?.enhanceH,0)));
    if(ew+eh<eff)return true;
  }
  return false;
}

function isActorAssignDone(actor){
  const rec=B()?.actorData?.(actor);
  if(!rec?.rolled)return false;
  const sets=rec.roll?.sets||[];
  const acts=(rec.actions||[]).filter(a=>!['wait','item','stand'].includes(a.type));
  if(!sets.length||!acts.length)return true;
  const assignedCnt=acts.filter(a=>a.setIndex!=null&&a.setIndex>=0).length;
  if(assignedCnt<Math.min(sets.length,acts.length))return false;
  if(hasUnspentEnhance(actor,rec))return false;
  return true;
}

/* 폭 · 높이 · 위력 · 고속 보정 for one action (the same control the classic panel uses) */
function modPanelHtml(actor,rec,a){
  const inner=window.__VPActModHTML?.(actor,rec,a)||'';if(!inner)return '';
  const open=RUX.modOpen===a.id;
  return `<button type="button" class="rux-mini-btn rux-mod-tg" data-a="ruxModToggle" data-action="${esc(a.id)}" aria-expanded="${open}">🔧 보정 ${open?'▴':'▾'}</button>${open?inner:''}`;
}

function paintRollTab(actor){
  let tab=document.getElementById('vpRuxTab');
  if(!tab){tab=document.createElement('button');tab.type='button';tab.id='vpRuxTab';tab.dataset.a='ruxToggleTray';document.body.appendChild(tab);}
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
    if(RUX.scene3d){RUX.scene3d.destroy();RUX.scene3d=null;}
    return;
  }
  // Preload Three.js as soon as Roll phase opens!
  void loadThree();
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

  const ord=d.order||[];
  const gmTabsInner=plIsGM()
    ?ord.map(o=>`<button type="button" class="rux-gm-tab${o.id===actor?' on':''}${d.actors?.[o.id]?.rolled?' done':''}" data-a="ruxPickActor" data-id="${esc(o.id)}">${esc(plBtFind(o.id,M)?.name||o.id)}</button>`).join('')
    :'';

  const poolDesc=pb.noPool
    ?'굴림 없는 행동'
    :`기본 ${pb.base}d${pb.multi?` − 복수 ${pb.multi}d`:''}${pb.rally?` + 재정비 ${pb.rally}d`:''}${pb.down?' + 다운 1d':''}${pb.mod?` ${pb.mod>0?'+':'−'} 보정 ${Math.abs(pb.mod)}d`:''}${pb.usefulBonus?` ${pb.usefulBonus>0?'+':'−'} 유용 ${Math.abs(pb.usefulBonus)}d`:''} = ${pb.total}d`;

  let awHtml='',ctrlHtml='',assignHtml='';
  if(!rolled){
    if(!st){
      ctrlHtml=`<div class="rux-ctrls">`+
        (pb.total>0?`<button type="button" class="rux-btn pri" data-a="ruxRollNow">🎲 ${pb.total}d 굴리기</button>`:'')+
        (pb.canNoRoll?`<button type="button" class="rux-btn" data-a="ruxNoRoll">굴림 없는 행동 확정</button>`:'')+
        `</div>`;
    }else if(st.phase==='sorted'){
      if(st.awSel>=0&&aw>0){
        const die=st.dice.find(x=>x.id===st.awSel);
        if(die&&die.val>1){
          const curVals=new Set(st.dice.filter(x=>x.id!==die.id).map(x=>x.val));
          const vals=Array.from({length:die.val-1},(_,k)=>k+1);
          awHtml=`<div class="rux-aw-bar"><div class="rux-aw-bar-hd"><span>✨ 어썸 적용 — ${die.val} → 낮출 눈금</span><button type="button" class="rux-act-clear" data-a="ruxCancelAw">✕</button></div>`+
            `<div class="rux-aw-vals">${vals.map(v=>`<button type="button" class="rux-aw-val${curVals.has(v)?' match-hint':''}" data-a="ruxApplyAw" data-v="${v}">${v}</button>`).join('')}</div></div>`;
        }
      }else if(aw>0){
        awHtml=`<div class="rux-aw-bar"><div class="rux-aw-bar-hd"><span>✨ 어썸 ${aw} 보유 — 값을 클릭해 낮출 수 있어요</span></div></div>`;
      }
      const {sets}=calcSets(st.dice.map(x=>x.val));
      const setSummary=sets.length?sets.map(s=>`${s.w}×${s.h}`).join(', '):'일치 없음';
      ctrlHtml=`<div class="rux-ctrls"><button type="button" class="rux-btn gold" data-a="ruxCommitRoll">✔ 최종 굴림 확정 (${esc(setSummary)})</button></div>`;
    }else{
      ctrlHtml=`<div class="rux-ctrls"><button type="button" class="rux-btn pri" disabled>🎲 주사위 굴리는 중…</button></div>`;
    }
  }else{
    const sets=rec.roll?.sets||[];
    const cMap=setColorMap(sets);
    const usedBy=new Map();
    for(const a of rec.actions||[])if(a.setIndex!=null&&a.setIndex>=0)usedBy.set(a.setIndex,a.label);
    if(RUX.selSet>=sets.length)RUX.selSet=sets.length?0:-1;

    const setsHtml=sets.length
      ?sets.map((s,i)=>{
        const col=cMap.get(s.naturalH??s.h)||SET_COLORS[i%SET_COLORS.length];
        const used=usedBy.has(i);
        return `<button type="button" class="rux-set-card${RUX.selSet===i?' sel':''}${used?' used':''}" style="--set-col:${col}" data-a="ruxSelSet" data-i="${i}">`+
          `<b>${s.w}×${s.h}</b><small>${used?esc(usedBy.get(i)):'미배정'}</small></button>`;
      }).join('')
      :`<div style="font-size:11px;color:#94a3b8">일치 세트가 없어요.</div>`;

    const actsHtml=(rec.actions||[]).map((a,i)=>{
      const si=a.setIndex,hasSet=si!=null&&si>=0&&sets[si],s=hasSet?sets[si]:null;
      const col=s?(cMap.get(s.naturalH??s.h)||'#38bdf8'):'';
      const tName=a.target?(plBtFind(a.target,M)?.name||a.target):'대상 없음';
      const readyDrop=RUX.selSet>=0&&si!==RUX.selSet;
      const ex=bridge?.actionEx?.(actor,a)||{};
      const eff=Math.max(0,num(ex['효과 강화'],0));
      const recoil=Math.max(0,num(ex['반격 피해'],0));
      const flexMax=Math.max(0,num(ex['유연성'],0));
      const alwaysOk=!hasSet&&a.type==='useful'&&num(ex['항상 성공'],0)>0&&!sets.length&&bridge?.traitData?.(actor,a)?.ailment!=='현기증';
      const canEff=hasSet&&eff>0&&['useful','guard','defense'].includes(a.type);
      const areaG=['guard','defense'].includes(a.type)&&num(ex['범위'],0)>0;
      const ew=canEff&&!areaG?Math.min(eff,Math.max(0,num(a.mods?.enhanceW,0))):0;
      const eh=canEff?Math.min(eff-ew,Math.max(0,num(a.mods?.enhanceH,0))):0;
      const remEff=Math.max(0,eff-ew-eh);
      const flexVal=hasSet&&flexMax>0?num(a.mods?.flex,0):0;
      const effW=s?s.w+ew+flexVal:0,effH=s?Math.max(1,Math.min(10,s.h+eh*2-flexVal*2)):0;
      let pv=null;try{pv=hasSet?bridge?.queuePreview?.(actor,a):null;}catch(_){}
      const badgeTxt=pv&&pv.w>0&&pv.h>0?`${pv.w}×${pv.h}`:hasSet?((ew||eh||flexVal)?`${effW}×${effH}`:`${s.w}×${s.h}`):(si===-2?'2×1 (항상)':'미배정');
      const tagsHtml=(recoil?` <span style="color:#fda4af">⚡반격×${recoil}</span>`:'')+(eff&&!canEff?` <span style="color:#fde047">✦효과강화×${eff}</span>`:'')+(flexMax&&!hasSet?` <span style="color:#a5f3fc">⇄유연×${flexMax}</span>`:'');
      const effRow=canEff
        ?`<div class="rux-eff-bar">`+
          `<span class="rux-eff-lbl">✦ 효과 강화 <b>(${remEff}/${eff} 남음)</b></span>`+
          `<div class="rux-eff-ctrls">`+
            (!areaG?`<span>폭+${ew} <button type="button" data-a="ruxEff" data-actor="${esc(actor)}" data-action="${esc(a.id)}" data-f="enhanceW" data-d="-1" ${ew<=0?'disabled':''}>−</button><button type="button" data-a="ruxEff" data-actor="${esc(actor)}" data-action="${esc(a.id)}" data-f="enhanceW" data-d="1" ${remEff<=0?'disabled':''}>+</button></span>`:'')+
            `<span>높이+${eh*2} <button type="button" data-a="ruxEff" data-actor="${esc(actor)}" data-action="${esc(a.id)}" data-f="enhanceH" data-d="-1" ${eh<=0?'disabled':''}>−</button><button type="button" data-a="ruxEff" data-actor="${esc(actor)}" data-action="${esc(a.id)}" data-f="enhanceH" data-d="1" ${remEff<=0?'disabled':''}>+</button></span>`+
          `</div>`+
        `</div>`
        :'';
      const flexRow=hasSet&&flexMax>0
        ?`<div class="rux-eff-bar"><span class="rux-eff-lbl">⇄ 유연성 <b>(높이−2 ↔ 폭+1)</b></span><div class="rux-eff-ctrls"><span>${flexVal>=0?'+':''}${flexVal} <button type="button" data-a="ruxFlex" data-actor="${esc(actor)}" data-action="${esc(a.id)}" data-v="${flexVal-1}" ${flexVal<=-flexMax?'disabled':''}>−</button><button type="button" data-a="ruxFlex" data-actor="${esc(actor)}" data-action="${esc(a.id)}" data-v="${flexVal+1}" ${flexVal>=flexMax?'disabled':''}>+</button></span></div></div>`
        :'';
      const alwaysRow=alwaysOk
        ?`<div class="rux-eff-bar"><span class="rux-eff-lbl">✨ 항상 성공 가능</span><button type="button" class="rux-mini-btn" data-a="ruxAlways" data-actor="${esc(actor)}" data-action="${esc(a.id)}">2×1 배정</button></div>`
        :'';
      return `<div class="rux-act-wrap"><div class="rux-act-row${readyDrop?' ready-drop':''}" data-a="ruxAssignAct" data-action="${esc(a.id)}" title="선택한 세트를 이 행동에 배정">`+
        `<div><b>${i+1}. ${esc(a.label)}</b><small>→ ${esc(tName)}${tagsHtml}</small></div>`+
        `<div style="display:flex;align-items:center;gap:4px">`+
          `<span class="rux-act-badge${hasSet||si===-2?' assigned':''}" ${col?`style="--set-col:${col}"`:''}>${badgeTxt}</span>`+
          (hasSet||si===-2?`<button type="button" class="rux-act-clear" data-a="ruxUnassignAct" data-action="${esc(a.id)}" title="배정 해제">✕</button>`:'')+
        `</div></div>${effRow}${flexRow}${alwaysRow}${hasSet?modPanelHtml(actor,rec,a):''}</div>`;
    }).join('');

    assignHtml=`<div class="rux-sec-hd"><span>1. 배정할 세트 선택</span><small>${sets.length}개 세트</small></div>`+
      `<div class="rux-sets">${setsHtml}</div>`+
      `<div class="rux-sec-hd"><span>2. 행동 클릭으로 세트 배정</span><small>행동바에 즉시 반영</small></div>`+
      `<div class="rux-acts">${actsHtml}</div>`+
      (actor===bridge?.ownActor?.()?(()=>{const on=bridge.readyActors?.().includes(actor);return `<div class="rux-ctrls"><button type="button" class="rux-btn${on?'':' gold'}" data-a="vpReadyToggle">${on?'✅ 조정 완료 · GM에게 알림 (취소)':'✔ 조정 완료 — GM에게 알리기'}</button></div>`;})():'');
  }

  let arena=tray.querySelector('.rux-arena');
  const prevActor=tray.dataset.actor;
  if(!arena){
    tray.innerHTML=`<div class="rux-hd"><div><div class="rux-hd-who">${esc(nm)} · 굴림</div><div class="rux-hd-sub">${esc(poolDesc)}</div></div><div class="rux-hd-r"><span class="rux-aw-pill">✨ 어썸 ${aw}</span><button type="button" class="rux-fold-btn" data-a="ruxToggleTray" title="트레이 접기">◀ 접기</button></div></div>`+
      `<div class="rux-gm-tabs">${gmTabsInner}</div><div class="rux-arena"></div><div class="rux-dyn"></div>`;
    arena=tray.querySelector('.rux-arena');
  }else{
    tray.querySelector('.rux-hd-who').textContent=`${nm} · 굴림`;
    tray.querySelector('.rux-hd-sub').textContent=poolDesc;
    tray.querySelector('.rux-aw-pill').textContent=`✨ 어썸 ${aw}`;
    const tabsEl=tray.querySelector('.rux-gm-tabs');
    if(tabsEl)tabsEl.innerHTML=gmTabsInner;
  }
  tray.dataset.actor=actor;
  tray.dataset.rolled=String(rolled);
  const dyn=tray.querySelector('.rux-dyn');
  if(dyn)dyn.innerHTML=awHtml+ctrlHtml+assignHtml;

  // Sync 3D rolling -> spiky starburst sorted dice inside .rux-arena!
  if(!rolled&&!st){
    arena.classList.remove('rolling-3d');
    if(RUX.scene3d)RUX.scene3d.clearBodies();
    arena.querySelectorAll('.rux-die').forEach(el=>el.remove());
    if(!arena.querySelector('.rux-arena-empty')){
      const em=document.createElement('div');em.className='rux-arena-empty';
      em.innerHTML=`<div>🎲 <b>${pb.total}d</b> 주사위 준비 완료</div><div style="opacity:.75;font-size:11px">굴리면 주사위가 굴러간 뒤 오름차순으로 정렬돼요.</div>`;
      arena.appendChild(em);
    }else{
      arena.querySelector('.rux-arena-empty b').textContent=`${pb.total}d`;
    }
  }else if(!rolled&&st){
    arena.querySelector('.rux-arena-empty')?.remove();
    if(st.phase==='sorted'){
      arena.classList.remove('rolling-3d');
      renderArenaSpikyDice(arena,st.dice,aw,st.awSel,true);
    }
  }else if(rolled){
    arena.classList.remove('rolling-3d');
    if(RUX.scene3d)RUX.scene3d.clearBodies();
    arena.querySelector('.rux-arena-empty')?.remove();
    const vals=rec.roll?.dice||[];
    if(vals.length){
      const diceObjs=vals.map((v,i)=>({id:i,val:v,phase:'sorted',awMod:false}));
      renderArenaSpikyDice(arena,diceObjs,0,-1,false);
    }else{
      arena.querySelectorAll('.rux-die').forEach(el=>el.remove());
      if(!arena.querySelector('.rux-arena-empty')){
        const em=document.createElement('div');em.className='rux-arena-empty';
        em.innerHTML='<div>✔ 굴림 없는 행동으로 확정됨</div>';
        arena.appendChild(em);
      }
    }
  }
}

/* Actions */
A.ruxToggleTray=()=>{RUX.folded=!RUX.folded;paintRollTray(true);};
A.ruxEff=async e=>{
  if(!e?.dataset)return;
  await B()?.setEnhance?.(e.dataset.actor,e.dataset.action,e.dataset.f,Number(e.dataset.d||0));
  paintRollTray(true);
};
A.ruxFlex=async e=>{
  if(!e?.dataset)return;
  await A.oreFlex?.({dataset:{actor:e.dataset.actor,action:e.dataset.action},value:String(e.dataset.v)});
  paintRollTray(true);
};
A.ruxAlways=async e=>{
  if(!e?.dataset)return;
  await B()?.assign?.({dataset:{id:e.dataset.actor,action:e.dataset.action,slot:0},value:'-2'});
  paintRollTray(true);
};
A.ruxModToggle=e=>{const id=String(e?.dataset?.action||'');RUX.modOpen=RUX.modOpen===id?'':id;paintRollTray(true);};
A.ruxForcePhase=()=>{
  const ph=oreData()?.phase;
  if(confirm(ph==='declare'?'선언하지 않은 전투원을 모두 대기로 두고 굴림 단계로 넘길까?':'굴리지 않은 전투원은 세트 없음(실패), 배정하지 않은 행동은 미배정으로 두고 처리 단계로 넘길까?'))void B()?.gmForcePhase?.();
};
A.ruxGmRoll=async()=>{
  const a=activeRollActor();if(!a)return;
  if(await B()?.gmSetRoll?.(a,RUX.gmTxt||'')){RUX.gmTxt='';delete RUX.stashes[a];RUX.selSet=0;const i=document.getElementById('vpRuxGmRoll');if(i)i.value='';paintRollTray(true);}
};
A.ruxGmFail=async()=>{const a=activeRollActor();if(a&&await B()?.gmSetRoll?.(a,null)){delete RUX.stashes[a];paintRollTray(true);}};
A.vpReadyToggle=async()=>{const b=B(),me=b?.ownActor?.();if(!me)return;const on=!b.readyActors().includes(me);if(await b.setReady(on))toast?.(on?'✅ GM에게 조정 완료를 알렸어요':'조정 완료를 취소했어요');};
/* GM side: say it once when a new signal arrives */
const seenReady=new Set();
function watchReady(){
  const b=B(),d=oreData();if(!d||!plIsGM())return;
  for(const id of b.readyActors?.()||[]){const k=d.epoch+':'+id+':'+d.ready[id].key+':'+d.ready[id].at;if(seenReady.has(k))continue;seenReady.add(k);
    if(Date.now()-num(d.ready[id].at,0)<20000){toast?.(`✅ ${plBtFind(id)?.name||id} 조정 완료`);try{window.__VPSfx?.('cursor')}catch(_){}}}
}
A.ruxPickActor=e=>{
  const id=String(e?.dataset?.id||'');if(!id)return;
  RUX.gmActor=id;RUX.selSet=-1;RUX.folded=false;
  paintRollTray(true);
};
A.ruxRollNow=()=>{const a=activeRollActor();if(a)void triggerRoll(a);};
A.ruxPickDie=e=>{
  const a=activeRollActor(),st=getStash(a);if(!st||st.phase!=='sorted')return;
  const did=Number(e?.dataset?.did);
  st.awSel=st.awSel===did?-1:did;
  paintRollTray(true);
};
A.ruxCancelAw=()=>{const a=activeRollActor(),st=getStash(a);if(st){st.awSel=-1;paintRollTray(true);}};
A.ruxApplyAw=e=>{const a=activeRollActor(),v=Number(e?.dataset?.v);if(a&&v)void applyAwesomeToDie(a,v);};
A.ruxCommitRoll=()=>{const a=activeRollActor();if(a)void commitRoll(a);};
A.ruxNoRoll=async()=>{
  const a=activeRollActor(),bridge=B(),rec=a&&bridge?.actorData?.(a);
  if(!a||!rec||rec.rolled)return;
  const pb=poolBreakdown(a);
  if(!pb.canNoRoll){
    toast?.('선언한 행동에는 실제 굴림이 필요해요',1);return;
  }
  const ok=await bridge.recordRoll(a,{noRoll:true,dice:[],sets:[]});
  if(ok){
    delete RUX.stashes[a];
    toast?.('✔ 굴림 없는 행동으로 확정했어요');
    paintRollTray(true);
    paintLooseDiceUnderTokens();
    const d=oreData(),fk=`${d?.epoch}:${d?.round}:${a}`;
    if(!plIsGM()&&RUX.autoFoldKey!==fk){
      RUX.autoFoldKey=fk;
      setTimeout(()=>{if(inRoll()){RUX.folded=true;paintRollTray(true);}},460);
    }
  }
};
A.ruxSelSet=e=>{const i=Number(e?.dataset?.i);RUX.selSet=RUX.selSet===i?-1:i;paintRollTray(true);};
A.ruxAssignAct=async e=>{
  const a=activeRollActor(),actId=String(e?.dataset?.action||'');
  if(!a||!actId||RUX.selSet<0)return;
  await B()?.assign?.({dataset:{id:a,action:actId,slot:'0'},value:String(RUX.selSet)});
  paintRollTray(true);
  paintLooseDiceUnderTokens();
  for(const ms of [80,260,560])setTimeout(paintLooseDiceUnderTokens,ms);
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
  for(const ms of [80,260,560])setTimeout(paintLooseDiceUnderTokens,ms);
};

if(typeof plBattlePaint==='function'){
  const origPaint=plBattlePaint;
  plBattlePaint=function(){
    const r=origPaint.apply(this,arguments);
    try{watchReady();watchRemoteRolls();paintRollTray(false)}catch(e){console.warn('vp-rux',e)}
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
addEventListener('resize',()=>{paintLooseDiceUnderTokens();RUX.scene3d?.resize();});

/* Shorten auto-dismiss of original #pl-dice-fx cut-in during Roll/Resolve */
if(typeof window.plPlayDice==='function'){
  const origPlayDice=window.plPlayDice;
  window.plPlayDice=function(pkt){
    const out=origPlayDice.apply(this,arguments);
    if(inPostDeclare()){
      const vals=Array.isArray(pkt?.dice)?pkt.dice:null;
      for(const ms of [0,120,420,820])setTimeout(()=>colorizeCutinSets(vals),ms);
      clearTimeout(fxTrimTimer);
      fxTrimTimer=setTimeout(()=>{document.getElementById('pl-dice-fx')?.remove();},2400);
    }
    return out;
  };
}

window.__VP_rux=RUX;
})();

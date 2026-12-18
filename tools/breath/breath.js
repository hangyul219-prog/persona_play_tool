/* ================= breathing: every character picture is drawn on a 16x32 WebGL mesh that breathes ================= */
// art is uploaded by players, so everything is automatic: the body's alpha box gives feet (h=0) and head top (h=1).
// feet stay put, the body above the hips lifts on the inhale, the chest widens a hair, head/shoulders follow a little late.
// at mid-breath (phase 0 and pi) every vertex is at rest, so the picture equals the source exactly.
// one shared WebGL context renders each figure, then it is copied into a plain 2D canvas next to the <img>;
// the <img> stays in place (invisible) so clicks, HFX silhouettes and layout keep working.
const BR={sel:'#units .spr .bob>img,#stagein .slot .bre>img,#tkStage .tk-fig:not(.pt)>img',NX:16,NY:32,
 gl:null,cv:null,fail:false,L:{},n:0,tex:new Map(),info:new Map(),list:new Map(),raf:0,last:0,at:null,
 VS:`attribute vec2 p;uniform vec4 R,B;uniform vec2 C;uniform float S,Sh,A,W,K,D;varying vec2 v;
  void main(){v=p;float bh=max(.05,B.w-B.y),h=clamp((B.w-p.y)/bh,0.,1.3),hp=bh*R.w;vec2 q=R.xy+p*R.zw;
   float lag=D*smoothstep(.72,.92,h),up=mix(1.,smoothstep(.38,.6,h),D);
   q.y-=A*hp*up*mix(S,Sh,lag);
   float cx=R.x+(B.x+B.z)*.5*R.z;q.x+=(q.x-cx)*W*D*S*exp(-pow((h-.6)/.13,2.));
   q.x+=K*D*h*h*hp;
   gl_Position=vec4(q.x/C.x*2.-1.,1.-q.y/C.y*2.,0,1);}`,
 FS:`precision mediump float;varying vec2 v;uniform sampler2D T;void main(){gl_FragColor=texture2D(T,v);}`,
 rm:matchMedia('(prefers-reduced-motion:reduce)'),
 offs(){if(this._offSet)return this._offSet;try{const a=JSON.parse(localStorage.getItem('br.off')||'[]');return this._offSet=new Set(Array.isArray(a)?a:[])}catch{return this._offSet=new Set()}},
 setOff(k,off){if(!k)return;const s=this.offs();off?s.add(k):s.delete(k);try{localStorage.setItem('br.off',JSON.stringify([...s]))}catch{}this.scan()},
 isOff(k){return this.offs().has(k)},
 key(im){const s=im.closest('.spr');if(s){const k=s.dataset.k||'';return typeof CH!=='undefined'&&CH[k]?'c:'+k:k}
  const w=im.closest('[data-who]');if(w)return w.dataset.who;return im.closest('.tk-fig')?.dataset.k||im.dataset.img||''},
 init(){if(this.gl||this.fail)return!!this.gl;try{const cv=document.createElement('canvas'),gl=cv.getContext('webgl',{premultipliedAlpha:true,alpha:true,preserveDrawingBuffer:true,antialias:false});if(!gl)throw 0;
   const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw gl.getShaderInfoLog(o);return o},pr=gl.createProgram();
   gl.attachShader(pr,sh(gl.VERTEX_SHADER,this.VS));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,this.FS));gl.linkProgram(pr);if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw 'link';gl.useProgram(pr);
   const V=[],I=[],X=this.NX,Y=this.NY;for(let j=0;j<=Y;j++)for(let i=0;i<=X;i++)V.push(i/X,j/Y);
   for(let j=0;j<Y;j++)for(let i=0;i<X;i++){const a=j*(X+1)+i,b=a+1,c=a+X+1,d=c+1;I.push(a,b,c,b,d,c)}
   gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(V),gl.STATIC_DRAW);
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(I),gl.STATIC_DRAW);this.n=I.length;
   const pl=gl.getAttribLocation(pr,'p');gl.enableVertexAttribArray(pl);gl.vertexAttribPointer(pl,2,gl.FLOAT,false,0,0);
   for(const k of['R','B','C','S','Sh','A','W','K','D','T'])this.L[k]=gl.getUniformLocation(pr,k);
   gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
   cv.addEventListener('webglcontextlost',e=>{e.preventDefault();this.fail=true;this.gl=null;this.off()});
   Object.assign(this,{gl,cv});return true}catch(e){console.warn('breath: WebGL off',e);this.fail=true;return false}},
 // alpha box + "has transparency" from a small copy of the picture (cached per source)
 look(im){const src=im.currentSrc||im.src;let r=this.info.get(src);if(r)return r;r={bad:true};
  try{const w=im.naturalWidth,h=im.naturalHeight,k=Math.min(1,160/Math.max(w,h)),sw=Math.max(1,Math.round(w*k)),sh=Math.max(1,Math.round(h*k));
   const c=document.createElement('canvas');c.width=sw;c.height=sh;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0,sw,sh);const d=g.getImageData(0,0,sw,sh).data;
   let x0=sw,y0=sh,x1=-1,y1=-1,clear=0;for(let y=0;y<sh;y++)for(let x=0;x<sw;x++){if(d[(y*sw+x)*4+3]>16){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}else clear++}
   r=x1<0?{bad:true}:{op:clear<sw*sh*.03,b:[x0/sw,y0/sh,(x1+1)/sw,(y1+1)/sh]}}catch{}// unreadable art: left alone
  this.info.set(src,r);if(this.info.size>96){this.info.delete(this.info.keys().next().value)}return r},
 texOf(im){const gl=this.gl,src=im.currentSrc||im.src;let t=this.tex.get(src);if(t)return t;t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
  for(const[k,v]of[[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
  // big uploads are downscaled to what the screen can show (2x the figure's box, at most 2048)
  let up=im;const m=Math.max(im.naturalWidth,im.naturalHeight);if(m>2048){const k=2048/m,c=document.createElement('canvas');c.width=Math.round(im.naturalWidth*k);c.height=Math.round(im.naturalHeight*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);up=c}
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,up);this.tex.set(src,t);if(this.tex.size>48){const[k0,t0]=this.tex.entries().next().value;gl.deleteTexture(t0);this.tex.delete(k0)}return t},
 // which pictures get a mesh right now
 scan(){if(this.rm.matches||localStorage.getItem('br.all')==='0'||(typeof VOL!=='undefined'&&VOL.fx===false)){this.off();return}
  const seen=new Set;for(const im of document.querySelectorAll(this.sel)){if(!im.complete||!im.naturalWidth||im.closest('.spr.flying'))continue;
   const k=this.key(im);if(this.isOff(k))continue;const inf=this.look(im);if(inf.bad)continue;if(!this.init())return;seen.add(im);
   let e=this.list.get(im);if(!e){const foe=!!im.closest('.spr.foe'),cv=document.createElement('canvas');cv.className='br-cv';cv.setAttribute('aria-hidden','true');
     e={im,cv,ctx:cv.getContext('2d'),k,foe,T:(foe?4800:3500)+Math.random()*(foe?1400:1000),ph:Math.random()*6.283,bend:null};this.list.set(im,e)}
   if(e.cv.previousElementSibling!==im)im.after(e.cv);e.inf=inf;
   im.classList.add('br-img');im.parentElement.classList.add('br-host');
   const cs=getComputedStyle(im);e.fit=cs.objectFit;e.pos=cs.objectPosition;const fl=cs.filter==='none'?'':cs.filter;if(e._fl!==fl){e._fl=fl;e.cv.style.filter=fl}e.tf=cs.transform==='none'?'':cs.transform;e.org=cs.transformOrigin}
  for(const[im,e]of this.list)if(!seen.has(im))this.drop(e);
  if(this.list.size&&!this.raf&&!document.hidden)this.raf=requestAnimationFrame(t=>this.frame(t))},
 drop(e){e.cv.remove();e.im.classList.remove('br-img');if(e.im.parentElement&&![...e.im.parentElement.children].some(x=>x!==e.im&&x.classList?.contains('br-img')))e.im.parentElement.classList.remove('br-host');this.list.delete(e.im)},
 off(){for(const e of[...this.list.values()])this.drop(e)},
 // where the picture's pixels sit inside the <img> box (object-fit / object-position)
 rect(e,w,h){const im=e.im,nw=im.naturalWidth,nh=im.naturalHeight;let sx=w/nw,sy=h/nh;
  if(e.fit==='contain'||e.fit==='scale-down'){sx=sy=Math.min(sx,sy);if(e.fit==='scale-down')sx=sy=Math.min(1,sx)}else if(e.fit==='cover')sx=sy=Math.max(sx,sy);else if(e.fit==='none')sx=sy=1;
  const cw=nw*sx,ch=nh*sy,p=(e.pos||'50% 50%').split(' '),f=(s,free)=>s.endsWith('%')?parseFloat(s)/100*free:parseFloat(s)||free/2;
  return[f(p[0]||'50%',w-cw),f(p[1]||'50%',h-ch),cw,ch]},
 hit(im,dir,p){const e=im&&this.list.get(im);if(e)e.bend={t0:performance.now(),dir,amp:.045*Math.min(1.2,Math.max(.4,p||1))}},
 frame(now){this.raf=0;if(!this.gl||!this.list.size||document.hidden)return;this.raf=requestAnimationFrame(t=>this.frame(t));if(now-this.last<30)return;this.last=now;
  const gl=this.gl,L=this.L,dpr=Math.min(2,devicePixelRatio||1),tm=this.at??now,jobs=[];
  for(const e of [...this.list.values()]){const im=e.im;if(!im.isConnected){this.drop(e);continue}
   // a picture swapped to a new src that is still loading keeps its last frame: texOf caches per src, and an upload
   // of an unloaded image is an incomplete texture that WebGL draws solid black for as long as that src lives
   const w=im.offsetWidth,h=im.offsetHeight;if(w<4||h<4||!im.complete||!im.naturalWidth)continue;
   jobs.push({e,im,w,h,ol:im.offsetLeft,ot:im.offsetTop,still:!!im.closest('.spr.down'),src:im.currentSrc||im.src})}
  for(const{e,im,w,h,ol,ot,still,src}of jobs){
   const px=Math.round(h*.08),pt=Math.round(h*.05),W=Math.round((w+px*2)*dpr),H=Math.round((h+pt)*dpr);
   const cv=e.cv,s=cv.style,resized=cv.width!==W||cv.height!==H;if(resized){cv.width=W;cv.height=H}
   const st=e._st||(e._st={}),sl=ol-px+'px',stop=ot-pt+'px',sw=w+px*2+'px',sh=h+pt+'px';
   if(st.l!==sl){st.l=sl;s.left=sl}if(st.t!==stop){st.t=stop;s.top=stop}if(st.w!==sw){st.w=sw;s.width=sw}if(st.h!==sh){st.h=sh;s.height=sh}
   if(e.tf){const o=e.org.split(' '),org=`${parseFloat(o[0])+px}px ${parseFloat(o[1])+pt}px`;if(st.tf!==e.tf){st.tf=e.tf;s.transform=e.tf}if(st.org!==org){st.org=org;s.transformOrigin=org}}
   else if(st.tf){st.tf='';s.transform=''}
   if(still&&!e.bend&&!resized&&e._stillSrc===src)continue;
   if(this.cv.width<W||this.cv.height<H){this.cv.width=Math.max(this.cv.width,W);this.cv.height=Math.max(this.cv.height,H)}
   const ph=still?0:e.ph+tm/e.T*6.2832,lp=ph-.55*Math.sin(ph)**2;// head phase: same zeros as the body (0, pi), late in between
   let K=0;if(e.bend){const a=now-e.bend.t0;if(a>1400)e.bend=null;else K=e.bend.dir*e.bend.amp*Math.exp(-a/150)*Math.cos(a/60)}
   const[rx,ry,rw,rh]=this.rect(e,w,h),D=e.inf.op?0:1;
   gl.viewport(0,0,W,H);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
   gl.uniform2f(L.C,W,H);gl.uniform4f(L.R,(rx+px)*dpr,(ry+pt)*dpr,rw*dpr,rh*dpr);gl.uniform4f(L.B,...e.inf.b);
   gl.uniform1f(L.S,Math.sin(ph));gl.uniform1f(L.Sh,Math.sin(lp));gl.uniform1f(L.A,D?(e.foe?.011:.0075):.004);gl.uniform1f(L.W,e.foe?.012:.008);gl.uniform1f(L.K,K);gl.uniform1f(L.D,D);
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.texOf(im));gl.uniform1i(L.T,0);gl.drawElements(gl.TRIANGLES,this.n,gl.UNSIGNED_SHORT,0);
   e.ctx.clearRect(0,0,W,H);e.ctx.drawImage(this.cv,0,this.cv.height-H,W,H,0,0,W,H);
   e._stillSrc=still&&!e.bend?src:''}},
 // for checks: what each figure is doing
 state(){return[...this.list.values()].map(e=>({k:e.k,mode:e.inf.op?'bob':'deform',foe:e.foe,T:Math.round(e.T)}))}};
setInterval(()=>BR.scan(),600);BR.rm.addEventListener?.('change',()=>BR.scan());
window.addEventListener('storage',e=>{if(e.key==='br.off'){BR._offSet=null;BR.scan()}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&BR.list.size&&!BR.raf)BR.raf=requestAnimationFrame(t=>BR.frame(t))});
// a hit bends the body away from the blow and it springs back (HFX keeps its own translate shake on .body)
if(typeof HFX!=='undefined'){const h0=HFX.hit;HFX.hit=function(el,u,d){const r=h0.apply(this,arguments);try{if(r)BR.hit(el.querySelector('.bob>img'),(u.pc||u.ally)?-1:1,Math.abs(d)/Math.max(1,u.max||1)*3)}catch{}return r}}
// Alt+click on a figure: breathing off/on for that character (kept in this browser)
document.addEventListener('click',e=>{if(!e.altKey)return;const im=e.target.closest?.(BR.sel.split(',').map(s=>s.replace(/>img$/,'')).join(','))?.querySelector('img');if(!im)return;
 const k=BR.key(im),off=!BR.isOff(k);BR.setOff(k,off);if(typeof toast==='function')toast(off?'이 캐릭터 숨쉬기 끄기':'이 캐릭터 숨쉬기 켜기');e.preventDefault();e.stopPropagation()},true);
/* ================= end breathing */

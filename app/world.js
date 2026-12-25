// Everything around the model that is not in the pack: slab and ground, sky, palms and trees.
// createWorld(shade, base) -> {group, update(dt), setSway(b), stats()}
import * as THREE from 'three';
const {sin,cos,PI,pow,sqrt,max,min}=Math,rnd=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296},V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z),deg=PI/180;
const geo=(P,N,T,U,I)=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));g.setAttribute('tint',new THREE.Float32BufferAttribute(T,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));g.setIndex(I);return g};
// crown of a royal palm: 15 to 18 fronds, each a folded strip of two sides ; origin = foot of the green shaft. half = every second frond only
function crown(seed,seg,half){const r=rnd(seed),P=[],N=[],T=[],U=[],I=[],up=V(0,1,0),C=V(0,1.5,0),n=15+Math.floor(r()*4),old=1+(r()<.5?1:0);
 for(let f=0;f<n+old;f++){const dead=f>=n,age=dead?1:f/(n-1),az=f*2.39996+r()*.4;let e0,tip;if(dead){e0=-(58+14*r())*deg;tip=-(2.6+.8*r())}else if(age<.28){e0=(48+14*r())*deg;tip=.6+.9*r()}else if(age<.7){e0=(18+16*r())*deg;tip=-(.3+.7*r())}else{e0=-(15+30*r())*deg;tip=-(.9+1.3*r())}
  const L=(3.2+r())*1.18,d=max(0,sin(e0)-tip/L),h=V(cos(az),0,sin(az)),W0=.62+.3*r(),lv=.85+.3*r(),phi=[(30+20*r()+(dead?20:0))*deg,(28+20*r())*deg],q=dead?[2.1,1.35,1.3]:[lv,lv,lv];if(half&&f%2)continue;const wide=half?1.35:1;
  const ra=t=>C.clone().addScaledVector(h,L*t*cos(e0)*(1-.1*t)).addScaledVector(up,L*t*sin(e0)-d*L*t*t);
  for(const s of[0,1]){const b=P.length/3;for(let k=0;k<=seg;k++){const t=k/seg,p=ra(t),tg=ra(min(1,t+.02)).sub(ra(max(0,t-.02))).normalize(),sr=V().crossVectors(tg,up).normalize(),ul=V().crossVectors(sr,tg).normalize(),lf=sr.clone().multiplyScalar((s?1:-1)*cos(phi[s])).addScaledVector(ul,-sin(phi[s])).addScaledVector(tg,.3).normalize(),e=p.clone().addScaledVector(lf,W0*wide*pow(sin(PI*(.05+.9*t)),.65)),m=V().crossVectors(tg,lf).normalize();if(m.y<0)m.negate();m.addScaledVector(p.clone().sub(C).setY(.4).normalize(),.5).normalize();
    P.push(p.x,p.y,p.z,e.x,e.y,e.z);N.push(m.x,m.y,m.z,m.x,m.y,m.z);T.push(...q,...q);U.push(.004,.995-.99*t,.488,.995-.99*t);if(k<seg)I.push(b+k*2,b+k*2+2,b+k*2+1,b+k*2+1,b+k*2+2,b+k*2+3)}}}
 return geo(P,N,T,U,I)}
// body of rings: [[radius, height, r, g, b], ..]
function lathe(rows,n){const P=[],N=[],T=[],U=[],I=[];rows.forEach((o,i)=>{for(let j=0;j<=n;j++){const a=j/n*2*PI;P.push(cos(a)*o[0],o[1],sin(a)*o[0]);N.push(cos(a),0,sin(a));T.push(o[2],o[3],o[4]);U.push(0,0);if(i&&j<n){const b=i*(n+1)+j,c=b-n-1;I.push(c,b,c+1,c+1,b,b+1)}}});return geo(P,N,T,U,I)}
// crown of a tree out of cards, unit height and unit radius ; round = broad crown, otherwise a column that narrows upward
function cards(seed,round){const r=rnd(seed),P=[],N=[],T=[],U=[],I=[],R=y=>round?sqrt(max(.05,1-((y-.5)/.56)**2)):(y<.3?.75+y*.8:1-.8*(y-.3)/.7),L=round?9:14;
 const quad=(c,a,b,n,l)=>{const k=P.length/3,u=.52+r()*.1,w=.36;for(const[s,t]of[[-1,-1],[1,-1],[-1,1],[1,1]]){P.push(c.x+a.x*s+b.x*t,c.y+a.y*s+b.y*t,c.z+a.z*s+b.z*t);N.push(n.x,n.y,n.z);T.push(l,l,l);U.push(u+(s+1)/2*w,.98-(t+1)/2*.96)}I.push(k,k+1,k+2,k+2,k+1,k+3)};
 for(let i=0;i<L;i++){const y=(i+.5)/L,q=R(y),h=1.35/L,m=round?9:5;for(let j=0;j<m;j++){const a=i*1.9+j/m*2*PI+r()*.6,ca=cos(a),sa=sin(a),o=round?.55+.45*r():.72,n=V(ca,round?1.2*(y-.35):.35,sa).normalize();quad(V(ca*q*o,y+(r()-.5)*h*.6,sa*q*o),V(-sa,0,ca).multiplyScalar(q*(round?.62:.72)),V(ca*(round?-.45:.10)*q,h,sa*(round?-.45:.10)*q),n,.62+.5*r()+.25*y)}
  quad(V(0,y,0),V(cos(i),0,sin(i)).multiplyScalar(q*.95),V(0,h,0),V(cos(i*2),.5,sin(i*2)).normalize(),.45)}
 return geo(P,N,T,U,I)}

export async function createWorld(shade,base='./'){
 const group=new THREE.Group();group.name='world';const U=shade.uniforms;
 // ---------- ground: the slab to the hoarding line, lower ground with the road behind it, out to 900 m
 {const line=[[27.2,55.8],[28.6,28.22],[30.21,8.94],[31.57,-7.14],[32.14,-13.75]],ext=(a,b,z)=>[a[0]+(b[0]-a[0])*(z-a[1])/(b[1]-a[1]),z],l=[ext(line[0],line[1],200),...line,ext(line[3],line[4],-200)],P=[],I=[],q=(a,b,c,d)=>{const k=P.length/3;P.push(...a,...b,...c,...d);I.push(k,k+1,k+2,k,k+2,k+3)},R=900,y=-.55;
  for(let i=0;i+1<l.length;i++){const[a,z0]=l[i],[b,z1]=l[i+1];q([-R,0,z0],[a+.12,0,z0],[b+.12,0,z1],[-R,0,z1]);q([a+.12,y,z0],[R,y,z0],[R,y,z1],[b+.12,y,z1])}q([-R,y,R],[R,y,R],[R,y,200],[-R,y,200]);q([-R,y,-200],[R,y,-200],[R,y,-R],[-R,y,-R]);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setIndex(I);const m=new THREE.Mesh(g,shade.yard);m.name='ground';m.renderOrder=5;group.add(m)}
 // ---------- sky: one triangle behind everything
 {const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));g.boundingSphere=new THREE.Sphere(V(),1e6);const m=new THREE.Mesh(g,shade.sky);m.frustumCulled=false;m.renderOrder=9;group.add(m)}
 // ---------- plants
 let trees=[];try{const r=await fetch(base+'data/trees.json');if(r.ok)trees=(await r.json()).trees}catch(e){console.warn('trees',e)}
 let atlas=null;try{const r=await fetch(base+'data/plants.json');if(r.ok)atlas=await r.json()}catch(e){console.warn('plants',e)}
 let tris=0;const sets=[],M=new THREE.Matrix4(),Q=new THREE.Quaternion(),E=new THREE.Euler(),put=(g,mat,dep,list,fn,near=0)=>{if(!list.length)return;const o=new THREE.InstancedMesh(g,mat,list.length);list.forEach((t,i)=>{fn(t);o.setMatrixAt(i,M)});o.computeBoundingSphere();group.add(o);tris+=g.index.count/3*list.length;
  // plants with a picture: the real shape only near the visitor, and always for the shadow
  if(near&&atlas){const s=new THREE.InstancedMesh(g,mat,list.length);s.instanceMatrix=o.instanceMatrix.clone();s.boundingSphere=o.boundingSphere;s.userData={depth:dep,shadowOnly:true};s.visible=false;group.add(s);sets.push({o,all:s.instanceMatrix,list,near,on:list.map(()=>true)})}else o.userData.depth=dep};
 const pal=trees.map((t,i)=>({k:t[0],x:t[1],y:t[2],z:t[3],h:t[4],r:t[5],a:t[6],l:t[7]*.6||0,i})),p=pal.filter(t=>t.k==='p'),near=t=>Math.hypot(t.x-4,t.z)<62,k=t=>.92+.16*((t.i*.618)%1);
 const at=(t,y,s,sy=s)=>{E.set(0,t.a,t.l,'ZYX');M.compose(V(t.x-t.l*(y-t.y),y,t.z),Q.setFromEuler(E),V(s,sy,s))};
 for(let f=0;f<5;f++)put(crown(101+53*f,8,false),shade.leaf,shade.leafDepth,p.filter(t=>near(t)&&t.i%5===f),t=>at(t,t.y+t.h-1.6,k(t)),14);
 for(let f=0;f<2;f++)put(crown(101+53*f,5,true),shade.leaf,shade.leafDepth,p.filter(t=>!near(t)&&t.i%2===f),t=>at(t,t.y+t.h-1.6,k(t)),14);
 const g=[.33,.32,.285],s=[.155,.21,.062];put(lathe([[.34,0,...g],[.27,.055,...g],[.25,.18,...g],[.28,.45,...g],[.24,.75,...g],[.21,1,...g]],10),shade.stem,shade.stemDepth,p,t=>at(t,t.y,k(t),t.h-1.55));
 put(lathe([[.21,0,...s],[.25,.12,...s],[.2,1.1,...s],[.11,1.65,...s],[.05,2.2,...s],[.012,3.3,.13,.19,.05]],8),shade.stem,shade.stemDepth,p,t=>at(t,t.y+t.h-1.6,k(t)));
 put(cards(7,false),shade.leaf,shade.leafDepth,pal.filter(t=>t.k==='c'),t=>at(t,t.y+1.1,t.r||1.2,t.h-1.1),7);put(cards(19,true),shade.leaf,shade.leafDepth,pal.filter(t=>t.k==='b'),t=>at(t,t.y+t.h*.34,t.r||3,t.h*.66),1.5);
 const w=[.16,.135,.10];put(lathe([[.16,0,...w],[.12,.5,...w],[.07,1,...w]],7),shade.stem,shade.stemDepth,pal.filter(t=>t.k==='c'),t=>at(t,t.y,1,t.h*.6),7);
 // ---------- pictures of the plants, one card each ; loaded after the start, until then the shapes stand everywhere
 let pics=null;if(atlas){const L=[],pick=(k,i)=>{const q=atlas.items.filter(a=>a.kind===k);return q[i%q.length]};for(const t of pal){const a=pick({p:'palm',c:'mast',b:'broad',s:'small'}[t.k],t.k==='s'?t.a:t.i);if(!a)continue;const s=t.k==='p'?k(t)*.98:t.k==='c'?t.h/6:t.h/(t.k==='b'?11.55:5.2),w=t.k==='c'?Math.max(.75,Math.min(1.35,t.r<.6?t.r/.38:t.r/.95)):s;L.push({t,a,s,w})}
  const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([-.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,.5,0],3));g.setIndex([0,1,2,0,2,3]);const A=[],B=[],C=[];for(const{t,a,s,w}of L){A.push(t.x-(t.k==='p'?t.l*(t.h):0),t.k==='p'?t.y+t.h:t.y,t.z,0);B.push(a.w*w,a.y0*s,a.h*s,0);C.push(a.x,a.y,...a.px)}
  for(const[n,v]of[['pPos',A],['pSize',B],['pCell',C]])g.setAttribute(n,new THREE.InstancedBufferAttribute(new Float32Array(v),4));const show=new Float32Array(B);pics={m:new THREE.Mesh(g,shade.plant),L,size:B,show,ready:false};pics.m.name='plants';pics.m.frustumCulled=false;pics.m.renderOrder=4;pics.m.visible=false;group.add(pics.m);
  U.aSize.value.set(...atlas.size);U.aView.value.set(atlas.views[0],atlas.views[1]-atlas.views[0],atlas.views.length);U.aScale.value=atlas.scale;
  pics.load=()=>{pics.load=null;shade.texture(shade.phone?'img/plants_s.webp':'img/plants.webp',{mips:true}).then(t=>{U.tPlant.value=t;pics.ready=pics.m.visible=true;last=null}).catch(e=>console.warn('plants',e))}}
 // near the visitor the shape, farther away the picture ; 2 m between the two changes
 let last=null;function swap(c){if(!pics||!pics.ready||last&&Math.hypot(c.x-last[0],c.z-last[1])<.4)return false;last=[c.x,c.z];let ch=false;const near=new Set();for(const s of sets){let dirty=false;s.list.forEach((t,i)=>{const d=Math.hypot(t.x-c.x,t.z-c.z),on=d<s.near+(s.on[i]?2:0);if(on)near.add(t);if(on===s.on[i])return;s.on[i]=on;dirty=true;if(on)s.all.array.slice(i*16,i*16+16).forEach((v,j)=>s.o.instanceMatrix.array[i*16+j]=v);else s.o.instanceMatrix.array.fill(0,i*16,i*16+16)});if(dirty){s.o.instanceMatrix.needsUpdate=true;s.o.visible=s.on.some(v=>v);ch=true}}
  if(ch||!pics.set){pics.set=true;const a=pics.m.geometry.attributes.pSize;pics.L.forEach((q,i)=>{const z=near.has(q.t)?0:1;for(let j=0;j<3;j++)a.array[i*4+j]=pics.size[i*4+j]*z});a.needsUpdate=true;ch=true}return ch}
 await shade.ready;let sway=false;return{group,setSway(b){sway=!!b;U.sway.value=b?1:0},loadPlants(){pics&&pics.load&&pics.load()},update(dt,c){if(c&&swap(c))return true;if(!sway)return false;U.time.value+=dt;return true},stats:()=>({trees:trees.length,treeTriangles:Math.round(tris)})}}

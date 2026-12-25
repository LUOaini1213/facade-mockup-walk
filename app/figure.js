// The visitor's figure: a neutral site worker, made in code, one mesh, one draw call, no picture files, no face.
//  createFigure(shade, {floors}) -> {group, update(dt, body, look) -> true while it still moves, setVisible(b), setState(s), mesh, info}
//  Feet are planted in the world and stay there until they lift off; the legs follow by two-bone inverse kinematics, the skin is bent on the processor
//  (about 1700 points), so every material that reads "position", "normal" and "color" (linear) works, also in the shadow pass.
//  Light: six directions (+X -X +Y -Y +Z -Z) mixed once per frame from data/probe_<state>.bin when pack.json names it in "probe", otherwise neutral.
import {unpack} from './gz.js';
import * as THREE from 'three';
const {sin,cos,abs,min,max,sqrt,hypot,PI,sign,round,floor,atan2}=Math,clamp=(v,a,b)=>v<a?a:v>b?b:v,mix=(a,b,t)=>a+(b-a)*t,sm=t=>{t=clamp(t,0,1);return t*t*(3-2*t)},wrap=a=>{a%=PI*2;return a>PI?a-PI*2:a<-PI?a+PI*2:a};
// joints of the straight standing pose, metres; forward is -Z, right is +X
const HIP=.945,KNEE=.515,ANK=.105,HX=.092,L1=HIP-KNEE,L2=KNEE-ANK,LEG=L1+L2,SHO=1.452,ELB=1.165,WRI=.915,SX=.184,BALL=-.115,HEEL=.07,WAIST=1.0,NECK=1.53;
const B={pelvis:0,chest:1,head:2,uaL:3,uaR:4,faL:5,faR:6,thL:7,thR:8,shL:9,shR:10,ftL:11,ftR:12,toL:13,toR:14};
const lin=h=>{const c=new THREE.Color(h);return[c.r,c.g,c.b]}; // sRGB hex -> linear
const C={vest:lin(0xe8761c),band:lin(0xe4e6e2),shirt:lin(0x4a5663),trouser:lin(0x2b313b),boot:lin(0x4b3828),sole:lin(0x1b1a19),helmet:lin(0xf1f1ec),rim:lin(0xdcdcd6),skin:lin(0xb58a68),hair:lin(0x241d19),glove:lin(0x77797a),strap:lin(0x2a2c2e)};

// ---------- body as lofts: rings of points with the same number of columns
function buildBody(){const P=[],N=[],K=[],BA=[],BB=[],BW=[],I=[];
 function loft(rings,col,bone,{cap0=false,cap1=false}={}){const n=rings[0].length,m=rings.length,nor=rings.map(r=>r.map(()=>[0,0,0])),tri=(a,b,c,q)=>{const pa=a.p,pb=b.p,pc=c.p,ux=pb[0]-pa[0],uy=pb[1]-pa[1],uz=pb[2]-pa[2],vx=pc[0]-pa[0],vy=pc[1]-pa[1],vz=pc[2]-pa[2],x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;if(x*x+y*y+z*z<1e-14)return;for(const w of[a,b,c]){const o=nor[w.i][w.j];o[0]+=x;o[1]+=y;o[2]+=z}T.push([a,b,c,q])},T=[];
  const at=(i,j)=>({i,j:j%n,p:rings[i][j%n]});
  for(let i=0;i+1<m;i++)for(let j=0;j<n;j++){const q=col(i,j),a=at(i,j),b=at(i,j+1),c=at(i+1,j+1),d=at(i+1,j);tri(a,c,b,q);tri(a,d,c,q)}
  for(const[on,i,s]of[[cap0,0,1],[cap1,m-1,0]])if(on)for(let j=1;j+1<n;j++){const q=col(max(0,min(m-2,i)),0),a=at(i,0),b=at(i,j),c=at(i,j+1);if(s)tri(a,b,c,q);else tri(a,c,b,q)}
  // outside is outside: turn everything when the volume comes out negative
  let vol=0;for(const[a,b,c]of T){const p=a.p,q=b.p,r=c.p,o=rings[0][0];vol+=(p[0]-o[0])*((q[1]-o[1])*(r[2]-o[2])-(q[2]-o[2])*(r[1]-o[1]))-(p[1]-o[1])*((q[0]-o[0])*(r[2]-o[2])-(q[2]-o[2])*(r[0]-o[0]))+(p[2]-o[2])*((q[0]-o[0])*(r[1]-o[1])-(q[1]-o[1])*(r[0]-o[0]))}
  if(vol<0){for(const t of T){const k=t[1];t[1]=t[2];t[2]=k}for(const w of nor)for(const o of w){o[0]*=-1;o[1]*=-1;o[2]*=-1}}
  const map=new Map();const v=(w,q)=>{const k=w.i+','+w.j+','+q.join();let id=map.get(k);if(id===undefined){id=P.length/3;map.set(k,id);P.push(...w.p);let o=nor[w.i][w.j];const l=hypot(...o)||1;N.push(o[0]/l,o[1]/l,o[2]/l);K.push(...q);const[a,b,t]=bone(w.p);BA.push(a);BB.push(b);BW.push(t)}return id};
  for(const[a,b,c,q]of T)I.push(v(a,q),v(b,q),v(c,q))}
 // closed ring from half width, half depth, centre and roundness (2 = ellipse, more = squarer); angles run from +X over -Z (front)
 const ring=(y,w,d,cx,cz,A,n=2.3)=>A.map(t=>{const c=cos(t),s=sin(t);return[cx+w*sign(c)*abs(c)**(2/n),y,cz-d*sign(s)*abs(s)**(2/n)]}),even=n=>Array.from({length:n},(_,i)=>i/n*2*PI),one=b=>()=>[b,b,1];
 // --- vest: columns placed so that the two shoulder bands are clean strips
 {const q=[0,20,38,53,66,90],A=[...q,114,127,142,160,180,200,218,233,246,270,294,307,322,340].map(a=>a*PI/180),R=[[.9,.18,.13,.004],[.894,.197,.15,.004],[1.0,.187,.134,.002],[1.045,.184,.132,0],[1.095,.183,.131,0],[1.165,.186,.133,-.002],[1.215,.188,.136,-.004],[1.3,.192,.139,-.005],[1.37,.192,.135,-.003],[1.425,.189,.122,.002],[1.468,.171,.1,.008],[1.497,.132,.084,.012],[1.512,.098,.074,.014],[1.522,.074,.066,.012]];
  loft(R.map(([y,w,d,z])=>ring(y,w,d,0,z,A,2.45)),(i,j)=>i===3||i===5?C.band:i>=6&&(j===3||j===6||j===13||j===16)?C.band:C.vest,p=>{const t=sm((p[1]-.92)/.25);return[B.chest,B.pelvis,t]})}
 // collar and neck, seat of the trousers
 loft([[1.5,.077,.069,.012],[1.545,.066,.062,.01],[1.548,.058,.055,.008]].map(([y,w,d,z])=>ring(y,w,d,0,z,even(12))),()=>C.shirt,one(B.chest));
 loft([[1.51,.054,.054,.01],[1.6,.052,.056,.006]].map(([y,w,d,z])=>ring(y,w,d,0,z,even(10))),(i,j)=>j>5&&j<9?C.hair:C.skin,p=>[B.head,B.chest,sm((p[1]-1.51)/.08)]);
 loft([[.852,.07,.075,.004],[.866,.135,.1,.006],[.905,.176,.122,.006],[.97,.172,.12,.004]].map(([y,w,d,z])=>ring(y,w,d,0,z,even(14),2.5)),()=>C.trouser,one(B.pelvis),{cap0:true});
 // --- head: smooth, no face; a small nose only so that the front can be told from the back
 {const n=14,A=even(n),R=[[1.543,.026,.03,-.052],[1.55,.042,.05,-.04],[1.572,.056,.076,-.02],[1.6,.065,.091,-.008],[1.63,.071,.097,-.002],[1.66,.0745,.1,.002],[1.72,.076,.1,.004]].map(([y,w,d,z])=>ring(y,w,d,0,z,A,2.15));
  const f=A.findIndex(a=>a>1.45);for(const[i,d]of[[3,.012],[4,.019],[5,.006]])for(const j of A.keys())if(abs(A[j]-PI/2)<.1)R[i][j][2]-=d;
  loft(R,(i,j)=>{const a=(A[j]+A[(j+1)%n]+(j===n-1?2*PI:0))/2;return a>PI*1.08&&a<PI*1.92&&i>=2?C.hair:C.skin},one(B.head),{cap0:true})}
 // --- helmet: dome with a ridge, brim longer in front
 {const n=18,A=even(n),dome=[[1.7,.098,.124],[1.735,.0985,.1245],[1.768,.09,.114],[1.793,.07,.089],[1.807,.043,.055],[1.812,.012,.016]].map(([y,w,d],i)=>ring(y,w,d,0,.006,A,2.1).map((p,j)=>{const c=abs(cos(A[j]));return c<.2&&i>0?[p[0],p[1]+.006,p[2]*1.02]:p}));
  const out=(g,y,s)=>A.map(t=>{const f=max(0,sin(t));return[cos(t)*(.098+g),y-f*s,.006-sin(t)*(.124+g+f*f*.042*(g>0?1:0))]});
  loft([out(-.012,1.697,0),out(.012,1.69,.008),out(.013,1.697,.008),dome[0]],i=>C.rim,one(B.head));loft(dome,()=>C.helmet,one(B.head),{cap1:true});
  loft([[1.683,.0795,.104],[1.7,.0795,.104]].map(([y,w,d])=>ring(y,w,d,0,.004,even(12))),()=>C.strap,one(B.head))}
 for(const s of[-1,1]){const L=s<0,x=HX*s;
  // --- legs: loose working trousers
  const leg=(p,a,b,y,h)=>[a,b,sm((p[1]-(y-h))/(2*h))];
  loft([[.965,.066,.08,.006],[.9,.086,.1,.006],[.82,.0855,.099,.004],[.72,.078,.09,0],[.6,.069,.078,-.004],[.545,.066,.074,-.006],[.485,.0635,.072,-.002],[.4,.064,.074,.006],[.28,.06,.069,.008],[.17,.0575,.067,.004],[.118,.06,.072,-.002],[.122,.045,.055,0]].map(([y,w,d,z],i)=>ring(y,w,d,x+(i<3?s*(3-i)*.004:0),z,even(12),2.2)),()=>C.trouser,p=>p[1]>.75?leg(p,B.pelvis,L?B.thL:B.thR,.945,.05):leg(p,L?B.thL:B.thR,L?B.shL:B.shR,KNEE,.055));
  // --- boot: sections from heel to toe, flat sole
  {const S=[[.082,.022,.03,.058],[.078,.034,.012,.082],[.05,.0395,0,.125],[0,.041,0,.128],[-.045,.043,0,.112],[-.085,.0475,0,.09],[-.115,.05,0,.076],[-.145,.0485,0,.067],[-.178,.04,.003,.057],[-.196,.026,.008,.044]],n=10,sec=([z,w,b,h])=>[[1,.022],[1.02,.03],[.93,.55],[.55,.94],[0,1],[-.55,.94],[-.93,.55],[-1.02,.03],[-1,.022],[-.9,0]].map(([a,t],j)=>[x+w*a+(z<-.05?-s*.006:0),j===9||j===0&&false?b:t<.04?b+t*(1-b*4):b+(h-b)*t,z]).concat([[x+w*.9,b,z]]);
   loft(S.map(sec),(i,j)=>j===1||j===2||j===3||j===4||j===5||j===6?C.boot:C.sole,p=>p[2]<BALL+.02?[L?B.toL:B.toR,L?B.ftL:B.ftR,sm((BALL+.02-p[2])/.035)]:[L?B.ftL:B.ftR,B.ftL,1],{cap0:true,cap1:true});
   loft([[.1,.045,.055,.012],[.2,.043,.05,.012]].map(([y,w,d,z])=>ring(y,w,d,x,z,even(8))),()=>C.boot,p=>[L?B.shL:B.shR,L?B.ftL:B.ftR,p[1]>.15?1:0])}
  // --- arm with sleeve, gloved hand slightly curled, thumb
  const X=SX*s,ua=L?B.uaL:B.uaR,fa=L?B.faL:B.faR,el=p=>[ua,fa,sm((p[1]-(ELB-.045))/.09)],hand=one(fa);
  loft([[1.492,.02,.024,.006],[1.486,.038,.044,.006],[1.462,.054,.058,.005],[1.41,.0565,.061,.004],[1.32,.05,.056,.004],[1.215,.0455,.051,.003],[1.165,.044,.049,.002],[1.115,.0445,.049,.001],[1.0,.0385,.043,-.002],[.915,.034,.039,-.004],[.918,.027,.031,-.004]].map(([y,w,d,z])=>ring(y,w,d,X-s*(max(0,y-1.4)**2*2.6+(1.5-y)*.012),z,even(10),2.1)),()=>C.shirt,el,{cap0:true});
  loft([[.935,.0275,.032,-.004],[.9,.029,.037,-.005],[.865,.023,.046,-.008],[.82,.021,.046,-.014],[.782,.02,.041,-.024],[.752,.018,.035,-.038],[.737,.01,.022,-.046]].map(([y,w,d,z],i)=>ring(y,w,d,X-s*(.008+i*.0022),z,even(8),2.4)),()=>C.glove,hand,{cap1:true});
  loft([[.892,.012,.014,-.034],[.865,.0135,.015,-.052],[.832,.0125,.0135,-.062],[.806,.008,.009,-.066]].map(([y,w,d,z])=>ring(y,w,d,X-s*.018,z,even(6))),()=>C.glove,hand,{cap1:true})}
 return{P:new Float32Array(P),N:new Float32Array(N),K:new Float32Array(K),BA:new Uint8Array(BA),BB:new Uint8Array(BB),BW:new Float32Array(BW),I:new Uint16Array(I)}}

// ---------- 3 x 3 rotations as arrays of 9 (columns X Y Z)
const rx=a=>[1,0,0,0,cos(a),sin(a),0,-sin(a),cos(a)],ry=a=>[cos(a),0,-sin(a),0,1,0,sin(a),0,cos(a)],rz=a=>[cos(a),sin(a),0,-sin(a),cos(a),0,0,0,1];
const mm=(a,b)=>{const r=new Array(9);for(let c=0;c<3;c++)for(let i=0;i<3;i++)r[c*3+i]=a[i]*b[c*3]+a[3+i]*b[c*3+1]+a[6+i]*b[c*3+2];return r},mv=(m,x,y,z)=>[m[0]*x+m[3]*y+m[6]*z,m[1]*x+m[4]*y+m[7]*z,m[2]*x+m[5]*y+m[8]*z];

export function createFigure(shade,opt={}){
 const G=buildBody(),nv=G.P.length/3,group=new THREE.Group(),geo=new THREE.BufferGeometry(),pos=new THREE.BufferAttribute(new Float32Array(G.P),3),nor=new THREE.BufferAttribute(new Float32Array(G.N),3);
 pos.setUsage(THREE.DynamicDrawUsage);nor.setUsage(THREE.DynamicDrawUsage);geo.setAttribute('position',pos);geo.setAttribute('normal',nor);geo.setAttribute('color',new THREE.BufferAttribute(G.K,3));geo.setIndex(new THREE.BufferAttribute(G.I,1));geo.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,.9,0),1.6);
 const cube=Array.from({length:6},()=>new THREE.Vector3(.3,.34,.42)),given=shade&&shade.figure&&shade.figure.isShaderMaterial?shade.figure:null,mat=given||plain(cube),mesh=new THREE.Mesh(geo,mat);mesh.name='figure';group.add(mesh);group.userData.figure=true;
 if(given&&given.uniforms&&given.uniforms.cube)given.uniforms.cube.value=cube;
 const M=new Float32Array(15*12),info={triangles:G.I.length/3,vertices:nv,slide:0,ms:0};
 const put=(b,R,jx,jy,jz,x,y,z)=>{const o=b*12;for(let i=0;i<9;i++)M[o+i]=R[i];const t=mv(R,jx,jy,jz);M[o+9]=x-t[0];M[o+10]=y-t[1];M[o+11]=z-t[2]}; // joint of the standing pose (j) goes to (x, y, z)
 // ---------- gait
 let px=0,py=0,pz=0,yaw=0,vs=0,ph=0,w=0,run=0,climb=0,hipY=HIP,first=true,rest=0,lookYaw=0,stairW=0,still=false;
 const leg=[0,1].map(i=>({s:i?1:-1,x:0,y:0,z:0,yaw:0,pitch:0,toe:0,lift:0,swing:false,u:0,f:null,to:null,t:0,dur:0,lx:0,ly:0,lz:0,k:null}));
 const side=.085;
 const steep=b=>{if(!b.link||!opt.floors)return null;const l=opt.floors.links.find(q=>q.id===b.link);if(!l||l.kind!=='stair')return null;const p=l.pts[st];let best=null;for(let i=0;i+1<p.length;i++){const a=p[i],c=p[i+1],dx=c[0]-a[0],dz=c[2]-a[2],h=hypot(dx,dz);if(h<.3||abs(c[1]-a[1])<.4*h)continue;const k=((b.x-a[0])*dx+(b.z-a[2])*dz)/h,o=k<0?-k:k>h?k-h:0,e=abs(b.y-(a[1]+(c[1]-a[1])*clamp(k/h,0,1)));if(!best||o+e<best.o)best={o:o+e,a,c,h,tx:dx/h,tz:dz/h,g:(c[1]-a[1])/h}}
  if(!best||best.o>2.5)return null;const lo=min(best.a[1],best.c[1])-.05,hi=max(best.a[1],best.c[1])+.05,T=l.treads&&l.treads.find(t=>t.y0>=lo&&t.y0+t.dy*(t.n-1)<=hi);if(T){best.y0=T.y0;best.dy=T.dy;best.n=T.n}else{const R=best.c[1]-best.a[1],n=max(2,round(abs(R)/.2));best.dy=R/n;best.y0=best.a[1]+best.dy;best.n=n-1}best.d=abs(best.dy/best.g);return best};
 let st='final',S=null;
 // a standing place for a foot: flat floor, or the middle of a tread (the walking line passes through the middle of every tread top)
 function ground(x,z,b,other,dirS,keep){if(!S){let y=b.y;if(b.link&&opt.floors){const l=opt.floors.links.find(q=>q.id===b.link);if(l){const p=l.pts[st],e=p[p.length-1],a=p[0];y=hypot(x-a[0],z-a[2])<hypot(x-e[0],z-e[2])?a[1]:e[1]}}return{x,y,z,k:null}}
  const u=(x-S.a[0])*S.tx+(z-S.a[2])*S.tz,o=-(x-S.a[0])*S.tz+(z-S.a[2])*S.tx,first=(S.y0-S.a[1])/S.g;let k=keep??round((u-first)/S.d);if(keep===undefined&&other!==null&&k===other)k+=dirS;
  if(k<0||k>=S.n)return{x,y:k<0?S.a[1]:S.c[1],z,k};const q=first+k*S.d;return{x:S.a[0]+S.tx*q-S.tz*o,y:S.y0+k*S.dy,z:S.a[2]+S.tz*q+S.tx*o,k}}
 const neutral=(l,b)=>{const c=cos(yaw),s=sin(yaw),lx=l.s*(side+.012),lz=BALL-(l.s>0?.03:-.02);return ground(b.x+c*lx+s*lz,b.z-s*lx+c*lz,b,null,0)}; // ball of the foot when standing
 function reset(b){px=b.x;py=b.y;pz=b.z;yaw=b.dir??b.h??0;vs=0;w=0;run=0;S=steep(b);for(const l of leg){const q=neutral(l,b);Object.assign(l,{x:q.x,y:q.y,z:q.z,yaw,pitch:0,toe:0,swing:false,to:null,lift:0,k:q.k})}hipY=HIP;first=false;ph=0}
 function update(dt,b,look){const t0=performance.now();if(first||hypot(b.x-px,b.z-pz)>.9||abs(b.y-py)>1.2){reset(b);pose(b,0);skin();light(b);return true}
  const dx=b.x-px,dz=b.z-pz,dy=b.y-py,flat=hypot(dx,dz);if(flat<1e-6&&abs(dy)<1e-6&&w===0&&rest>.25&&!leg.some(l=>l.to)&&abs(wrap((b.dir??yaw)-yaw))<.01){if(!still){still=true;light(b)}return false}
  still=false;px=b.x;py=b.y;pz=b.z;dt=clamp(dt,.001,.1);const v=flat/dt;vs+=(v-vs)*min(1,dt/.09);const moving=v>.05;rest=moving?0:rest+dt;
  yaw=wrap(yaw+clamp(wrap((b.dir??yaw)-yaw)*min(1,dt*11),-dt*9,dt*9));S=steep(b);
  const up=S?sign(dy||climb||1):0;climb=S&&dy?sign(dy):climb;stairW+=clamp((S?1:0)-stairW,-dt/.25,dt/.25);w+=clamp((moving?1:0)-w,-dt/.2,dt/.2);run+=clamp(clamp((vs-1.7)/1.3,0,1)-run,-dt/.25,dt/.25);
  const fx=-sin(yaw),fz=-cos(yaw);
  if(moving){// step length and share of standing: walk 0.75 m, run 1.13 m, stairs one tread
   const step=S?S.d:clamp(.42+.236*vs,.36,1.13),d=S?.6:mix(.57,.37,run),F=S?(climb>0?.2:.17):mix(.4,.34,run)*clamp(step/.75,.6,1),len=d*2*step,rear=len-F,frac=q=>q-floor(q);
   if(rest===0&&leg.every(l=>!l.swing)&&leg.some(l=>l.fresh!==false)){// start: the foot further behind (or the right one) goes first
    const r=leg.map(l=>(l.x-b.x)*fx+(l.z-b.z)*fz),i=r[0]<r[1]-.01?0:1;ph=d-i*.5+1e-4;for(const l of leg){l.to=null;l.fresh=false}}
   // the standing foot that is further behind leads the phase: it lifts exactly when it reaches its rear limit
   let k=1,bp=-1;leg.forEach((l,i)=>{const p=frac(ph+i*.5);if(p<d&&!l.swing&&p>bp){bp=p;const rel=(l.x-b.x)*fx+(l.z-b.z)*fz;k=clamp((d-p)*2*step/max(.012,rel+rear),.5,3.5)}});
   ph+=flat/(2*step)*k;
   leg.forEach((l,i)=>{const p=frac(ph+i*.5),o=leg[1-i];
    if(p<d){if(l.swing){land(l)}l.q=p/d;const toOff=mix(1.16,1.04,run),flatT=S?.02:.13;let a=l.q<flatT?mix(l.p0||0,0,sm(l.q/flatT)):toOff*sm((l.q-mix(.5,.4,run))/(1-mix(.5,.4,run)))**1.25;if(S)a*=.42;l.pitch=a;l.lift=0;l.toe=a<0?a:0}
    else{if(!l.swing){l.swing=true;l.lx=l.x;l.ly=l.y;l.lz=l.z;l.lp=l.pitch;l.lyaw=l.yaw;l.k0=l.k;l.kk=undefined}
     const u=(p-d)/(1-d),left=(1-u)*(1-d)*2*step/k+F,lx=l.s*side*mix(1,.72,run),q=ground(b.x+fx*left+cos(yaw)*lx,b.z+fz*left-sin(yaw)*lx,b,o.k,climb||1,u>.35?l.kk:undefined);if(u<=.35||l.kk===undefined)l.kk=q.k===null?undefined:q.k;
     swingTo(l,q,u,mix(.035,.13,run),S?0:mix(-.33,-.1,run),yaw-l.s*.09)}})}
  else{// standing: each foot goes back under the body, one after the other
   for(const l of leg){l.fresh=undefined;if(l.swing&&!l.to){l.swing=false;begin(l,.24)}}
   const busy=leg.find(l=>l.to);if(!busy){let far=null,fd=.045;for(const l of leg){const q=neutral(l,b),e=hypot(q.x-l.x,q.z-l.z)+abs(wrap(yaw-l.s*.1-l.yaw))*.12+(l.pitch>.05?.06:0);if(e>fd){fd=e;far=l}}if(far)begin(far,.3)}
   for(const l of leg){if(l.to){l.t+=dt/l.dur;const q=neutral(l,b);swingTo(l,q,min(1,l.t),.03,0,yaw-l.s*.1);if(l.t>=1){l.to=null;l.lift=0;l.pitch=0;l.toe=0;l.k=q.k}}else{l.pitch*=max(0,1-dt*14);if(abs(l.pitch)<.01)l.pitch=0;l.toe=0}}}
  const want=clamp(wrap((b.h??yaw)-yaw),-.9,.9)*.7;lookYaw+=(want-lookYaw)*min(1,dt*7);
  pose(b,dt);skin();light(b);info.ms+=(performance.now()-t0-info.ms)*.05;return moving||w>0||rest<.3||leg.some(l=>l.to)}
 function begin(l,dur){l.to=true;l.t=0;l.dur=dur;l.lx=l.x;l.ly=l.y+l.lift;l.lz=l.z;l.lp=l.pitch;l.lyaw=l.yaw;l.lift=0}
 function land(l){l.swing=false;l.lift=0;l.p0=l.pitch;l.x=l.tx;l.y=l.ty;l.z=l.tz;l.yaw=l.tyaw;l.k=l.tk}
 function swingTo(l,q,u,h,strike,ty){const e=sm(u)*.55+u*.45,g=q.y-l.ly,ey=g>.05?sm(u*1.7):g<-.05?sm((u-.3)/.7):e;l.x=mix(l.lx,q.x,e);l.z=mix(l.lz,q.z,e);l.y=mix(l.ly,q.y,ey);l.lift=h*sin(PI*min(1,u*1.05))**1.3+(abs(g)>.05?.035*sin(PI*u):0);l.yaw=l.lyaw+wrap(ty-l.lyaw)*e;
  l.pitch=u<.55?mix(l.lp,.12*run,sm(u/.55)):mix(.12*run,strike,sm((u-.55)/.4));l.toe=l.pitch*sm(u*3);l.tx=q.x;l.ty=q.y;l.tz=q.z;l.tyaw=ty;l.tk=q.k}
 // ---------- skeleton from the feet up, in the frame of the group (yaw taken out)
 const foot=[{},{}];
 function pose(b,dt){group.position.set(b.x,b.y,b.z);group.rotation.y=yaw;const c=cos(yaw),s=sin(yaw),cyc=ph*2*PI;
  const sw=sin(cyc+.55),pel=-.085*w*sw*(1-stairW*.5),sway=-.014*w*cos(cyc-.9)*(1-run*.6),lean=w*mix(mix(.035,.15,run),climb>0?.17:.05,stairW);let lim=9;
  leg.forEach((l,i)=>{const f=foot[i],wx=l.x-b.x,wz=l.z-b.z,x=c*wx-s*wz,z=s*wx+c*wz,y=l.y-b.y+l.lift,ya=wrap(l.yaw-yaw),R=mm(ry(ya),rx(-l.pitch)),RT=mm(ry(ya),rx(-l.toe));let a;
   if(l.pitch>=0){const q=mv(R,0,ANK,-BALL);a=[x+q[0],y+q[1],z+q[2]]}else{const h=mv(ry(ya),0,0,HEEL-BALL),q=mv(R,0,ANK,-HEEL);a=[x+h[0]+q[0],y+h[1]+q[1],z+h[2]+q[2]]}
   const hx=l.s*HX*cos(pel)+sway,hz=-l.s*HX*sin(pel);f.R=R;f.RT=RT;f.a=a;f.hx=hx;f.hz=hz;const h=hypot(a[0]-hx,a[2]-hz);lim=min(lim,a[1]+sqrt(max(.01,(LEG*.998)**2-h*h)))});
  const bob=w*(1-stairW)*mix(.004,.03,run)*-cos(2*cyc+mix(0,1.9,run)),goal=min(HIP-.006-.022*w*run+(climb>0?.1:-.02)*stairW*w+bob,lim);hipY=dt?hipY+(goal-hipY)*min(1,dt/.035):goal;if(hipY>lim+.004)hipY=lim+.004;
  const Rp=mm(ry(pel),rx(-lean*.35)),Rc=mm(ry(-pel*1.15),rx(-lean)),P0=[sway,hipY,0];put(B.pelvis,Rp,0,HIP,0,...P0);
  const wa=mv(Rp,0,WAIST-HIP,0),W=[P0[0]+wa[0],P0[1]+wa[1],P0[2]+wa[2]];put(B.chest,Rc,0,WAIST,0,...W);const at=(x,y,z)=>{const q=mv(Rc,x,y-WAIST,z);return[W[0]+q[0],W[1]+q[1],W[2]+q[2]]};
  put(B.head,mm(ry(lookYaw),rx(-lean*.25)),0,NECK,.008,...at(0,NECK,.008));
  leg.forEach((l,i)=>{const f=foot[i],L=i===0,H=[f.hx,hipY,f.hz],d=[f.a[0]-H[0],f.a[1]-H[1],f.a[2]-H[2]];let D=hypot(...d);const e=d.map(v=>v/D);D=min(D,LEG*.9995);const a=(L1*L1-L2*L2+D*D)/(2*D),h=sqrt(max(0,L1*L1-a*a)),fk=[-sin(wrap(l.yaw-yaw)*.5)+l.s*.05,0,-1],g=fk[0]*e[0]+fk[2]*e[2],k=[fk[0]-e[0]*g,-e[1]*g,fk[2]-e[2]*g],kl=hypot(...k),K=[0,1,2].map(j=>H[j]+e[j]*a+k[j]/kl*h),A=[0,1,2].map(j=>H[j]+e[j]*D);
   put(L?B.thL:B.thR,limb(H,K),l.s*HX,HIP,0,...H);put(L?B.shL:B.shR,limb(K,A),l.s*HX,KNEE,0,...K);put(L?B.ftL:B.ftR,f.R,l.s*HX,ANK,0,...f.a);const q=mv(f.R,0,.02-ANK,BALL);put(L?B.toL:B.toR,f.RT,l.s*HX,.02,BALL,f.a[0]+q[0],f.a[1]+q[1],f.a[2]+q[2]);
   // arms swing against the legs
   const amp=mix(mix(.34,.62,run),.16,stairW)*w,sn=(L?1:-1)*sin(cyc+.55),an=.03+mix(0,.12,run)*w*-1+amp*sn*(sn>0?1:.85),ab=mix(.085,.14,run),el=.2+w*(.1+.12*max(0,sn))+run*1.18+run*.18*sn,Ru=mm(Rc,mm(rz(l.s*ab),rx(an))),Q=at(l.s*SX,SHO,.004),Rf=mm(Ru,mm(ry(l.s*(.12+run*.32)),rx(el)));put(L?B.uaL:B.uaR,Ru,l.s*SX,SHO,.004,...Q);const E=mv(Ru,0,ELB-SHO,0);put(L?B.faL:B.faR,Rf,l.s*SX,ELB,.004,Q[0]+E[0],Q[1]+E[1],Q[2]+E[2])})}
 const limb=(p,q)=>{let y=[p[0]-q[0],p[1]-q[1],p[2]-q[2]],l=hypot(...y);y=y.map(v=>v/l);let x=[1-y[0]*y[0],-y[1]*y[0],-y[2]*y[0]];l=hypot(...x);x=x.map(v=>v/l);return[...x,...y,x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]]};
 function skin(){const p=pos.array,n=nor.array,P=G.P,N=G.N;for(let i=0,j=0;i<nv;i++,j+=3){const a=G.BA[i]*12,t=G.BW[i],X=P[j],Y=P[j+1],Z=P[j+2],U=N[j],V=N[j+1],W=N[j+2];
   let x=M[a]*X+M[a+3]*Y+M[a+6]*Z+M[a+9],y=M[a+1]*X+M[a+4]*Y+M[a+7]*Z+M[a+10],z=M[a+2]*X+M[a+5]*Y+M[a+8]*Z+M[a+11],u=M[a]*U+M[a+3]*V+M[a+6]*W,v=M[a+1]*U+M[a+4]*V+M[a+7]*W,q=M[a+2]*U+M[a+5]*V+M[a+8]*W;
   if(t<1){const c=G.BB[i]*12,s=1-t;x=x*t+s*(M[c]*X+M[c+3]*Y+M[c+6]*Z+M[c+9]);y=y*t+s*(M[c+1]*X+M[c+4]*Y+M[c+7]*Z+M[c+10]);z=z*t+s*(M[c+2]*X+M[c+5]*Y+M[c+8]*Z+M[c+11]);u=u*t+s*(M[c]*U+M[c+3]*V+M[c+6]*W);v=v*t+s*(M[c+1]*U+M[c+4]*V+M[c+7]*W);q=q*t+s*(M[c+2]*U+M[c+5]*V+M[c+8]*W)}
   p[j]=x;p[j+1]=y;p[j+2]=z;n[j]=u;n[j+1]=v;n[j+2]=q}pos.needsUpdate=true;nor.needsUpdate=true}
 // ---------- light: file = "PRB1", u32 length of the JSON, JSON {scale, grids:[{floor, x0, z0, cell, w, h, y:[heights over the floor], off}]}, then u8; order per grid: height, row (z), column (x), direction, rgb; L = (v/255)^2 * scale
 const probes={};let names=null,cur=null;
 if(typeof fetch==='function'&&typeof document!=='undefined'&&opt.probes!==false)fetch('./data/pack.json').then(r=>r.ok?r.json():null).then(j=>{names=j&&j.probe||null;load(st)}).catch(()=>{});
 function load(s){const k=s==='final'?'final':'now';if(!names||!names[k])return;if(probes[k]){cur=probes[k];return}fetch('./data/'+names[k]).then(r=>r.ok?r.arrayBuffer().then(unpack):null).then(a=>{if(!a)return;const u=new Uint8Array(a);if(String.fromCharCode(...u.slice(0,4))!=='PRB1')return;const n=new DataView(a).getUint32(4,true),h=JSON.parse(new TextDecoder().decode(u.subarray(8,8+n)));h.data=u.subarray(8+n);probes[k]=h;if((st==='final'?'final':'now')===k){cur=h;still=false}}).catch(()=>{})}
 const tgt=cube.map(()=>[0,0,0]);
 function light(b){if(!cur)return;const g=cur.grids.find(q=>q.floor===b.floor)||cur.grids[0],a=clamp((b.x-g.x0)/g.cell,0,g.w-1.001),c=clamp((b.z-g.z0)/g.cell,0,g.h-1.001),i=floor(a),j=floor(c),u=a-i,v=c-j,n=g.y.length;for(const t of tgt)t[0]=t[1]=t[2]=0;
  for(let l=0;l<n;l++)for(const[q,r,f]of[[0,0,(1-u)*(1-v)],[1,0,u*(1-v)],[0,1,(1-u)*v],[1,1,u*v]]){const o=g.off+((l*g.h+min(g.h-1,j+r))*g.w+min(g.w-1,i+q))*18;for(let d=0;d<18;d++){const e=cur.data[o+d]/255;tgt[d/3|0][d%3]+=e*e*f/n*cur.scale}}
  tgt.forEach((t,d)=>cube[d].set(t[0],t[1],t[2]))}
 return{group,mesh,info,cube,leg,get yaw(){return yaw},get hip(){return hipY},update,setVisible(v){group.visible=v},setState(s){st=s==='final'?'final':'now';first=true;cur=null;load(st)}}}

// used only while the picture package gives no material of its own: sky light plus sun, same exposure as a middle grey yard
function plain(cube){return new THREE.ShaderMaterial({glslVersion:THREE.GLSL3,uniforms:{cube:{value:cube}},vertexShader:'in vec3 color;out vec3 c,n;void main(){c=color;n=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:'precision highp float;in vec3 c,n;uniform vec3 cube[6];out vec4 o;void main(){vec3 m=normalize(n),s=m*m;vec3 L=(m.x>0.?cube[0]:cube[1])*s.x+(m.y>0.?cube[2]:cube[3]*.7)*s.y+(m.z>0.?cube[4]:cube[5])*s.z;L*=1.5;L+=vec3(2.5,2.44,2.1)*max(dot(m,normalize(vec3(.4,.8,.45))),0.)*.8;vec3 x=c*L;x=x*(1.+x/9.)/(1.+x);o=vec4(pow(x,vec3(1./2.2)),1.);}'})}

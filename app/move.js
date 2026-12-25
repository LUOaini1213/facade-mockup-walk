// Walking on floors and links. No three.js, no DOM: the same code runs in the page and in Node tests.
// Walk frame: metres, X = along the crane rail, Y up, Z = -(across the rail). Heading h: 0 looks to -Z, positive turns left.
export const WALK=1.4,FAST=3,CLIMB=.7,ACC=.15,EYE=1.62;
const TAU=Math.PI*2,wrap=a=>{a%=TAU;return a>Math.PI?a-TAU:a<-Math.PI?a+TAU:a},clamp=(v,a,b)=>v<a?a:v>b?b:v;

export function createWalker(json,bins){
 const R=json.r,FL=json.floors,idx={};FL.forEach((f,i)=>idx[f.id]=i);
 const raw={final:new Uint8Array(bins.final),now:new Uint8Array(bins.now)};
 // links per state: points, horizontal unit direction and 3D length of every piece
 const LK=json.links.map(l=>{const o={id:l.id,kind:l.kind,only:l.only||null,a:idx[l.a],b:idx[l.b],door:l.door||null,st:{}};for(const s of['final','now']){const p=l.pts[s],seg=[];let L=0;for(let i=0;i+1<p.length;i++){const dx=p[i+1][0]-p[i][0],dy=p[i+1][1]-p[i][1],dz=p[i+1][2]-p[i][2],h=Math.hypot(dx,dz),n=Math.hypot(h,dy);seg.push({p:p[i],dx,dy,dz,h,n,s:L,tx:dx/h,tz:dz/h,steep:Math.abs(dy)>.5*h&&l.kind==='stair'});L+=n}o.st[s]={p,seg,L,free:Math.max(0,l.hw[s]-R)}}return o});
 let state='final',bin=raw.final,fi=0,x=0,z=0,y=0,h=0,vx=0,vz=0,dir=0,link=null,manual=9,blockT=0;
 const on=l=>!l.only||l.only===state; // links that exist in the present state
 const G=[0,0,0]; // distance and gradient of the last sample
 function sample(i,px,pz){const f=FL[i],a=(px-f.x0)/f.cell-.5,b=(pz-f.z0)/f.cell-.5;let c=Math.floor(a),r=Math.floor(b);if(!(c>=0&&r>=0&&c<f.w-1&&r<f.h-1)){G[0]=-.55;G[1]=G[2]=0;return -.55}
  const u=a-c,v=b-r,k=f.off+r*f.w+c,p=bin[k],q=bin[k+1],s=bin[k+f.w],t=bin[k+f.w+1];G[0]=(p*(1-u)*(1-v)+q*u*(1-v)+s*(1-u)*v+t*u*v)/100-.55;G[1]=((q-p)*(1-v)+(t-s)*v)/100/f.cell;G[2]=((s-p)*(1-u)+(t-q)*u)/100/f.cell;return G[0]}
 const fy=i=>FL[i].y[state];
 // moves the body centre on the floor by (dx, dz); keeps distance >= R; returns false when nothing was possible
 const EPS=.0008;
 function tryTo(nx,nz){for(let i=0;i<6;i++){const d=sample(fi,nx,nz);if(d>=R-EPS){x=nx;z=nz;return true}const g=Math.hypot(G[1],G[2]);if(g<.05)return false;const m=Math.min(.06,(R-d)/Math.max(g,.4)+.0004);nx+=G[1]/g*m;nz+=G[2]/g*m}return sample(fi,nx,nz)>=R-EPS?(x=nx,z=nz,true):false}
 function slide(dx,dz){const ox=x,oz=z,L=Math.hypot(dx,dz);if(L<1e-9)return;
  if(tryTo(x+dx,z+dz)){const m=(x-ox)*dx+(z-oz)*dz;if(m>=-1e-9&&Math.hypot(x-ox,z-oz)<=L*1.5)return;x=ox;z=oz}
  // inner corner: the best of some turned directions with a part of the way
  let best=0,bx=ox,bz=oz;for(const a of[.35,-.35,.7,-.7,1.05,-1.05,1.35,-1.35]){const c=Math.cos(a),s=Math.sin(a),k=c;const tx=(dx*c-dz*s)*k,tz=(dx*s+dz*c)*k;x=ox;z=oz;if(sample(fi,ox+tx,oz+tz)>=R-EPS){const m=tx*dx+tz*dz;if(m>best){best=m;bx=ox+tx;bz=oz+tz}}}x=bx;z=bz}
 const at=(S,s)=>{let i=S.seg.length-1;while(i>0&&S.seg[i].s>s)i--;return S.seg[i]};
 function put(){const S=link.S,g=at(S,link.s),k=(link.s-g.s)/g.n;x=g.p[0]+g.dx*k-g.tz*link.u+link.ox;y=g.p[1]+g.dy*k;z=g.p[2]+g.dz*k+g.tx*link.u+link.oz}
 // the mouth of a link: along (a) and beside (b) its end; end 0 = a, 1 = b
 function mouth(l,e){const S=l.st[state],g=e?S.seg[S.seg.length-1]:S.seg[0],q=e?S.p[S.p.length-1]:S.p[0],s=e?-1:1,rx=x-q[0],rz=z-q[2];return{along:(rx*g.tx+rz*g.tz)*s,side:-rx*g.tz+rz*g.tx,tx:g.tx*s,tz:g.tz*s}}
 function enter(l,e,m){const S=l.st[state],along=clamp(m.along,0,.5);const u=clamp(m.side,-S.free,S.free);link={l,S,s:e?S.L-along:along,u,ox:0,oz:0,sign:e?-1:1};const px=x,pz=z,py=y;put();link.ox=px-x;link.oz=pz-z;x=px;z=pz;link.v=Math.min(Math.hypot(vx,vz),WALK);y=py}
 function leave(e){const l=link.l,S=link.S;link.s=e?S.L:0;link.ox=link.oz=0;const g=at(S,link.s),v=link.v;put();fi=e?l.b:l.a;y=fy(fi);vx=g.tx*v*link.sign;vz=g.tz*v*link.sign;link=null}
 function stepLink(dt,wx,wz,wm,fwd,fz){const S=link.S,g=at(S,link.s),l=link.l;let want=0;
  // after a corner of the link the way goes on while the same key is held; only a new direction of the key turns round
  if(link.g&&link.g!==g&&link.g.tx*g.tx+link.g.tz*g.tz<.5)link.turn=1.6;link.g=g;const key=Math.sign(fz||0);link.turn=link.key===key&&wm>.05?Math.max(0,(link.turn||0)-dt):0;link.key=key;
  if(wm>.05){const c=(wx*g.tx+wz*g.tz)/wm;if(link.v<.02&&!link.held){if(Math.abs(c)>.15)link.sign=c>0?1:-1,want=1}else if(c*link.sign<-.35&&!link.turn){link.sign=-link.sign;link.v=0;want=1}else want=1;link.held=want>0}else link.held=false;
  const vmax=(g.steep?CLIMB:WALK)*Math.min(1,wm)*want,dv=WALK/ACC*dt;link.v+=clamp(vmax-link.v,-dv,dv);
  if(wm>.05&&S.free)link.u=clamp(link.u+(-wx*g.tz+wz*g.tx)*WALK*dt,-S.free,S.free);
  const o=Math.hypot(link.ox,link.oz);if(o>0){const k=Math.max(0,1-Math.max(.8,1.5*link.v)*dt/o);link.ox*=k;link.oz*=k;if(o<.004)link.ox=link.oz=0}
  let ns=link.s+link.v*link.sign*dt;const off=Math.hypot(link.ox,link.oz)>.01;if(ns<=0&&link.sign<0&&!off){leave(0);return}if(ns>=S.L&&link.sign>0&&!off){leave(1);return}
  link.s=clamp(ns,0,S.L);put();
  if(want&&l.kind==='stair'&&fwd&&manual>.6){const t=Math.atan2(-g.tx*link.sign,-g.tz*link.sign),d=wrap(t-h);h=wrap(h+clamp(d*5*dt,-2.6*dt,2.6*dt))}
  if(link.v>.05){vx=g.tx*link.v*link.sign;vz=g.tz*link.v*link.sign}else vx=vz=0}
 const W={json,R,floors:FL,get links(){return LK.filter(on)},index:idx,
  get sinceLook(){return manual},get state(){return state},get h(){return h},set h(v){h=wrap(v)},
  dist:(floor,px,pz)=>sample(typeof floor==='string'?idx[floor]:floor,px,pz),
  floorY:floor=>fy(typeof floor==='string'?idx[floor]:floor),
  turn(d){h=wrap(h+d);manual=0},
  setState(s){if(s===state)return{moved:false};let end=null;if(link){end=link.s>link.S.L/2?1:0;const p=link.S.p,q=end?p[p.length-1]:p[0];fi=end?link.l.b:link.l.a;x=q[0];z=q[2];link=null;vx=vz=0}
   state=s;bin=raw[s];const o=FL[fi];if(o.only&&o.only!==s){const q=W.nearestFree(o.out.floor,o.out.x,o.out.z,R+.002);fi=idx[o.out.floor];x=q.x;z=q.z;y=fy(fi);link=null;vx=vz=0;return{moved:true}}
   const px=x,pz=z,q=W.nearestFree(fi,x,z,R);if(q){x=q.x;z=q.z}y=fy(fi);const moved=end!==null||Math.hypot(x-px,z-pz)>.3;if(moved)vx=vz=0;return{moved}},
  place(p){link=null;vx=vz=0;fi=typeof p.floor==='string'?idx[p.floor]:p.floor??fi;const q=W.nearestFree(fi,p.x,p.z,R+.002);if(!q)return false;x=q.x;z=q.z;y=fy(fi);if(p.h!==undefined)h=wrap(p.h);dir=h;return true},
  // free point nearest to (px, pz) with clearance m; reach = largest distance searched
  nearestFree(floor,px,pz,m=R+.03,reach=99){const i=typeof floor==='string'?idx[floor]:floor,f=FL[i];if(sample(i,px,pz)>=m)return{x:px,z:pz};let best=null,bd=reach*reach;const v0=Math.ceil((m+.55)*100);for(let r=1;r<f.h-1;r++){const cz=f.z0+(r+.5)*f.cell,dz=cz-pz;if(dz*dz>=bd)continue;for(let c=1;c<f.w-1;c++){if(bin[f.off+r*f.w+c]<v0)continue;const cx=f.x0+(c+.5)*f.cell,d=(cx-px)*(cx-px)+dz*dz;if(d<bd){bd=d;best={x:cx,z:cz}}}}return best},
  enterLink(id,end){const l=LK.find(k=>k.id===id);if(link||!on(l)||(end?l.b:l.a)!==fi)return false;const m=mouth(l,end);if(m.along<-.45||m.along>.6||Math.abs(m.side)>l.st[state].free+.45)return false;enter(l,end,m);return true},
  body(){return{x,y,z,h,dir,floor:FL[fi].id,link:link?link.l.id:null,linkSign:link?link.sign:0,speed:link?link.v:Math.hypot(vx,vz),blocked:blockT>.15,edge:blockT>.15&&!link&&fy(fi)>1}},
  // in: fx right, fz forward (-1..1) in the frame of the heading, or wx, wz in the walk frame
  step(dt,o={}){dt=clamp(dt||0,0,.05);manual+=dt;const s=Math.sin(h),c=Math.cos(h);let wx,wz,fwd;if(o.wx!==undefined){wx=o.wx;wz=o.wz;fwd=false}else{const a=o.fx||0,b=o.fz||0;wx=c*a-s*b;wz=-s*a-c*b;fwd=b>.3&&Math.abs(a)<.35}
   let wm=Math.hypot(wx,wz);if(!(wm<1e6)){wx=wz=wm=0}if(wm>1){wx/=wm;wz/=wm;wm=1}
   const px=x,pz=z;
   if(!link&&wm>.1&&!o.noLink)for(const l of LK){if(!on(l))continue;let hit=false;for(let e=0;e<2&&!hit;e++){if((e?l.b:l.a)!==fi)continue;const m=mouth(l,e);if(m.along<-.3||m.along>.5||Math.abs(m.side)>l.st[state].free+(l.kind==='door'?.12:.32)||(wx*m.tx+wz*m.tz)<.55*wm)continue;enter(l,e,m);hit=true}if(hit)break}
   if(link)stepLink(dt,wx,wz,wm,fwd,o.wx!==undefined?0:Math.abs(o.fz||0)>.3?o.fz:o.fx);
   else{const V=o.run?FAST:WALK,tx=wx*V,tz=wz*V,ax=tx-vx,az=tz-vz,a=Math.hypot(ax,az),m=V/ACC*dt;if(a<=m){vx=tx;vz=tz}else{vx+=ax/a*m;vz+=az/a*m}
    const L=Math.hypot(vx,vz)*dt;if(L>1e-7){const n=Math.ceil(L/.05),dx=vx*dt/n,dz=vz*dt/n;for(let i=0;i<n;i++)slide(dx,dz);const mx=x-px,mz=z-pz,got=Math.hypot(mx,mz);if(got<L*.6){const k=dt?1/dt:0;vx=mx*k;vz=mz*k}}
    y=fy(fi)}
   const go=Math.hypot(x-px,z-pz);if(go>.15*dt)dir=Math.atan2(-(x-px),-(z-pz));if(wm>.1&&go<.12*WALK*wm*dt)blockT+=dt;else blockT=0;
   return W.body()},
  bytes:()=>bin,
  linkDir(){const g=at(link.S,link.s);return[g.tx,g.tz]},
  save:()=>({state,fi,x,y,z,h,vx,vz,dir,manual,blockT,link:link?{...link}:null}),
  load(o){state=o.state;bin=raw[state];fi=o.fi;x=o.x;y=o.y;z=o.z;h=o.h;vx=o.vx;vz=o.vz;dir=o.dir;manual=o.manual;blockT=o.blockT;link=o.link?{...o.link}:null}};
 return W}

// Route search on the floor cells and across links, and the follower for "walk there". No three.js, no DOM.
const CLEAR=.27,NEAR=.45,SQ=Math.SQRT2;
let mem=null; // work arrays, kept between searches
function room(n){if(mem&&mem.n>=n){mem.run++;return mem}mem={n,run:1,mark:new Int32Array(n),g:new Float32Array(n),from:new Int32Array(n),heapK:new Float32Array(n*4),heapV:new Int32Array(n*4),shut:new Int32Array(n)};return mem}

export function lineFree(W,floor,x0,z0,x1,z1,m=.26){const L=Math.hypot(x1-x0,z1-z0),n=Math.max(1,Math.ceil(L/.08));for(let i=0;i<=n;i++)if(W.dist(floor,x0+(x1-x0)*i/n,z0+(z1-z0)*i/n)<m)return false;return true}

// one floor: A* over cells with clearance, 8 neighbours, then straightened by line of sight -> [[x,z],..] or null
function onFloor(W,fi,a,b){const f=W.floors[fi],w=f.w,h=f.h,M=room(w*h),{mark,g,from,heapK,heapV,shut}=M,run=M.run;
 if(lineFree(W,fi,a.x,a.z,b.x,b.z))return[[a.x,a.z],[b.x,b.z]];
 const cx=i=>f.x0+(i%w+.5)*f.cell,cz=i=>f.z0+((i/w|0)+.5)*f.cell,bin=W.bytes(),off=f.off,lo=Math.ceil((CLEAR+.55)*100),near=Math.ceil((NEAR+.55)*100);
 const cell=p=>{const c=Math.floor((p.x-f.x0)/f.cell),r=Math.floor((p.z-f.z0)/f.cell);let best=-1,bd=1e9;for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++){const x=c+i,y=r+j;if(x<1||y<1||x>=w-1||y>=h-1)continue;const k=y*w+x;if(bin[off+k]<lo)continue;const d=Math.hypot(cx(k)-p.x,cz(k)-p.z)+(lineFree(W,fi,p.x,p.z,cx(k),cz(k),.245)?0:1);if(d<bd){bd=d;best=k}}return best};
 const s=cell(a),t=cell(b);if(s<0||t<0)return null;const tx=t%w,ty=t/w|0;let hn=0;
 const H=k=>{const dx=Math.abs(k%w-tx),dy=Math.abs((k/w|0)-ty);return(dx>dy?dx+(SQ-1)*dy:dy+(SQ-1)*dx)*1.0005};
 const push=(k,v)=>{let i=hn++;while(i>0){const p=(i-1)>>1;if(heapK[p]<=k)break;heapK[i]=heapK[p];heapV[i]=heapV[p];i=p}heapK[i]=k;heapV[i]=v};
 const pop=()=>{const r=heapV[0],k=heapK[--hn],v=heapV[hn];let i=0;for(;;){let c=2*i+1;if(c>=hn)break;if(c+1<hn&&heapK[c+1]<heapK[c])c++;if(heapK[c]>=k)break;heapK[i]=heapK[c];heapV[i]=heapV[c];i=c}heapK[i]=k;heapV[i]=v;return r};
 mark[s]=run;g[s]=0;from[s]=-1;push(H(s),s);const D=[1,-1,w,-w,1+w,1-w,w-1,-1-w];let ok=false;
 while(hn){const k=pop();if(shut[k]===run)continue;shut[k]=run;if(k===t){ok=true;break}const c=k%w;if(c<1||c>=w-1||k<w||k>=w*(h-1))continue;const gk=g[k];
  for(let i=0;i<8;i++){const n=k+D[i],v=bin[off+n];if(v<lo||shut[n]===run)continue;const c2=gk+(i<4?1:SQ)*(v<near?1.5:1);if(mark[n]!==run||c2<g[n]-1e-4){mark[n]=run;g[n]=c2;from[n]=k;if(hn<heapK.length)push(c2+H(n),n)}}}
 if(!ok)return null;const pts=[];for(let k=t;k>=0;k=from[k])pts.push([cx(k),cz(k)]);pts.reverse();pts[0]=[a.x,a.z];pts.push([b.x,b.z]);
 const out=[pts[0]];let i=0;while(i<pts.length-1){let j=i+1,step=1,lo2=i+1;while(j+step<pts.length&&lineFree(W,fi,pts[i][0],pts[i][1],pts[j+step][0],pts[j+step][1])){j+=step;lo2=j;step=Math.min(step*2,16)}j=lo2;while(j+1<pts.length&&lineFree(W,fi,pts[i][0],pts[i][1],pts[j+1][0],pts[j+1][1]))j++;out.push(pts[j]);i=j}
 return out}
const len=p=>{let s=0;for(let i=1;i<p.length;i++)s+=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]);return s};

// from, to: {floor, x, z}. Result: [{floor,x,z,link?,end?}]; a point with link = walk this link, starting at end 0 (a) or 1 (b); x, z is where it comes out
export function findPath(W,from,to){const ix=f=>typeof f==='string'?W.index[f]:f,fa=ix(from.floor),fb=ix(to.floor);if(fa===undefined||fb===undefined)return null;
 let t={x:to.x,z:to.z};if(W.dist(fb,t.x,t.z)<CLEAR){t=W.nearestFree(fb,t.x,t.z,CLEAR+.01,3);if(!t)return null}
 const a={x:from.x,z:from.z},st=W.state,E=(l,e)=>{const p=l.st[st].p,q=e?p[p.length-1]:p[0];return{x:q[0],z:q[2]}},chains=[];
 // chains of links between the two floors, shortest estimate first
 (function go(f,p,used,cost,ch){if(f===fb)chains.push({cost:cost+Math.hypot(p.x-t.x,p.z-t.z),ch});if(ch.length>4)return;for(const l of W.links){if(used.includes(l.id))continue;for(const e of[0,1]){if((e?l.b:l.a)!==f)continue;const nf=e?l.a:l.b;if(used.includes('f'+nf)||nf===fa)continue;const s=E(l,e);go(nf,E(l,1-e),[...used,l.id,'f'+nf],cost+Math.hypot(p.x-s.x,p.z-s.z)+l.st[st].L,[...ch,[l,e]])}}})(fa,a,[],0,[]);
 chains.sort((p,q)=>p.cost-q.cost);let best=null,bl=1e9;
 for(const{cost,ch}of chains){if(cost>=bl)break;let f=fa,p=a,sum=0,ok=true;const out=[{floor:W.floors[fa].id,x:a.x,z:a.z}];
  for(let i=0;i<=ch.length&&ok;i++){const[l,e]=ch[i]||[];let q=l?E(l,e):t;
   if(l){const S=l.st[st];if(S.free){const g=S.seg[e?S.seg.length-1:0],u=Math.max(-S.free,Math.min(S.free,-(p.x-q.x)*g.tz+(p.z-q.z)*g.tx));const c={x:q.x-g.tz*u,z:q.z+g.tx*u};if(W.dist(f,c.x,c.z)>=CLEAR-.02)q=c}}
   const s=onFloor(W,f,p,q);if(!s){ok=false;break}sum+=len(s);for(let k=1;k<s.length;k++)out.push({floor:W.floors[f].id,x:s[k][0],z:s[k][1]});
   if(l){f=e?l.a:l.b;p=E(l,1-e);sum+=l.st[st].L;out.push({floor:W.floors[f].id,x:p.x,z:p.z,link:l.id,end:e})}}
  if(ok&&sum<bl){bl=sum;best=out}}
 if(best)best.length_m=bl;return best}

// walks a route: go(target) -> metres or 0; update(dt) -> {wx,wz,run} for W.step or null when there is nothing to do
export function createFollower(W){let R=null,i=0,goal=null,still=0,lx=0,lz=0,tries=0,face=null,on=null;const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
 const F={get active(){return!!R},get goal(){return goal},run:false,
  go(to,o={}){const b=W.body();let from=b;if(b.link){const l=W.links.find(k=>k.id===b.link),S=l.st[W.state],e=b.linkSign>0?1:0,p=e?S.p[S.p.length-1]:S.p[0];from={floor:W.floors[e?l.b:l.a].id,x:p[0],z:p[2]};on=b.linkSign}else on=null;
   const r=findPath(W,from,to);if(!r){F.stop();return 0}R=r;i=1;goal=to;still=0;tries=o.again?tries:0;lx=b.x;lz=b.z;face=to.h??null;return Math.max(.01,r.length_m)},
  stop(){R=null;goal=null},
  update(dt){if(!R)return null;const b=W.body();still+=dt;if(Math.hypot(b.x-lx,b.z-lz)>.06){lx=b.x;lz=b.z;still=0}
   if(still>1){if(++tries>3){F.stop();return null}const g=goal;if(!F.go(g,{again:true}))return null}
   let dx,dz;if(b.link){const l=W.links.find(k=>k.id===b.link),s=W.linkDir();dx=s[0]*b.linkSign;dz=s[1]*b.linkSign;if(!on)on=b.linkSign;turn(dx,dz,dt);return{wx:dx,wz:dz}}
   if(on){on=null;if(R[i]&&R[i].link)i++}
   for(;;){const p=R[i];if(!p){const f=face;R=null;goal=null;if(f!==null)W.h=f;return null}if(p.link){if(W.enterLink(p.link,p.end)){on=1;const s=W.linkDir(),k=p.end?-1:1;return{wx:s[0]*k,wz:s[1]*k}}const q=R[i-1];dx=q.x-b.x;dz=q.z-b.z;break}
    dx=p.x-b.x;dz=p.z-b.z;const last=i===R.length-1;if(Math.hypot(dx,dz)<(last?.06:.12)){i++;continue}break}
   const d=Math.hypot(dx,dz)||1,last=i>=R.length-1,k=last?Math.min(1,Math.max(.15,d/.35)):1;if(d>.15)turn(dx,dz,dt);return{wx:dx/d*k,wz:dz/d*k,run:F.run&&!last,noLink:true}}};
 function turn(dx,dz,dt){if(W.sinceLook<1.2)return;const d=wrap(Math.atan2(-dx,-dz)-W.h);W.h=W.h+Math.max(-2.4*dt,Math.min(2.4*dt,d*4*dt))}
 return F}

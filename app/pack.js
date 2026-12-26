// Loader of the packed model: zones, near / far, three states, doors, picking.
// loadPack(base, onProgress(bytes, total), {bus, phone, gate}) -> P once the far set of all zones is there ; the near sets follow by distance, at most 4 downloads at a time ; gate.on = true: no new download starts (a 360 degree picture is loading), gate.few: one at a time, gate.go() goes on.
//  P.group  P.json  P.movers  P.setShade(S)  P.update(camPos, dt) -> true when a new picture is needed  P.setState('final'|'gap'|'now')  P.pick(x, y) -> Promise<{part, dist, point}|null>
//  P.part(id) -> {unit, name, st, mat}  P.door(id, 0..1)  P.mode('view'|'sun'|'pick'|'warm'|'mask')  P.select(part or -1)  P.marks() -> is there anything to outline  P.near(metres)  P.stats()  P.loaded -> Promise, all near sets are there
// Missing parts (state 'gap'): solid ones are drawn in full orange, glass and large sheets only go into the mask picture, from which shade.js makes an outline and a light fill.
// Closed solids (flag 8 of 40_pack.py) are drawn with their front faces only.
// Every zone is cut into small chunks after loading; only the chunks inside the picture are drawn, near ones first, with one call per zone (multi draw).
import {unpack} from './gz.js';
import * as THREE from 'three';import {MeshoptDecoder} from '../vendor/meshopt_decoder.module.js';
const STOREY={tower1:[-9,4.6],tower2:[4.6,9.2],tower3:[9.2,99]};
const CH=900,FAR0=12.5,FARP=12,FARG=9.5,HYST=2,SHEET=/glass|_mesh$|canopy_(edge|top|soffit)|side_sheet|_roof$|tower_(plywood|ceiling)|room_(bands|skirting|floor|wall)/;

export async function loadPack(base,onProgress=()=>{},{bus=null,phone=false,gate={on:false}}={}){
 const get=async(u,json)=>{for(let i=0;;i++){try{const r=await fetch(base+u);if(!r.ok)throw Error(u+' '+r.status);return json?await r.json():await unpack(await r.arrayBuffer())}catch(e){if(i)throw e;await new Promise(f=>setTimeout(f,400))}}};
 const[J,PT]=await Promise.all([get('data/pack.json',1),get('data/parts.json',1)]);await MeshoptDecoder.ready;
 const sheets=Uint8Array.from(PT.parts,p=>p[2]===1&&(SHEET.test(p[1])||/^glass/.test((J.mats[p[3]]||{}).id||''))?1:0);let sel=-1;const group=new THREE.Group();group.name='model';let shade=null,state='final',mode='view',nearR=phone?FARP:FAR0,cam=null,dirty=true,cpu=0,redraw=false;const maxNear=phone?4:99,triNear=phone?270000:1e9,failed=[];
 // ---------- downloads: four at a time, the most urgent first
 let busy=0;const queue=[];gate.go=()=>pump();const load=(u,pri)=>new Promise((ok,no)=>{queue.push({u,pri,ok,no});pump()});
 function pump(){while(!gate.on&&busy<(gate.few?1:4)&&queue.length){let k=0;for(let i=1;i<queue.length;i++)if(queue[i].pri()<queue[k].pri())k=i;const q=queue.splice(k,1)[0];busy++;get(q.u).then(q.ok,q.no).finally(()=>{busy--;pump()})}}
 // ---------- one level of one zone
 const box3=(a,b)=>new THREE.Box3(new THREE.Vector3(...a),new THREE.Vector3(...b));
 function decode(z,L,buf){const v=new Uint8Array(L.nv*16),ix=new Uint32Array(L.ni);MeshoptDecoder.decodeVertexBuffer(v,L.nv,16,new Uint8Array(buf,L.vb[0],L.vb[1]));MeshoptDecoder.decodeIndexBuffer(new Uint8Array(ix.buffer),L.ni,4,new Uint8Array(buf,L.ib[0],L.ib[1]));
  const u=new Uint16Array(v.buffer),n=L.nv,pos=new Uint16Array(n*4),nor=new Uint16Array(n*2),mat=new Uint8Array(n*4);for(let i=0,a=0,b=0,c=0;i<n;i++,a+=8,b+=4,c+=2){pos[b]=u[a];pos[b+1]=u[a+1];pos[b+2]=u[a+2];pos[b+3]=u[a+3];nor[c]=u[a+4];nor[c+1]=u[a+5];mat[b]=v[a*2+12];mat[b+1]=v[a*2+13];mat[b+2]=sheets[pos[b+3]]}
  const idx=new Uint32Array(L.ni),chunks=[];for(const r of L.ranges)cut(L,r,pos,ix,idx,chunks,mat);
  const g=new THREE.BufferGeometry(),at=(a,k,nm)=>{const o=new THREE.BufferAttribute(a,k,nm);o.onUpload(function(){this.array=null});return o};g.setAttribute('aPos',at(pos,4,false));g.setAttribute('aNor',at(new Int16Array(nor.buffer),2,true));g.setAttribute('aMat',at(mat,4,false));g.setIndex(at(idx,1,false));
  const s=65535/2;g.boundingSphere=new THREE.Sphere(new THREE.Vector3((z.box[0]+z.box[3])/2-L.org[0],(z.box[1]+z.box[4])/2-L.org[1],(z.box[2]+z.box[5])/2-L.org[2]).divideScalar(L.step),s);return{L,g,chunks,lit:{},tri:L.ni/3}}
 // triangles in the order of a space filling curve, cut into pieces of at most CH ; inside a cell the cache order of the file stays
 function cut(L,r,pos,ix,out,chunks,mat){const m=r.n/3,cell=Math.max(1,.55/L.step),K=new Float64Array(m),sp=x=>{x&=1023;x=(x|x<<16)&0x30000ff;x=(x|x<<8)&0x300f00f;x=(x|x<<4)&0x30c30c3;return(x|x<<2)&0x9249249};
  for(let t=0;t<m;t++){const i=r.i0+t*3,a=ix[i]*4,b=ix[i+1]*4,c=ix[i+2]*4;const x=(pos[a]+pos[b]+pos[c])/3/cell|0,y=(pos[a+1]+pos[b+1]+pos[c+1])/3/cell|0,q=(pos[a+2]+pos[b+2]+pos[c+2])/3/cell|0;K[t]=((mat[a+2]?2:0)+(mat[a+1]&8?1:0))*2251799813685248+(sp(x)+sp(y)*2+sp(q)*4)*2097152+t}K.sort(); // first by kind: open or closed solid, sheet or not
  let o=r.i0,s=0,last=-1,kind=-1;const S=L.step,O=L.org;const end=e=>{const lo=[1e9,1e9,1e9],hi=[-1,-1,-1],who=[];for(let i=r.i0+s*3;i<r.i0+e*3;i++){const p=out[i]*4,w=pos[p+3];if(who[who.length-1]!==w&&!who.includes(w))who.push(w);for(let k=0;k<3;k++){const v=pos[p+k];if(v<lo[k])lo[k]=v;if(v>hi[k])hi[k]=v}}
   const c=[0,1,2].map(k=>O[k]+(lo[k]+hi[k])/2*S),h=[0,1,2].map(k=>(hi[k]-lo[k])/2*S);chunks.push({i0:r.i0+s*3,n:(e-s)*3,cx:c[0],cy:c[1],cz:c[2],hx:h[0],hy:h[1],hz:h[2],st:r.st,mov:r.mov,glass:r.pass==='glass',sheet:kind>1,shut:kind%2===1,who,d:0});s=e};
  for(let t=0;t<m;t++){const kd=Math.floor(K[t]/2251799813685248),k=K[t]-kd*2251799813685248,q=Math.floor(k/2097152),w=k-q*2097152,big=q>>9;if(kd!==kind){if(t>s)end(t);kind=kd}else if(t-s>=CH||t-s>=CH/3&&big!==last)end(t);last=big;const i=r.i0+w*3;out[o++]=ix[i];out[o++]=ix[i+1];out[o++]=ix[i+2]}if(m>s)end(m)}
 // ---------- light of one state for one level
 const lk=()=>state==='final'?'final':'now';
 async function light(z,lod,k,pri=()=>0){const o=z[lod],L=o.L,f=L.lit&&L.lit[k];if(!f||o.lit[k])return;const p=o.lit[k]=load(`data/${f}?v=${L.geo}`,pri);try{const b=await p,a=new Uint8Array(L.nv*4);MeshoptDecoder.decodeVertexBuffer(a,L.nv,4,new Uint8Array(b));const t=new THREE.BufferAttribute(a,4,true);t.onUpload(function(){this.array=null});if(!z[lod])return;o.lit[k]=t;if(k===lk()){o.g.setAttribute('aLit',t);redraw=true}}catch(e){delete o.lit[k];console.warn('light',e)}}
 // ---------- meshes: per level and mover: solid (open surfaces, both sides), solidF (closed ones, front faces), glass, gap (missing solids), mask (outlines)
 const KIND={solid:c=>!c.glass&&!c.shut,solidF:c=>!c.glass&&c.shut,glass:c=>c.glass,gap:c=>c.st===1&&!c.sheet,mask:()=>true},KINDS=Object.keys(KIND);
 function mesh(z,o,kind,mov,near){const m=new THREE.Mesh(o.g,S(kind));m.isBatchedMesh=true;m.colorTexture=null;m._matricesTexture=null;m._indirectTexture=null;m._multiDrawInstances=null;const list=o.chunks.filter(c=>c.mov===mov&&KIND[kind](c));
  m._multiDrawStarts=new Int32Array(list.length);m._multiDrawCounts=new Int32Array(list.length);m._multiDrawCount=0;m.frustumCulled=false;m.matrixAutoUpdate=false;m.userData={z,o,kind,mov,near,list,tri:0};if(kind==='solid'||kind==='solidF')m.userData.depth=shade.depth;if(kind==='glass')m.renderOrder=3;
  m.onBeforeRender=(r,sc,c,geo,mt)=>{if(mode==='view'||mode==='warm'){cam=c;if(kind!=='gap'&&kind!=='mask')shade.useEnv(z.id,mt)}fill(m,c)};place(m);group.add(m);return m}
 const S=k=>shade[k],shift=(mov,v)=>{const q=J.movers.find(x=>x.id===mov);if(!q)return[0,0,0];if(q.kind==='crane')return lk()==='now'?q.now:[0,0,0];const d=(doors[mov]||0)*q.dist;return q.axis.map(a=>a*d)},doors={};
 function place(m){const L=m.userData.o.L,d=m.userData.off=m.userData.mov?shift(m.userData.mov):[0,0,0];m.matrix.makeScale(L.step,L.step,L.step).setPosition(L.org[0]+d[0],L.org[1]+d[1],L.org[2]+d[2]);m.matrixWorld.copy(m.matrix);m.matrixWorldNeedsUpdate=true}
 // chunks inside the picture, near ones first (glass: far ones first)
 const fr=Array.from({length:6},()=>new Float64Array(4)),pm=new THREE.Matrix4();let frOf=null,frKey='';
 function planes(c){pm.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse);const e=pm.elements,k=e[0]+','+e[5]+','+e[8]+','+e[9]+','+e[1]+','+e[12]+','+e[13]+','+e[14]+','+e[2]+','+e[6]+','+e[10];if(frOf===c&&frKey===k)return;frOf=c;frKey=k;for(let i=0;i<3;i++)for(let s=0;s<2;s++){const q=fr[i*2+s],g=s?-1:1;let l=0;for(let j=0;j<4;j++)q[j]=e[j*4+3]+g*e[j*4+i];l=Math.hypot(q[0],q[1],q[2])||1;for(let j=0;j<4;j++)q[j]/=l}}
 const show=[];function fill(m,c){const t=performance.now(),u=m.userData,L=u.list,A=m._multiDrawStarts,B=m._multiDrawCounts,off=u.off,gap=u.kind==='gap',mask=u.kind==='mask',ghost=state==='gap',now=state!=='final',sun=mode==='sun'||mode==='warm';let n=0,tri=0;show.length=0;if(!sun)planes(c);const e=c.matrixWorld.elements,px=e[12]-off[0],py=e[13]-off[1],pz=e[14]-off[2];
  for(let i=0;i<L.length;i++){const k=L[i];if(mask){if(mode!=='warm'&&!(ghost&&k.sheet)&&!(mode==='mask'&&sel>=0&&k.who.includes(sel)&&!(k.st===2&&!now||k.st===1&&state==='now')))continue}else if(!gap&&mode!=='warm'&&(k.st===1&&now||k.st===2&&!now))continue;if(!sun){let ok=true;for(let j=0;j<6;j++){const p=fr[j];if(p[0]*(k.cx+off[0])+p[1]*(k.cy+off[1])+p[2]*(k.cz+off[2])+p[3]<-(Math.abs(p[0])*k.hx+Math.abs(p[1])*k.hy+Math.abs(p[2])*k.hz)){ok=false;break}}if(!ok)continue;const x=Math.max(0,Math.abs(k.cx-px)-k.hx),y=Math.max(0,Math.abs(k.cy-py)-k.hy),z=Math.max(0,Math.abs(k.cz-pz)-k.hz);k.d=x*x+y*y+z*z}show.push(k)}
  if(!sun&&show.length>1)show.sort(u.kind==='glass'?(a,b)=>b.d-a.d:(a,b)=>a.d-b.d);
  for(const k of show){if(n&&A[n-1]/4+B[n-1]===k.i0)B[n-1]+=k.n;else{A[n]=k.i0*4;B[n]=k.n;n++}tri+=k.n}m._multiDrawCount=n;u.tri=tri/3;cpu+=performance.now()-t}
 function build(z,lod){const o=z[lod];if(!o||o.meshes||!shade)return;const near=lod==='near';o.meshes=[];const has=(k,mov)=>o.chunks.some(c=>c.mov===mov&&KIND[k](c)),movs=[...new Set(o.chunks.map(c=>c.mov))];for(const v of movs)for(const k of KINDS)if(has(k,v))o.meshes.push(mesh(z,o,k,v,near));
  const t=o.lit[lk()];if(t&&t.isBufferAttribute)o.g.setAttribute('aLit',t);visible()}
 const fine=z=>!!(z.near&&z.near.meshes); // the near set counts only when it can be drawn: until its light has come the far set stays
 function visible(){for(const z of zones){const best=fine(z)?'near':'far',use=mode==='sun'?best:fine(z)&&(z.close||!z.far)?'near':'far';for(const l of['near','far']){const o=z[l];if(!o||!o.meshes)continue;for(const m of o.meshes){const k=m.userData.kind;m.visible=mode==='warm'||l===use&&(k==='mask'?mode==='mask'||mode==='pick'&&state==='gap':mode!=='mask'&&(k!=='gap'||state==='gap'&&mode!=='sun'))}}}}
 // ---------- start: far set of all zones, then the near ones by distance
 const zones=J.zones.map(z=>({id:z.id,key:z.key,box:z.box,J:z,near:null,far:null,close:false,d:1e9,asked:false}));const size=L=>Math.max(L.vb[0]+L.vb[1],L.ib[0]+L.ib[1]),litOf=L=>L.lit&&L.lit.final?L.nv*1.6:0,total=zones.reduce((s,z)=>s+size(z.J.far),0);let done=0;onProgress(0,total);
 const url=L=>`data/${L.url}?v=${L.geo||J.date}`;
 await Promise.all(zones.map(async z=>{try{const b=await load(url(z.J.far),()=>0);z.far=decode(z,z.J.far,b);await light(z,'far','final')}catch(e){failed.push(z.J.far.url);console.warn('zone',z.key,e)}done+=size(z.J.far);onProgress(done,total)}));
 if(failed.length>2)throw Error('model files missing: '+failed.join(', '));
 let allNear;const loaded=new Promise(f=>allNear=f);let open=zones.length;
 async function fetchNear(z){if(z.asked||z.near)return;z.asked=true;try{const b=await load(url(z.J.near),()=>z.d);await new Promise(f=>requestAnimationFrame(f));z.near=decode(z,z.J.near,b);await light(z,'near',lk(),()=>z.d);build(z,'near');redraw=true;dirty=true;visible();bus&&bus.emit('sun')}catch(e){failed.push(z.J.near.url);console.warn('zone',z.key,e)}finally{if(phone&&z.near)z.asked=false;if(--open===0){allNear();rest()}}}
 // the light of the other states, when everything else is there
 function rest(){if(phone)return;for(const k of['final','now'])for(const z of zones)for(const l of['far','near'])if(z[l])light(z,l,k,()=>100)}
 function drop(z){const o=z.near;if(!o)return;for(const m of o.meshes||[])group.remove(m);o.g.dispose();z.near=null;z.close=false;open++}
 const P={group,json:J,base,bus,phone,movers:J.movers||[],parts:PT.parts,loaded,failed,
  select(id){sel=id??-1},marks:()=>sel>=0||state==='gap',
  setShade(s){shade=s;for(const z of zones)for(const l of['far','near'])if(z[l])build(z,l);visible()},
  mode(m){if(m===mode)return;mode=m;visible()},near(d){nearR=d;dirty=true},get nearDist(){return nearR},
  update(c){let ch=redraw;redraw=false;const cr=lk()==='now'&&J.movers.find(q=>q.kind==='crane'),reach=state==='gap'?Math.min(nearR,FARG):nearR;for(const z of zones){let b=z.box;if(cr&&z.key==='crane')b=b.map((v,i)=>v+cr.now[i%3]);z.d=Math.hypot(Math.max(b[0]-c.x,0,c.x-b[3]),Math.max(b[1]-c.y,0,c.y-b[4]),Math.max(b[2]-c.z,0,c.z-b[5]))}
   const st=z=>{const r=STOREY[z.key];return r&&(c.y<r[0]||c.y>=r[1])?1:0},l=[...zones].sort((a,b)=>a.d-b.d||st(a)-st(b));let n=0,nt=0; // inside several boxes at once (tower): the storey with the eye in it first
   for(const z of l){const surround=z.key==='far'||z.key==='yard',want=phone&&surround?false:z.d<reach+(z.close?HYST:0)&&n<maxNear&&(!n||nt+z.J.near.ni/3<triNear);if(want){n++;nt+=z.J.near.ni/3;if(!z.near)fetchNear(z)}else if(!phone)fetchNear(z);const k=want&&fine(z);if(k!==z.close){z.close=k;ch=true}}
   if(phone){const o=l.filter(z=>fine(z)&&!z.close);if(o.length+n>maxNear+1)for(const z of o.slice(1))drop(z)}if(ch||dirty){dirty=false;visible()}return ch},
  setState(s){if(s===state)return;const k0=lk();state=s;dirty=true;const k=lk();for(const z of zones)for(const l of['far','near']){const o=z[l];if(!o)continue;if(k!==k0){const t=o.lit[k];if(t&&t.isBufferAttribute)o.g.setAttribute('aLit',t);else light(z,l,k,()=>z.d)}for(const m of o.meshes||[])if(m.userData.mov)place(m)}visible()},
  door(id,v){doors[id]=v;for(const z of zones)for(const l of['far','near'])for(const m of z[l]&&z[l].meshes||[])if(m.userData.mov===id)place(m)},
  part(id){const p=PT.parts[id];return p?{unit:PT.units[p[0]],name:p[1],st:p[2],mat:p[3]}:null},
  // one pixel with part number and distance, read back at once
  async pick(x,y,camera){const c=camera||cam;if(!c||!shade)return null;const r=P.renderer,w=innerWidth,h=innerHeight;tgt??=pickTarget();
   const keep=cam,pc=c.clone();pc.setViewOffset(w,h,Math.floor(x),Math.floor(y),1,1);pc.updateMatrixWorld(true);P.mode('pick');const swap=[];for(const m of group.children)if(m.visible){swap.push([m,m.material]);m.material=shade.pick}
   const gl=r.getContext(),px=new Uint32Array(4),old=r.getRenderTarget(),cc=new THREE.Color();r.getClearColor(cc);const ca=r.getClearAlpha();r.setClearColor(0,0);r.setRenderTarget(tgt);r.clear();r.render(group,pc);gl.readPixels(0,0,1,1,gl.RGBA_INTEGER,gl.UNSIGNED_INT,px);r.setRenderTarget(old);r.setClearColor(cc,ca);for(const[m,t]of swap)m.material=t;P.mode('view');cam=keep;
   if(!px[0])return null;const d=new Float32Array(new Uint32Array([px[1]]).buffer)[0],v=new THREE.Vector3((x+0)/w*2-1,1-y/h*2,.5);c.updateMatrixWorld();v.unproject(c).sub(c.position).normalize().multiplyScalar(d).add(c.position);return{part:px[0]-1,dist:d,point:v.toArray()}},
  stats(){let t=0,near=[],mem=0;for(const z of zones)for(const l of['far','near']){const o=z[l];if(!o)continue;mem+=o.L.nv*16+o.L.ni*4+Object.values(o.lit).filter(a=>a&&a.isBufferAttribute).length*o.L.nv*4;for(const m of o.meshes||[])if(m.visible)t+=m.userData.tri}for(const z of zones)if(z.close)near.push(z.key);const c=cpu;cpu=0;return{state,near,nearLoaded:zones.filter(z=>z.near).length,zones:zones.length,modelTriangles:t,chunks:zones.reduce((s,z)=>s+(z.near?z.near.chunks.length:0),0),bufferMB:+(mem/1048576).toFixed(1),cullMs:+c.toFixed(2),failed}}};
 let tgt=null;function pickTarget(){return new THREE.WebGLRenderTarget(1,1,{format:THREE.RGBAIntegerFormat,type:THREE.UnsignedIntType,internalFormat:'RGBA32UI',minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,depthBuffer:true,generateMipmaps:false})}
 P.warmPick=()=>{const r=P.renderer,cc=new THREE.Color(),ca=r.getClearAlpha();r.getClearColor(cc);tgt??=pickTarget();r.setClearColor(0,0);r.setRenderTarget(tgt);r.render(group,cam);r.setClearColor(cc,ca)};return P}

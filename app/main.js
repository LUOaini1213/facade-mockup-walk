// Start, loop and state of the walk page. Frame: metres, X along the crane rail, Y up, Z = -(across). See walk frame in floors.json.
import * as THREE from 'three';
import {createWalker} from './move.js';import {createFollower} from './path.js';import {createCam,readVox} from './cam.js';import {createInput} from './input.js';
import {loadPack} from './pack.js';import {createShade} from './shade.js';import {createWorld} from './world.js';import {createQuality} from './quality.js';
import {canUnpack,unpack} from './gz.js';import {createPano} from './pano.js';import {createFigure} from './figure.js';import {createUI} from './ui.js';import {createTour} from './tour.js';

export const bus=(()=>{const m=new Map();return{on(n,f){(m.get(n)||m.set(n,new Set()).get(n)).add(f);return()=>m.get(n).delete(f)},emit(n,...a){for(const f of[...(m.get(n)||[])])f(...a)}}})();
const BASE='./',Q=new URLSearchParams(location.search),H=new URLSearchParams(location.hash.slice(1)),TEST=Q.get('test')==='1',$=id=>document.getElementById(id),canvas=$('view'),fade=$('fade');
const file=async(n,json)=>{for(let i=0;;i++){try{const r=await fetch(BASE+n);if(!r.ok)throw Error(n+' '+r.status);return json?await r.json():await unpack(await r.arrayBuffer())}catch(e){if(i)throw e}}};
const store={get(){try{return JSON.parse(sessionStorage.getItem('walk'))||null}catch(_){return null}},set(v){try{v?sessionStorage.setItem('walk',JSON.stringify(v)):sessionStorage.removeItem('walk')}catch(_){}}};
if(location.protocol!=='file:')boot().catch(e=>{console.error(e);bus.emit('error',String(e&&e.message||e));if(!$('ui').firstChild&&window.__fail)window.__fail()}); // no interface yet: the plain sentence of index.html

async function boot(){
 let lang=H.get('l')||(navigator.language||'zh').slice(0,2);if(lang!=='zh')lang='en';const api={bus,get lang(){return lang},setLang(l){lang=l==='en'?'en':'zh';document.documentElement.lang=lang;bus.emit('lang',lang);draw()},places:[],floors:null,begin(){},state:'final',person:1};document.documentElement.lang=lang;
 const [J,PJ]=await Promise.all([file('data/floors.json',1),file('data/places.json',1)]);api.floors=J;api.places=PJ.places;
 const ui=createUI($('ui'),bus,api);
 let renderer=null;try{const gl=Q.get('nogl')?null:canvas.getContext('webgl2',{antialias:false,alpha:false,powerPreference:'high-performance',stencil:false});if(gl)renderer=new THREE.WebGLRenderer({canvas,context:gl,antialias:false})}catch(e){console.warn(e)}
 if(!renderer||typeof WebAssembly!=='object'||!canUnpack){ui.fallback(renderer?'wasm':'webgl2');return}
 renderer.toneMapping=THREE.NoToneMapping;renderer.setClearColor(0xbfd0dc);
 const [ff,fn,vf,vn]=await Promise.all(['floor_final','floor_now','vox_final','vox_now'].map(n=>file(`data/${n}.bin`)));
 const W=createWalker(J,{final:ff,now:fn}),F=createFollower(W),scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(62,1.6,.15,900),C=createCam(camera,{final:readVox(J.vox,vf),now:readVox(J.vox,vn)});
 const P=await loadPack(BASE,(a,n)=>bus.emit('progress',a,n),{bus,phone:matchMedia('(pointer:coarse)').matches&&Math.min(screen.width,screen.height)<600}),S=createShade(renderer,P);P.setShade&&P.setShade(S);
 const world=await createWorld(S,BASE),fig=createFigure(S,{floors:J}),ql=createQuality(renderer,P,n=>S.setSamples(n));scene.add(world.group,P.group,fig.group);
 const pano=await createPano({base:BASE,bus,lang:()=>api.lang});scene.add(pano.markers); // 360 degree pictures; any number of points, also none
 const input=createInput(canvas,bus);input.enabled=false;const phoneW=()=>Math.min(innerWidth,innerHeight)<600;

 // ---------- places, states, persons
 let state='final',person=phoneW()?1:3,started=false,placeKey='start',move={fx:0,fz:0,run:false},over=null,arr=null,turn=null,way=0,selT=-1,wasAuto=false,sun=true,ev=0,lf=0,lastPick=0;
 const place=k=>api.places.find(p=>p.key===k),rad=Math.PI/180;
 const go=k=>{const p=place(k);if(!p)return false;F.stop();arr=turn=null;const q=p.pos[W.state];if(!q){if(!go(p.alt))return false;bus.emit('nofloor');return true}if(!W.place({floor:p.floor,x:q[0],z:q[1],h:p.h*rad}))return false;C.pitch=p.pitch*rad;C.snap();placeKey=k;bus.emit('place',k);draw();return true};
 let fading=0;const faded=f=>{if(TEST||!started){f();return}const id=++fading;fade.style.opacity=1;setTimeout(()=>{if(id!==fading)return;f();draw();setTimeout(()=>{if(id===fading)fade.style.opacity=0},60)},170)};
 Object.assign(api,{body:()=>W.body(),W,cam:C,goto(k){if(!place(k))return false;faded(()=>go(k));return true},
  jumpTo(t){faded(()=>{F.stop();W.place(t);C.snap();draw()})},walkTo(t,o={}){const L=F.go(t);if(L){F.run=o.run??L>12;bus.emit('walk',t,L)}draw();return L},stop(){F.stop()},
  setState(s){if(!['final','gap','now'].includes(s)||s===state)return;state=s;const w=s==='final'?'final':'now';C.setState(w);const r=W.setState(w);if(F.active){const g=F.goal;F.go(g)}P.setState(s);S.setState(s);world.setState&&world.setState(s);fig.setState&&fig.setState(s);sun=true;if(r.moved){C.snap();bus.emit('moved')}bus.emit('state',s);draw()},
  setPerson(n){person=n===3?3:1;C.setMode(person);bus.emit('person',person);draw()},select(id){choose(id??-1);draw()},pickCentre:()=>pickAt(innerWidth/2,innerHeight/2),part:id=>P.part(id),missing:u=>P.missing?P.missing(u):null,
  setQuality(m){ql.set(m);resize()},lock:b=>input.lock(b),input,draw,link(){return location.href.split('#')[0]+`#p=${placeKey}&s=${state}&v=${person}&l=${lang}`},
  begin(){if(started)return;started=true;input.enabled=true;bus.emit('begin');draw()}});
 Object.defineProperties(api,{state:{get:()=>state,configurable:true},person:{get:()=>person,configurable:true},shown:{get:()=>C.autoFirst?1:person},place:{get:()=>placeKey},walking:{get:()=>F.active},quality:{get:()=>ql.level},started:{get:()=>started}});
 const tour=createTour(bus,api);api.tour=tour;
 let panoGoal=null;const openPano=async id=>{const p=pano.point(id),b=W.body();panoGoal=null;if(!p||W.state!=='final')return false;F.stop();bus.emit('any');W.place({floor:p.floor,x:p.pos[0],z:p.pos[2],h:b.h});input.enabled=false;const ok=await pano.open(id,b.h,{pitch:C.pitch,fov:camera.fov});if(!ok)input.enabled=started;draw();return ok};
 pano.onAsk=openPano;pano.onClose=r=>{W.turn(r.heading-W.body().h);C.pitch=r.pitch;C.snap();input.enabled=started;draw()};bus.on('move',(x,z)=>{if(x||z)panoGoal=null});bus.on('place',()=>{panoGoal=null});Object.assign(api,{pano,openPano});

 // ---------- input
 const choose=id=>{S.setSelected(id);selT=id<0?-1:0;S.setTint(id<0?0:.2)};
 bus.on('look',(y,p)=>{turn=null;W.turn(y);C.look(p);draw()});bus.on('zoom',d=>{C.zoom(d);draw()});bus.on('move',(fx,fz,run)=>{move={fx,fz,run};if(fx||fz){F.stop();arr=turn=null}draw()});
 bus.on('tap',tap);bus.on('press',(x,y)=>{pickAt(x,y)});bus.on('sun',()=>{sun=true;draw()});bus.on('draw',draw);
 const list=()=>api.places.filter(p=>p.no!==null).sort((a,b)=>(a.no||10)-(b.no||10));
 bus.on('key',k=>{if(k==='state')api.setState(state==='final'?'gap':state==='gap'?'now':'final');else if(k==='person')api.setPerson(person===1?3:1);else if(k==='card')api.pickCentre();else if(k==='prev'||k==='next'){const l=list(),i=l.findIndex(p=>p.key===placeKey);api.goto(l[(i+(k==='next'?1:l.length-1))%l.length].key)}else if(k.startsWith('place:')){const p=api.places.find(p=>p.no===+k.slice(6));if(p)api.goto(p.key)}});
 const ray=(x,y)=>{const v=new THREE.Vector3(x/innerWidth*2-1,1-y/innerHeight*2,.5);camera.updateMatrixWorld();v.unproject(camera).sub(camera.position).normalize();return v};
 async function pickAt(x,y){const id=++lastPick,r=await P.pick(x,y);if(id!==lastPick)return null;choose(r?r.part:-1);bus.emit('pick',r?r.part:null,r);draw();return r}
 // nearest floor point under the pixel that is part of a floor
 function floorAt(x,y){const o=camera.position,d=ray(x,y);let best=null;J.floors.forEach(f=>{const t=(W.floorY(f.id)-o.y)/d.y;if(!(t>.05&&t<120)||best&&best.t<t)return;const px=o.x+d.x*t,pz=o.z+d.z*t;if(W.dist(f.id,px,pz)<-.12)return;best={floor:f.id,x:px,z:pz,t}});return best}
 const blockAt=(x,y,max)=>{const o=camera.position,d=ray(x,y);for(let t=.3;t<max;t+=.06)if(C.solid(o.x+d.x*t,o.y+d.y*t,o.z+d.z*t))return t;return 1e9};
 // stairs have a click area of their own: flight, stringers and railings, 0.6 m to each side, from 0.45 m under the treads to 1.25 m over them. Result: the stair in front of the wall behind it, or null
 function stairAt(o,d,dist,q,on){const b=W.body(),here=W.index[b.floor];let best=null;for(const l of W.links){if(l.kind!=='stair')continue;const L=l.st[W.state],top=Math.max(L.p[0][1],L.p[L.p.length-1][1]),up=b.y<top-.5;for(const s of L.seg){if(!s.steep)continue;const rx=o.x-s.p[0],ry=o.y-s.p[1],rz=o.z-s.p[2],k=s.dy/s.h,A=[rx*s.tx+rz*s.tz,-rx*s.tz+rz*s.tx,0],D=[d.x*s.tx+d.z*s.tz,-d.x*s.tz+d.z*s.tx,0];A[2]=ry-A[0]*k;D[2]=d.y-D[0]*k;const lo=[-.35,-.6,-.45],hi=[s.h+.35,.6,1.25];let a=0,e=1e9;for(let i=0;i<3;i++){if(Math.abs(D[i])<1e-9){if(A[i]<lo[i]||A[i]>hi[i])e=-1;continue}const u=(lo[i]-A[i])/D[i],v=(hi[i]-A[i])/D[i];a=Math.max(a,Math.min(u,v));e=Math.min(e,Math.max(u,v))}
   if(e<a||a>dist+.05||a<=0&&!(q&&e>dist-.05))continue; // standing inside: only what belongs to the stair
   if(on&&e<dist-.05)continue; // a click on a floor behind the railing means the floor
   const v=q?q[1]-s.p[1]-((q[0]-s.p[0])*s.tx+(q[2]-s.p[2])*s.tz)*k:9,rank=(q&&e>dist-.05&&Math.abs(v)<.3?0:4)+(l.a===here||l.b===here?0:2)+(up?0:1);if(!best||rank<best.rank||rank===best.rank&&a<best.t)best={l,up,rank,t:a}}}return best}
 // where a visitor comes out after a click on a stair or a door, and what he sees there (places.json, arrive)
 const arrive=(way,floor)=>(PJ.arrive||{})[way+':'+floor]||null;
 // a tap: on the ground or on a stair = walk there; on another part = its card
 async function tap(x,y){const id=++lastPick,g=floorAt(x,y),r=await P.pick(x,y);if(id!==lastPick)return null;const o=camera.position,d=ray(x,y);let dist=r?r.dist:P.stats().stub?blockAt(x,y,g?g.t+1:60):1e9;const q=r&&r.point?r.point:dist<1e8?[o.x+d.x*dist,o.y+d.y*dist,o.z+d.z*dist]:null;
  const pm=W.state==='final'&&pano.hit(o,d,dist);panoGoal=null;arr=turn=null;if(pm){choose(-1);bus.emit('pick',null);if(pano.near(W.body())===pm.id){openPano(pm.id);return{pano:pm.id}}const g=pano.point(pm.id),L=api.walkTo({floor:g.floor,x:g.pos[0],z:g.pos[2]});if(L)panoGoal=pm.id;return{pano:pm.id,length:L}}
  const on=q&&J.floors.find(f=>Math.abs(q[1]-W.floorY(f.id))<.07&&W.dist(f.id,q[0],q[2])>-.12);
  const sa=stairAt(o,d,dist,q,!!(on||g&&g.t<dist+.3));if(sa){const L=sa.l.st[W.state].p,up=L[0][1]<L[L.length-1][1]?sa.up:!sa.up,e=up?L[L.length-1]:L[0],fl=W.floors[up?sa.l.b:sa.l.a].id,a=arrive(sa.l.id,fl);return done({floor:fl,x:a&&a.to?a.to[0]:e[0],z:a&&a.to?a.to[1]:e[2]},a,sa.l.id)}
  if(q&&!(on||g&&g.t<dist+.3)){
   if(W.state==='final')for(const dr of J.doors)if(Math.abs(q[0]-dr.at[0])<dr.w/2+.15&&Math.abs(q[2]-dr.at[1])<.4&&q[1]<3.2){const out=W.body().floor!=='room',s=Math.sign(dr.at[1]+13.2)*(out?-1:1);return done({floor:out?'room':'yard',x:dr.at[0],z:dr.at[1]+s*(out?1.4:1.6)},out&&arrive(dr.id,'room'))}
   if(r){choose(r.part);bus.emit('pick',r.part,r);draw()}return{pick:r?r.part:null}}
  const t=on&&q?{floor:on.id,x:q[0],z:q[2]}:g;if(!t)return null;return done(t);
  function done(t,a,stair){choose(-1);bus.emit('pick',null);const L=api.walkTo({floor:t.floor,x:t.x,z:t.z});if(L&&a)arr={...a,floor:t.floor};return{walk:t,length:L,stair}}}
 // mouse over a stair: a hand and one word ; the picture is only asked when a stair is near the pointer at all
 let hov=0,hid=0;bus.on('hover',async(x,y)=>{if(x===null||!started||F.active&&W.body().link){hid++;canvas.style.cursor='';bus.emit('over',null);return}const now=performance.now();if(now-hov<70)return;hov=now;const o=camera.position,d=ray(x,y),me=++hid;let kind=null;if(W.state==='final'&&pano.hit(o,d,30))kind='pano';else if(stairAt(o,d,1e9,null,false)){const r=await P.pick(x,y);if(me!==hid)return;const dist=r?r.dist:1e9,q=r&&r.point,g=floorAt(x,y),on=q&&J.floors.find(f=>Math.abs(q[1]-W.floorY(f.id))<.07&&W.dist(f.id,q[0],q[2])>-.12),s=stairAt(o,d,dist,q,!!(on||g&&g.t<dist+.3));if(s)kind=s.up?'up':'down'}canvas.style.cursor=kind?'pointer':'';bus.emit('over',kind,x,y)});

 // ---------- loop: draws only while something moves; 0.3 s later the mean of a few slightly shifted pictures (soft edges, all pixels), then rest
 let last=0,active=0,rest=false,frames=0,pose='',doors={},still=0;function draw(){active=performance.now();rest=false}
 function resize(){const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.near=Math.min(.15,.24/Math.hypot(1,.601*Math.hypot(1,w/h)));/* the corners of the near plane stay inside the body radius of 0.25 m */camera.updateProjectionMatrix();draw()}
 addEventListener('resize',resize);addEventListener('orientationchange',()=>setTimeout(resize,200));document.addEventListener('visibilitychange',()=>{last=0;draw()});
 function sim(dt,inp){let b;const n=Math.max(1,Math.ceil(dt/.05));for(let i=0;i<n;i++){const u=F.active?F.update(dt/n):null;b=W.step(dt/n,u||inp)}
  let busy=false;if(W.state==='final')for(const m of P.movers||[]){if(m.kind!=='door')continue;const w=Math.hypot(b.x-m.at[0],b.z-m.at[1])<2.7?1:0,v=doors[m.id]||0;if(v!==w){doors[m.id]=Math.max(0,Math.min(1,v+Math.sign(w-v)*dt/.8));P.door(m.id,doors[m.id]);busy=true}}
  if(!b.link&&b.speed>.2)way+=b.speed*dt;if(pano.update(b,started&&W.state==='final'&&!tour.active,way>1.5))draw();if(selT>=0&&selT<1.5){selT+=dt;S.setTint(.2*Math.max(0,Math.min(1,(1.5-selT)/.7)));busy=true}
  // after a stair or a door: the view turns slowly into the room
  if(arr&&!F.active){const a=arr;arr=null;if(b.floor===a.floor&&!b.link){if(a.look){const dx=a.look[0]-b.x,dz=a.look[2]-b.z;turn={t:0,h0:b.h,h1:Math.atan2(-dx,-dz),p0:C.pitch,p1:Math.atan2(a.look[1]-b.y-1.62,Math.hypot(dx,dz))}}if(a.say)bus.emit('arrive',a.say)}}
  if(turn){turn.t=Math.min(1,turn.t+dt/1.1);const k=turn.t*turn.t*(3-2*turn.t),dh=Math.atan2(Math.sin(turn.h1-turn.h0),Math.cos(turn.h1-turn.h0));W.h=turn.h0+dh*k;C.pitch=turn.p0+(turn.p1-turn.p0)*k;if(turn.t>=1)turn=null;busy=true;b=W.body()}
  if(panoGoal&&!F.active){const g=panoGoal;panoGoal=null;if(pano.near(b)===g)openPano(g)}
  if(!over)C.update(dt,b);if(C.autoFirst!==wasAuto){wasAuto=C.autoFirst;bus.emit('auto',wasAuto&&person===3&&started&&!tour.active)}const[e,l]=eye(b);if(ev!==e||lf!==l){const to=(v,t,s)=>Math.abs(t-v)<=s?t:v+Math.sign(t-v)*s;ev=to(ev,e,dt*1.8);lf=to(lf,l,dt*1.6);S.setExposure(ev,lf);busy=true}
  if(fig.update(dt,b,{pitch:C.pitch})===true&&C.showFigure)busy=true;fig.setVisible(!over&&C.showFigure);return[b,busy]}
 // brighter picture in dark places, as an eye or a camera does it: [stops, lift of the darkest light]
 const zone=k=>(P.json&&P.json.zones||[]).filter(z=>k.test(z.key)).map(z=>z.box),RF=zone(/^canopy/),TW=zone(/^tower1/),under=(l,b)=>l.some(q=>b.x>q[0]&&b.x<q[3]&&b.z>q[2]&&b.z<q[5]);
 function eye(b){if(b.floor==='room')return W.state==='final'?[.8,.8]:[.35,.4];if(C.indoor)return W.state==='final'?[1.35,2.2]:[1.25,1.4];if(b.floor==='v4a'||b.floor==='v4b')return[.3,.45];if(b.floor==='yard'&&(W.state==='final'&&under(RF,b)||under(TW,b)))return[.65,.5];return[0,.2]}
 let acc=0;function render(i=-1){if(sun){sun=false;S.drawSun(scene)}if(i<1)S.drawFigure(fig.group,W.body(),!over);S.render(scene,camera,i);frames++}
 let lb='';function loop(t){requestAnimationFrame(loop);const dt=last?Math.min(.2,(t-last)/1000):.016,ms=last?t-last:16;last=t;const inp=input.update(dt);tour.update(dt);const[b,busy]=sim(dt,move);
  const pb=`${b.x.toFixed(3)},${b.z.toFixed(3)},${b.floor},${b.link}`;if(pb!==lb){lb=pb;bus.emit('body',b)}
  pano.signs(camera,innerHeight);const c=camera,k=`${c.position.x.toFixed(4)},${c.position.y.toFixed(4)},${c.position.z.toFixed(4)},${c.rotation.x.toFixed(5)},${c.rotation.y.toFixed(5)},${c.fov.toFixed(2)}`;
  const a=P.update(c.position,dt),w=world.update(dt,c.position);if(k!==pose||busy||inp||a===true||w===true||F.active){pose=k;draw()}ui.update&&ui.update(dt,b);
  if(rest)return;if(performance.now()-active>300){if(!acc){still++;ql.still()}render(acc++);rest=acc>=S.samples;return}acc=0;ql.tick(ms);render()}
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();const b=W.body(),o=store.get();store.set({b,state,person,pitch:C.pitch,n:(o&&o.n||0)+1,started});if(!(o&&o.n>=2))location.reload();else ui.fallback('lost')});

 // ---------- begin: address, or the place before a lost graphics context
 const sv=store.get();W.setState('final');C.setMode(person);go(H.get('p')&&place(H.get('p'))?H.get('p'):'start');if(H.get('v'))api.setPerson(+H.get('v'));if(H.get('s'))api.setState(H.get('s'));
 if(sv&&sv.b){api.setState(sv.state);api.setPerson(sv.person);W.place(sv.b);C.pitch=sv.pitch;ql.set('smooth');setTimeout(()=>store.set(null),60000)}C.snap();resize();camera.updateMatrixWorld();S.drawFigure(fig.group,W.body(),true);S.warm&&S.warm(scene,camera);
 addEventListener('hashchange',()=>{const h=new URLSearchParams(location.hash.slice(1));if(h.get('l'))api.setLang(h.get('l'));if(h.get('s'))api.setState(h.get('s'));if(h.get('v'))api.setPerson(+h.get('v'));if(h.get('p'))api.goto(h.get('p'))});
 requestAnimationFrame(loop);world.loadPlants();ui.ready&&ui.ready();bus.emit('ready');if(!ui.hasStart||sv&&sv.started||TEST&&!Q.get('start'))api.begin();

 if(TEST){const gl=renderer.getContext(),px=new Uint8Array(4),frame=()=>{render();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px)};
  window.__walk={ready:true,bus,api,W,S,THREE,scene,camera,renderer,P,goto:k=>go(k),setState:s=>api.setState(s),setPerson:n=>{api.setPerson(n);C.snap();C.update(0,W.body())},body:()=>({...W.body(),state,person,mode:C.autoFirst?1:person,cam:camera.position.toArray(),pitch:C.pitch}),
   view(v){over=v||null;if(v){camera.position.set(...v.pos);camera.up.set(0,1,0);camera.lookAt(...v.target);if(v.fov){camera.fov=v.fov;camera.updateProjectionMatrix()}fig.setVisible(false)}draw()},
   step(s,i={}){let n=Math.round(s*60),r;while(n-->0)r=sim(1/60,i);draw();return r&&r[0]},tap:(x,y)=>tap(x,y),route:t=>api.walkTo(t),
   frameMs(n=30){const l=[];for(let i=0;i<n;i++){const t=performance.now();frame();l.push(performance.now()-t)}const s=[...l].sort((a,b)=>a-b);return{median:s[n>>1],p95:s[Math.min(n-1,Math.floor(n*.95))],list:l}},
   stats:()=>({calls:S.info.calls,triangles:S.info.triangles,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,frames,still,resting:rest,pixelRatio:renderer.getPixelRatio(),quality:ql.stats?ql.stats():null,pack:P.stats(),shade:S.stats?S.stats():null,world:world.stats?world.stats():null})}}
}

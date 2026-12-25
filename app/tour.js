// Guided round: goes to every stop of data/tour.json by itself (walks when it is near, fades when it is far), looks around slowly, pauses on any input.
// createTour(bus, api) -> {active, paused, index, count, start(i), pause(), resume(), next(), prev(), stop(), update(dt), speed}. Emits "tour"({active, paused, i, n, text, t}) on every change (t = 0..1, about 4 times a second)
export function createTour(bus,api){
 let stops=null,on=false,paused=false,i=0,phase='',t=0,wait=0,goal=null,h0=0,p0=0,tick=0,near=0,was=null,own=false;const calm=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
 const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),sm=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)},pos=p=>p.pos[api.state==='final'?'final':'now']||pos(api.places.find(q=>q.key===p.alt));
 const tell=()=>bus.emit('tour',{active:on,paused,i,n:stops?stops.length:0,text:stops&&stops[i]?stops[i].text:null,t:phase==='stay'&&stops?Math.min(1,t/stops[i].seconds):0});
 const load=async()=>{if(stops)return true;try{const r=await fetch('./data/tour.json');if(!r.ok)throw Error('tour.json '+r.status);const j=await r.json();stops=j.stops.map(s=>({...s,at:s.place.map(k=>api.places.find(p=>p.key===k)).find(Boolean)})).filter(s=>s.at);return stops.length>0}catch(e){stops=null;console.warn(e);return false}};
 function visit(k,jump){i=(k+stops.length)%stops.length;goal=stops[i].at;t=0;phase='go';wait=.45;const b=api.body(),q=pos(goal),d=Math.hypot(b.x-q[0],b.z-q[1]);let L=0;if(!jump&&!b.link&&b.floor===goal.floor&&d<13){L=d<.3?.01:api.walkTo({floor:goal.floor,x:q[0],z:q[1]},{run:false});if(L>16)L=0}if(!L)api.goto(goal.key);near=0;tell()}
 const T={speed:1,get active(){return on},get paused(){return paused},get index(){return i},get count(){return stops?stops.length:0},
  async start(k=0){if(!await load())return false;if(!on){was=api.state;if(was!=='final'){own=true;api.setState('final');own=false}}on=true;paused=false;visit(k);return true}, // the texts speak of the finished state ; stop() goes back to the state before
  pause(){if(!on||paused)return;paused=true;if(phase==='go')api.stop();tell()},
  resume(){if(!on||!paused)return;paused=false;const b=api.body(),q=pos(goal);if(b.floor!==goal.floor||Math.hypot(b.x-q[0],b.z-q[1])>.6||phase==='go'){const s=phase==='stay'?t:0;visit(i);t=0;near=s}else{t=Math.max(0,t);phase='turn';wait=0;begin()}tell()},
  next(){if(on){paused=false;i+1<stops.length?visit(i+1):T.stop(true)}},prev(){if(on){paused=false;visit(Math.max(0,i-1))}},
  stop(done){if(!on)return;on=false;paused=false;phase='';api.stop();const w=was;was=null;if(w&&w!==api.state)api.setState(w);tell();if(done)bus.emit('tourdone')},
  update(dt){if(!on||paused)return;dt*=T.speed;if(phase==='go'){wait-=dt;if(wait>0||api.walking)return;const b=api.body(),q=pos(goal);if((b.floor!==goal.floor||Math.hypot(b.x-q[0],b.z-q[1])>1.5)&&near++<200)return;begin()}
   const g=goal,H=g.h*Math.PI/180,P=g.pitch*Math.PI/180;if(phase==='turn'){wait+=dt;const k=sm(wait/1.4);api.W.h=h0+wrap(H-h0)*k;api.cam.pitch=p0+(P-p0)*k;if(k>=1){phase='stay'}return}
   if(phase==='stay'){t+=dt;const S=stops[i],k=t/S.seconds;if(!calm)api.W.h=H+S.swing*Math.PI/180*Math.sin(2*Math.PI*Math.min(1,k));if((tick+=dt)>.25*T.speed){tick=0;tell()}if(k>=1){if(i+1<stops.length)visit(i+1);else T.stop(true)}}}};
 function begin(){phase='turn';wait=0;h0=api.W.h;p0=api.cam.pitch;tell()}
 bus.on('any',()=>T.pause());bus.on('state',()=>{if(on&&!own)was=null}); // chosen by the visitor during the round: that one stays
 return T}

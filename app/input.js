// Mouse, keys, touch, gamepad -> bus events.
//  "look"(yaw, pitch) radians, positive = left / up ; "move"(fx, fz, run) whenever it changes ; "tap"(x, y) client pixels ; "press"(x, y) after 0.6 s ;
//  "hover"(x, y | null) mouse without a button ; "zoom"(metres) ; "key"(name) name = state | person | card | map | places | tour | lang | help | close | place:0..9 | prev | next ; "stick"({x0,y0,x,y} | null) ; "any"() on every input
const KEYS={KeyV:'person',KeyB:'state',KeyE:'card',KeyM:'map',KeyP:'places',KeyT:'tour',KeyL:'lang',KeyH:'help',Escape:'close'};
const MOVE={KeyW:[0,1],ArrowUp:[0,1],KeyS:[0,-1],ArrowDown:[0,-1],KeyA:[-1,0],KeyD:[1,0]};
export function createInput(canvas,bus){const down=new Set(),ptr=new Map();let stick=null,pinch=0,last='0,0,false',turn=0,pad={},enabled=true,locked=false,wantLock=false;
 const field=e=>{const t=e.target;return!!(t&&t.closest&&t.closest('input,select,textarea,[contenteditable]'))},inPanel=e=>{const t=e.target;return!!(t&&t.closest&&t.closest('[role=dialog],dialog'))};
 const press=(e)=>{const p=ptr.get(e.pointerId);if(!p)return;p.long=setTimeout(()=>{if(!p.moved&&ptr.size===1&&p.kind!=='gone'){p.kind='gone';bus.emit('press',p.x0,p.y0)}},600)};
 const release=()=>{down.clear();for(const p of ptr.values())clearTimeout(p.long);ptr.clear();pinch=0;if(stick){stick=null;bus.emit('stick',null)}};
 const on=(t,n,f,o)=>t.addEventListener(n,f,o);canvas.style.touchAction='none';
 on(window,'keydown',e=>{if(!enabled||e.ctrlKey||e.metaKey||e.altKey||field(e))return;const c=e.code;if(MOVE[c]||c==='ArrowLeft'||c==='ArrowRight'){if(inPanel(e))return;e.preventDefault();if(!down.has(c)){down.add(c);bus.emit('any')}return}if(c==='ShiftLeft'||c==='ShiftRight'){down.add('Shift');return}
  if(e.repeat)return;const d=/^(?:Digit|Numpad)(\d)$/.exec(c),k=KEYS[c]||(d?'place:'+d[1]:null);if(k){bus.emit('any');bus.emit('key',k)}});
 on(window,'keyup',e=>{down.delete(e.code);if(e.code.startsWith('Shift'))down.delete('Shift')});on(window,'blur',release);on(document,'visibilitychange',()=>{if(document.hidden)release()});
 const gain=t=>t?.00525*Math.min(1.4,Math.max(.7,900/Math.min(innerWidth,innerHeight))):.0024; // mouse: 300 pixels turn by about 41 degrees
 on(canvas,'pointerdown',e=>{if(!enabled)return;if(e.pointerType!=='mouse')e.preventDefault();if(document.activeElement&&document.activeElement!==document.body&&document.activeElement.blur)document.activeElement.blur();try{canvas.setPointerCapture(e.pointerId)}catch(_){}
  const p={x0:e.clientX,y0:e.clientY,x:e.clientX,y:e.clientY,t:performance.now(),moved:false,kind:'look',touch:e.pointerType==='touch',btn:e.button};ptr.set(e.pointerId,p);
  if(p.touch){const s=[...ptr.values()].some(q=>q.kind==='stick');if(!s&&p.x0<innerWidth*.4&&p.y0>innerHeight*.5)p.kind='maybe';const l=[...ptr.values()].filter(q=>q.kind==='look');if(l.length===2){pinch=Math.hypot(l[0].x-l[1].x,l[0].y-l[1].y);for(const q of l)q.moved=true}}press(e);bus.emit('any')});
 on(canvas,'pointermove',e=>{const p=ptr.get(e.pointerId);if(!p){if(locked)bus.emit('look',-e.movementX*.0024,-e.movementY*.0024);else if(enabled&&e.pointerType==='mouse')bus.emit('hover',e.clientX,e.clientY);return}const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;if(!p.moved&&Math.hypot(p.x-p.x0,p.y-p.y0)>(p.touch?9:6)){p.moved=true;clearTimeout(p.long);if(p.kind==='maybe'){p.kind='stick';stick=p}}
  if(p.kind==='stick'){bus.emit('stick',{x0:p.x0,y0:p.y0,x:p.x,y:p.y});return}
  if(p.kind==='look'){const l=[...ptr.values()].filter(q=>q.kind==='look');if(p.touch&&l.length>=2){const d=Math.hypot(l[0].x-l[1].x,l[0].y-l[1].y);if(pinch)bus.emit('zoom',(pinch-d)*.012);pinch=d;return}if(p.moved)bus.emit('look',dx*gain(p.touch),dy*gain(p.touch))}});
 const up=(e,cancel)=>{const p=ptr.get(e.pointerId);if(!p)return;clearTimeout(p.long);ptr.delete(e.pointerId);if(p.kind==='stick'){stick=null;bus.emit('stick',null)}if(ptr.size<2)pinch=0;if(!cancel&&!p.moved&&p.kind!=='gone'&&p.btn===0&&performance.now()-p.t<(p.touch?450:300))bus.emit('tap',locked?innerWidth/2:p.x0,locked?innerHeight/2:p.y0)};
 on(canvas,'pointerleave',()=>bus.emit('hover',null));on(canvas,'pointerdown',()=>bus.emit('hover',null));on(canvas,'pointerup',e=>up(e));on(canvas,'pointercancel',e=>up(e,true));on(canvas,'contextmenu',e=>e.preventDefault());
 on(canvas,'wheel',e=>{e.preventDefault();bus.emit('zoom',Math.max(-1,Math.min(1,e.deltaY*(e.deltaMode?.12:.004))));bus.emit('any')},{passive:false});
 on(document,'pointerlockchange',()=>{locked=document.pointerLockElement===canvas});
 const dead=v=>Math.abs(v)<.16?0:(v-Math.sign(v)*.16)/.84;
 return{get moving(){return last!=='0,0,false'},get enabled(){return enabled},set enabled(v){enabled=v;if(!v)release()},release,
  lock(b){wantLock=b;if(b&&canvas.requestPointerLock){try{const r=canvas.requestPointerLock();if(r&&r.catch)r.catch(()=>{})}catch(_){}}else if(!b&&locked)document.exitPointerLock()},
  update(dt){let fx=0,fz=0,run=down.has('Shift');for(const k of down){const m=MOVE[k];if(m){fx+=m[0];fz+=m[1]}}fx=Math.max(-1,Math.min(1,fx));fz=Math.max(-1,Math.min(1,fz));
   const t=(down.has('ArrowLeft')?1:0)-(down.has('ArrowRight')?1:0);turn+=Math.max(-dt/.12,Math.min(dt/.12,t-turn));if(!t&&Math.abs(turn)<.05)turn=0;if(turn)bus.emit('look',turn*1.7*dt,0);
   if(stick){const r=Math.min(64,Math.min(innerWidth,innerHeight)*.16),dx=(stick.x-stick.x0)/r,dy=(stick.y-stick.y0)/r,m=Math.hypot(dx,dy),c=m>1?1/m:1;fx=dx*c;fz=-dy*c;run=m>1.7}
   const g=enabled&&navigator.getGamepads?[...navigator.getGamepads()].find(p=>p&&p.connected&&p.mapping==='standard'):null;if(g){const a=g.axes.map(dead);if(a[0]||a[1]){fx=a[0];fz=-a[1];run=g.buttons[10]?.pressed||g.buttons[7]?.pressed}if(a[2]||a[3])bus.emit('look',-a[2]*2.2*dt,-a[3]*1.5*dt);
    const B={0:'card',1:'close',2:'state',3:'person',4:'prev',5:'next',9:'places'};for(const i in B){const p=!!g.buttons[i]?.pressed;if(p&&!pad[i]){bus.emit('any');bus.emit('key',B[i])}pad[i]=p}if(a.some(v=>v))bus.emit('any')}
   if(!enabled)fx=fz=0;const s=`${fx.toFixed(3)},${fz.toFixed(3)},${!!run&&!!(fx||fz)}`;const n=fx||fz?s:'0,0,false';if(n!==last){last=n;bus.emit('move',fx,fz,!!run)}return!!(fx||fz||turn||ptr.size)}}}

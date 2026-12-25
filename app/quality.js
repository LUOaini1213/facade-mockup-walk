// Sharpness of the picture follows the speed of the computer.
//  Smooth edges while moving: 'sharp' 4 samples, 'auto' 2 samples until the computer cannot hold 50 pictures per second, then none ; phones none.
// createQuality(renderer, P, samples => {}) -> {tick(ms), still(), set('auto'|'sharp'|'smooth'), level, stats()}
//  tick: time between two pictures while something moves. Mean of 30 above 28 ms -> 10 % fewer pixels; at the full rate of the screen for a while -> 10 % more, and if that was too much, back and wait longer.
//  still: one picture with (nearly) all pixels of the screen before the drawing stops; phones have 2.5 to 3 per point, half of that looked blurred.
export function createQuality(renderer,P,edges=()=>{}){
 const phone=!!P.phone,dpr=Math.max(1,window.devicePixelRatio||1),lo=phone?.75:.65,hi=phone?Math.min(1.9,dpr):1,top=phone?Math.min(2.6,dpr):Math.min(2,dpr);let fine=phone?0:2;edges(fine);let mode='auto',r=phone?Math.min(1.3,hi):hi,real=0,sum=0,n=0,good=0,wait=4,slow=0,tried=0,t0=performance.now();
 const put=x=>{if(Math.abs(x-real)<.004)return;real=x;renderer.setPixelRatio(x)},want=()=>mode==='sharp'?hi:mode==='smooth'?Math.max(lo,.7):r;put(want());
 return{get level(){return mode},get ratio(){return real},set(m){mode=['auto','sharp','smooth'].includes(m)?m:'auto';n=sum=0;edges(phone||mode==='smooth'?0:mode==='sharp'?4:fine);P.near&&P.near(mode==='smooth'?11:(phone?12:12.5));put(want())},
  tick(ms){put(want());if(mode!=='auto'||ms>250)return;sum+=ms;if(++n<30)return;const m=sum/n,t=performance.now();n=sum=0;if(t-t0<1000)return;t0=t;if(m>20&&fine){slow++;if(slow>1||m>28){fine=0;edges(0);return}}else slow=0;
   if(m>28&&r>lo){r=Math.max(lo,r*.9);good=0;if(tried&&t-tried<4000)wait=Math.min(60,wait*2);tried=0}else if(m<17.6&&r<hi){if(++good>=wait){good=0;tried=t;r=Math.min(hi,r*1.1)}}else good=0;put(want())},
  still(){put(top)},stats(){return{ratio:+real.toFixed(3),moving:+want().toFixed(3),mode}}}}

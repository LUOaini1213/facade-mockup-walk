// First and third person camera with camera blocks (vox). No three.js import: only position, rotation and fov of the given camera are set.
const EYE=1.62,PIVOT=1.5,SIDE=.35,PMAX=80*Math.PI/180,GAP=.2,clamp=(v,a,b)=>v<a?a:v>b?b:v;

// run lengths (u16, empty first) -> bit field
export function readVox(meta,buf){const{nx,ny,nz,order}=meta,r=new Uint16Array(buf),bits=new Uint8Array((nx*ny*nz+7)>>3),n={x:nx,y:ny,z:nz},s={x:1,y:nx,z:nx*ny},[a,b,c]=order,na=n[a],nb=n[b],sa=s[a],sb=s[b],sc=s[c];let i=0,j=0,k=0,v=0;
 for(let q=0;q<r.length;q++){let l=r[q];while(l>0){const m=Math.min(l,na-i);if(v){let o=i*sa+j*sb+k*sc;for(let t=0;t<m;t++,o+=sa)bits[o>>3]|=1<<(o&7)}i+=m;l-=m;if(i===na){i=0;if(++j===nb){j=0;k++}}}v^=1}
 const{x0,y0,z0,cell}=meta;return{meta,bits,solid(x,y,z){const p=Math.floor((x-x0)/cell),q=Math.floor((y-y0)/cell),w=Math.floor((z-z0)/cell);if(p<0||q<0||w<0||p>=nx||q>=ny||w>=nz)return false;const o=(w*ny+q)*nx+p;return(bits[o>>3]>>(o&7)&1)===1}}}

// free length from p along the unit vector d, at most L; stops GAP before a block
export function freeRay(V,x,y,z,dx,dy,dz,L){if(L<=0)return 0;const n=Math.ceil((L+GAP)/.05);for(let i=1;i<=n;i++){const t=i*.05;if(V.solid(x+dx*t,y+dy*t,z+dz*t))return clamp(t-.05-GAP,0,L)}return L}

export function createCam(camera,vox){let V=vox.final||vox,want=1,mix=0,back=2.8,cur=0,pitch=0,figure=false;camera.rotation.order='YXZ';
 const roof=b=>b.floor==='deck2'||b.floor==='deck3'||b.floor==='room'||b.link==='L1'||b.link==='L2',inside=b=>roof(b)||b.floor==='v4a'||b.floor==='v4b'||b.link==='L8';let auto=false,dim=false;
 const C={get mode(){return want},setMode(m){want=m===3?3:1},get autoFirst(){return auto},get indoor(){return dim},get showFigure(){return figure},get pitch(){return pitch},set pitch(p){pitch=clamp(p,-PMAX,PMAX)},get distance(){return back},
  setState(s){if(vox.final)V=vox[s]},look(dp){pitch=clamp(pitch+dp,-PMAX,PMAX)},zoom(d){back=clamp(back+d,1.5,4.5)},solid:(x,y,z)=>V.solid(x,y,z),
  snap(){mix=want===3&&!auto?1:0;cur=99},
  update(dt,b,look){if(look&&look.pitch!==undefined)C.pitch=look.pitch;if(!(b.link&&b.link!=='L1'&&b.link!=='L2'&&b.link!=='L8')){auto=inside(b);dim=roof(b)}const third=want===3&&!auto?1:0;mix=clamp(mix+Math.sign(third-mix)*dt/.3,0,1);if(Math.abs(third-mix)<1e-6)mix=third;
   const sh=Math.sin(b.h),ch=Math.cos(b.h),cp=Math.cos(pitch),sp=Math.sin(pitch),py=b.y+EYE+(PIVOT-EYE)*mix;let x=b.x,y=py,z=b.z,d=0;
   if(mix>0){const side=freeRay(V,x,y,z,ch,0,-sh,SIDE*mix);x+=ch*side;z-=sh*side;
    // backwards against the view; the length ends 3.5 m above and 0.3 m over the floor
    const dx=sh*cp,dy=-sp,dz=ch*cp;let L=back*mix;if(dy>.001)L=Math.min(L,(b.y+3.5-y)/dy);if(dy<-.001)L=Math.min(L,(y-b.y-.3)/-dy);const f=freeRay(V,x,y,z,dx,dy,dz,Math.max(0,L));cur=f<cur?f:Math.min(f,cur+Math.max(.6,back)*dt/.3);d=cur;while(d>0&&V.solid(x+dx*d,y+dy*d,z+dz*d))d=Math.max(0,d-.03);x+=dx*d;y+=dy*d;z+=dz*d}else cur=0; // the loop: between two steps of the ray the corner of a block can be cut
   figure=mix>0&&d>=.8;camera.position.set(x,y,z);camera.rotation.set(pitch,b.h,0,'YXZ');
   const as=camera.aspect||1.6,v0=62-10*mix;let v=v0;const hmin=48;const hv=2*Math.atan(Math.tan(v*Math.PI/360)*as)*180/Math.PI;if(hv<hmin)v=Math.min(80,2*Math.atan(Math.tan(hmin*Math.PI/360)/as)*180/Math.PI);
   if(camera.fov!==undefined&&Math.abs(camera.fov-v)>.01){camera.fov=v;if(camera.updateProjectionMatrix)camera.updateProjectionMatrix()}return d}};
 return C}

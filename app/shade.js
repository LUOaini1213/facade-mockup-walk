// All shaders of the walk. No three.js lights, no post passes: every shader ends with the tone curve and sRGB.
// createShade(renderer, pack) -> {solid, solidF, glass, gap, mask, yard, sky, leaf, stem, figure, depth, leafDepth, figDepth, pick, uniforms, ready,
//   setState(s), setSelected(id), setTint(0..1), setSamples(0 | 2 | 4), setExposure(stops), drawSun(scene), drawFigure(group, body, on), useEnv(zone, material), texture(url, options), stats()}
// Frame: metres, X along the crane rail, Y up. Light picture coding: (v/255)^2*8 ; u = atan2(z,x)/2pi+.5 ; row 0 = up.
// Files that may be missing and are then replaced: vertex light (attribute aLit) -> sky and ground colour ; pack.sky -> sky0.webp ; pack.env -> sky0 ; pack.yard_lit -> even sky light.
import * as THREE from 'three';
const EV=.54,GLSL3=THREE.GLSL3;

const COMMON=`
uniform vec3 sunDir,sunRad;uniform float ev,lift,figOn,pxAng;uniform mat4 mSh0,mSh1,mSh2;uniform vec4 shTexel;uniform vec2 shMove;
uniform highp sampler2DShadow tSh0,tSh1,tSh2;uniform sampler2D tDet,tEnvB,tEnvM,tLut;uniform vec4 envPos;uniform float envK,envSat,roomK;uniform vec3 envMin,envMax;
#define pow5(x) ((x)*(x)*(x)*(x)*(x))
vec3 tone(vec3 a){a=max(a,vec3(0.))*exp2(ev)*vec3(1.005,1.,.98);const vec3 Y=vec3(.2126,.7152,.0722);const float W=1./20.25;
 vec3 y=a*(1.+a*W)/(1.+a);float L=dot(a,Y),l=(1.+L*W)/(1.+L);y=.72*y+.28*min(a*l,vec3(1.2));y=y*y/(y+.02)*1.02;float g=dot(y,Y);y=clamp(g+(y-g)*.97,0.,1.);
 y=sqrt(y)*.998+.001;return vec3(textureLod(tLut,vec2(y.r,.5),0.).r,textureLod(tLut,vec2(y.g,.5),0.).r,textureLod(tLut,vec2(y.b,.5),0.).r);}
// four samples on a cross that is turned by another angle at every pixel: the steps of the shadow picture become a soft edge instead of saw teeth ; w = wider where the sun only grazes the surface
float four(highp sampler2DShadow s,vec3 q,float t,float w){q.xy+=shMove*t;float a=6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))+shMove.x*.37));vec2 r=vec2(cos(a),sin(a))*t*1.03*w,k=vec2(-r.y,r.x);return .25*(textureLod(s,q+vec3(r,0.),0.)+textureLod(s,q+vec3(k,0.)*.75,0.)+textureLod(s,q-vec3(r,0.)*.55,0.)+textureLod(s,q-vec3(k,0.),0.));}
bool in01(vec3 q){return all(greaterThan(q,vec3(.001)))&&all(lessThan(q,vec3(.999)));}
float sunlight(vec3 p,vec3 n,float nl){float s=1.,k=1.-nl;vec3 q=(mSh0*vec4(p+n*(.008+.022*k),1.)).xyz;
 if(in01(q))s=four(tSh0,q,shTexel.x,1.+.7*k);else{q=(mSh1*vec4(p+n*(.05+.12*k),1.)).xyz;if(in01(q))s=four(tSh1,q,shTexel.y,1.);}
 if(figOn>.5){q=(mSh2*vec4(p+n*.012,1.)).xyz;if(in01(q))s=min(s,four(tSh2,q,shTexel.z,1.));}return s;}
vec2 equi(vec3 d){return vec2(atan(d.z,d.x)*.15915494+.5,acos(clamp(d.y,-1.,1.))*.31830989);}
vec3 boxed(vec3 p,vec3 d){if(envPos.w<.5)return d;vec3 a=(envMax-p)/d,b=(envMin-p)/d,m=max(a,b);float t=max(min(min(m.x,m.y),m.z),0.);return normalize(p+d*t-envPos.xyz);}
const vec3 LU=vec3(.2126,.7152,.0722);
// the stored sky is a clear deep blue ; on the site photos the air is hazy and bright, and that is what metal and glass mirror
vec3 mir(vec3 c,float y);
vec3 air(vec3 c,float y){float s=smoothstep(-.01,.10,y);s*=mix(smoothstep(.07,.24,dot(c,LU)),1.,smoothstep(.10,.22,y));return mix(c,mix(vec3(dot(c,LU)),c,.80)*1.32+vec3(.15,.275,.50)*(1.-.35*clamp(y,0.,1.)),s);}
// what a surface mirrors: outside the hazy sky, in a room its own picture (53_env.py stores it lifted)
vec3 mir(vec3 c,float y){return roomK>.01?c+.02:air(c,y);}
vec3 envRough(vec3 d,float r){vec2 u=equi(d);float k=clamp(r<.45?(r-.25)*5.:r<.65?1.+(r-.45)*5.:2.+(r-.65)*4.,0.,3.),a=min(floor(k),2.);u.y=clamp(u.y,.004,.996);
 vec3 c=mix(textureLod(tEnvB,vec2(u.x,(a+u.y)*.25),0.).rgb,textureLod(tEnvB,vec2(u.x,(a+1.+u.y)*.25),0.).rgb,k-a);return mir(c*c*8.,d.y);}
vec3 envSharp(vec3 d,float w){vec3 c=textureLod(tEnvM,equi(d),clamp(log2(w*.159*float(textureSize(tEnvM,0).x)),0.,8.)).rgb;c=mir(c*c*8.,d.y);return mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,envSat);}
vec3 haze(vec3 c,float d,vec3 v){return mix(vec3(.50,.60,.74),c,exp(-max(d-25.,0.)*.0011));}
float dith(){return(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;}
vec3 skyLight(vec3 n){return mix(vec3(.30,.265,.205),vec3(.36,.41,.50),n.y*.5+.5);}
`;
// geometry of the pack: position in steps + part, octahedral normal, material number
// how the finishes look on the yard, set against the site photos of 18 Nov, 16 and 22 Dec 2026 ; the cards still show the ordered colour
const LOOK={paint_dark_grey_inside:{rgb:[.070,.076,.076],rough:.27,tex:7,f0:.17},paint_dark_grey:{rgb:[.046,.054,.072],rough:.38,tex:7,f0:.04},paint_agate_grey:{rgb:[.305,.342,.366],rough:.32,tex:7,f0:.15},paint_mouse_grey:{rough:.42,tex:7,f0:.09},paint_white:{rgb:[.72,.72,.70],rough:.40,tex:7,f0:.06},
 steel_galvanised:{rgb:[.40,.435,.465],rough:.42,metal:.62},steel_chequer:{rgb:[.38,.41,.435],rough:.44,metal:.62},precast:{rgb:[.46,.43,.39]},sheet_cream:{rgb:[.645,.625,.56],rough:.40,tex:6},cladding_ribbed:{rgb:[.20,.225,.25],metal:.15},roof_sheet:{rgb:[.17,.17,.155],metal:.2},hoarding_sheet:{rgb:[.23,.245,.245],metal:.3},building_white:{rgb:[.50,.485,.44]},crane_white:{rgb:[.62,.62,.58]},crane_blue:{rgb:[.30,.43,.50]},container_white:{rgb:[.48,.49,.47]},hall_concrete:{rgb:[.50,.49,.43]},white:{rgb:[.70,.70,.67]}};
const PACK_V=`in vec4 aPos;in vec2 aNor;in vec4 aMat;in vec4 aLit;uniform highp sampler2D tMat;uniform float lightScale;uniform vec3 sunDir;
out vec4 vP,vN,vA,vB,vL;
void main(){vec4 w=modelMatrix*vec4(aPos.xyz,1.);vP=vec4(w.xyz,aPos.w);vec3 n=vec3(aNor,1.-abs(aNor.x)-abs(aNor.y));if(n.z<0.)n.xy=(1.-abs(n.yx))*vec2(n.x<0.?-1.:1.,n.y<0.?-1.:1.);n=normalize(n);
 int m=int(aMat.x+.5);vA=texelFetch(tMat,ivec2(m,0),0);vB=texelFetch(tMat,ivec2(m,1),0);vN=vec4(n,vB.y);
 vL=aLit.r>1.5?vec4(mix(vec3(.30,.265,.205),vec3(.36,.41,.50),n.y*.5+.5)*(1.+.34*dot(n.xz,normalize(sunDir.xz))),1.):vec4(aLit.rgb*aLit.rgb*lightScale,aLit.a);gl_Position=projectionMatrix*viewMatrix*w;}`;
const HEAD_F=`in vec4 vP,vN,vA,vB,vL;layout(location=0) out highp vec4 o;`;
// surface detail in world space: 1 concrete, 2 ribbed sheet, 3 wood, 4 brushed, 5 zinc
const DETAIL=`uniform sampler2D tSlab;uniform float slabPx;
void detail(float tex,vec3 p,float d,inout vec3 n,inout vec3 alb,inout float rough,float k0){
 vec3 a=abs(n);vec2 q=a.y>.72?p.xz:a.x>a.z?p.zy:p.xy;float px=d*pxAng/max(.25,sqrt(abs(dot(n,normalize(cameraPosition-p)))));
 if(tex>4.5&&px>(tex>6.5?.045:.022))return; // far away none of it can be seen
 if(tex<1.5){vec3 f=textureLod(tSlab,q*.16,clamp(log2(px*.16*slabPx),0.,11.)).rgb*3.;float g=textureLod(tDet,q.yx*.061+.3,clamp(log2(px*.061*512.),0.,9.)).r;alb*=mix(vec3(1.),f,k0)*(.84+.32*g);}
 else if(tex<2.5){vec3 t=a.y>.72?vec3(1.,0.,0.):normalize(vec3(n.z,0.,-n.x));float s=fract(dot(p,t)*5.),e=clamp(px*5.,.004,1.),k=1.-smoothstep(.10,.32,e);
  float u=smoothstep(.28-e,.28+e,s)-smoothstep(.40-e,.40+e,s),v=smoothstep(.60-e,.60+e,s)-smoothstep(.72-e,.72+e,s);n=normalize(n+t*(v-u)*.85*k);alb*=1.-.14*k*(smoothstep(.40,.46,s)-smoothstep(.54,.60,s));}
 else if(tex<3.5){float f=textureLod(tDet,q.yx*vec2(.5,1.7),clamp(log2(px*1.7*512.),0.,9.)).g,g=textureLod(tDet,q*.21,clamp(log2(px*.21*512.),0.,9.)).r;alb*=(.55+.9*f)*(.7+.6*g);}
 else if(tex<4.5){float f=textureLod(tDet,q.yx*vec2(1.3,4.),clamp(log2(px*4.*512.),0.,9.)).g-.5;alb*=1.+.22*f;rough=clamp(rough+.18*f,.2,1.);}
 else if(tex>6.5){float l=clamp(log2(px*.11*512.),5.,9.);vec2 w=vec2(textureLod(tDet,q*.11,l).r,textureLod(tDet,q.yx*.09+.37,l).r)-.5;vec3 t=a.y>.72?vec3(1.,0.,0.):normalize(vec3(n.z,0.,-n.x)),b=cross(n,t);n=normalize(n+(t*w.x+b*w.y)*(px<.02?.085:.085*.02/px));alb*=1.+.08*w.x;rough=clamp(rough+.06*w.y,.2,1.);}
 else if(tex>5.5){float k=min(abs(n.x),abs(n.z))/max(max(abs(n.x),abs(n.z)),.01);alb*=1.-.17*smoothstep(.12,.6,k);float f=textureLod(tDet,q*vec2(.31,.06),clamp(log2(px*.31*512.),2.,9.)).r-.5;alb*=1.+.10*f;}
 else{float f=textureLod(tDet,q*3.1,clamp(log2(px*3.1*512.),0.,9.)).b-.5;float k=1.-smoothstep(.008,.022,px),g=px<.012?textureLod(tDet,vec2(q.x+q.y,q.y-q.x)*.9,clamp(log2(px*.9*512.),3.,9.)).r-.5:0.;f*=k;alb*=1.+.10*f+.16*g;rough=clamp(rough+.20*f+.10*g,.28,1.);}
}`;
const SOLID_F=COMMON+HEAD_F+DETAIL+`
void main(){vec3 n=normalize(vN.xyz);if(!gl_FrontFacing)n=-n;vec3 p=vP.xyz,V=cameraPosition-p;float d=length(V);V/=d;vec3 alb=vA.rgb;float rough=vA.w,metal=vB.x;
 if(vN.w>.5)detail(vN.w,p,d,n,alb,rough,vB.w);
 float ndl=max(dot(n,sunDir),0.),sh=ndl>0.?sunlight(p,normalize(vN.xyz)*(gl_FrontFacing?1.:-1.),ndl):0.;
 vec3 L=vL.rgb*(gl_FrontFacing?1.:.35)*(1.+lift*3.*exp(-7.*dot(vL.rgb,vec3(.2126,.7152,.0722))))+lift*.02;L=mix(vec3(dot(L,LU)),L,.65)*1.2;vec3 c=alb*(1.-metal)*(L+sunRad*ndl*sh); // lift: the eye gets used to a dark room // the back of a face that was left open is inside something: less sky
 if(rough<.82){float nv=clamp(dot(n,V),.03,1.);vec3 F0=mix(vec3(vN.w>6.5?vB.w:.04),alb,metal),F=F0+max(vec3(1.-rough)-F0,vec3(0.))*pow5(1.-nv);c+=mix(L,envRough(boxed(p,reflect(-V,n)),rough),mix(.08,1.,max(vL.a,roomK)))*F; // where the sky is covered the surroundings are mirrored, with the light found there
  if(sh>0.){vec3 h=normalize(V+sunDir);float nh=max(dot(n,h),0.),lh=max(dot(sunDir,h),0.),a=rough*rough,a2=a*a,q=nh*nh*(a2-1.)+1.;c+=sunRad*F*ndl*sh*min(a2/(q*q*max(.1,lh*lh)*(rough+.5)*4.),12.);}}
 o=vec4(tone(haze(c,d,V))+dith(),1.);}`;
// pane: body colour with its opacity, mirror image on top ; the fence mesh is in the same pass
const GLASS_F=COMMON+HEAD_F+`uniform float inn;
void main(){vec3 n=normalize(vN.xyz);if(!gl_FrontFacing)n=-n;vec3 p=vP.xyz,V=cameraPosition-p;float d=length(V);V/=d;float ndl=max(dot(n,sunDir),0.),a=vB.z;vec3 c;
 if(vA.w>.5){float sh=ndl>0.?sunlight(p,n,ndl):0.;c=vA.rgb*(vL.rgb+sunRad*ndl*sh);}
 else{float nv=clamp(dot(n,V),0.,1.),F=.06+.94*pow5(1.-nv);F=min(F*1.55,1.);vec3 r=reflect(-V,n);vec3 e=envSharp(boxed(p,r),max(length(fwidth(r)),.004));
  vec3 body=vA.rgb*vA.rgb*(vL.rgb*.4+sunRad*ndl*.02);c=(body*a*(1.-F)+e*F*mix(.45,1.,vL.a)*envK)*(1.-.88*inn);a=(1.-a)*(1.-F);a=mix(a,pow(a,.26),inn); // from inside a room the eye is used to the glass: clearer, less grey veil
  vec3 h=normalize(V+sunDir);float nh=dot(n,h);if(nh>.9985&&ndl>0.)c+=sunRad*F*4.*smoothstep(.9985,.9999,nh);vec3 q=tone(haze(c,d,V)*(1.-a));o=vec4(q,1.-pow(a,.45)*(1.-dot(q,vec3(.2126,.7152,.0722))));return;}
 o=vec4(tone(haze(c,d,V))*a,a);}`;
// missing solid part: strong orange with its own shape ; half of the light is that of the place, half is even, so that it stays orange in the shade too
const GAP_F=COMMON+HEAD_F+`void main(){vec3 n=normalize(vN.xyz);if(!gl_FrontFacing)n=-n;vec3 p=vP.xyz,V=cameraPosition-p;float d=length(V),nl=max(dot(n,sunDir),0.),sh=nl>0.?sunlight(p,n,nl):0.;vec3 c=tone(haze(vec3(.80,.245,.012)*(vL.rgb+sunRad*nl*sh),d,V/d));o=vec4(mix(vec3(.945,.56,.13)*(.80+.16*n.y+.10*max(dot(n,sunDir),0.)),c,.42),1.);}`;
// what gets an outline: the chosen part (r) and missing glass and sheets (g) with their normal ; everything behind the picture that is already there is left out
const MASK_V=`in vec4 aPos;in vec2 aNor;in vec4 aMat;uniform float sel,ghost;out vec3 vN;flat out vec2 vF;void main(){float s=abs(aPos.w-sel)<.5?1.:0.;vF=vec2(s,min(1.,aMat.z)*ghost);if(s+vF.y<.5){gl_Position=vec4(2.,2.,2.,1.);return;}vec4 w=modelMatrix*vec4(aPos.xyz,1.);vec3 n=vec3(aNor,1.-abs(aNor.x)-abs(aNor.y));if(n.z<0.)n.xy=(1.-abs(n.yx))*vec2(n.x<0.?-1.:1.,n.y<0.?-1.:1.);vN=normalize(n);gl_Position=projectionMatrix*viewMatrix*w;}`;
const MASK_F=`uniform highp sampler2D tDepth;in vec3 vN;flat in vec2 vF;layout(location=0) out highp vec4 o;void main(){float z=gl_FragCoord.z;if(z>texelFetch(tDepth,ivec2(gl_FragCoord.xy),0).r+2e-6+1.5*fwidth(z))discard;vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;n/=abs(n.x)+abs(n.y)+abs(n.z);if(n.z<0.)n.xy=(1.-abs(n.yx))*vec2(n.x<0.?-1.:1.,n.y<0.?-1.:1.);o=vec4(vF,n.xy*.5+.5);}`;
// picture + mask: a line where the mask ends (not where something nearer covers it), at the folds and joints of sheets too ; inside a light tint
const LINE_F=`uniform sampler2D t,tm;uniform highp sampler2D tDepth,tMaskZ;uniform float w,tint;in vec2 v;layout(location=0) out highp vec4 o;
vec3 un(vec2 e){e=e*2.-1.;vec3 n=vec3(e,1.-abs(e.x)-abs(e.y));if(n.z<0.)n.xy=(1.-abs(n.yx))*vec2(n.x<0.?-1.:1.,n.y<0.?-1.:1.);return normalize(n);}
void main(){ivec2 p=ivec2(gl_FragCoord.xy),S=textureSize(tm,0)-1;vec4 m=texelFetch(tm,p,0);vec3 c=texelFetch(t,p,0).rgb;if(m.r+m.g<.5){o=vec4(c,1.);return;}float z=texelFetch(tMaskZ,p,0).r,es=0.,eg=0.;vec3 n=un(m.ba);
 for(int i=0;i<8;i++){float a=float(i)*.7854;ivec2 q=clamp(p+ivec2(round(vec2(cos(a),sin(a))*w)),ivec2(0),S);vec4 k=texelFetch(tm,q,0);float open=texelFetch(tDepth,q,0).r>z-2e-6*(1.+w)?1.:0.;if(m.r>.5){if(k.r<.5)es=max(es,open);ivec2 q2=clamp(p+ivec2(round(vec2(cos(a),sin(a))*(w+1.))),ivec2(0),S);if(texelFetch(tm,q2,0).r<.5&&texelFetch(tDepth,q2,0).r>z-2e-6*(2.+w))es=max(es,1.);}if(m.g>.5){if(k.g<.5)eg=max(eg,open);else if(dot(un(k.ba),n)<.3)eg=max(eg,.75);}}
 if(m.g>.5)c=mix(c,vec3(.945,.52,.10),max(.13,eg*.92));if(m.r>.5)c=mix(c,vec3(.20,.66,.95),max(tint,es*.95));o=vec4(c,1.);}`;
const PICK_F=`precision highp int;in vec4 vP;layout(location=0) out highp uvec4 o;void main(){o=uvec4(uint(vP.w+1.5),floatBitsToUint(distance(vP.xyz,cameraPosition)),0u,1u);}`;
const PICK_V=`in vec4 aPos;out vec4 vP;void main(){vec4 w=modelMatrix*vec4(aPos.xyz,1.);vP=vec4(w.xyz,aPos.w);gl_Position=projectionMatrix*viewMatrix*w;}`;

// ground: slab of the yard with its own maps, outside of them the ground picture
const YARD_V=`out vec3 vW;void main(){vW=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`;
const YARD_F=COMMON+`in vec3 vW;uniform sampler2D tSlab,tMacro,tWet,tGround,tYardLit;uniform vec4 litBox;uniform float litYard,lightScale;layout(location=0) out highp vec4 o;
void main(){vec3 p=vW,V=cameraPosition-p;float d=length(V);V/=d;vec2 q=p.xz,g=(q+200.)/400.,m=vec2((q.x+64.)/104.,(q.y+60.)/112.);
 vec2 dx=dFdx(q),dy=dFdy(q);float far=max(abs(q.x),abs(q.y));
 float slab=p.y<-.1?0.:1.;vec2 e=min(m,1.-m)*vec2(104.,112.);float k=slab*smoothstep(0.,3.,min(e.x,e.y));vec3 alb=vec3(0.);
 if(k<1.){alb=textureGrad(tGround,clamp(g,.002,.998),dx/400.,dy/400.).rgb;if(far>199.)alb=mix(alb,vec3(.10,.115,.055),smoothstep(199.,215.,far));}
 float n1=textureLod(tDet,q*.027,2.).r,n2=textureLod(tDet,q*.36,clamp(log2(d*pxAng*.36*512.),0.,9.)).r;
 vec2 a=mat2(.982,-.189,.189,.982)*q/12.288,b=mat2(-.459,-.888,.888,-.459)*q/11.484+vec2(.37,.61);mat2 A=mat2(.982,-.189,.189,.982)/12.288,B=mat2(-.459,-.888,.888,-.459)/11.484;
 float mx=smoothstep(.46,.54,n1);vec3 r=vec3(0.);if(mx<1.)r+=textureGrad(tSlab,a,A*dx,A*dy).rgb*(3.-3.*mx);if(mx>0.)r+=textureGrad(tSlab,b,B*dx,B*dy).rgb*3.*mx;float h=clamp(dot(r,vec3(.17)),0.,1.);
 float film=0.,pud=0.,damp=0.;
 if(k>0.){vec3 mac=textureGrad(tMacro,m,dx/vec2(104.,112.),dy/vec2(104.,112.)).rgb*.5;mac=mix(vec3(.205,.160,.119),mix(vec3(dot(mac,LU)),mac,.85),.55);alb=mix(alb,mac,k);
  float w0=textureLod(tWet,m,0.).r,w=w0+(.5-h)*.30+(n2-.5)*.3,wd=w0+(.5-h)*.15+(n2-.5)*.30+(n1-.5)*.5;damp=smoothstep(.49,.56,wd)*k;film=smoothstep(.60,.70,w)*k;pud=smoothstep(.755,.79,w)*k;
  vec3 dry=alb*mix(1.,.80,smoothstep(.385,.47,wd)*k);alb=mix(dry,alb*vec3(.58,.555,.52),damp)*(1.-.2*pud);
  vec2 j=abs(fract((q+vec2(1.7,1.95)+(n1-.5)*.05)/vec2(3.05,3.2)+.5)-.5)*vec2(3.05,3.2);float pw=d*pxAng*1.5+.004,jl=max(1.-smoothstep(.002,.002+pw,j.x),1.-smoothstep(.002,.002+pw,j.y))*min(1.,.008/pw);alb*=1.-.55*jl*smoothstep(.42,.58,textureLod(tDet,q*.05+.5,1.).r)*(1.-pud);}
 else alb*=mix(1.,1.25,slab*.5);
 alb*=mix(vec3(1.),r,slab*(1.-.55*pud))*(.86+.28*n2);
 vec3 L=vec3(.36,.41,.50);if(litYard>.5&&p.y>-.1){vec2 u=(q-litBox.xy)/(litBox.zw-litBox.xy);vec2 s=min(u,1.-u)*(litBox.zw-litBox.xy);float f=smoothstep(0.,2.,min(s.x,s.y));vec3 y=textureLod(tYardLit,clamp(u,0.,1.),0.).rgb;L=mix(L,y*y*lightScale,f);}
 L=mix(vec3(dot(L,LU)),L,.7)*1.35;float nl=sunDir.y,sh=d<140.?sunlight(p,vec3(0.,1.,0.),nl):1.;vec3 c=alb*(L+sunRad*nl*sh);
 if(film+pud>.01){vec3 R=reflect(-V,vec3(0.,1.,0.));R.xz+=(n2-.5)*.012;R=normalize(R);float F=.02+.98*pow5(1.-max(V.y,0.));vec3 s=mix(envRough(R,.25),envSharp(R,.006),pud);c=mix(c,s,F*mix(film*.45,1.,pud)*min(1.,dot(L,vec3(.8))));}
 o=vec4(tone(haze(c,d,V))+dith(),1.);}`;
const SKY_V=`out vec3 vD;uniform mat4 invVP;void main(){vec4 a=invVP*vec4(position.xy,1.,1.);vD=a.xyz/a.w-cameraPosition;gl_Position=vec4(position.xy,1.,1.);}`;
const SKY_F=COMMON+`in vec3 vD;uniform sampler2D tSky;layout(location=0) out highp vec4 o;void main(){vec2 q=equi(normalize(vD)),h=.75/vec2(textureSize(tSky,0));vec3 c=.5*(textureLod(tSky,q+h*vec2(.7,.45),0.).rgb+textureLod(tSky,q-h*vec2(.7,.45),0.).rgb);vec3 D=normalize(vD);c=air(c*c*8.,D.y);if(D.y>.03){vec2 k=D.xz/(D.y+.16);float v=textureLod(tDet,k*.045,0.).r*.62+textureLod(tDet,k.yx*vec2(.13,.21)+.3,0.).r*.38;v=smoothstep(.47,.66,v)*smoothstep(.03,.22,D.y);c=mix(c,vec3(1.62,1.68,1.76),v*.42);}o=vec4(tone(c)+dith(),1.);}`;

// plants: instanced ; uv.x < .5 frond, > .5 hanging leaves ; color = tint
const LEAF_V=`in vec3 tint;out vec2 vU;out vec3 vC,vM,vQ;uniform float sway,time;void main(){vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);w.x+=sway*sin(time*1.3+w.z*.4)*.06*max(position.y,0.);vQ=w.xyz;vM=normalize(mat3(instanceMatrix)*normal);vU=uv;vC=tint;gl_Position=projectionMatrix*viewMatrix*w;}`;
const LEAF_F=COMMON+`in vec2 vU;in vec3 vC,vM,vQ;uniform sampler2D tLeaf;layout(location=0) out highp vec4 o;void main(){
#ifdef STEM
 vec3 t=vC*(.85+.3*textureLod(tDet,vec2(vQ.y*1.7,.3),1.).r);float a=1.;
#else
 vec4 x=texture(tLeaf,vU);float lod=log2(max(length(dFdx(vU*vec2(512.,1024.))),length(dFdy(vU*vec2(512.,1024.)))));float a=x.a*(1.+max(lod,0.)*(vU.x<.5?.28:.12));if(a<.5)discard;vec3 t=x.rgb*vC*vec3(.62,.70,.66);
#endif
 vec3 V=cameraPosition-vQ;float d=length(V);V/=d;vec3 n=normalize(vM);if(dot(n,V)<0.)n=-n;float s=dot(n,sunDir),k=max(s,0.)+.45*max(-s,0.);vec3 c=t*(skyLight(n)*1.0+sunRad*k*.85);
#ifndef STEM
 c+=vec3(.03)*pow(max(dot(reflect(-V,n),sunDir),0.),8.)*sunRad;
#endif
 o=vec4(tone(haze(c,d,V)),1.);}`;
// plants farther away: pictures of the drawn plants from 9 directions on an upright card that faces the visitor ; between two directions the pictures change over quickly
const PLANT_V=`in vec4 pPos,pSize;in vec4 pCell;uniform vec2 aSize;uniform vec3 aView;out vec4 vU;out vec3 vQ;out float vF;
void main(){vec3 t=cameraPosition-pPos.xyz;float f=(atan(t.z,-t.x)*57.29578-aView.x)/aView.y;f=clamp(f,0.,aView.z-1.001);float k=floor(f);vF=smoothstep(.3,.7,f-k);vec3 T=normalize(t),R=normalize(vec3(t.z,0.,-t.x)),U=normalize(vec3(0.,1.,0.)-T*T.y*.55);
 vQ=pPos.xyz+R*position.x*pSize.x+U*(pSize.y+(position.y+.5)*pSize.z)+vec3(-pPos.w*(pSize.y+(position.y+.5)*pSize.z),0.,0.);vec2 e=vec2(.75)/pCell.zw,c=clamp(vec2(position.x+.5,.5-position.y),e,1.-e);vec2 q=pCell.xy+c*pCell.zw;vU=vec4(q+vec2(k*pCell.z,0.),q+vec2((k+1.)*pCell.z,0.))/aSize.xyxy;gl_Position=projectionMatrix*viewMatrix*vec4(vQ,1.);}`;
const PLANT_F=COMMON+`in vec4 vU;in vec3 vQ;in float vF;uniform sampler2D tPlant;uniform vec2 aSize;uniform float aScale;layout(location=0) out highp vec4 o;void main(){vec2 s=vec2(textureSize(tPlant,0));float l=clamp(log2(max(length(dFdx(vU.xy*s)),length(dFdy(vU.xy*s)))),0.,4.);vec4 a=vF<1.?textureLod(tPlant,vU.xy,l):vec4(0.),b=vF>0.?textureLod(tPlant,vU.zw,l):vec4(0.);float A=mix(a.a,b.a,vF);if(A*(1.+l*.18)<.42)discard;vec3 c=mix(a.rgb*a.a,b.rgb*b.a,vF)/max(A,.001);vec3 V=cameraPosition-vQ;float d=length(V);o=vec4(tone(haze(c*c*aScale,d,V/d)),1.);}`;
const LEAFD_F=`in vec2 vU;uniform sampler2D tLeaf;layout(location=0) out highp vec4 o;void main(){
#ifndef STEM
 if(texture(tLeaf,vU).a<.42)discard;
#endif
 o=vec4(1.);}`;
const FIG_V=`in vec3 color;out vec3 vC,vM,vQ;void main(){vec4 w=modelMatrix*vec4(position,1.);vQ=w.xyz;vC=color;vM=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*w;}`;
const FIG_F=COMMON+`in vec3 vC,vM,vQ;uniform vec3 cube[6];layout(location=0) out highp vec4 o;void main(){vec3 n=normalize(vM),s=n*n,V=cameraPosition-vQ;float d=length(V);V/=d;
 vec3 L=(n.x>0.?cube[0]:cube[1])*s.x+(n.y>0.?cube[2]:cube[3])*s.y+(n.z>0.?cube[4]:cube[5])*s.z;float nl=max(dot(n,sunDir),0.),sh=nl>0.?sunlight(vQ,n*2.,nl):0.;vec3 c=vC*(L+sunRad*nl*sh);
 float F=.04+.5*pow5(1.-clamp(dot(n,V),0.,1.));c+=envRough(reflect(-V,n),.6)*F*.6;o=vec4(tone(haze(c,d,V)),1.);}`;

// last pass: soft edges while the picture moves (FXAA), or the mean of many shifted pictures when it stands
const LAST_V='out vec2 v;void main(){v=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
const COPY_F='uniform sampler2D t;uniform float k;in vec2 v;layout(location=0) out highp vec4 o;void main(){o=vec4(textureLod(t,v,0.).rgb,k);}';
const FXAA_F=`uniform sampler2D t;uniform vec2 px;in vec2 v;layout(location=0) out highp vec4 o;float l(vec3 c){return dot(c,vec3(.299,.587,.114));}vec3 T(vec2 q){return textureLod(t,v+q*px,0.).rgb;}
void main(){vec3 c=T(vec2(0.));float m=l(c),nw=l(T(vec2(-.5,-.5))),ne=l(T(vec2(.5,-.5))),sw=l(T(vec2(-.5,.5))),se=l(T(vec2(.5,.5))),lo=min(m,min(min(nw,ne),min(sw,se))),hi=max(m,max(max(nw,ne),max(sw,se)));if(hi-lo<max(.025,hi*.08)){o=vec4(c,1.);return;}
 vec2 g=vec2(-((nw+ne)-(sw+se)),(nw+sw)-(ne+se));float r=max((nw+ne+sw+se)*.03125,.0078),k=1./(min(abs(g.x),abs(g.y))+r);g=clamp(g*k,-8.,8.);vec3 A=.5*(T(g*(-1./6.))+T(g/6.)),B=A*.5+.25*(T(g*-.5)+T(g*.5));float q=l(B);o=vec4(q<lo||q>hi?A:B,1.);}`;

export function createShade(renderer,pack){
 const J=pack.json||{mats:[],sun:{dir:[.64,.74,.2],rad:[2.5,2.44,2.1]},lightScale:4},phone=!!pack.phone,bus=pack.bus,gl=renderer.getContext(),base=pack.base||'./',cap=renderer.capabilities;
 pack.renderer=renderer;const u=v=>({value:v}),sun=new THREE.Vector3(...J.sun.dir).normalize();
 // ---------- pictures
 const blank=(r,g,b)=>{const t=new THREE.DataTexture(new Uint8Array([r,g,b,255]),1,1);t.needsUpdate=true;return t};
 async function texture(url,{srgb=false,mips=true,repeat=false,aniso=1,max=0,flip=false}={}){let b;for(let i=0;;i++){try{const r=await fetch(base+url);if(!r.ok)throw Error(url+' '+r.status);b=await r.blob();break}catch(e){if(i)throw e}}
  const o={premultiplyAlpha:'none',colorSpaceConversion:'none'};let im=await createImageBitmap(b,o).catch(()=>createImageBitmap(b));if(max&&im.width>max){const w=max,h=Math.round(im.height*max/im.width);im=await createImageBitmap(b,{...o,resizeWidth:w,resizeHeight:h,resizeQuality:'high'}).catch(()=>im)}
  const t=new THREE.Texture(im);t.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;t.flipY=false;t.premultiplyAlpha=false;t.generateMipmaps=mips;t.minFilter=mips?THREE.LinearMipmapLinearFilter:THREE.LinearFilter;t.magFilter=THREE.LinearFilter;t.wrapS=repeat?THREE.RepeatWrapping:THREE.ClampToEdgeWrapping;t.wrapT=repeat===true?THREE.RepeatWrapping:THREE.ClampToEdgeWrapping;t.anisotropy=Math.min(aniso,cap.getMaxAnisotropy());t.userData.bytes=im.width*im.height*4*(mips?4/3:1);t.needsUpdate=true;t.onUpdate=()=>{im.close&&im.close();t.onUpdate=null};mem.set(t,t.userData.bytes);return t}
 const mem=new Map(),free=t=>{if(t&&mem.has(t)){mem.delete(t);t.dispose()}};
 // ---------- materials as a small table
 const N=Math.max(1,J.mats.length),tab=new Float32Array(N*8);const worn={line_red:[.275,.046,.046],line_yellow:[.40,.245,.05],line_white:[.50,.49,.45]};J.mats.forEach((m,i)=>{const q=LOOK[m.id]||{};tab.set([...(worn[m.id]||q.rgb||m.rgb),q.rough??m.rough],i*4);tab.set([q.metal??m.metal??0,worn[m.id]?1:q.tex??m.tex??0,m.a??1,q.f0??{precast:.35,hall_concrete:.6,hall_concrete_base:.6}[m.id]??.85],(N+i)*4)});const tMat=new THREE.DataTexture(tab,N,2,THREE.RGBAFormat,THREE.FloatType);tMat.needsUpdate=true;
 // ---------- shadow maps: 0 the mock-ups, 1 the whole yard, 2 the figure
 const lut=new Float32Array(1024);for(let i=0;i<1024;i++){const q=Math.min(1,Math.max(0,((i+.5)/1024-.001)/.998))**2,c=q<.24?.24*(q/.24)**1.42:1-.76*((1-q)/.76)**1.42;lut[i]=c<=.0031308?c*12.92:1.055*c**(1/2.4)-.055}
 const tLut=new THREE.DataTexture(Uint16Array.from(lut,THREE.DataUtils.toHalfFloat),1024,1,THREE.RedFormat,THREE.HalfFloatType);tLut.minFilter=tLut.magFilter=THREE.LinearFilter;tLut.needsUpdate=true;
 const map=(s,far)=>{const d=new THREE.DepthTexture(s,s,THREE.UnsignedShortType);d.format=THREE.DepthFormat;d.compareFunction=THREE.LessEqualCompare;d.minFilter=d.magFilter=THREE.LinearFilter;const t=new THREE.WebGLRenderTarget(s,s,{format:THREE.RedFormat,type:THREE.UnsignedByteType,depthTexture:d,depthBuffer:true,generateMipmaps:false,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});return{t,d,s,cam:new THREE.OrthographicCamera(-1,1,1,-1,0,1),m:new THREE.Matrix4()}};
 const big=Math.min(phone?2048:4096,cap.maxTextureSize),M0=map(big),M1=map(phone?1024:2048),M2=map(512);
 const bias=new THREE.Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1);
 function fit(M,pts,near,pad){const c=M.cam;c.position.set(0,0,0);c.up.set(0,1,0);c.lookAt(-sun.x,-sun.y,-sun.z);c.updateMatrixWorld(true);const inv=c.matrixWorld.clone().invert(),b=new THREE.Box3();for(const p of pts)b.expandByPoint(new THREE.Vector3(...p).applyMatrix4(inv));
  c.left=b.min.x-pad;c.right=b.max.x+pad;c.bottom=b.min.y-pad;c.top=b.max.y+pad;c.near=-b.max.z-near;c.far=-b.min.z+pad+.5;c.updateProjectionMatrix();M.m.copy(bias).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse.copy(inv));M.size=[c.right-c.left,c.top-c.bottom,c.far-c.near]}
 const corners=(b,y)=>[0,1,2,3,4,5,6,7].map(i=>[b[i&1?3:0],i&2?(y??b[4]):Math.max(0,b[1]),b[i&4?5:2]]);
 const own=(J.zones||[]).filter(z=>!['yard','far','crane'].includes(z.key)).flatMap(z=>corners(z.box));fit(M0,own.length?own:corners([-27,0,-17,27,16,17]),70,.6);fit(M1,corners([-62,0,-62,42,16,62]),90,1);
 const envBlank=blank(75,82,90);
 const U={sunDir:u(sun),sunRad:u(new THREE.Vector3(...J.sun.rad.map(v=>v*.45+2.36*.55))),ev:u(EV),lift:u(0),figOn:u(0),pxAng:u(.0012),mSh0:u(M0.m),mSh1:u(M1.m),mSh2:u(M2.m),shTexel:u(new THREE.Vector4(1/M0.s,1/M1.s,1.4/M2.s,0)),tSh0:u(M0.d),tSh1:u(M1.d),tSh2:u(M2.d),tDet:u(blank(128,128,128)),tEnvB:u(envBlank),tEnvM:u(envBlank),envPos:u(new THREE.Vector4()),envK:u(1),inn:u(0),envSat:u(.45),envMin:u(new THREE.Vector3()),envMax:u(new THREE.Vector3()),
  shMove:u(new THREE.Vector2()),sel:u(-1),ghost:u(0),roomK:u(0),tMat:u(tMat),tDepth:u(null),tLut:u(tLut),lightScale:u(J.lightScale||4),tSlab:u(blank(156,156,156)),slabPx:u(2048),tMacro:u(blank(144,135,121)),tWet:u(blank(0,0,0)),tGround:u(blank(120,110,95)),tYardLit:u(blank(80,80,80)),litBox:u(new THREE.Vector4(0,0,1,1)),litYard:u(0),tSky:u(blank(90,105,130)),tLeaf:u(blank(70,85,45)),tPlant:u(blank(70,85,45)),aSize:u(new THREE.Vector2(1,1)),aView:u(new THREE.Vector3(-100,25,9)),aScale:u(2),invVP:u(new THREE.Matrix4()),sway:u(0),time:u(0),cube:u(Array.from({length:6},()=>new THREE.Vector3(.33,.36,.42)))};
 const mk=(v,f,o={},defines)=>{const names=new Set();for(const m of(v+f).matchAll(/uniform\s+(?:highp\s+)?\w+\s+([^;]+);/g))for(const n of m[1].split(','))names.add(n.trim().replace(/\[.*/,''));const un={};for(const n of names)if(U[n])un[n]=U[n];return new THREE.ShaderMaterial({glslVersion:GLSL3,vertexShader:v,fragmentShader:f,uniforms:un,defines:defines||{},...o})};
 const two=THREE.DoubleSide,blend={transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,blendEquation:THREE.AddEquation},bare={colorWrite:false,side:two,polygonOffset:true,polygonOffsetFactor:1.5,polygonOffsetUnits:2};
 const S={uniforms:U,texture,phone,
  solid:mk(PACK_V,SOLID_F,{side:two}),solidF:mk(PACK_V,SOLID_F,{side:THREE.FrontSide}),glass:mk(PACK_V,GLASS_F,{side:two,...blend}),gap:mk(PACK_V,GAP_F,{side:two}),mask:mk(MASK_V,MASK_F,{side:two,blending:THREE.NoBlending}),
  pick:mk(PICK_V,PICK_F,{side:two,blending:THREE.NoBlending}),depth:mk(PICK_V,'layout(location=0) out highp vec4 o;void main(){o=vec4(1.);}',bare),
  yard:mk(YARD_V,YARD_F,{polygonOffset:true,polygonOffsetFactor:.5,polygonOffsetUnits:3}),sky:mk(SKY_V,SKY_F,{depthWrite:false,depthFunc:THREE.LessEqualDepth}),
  leaf:mk(LEAF_V,LEAF_F,{side:two}),stem:mk(LEAF_V,LEAF_F,{},{STEM:1}),plant:mk(PLANT_V,PLANT_F),leafDepth:mk(LEAF_V,LEAFD_F,bare),stemDepth:mk(LEAF_V,LEAFD_F,bare,{STEM:1}),
  figure:mk(FIG_V,FIG_F),figDepth:mk(FIG_V,'layout(location=0) out highp vec4 o;void main(){o=vec4(1.);}',bare)};
 for(const m of[S.solid,S.solidF,S.glass,S.gap])m.defaultAttributeValues={aLit:[2,0,0,0]};
 S.sky.onBeforeRender=(r,sc,c)=>{};
 // ---------- mirror pictures: one per group of zones, the sky as long as none is there
 const envs=new Map(),dflt={m:envBlank,b:envBlank,pos:[0,0,0,0],min:[0,0,0],max:[0,0,0]};let now=dflt,roomEnv=null;const byZone=new Map(),byRoom=new Map(),sk=J.sky&&typeof J.sky==='object'?J.sky:J.env&&J.env.length?{m:'sky.webp',s:'sky_s.webp'}:{m:'sky0.webp'};
 S.useEnv=(zone,mat)=>{const e=roomEnv||byZone.get(zone)||dflt;if(e!==now){now=e;U.tEnvM.value=e.m||dflt.m;U.tEnvB.value=e.b||dflt.b;U.envSat.value=e===dflt?.45:1;U.envPos.value.set(...e.pos);U.envMin.value.set(...e.min);U.envMax.value.set(...e.max)}if(mat.userData.env!==e){mat.userData.env=e;mat.uniformsNeedUpdate=true}};
 async function loadEnv(){for(const e of J.env||[]){try{const b=await texture(`img/env_${e.k}_b.webp`,{mips:false,repeat:'x'}),m=await texture(`img/env_${e.k}_${phone?'s':'m'}.webp`,{repeat:'x'}),x=e.box,o={m,b,pos:[...e.pos,x?1:0],min:x?x.slice(0,3):[0,0,0],max:x?x.slice(3):[0,0,0]};envs.set(e.k,o);for(const z of e.zones||[])byZone.set(z,o);for(const f of e.rooms||[])byRoom.set(f,o);bus&&bus.emit('draw')}catch(err){console.warn('mirror picture',err)}}}
 // rooms: a visitor inside sees the mirror picture of the room in everything
 S.ready=(async()=>{const mx=phone?1024:0,l=await Promise.allSettled([texture('img/rib.webp',{repeat:true}),texture('img/yard_a.webp',{srgb:true,repeat:true,aniso:4}),texture('img/yard_macro.webp',{srgb:true,aniso:2}),texture('img/yard_wet.webp',{mips:false}),texture('img/ground.webp',{srgb:true,aniso:4,max:mx}),texture('img/'+(phone&&sk.s||sk.m),{mips:false,repeat:'x',max:phone?2048:0}).catch(()=>texture('img/sky0.webp',{mips:false,repeat:'x'})),texture('img/sky0_b.webp',{mips:false,repeat:'x'}),texture('img/sky0.webp',{repeat:'x',max:mx}),texture('img/leaf.webp',{srgb:true})]);
  const g=i=>l[i].status==='fulfilled'?l[i].value:null;l.forEach(r=>r.status==='rejected'&&console.warn('picture',r.reason));['tDet','tSlab','tMacro','tWet','tGround','tSky'].forEach((n,i)=>{const t=g(i);if(t)U[n].value=t});if(g(6))dflt.b=g(6);if(g(7))dflt.m=g(7);if(g(8))U.tLeaf.value=g(8);now=null;S.useEnv(-1,S.solid);
  if(J.env)loadEnv()})();
 // ---------- light on the yard, one file per state
 const lit={};let state='final';async function yardLight(){const k=state==='final'?'final':'now',q=J.yard,y=q&&q.lit&&{...q.lit,box:q.box};if(!y||!y[k]){U.litYard.value=0;return}if(!lit[k])lit[k]=texture('img/'+y[k],{mips:false});try{const t=await lit[k];if((state==='final'?'final':'now')!==k)return;U.tYardLit.value=t;U.litBox.value.set(...y.box);U.litYard.value=1;bus&&bus.emit('draw')}catch(e){U.litYard.value=0}}yardLight();
 S.setState=s=>{state=s;U.ghost.value=s==='gap'?1:0;yardLight()};S.setSelected=id=>{U.sel.value=id??-1;pack.select&&pack.select(id)};S.setTint=k=>{line.uniforms.tint.value=k};S.setSamples=n=>{msaa=phone?0:Math.min(n,cap.maxSamples||0)};S.setExposure=(e,l=0)=>{U.ev.value=EV+e;U.lift.value=l};
 // ---------- shadow of the sun: drawn once per state with the best loaded geometry ; every mesh that throws a shadow carries userData.depth
 let suns=0,sunMs=0;function pass(M,root){const keep=[],hide=[];root.traverseVisible(o=>{if(!o.isMesh)return;const d=o.userData.depth;if(d){keep.push([o,o.material]);o.material=d}else hide.push(o)});for(const o of hide)o.visible=false;
  const t=renderer.getRenderTarget(),ac=renderer.autoClear;renderer.autoClear=true;renderer.setRenderTarget(M.t);renderer.render(root,M.cam);renderer.setRenderTarget(t);renderer.autoClear=ac;for(const[o,m]of keep)o.material=m;for(const o of hide)o.visible=true}
 for(const M of[M0,M1,M2])M.cam.matrixAutoUpdate=true;
 S.drawSun=scene=>{const t=performance.now();suns++;pack.mode&&pack.mode('sun');const f=[],sh=[];scene.traverse(o=>{if(o.userData.figure&&o.visible){o.visible=false;f.push(o)}if(o.userData.shadowOnly){o.visible=true;sh.push(o)}});try{pass(M0,scene);pass(M1,scene)}finally{for(const o of f)o.visible=true;for(const o of sh)o.visible=false;pack.mode&&pack.mode('view')}sunMs=performance.now()-t};
 // the figure throws a shadow of its own, also when it is not drawn itself (first person)
 const P=new THREE.Vector3();S.drawFigure=(g,b,on)=>{roomEnv=b&&(state==='final'||b.floor==='room')&&byRoom.get(b.floor)||null;U.roomK.value=roomEnv?.9:0;U.envK.value=!roomEnv&&b&&on&&/^(deck|room)/.test(b.floor)?.3:1;U.inn.value=b&&on?/^deck/.test(b.floor)||b.link==='L2'?1:b.floor==='room'?.6:0:0;U.figOn.value=on?1:0;if(!on)return;P.set(b.x,b.y,b.z);const r=1.15,h=1.95;fit(M2,[[b.x-r,b.y-.25,b.z-r],[b.x+r,b.y-.25,b.z-r],[b.x-r,b.y-.25,b.z+r],[b.x+r,b.y-.25,b.z+r],[b.x-.6,b.y+h,b.z-.6],[b.x+.6,b.y+h,b.z+.6],[b.x-2.2,b.y-.25,b.z],[b.x+.3,b.y+h,b.z]],1,.05);
  const v=g.visible,vis=[];g.visible=true;g.traverse(o=>{if(o.isMesh){vis.push([o,o.visible]);o.visible=true;if(!o.userData.depth)o.userData.depth=S.figDepth}});pass(M2,g);g.visible=v;for(const[o,x]of vis)o.visible=x};
 // view: called before every picture
 S.view=(camera,h)=>{camera.updateMatrixWorld();U.invVP.value.copy(camera.projectionMatrix).multiply(camera.matrixWorldInverse).invert();U.pxAng.value=2*Math.tan(camera.fov*Math.PI/360)/Math.max(1,h)};
 // ---------- picture: into a target of its own, then to the screen. i < 0: something moves ; i = 0..S.samples-1: the picture stands and gets better with every call
 S.samples=phone?8:14;const flat=new THREE.Scene(),fc=new THREE.OrthographicCamera(-1,1,1,-1,0,1),raw=(f,o)=>new THREE.ShaderMaterial({glslVersion:GLSL3,vertexShader:LAST_V,fragmentShader:f,uniforms:{t:u(null),px:u(new THREE.Vector2()),k:u(1)},depthTest:false,depthWrite:false,...o}),copy=raw(COPY_F,{blending:THREE.NoBlending}),add=raw(COPY_F,{transparent:true,blending:THREE.CustomBlending,blendSrc:THREE.SrcAlphaFactor,blendDst:THREE.OneMinusSrcAlphaFactor}),fxaa=raw(FXAA_F,{blending:THREE.NoBlending}),line=raw(LINE_F,{blending:THREE.NoBlending});for(const n of['tm','tMaskZ','tDepth'])line.uniforms[n]=u(null);line.uniforms.w=u(2);line.uniforms.tint=u(0);let msaa=0,M=null,C=null;const AA=[null,null]; // one picture for moving (edges smoothed by the graphics chip when it is fast enough), one for standing ; 'still missing' has the outline pass to pay for and smooths its edges only with the setting Sharp
 
 const tg=new THREE.BufferGeometry();tg.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3));const tri=new THREE.Mesh(tg,copy);tri.frustumCulled=false;flat.add(tri);const size=new THREE.Vector2(),half=!!(gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float'));let A=null,B=null;
 const target=(w,h,t,depth,samples=0)=>{const o=new THREE.WebGLRenderTarget(w,h,{type:t,depthBuffer:depth,samples,generateMipmaps:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});if(depth){o.depthTexture=new THREE.DepthTexture(w,h,THREE.UnsignedIntType);o.depthTexture.format=THREE.DepthFormat}return o};
 const quad=(m,t,to)=>{tri.material=m;m.uniforms.t.value=t;m.uniforms.px.value.set(1/size.x,1/size.y);const ac=renderer.autoClear;renderer.autoClear=false;renderer.setRenderTarget(to);renderer.render(flat,fc);renderer.autoClear=ac;renderer.setRenderTarget(null)};
 const hal=(i,b)=>{let f=1,r=0;for(;i>0;i=Math.floor(i/b)){f/=b;r+=f*(i%b)}return r};
 const cc=new THREE.Color(),outline=(a,m,to)=>{const l=line.uniforms;l.tm.value=m.texture;l.tDepth.value=a.depthTexture;l.tMaskZ.value=m.depthTexture;l.w.value=Math.max(1,Math.min(3,Math.round(size.y/Math.max(1,innerHeight)*2)));quad(line,a.texture,to)};
 // every kind of surface is drawn once into a tiny picture while the start page is up, so that the graphics driver has built all its programs before the visitor walks
 S.warm=(scene,camera)=>{const t=performance.now();S.drawSun(scene);const a=target(16,16,THREE.UnsignedByteType,true),c=target(16,16,half?THREE.HalfFloatType:THREE.UnsignedByteType,false),was=[];scene.traverse(o=>{if(o.isMesh)was.push([o,o.frustumCulled,o.visible,o.material])});for(const w of was){w[0].frustumCulled=false;w[0].visible=true}size.set(16,16);try{pack.mode('warm');S.view(camera,16);renderer.setRenderTarget(a);renderer.render(scene,camera);
   const m=was.filter(w=>w[0].userData.kind);for(const w of m)w[0].material=S.pick;pack.warmPick&&pack.warmPick();for(const w of m)w[0].material=w[3];quad(add,a.texture,c);quad(copy,c.texture,a);quad(fxaa,c.texture,a);const d=target(16,16,THREE.UnsignedByteType,true);U.tDepth.value=a.depthTexture;pack.mode('mask');for(const w of m)if(w[0].userData.kind==='mask')w[0].visible=true;renderer.setRenderTarget(d);renderer.render(pack.group,camera);outline(a,d,c);d.depthTexture.dispose();d.dispose();U.tDepth.value=null;pack.mode('view')}catch(e){console.warn(e);pack.mode('view')}for(const[o,f,v]of was){o.frustumCulled=f;if(!o.userData.kind)o.visible=v}renderer.setRenderTarget(null);a.depthTexture.dispose();a.dispose();c.dispose();U.shMove.value.set(0,0);warmMs=performance.now()-t};let warmMs=0;
 S.info={calls:0,triangles:0};S.render=(scene,camera,i=-1)=>{renderer.getDrawingBufferSize(size);const w=size.x,h=size.y;const ms=i<0&&(msaa>2||state!=='gap')?msaa:0,k=ms?1:0;A=AA[k];if(!A||A.width!==w||A.height!==h||A.samples!==ms){if(A){A.depthTexture.dispose();A.dispose()}A=AA[k]=target(w,h,THREE.UnsignedByteType,true,ms)}if(B&&(B.width!==w||B.height!==h)){B.dispose();B=null}if(M&&(M.width!==w||M.height!==h)){M.depthTexture.dispose();M.dispose();C.dispose();M=C=null}
  const j=i>0;if(j)U.shMove.value.set((hal(i,3)-.5)*3,(hal(i,5)-.5)*3);else U.shMove.value.set(0,0);if(j)camera.setViewOffset(w,h,hal(i,2)-.5,hal(i,3)-.5,w,h);S.view(camera,h);renderer.setRenderTarget(A);renderer.render(scene,camera);S.info={calls:renderer.info.render.calls,triangles:renderer.info.render.triangles};let P0=A;
  // outlines: the mask picture of the chosen and the missing sheet parts, then both together
  if(pack.marks&&pack.marks()){if(!M){M=target(w,h,THREE.UnsignedByteType,true);C=target(w,h,THREE.UnsignedByteType,false)}renderer.getClearColor(cc);const ca=renderer.getClearAlpha();renderer.setClearColor(0,0);U.tDepth.value=A.depthTexture;pack.mode('mask');renderer.setRenderTarget(M);renderer.render(pack.group,camera);pack.mode('view');renderer.setClearColor(cc,ca);S.info.calls+=renderer.info.render.calls;S.info.triangles+=renderer.info.render.triangles;outline(A,M,C);P0=C}
  if(j){camera.clearViewOffset();camera.updateProjectionMatrix()}
  if(i>=0){if(!B)B=target(w,h,half?THREE.HalfFloatType:THREE.UnsignedByteType,false);add.uniforms.k.value=1/(i+1);quad(add,P0.texture,B)}if(i<0||i===0)quad(ms>2?copy:fxaa,P0.texture,null);else if(i>4||i===S.samples-1)quad(copy,B.texture,null)};
 S.stats=()=>({samples:msaa,frameMB:A?+(A.width*A.height*(8+(half?8:4)+(msaa?8*(1+msaa):0))/1048576).toFixed(1):0,suns,sunMs:+sunMs.toFixed(1),warmMs:+warmMs.toFixed(0),shadow:[M0.s,M0.size.map(x=>+x.toFixed(1)),M1.s,M1.size.map(x=>+x.toFixed(1))],textureMB:+([...mem.values()].reduce((a,b)=>a+b,0)/1048576).toFixed(1),shadowMB:+((M0.s**2+M1.s**2+M2.s**2)*3/1048576).toFixed(1)});
 return S}

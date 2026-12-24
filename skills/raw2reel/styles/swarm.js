// swarm: one swarm of ~130k light points is every idea. It flows behind the speaker, never stops being the same points.
import * as THREE from 'three';
import {W,H,SCENES,sceneAt,swap,held,seg,plate,CODE,codeText,panel,loadPanels,captionsBig,credit,clamp,P,lerp,out,smooth,rng,fi,full,matte,font} from './common.js';
const captions=(...a)=>captionsBig(c,...a),SAT=[[-3.55,1.15,.3],[3.55,1.15,.3],[3.55,-1.0,.3],[-3.55,-1.0,.3]];
THREE.ColorManagement.enabled=false;
const PI=Math.PI,TAU=PI*2,y=px=>(960-px)/100;let c,R,sc,cam,dist,V={},T={},U={glow:{value:0}};
const S=1.5,YB=840,YT=22;                                   // the picture: 1.5x, top edge when the speaker is below / above
const tex=(w,hh,f)=>{const k=document.createElement('canvas');k.width=w;k.height=hh;const g=k.getContext('2d',{willReadFrequently:!!f});f&&f(g);const t=new THREE.CanvasTexture(k);t.colorSpace=THREE.NoColorSpace;t.generateMipmaps=false;t.minFilter=THREE.LinearFilter;t.g=g;t.w=w;t.h=hh;return t};
const NOISE=`float hsh(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hsh(i),hsh(i+vec2(1.,0.)),f.x),mix(hsh(i+vec2(0.,1.)),hsh(i+vec2(1.,1.)),f.x),f.y);}`;
const mat=(frag,uni={},o={})=>new THREE.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,side:THREE.DoubleSide,uniforms:{uGlow:U.glow,...uni},vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`uniform float uGlow;varying vec2 vUv;${NOISE}\n${frag}`,...o});
const plane=(w,hh,m,ord,p=sc)=>{const o=new THREE.Mesh(new THREE.PlaneGeometry(w,hh),m);o.renderOrder=ord;o.frustumCulled=false;p.add(o);return o};
const HOT=[1.0,.36,.12],WARM=[.80,.89,1.0],COOL=[.42,.58,.82],WHITE=[.95,.98,1.0];
const mixc=(a,b,k)=>a.map((x,i)=>lerp(x,b[i],k));
// ---------- the swarm
const GX=330,GY=400,NP=GX*GY;                               // 132k points; as a grid it is a scan of the speaker
const shapes={};
function shape(name,f){const p=new Float32Array(NP*4),q=new Float32Array(NP*4),r=rng(name.length*97+name.charCodeAt(0));for(let i=0;i<NP;i++){const v=f(i,r);p.set([v[0],v[1],v[2],v[3]??1],i*4);q.set([...(v[4]||WHITE),v[5]??0],i*4)}shapes[name]={p,q}}
function sample(w,hh,draw,n,seed){const [k]=[new OffscreenCanvas(w,hh)],g=k.getContext('2d');draw(g);const d=g.getImageData(0,0,w,hh).data,a=[];for(let i=0;i<w*hh;i++)if(d[i*4+3]>110)a.push(i);const r=rng(seed);return Array.from({length:n},()=>{const i=a[Math.floor(r()*a.length)];return[(i%w+r())/w-.5,.5-(Math.floor(i/w)+r())/hh,d[i*4]/255,d[i*4+1]/255,d[i*4+2]/255]})}
const VERT=`attribute vec4 pA,pB,cA,cB,rnd;attribute vec2 gr;uniform sampler2D live;uniform float exA,exB,k,liveA,liveB,spA,spB,w,band,size,uGlow,flow,scan,scanOn,yoff,tw;uniform vec3 ctrA,ctrB;uniform vec3 rotA,rotB;varying vec4 vC;varying float vS;
mat3 rx(float a){float c=cos(a),s=sin(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}mat3 ry(float a){float c=cos(a),s=sin(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}mat3 rz(float a){float c=cos(a),s=sin(a);return mat3(c,s,0.,-s,c,0.,0.,0.,1.);}
vec4 lv(vec2 g,out vec3 col){vec4 q=texture2D(live,vec2(g.x,1.-g.y));vec2 s=vec2((g.x-.5)*4.75,(.5-g.y)*5.75);                      // scan: brightness as colour, a soft head volume as depth
 float hd=1.-dot((g-vec2(.5,.40))/vec2(.30,.42),(g-vec2(.5,.40))/vec2(.30,.42));float tr=1.-dot((g-vec2(.5,1.05))/vec2(.62,.36),(g-vec2(.5,1.05))/vec2(.62,.36));float z=max(sqrt(max(hd,0.))*1.25,sqrt(max(tr,0.))*.8);float l=dot(q.rgb,vec3(.3,.59,.11));z+=l*.22;
 col=mix(vec3(1.,.33,.10),vec3(.86,.94,1.),smoothstep(.16,.62,l))*(.12+1.05*pow(smoothstep(.05,.95,l),1.5)+.16*smoothstep(.1,.3,l));return vec4(s,z-.5,q.a>.5?smoothstep(1.,.80,g.y):0.);}
void main(){vec3 la,lb;vec4 A=pA,B=pB;vec3 ca=cA.rgb,cb=cB.rgb;if(liveA>.5){A=lv(gr,la);ca=la;}if(liveB>.5){B=lv(gr,lb);cb=lb;}
 vec3 a=A.xyz,b=B.xyz;a=rz(cA.a*spA)*a;b=rz(cB.a*spB)*b;a=ry(rotA.y)*rx(rotA.x)*rz(rotA.z)*a+ctrA;b=ry(rotB.y)*rx(rotB.x)*rz(rotB.z)*b+ctrB;
 float q=clamp(k*1.55-rnd.x*.55,0.,1.);q=q*q*q*(q*(q*6.-15.)+10.);float m=4.*q*(1.-q);
 vec3 p=mix(a,b,q);float an=rnd.y*6.2832+w*1.7;p+=m*flow*vec3(sin(an+p.y*.8)*(1.+rnd.z*1.6),cos(an*1.3+p.x*.6)*(.5+rnd.z*.7),-.9+sin(an*.9+rnd.w*6.)*.5);
 p+=.018*vec3(sin(w*2.1+rnd.y*40.),cos(w*1.8+rnd.z*40.),sin(w*1.5+rnd.w*40.));
 float al=mix(A.w,B.w,q);vec3 col=mix(ca,cb,q);col=mix(col,vec3(1.,.45,.18),m*.35);
 if(scanOn>.5){float d=p.y-scan;float g=exp(-abs(d)*9.);col+=vec3(1.,.42,.14)*g*1.6;}
 float vis=al;float z=p.z;float bd=z<-1.05?0.:z<.12?1.:2.;if(abs(bd-band)>.1)vis=0.;
 vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;float sz=size*(.55+rnd.w*.9)*(1.+m*.5);gl_PointSize=max(1.,sz*(35.8/-mv.z)*mix(1.,.25,uGlow));if(vis<.02){gl_Position=vec4(9.,9.,9.,1.);}
 vC=vec4(col,vis*mix(exA,exB,q)*(1.-.55*m)*(.55+.45*rnd.z)*mix(1.,.65+.35*sin(w*5.+rnd.y*50.),tw));vS=gl_PointSize;}`;
export async function init(cv){c=cv.getContext('2d');await Promise.all([['F','funnel-display-latin-500-normal'],['F6','funnel-display-latin-500-normal'],['GMono','geist-mono-latin-500-normal']].map(([a,b])=>font(a,b)));await loadPanels();
 const k=document.createElement('canvas');R=new THREE.WebGLRenderer({canvas:k,antialias:true,preserveDrawingBuffer:true});R.outputColorSpace=THREE.LinearSRGBColorSpace;R.setPixelRatio(1);R.setSize(W,H,false);R.autoClear=false;
 sc=new THREE.Scene();const fov=30;dist=9.6/Math.tan(fov/2*PI/180);cam=new THREE.PerspectiveCamera(fov,W/H,.5,200);
 T.plate=tex(1280,720,()=>{});T.plate.g.drawImage(await plate(0),0,0);T.plate.needsUpdate=true;T.pan=tex(1120,693);T.cut=tex(1240,1080);T.live=tex(330,400);T.face=tex(1040,650);T.still=tex(1040,650);T.word=tex(1080,900);T.zoe=tex(2080,1300);
 // shapes (centre 0,0,0)
 shape('live',()=>[0,0,0,1]);
 for(const q of SCENES.filter(q=>q.kind=='code')){const l=CODE(q.code).slice(0,8),s=sample(2000,760,g=>{g.textBaseline='middle';let z=86;g.font=`500 ${z}px GMono`;z=Math.min(z,z*1950/Math.max(...l.map(v=>g.measureText(v).width)),720/l.length*.8);g.font=`500 ${z}px GMono`;const lh=Math.min(z*1.3,720/l.length);l.forEach((v,i)=>codeText(g,v,20,380+(i-(l.length-1)/2)*lh,['#ff6a2a','#ffffff','#c9ccd2','#ffb48a']))},NP,3);
  shape('code'+q.n,(i,r)=>{const e=s[i],g=i%11==0,lay=g?-(1+Math.floor(r()*3)):0,X=e[0]*9.5,z=lay*.75-X*X*.035;return[X,e[1]*4.3+lay*.13,z,g?.30:1,[e[2],e[3],e[4]],0]})}
 // a panel's finished picture, sampled into points; the solid card fades in on top of them
 for(const q of SCENES.filter(q=>q.kind=='panel')){const k=new OffscreenCanvas(560,346),g=k.getContext('2d');panel(g,560,346,q,q.number?q.a:q.b,LOOK);const d=g.getImageData(0,0,560,346).data;shape('panel'+q.n,(i,r)=>{const u=(i%GX+r())/GX,v=(Math.floor(i/GX)+r())/GY,j=(Math.min(345,Math.floor(v*346))*560+Math.min(559,Math.floor(u*560)))*4,al=d[j+3]/255,e=u<.012||u>.988||v<.016||v>.984;return[(u-.5)*8.4,(.5-v)*5.2,0,Math.max(al,e?.8:.10),al>.2?[d[j]/255,d[j+1]/255,d[j+2]/255]:e?HOT:COOL,0]})}
 shape('clock',(i,r)=>{const u=r();if(u<.30){const n=Math.floor(r()*60),mj=n%5==0,rr=lerp(mj?2.0:2.22,2.48,r()),a=n/60*TAU+(r()-.5)*(mj?.024:.013);return[Math.sin(a)*rr,Math.cos(a)*rr,(r()-.5)*.05,1,mj?HOT:WHITE,0]}
  if(u<.42){const a=r()*TAU,rr=[2.62,2.66,2.84][Math.floor(r()*3)]+(r()-.5)*.02;return[Math.cos(a)*rr,Math.sin(a)*rr,(r()-.5)*.04,.55,WARM,-.35]}
  const rr=1.38+Math.pow(r(),.8)*.62,arm=Math.floor(r()*3)/3*TAU,sp=(r()+r()+r()-1.5)*.62,a=arm+rr*2.1+sp;return[Math.cos(a)*rr,Math.sin(a)*rr,(r()+r()-1)*.42*(1.1-rr*.3),.35+.6*r(),mixc(mixc(HOT,WARM,r()),COOL,clamp((rr-1)/1.6)*r()),-1.15*Math.pow(1.2/rr,1.1)]});
 for(const q of SCENES.filter(q=>q.kind=='photo')){const g=T.still.g;g.drawImage(await full(fi(q.k)),520-680*.95,325-335*.95,1280*.95,720*.95);const d=g.getImageData(0,0,1040,650).data;
  shape('photo'+q.n,(i,r)=>{const u=(i%GX+.5+r()*.6)/GX,v=(Math.floor(i/GX)+.5+r()*.6)/GY,j=(Math.min(649,Math.floor(v*650))*1040+Math.min(1039,Math.floor(u*1040)))*4;return[(u-.5)*6.4,(.5-v)*4.0,0,1,[d[j]/255*1.05,d[j+1]/255*1.02,d[j+2]/255],0]})}
 // rails of the picture drum + sparks, centred on the drum axis (axis = z before rotation)
 shape('drum',(i,r)=>{const u=r(),a=r()*TAU;if(u<.62){const e=r()<.5?1:-1,rr=5.02+(r()-.5)*.03,tick=Math.floor(a/TAU*96)%2?1:.45;return[Math.cos(a)*rr,Math.sin(a)*rr,e*(1.34+(r()<.35?.10:0)+(r()-.5)*.03),tick,r()<.16?HOT:WARM,1]}
  const rr=5.02+Math.pow(r(),2)*1.3*(r()<.5?1:-.5);return[Math.cos(a)*rr,Math.sin(a)*rr,(r()-.5)*3.4,.16+.35*r(),mixc(HOT,WHITE,r()),.55+r()*.5]});
 shape('halo',(i,r)=>{const u=r();const a=r()*TAU,e=r()<.5?-1:1;if(u<.5){const X=(r()-.5)*7.7,hrz=r()<.5;return hrz?[X,e*(2.41+r()*.03),(r()-.5)*.1,.7,WARM,0]:[e*(3.85+r()*.03),(r()-.5)*4.8,(r()-.5)*.1,.7,WARM,0]}return[(r()-.5)*11,(r()-.5)*8,-2.5-r()*3,.18*r(),COOL,0]});
 // the scanned room: a tunnel of points receding behind the speaker
 {const g=T.plate.g,d=g.getImageData(0,0,1280,720).data;shape('tunnel',(i,r)=>{const ring=Math.floor(r()*26),z=-1.2-ring*.92-(r()<.75?0:r()*.9),a=r()*TAU;const sq=1/Math.pow(Math.pow(Math.abs(Math.cos(a)),5)+Math.pow(Math.abs(Math.sin(a)),5),.2);const X=Math.cos(a)*sq*6.1,Y=Math.sin(a)*sq*9.4;const px=clamp(.5+Math.cos(a)*.48)*1279|0,py=clamp(.5-Math.sin(a)*.48)*719|0,j=(py*1280+px)*4;const base=[d[j]/255,d[j+1]/255,d[j+2]/255];const wv=.12*Math.sin(a*9+ring);return[X+wv,Y+wv,z,.35+.6*r(),mixc(mixc(base,WARM,.55),HOT,ring%4==0?.95:.0),0]})}
 // the hub: a folded shell, a bright core, and three streams going out to the tools
 const fold=(a,b)=>.20*Math.sin(3*a+2*Math.sin(2*b))*Math.sin(b)+.13*Math.sin(5*b+a*2)+.07*Math.sin(9*a-4*b);
 const NS=clamp(SCENES.findLast(q=>q.kind=='hub')?.tools.length||4,1,4);shape('hub',(i,r)=>{const u=r();if(u<.60){const b=Math.acos(1-2*r()),a=r()*TAU,f=fold(a,b),rr=1.55+f*1.1;return[rr*Math.sin(b)*Math.cos(a),rr*Math.cos(b),rr*Math.sin(b)*Math.sin(a),.35+.65*clamp(.5+f*2.2),mixc(HOT,WHITE,clamp(.42+f*2.6)),0]}
  if(u<.70){const b=Math.acos(1-2*r()),a=r()*TAU,rr=.75*Math.cbrt(r());return[rr*Math.sin(b)*Math.cos(a),rr*Math.cos(b),rr*Math.sin(b)*Math.sin(a),.8,WHITE,0]}
  const n=Math.floor(r()*NS),q=SAT[n];if(u<.86){const v=r(),L=Math.floor(r()*5);const s=v,off=Math.sin(v*PI)*(.35+.16*L)*(n==1?1:-1);return[q[0]*lerp(.40,.90,s)+off*.10,q[1]*lerp(.40,.96,s)+off*.45,q[2]*s+off*.3,.5+.5*Math.pow(.5+.5*Math.sin(v*22+L*2),3),mixc(HOT,WHITE,v),0]}
  const a=r()*TAU,rr=r()<.35?.12*Math.sqrt(r()):.30+(r()-.5)*.02;return[q[0]+Math.cos(a)*rr,q[1]+Math.sin(a)*rr,q[2],.9,WHITE,0]});
 const g=new THREE.BufferGeometry(),at=(n,a,s)=>g.setAttribute(n,new THREE.BufferAttribute(a,s));const r=rng(11),rn=new Float32Array(NP*4),gr=new Float32Array(NP*2);for(let i=0;i<NP;i++){rn.set([r(),r(),r(),r()],i*4);gr.set([(i%GX+.5)/GX,(Math.floor(i/GX)+.5)/GY],i*2)}
 at('position',new Float32Array(NP*3),3);at('rnd',rn,4);at('gr',gr,2);for(const n of['pA','cA','pB','cB'])at(n,new Float32Array(NP*4),4);V.g=g;V.cur=['',''];
 V.u={exA:{value:1},exB:{value:1},live:{value:T.live},k:{value:0},liveA:{value:0},liveB:{value:0},spA:{value:0},spB:{value:0},w:{value:0},size:{value:2.6},flow:{value:1},scan:{value:0},scanOn:{value:0},tw:{value:.4},ctrA:{value:new THREE.Vector3()},ctrB:{value:new THREE.Vector3()},rotA:{value:new THREE.Vector3()},rotB:{value:new THREE.Vector3()}};
 V.pts=[0,1,2].map(b=>{const m=new THREE.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.SrcAlphaFactor,blendDst:THREE.OneFactor,uniforms:{uGlow:U.glow,...V.u,band:{value:b}},vertexShader:VERT,fragmentShader:`uniform float uGlow;varying vec4 vC;varying float vS;void main(){float d=length(gl_PointCoord-.5);float a=vS<1.6?1.:smoothstep(.5,.22,d);gl_FragColor=vec4(vC.rgb*(uGlow>.5?.30:1.),vC.a*a);}`});const o=new THREE.Points(g,m);o.frustumCulled=false;o.renderOrder=[54,60,80][b];sc.add(o);return o});
 // the edge of the room is not a frame: it breaks into points
 {const n=30000,q=new Float32Array(n*3),e=new Float32Array(n*4),r=rng(21);for(let i=0;i<n;i++){q.set([(r()-.5)*11.4,(r()+r()+r())/1.5-1,r()],i*3);e.set([r(),r(),r(),r()],i*4)}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(q,3));g.setAttribute('rnd',new THREE.BufferAttribute(e,4));
  const vs=`attribute vec4 rnd;uniform sampler2D tx;uniform float yc,h,w,op,dir,src;varying vec4 vC;void main(){vec3 p=position;float up=p.y*h;float x=p.x+sin(w*.7+rnd.x*9.+up)*.10*(1.+abs(up));float yy=yc+dir*(up+(p.y>0.?mod(w*.10*rnd.y,.4):0.));float v=clamp(src-dir*.02+dir*min(up,0.)*.0925-rnd.z*.05*dir,.02,.98);vec2 u=vec2(clamp((x/1920.*100.)+.53125,0.,1.),v);vec4 q=texture2D(tx,u);float a=pow(1.-abs(p.y),1.3);
   vC=vec4(q.rgb*.8+vec3(.10,.03,.0),a*op*(.35+.65*rnd.w)*(q.a>.3?1.:0.));vec4 mv=modelViewMatrix*vec4(x,yy,-.5+rnd.y*.5,1.);gl_Position=projectionMatrix*mv;gl_PointSize=(1.3+2.4*rnd.x*rnd.x)*(35.8/-mv.z);}`;
  const mk=(tx,ord)=>{const m=new THREE.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,uniforms:{uGlow:U.glow,tx:{value:tx},yc:{value:0},h:{value:2.2},w:{value:0},op:{value:1},dir:{value:1},src:{value:.98}},vertexShader:vs,fragmentShader:`uniform float uGlow;varying vec4 vC;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vC.rgb*(uGlow>.5?.25:1.),vC.a*smoothstep(.5,.25,d));}`});const o=new THREE.Points(g,m);o.frustumCulled=false;o.renderOrder=ord;sc.add(o);return o};V.edge=mk(T.plate,52)}
 V.bg=plane(80,80,mat(`uniform vec2 a,b;uniform float hot;void main(){if(uGlow>.5){gl_FragColor=vec4(0.,0.,0.,1.);return;}vec2 q=vec2(gl_FragCoord.x,1920.-gl_FragCoord.y);float d=length((q-b)*vec2(1.,.9))/820.;float e=length(q-a)/1100.;vec3 col=vec3(.020,.021,.025)+vec3(.075,.040,.030)*exp(-d*d*3.)*hot+vec3(.030,.032,.040)*exp(-e*e*2.);col+=(hsh(gl_FragCoord.xy)-.5)*.014;gl_FragColor=vec4(col,1.);}`,{a:{value:new THREE.Vector2()},b:{value:new THREE.Vector2()},hot:{value:1}}),0);V.bg.position.z=-20;
 V.pres=new THREE.Group();sc.add(V.pres);
 const LASER=`uniform float sy,son;vec3 las(float yy,float rel){float d=yy-sy+rel;return vec3(1.,.40,.13)*(exp(-abs(d)*260.)*1.5+exp(-abs(d)*34.)*.40)*son;}`;
 V.room=plane(19.2,10.8,mat(`uniform sampler2D tx;uniform float op,dt,db;${LASER}void main(){vec3 col=texture2D(tx,vUv).rgb;float n=vn(vUv*vec2(160.,90.))*.6+hsh(floor(vUv*vec2(960.,540.)))*.4;float et=1.-vUv.y,eb=vUv.y;float a=smoothstep(0.,.16,et-dt+(n-.5)*.10)*smoothstep(0.,.13,eb-db+(n-.5)*.10);float l=dot(col,vec3(.3,.59,.11));col=mix(vec3(l),col,.85)*mix(.60,.36,smoothstep(.25,.0,et));col*=mix(1.,.55,smoothstep(.12,.30,abs(vUv.x-.531)));col+=las(vUv.y,.0);if(uGlow>.5)col=las(vUv.y,0.)*.8;gl_FragColor=vec4(col,a*op);}`,{tx:{value:T.plate},op:{value:1},dt:{value:0},db:{value:0},sy:{value:0},son:{value:0}}),50,V.pres);V.room.position.set(-.6,0,-1);V.room.scale.setScalar((dist+1)/dist);
 V.cutS=plane(12.4,10.8,mat(`uniform sampler2D tx;uniform float op;void main(){float a=0.;for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++)a+=texture2D(tx,vUv+vec2(float(i),float(j))*.013).a;gl_FragColor=vec4(0.,0.,0.,a/25.*(uGlow>.5?0.:.45)*op*smoothstep(.02,.22,vUv.y));}`,{tx:{value:T.cut},op:{value:1}}),68,V.pres);V.cutS.position.set(.08,-.12,0);
 V.cut=plane(12.4,10.8,mat(`uniform sampler2D tx;uniform float db,rim;${LASER}void main(){vec4 q=texture2D(tx,vUv);float n=vn(vUv*vec2(90.,90.))*.6+hsh(floor(vUv*vec2(540.,540.)))*.4;float a=q.a*smoothstep(0.,.13,vUv.y-db+(n-.5)*.10);float l=dot(q.rgb,vec3(.3,.59,.11));vec2 e=(vUv-vec2(.5,.62))/vec2(.175,.27);float dep=sqrt(max(0.,1.-dot(e,e)))*.055+l*.018;vec3 s=las(vUv.y,dep);if(uGlow>.5){gl_FragColor=vec4(s*.7,a);return;}
  float o=texture2D(tx,vUv+vec2(.006,.004)).a*texture2D(tx,vUv+vec2(-.006,.004)).a;vec3 col=q.rgb*1.03+vec3(1.,.45,.2)*(1.-o)*.35*rim;gl_FragColor=vec4(col+s,a);}`,{tx:{value:T.cut},db:{value:0},rim:{value:1},sy:{value:0},son:{value:0}}),70,V.pres);
 // solid pictures the points settle into
 const RR=`float rbox(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}`;
 const pic=(t,w,hh,ord)=>plane(w,hh,mat(`uniform sampler2D tx;uniform vec4 r;uniform float op,ln;${RR}void main(){vec2 sz=vec2(${w.toFixed(2)},${hh.toFixed(2)}),p=(vUv-.5)*sz;float d=rbox(p,sz*.5,.10);float a=1.-smoothstep(-.01,.01,d);vec3 col=texture2D(tx,r.xy+vUv*r.zw).rgb;col*=1.-.10*ln*step(.5,fract(vUv.y*90.));float e=1.-smoothstep(.01,.03,-d);if(!gl_FrontFacing)col*=.42;col+=vec3(1.,.62,.38)*e*.55;gl_FragColor=vec4(uGlow>.5?vec3(1.,.5,.25)*e*.5+col*.10:col,a*op);}`,{tx:{value:t},r:{value:new THREE.Vector4(0,0,1,1)},op:{value:1},ln:{value:0}}),ord);
 V.photo=pic(T.still,6.4,4.0,34);V.card=pic(T.pan,8.4,5.2,55);V.play=pic(T.face,7.6,4.75,84);V.play.material.uniforms.ln.value=.6;
 V.drum=[];for(let k=0;k<12;k++){const o=pic(T.zoe,2.42,1.51,60);o.material.uniforms.r.value.set((k%4)/4,1-(Math.floor(k/4)+1)/4,.25,.25);o.material.uniforms.ln.value=.5;V.drum.push(o)}
 V.word=plane(10.8,9,mat(`uniform sampler2D tx;uniform float op;void main(){vec4 q=texture2D(tx,vUv);gl_FragColor=vec4(vec3(1.,.985,.965),q.a*op*(uGlow>.5?.08:1.));}`,{tx:{value:T.word},op:{value:0}}),58);
 const rt=()=>new THREE.WebGLRenderTarget(270,480,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});V.rt=[rt(),rt(),rt(),rt()];V.qs=new THREE.Scene();V.qc=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
 V.blur=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{t:{value:null},d:{value:new THREE.Vector2()}},vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,fragmentShader:`varying vec2 v;uniform sampler2D t;uniform vec2 d;void main(){vec3 s=vec3(0.);float w=0.;for(int i=-9;i<=9;i++){float g=exp(-float(i*i)/28.);s+=texture2D(t,v+d*float(i)).rgb*g;w+=g;}gl_FragColor=vec4(s/w,1.);}`});
 V.add=new THREE.ShaderMaterial({transparent:true,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcColorFactor,depthTest:false,depthWrite:false,uniforms:{t:{value:null},u:{value:null}},vertexShader:V.blur.vertexShader,fragmentShader:`varying vec2 v;uniform sampler2D t,u;void main(){gl_FragColor=vec4(texture2D(t,v).rgb*.45+texture2D(u,v).rgb*.60,1.);}`});
 V.q=new THREE.Mesh(new THREE.PlaneGeometry(2,2),V.blur);V.q.frustumCulled=false;V.qs.add(V.q);
}
export const LOOK={disp:'F6',body:'F',fg:'#ffffff',dim:'#ff8a4a',accent:'#ff6a2a',on:'#140a06',r:10,coverMax:780,countAt:.6,coverSize:210,lead:1.0,scrim:'#050507',credit:['500 30px F','rgba(255,255,255,.88)',1,72,152]};
export const SOUND={code:[['laser','k',-.87,.16],['grains','k',-.22,.12]],clock:[['sweep','a',0,.12],['grains','a',0,.12],['ticking','a',.5,.08,.56],['thunk','k',0,.14]],photo:[['grains','k',-.39,.10],['iris','k',-.08,.18]],frames:[['sweep','a',0,.12],['grains','a',.05,.12],['projector','a',.8,.05,1.4],['chime','k',0,.09]],question:[['bloom','a',0,.10]],hub:[['sweep','a',0,.12],['grains','a',.05,.12],['bloom','a',.4,.09],['chime','k',0,.10]],panel:[['grains','a',0,.11],['chime','k',0,.05]]};
const pass=(m,to)=>{V.q.material=m;R.setRenderTarget(to);if(to)R.clear();R.render(V.qs,V.qc)};
const set=(n,s)=>{const i=n=='A'?0:1;if(V.cur[i]===s)return;V.cur[i]=s;for(const[a,b]of[['p'+n,'p'],['c'+n,'q']]){const q=V.g.attributes[a];q.array.set(shapes[s][b]);q.needsUpdate=true}};
// what the swarm is, and when it changes: {t start, d length, s shape, q scene}. A new idea = one shape() in init + one line here
const SEQ=SCENES.flatMap(q=>{const a=q.n?q.a-.05:-1,L=(t,d,s,f=1)=>({t,d,s,q,f});
 if(q.kind=='code')return[L(a,q.n?.6:.1,'live',.9),L(Math.max(a+.3,q.k-.25),.62,'code'+q.n,.55)];
 if(q.kind=='clock')return[L(a,.84,'clock',1.15)];
 if(q.kind=='photo')return[...(q.k-a>.95||!q.n?[L(a,q.n?.5:.1,'live',.9)]:[]),L(q.k-.4,.42,'photo'+q.n,.35)];
 if(q.kind=='frames')return[L(a,.92,'drum',1),L(Math.max(a+1,q.k-.5),.50,'halo',.5)];
 if(q.kind=='question')return[L(a,q.n?.66:.1,'tunnel',.9)];
 if(q.kind=='hub')return[L(a,.72,'hub',1.1)];
 return[L(a,.55,'panel'+q.n,.6)]});
const GT=462,GB=1450,type=s=>s.replace(/\d+$/,''),EX={live:.78,code:.46,clock:.46,photo:.42,drum:.55,halo:.34,tunnel:1.5,hub:.27,panel:.42};
export async function draw(t){const i=fi(t),w=held(t),f=await full(i),m=await matte(i),s=sceneAt(t),sw=swap(t,.86),top=lerp(YB,YT,sw),up=s.split=='above',gy=lerp(GT,GB,swap(t,.8)),behind=smooth(Math.max(0,1-Math.abs(sw-.5)*2)*1.7);   // in a flip everything goes behind the speaker: nothing may cross the face
 const last=k=>SCENES.findLast(q=>q.kind==k&&t>=q.a-.05),who=SCENES.reduce((v,q)=>q.kind=='question'?v+(q.n?smooth(P(t,q.a-.05,.5)):1)-(q.last?0:smooth(P(t,q.b-.05,.6))):v,0),pcy=top+540,yc=y(pcy-who*36);
 const sK=last('code'),sP=last('photo'),sF=last('frames'),sQ=last('question'),sA=last('hub'),sC=last('clock'),sN=last('panel');
 if(V.sg!==seg(i)){V.sg=seg(i);T.plate.g.drawImage(await plate(i),0,0);T.plate.needsUpdate=true}
 {const g=T.cut.g;g.clearRect(0,0,1240,1080);g.imageSmoothingQuality='high';g.drawImage(m,620-680*S,0,1280*S,720*S);T.cut.needsUpdate=true}
 {const g=T.live.g,z=.62;g.clearRect(0,0,330,400);g.drawImage(m,165-680*z,150-300*z,1280*z,720*z);T.live.needsUpdate=true}
 if(sF&&t<sF.b+.4){T.face.g.drawImage(f,520-680*.95,325-335*.95,1280*.95,720*.95);T.face.needsUpdate=true;if(V.fm!==sF.n){V.fm=sF.n;const g=T.zoe.g,t0=Math.max(0,sF.a-.6);g.clearRect(0,0,2080,1300);for(let k=0;k<12;k++){const X=(k%4)*520,Y=Math.floor(k/4)*325;g.save();g.beginPath();g.rect(X,Y,520,325);g.clip();g.drawImage(await full(fi(t0+k*.24)),X+260-680*.475,Y+162-335*.475,1280*.475,720*.475);g.restore()}T.zoe.needsUpdate=true}}
 if(sP&&V.ph!==sP.n){V.ph=sP.n;T.still.g.drawImage(await full(fi(sP.k)),520-680*.95,325-335*.95,1280*.95,720*.95);T.still.needsUpdate=true}
 // camera drifts; while the clock is held only the camera moves: the frozen swarm turns in space
 cam.position.set(Math.sin(t*.7+.5)*2.2,Math.cos(t*.55)*1.2,dist);cam.lookAt(0,0,0);
 V.pres.position.set(0,yc,0);V.pres.scale.setScalar(1+.07*who);
 const s0=sK?Math.max(sK.a+.05,sK.k-.92):0,son=sK&&t>s0&&t<sK.k+.45?P(t,s0,.1)*(1-P(t,sK.k+.28,.15)):0,sq=smooth(P(t,s0+.05,sK?sK.k+.33-s0-.05:1)),lo=clamp((YB-top)/70);
 const db=lerp(0,.10,lo),ru=V.room.material.uniforms;ru.op.value=1-who;ru.dt.value=lerp(.02,.0,sw);ru.db.value=db-.13*(1-lo);ru.sy.value=lerp(1.02,-.05,sq);ru.son.value=son;
 const cu=V.cut.material.uniforms;cu.db.value=db-.16*(1-lo);cu.sy.value=lerp(1.02,-.05,sq);cu.son.value=son;V.cutS.material.uniforms.op.value=1-who*.5;
 const eu=V.edge.material.uniforms;eu.yc.value=yc+5.4-1.35;eu.w.value=w;eu.op.value=(1-who)*lerp(1,.35,sw);eu.src.value=.86;
 // swarm
 let n=Math.max(0,SEQ.findLastIndex(q=>t>=q.t));const b=SEQ[n],a=SEQ[Math.max(0,n-1)],k=n==0?1:P(t,b.t,b.d);set('A',a.s);set('B',b.s);const u=V.u;u.k.value=k;u.liveA.value=+(a.s=='live');u.liveB.value=+(b.s=='live');u.w.value=w;
 const fa=sF?sF.a-.05:0,flow1=sF?Math.pow(Math.max(0,t-(sF.k-1.4)),2.6)*2.6:0,spinD=w+flow1;
 const place=(q,C,Q)=>{const z=type(q.s),x=t-Math.max(0,q.t);C.set(0,y(gy),-4*behind);
  if(z=='live')Q.set(.02,.42*Math.sin(t*1.5-.55),0);else if(z=='code'){C.y=y(gy+8);Q.set(-.05,-.16+.12*Math.sin(t*1.3),0)}
  else if(z=='clock'){const e=q.q.run||t<q.q.k?0:smooth(P(t,q.q.k,1.5));Q.set(-.86+.42*e,.34-.95*e,0);return w*1.5}
  else if(z=='photo'){C.z+=.2;Q.set(0,.10*Math.sin(t*2),0)}else if(z=='panel'){C.y=y(gy+26);C.z+=.1;Q.set(0,.07*Math.sin(t*1.6),0)}
  else if(z=='drum'){if(q.q.split=='above'||q.q.n==0){C.z=-1.2;Q.set(PI/2-.13,0,-.05)}else{const e=smooth(P(t,fa+.88,.68));C.set(0,lerp(y(1800),y(GT),e),lerp(-1.2,-7.2,smooth(P(t,fa+.66,.32)))+6*smooth(P(t,fa+1.16,.5)));Q.set(PI/2-lerp(.30,.11,e),0,lerp(.10,-.05,e))}return spinD}
  else if(z=='halo'){C.z+=.3;Q.set(0,.05*Math.sin(t*2),0)}else if(z=='tunnel'){C.set(0,0,(Math.max(0,x)*3.2)%.92);Q.set(0,0,x*.10)}else{C.set(0,y(gy-10),.4-4*behind);Q.set(.10*Math.sin(t*1.1),.32*Math.sin(x*1.25-.6),0)}return 0};
 u.spA.value=place(a,u.ctrA.value,u.rotA.value);u.spB.value=place(b,u.ctrB.value,u.rotB.value);u.flow.value=b.f;
 const ph=sP?smooth(P(t,sP.k-.01,.16))*(sP.last?1:1-smooth(P(t,sP.b+.1,.28))):0,pn=sN?smooth(P(t,(sN.n?sN.a:-1)+.42,.2))*(sN.last?1:1-smooth(P(t,sN.b-.08,.24))):0;
 const ex=z=>EX[type(z)]*(type(z)=='photo'?1-.88*ph:type(z)=='panel'?1-.9*pn:1);u.exA.value=ex(a.s);u.exB.value=ex(b.s);u.size.value=type(b.s)=='tunnel'?3.0:b.s=='live'?1.7:2.2;u.scanOn.value=+(son>0);u.scan.value=lerp(y(gy-7)+3.6,y(gy-7)-3.6,sq);
 // solid pictures: the points land, then it is a picture
 V.photo.visible=ph>0;V.photo.material.uniforms.op.value=ph;V.photo.position.set(0,y(gy),.2-4*behind);V.photo.rotation.y=.10*Math.sin(t*2);V.photo.renderOrder=55;
 V.card.visible=pn>0;if(pn>0){panel(T.pan.g,1120,693,sN,t,LOOK);T.pan.needsUpdate=true;V.card.material.uniforms.op.value=pn;V.card.position.set(0,y(gy+26),.1-4*behind);V.card.rotation.y=.07*Math.sin(t*1.6)}
 // picture drum
 {const q=sF,on=q&&t<q.b,di=q?P(t,fa+.25,.7):0,e0=q?Math.max(fa+1,q.k-.5):0,dO=q?1-smooth(P(t,e0+.02,.36)):0;const C=new THREE.Vector3(),Q=new THREE.Vector3(),sp=on?place({s:'drum',t:fa,q},C,Q):0;const Mx=new THREE.Matrix4().makeRotationY(Q.y).multiply(new THREE.Matrix4().makeRotationX(Q.x)).multiply(new THREE.Matrix4().makeRotationZ(Q.z));
  V.drum.forEach((o,k)=>{const op=on?smooth(clamp(di*2.4-k*.11))*dO:0;o.visible=op>.01;if(!o.visible)return;const an=k/12*TAU,v=new THREE.Vector3(Math.cos(an+sp)*5,Math.sin(an+sp)*5,0).applyMatrix4(Mx).add(C);o.material.uniforms.op.value=op;o.position.copy(v);const ax=new THREE.Vector3(0,0,-1).transformDirection(Mx),nn=v.clone().sub(C).normalize(),tn=new THREE.Vector3().crossVectors(ax,nn);o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(tn,ax,nn));o.renderOrder=v.z<-1.05?56+(v.z+7)*.1:76+v.z*.1;o.scale.setScalar(lerp(1,.8,smooth(P(t,e0,.4))))});
  const pl=q?smooth(P(t,e0+.04,.42)):0,px=q&&!q.last?smooth(P(t,q.b-.06,.36)):0;V.play.visible=pl>0&&px<1;V.play.material.uniforms.op.value=pl*(1-px);V.play.position.set(0,y(gy),lerp(-2,.3,pl)-px*4);V.play.scale.setScalar(lerp(.55,1,pl));V.play.rotation.set(0,.05*Math.sin(t*2)+(1-pl)*.6,0);V.play.renderOrder=px>0?55:84}
 // question: type behind the speaker, the room becomes a tunnel
 {const q=sQ,on=q&&(q.last||t<q.b+.2);V.word.visible=!!on;if(on){const g=T.word.g,l=q.lines;g.clearRect(0,0,1080,900);g.letterSpacing='-7px';let z=198;for(const v of l){g.font=`500 ${z}px F`;z=Math.min(z,z*960/g.measureText(v.text).width)}z=Math.min(z,620/Math.max(1,l.length));g.font=`500 ${z}px F`;g.textAlign='center';g.fillStyle='#fff';l.forEach((v,j)=>{const e=q.n||j?out(P(t,v.t-.05,.34)):1;if(e<=0)return;g.save();g.globalAlpha=e;g.filter=e<1?`blur(${(1-e)*22}px)`:'none';g.fillText(v.text,540,62+z*.85+j*z*1.12+(1-e)*36);g.restore()});T.word.needsUpdate=true;V.word.position.set(0,y(236+450),-1.02);V.word.scale.setScalar((dist+1.02)/dist);V.word.material.uniforms.op.value=q.last?1:1-P(t,q.b-.1,.18)}}
 const bu=V.bg.material.uniforms;bu.a.value.set(540,pcy);bu.b.value.set(540,gy);bu.hot.value=.9+(sA&&t>sA.a+.2?.35*Math.exp(-Math.max(0,t-sA.a-.6)*2):0);
 U.glow.value=1;R.setRenderTarget(V.rt[0]);R.setClearColor(0,1);R.clear();R.render(sc,cam);U.glow.value=0;const B=V.blur.uniforms;
 B.t.value=V.rt[0].texture;B.d.value.set(1/540,0);pass(V.blur,V.rt[1]);B.t.value=V.rt[1].texture;B.d.value.set(0,1/960);pass(V.blur,V.rt[2]);B.t.value=V.rt[2].texture;B.d.value.set(2.4/270,0);pass(V.blur,V.rt[1]);B.t.value=V.rt[1].texture;B.d.value.set(0,2.4/480);pass(V.blur,V.rt[3]);
 R.setRenderTarget(null);R.clear();R.render(sc,cam);V.add.uniforms.t.value=V.rt[2].texture;V.add.uniforms.u.value=V.rt[3].texture;pass(V.add,null);
 c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.filter='none';c.drawImage(R.domElement,0,0,W,H);
 if(sP&&t>=sP.k&&t<sP.k+.19){c.fillStyle=`rgba(255,236,222,${.40*(1-P(t,sP.k,.19))})`;c.fillRect(0,0,W,H)}
 // type
 const txt=(v,x,yy,fnt,col,al='center',ls='0px')=>{c.font=fnt;c.textAlign=al;c.textBaseline='alphabetic';c.letterSpacing=ls;c.fillStyle=col;c.fillText(v,x,yy);c.letterSpacing='0px'};
 if(sC){const tk=P(t,sC.a+.5,.3)*(sC.last?1:1-P(t,sC.b-.25,.2));if(tk>0){c.globalAlpha=tk;c.shadowColor='rgba(0,0,0,.8)';c.shadowBlur=30;txt(w.toFixed(2)+' s',540,gy+26,'500 76px GMono','#fff','center','-4px');if(sC.label)txt(sC.label,540,gy+78,'500 36px F','#fff');c.shadowBlur=0;c.shadowColor='transparent';c.globalAlpha=1}}
 if(sA&&(sA.last||t<sA.b)){const v=new THREE.Vector3(),Q=new THREE.Vector3(),C=new THREE.Vector3();place({s:'hub',t:sA.a-.05,q:sA},C,Q);const M=new THREE.Matrix4().makeRotationY(Q.y).multiply(new THREE.Matrix4().makeRotationX(Q.x));sA.tools.slice(0,4).forEach((q,k)=>{const p=out(P(t,sA.a+.6+k*.16,.35));if(p<=0)return;v.set(...SAT[k]).applyMatrix4(M).add(C).project(cam);c.globalAlpha=p;c.shadowColor='rgba(0,0,0,.9)';c.shadowBlur=18;const z=36;c.font=`500 ${z}px F`;const hw=c.measureText(q.text).width/2;txt(q.text,clamp((v.x*.5+.5)*W,60+hw,W-60-hw),Math.min(H-316,(.5-v.y*.5)*H+78),`500 ${z}px F`,'#fff');c.shadowColor='transparent';c.shadowBlur=0;c.globalAlpha=1})}
 captions(t,s,up?top+1148:top+1,z=>`500 ${z}px F`,96,-.02,138,34,.75);credit(c,LOOK);
}

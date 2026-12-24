// orbit: dark glass and cool light; one ribbon runs behind the head and in front of the chest and becomes each idea; the split can invert.
import * as THREE from 'three';
import {W,H,SCENES,sceneAt,swap,held,seg,plate,CODE,codeText,panel,loadPanels,captionsBig,credit,clamp,P,lerp,out,inn,io,smooth,rng,h,fi,full,matte,small,font,rr} from './common.js';
THREE.ColorManagement.enabled=false;
const BLUE=[.42,.72,1.0],INK='#0c0c0e';let c,R,sc,cam,dist,V={},T={},U={glow:{value:0}},SY={value:0};
const y=px=>(960-px)/100, WT=[1010,170],WHt=874;               // window top: below / above
const PI=Math.PI,TAU=PI*2;
const tex=(w,hh,f)=>{const k=document.createElement('canvas');k.width=w;k.height=hh;const g=k.getContext('2d');f&&f(g);const t=new THREE.CanvasTexture(k);t.colorSpace=THREE.NoColorSpace;t.generateMipmaps=false;t.minFilter=THREE.LinearFilter;t.g=g;t.w=w;t.h=hh;return t};
const NOISE=`float hsh(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}`;
const mat=(frag,uni={},o={})=>new THREE.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,side:THREE.DoubleSide,uniforms:{uGlow:U.glow,...uni},vertexShader:o.vert||`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`uniform float uGlow;varying vec2 vUv;${NOISE}\n${frag}`,...(o.m||{})});
const plane=(w,hh,m,ord,p=sc)=>{const o=new THREE.Mesh(new THREE.PlaneGeometry(w,hh),m);o.renderOrder=ord;o.frustumCulled=false;p.add(o);return o};
// ---------- the ribbon: one strip of light that becomes everything
const NS=360;
function ribbon(mode,texture,aspect){
 const g=new THREE.BufferGeometry(),n=(NS+1)*2;const pos=new Float32Array(n*3),a=new Float32Array(n*4);
 g.setAttribute('position',new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage));g.setAttribute('a',new THREE.BufferAttribute(a,4).setUsage(THREE.DynamicDrawUsage));
 const u={tx:{value:texture},op:{value:1},sc:{value:0},prog:{value:0},sh:{value:0},asp:{value:aspect},hot:{value:0}};
 const vert=`attribute vec4 a;uniform float sh;varying vec4 vA;varying vec2 vUv;void main(){vA=a;vUv=a.xy;vec3 p=position;p.y-=sh*.30;p.x+=sh*.06;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`;
 const frag=`uniform sampler2D tx;uniform float op,sc,prog,sh,asp,hot;varying vec4 vA;
 void main(){float v=vA.y,arc=vA.x,fr=vA.z,lit=vA.w;float fw=max(fwidth(v),.0005);
 if(sh>.5){float e=smoothstep(0.,.5,v)*smoothstep(1.,.5,v);gl_FragColor=vec4(0.,0.,0.,(uGlow>.5?0.:.55)*e*op);return;}
 float aa=smoothstep(0.,fw*1.5,v)*smoothstep(0.,fw*1.5,1.-v);float ln=(1.-smoothstep(fw*1.2,fw*2.6,v))+(1.-smoothstep(fw*1.2,fw*2.6,1.-v));
 vec3 base=mix(vec3(.030,.032,.040),vec3(.085,.092,.112),smoothstep(0.,1.,v)*lit);vec3 em=vec3(0.);float al=.86;
 #if MODE==0
  vec4 q=texture2D(tx,vec2(fract(arc/asp-sc),v));em=q.rgb*q.a;
 #elif MODE==1
  al=.0;float i=floor(fr*60.),x=abs(fract(fr*60.)-.5);bool mj=mod(i,5.)<.5;float L=mj?.96:.62;float fx=fwidth(fr*60.);float b=(1.-smoothstep(mj?.13:.075,(mj?.13:.075)+fx*1.4,x))*step(1.-L,v)*aa;
  float on=smoothstep(i-.5,i+.5,prog*60.);float head=exp(-max(0.,prog*60.-i)*.16)*on;vec3 k=mix(vec3(.34,.35,.38),mix(vec3(.62,.80,1.),vec3(1.),hot),on*.55+head*.45);em=k*b*(on*.8+.55);al=b;ln=0.;base=vec3(0.);
 #else
  float cell=arc/1.32-sc;float ix=mod(floor(cell),10.);vec2 p=vec2(fract(cell),v);vec2 d=abs(p-.5)-vec2(.465,.405);float in_=1.-smoothstep(0.,.02,max(d.x,d.y));
  vec3 im=texture2D(tx,vec2((ix+clamp((p.x-.035)/.93,0.,1.))/10.,clamp((v-.095)/.81,0.,1.))).rgb;base=mix(base*1.2,im*(.55+.5*lit),in_);if(uGlow>.5)base=vec3(0.);
 #endif
 float edge=clamp(ln,0.,1.)*(.35+.65*lit);vec3 ec=mix(vec3(.55,.60,.70),vec3(.80,.90,1.),lit);
 em*=(.40+.75*lit);
 if(uGlow>.5){gl_FragColor=vec4((em*1.0+ec*edge*.55)*op,max(al,edge)*aa*op);return;}
 vec3 col=base+em+ec*edge*.8;gl_FragColor=vec4(col,max(al,edge*.9)*aa*op);}`;
 const mk=(sh)=>{const m=new THREE.ShaderMaterial({defines:{MODE:mode},transparent:true,depthTest:false,depthWrite:false,side:THREE.DoubleSide,uniforms:{uGlow:U.glow,...u,sh:{value:sh}},vertexShader:vert,fragmentShader:`uniform float uGlow;varying vec2 vUv;\n${frag}`});return m};
 const parts=[0,1,2].map(k=>{const q=new THREE.BufferGeometry();q.setAttribute('position',g.attributes.position);q.setAttribute('a',g.attributes.a);q.setIndex(new THREE.BufferAttribute(new Uint32Array(NS*6),1).setUsage(THREE.DynamicDrawUsage));
  const o=new THREE.Mesh(q,mk(0));o.frustumCulled=false;o.renderOrder=[30,60,80][k];sc.add(o);let s=null;if(k==2&&mode!=1){s=new THREE.Mesh(q,mk(1));s.frustumCulled=false;s.renderOrder=78;sc.add(s)}return{o,s,q}});
 return{u,parts,update(fn,op,r0=0,r1=1,z0=-1,z1=.0){const vis=op>.004&&r1>r0+.001;parts.forEach(p=>{p.o.visible=vis;if(p.s)p.s.visible=vis});if(!vis)return;u.op.value=op;
  let arc=0,L=null;const zs=[];for(let i=0;i<=NS;i++){const uu=lerp(r0,r1,i/NS),q=fn(uu);const hh=Math.hypot(q[3],q[4],q[5])*2;if(L)arc+=Math.hypot(q[0]-L[0],q[1]-L[1],q[2]-L[2])/Math.max(.05,(hh+L[6])/2);L=[...q,hh];
   for(let s=0;s<2;s++){const j=i*2+s,k=s?1:-1;pos[j*3]=q[0]+q[3]*k;pos[j*3+1]=q[1]+q[4]*k;pos[j*3+2]=q[2]+q[5]*k;a[j*4]=arc;a[j*4+1]=s;a[j*4+2]=uu;a[j*4+3]=q[6]??1}zs.push(q[2])}
  const off=parts[0].q;const B=[[],[],[]];for(let i=0;i<NS;i++){const z=(zs[i]+zs[i+1])/2;B[z<z0?0:z<z1?1:2].push([z,i])}
  B.forEach((l,k)=>{l.sort((p,q)=>p[0]-q[0]);const ix=parts[k].q.index;let n=0;for(const[,i]of l){const b=i*2;ix.array.set([b,b+1,b+2,b+1,b+3,b+2],n);n+=6}ix.needsUpdate=true;parts[k].q.setDrawRange(0,n)});
  g.attributes.position.needsUpdate=true;g.attributes.a.needsUpdate=true}}
}
const RR=`float rbox(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}`;
// glass card: picture A turning into picture B along a sweep, thin lit rim
const cardM=(ta,tb,sz)=>mat(`uniform sampler2D ta,tb;uniform vec4 ra,rb;uniform float op,sw,rim;uniform vec2 sz;${RR}
 void main(){vec2 p=(vUv-.5)*sz;float d=rbox(p,sz*.5,.24);float aa=1.-smoothstep(-.012,.012,d);if(aa<.002)discard;float k=smoothstep(-.02,.02,sw*(1.5)-.25-(vUv.x*.8+vUv.y*.2));
 vec3 A=texture2D(ta,ra.xy+vUv*ra.zw).rgb,B=texture2D(tb,rb.xy+vUv*rb.zw).rgb;vec3 col=mix(A,B,k);float s=exp(-abs(sw*1.5-.25-(vUv.x*.8+vUv.y*.2))*26.)*step(.001,sw)*step(sw,.999);
 float e=1.-smoothstep(.012,.035,-d);vec3 rc=mix(vec3(.45,.5,.6),vec3(.92,.96,1.),vUv.y)*rim;col+=rc*e*.8+vec3(.55,.8,1.)*s*.9;col+=.05*smoothstep(.2,1.,vUv.y+vUv.x*.35-.35);
 if(uGlow>.5){gl_FragColor=vec4(vec3(.5,.78,1.)*s*1.2+rc*e*.35+B*k*.35,aa*op);return;}gl_FragColor=vec4(col,aa*op);}`,{ta:{value:ta},tb:{value:tb},ra:{value:new THREE.Vector4(0,0,1,1)},rb:{value:new THREE.Vector4(0,0,1,1)},op:{value:1},sw:{value:0},rim:{value:1},sz:{value:new THREE.Vector2(...sz)}});
// the running text on the ribbon: "ring" in the story, else the film's code lines, else what is said
const RING=(()=>{const l=SCENES.flatMap(s=>s.code||[]);return window.STORY.ring||(l.length?l.map(q=>q.trim()):window.WORDS.map(w=>w[0]).join(' ').split(/(?<=[.?!]) /))})();
const COL=['#ffffff','#cfe2f7','#7d8aa0','#8ec5ff'];
function codeTex(s){const g=T.code.g,l=CODE(s.code);for(let i=0;i<9;i++){const X=(i%3)*360,Y=Math.floor(i/3)*320;g.save();g.beginPath();g.rect(X,Y,360,320);g.clip();const q=g.createLinearGradient(X,Y,X,Y+320);q.addColorStop(0,'#1b212c');q.addColorStop(1,'#0d1016');g.fillStyle=q;g.fillRect(X,Y,360,320);let z=26;g.font=`500 ${z}px GMono`;z=Math.min(z,z*312/Math.max(...l.map(v=>g.measureText(v).width)),280/l.length/1.5);g.font=`500 ${z}px GMono`;g.textBaseline='middle';l.forEach((v,k)=>codeText(g,v,X+24,Y+160+(k-(l.length-1)/2)*z*1.7,COL,X+350));g.restore()}T.code.needsUpdate=true}
export async function init(cv){c=cv.getContext('2d');await Promise.all([['G','geist-sans-latin-600-normal'],['G5','geist-sans-latin-500-normal'],['GMono','geist-mono-latin-500-normal']].map(([a,b])=>font(a,b)));await loadPanels();
 const k=document.createElement('canvas');R=new THREE.WebGLRenderer({canvas:k,antialias:true,preserveDrawingBuffer:true});R.outputColorSpace=THREE.LinearSRGBColorSpace;R.setPixelRatio(1.25);R.setSize(W,H,false);R.autoClear=false;
 sc=new THREE.Scene();const fov=30;dist=9.6/Math.tan(fov/2*PI/180);cam=new THREE.PerspectiveCamera(fov,W/H,.5,200);
 T.plate=tex(1280,720);T.pan=tex(1160,800);
 T.amb=tex(6,4);T.cut=tex(1080,1000);T.live=tex(960,600);T.still=tex(960,600);T.deck=tex(1080,960);
 T.code=tex(1080,960);
 T.line=tex(4096,128,g=>{g.font='500 58px GMono';g.textBaseline='middle';let X=30,i=0;while(i<400){const l=RING[i%RING.length],w=g.measureText(l).width;if(X+w>4060)break;X=codeText(g,l,X,66,COL)+130;i++}});
 T.film=tex(2400,192);T.word=tex(1080,760);
 // background: the room's own light, very soft, plus one cool light that follows the graphics
 V.bg=plane(60,60,mat(`uniform sampler2D amb;uniform vec2 a,b;uniform float cool;void main(){vec2 p=vec2(gl_FragCoord.x/1350.,1.-gl_FragCoord.y/2400.);vec2 q=p*vec2(1080.,1920.);
  if(uGlow>.5){gl_FragColor=vec4(0.,0.,0.,1.);return;}vec3 w=texture2D(amb,vec2(p.x,clamp(1.-(q.y-a.y+437.)/874.,.05,.95))).rgb;float d=length((q-a)*vec2(.9,1.))/1000.;float e=length(q-b)/900.;
  vec3 col=vec3(.030,.030,.036)+w*w*.30*exp(-d*d*2.6)+vec3(.10,.20,.36)*exp(-e*e*3.2)*cool;col+=(hsh(gl_FragCoord.xy)-.5)*.012;gl_FragColor=vec4(col,1.);}`,{amb:{value:T.amb},a:{value:new THREE.Vector2()},b:{value:new THREE.Vector2()},cool:{value:1}}),0);V.bg.position.z=-14;
 // dust
 {const n=170,g=new THREE.BufferGeometry(),p=new Float32Array(n*3),r=rng(5);for(let i=0;i<n;i++){p[i*3]=(r()-.5)*17;p[i*3+1]=(r()-.5)*24;p[i*3+2]=-12+r()*9}g.setAttribute('position',new THREE.BufferAttribute(p,3));
  V.dust=new THREE.Points(g,new THREE.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,uniforms:{uGlow:U.glow,w:{value:0}},vertexShader:`uniform float w;varying float o;void main(){vec3 p=position;p.y+=mod(w*.35+p.x*3.1,3.)-1.5;p.x+=sin(w*.5+p.y)*.2;vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=2.+5.*fract(p.z*7.3);o=.10+.35*fract(p.z*3.7);}`,fragmentShader:`uniform float uGlow;varying float o;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(.75,.86,1.,o*smoothstep(.5,.1,d)*(1.-uGlow));}`}));V.dust.renderOrder=5;V.dust.frustumCulled=false;sc.add(V.dust)}
 // presenter = clean room plate + cut-out, with a gap between them
 V.pres=new THREE.Group();sc.add(V.pres);
 V.room=plane(10.08,8.74,mat(`uniform sampler2D tx;uniform vec4 r;uniform float op;${RR}void main(){vec2 sz=vec2(10.08,8.74),p=(vUv-.5)*sz;float d=rbox(p,sz*.5,.56);float aa=1.-smoothstep(-.008,.008,d);vec3 col=texture2D(tx,r.xy+vUv*r.zw).rgb;float vg=smoothstep(1.25,.25,length((vUv-vec2(.5,.45))*vec2(1.,.95)));col*=mix(.62,1.,vg)*.94*smoothstep(0.,.045,vUv.y);float e=1.-smoothstep(.012,.032,-d);col+=vec3(.9,.95,1.)*e*(.10+.58*vUv.y);if(uGlow>.5)col=vec3(0.);gl_FragColor=vec4(col,aa*op);}`,{tx:{value:T.plate},r:{value:new THREE.Vector4()},op:{value:1}}),50,V.pres);V.room.position.z=-1;V.room.scale.setScalar((dist+1)/dist);
 V.halo=plane(13,11.6,mat(`uniform float op;${RR}void main(){vec2 p=(vUv-.5)*vec2(13.,11.6);float d=rbox(p,vec2(5.04,4.37),.56);gl_FragColor=vec4(0.,0.,0.,.62*exp(-max(d,0.)*2.4)*op);}`,{op:{value:1}}),49,V.pres);V.halo.position.set(0,-.18,-1.05);
 V.cutS=plane(10.8,10,mat(`uniform sampler2D tx;void main(){float a=0.;for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++)a+=texture2D(tx,vUv+vec2(float(i),float(j))*.012).a;gl_FragColor=vec4(0.,0.,0.,a/25.*(uGlow>.5?0.:.34));}`,{tx:{value:T.cut}}),69,V.pres);V.cutS.position.set(.10,.63-.14,0);
 V.cut=plane(10.8,10,mat(`uniform sampler2D tx;void main(){vec4 q=texture2D(tx,vUv);if(uGlow>.5)q.rgb=vec3(0.);gl_FragColor=vec4(q.rgb,q.a);}`,{tx:{value:T.cut}},{m:{premultipliedAlpha:false}}),70,V.pres);
 // graphics
 V.A=ribbon(0,T.line,32);V.B=ribbon(1,T.line,1);V.C=ribbon(2,T.film,1);
 V.deck=[];for(let i=0;i<9;i++){const m=cardM(T.deck,T.code,[4.1,3.64]);const X=(i%3)/3,Y=1-(Math.floor(i/3)+1)/3;m.uniforms.ra.value.set(X,Y,1/3,1/3);m.uniforms.rb.value.set(X,Y,1/3,1/3);const o=plane(4.1,3.64,m,20-i);V.deck.push(o)}
 V.shot=plane(5.2,3.25,cardM(T.still,T.still,[5.2,3.25]),34);V.play=plane(8.7,5.44,cardM(T.live,T.live,[8.7,5.44]),36);
 V.card=plane(8.7,6,cardM(T.pan,T.pan,[8.7,6]),34);V.hand=plane(.075,.62,mat(`uniform float op;void main(){float x=abs(vUv.x-.5)*2.;gl_FragColor=vec4(mix(vec3(.62,.82,1.),vec3(1.),vUv.y),(1.-smoothstep(.55,1.,x))*smoothstep(0.,.65,vUv.y)*op);}`,{op:{value:1}}),32);V.hand.geometry.translate(0,1.72,0);
 V.pulse=plane(9,9,mat(`uniform float k;void main(){float d=length(vUv-.5)*9.;float r=2.1+k*2.6;float a=exp(-abs(d-r)*mix(16.,5.,k))*(1.-k);gl_FragColor=vec4(.72,.88,1.,a*.9);}`,{k:{value:1}}),31);
 V.iris=plane(4.5,4.5,mat(`uniform sampler2D tx;uniform float ap,op,sp;void main(){vec2 p=(vUv-.5)*2.;float r=length(p);if(r>1.)discard;float n=8.;float best=-1.;float id=0.;for(float i=0.;i<8.;i++){float a=i/n*6.28318+sp;float d=dot(p,vec2(cos(a),sin(a)));if(d>best){best=d;id=i;}}
  float a=id/n*6.28318+sp;vec2 tn=vec2(-sin(a),cos(a));float t=dot(p,tn);float hole=1.-smoothstep(ap-.008,ap+.008,best);float sh=.10+.13*smoothstep(-.6,.6,t)+.05*sin(id*2.4+1.);vec3 bl=vec3(sh*.86,sh*.92,sh*1.08)+vec3(.55,.68,.85)*exp(-abs(best-ap)*70.)*.8+vec3(.4,.5,.62)*exp(-abs(abs(t)-best*tan(.3927))*120.)*.22;
  vec3 im=texture2D(tx,vec2(.5)+p*vec2(.31,.5)).rgb*1.02;im+=vec3(.5,.75,1.)*pow(max(0.,1.-length(p-vec2(-.35,.42))*2.3),2.)*.35;float rim=smoothstep(.965,.985,r);vec3 col=mix(bl,im,hole);col=mix(col,vec3(.75,.85,1.),rim*.8);float aa=1.-smoothstep(.988,1.,r);
  if(uGlow>.5){gl_FragColor=vec4(vec3(.5,.7,1.)*(rim*.5+(1.-hole)*exp(-abs(best-ap)*50.)*.5),aa*op);return;}gl_FragColor=vec4(col,aa*op);}`,{tx:{value:T.live},ap:{value:1},op:{value:1},sp:{value:0}}),33);
 V.word=plane(10.8,7.6,mat(`uniform sampler2D tx;uniform float op;void main(){vec4 q=texture2D(tx,vUv);gl_FragColor=vec4(vec3(1.),q.a*op*(uGlow>.5?.10:1.));}`,{tx:{value:T.word},op:{value:0}}),48);
 // hub core
 V.core=plane(7.5,7.5,mat(`uniform float w,k;${`float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);float a=hsh(i.xy+i.z*17.3),b=hsh(i.xy+vec2(1.,0.)+i.z*17.3),c=hsh(i.xy+vec2(0.,1.)+i.z*17.3),d=hsh(i.xy+vec2(1.,1.)+i.z*17.3);float e=hsh(i.xy+(i.z+1.)*17.3),f1=hsh(i.xy+vec2(1.,0.)+(i.z+1.)*17.3),g=hsh(i.xy+vec2(0.,1.)+(i.z+1.)*17.3),h1=hsh(i.xy+vec2(1.,1.)+(i.z+1.)*17.3);return mix(mix(mix(a,b,f.x),mix(c,d,f.x),f.y),mix(mix(e,f1,f.x),mix(g,h1,f.x),f.y),f.z);}`}
  void main(){vec2 p=(vUv-.5)*7.5;float R=1.28*k;float r=length(p);float o=exp(-max(r-R,0.)*2.3)*.30*k;vec3 col=vec3(.35,.62,1.)*o;float al=o;if(r<R){float z=sqrt(R*R-r*r);vec3 q=vec3(p,z)/R;float cs=cos(w*.9),sn=sin(w*.9);q.xz=mat2(cs,-sn,sn,cs)*q.xz;float a=n3(q*2.1+w*.5),b=n3(q*4.3-w*.7+a*2.);float f=pow(1.-z/R,2.2);float fl=smoothstep(.42,.75,a*.6+b*.5);
   vec3 inn=mix(vec3(.05,.11,.24),vec3(.32,.62,1.),fl);inn=mix(inn,vec3(1.),smoothstep(.70,.95,a*.55+b*.6)*.8);inn+=vec3(.75,.88,1.)*f*.95;inn+=vec3(1.)*pow(max(0.,dot(normalize(vec3(p,z)),normalize(vec3(-.5,.65,.6)))),26.)*.7;float aa=smoothstep(R,R-.03,r);col=mix(col,inn,aa);al=max(al,aa);}
   gl_FragColor=vec4(uGlow>.5?col*.75:col,al);}`,{w:{value:0},k:{value:0}}),40);
 // glow chain
 const rt=()=>new THREE.WebGLRenderTarget(270,480,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});V.rt=[rt(),rt(),rt()];
 V.qs=new THREE.Scene();V.qc=new THREE.OrthographicCamera(-1,1,1,-1,0,1);V.blur=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{t:{value:null},d:{value:new THREE.Vector2()}},vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,fragmentShader:`varying vec2 v;uniform sampler2D t;uniform vec2 d;void main(){vec3 s=vec3(0.);float w=0.;for(int i=-9;i<=9;i++){float g=exp(-float(i*i)/28.);s+=texture2D(t,v+d*float(i)).rgb*g;w+=g;}gl_FragColor=vec4(s/w,1.);}`});
 V.add=new THREE.ShaderMaterial({transparent:true,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcColorFactor,depthTest:false,depthWrite:false,uniforms:{t:{value:null},u:{value:null},g:{value:.9}},vertexShader:V.blur.vertexShader,fragmentShader:`varying vec2 v;uniform sampler2D t,u;uniform float g;void main(){gl_FragColor=vec4((texture2D(t,v).rgb*.55+texture2D(u,v).rgb*.75)*g,1.);}`});
 V.q=new THREE.Mesh(new THREE.PlaneGeometry(2,2),V.blur);V.q.frustumCulled=false;V.qs.add(V.q);V.rt.push(rt());
}
const pass=(m,to)=>{V.q.material=m;R.setRenderTarget(to);if(to)R.clear();R.render(V.qs,V.qc)};
// ---------- paths. each returns x,y,z, half-width vector, light
const mix=(f,g,k)=>k<=0?f:k>=1?g:u=>{const a=f(u),b=g(u);return a.map((x,i)=>lerp(x,b[i],k))};
const halo=(cy,o)=>u=>{const a=u*TAU+(o.ph||0),s=Math.sin(a),q=Math.cos(a);const rx=o.rx,ry=o.ry;const X=q*rx,Y=s*ry,cr=Math.cos(o.rot||0),sr=Math.sin(o.rot||0);const z=s>0?-.55*Math.min(1,s*3):1.6*Math.min(1,-s*2);
 return[X*cr-Y*sr,cy+X*sr+Y*cr,z+(o.dz||0),0,o.w*(1-.22*s),0,s>0?.62-.25*s:.75+.25*-s]};
const dial=(cx,cy,r,w,z)=>u=>{const a=u*TAU,s=Math.sin(a),q=Math.cos(a);return[cx+s*r,cy+q*r,z,s*w,q*w,0,1]};
const gyro=(cy,r,w,rx,ry,sp)=>u=>{const a=u*TAU+sp;let X=Math.cos(a)*r,Y=0,Z=Math.sin(a)*r;const n=[0,w,0];const rot=(x,yy,z)=>{let y1=yy*Math.cos(rx)-z*Math.sin(rx),z1=yy*Math.sin(rx)+z*Math.cos(rx);const x2=x*Math.cos(ry)-y1*Math.sin(ry),y2=x*Math.sin(ry)+y1*Math.cos(ry);return[x2,y2,z1]};const p=rot(X,Y,Z),q=rot(...n);return[p[0],cy+p[1],p[2]+.0,q[0],q[1],q[2],.55+.45*clamp(p[2]/r*.5+.5)]};
const helix=(win,gy,above)=>u=>{const a=lerp(-165,335,u)*PI/180,s=Math.sin(a),q=Math.cos(a),up=smooth(clamp((u-.30)/.42)),chest=y(win+735),head=y(win+70),top=y(gy+5);
 if(above){const e=lerp(15,335,u)*PI/180,S=Math.sin(e),Q=Math.cos(e),g=smooth(clamp((u-.46)/.26));return[Q*5.1,lerp(y(win+190),top,g)+Q*.3,S>0?-.55*Math.min(1,S*2.6):1.8*Math.min(1,-S*2),0,lerp(.5,1.42,g),0,S>0?.55:.75-.25*S]}
 const yy=u<.51?lerp(chest,head,smooth(clamp((u-.13)/.36))):lerp(head,top,smooth(clamp((u-.51)/.30)));const z=s>0?-.55*Math.min(1,s*2.6):lerp(1.4,2.2,up)*Math.min(1,-s*2);const hw=lerp(.50,1.42,up);
 return[q*lerp(5.0,5.3,up)+1.3*smooth(clamp((u-.84)/.16)),yy+q*.35*up,z,0,hw,0,s>0?.55:.75-.25*s]};
const captions=(...a)=>captionsBig(c,...a);
export const LOOK={disp:'G',body:'G5',fg:'#ffffff',dim:'#8ec5ff',accent:'#8ec5ff',on:'#0a1220',r:18,coverSize:210,coverMax:780,lead:1.0,scrim:'#06070a',credit:['500 29px G5','rgba(255,255,255,.88)',1,72,150]};
export const SOUND={code:[['chime','k',0,.10]],clock:[['sweep','a',0,.13],['ticking','a',.4,.09,.6],['thunk','k',0,.14]],photo:[['iris','a',.05,.07],['iris','k',-.08,.20]],frames:[['sweep','a',0,.13],['projector','a',.45,.045,1.5],['chime','k',0,.10]],question:[['sweep','a',0,.08]],hub:[['sweep','a',0,.12],['chime','k',0,.12]],panel:[['sweep','a',0,.09],['chime','k',0,.06]]};
// ribbons: which path each strip of light follows in each scene (A = running code, B = 60 ticks, C = film)
const pcyOf=win=>y(win+385);
function pathOf(r,s,t,w,win,gy){if(!s)return null;const spin=w*1.1,hal=(ry,rot,wd,rx=5.6)=>halo(y(win+330)+.45,{rx,ry,rot,w:wd,dz:0}),ring=()=>halo(pcyOf(win),{rx:5.75,ry:3.25,rot:.20+Math.sin(w*.7)*.05,w:.40,dz:0}),cy=y(gy);
 if(s.kind=='question')return r=='A'?hal(2.7,.26+Math.sin(spin)*.06,.30):r=='B'?hal(3.35,-.12+Math.cos(spin)*.05,.26,5.3):hal(2.95,-.34+Math.sin(spin+1)*.05,.42,5.45);
 if(s.kind=='hub')return r=='A'?gyro(cy,3.0,.27,.62,.34+Math.sin(w)*.12,spin):r=='B'?gyro(cy,2.35,.19,-.8,-.5+Math.cos(w*.8)*.12,-spin*1.2):gyro(cy,3.75,.38,.20,-.16+Math.sin(w*.6)*.1,spin*.8);
 if(s.kind=='clock')return r=='C'?null:r=='A'?dial(0,cy,2.0,.24,lerp(-2.5,.5,P(t,s.a+.4,.4))):dial(0,cy,2.12,.21,-2.4+2.9*P(t,s.a+.4,.4));
 return(s.kind=='code'||s.kind=='panel')&&r=='A'?ring():null}
function runRibbon(r,R0,s,p,t,w,win,gy,mv){const d={A:0,B:.2,C:.43}[r]*(s.kind=='question'),a=s.a+d,fb=pathOf(r,s,t,w,win,gy);let fa=pathOf(r,p,t,w,win,gy);if(r=='A'&&p?.kind=='clock')fa=null;if(!fa&&r=='B'&&s.kind=='clock')fa=pathOf('A',p,t,w,win,gy);
 const k=s.n?smooth(P(t,a-.08,.78)):1,orb=s.kind=='hub'?(s.n?smooth(P(t,s.a,.66)):1):p?.kind=='hub'?1-k:0,z0=orb>.72?0:-1+mv*1.6*(orb==0),clk=s.kind=='clock'?k:p?.kind=='clock'?1-k:0,z1=orb>.72?0:.05+mv*1.6*(orb==0)+2.6*clamp(Math.max(orb,clk)*14); // on its way to or from the dial the strip passes behind the speaker, never over the face
 if(fb){let op=1;if(s.kind=='clock')op=r=='A'?1-P(t,s.a+.25,.42):P(t,s.a+.2,.35);R0.update(fa?mix(fa,fb,k):fb,fa?op:op*Math.min(1,k*2.2),0,fa?1:Math.max(.001,smooth(P(t,a-.05,.78))),z0,z1)}
 else R0.update(fa||(()=>[0,0,0,0,0,0,0]),fa?1-P(t,s.a-.05,(s.split=='above')!=(p.split=='above')?.09:.35):0,0,1,z0,z1)}
export async function draw(t){
 const i=fi(t),w=held(t),f=await full(i),m=await matte(i),s=sceneAt(t),p=SCENES[s.n-1],sw=swap(t),win=lerp(WT[0],WT[1],sw),mid=Math.max(0,1-Math.abs(sw-.5)*2),mv=smooth(mid),gy=lerp(500,1412,swap(t,.78)),up=s.split=='above';
 const last=k=>SCENES.findLast(q=>q.kind==k&&t>=q.a-.05),inn1=q=>q.n?q.a:-9;
 const who=SCENES.reduce((v,q)=>q.kind=='question'?v+(q.n?smooth(P(t,q.a-.05,.5)):1)-(q.last?0:smooth(P(t,q.b-.05,.55))):v,0),ps=1+.06*mv+.10*who;
 // textures
 if(V.sg!==seg(i)){V.sg=seg(i);T.plate.g.drawImage(await plate(i),0,0);T.plate.needsUpdate=true}
 T.amb.g.drawImage(f,0,0,6,4);T.amb.needsUpdate=true;
 {const g=T.cut.g,z=1.42;g.globalCompositeOperation='source-over';g.clearRect(0,0,1080,1000);g.imageSmoothingQuality='high';g.drawImage(m,540-680*z,126-149,1280*z,720*z);g.globalCompositeOperation='destination-in';g.fillStyle='#000';g.beginPath();
  if(who<.5)g.roundRect(36,-200,1008,1200,[0,0,56,56]);else g.rect(0,-200,1080,1300);g.fill();g.globalCompositeOperation='source-over';T.cut.needsUpdate=true}
 T.live.g.imageSmoothingQuality='high';T.live.g.drawImage(f,480-680,300-350,1280,720);T.live.needsUpdate=true;
 const sc1=last('code'),sP=last('photo'),sF=last('frames'),sQ=last('question'),sA=last('hub'),sC=last('clock'),sN=last('panel');
 if(sc1&&t<sc1.b+.6){for(let k=0;k<9;k++)T.deck.g.drawImage(await small(fi(Math.max(0,t-k*.10))),(k%3)*360,Math.floor(k/3)*320);T.deck.needsUpdate=true;if(V.cd!==sc1.n){V.cd=sc1.n;codeTex(sc1)}}
 if(sP&&V.ph!==sP.n){V.ph=sP.n;T.still.g.drawImage(await full(fi(sP.k)),-200,-50,1280,720);T.still.needsUpdate=true}
 if(V.fm!==(sF?.n??-1)){V.fm=sF?.n??-1;const t0=Math.max(0,(sF?.a??0)-.6);for(let k=0;k<10;k++)T.film.g.drawImage(await small(fi(t0+k*.3)),0,30,360,288,k*240,0,240,192);T.film.needsUpdate=true}
 // camera, presenter
 cam.position.set(Math.sin(w*.8+.4)*2.6,Math.cos(w*.62)*1.3,dist);cam.lookAt(0,0,0);
 V.pres.position.set(0,y(win+437)+.42*who,mv*1.6);V.pres.scale.setScalar(ps);V.pres.rotation.set(0,Math.sin(sw*PI)*.10*(up?1:-1),0);
 {const z=1.42,ox=(680-504/z)/1280,oy=149/z/720;V.room.material.uniforms.r.value.set(ox,1-oy-874/z/720,1008/z/1280,874/z/720)}
 V.room.material.uniforms.op.value=1-who;V.halo.material.uniforms.op.value=1-who;V.cut.position.set(0,.63,0);V.cutS.visible=who<.6;
 V.bg.material.uniforms.a.value.set(540,win+437);V.bg.material.uniforms.b.value.set(540,gy);V.bg.material.uniforms.cool.value=.55+.35*(sA&&t<sA.b+.3?P(t,sA.a+.2,.8):0);V.dust.material.uniforms.w.value=w;
 // code: a deck of the last frames, one behind another in time, turning into the code that draws them
 {const q=sc1,on=q&&t<q.b+.6,de=on&&!q.last?smooth(P(t,q.b-.2,.62)):0,en=on?1-smooth(P(t,inn1(q),.55)):1;V.deck.forEach((o,k)=>{o.visible=!!on&&de<.995&&en<.995;if(!o.visible)return;const u=o.material.uniforms,br=Math.sin(w*1.4-k*.45)*.10,kk=smooth(clamp(Math.max(de,en)*1.5-k*.055)),gg=lerp(500,1412,+(q.split=='above'));
  o.position.set(lerp(-2.05+k*.62,0,kk),lerp(y(gg+30)+k*.17+br,y(gy),kk),lerp(1.0-k*1.15,-5,kk));o.rotation.set(-.02,lerp(.50+Math.sin(w*.9)*.07,1.2,kk),lerp(0,.3,kk));o.scale.setScalar(lerp(1,.25,kk));u.op.value=(1-smooth(clamp(kk*1.4-.4)))*(1-k*.055);u.sw.value=clamp((t-(q.k-.5)-k*.055)/.62);u.rim.value=1-k*.06;o.renderOrder=20-k})}
 // ribbons
 V.A.u.sc.value=w*.035;const pg=sC?t<sC.b?clamp((w-sC.a-.15)*.27+.02):clamp(clamp((held(sC.b-.001)-sC.a-.15)*.27+.02)+(t-sC.b)*1.7):0;V.B.u.prog.value=s.kind=='clock'||t<(sC?.b??0)+.4?pg:1;V.B.u.hot.value=sC&&!sC.run?P(t,sC.k,.08):0;
 runRibbon('A',V.A,s,p,t,w,win,gy,mv);runRibbon('B',V.B,s,p,t,w,win,gy,mv);
 const fo=sF&&t<sF.b?sF:null,eat0=fo?Math.max(fo.a+.8,fo.k-.5):0;
 if(fo){const r1=smooth(P(t,inn1(fo),Math.min(1.35,(eat0-fo.a)*.8))),eat=smooth(P(t,eat0,.62));V.C.u.sc.value=(t-fo.a)*.55+Math.pow(P(t,eat0-.45,1),2)*2.2;V.C.update(helix(win,gy,fo.split=='above'),eat<1?1:0,eat*.80,Math.max(.002,r1*(1-eat*.18)),-1,.05)}
 else{V.C.u.sc.value=t*.25;runRibbon('C',V.C,s,p?.kind=='frames'?null:p,t,w,win,gy,mv)}
 // clock hand and the ring of light when it is stopped
 const hv=sC?P(t,sC.a+.45,.3)*(1-(sC.last?0:P(t,sC.b-.12,.18))):0;V.hand.visible=hv>0;V.hand.material.uniforms.op.value=hv;V.hand.position.set(0,y(gy),.52);V.hand.rotation.z=-pg*TAU;V.hand.scale.set(1,.92,1);
 const pu=[sC&&!sC.run?P(t,sC.k,.78):1,sP?P(t,sP.k,.65):1],pk=pu[1]<1&&pu[1]>0?pu[1]:pu[0];V.pulse.position.set(0,y(gy),.5);V.pulse.visible=pk>0&&pk<1;V.pulse.material.uniforms.k.value=out(pk);
 // photo: an iris opens on the speaker, snaps shut on the key word, and the still flies out
 {const q=sP,iv=q?(q.n?smooth(P(t,q.a,.3)):1)*(1-P(t,Math.max(q.k+.4,q.b-.1),.22)*(q.last?0:1)):0;V.iris.visible=iv>.01;const u=V.iris.material.uniforms;if(q){u.op.value=iv;u.ap.value=t<q.k-.05?.70*(q.n?smooth(P(t,q.a+.04,Math.min(.44,(q.k-q.a)*.6))):1):t<q.k+.02?lerp(.70,0,P(t,q.k-.05,.055)):lerp(0,.8,smooth(P(t,q.k+.09,.3)));u.sp.value=.5*u.ap.value+w*.1;u.tx.value=t<q.k?T.live:T.still;V.iris.position.set(0,y(gy),.45);V.iris.scale.setScalar(.80+.02*Math.sin(t*3))}
  const sh=q?smooth(P(t,q.k+.11,.34)):0,fl=q?smooth(P(t,q.k+.43,.86)):0,sm=q&&!q.last?smooth(P(t,Math.max(q.b+.45,q.k+1.1),.42)):0,far=q&&!q.last&&(SCENES[q.n+1].split=='above')!=(q.split=='above');V.shot.visible=!!q&&t>=q.k+.09&&sm<1;
  if(V.shot.visible){const u=V.shot.material.uniforms,g0=lerp(500,1412,+(q.split=='above')),g1=far?1912-g0:g0;u.op.value=sh*(1-sm);const fx=far?fl:fl*.0;V.shot.position.set(Math.sin(fx*PI)*2.6,lerp(y(g0),y(g1),fx),far?lerp(.6,-3,Math.min(1,fl*5))+fl*3.2*P(fl,.75,.25):.7);V.shot.rotation.set(0,Math.sin(fx*PI)*-.5+(far?0:Math.sin(t*1.3)*.08),Math.sin(fx*PI)*-.16);V.shot.scale.setScalar(lerp(.45,far?.92:1.15,sh)*(1-.25*sm));V.shot.renderOrder=!far||fl<.06?82:34}}
 // frames: the film pours into a player on the key word
 {const q=sF,pl=q?smooth(P(t,Math.max(q.a+.8,q.k-.5),.52)):0,po=q&&!q.last?smooth(P(t,q.b-.1,.42)):0;V.play.visible=pl>0&&po<1;if(V.play.visible){V.play.material.uniforms.op.value=Math.min(1,pl*2)*(1-po);V.play.position.set(0,y(gy),lerp(2.4,.4,pl)-po*5);V.play.scale.setScalar(lerp(.34,1,pl)*(1-.3*po));V.play.rotation.set(0,lerp(.35,0,pl)+Math.sin(w*1.2)*.04,0);V.play.renderOrder=po>0?34:84}V.pk=q?P(t,q.k-.1,.2)*(1-po)*(pl>0):0}
 // panel: a glass card
 {const q=sN,en=q?smooth(P(t,inn1(q),.55)):0,ex=q&&!q.last?smooth(P(t,q.b-.12,.45)):0;V.card.visible=en>0&&ex<1;if(V.card.visible){panel(T.pan.g,1160,800,q,t,LOOK);T.pan.g.globalCompositeOperation='destination-over';T.pan.g.fillStyle='#0e131c';T.pan.g.fillRect(0,0,1160,800);T.pan.g.globalCompositeOperation='source-over';T.pan.needsUpdate=true;V.card.material.uniforms.op.value=Math.min(1,en*1.6)*(1-ex);V.card.position.set(0,y(gy)-.3*sw,lerp(-7,.3,en)-ex*6);V.card.scale.setScalar(1-.13*sw);V.card.rotation.set(0,lerp(-.9,0,en)+Math.sin(w*1.1)*.06+ex*.7,0)}}
 // question: type behind the speaker, the room goes away
 {const q=sQ,on=q&&(q.last||t<q.b+.2);V.word.visible=!!on;if(on){const g=T.word.g,l=q.lines;g.clearRect(0,0,1080,760);g.letterSpacing='-9px';let z=206;for(const v of l){g.font=`600 ${z}px G`;z=Math.min(z,z*960/g.measureText(v.text).width)}z=Math.min(z,620/Math.max(1,l.length));g.font=`600 ${z}px G`;g.textAlign='center';g.textBaseline='alphabetic';g.fillStyle='#fff';l.forEach((v,k)=>{const e=q.n||k?out(P(t,v.t-.05,.34)):1;if(e<=0)return;g.save();g.globalAlpha=e;g.filter=e<1?`blur(${(1-e)*22}px)`:'none';g.fillText(v.text,540,60+z*.83+k*z*1.08+(1-e)*36);g.restore()});T.word.needsUpdate=true;V.word.position.set(0,y(236+380),-2);V.word.scale.setScalar((dist+2)/dist);V.word.material.uniforms.op.value=q.last?1:1-P(t,q.b-.1,.18)}}
 // hub: a core of light inside the three rings
 {const q=sA,x=q?t-inn1(q)-.1:0,cr=q&&x>0?(1-Math.exp(-x*6)*Math.cos(x*9))*(q.last?1:1-smooth(P(t,q.b-.1,.35))):0;V.core.visible=cr>.01;if(q){V.core.position.set(0,y(gy),0);V.core.material.uniforms.k.value=cr*(1+.035*Math.sin(t*5.2)+.06*Math.exp(-Math.abs(t-q.k-.1)*5));V.core.material.uniforms.w.value=w}}
 // render: glow first (small), then picture, then glow on top
 U.glow.value=1;R.setRenderTarget(V.rt[0]);R.setClearColor(0,1);R.clear();R.render(sc,cam);U.glow.value=0;const B=V.blur.uniforms;
 B.t.value=V.rt[0].texture;B.d.value.set(1/540,0);pass(V.blur,V.rt[1]);B.t.value=V.rt[1].texture;B.d.value.set(0,1/960);pass(V.blur,V.rt[2]);B.t.value=V.rt[2].texture;B.d.value.set(2.4/270,0);pass(V.blur,V.rt[1]);B.t.value=V.rt[1].texture;B.d.value.set(0,2.4/480);pass(V.blur,V.rt[3]);
 R.setRenderTarget(null);R.clear();R.render(sc,cam);V.add.uniforms.t.value=V.rt[2].texture;V.add.uniforms.u.value=V.rt[3].texture;pass(V.add,null);
 c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.filter='none';c.imageSmoothingQuality='high';c.drawImage(R.domElement,0,0,W,H);
 if(sP&&t>=sP.k&&t<sP.k+.19){c.fillStyle=`rgba(225,238,255,${.42*(1-P(t,sP.k,.19))})`;c.fillRect(0,0,W,H)}
 // ---------- type
 const txt=(v,x,yy,f,col,al='center',ls='0px')=>{c.font=f;c.textAlign=al;c.textBaseline='alphabetic';c.letterSpacing=ls;c.fillStyle=col;c.fillText(v,x,yy);c.letterSpacing='0px'};
 if(hv>0){c.globalAlpha=hv;txt(w.toFixed(2),540,gy+44,'500 104px GMono','#fff','center','-5px');txt(sC.label||'seconds',540,gy+88,'500 28px G5','rgba(214,226,245,.8)');c.globalAlpha=1}
 if(V.pk>0){c.globalAlpha=V.pk;const x0=170,x1=910,yy=gy+224,e=P(t,sF.k-.1,sF.b-sF.k);c.fillStyle='rgba(255,255,255,.35)';rr(c,x0,yy,x1-x0,6,3);c.fill();c.fillStyle='#fff';rr(c,x0,yy,Math.max(6,(x1-x0)*e),6,3);c.fill();c.beginPath();c.arc(x0+(x1-x0)*e,yy+3,11,0,7);c.fill();c.globalAlpha=1}
 if(sA&&(sA.last||t<sA.b))sA.tools.slice(0,4).forEach((q,k)=>{const e=out(P(t,sA.a+.55+k*.16,.35));if(e<=0)return;const L=k%2==0,x=L?72:W-72,yy=gy+(k<2?-268:262);c.globalAlpha=e;c.shadowColor='rgba(0,0,0,.9)';c.shadowBlur=22;txt(q.text,x,yy,'500 40px G5','#fff',L?'left':'right');c.shadowColor='transparent';c.shadowBlur=0;c.globalAlpha=1});
 captions(t,s,up?win+958:win-112,(z)=>`600 ${z}px G`,88,-.035,128,26,.55);credit(c,LOOK);
}

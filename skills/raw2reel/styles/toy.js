// toy machine: one glossy 3D production line, every idea is a station, one continuous camera move.
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {W,H,SCENES,CODE,codeText,panel,loadPanels,cap,fitCap,fit,held,credit,clamp,P,lerp,out,inn,io,back,spring,fi,full,small,font,rr} from './common.js';
const BG='#8FA6FF',YE='#FFC928',OR='#FF5A36',WH='#FFFFFF',NV='#1B2250',MI='#33D1A6',PK='#FF9EC4';
const VH=960,PR=1.4;let c,R,sc,cam,V={},T={};
const M=(col,o={})=>new THREE.MeshPhysicalMaterial({color:col,roughness:.42,clearcoat:.5,clearcoatRoughness:.35,...o});
const box=(w,hh,d,r,m,x=0,y=0,z=0,p=sc)=>{const o=new THREE.Mesh(new RoundedBoxGeometry(w,hh,d,5,Math.min(r,w/2,hh/2,d/2)*.99),m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;p.add(o);return o};
const cyl=(r1,r2,hh,m,x=0,y=0,z=0,p=sc,axis='y')=>{const o=new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,hh,56),m);if(axis=='z')o.rotation.x=Math.PI/2;if(axis=='x')o.rotation.z=Math.PI/2;o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;p.add(o);return o};
const sph=(r,m,x,y,z,p=sc)=>{const o=new THREE.Mesh(new THREE.SphereGeometry(r,40,28),m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;p.add(o);return o};
const plane=(w,hh,m,x,y,z,p=sc)=>{const o=new THREE.Mesh(new THREE.PlaneGeometry(w,hh),m);o.position.set(x,y,z);p.add(o);return o};
const grp=(x=0,y=0,z=0,p=sc)=>{const g=new THREE.Group();g.position.set(x,y,z);p.add(g);return g};
function ctex(w,hh,f){const k=document.createElement('canvas');k.width=w;k.height=hh;const g=k.getContext('2d');f(g);const t=new THREE.CanvasTexture(k);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;t.g=g;return t}
const flat=(t,o={})=>new THREE.MeshBasicMaterial({map:t,toneMapped:false,transparent:true,...o});
function label(txt,w,hh,fg,fs,p,x,y,z){const t=ctex(1024,Math.round(1024*hh/w),g=>{g.font=`700 ${fs}px Fredoka`;g.textAlign='center';g.textBaseline='middle';g.fillStyle=fg;g.fillText(txt,512,1024*hh/w/2+fs*.04)});return plane(w,hh,flat(t),x,y,z,p)}
function crop(g,im,w,hh,z=1){const s=Math.max(w/810,hh/720)*z;g.imageSmoothingQuality='high';g.drawImage(im,w/2-680*s,hh/2-360*s,1280*s,720*s)}
export const LOOK={disp:'Fredoka',body:'Fredoka',fg:NV,dim:'#6C7BD8',accent:OR,on:WH,r:22,coverSize:190,lead:1.2,plate:[NV,OR],plateInk:[WH,WH],credit:['700 30px Fredoka','rgba(27,34,80,.85)',0,64,176]};
export const SOUND={code:[['belt','a',0,.05,'scene'],['servo','k',0,.05]],clock:[['belt','a',0,.05,1],['ticking','a',.15,.09,'scene'],['thunk','k',0,.20]],photo:[['servo','a',0,.05],['burst','k',0,.12],['thunk','k',.67,.06]],frames:[['belt','a',0,.05,'scene'],['thunk','a',.8,.09],['servo','k',0,.08],['thunk','k',.44,.14]],question:[['servo','a',.1,.06]],hub:[['servo','a',.05,.09],['thunk','k',0,.10]],panel:[['servo','a',0,.06],['thunk','i',0,.07]]};
const SEAM=1016,WIDE={code:6.6,clock:7,photo:7.4,frames:9.4,question:6.4,panel:7.6,hub:0};
const pose=(g,x)=>{g.position.x=x;return g};
// Every scene is one station on the line. build(s) returns {cam:[dx,distance,lookY][], update(t)}; x is the station's place.
const ST={
 // a slab with the live picture runs through a scanner and comes out as code
 code(s){const g=pose(grp(),s.x),slab=grp(0,0,0,g);box(2.9,.3,.9,.12,M(OR),0,.05,0,slab);box(2.86,2.56,.2,.12,M(WH),0,1.45,0,slab);
  const lines=CODE(s.code).slice(0,9),tx=ctex(1080,960,q=>{q.fillStyle=NV;q.fillRect(0,0,1080,960);const z=fit(q,lines.reduce((a,b)=>a.length>b.length?a:b),v=>`500 ${v}px Mono`,Math.min(120,860/lines.length*.62),950);const lh=Math.min(190,860/lines.length,z*1.9);lines.forEach((l,i)=>{q.font=`500 ${z}px Mono`;codeText(q,l,64,480-(lines.length-1)*lh/2+i*lh+z*.35,[PK,'#fff',MI,YE])})});
  const pv=new THREE.Plane(new THREE.Vector3(-1,0,0),0),pc=new THREE.Plane(new THREE.Vector3(1,0,0),0);plane(2.62,2.33,flat(T.vid,{clippingPlanes:[pv]}),0,1.45,.111,slab);plane(2.62,2.33,flat(tx,{clippingPlanes:[pc]}),0,1.45,.112,slab);
  const sc2=grp(0,0,0,g);box(1.0,4.0,.6,.2,M(YE),0,1.5,-1.15,sc2);box(1.5,.85,2.6,.3,M(YE),0,3.5,-.1,sc2);box(1.1,.34,.2,.1,M(NV),0,3.52,1.2,sc2);const li=[-.3,0,.3].map(x=>sph(.09,new THREE.MeshBasicMaterial({color:YE,toneMapped:false}),x,3.52,1.3,sc2));cyl(.13,.2,.3,M(OR),0,3.0,.32,sc2);
  const beam=plane(.055,3.05,new THREE.MeshBasicMaterial({color:'#FFF6B0',toneMapped:false}),0,1.62,.32,sc2),glow=plane(.7,3.05,flat(ctex(128,8,q=>{const w=q.createLinearGradient(0,0,128,0);w.addColorStop(0,'rgba(255,220,60,0)');w.addColorStop(.5,'rgba(255,220,60,.75)');w.addColorStop(1,'rgba(255,220,60,0)');q.fillStyle=w;q.fillRect(0,0,128,8)}),{depthWrite:false}),0,1.62,.3,sc2);
  const m=Math.min(s.k+.9,s.b-.2);return{cam:[[.0,13.4,1.75],[.35,13.4,1.75]],update(t){const p=P(t,s.a,m-s.a);slab.position.x=t<m?lerp(-.22,1.75,io(p)*.7+p*.3):lerp(1.75,3.5,io(P(t,m,1.35)));slab.position.y=.02+Math.abs(Math.sin(t*9))*.02*(t<s.b+.8);const on=t<m;pv.constant=pc.constant=0;pv.set(pv.normal,s.x);pc.set(pc.normal,-s.x);glow.material.opacity=.7+.3*Math.sin(t*40);beam.visible=glow.visible=on;li.forEach((q,k)=>q.visible=on&&Math.floor(t*10)%3==k)}}},
 // a stopwatch; a fist comes down on the key word. "run":true = it is never stopped
 clock(s){const w=pose(grp(0,0,-.1),s.x);if(s.label){box(2.5,.5,1.2,.2,M(NV),0,.16,.1,w);label(s.label,2.1,.42,'#fff',Math.min(168,1500/s.label.length),w,0,.17,.715)}
  cyl(1.62,1.62,.62,M(OR),0,2.05,0,w,'z');cyl(1.36,1.36,.1,M(WH,{roughness:.7,clearcoat:0}),0,2.05,.31,w,'z');cyl(.26,.26,.42,M(NV),0,3.82,0,w);const btn=cyl(.42,.42,.3,M(YE),0,4.1,0,w);
  for(let i=0;i<12;i++){const a=i*Math.PI/6;const q=box(i%3?.07:.12,i%3?.2:.3,.05,.02,M(NV),Math.sin(a)*1.12,2.05+Math.cos(a)*1.12,.37,w);q.rotation.z=-a;q.castShadow=false}
  const hand=grp(0,2.05,.44,w);box(.11,1.2,.07,.03,M(OR),0,.42,0,hand);cyl(.15,.15,.12,M(NV),0,0,.02,hand,'z');const fist=pose(grp(0,8,-.1),s.x);cyl(.2,.2,6,M(WH),0,3.5,0,fist);sph(.62,M(MI),0,.45,0,fist).scale.set(1,.8,1);cyl(.66,.66,.18,M(NV),0,.95,0,fist);
  const k=s.k;return{cam:[[-.5,15.6,2.15],[-.5,15.2,2.15]],update(t){const stop=!s.run,run=stop?Math.min(t,k):t;hand.rotation.z=-(run*3.4)-(stop&&t>k?Math.sin((t-k)*42)*.09*Math.exp(-(t-k)*9):0);const pr=t<k?inn(P(t,k-.32,.32)):1-io(P(t,k+.33,.45));fist.visible=stop&&t>k-.4&&t<k+1.3;fist.position.y=lerp(9,4.22,pr);btn.position.y=4.1-(stop&&t>k-.02?.14*(1-P(t,k+.4,.2)):0);const q=stop&&t>k?Math.exp(-(t-k)*8)*Math.cos((t-k)*30):0;w.scale.set(1+q*.05,1-q*.07,1+q*.05)}}},
 // an instant camera; it flashes on the key word, the prints ride the belt to the next station
 photo(s){const q=pose(grp(0,0,-.25),s.x-.6);box(3.5,2.35,1.5,.4,M(PK),0,1.35,0,q);box(3.54,.5,1.54,.2,M(WH),0,.72,0,q);box(1.2,.5,.9,.2,M(NV),-.3,2.68,0,q);cyl(.28,.28,.3,M(OR),1.15,2.66,.1,q);
  cyl(1.0,1.0,.6,M(NV),-.15,1.42,.9,q,'z');cyl(.82,.82,.5,M(WH),-.15,1.42,1.1,q,'z');cyl(.64,.64,.5,M('#0b1030',{roughness:.08,clearcoat:1}),-.15,1.42,1.15,q,'z');sph(.13,M(WH),-.38,1.68,1.42,q);const fm=new THREE.MeshBasicMaterial({color:'#dfe6ff',toneMapped:false});box(.7,.5,.12,.08,fm,1.2,2.05,.76,q);q.rotation.y=-.24;
  if(s.label){box(2.7,.5,.4,.2,M(NV),-.15,.2,1.85,q);label(s.label,2.3,.42,'#fff',Math.min(168,1500/s.label.length),q,-.15,.21,2.055)}
  const pr=[];for(let i=0;i<6;i++){const g=grp();box(1.3,1.56,.06,.03,M(WH,{roughness:.6,clearcoat:.1}),0,.78,0,g);const t=ctex(360,320,()=>{}),p=plane(1.12,1.05,flat(t),0,.92,.035,g);g.t=t;pr.push(g)}
  const k0=s.k,go=Math.min(s.b,k0+.55);return{cam:[[0,14.6,1.9],[.2,14.6,1.9]],async update(t){const fl=t>=k0&&t<k0+.19;fm.color.set(fl?'#ffffff':'#dfe6ff');const kk=t>k0?Math.exp(-(t-k0)*9)*Math.cos((t-k0)*26):0;q.scale.set(1+kk*.06,1-kk*.08,1+kk*.06);q.rotation.z=kk*.03;
   for(let k=0;k<6;k++){const g=pr[k],at=k0+.05+k*.1,p=P(t,at,.62),fr=fi(k0+k*.1);if(g.f!==fr&&t>k0-.5){g.f=fr;g.t.g.drawImage(await small(fr),0,0);g.t.needsUpdate=true}
    g.visible=t>=at;let x=s.x+lerp(-.7,1.6+k*.14,out(p)),y=p>=1?-.04:lerp(2.0,-.05,p*p)+Math.sin(p*Math.PI)*1.0;x+=Math.max(0,t-Math.max(at+.62,go+k*.27))*4.6;g.position.set(x,y,.35-k*.07);g.rotation.set(-.08,0,(1-p)*(k%2?.7:-.9));g.scale.setScalar(.92);if(x>s.x+WIDE.photo-1.6)g.visible=false}}}},
 // a machine swallows the pictures; on the key word the screen pops out playing the live clip
 frames(s){const f=pose(grp(),s.x);box(3.0,2.9,2.7,.5,M(YE),0,1.5,0,f);if(s.label)label(s.label,2.5,.8,NV,Math.min(290,1500/s.label.length),f,0,1.62,1.36);box(.5,2.05,2.1,.2,M(NV),-1.42,1.1,0,f);box(.5,2.05,2.1,.2,M(NV),1.42,1.1,0,f);const lamp=[0,1,2].map(i=>sph(.14,M([OR,WH,MI][i]),-.42+i*.42,.62,1.34,f));cyl(.3,.42,.7,M(WH),.7,3.2,-.4,f);
  const tv=grp(s.x+4,0,0);box(3.9,3.5,.4,.3,M(NV),0,1.95,0,tv);plane(3.5,3.1,flat(T.vid),0,1.95,.206,tv);box(2.0,.3,1.1,.12,M(OR),0,.05,0,tv);const pl=grp(1.75,.55,.5,tv);cyl(.52,.52,.2,M(WH),0,0,0,pl,'z');const tri=new THREE.Mesh(new THREE.CylinderGeometry(.27,.27,.14,3),M(OR));tri.rotation.set(Math.PI/2,-Math.PI/2+Math.PI,0,'XYZ');tri.position.set(0,0,.12);pl.add(tri);
  const pr=[];for(let i=0;i<5;i++){const g=grp();box(1.3,1.56,.06,.03,M(WH,{roughness:.6,clearcoat:.1}),0,.78,0,g);const t=ctex(360,320,()=>{});plane(1.12,1.05,flat(t),0,.92,.035,g);g.t=t;pr.push(g)}const k=s.k;
  return{cam:[[-1.0,14.6,1.9],[-.6,14.6,1.9],[k-.05],[2.9,14.8,1.95],[3.1,14.8,1.95]],async update(t){const eat=t>s.a+.35&&t<k,wob=eat?Math.sin((t-s.a)*20)*.035:0,pop=t>k?Math.exp(-(t-k)*7)*Math.cos((t-k)*24):0;f.scale.set(1-wob+pop*.1,1+wob-pop*.12,1-wob);lamp.forEach((l,j)=>l.scale.setScalar(eat&&Math.floor(t*9)%3==j?1.45:1));
   for(let j=0;j<5;j++){const g=pr[j],fr=fi(Math.max(0,s.a-.6+j*.2));if(g.f!==fr&&t>s.a-1){g.f=fr;g.t.g.drawImage(await small(fr),0,0);g.t.needsUpdate=true}const x=s.x-3.2-j*1.55+(t-s.a)*Math.max(3.2,8/(k-s.a));g.position.set(x,-.04,.35-j*.07);g.rotation.x=-.08;g.scale.setScalar(.92);g.visible=x>s.x-4.8&&x<s.x-1.05}
   const tp=t<k?0:spring(t-k,1.5,.5);tv.visible=t>=k;tv.position.x=s.x+lerp(1,4,clamp(tp,0,1.2));tv.scale.setScalar(clamp(tp,.05,1.1));pl.scale.setScalar(Math.max(.01,t<k+.42?0:spring(t-k-.42,2.2,.4)))}}},
 // a glossy "?" lands on the line; its lines are read in the caption plate
 question(s){const q=pose(grp(),s.x),m=M(OR),g=grp(0,3.35,0,q);const a=new THREE.Mesh(new THREE.TorusGeometry(2.3,.8,28,60,Math.PI*1.5),m);a.rotation.z=-Math.PI/2;a.castShadow=true;g.add(a);sph(.8,m,-2.3,0,0,g);sph(.8,m,0,-2.3,0,g);cyl(.8,.8,1.1,m,0,-2.85,0,g);sph(.8,m,0,-3.4,0,g);sph(1.0,m,0,-5.9,0,g);g.scale.setScalar(.47);
  return{cam:[[0,14.2,2.2],[.2,13.6,2.2]],update(t){const p=s.n?(t<s.a+.05?0:spring(t-s.a-.05,1.8,.45)):1;g.visible=p>.01;g.scale.setScalar(Math.max(.01,p*.47));g.rotation.set(0,Math.sin((t-s.a)*3)*.35,Math.sin(t*4)*.05)}}},
 // a billboard for anything else: image, number, list, big lines, closing ask
 panel(s){const q=pose(grp(),s.x),tx=ctex(1040,800,()=>{});box(5.5,4.3,.36,.34,M(OR),0,2.3,0,q);box(5.2,4.0,.38,.24,M(WH,{roughness:.7}),0,2.3,.01,q);plane(5.2,4.0,flat(tx),0,2.3,.212,q);box(2.4,.3,1.1,.12,M(NV),0,.05,0,q);
  return{cam:[[0,17.2,2.0],[.25,16.8,2.0]],update(t){const p=s.n?spring(t-s.a,1.6,.5):1;q.scale.setScalar(clamp(p,.05,1.1));q.rotation.y=Math.sin(t*1.3)*.05-(1-clamp(p))*.8;panel(tx.g,1040,800,s,t,LOOK);tx.needsUpdate=true}}},
 // the camera pulls back over the whole line and the hub rises behind it, waving; its name is on its chest
 hub(s){const b=pose(grp(0,-20,-7.5),s.x),head=grp(0,12.35,0,b);box(10.4,6.6,5,2,M(WH),0,0,0,head);box(8.6,4.5,.6,1.1,M(NV,{roughness:.15,clearcoat:1}),0,0,2.42,head);
  const eyes=[-2,2].map(x=>{const e=new THREE.Mesh(new THREE.CapsuleGeometry(.6,.8,8,24),new THREE.MeshBasicMaterial({color:YE,toneMapped:false}));e.position.set(x,.15,2.78);e.scale.z=.2;head.add(e);return e});
  cyl(.85,.85,.9,M(OR),-5.4,0,0,head,'x');cyl(.85,.85,.9,M(OR),5.4,0,0,head,'x');cyl(.18,.18,1.6,M(NV),0,3.9,0,head);sph(.62,M(OR),0,5,0,head);box(11.6,8,4.6,1.8,M(MI),0,5.2,-.4,b);const tag=s.title?label(s.title.toUpperCase(),11,2.7,'#fff',Math.min(196,1500/s.title.length),b,0,6.6,1.96):null;
  const hs=[-1,1].map(d=>{const g=grp(d*9.6,6.6,3.4,b);sph(1.35,M(WH),0,0,0,g);const a=new THREE.Mesh(new THREE.CapsuleGeometry(.62,4.4,8,20),M(MI));a.rotation.z=d*1.02;a.position.set(-d*2.1,1.35,-1.6);a.castShadow=true;g.add(a);return g});
  // its tools stand on the line in front of it
  const n=s.tools.length,tl=s.tools.slice(0,4).map((q,k)=>{const g=grp(s.x+(k-(Math.min(4,n)-1)/2)*5.6,0,1.1);box(5.1,1.7,.9,.35,M([OR,NV,YE,PK][k%4]),0,.95,0,g);label(q.text,4.6,1.3,k%4==2?NV:'#fff',Math.min(250,1500/q.text.length),g,0,.95,.46);return g});
  return{pull:1,update(t){const up=t<s.a+.05?0:spring(t-s.a-.05,1.05,.55),w=t-s.a-.6,gone=s.last?0:io(P(t,s.b-.05,.5)),on=t>s.a-.05&&gone<1;b.visible=on;b.position.y=lerp(-22,-.4,up)-gone*24;if(tag){tag.visible=t>=s.k-.05;tag.scale.setScalar(Math.max(.01,back(P(t,s.k-.05,.25))))}hs.forEach((g,k)=>{const d=k?1:-1;g.position.y=6.4+(w>0?Math.sin(w*5+k*Math.PI)*.9:0);g.position.x=d*(9.4+(w>0?Math.cos(w*2.5)*.4:0))});head.rotation.set(.05,Math.sin(t*1.9)*.16,Math.sin(t*2.6)*.05);head.position.y=12.35+Math.sin(t*5)*.12;const bl=(t%1.9)<.12;eyes.forEach(e=>e.scale.y=bl?.12:1);tl.forEach((g,k)=>{const p=on?spring(t-s.a-.35-k*.14,1.8,.5)*(1-clamp(gone*2)):0;g.visible=p>.01;g.scale.setScalar(Math.max(.01,p))})}}},
};
export async function init(cv){c=cv.getContext('2d');await Promise.all([font('Fredoka','fredoka-700'),font('Mono','dm-mono-500'),loadPanels()]);
 const k=document.createElement('canvas');R=new THREE.WebGLRenderer({canvas:k,antialias:true,preserveDrawingBuffer:true});R.setPixelRatio(PR);R.setSize(W,VH,false);R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFShadowMap;R.toneMapping=THREE.NeutralToneMapping;R.toneMappingExposure=1.0;R.localClippingEnabled=true;
 sc=new THREE.Scene();sc.background=new THREE.Color(BG);const pm=new THREE.PMREMGenerator(R);sc.environment=pm.fromScene(new RoomEnvironment(),.04).texture;sc.environmentIntensity=.5;
 cam=new THREE.PerspectiveCamera(26,W/VH,.5,140);
 V.sun=new THREE.DirectionalLight('#fff3dd',2.5);V.sun.castShadow=true;V.sun.shadow.mapSize.set(2048,2048);V.sun.shadow.radius=5;V.sun.shadow.bias=-.0006;V.sun.shadow.normalBias=.03;sc.add(V.sun,V.sun.target);sc.add(new THREE.HemisphereLight('#dfe6ff','#7f92f0',.55));
 // place the stations; a hub stands over the middle of the last three
 let x=0,end=0;SCENES.forEach((s,n)=>{if(s.kind=='hub'){const b=SCENES.slice(Math.max(0,n-3),n).filter(q=>q.kind!='hub');s.x=b.length?(b[0].x+b.at(-1).x+(b.at(-1).kind=='frames'?4:0))/2:x}else{s.x=x;x+=WIDE[s.kind]}end=Math.max(end,s.x)});const L=end+46,mid=end/2;
 const sh=new THREE.Mesh(new THREE.PlaneGeometry(L+140,60),new THREE.MeshStandardMaterial({color:BG,roughness:1,envMapIntensity:.4}));sh.rotation.x=-Math.PI/2;sh.position.set(mid,-1.1,0);sh.receiveShadow=true;sc.add(sh);
 box(L,.7,4.2,.3,M(WH),mid,-.55,0);box(L,.16,2.5,.08,M(NV,{roughness:.7}),mid,-.17,0);box(L,.34,.22,.1,M(YE),mid,-.05,1.42);box(L,.34,.22,.1,M(YE),mid,-.05,-1.42);
 V.L=L;V.x0=mid-L/2;V.sl=[];for(let i=0;i<Math.floor(L/.66);i++)V.sl.push(box(.08,.05,2.4,.02,M('#39427c',{roughness:.6}),0,-.07,0));for(let i=0;i<L/5.4;i++)cyl(.28,.36,.9,M(NV),V.x0+2+i*5.4,-.95,1.2);
 T.vid=ctex(810,720,()=>{});V.st=SCENES.map(s=>ST[s.kind](s));
 // one continuous camera move: keys [t, x, distance, lookY, pullback] from station to station
 V.ck=[];SCENES.forEach((s,n)=>{const q=V.st[n],b=s.b-(s.last?0:.2);if(q.pull){V.ck.push([s.a+.65,s.x,52,9.1,1],[b,s.x,50.8,9.1,1]);return}const c=q.cam,i=c.findIndex(v=>v.length==1);const put=(t,v)=>V.ck.push([t,s.x+v[0],v[1],v[2],0]);if(i<0){put(n?s.a+.35:0,c[0]);put(b,c[1])}else{put(n?s.a+.35:0,c[0]);put(Math.max(s.a+.4,c[i][0]),c[1]);put(c[i][0]+.5,c[3]);put(Math.max(b,c[i][0]+.55),c[4])}});
}
export async function draw(t){const f=await full(fi(t));T.vid.g.clearRect(0,0,810,720);crop(T.vid.g,f,810,720);T.vid.needsUpdate=true;
 const hold=held(t),bx=hold*1.9;V.sl.forEach((s,k)=>s.position.x=V.x0+((k*.66+bx)%V.L+V.L)%V.L);
 for(let n=0;n<SCENES.length;n++)await V.st[n].update(t);
 const K=V.ck;let j=K.findLastIndex(q=>t>=q[0]);if(j<0)j=0;const a=K[j],z=K[Math.min(j+1,K.length-1)],kq=a===z?0:io(P(t,a[0],Math.max(.01,z[0]-a[0]))),pb=lerp(a[4],z[4],kq);let x=lerp(a[1],z[1],kq),d=lerp(a[2],z[2],kq),ty=lerp(a[3],z[3],kq);x+=Math.sin(t*.9)*.12*(1-pb);
 cam.position.set(x+(1-pb)*.7,lerp(4.6,15.5,pb),d);cam.lookAt(x,ty,0);cam.updateMatrixWorld();
 const sp=lerp(8,24,pb);V.sun.position.set(x-7*sp/8,13*sp/9,9*sp/8);V.sun.target.position.set(x,0,0);const q=V.sun.shadow.camera;q.left=-sp;q.right=sp;q.top=sp;q.bottom=-sp;q.near=.5;q.far=90;q.updateProjectionMatrix();V.sun.shadow.needsUpdate=true;R.render(sc,cam);
 c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.filter='none';c.fillStyle=BG;c.fillRect(0,0,W,H);c.imageSmoothingQuality='high';c.drawImage(R.domElement,0,18,W,VH);
 const ps=SCENES.findLast(s=>s.kind=='photo'&&t>=s.k);if(ps&&t<ps.k+.2){c.fillStyle=`rgba(255,255,255,${.9*(1-P(t,ps.k,.2))})`;c.fillRect(0,0,W,SEAM)}
 // lower half: one rounded screen
 c.fillStyle=BG;c.fillRect(0,SEAM-50,W,H);const X=36,Y=SEAM+4,WW=W-72,HH=H-Y-36;c.save();c.shadowColor='rgba(27,34,80,.45)';c.shadowBlur=30;c.shadowOffsetY=12;rr(c,X,Y,WW,HH,60);c.fillStyle='#fff';c.fill();c.restore();
 c.save();rr(c,X+8,Y+8,WW-16,HH-16,52);c.clip();const s=1.34;c.drawImage(f,540-680*s,Y+8-22*s,1280*s,720*s);c.restore();
 // caption plate = front of the bench
 const g=cap(t),pp=.86+.14*back(P(t,g.s,.16));c.save();c.translate(540,Y-26);c.scale(pp,pp);const z2=fitCap(c,g.ws,v=>`700 ${v}px Fredoka`,70,860);c.shadowColor='rgba(27,34,80,.4)';c.shadowBlur=18;c.shadowOffsetY=8;c.fillStyle=NV;rr(c,-z2.tw/2-44,-56,z2.tw+88,112,56);c.fill();c.shadowColor='transparent';let xx=-z2.tw/2;c.textBaseline='middle';c.textAlign='left';for(const w of g.ws){const o=t>=w.s-.04||t<.08;c.fillStyle=t<.08?'#fff':o&&t<w.e?YE:o?'#fff':'rgba(255,255,255,.45)';c.fillText(w.w,xx,5);xx+=c.measureText(w.w).width+z2.sp}c.restore();
 // one print jumps out of the 3D half and falls past the speaker
 if(ps){const q=P(t,ps.k+.21,1.15);if(q>0&&q<1){const im=await small(fi(ps.k)),px=lerp(760,985,q),py=430-Math.sin(Math.min(q*3,1)*1.57)*120+q*q*2050,sz=lerp(150,280,out(Math.min(1,q*2.2)));c.save();c.translate(px,py);c.rotate(-.5+q*2.0);c.shadowColor='rgba(27,34,80,.45)';c.shadowBlur=26;c.shadowOffsetY=16;c.fillStyle='#fff';rr(c,-sz/2,-sz*.6,sz,sz*1.2,8);c.fill();c.shadowColor='transparent';const m=sz*.06;c.drawImage(im,-sz/2+m,-sz*.6+m,sz-m*2,(sz-m*2)*320/360);c.restore()}}
 credit(c,LOOK);
}

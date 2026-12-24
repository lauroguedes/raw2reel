// paper desk: stop-motion cut paper on 12 fps, torn seam, the head overlaps the graphics.
import {W,H,SCENES,sceneAt,mute,CODE,codeText,panel,loadPanels,cap,fitCap,credit,clamp,P,lerp,out,inn,io,back,rng,h,fi,full,matte,small,clip,font,mk,rr} from './common.js';
const C={must:'#F2B134',mustD:'#DE9A1C',mustX:'#C98412',tom:'#E2472F',tomD:'#BF3420',cream:'#FFF6E3',navy:'#1C2B4A',navyL:'#2C416B',teal:'#2A9D8F',tealD:'#1F7A70',pink:'#F6A6A1',white:'#FFFDF7'};
let cv,c,grain,S={},SEAM=1045,CS=1.45,CY=876;
function tex(){const [k,g]=mk(512,512);const id=g.createImageData(512,512),r=rng(7);
 for(let i=0;i<512*512;i++){const v=236+r()*19|0;id.data.set([v,v,v,255],i*4)}g.putImageData(id,0,0);
 g.globalAlpha=.10;g.strokeStyle='#8a7a60';for(let i=0;i<420;i++){g.lineWidth=.5+r();g.beginPath();const x=r()*512,y=r()*512,a=r()*6.3,l=6+r()*22;g.moveTo(x,y);g.quadraticCurveTo(x+Math.cos(a)*l,y+Math.sin(a)*l+4,x+Math.cos(a+.5)*l*1.6,y+Math.sin(a+.5)*l*1.6);g.stroke()}
 return k}
// scissor-cut polygon from a list of points: long straight snips, tiny overshoots
function cutPoly(g,pts,j=1.6,seed=1){const r=rng(seed);g.beginPath();pts.forEach(([x,y],i)=>{const a=x+(r()-.5)*j*2,b=y+(r()-.5)*j*2;i?g.lineTo(a,b):g.moveTo(a,b)});g.closePath()}
const circ=(x,y,r,n=26,off=0)=>[...Array(n)].map((_,i)=>[x+Math.cos(off+i/n*6.283)*r,y+Math.sin(off+i/n*6.283)*r]);
const rect=(x,y,w,hh)=>[[x,y],[x+w*.5,y-1],[x+w,y],[x+w+1,y+hh*.5],[x+w,y+hh],[x+w*.5,y+hh+1],[x,y+hh],[x-1,y+hh*.5]];
function piece(g,pts,col,o={}){ // one paper layer with shadow, grain and a pale cut edge
 g.save();if(o.sh!==0){g.shadowColor='rgba(40,20,0,.38)';g.shadowBlur=o.sh??12;g.shadowOffsetX=(o.sh??12)*.35;g.shadowOffsetY=(o.sh??12)*.65}
 cutPoly(g,pts,o.j??1.6,o.seed??3);g.fillStyle=col;g.fill();g.restore();
 g.save();cutPoly(g,pts,o.j??1.6,o.seed??3);g.clip();g.globalCompositeOperation='multiply';g.globalAlpha=.85;g.fillStyle=grain;g.fillRect(-2000,-2000,5000,5000);g.globalCompositeOperation='source-over';
 g.globalAlpha=.55;g.lineWidth=3;g.strokeStyle='rgba(255,255,255,.75)';cutPoly(g,pts,o.j??1.6,o.seed??3);g.stroke();g.restore()}
function sprite(w,hh,f){const pad=72,[k,g]=mk(w+pad*2,hh+pad*2);g.translate(pad,pad);f(g);k.pad=pad;k.w0=w;k.h0=hh;return k}
function put(s,x,y,rot=0,sc=1,ax=.5,ay=.5,g=c){g.save();g.translate(x,y);g.rotate(rot);g.scale(sc,sc);g.drawImage(s,-s.pad-s.w0*ax,-s.pad-s.h0*ay);g.restore()}
const LET=[C.tom,C.navy,C.teal,C.cream,C.pink];
function letter(ch,i,sz=150){const col=LET[i%5],fg=(i%5==3||i%5==4)?C.navy:C.cream;const w=sz*(ch=='I'?.62:.92),hh=sz*1.12;
 return sprite(w,hh,g=>{piece(g,[[0,h(i)*10],[w,h(i+1)*12],[w-h(i+2)*9,hh],[h(i+3)*9,hh-h(i+4)*9]],col,{sh:10,seed:i+5});
  g.font=`${sz*.95}px Bagel`;g.textAlign='center';g.textBaseline='alphabetic';g.save();g.shadowColor='rgba(0,0,0,.35)';g.shadowBlur=3;g.shadowOffsetY=3;g.fillStyle=fg;g.fillText(ch,w/2,hh*.5+sz*.34);g.restore()})}
function tag(txt,col,fg=C.cream,sz=62){const [,m]=mk(9,9);m.font=`${sz}px Bagel`;const w=m.measureText(txt).width+64,hh=sz*1.55;
 return sprite(w,hh,g=>{piece(g,[[0,4],[w*.5,0],[w-3,5],[w,hh*.5],[w-6,hh-3],[w*.5,hh],[5,hh-5],[-3,hh*.5]],col,{sh:9,seed:txt.length});g.font=`${sz}px Bagel`;g.fillStyle=fg;g.textAlign='center';g.fillText(txt,w/2,hh*.5+sz*.34)})}
function tape(w){return sprite(w,58,g=>{g.save();g.globalAlpha=.86;const p=[];for(let i=0;i<=6;i++)p.push([i%2?-6:0,58-i/6*58]);for(let i=0;i<=6;i++)p.push([w+(i%2?6:0),i/6*58]);piece(g,p,'#F8E9B8',{sh:5,j:.6});g.restore()})}
function card(w,hh,col,f,seed=2){return sprite(w,hh,g=>{piece(g,rect(0,0,w,hh),col,{sh:16,seed});f&&f(g)})}
function photo(im,w,hh,src=360,sh2=320){ // instant photo, picture drawn unwarped
 return card(w,hh,C.white,g=>{const m=w*.045,pw=w-m*2,ph=hh*.80;g.save();g.beginPath();g.rect(m,m,pw,ph);g.clip();const s=Math.max(pw/im.width,ph/im.height);g.imageSmoothingQuality='high';g.drawImage(im,m+pw/2-im.width*s*(im.width>500?.531:.5),m+ph/2-im.height*s*.5,im.width*s,im.height*s);g.restore();g.strokeStyle='rgba(0,0,0,.25)';g.strokeRect(m,m,pw,ph)},9)}
export async function init(canvas){cv=canvas;c=cv.getContext('2d');
 await Promise.all([font('Bagel','bagel-fat-one-400'),font('Brush','caveat-brush-400'),font('Mono','dm-mono-500')]);
 grain=c.createPattern(tex(),'repeat');
 S.bg=(()=>{const [k,g]=mk(W,1200);g.fillStyle=C.must;g.fillRect(0,0,W,1200);g.globalCompositeOperation='multiply';g.fillStyle=grain;g.fillRect(0,0,W,1200);g.globalCompositeOperation='source-over';
  const wave=(inset,seed,col)=>{const p=[[-80,-80],[W+80,-80],[W+80,1300]];const r=rng(seed);
   for(let y=1300;y>=130;y-=90)p.push([W-inset-r()*46,y]);for(let x=W-120;x>=110;x-=110)p.push([x,inset+48+r()*38]);for(let y=130;y<=1300;y+=90)p.push([inset+r()*46,y]);p.push([-80,1300]);piece(g,p,col,{sh:26,seed,j:3})};
  wave(74,11,C.mustD);wave(16,23,C.mustX);
  return k})();
 // torn edge that covers the seam: mask drawn in destination space
 const r=rng(31);S.tear=[];for(let x=-10;x<=W+10;x+=9)S.tear.push([x,SEAM+Math.sin(x*.011)*13+Math.sin(x*.043)*6+(r()-.5)*11]);
 S.clockBody=sprite(560,600,g=>{piece(g,[[70,560],[120,470],[170,500],[110,590]],C.navy);piece(g,[[490,560],[440,470],[390,500],[450,590]],C.navy);
  piece(g,circ(120,95,82,18),C.navy);piece(g,circ(440,95,82,18),C.navy);piece(g,rect(262,0,36,80),C.navy);
  piece(g,circ(280,310,240,34),C.tom,{sh:18});piece(g,circ(280,310,192,30),C.cream,{sh:7});
  for(let i=0;i<12;i++){g.save();g.translate(280,310);g.rotate(i*Math.PI/6);piece(g,rect(-6,-176,12,i%3?22:40),C.navy,{sh:2,j:1,seed:i});g.restore()}});
 S.hm=sprite(26,170,g=>piece(g,[[4,170],[0,60],[13,0],[26,60],[22,170]],C.navy,{sh:7}));S.hh=sprite(34,112,g=>piece(g,[[6,112],[0,40],[17,0],[34,40],[28,112]],C.navy,{sh:7}));S.nub=sprite(44,44,g=>piece(g,circ(22,22,22,12),C.tom,{sh:4}));
 S.tape=tape(250);S.tapeS=tape(150);
 S.cam=sprite(560,400,g=>{piece(g,rect(70,-6,120,60),C.navy);piece(g,rect(0,34,560,330),C.cream,{sh:18});piece(g,rect(0,250,560,42),C.tom,{sh:3});piece(g,rect(0,292,560,34),C.must,{sh:3});piece(g,rect(-14,330,588,66),C.navy,{sh:8});
  piece(g,circ(280,190,142,28),C.navy,{sh:10});piece(g,circ(280,190,108,24),C.navyL,{sh:4});piece(g,circ(280,190,66,20),'#0E1730',{sh:0});piece(g,circ(252,160,20,10),C.white,{sh:0});
  piece(g,rect(424,70,100,74),C.white,{sh:5});piece(g,rect(438,84,72,46),'#CFE3EA',{sh:0});piece(g,circ(74,104,30,14),C.tom,{sh:5})});
 S.burst=sprite(900,900,g=>{const p=[];for(let i=0;i<36;i++){const a=i/36*6.283,q=i%2?250:380+h(i)*70;p.push([450+Math.cos(a)*q,450+Math.sin(a)*q])}piece(g,p,C.white,{sh:24})});
 S.strip=(()=>{const n=7,cw=300;return sprite(cw*n,330,g=>{piece(g,rect(0,0,cw*n,330),C.navy,{sh:16});for(let i=0;i<n*5;i++){g.fillStyle=C.must;rr(g,14+i*60,14,30,24,5);g.fill();rr(g,14+i*60,292,30,24,5);g.fill()}for(let i=0;i<n;i++){g.fillStyle='#0E1730';g.fillRect(i*cw+14,54,cw-28,222)}})})();
 S.frame=sprite(620,560,g=>{g.save();const o=rect(0,0,620,560);piece(g,o,C.tom,{sh:22});g.globalCompositeOperation='destination-out';g.beginPath();g.rect(50,50,520,460);g.fill();g.globalCompositeOperation='source-over';g.restore()});
 S.play=sprite(150,150,g=>{piece(g,circ(75,75,75,22),C.cream,{sh:12});piece(g,[[54,36],[118,75],[54,114]],C.tom,{sh:3})});
 S.q=sprite(300,430,g=>{g.font='560px Bagel';g.textAlign='center';g.save();g.shadowColor='rgba(40,20,0,.4)';g.shadowBlur=16;g.shadowOffsetY=10;g.fillStyle=C.tom;g.fillText('?',150,410);g.restore()});
 S.head=sprite(330,250,g=>{piece(g,rect(154,-34,20,60),C.navy,{sh:5});piece(g,circ(164,-30,24,12),C.tom,{sh:6});piece(g,rect(-26,86,40,90),C.navy,{sh:6});piece(g,rect(316,86,40,90),C.navy,{sh:6});piece(g,[[22,20],[165,12],[308,20],[330,130],[306,240],[165,250],[24,240],[0,130]],C.teal,{sh:18});piece(g,[[44,64],[165,56],[286,64],[290,130],[284,186],[165,192],[46,186],[40,130]],C.navy,{sh:4})});
 S.body=sprite(300,190,g=>{piece(g,[[30,0],[270,0],[300,190],[0,190]],C.tealD,{sh:14});piece(g,rect(86,40,128,84),C.cream,{sh:5});[C.tom,C.must,C.teal].forEach((k,i)=>piece(g,circ(114+i*36,82,13,10),k,{sh:2}))});
 S.arm=sprite(210,46,g=>piece(g,rect(0,0,210,46),C.teal,{sh:10}));S.hand=sprite(76,76,g=>piece(g,[...circ(38,38,38,14).slice(2,13),[38,38]],C.navy,{sh:8}));
 await loadPanels();
}
export const LOOK={disp:'Bagel',body:'Bagel',fg:C.navy,dim:C.tomD,accent:C.tom,on:C.cream,r:6,upper:0,coverSize:190,coverMax:800,lead:1.18,plate:[C.white,C.tom],plateInk:[C.navy,C.cream],credit:['34px Brush','rgba(28,43,74,.82)',0,108,214]};
export const SOUND={code:[['rustle','a',.02,.10],['rustle','k',0,.10],['thunk','k',.8,.10]],clock:[['rustle','a',.02,.10],['ticking','a',.15,.13,'run'],['rustle','k',0,.08],['thunk','k',.14,.16]],photo:[['rustle','a',0,.10],['polaroid','k',-.03,.20]],frames:[['rustle','a',0,.10],['projector','k',-.03,.10,1.2],['thunk','k',.45,.12]],question:[['rustle','a',0,.09],['thunk','i',0,.10]],hub:[['rustle','a',.05,.10],['thunk','k',.02,.09]],panel:[['rustle','a',0,.10],['thunk','i',0,.08]]};
const st=t=>Math.floor(t*12+1e-3)/12; // stop-motion clock
const boil=(n,t,a=1)=>[(h(n+Math.floor(t*12)*7.3)-.5)*3*a,(h(n+9+Math.floor(t*12)*5.1)-.5)*3*a,(h(n+17+Math.floor(t*12)*3.7)-.5)*.012*a];
function B(s,n,t,x,y,rot=0,sc=1,ax,ay){const [a,b,r]=boil(n,t);put(s,x+a,y+b,rot+r,sc,ax,ay)}
const PH={};
async function ph(i,w,hh,big){const k=`${i}_${w}`;if(!PH[k]){PH[k]=photo(big?await full(i):await small(i),w,hh);const ks=Object.keys(PH);if(ks.length>60)delete PH[ks[0]]}return PH[k]}
const once={};const memo=(k,f)=>once[k]??=f();
// enter / leave: 0 -> 1 around the scene's own start and end (scene 0 is already on the desk at frame 0)
const IN=(s,t,d=.35,f=out)=>s.n?f(P(t,s.a,d)):1,EX=(s,t,d=.4)=>s.last?0:inn(P(t,s.b-d*.7,d));
const cy=535;
const D={
 // the picture slides off, the code that draws it is underneath; "word" is spelled in cut letters
 async code(s,t){const ex=EX(s,t),e=1-IN(s,t);const S1=memo('code'+s.n,()=>card(640,560,C.navy,g=>{const l=CODE(s.code).slice(0,8),lh=Math.min(74,(s.word?262:470)/l.length);g.font='100px Mono';const w=Math.max(...l.map(q=>g.measureText(q).width)),z=Math.min(46,lh*.72,100*564/w);g.font=`${z}px Mono`;l.forEach((q,i)=>codeText(g,q,38,36+z+i*lh,[C.pink,C.cream,'#8FA3C8',C.must]))}));
  B(S1,1,t,540-ex*1100-e*1100,cy,-.02-ex*.2);
  const sl=io(P(t,s.k,.62));
  if(sl<1){const im=await ph(clamp(fi(t),fi(s.a),fi(s.a)+40),640,560,true);B(im,2,t,540+sl*980-e*1100,cy-sl*110,.03+sl*.35);if(sl<.35){B(S.tapeS,3,t,300+sl*980-e*1100,265-sl*110,-.5+sl);B(S.tapeS,4,t,775+sl*980-e*1100,278-sl*110,.5+sl)}}
  if(s.word){const L=memo('w'+s.n,()=>s.word.toUpperCase().slice(0,8).split('').map((ch,i)=>letter(ch,i,Math.min(190,900/s.word.length*.92))));const tt=s.wordAt?s.wordT:s.k+.72;let x=540-L.reduce((q,l)=>q+l.w0+12,0)/2;L.forEach((q,k)=>{const at=tt+k*.085,p=back(P(t,at,.25));if(t>=at)B(q,20+k,t,x+q.w0/2-ex*1200,690+(1-p)*-260,[-.08,.05,-.04,.09][k%4]+(1-p)*.5,1);x+=q.w0+12})}},
 // paper alarm clock; a strip of tape stops the hand on the key word. "run":true = it keeps running
 async clock(s,t){const e=IN(s,t),ex=s.last?0:io(P(t,s.b-.12,.4)),x=540+(1-e)*1000+ex*1000,y=cy-10,sc=.98,rot=(1-e)*.6+ex*.4,stop=!s.run;
  const run=stop?Math.min(t,s.k+.14):t,a=(run-s.a)*7.5,shk=stop&&t>s.k+.1&&t<s.k+.44?(h(Math.floor(t*12))-.5)*.1:0;
  c.save();c.translate(x,y);c.rotate(rot+boil(5,t)[2]+shk*.4);c.scale(sc,sc);put(S.clockBody,0,0,0,1);put(S.hh,0,10,a/6+2.2,1,.5,.95);put(S.hm,0,10,a+shk,1,.5,.95);put(S.nub,0,10);
  if(stop&&t>=s.k+.05){const tp=P(t,s.k+.05,.17);put(S.tape,Math.sin(a)*105,10-Math.cos(a)*105-(1-tp)*300,a+Math.PI/2+.25+(1-tp)*.6,1+(1-tp)*.4)}c.restore();
  tagAt(s,t,775,ex)},
 // the paper camera flashes and drops an instant photo of this very moment
 async photo(s,t){const e=s.n?back(P(t,s.a,.38)):1,ex=EX(s,t),x=540-(1-e)*1000-ex*1100;if(t>=s.k-.05&&t<s.k+.19)put(S.burst,x+190,390,t*3,1.15);
  const ej=out(P(t,s.k+.09,.4)),Y=455-ej*105,slot=Y+185;if(t>=s.k+.09){const pim=await ph(fi(s.k),330,370,true);c.save();c.beginPath();c.rect(0,slot,W,600);c.clip();B(pim,8,t,x,slot-150+ej*300,0,.8);c.restore()} // the camera climbs so the whole print fits under it
  B(S.cam,7,t,x,Y,-.02+(t>=s.k-.05&&t<s.k+.09?.04:0),1);tagAt(s,t,Y-193,ex)},
 // photos land on a film strip one by one; on the key word they run and become video in a frame
 async frames(s,t){const e=IN(s,t,.4),ex=EX(s,t,.42),cw=300,run=t>=s.k,steps=Math.max(0,Math.floor((t-s.k)*12+.01)),sx=540+(1-e)*1500-ex*1500,y=cy+15,[bx,by,br]=boil(10,t,.7),t1=s.a+.12,per=Math.min(.2,(s.k-t1-.17)/7);
  c.save();c.translate(sx+bx,y+by);c.rotate(-.03*(run?0:1)+br*.5);const shift=run?(steps%2)*-60:0;put(S.strip,shift,0);
  for(let k=-3;k<=3;k++){const at=t1+(k+3)*per;if(!run&&t<at)continue;const p=run?1:P(t,at,.17),im=await small(run?fi(t+k/12):fi(Math.max(0,s.a-.5)+(k+3)*.13));
   c.save();c.translate(shift+k*cw,-(1-p)*340);c.rotate((1-p)*.4);const w=cw-28,hh=222;c.beginPath();c.rect(-w/2,-hh/2,w,hh);c.clip();const q=w/im.width;c.drawImage(im,-w/2,-im.height*q/2+6,w,im.height*q);c.globalCompositeOperation='multiply';c.fillStyle=grain;c.globalAlpha=.8;c.fillRect(-w/2,-hh/2,w,hh);c.restore()}
  c.restore();
  if(run){const p=back(P(t,s.k,.28)),im=await full(fi(t)),[a,b,r]=boil(12,t);c.save();c.translate(sx+a,y-10+b-(1-p)*700);c.rotate(r+.012);clip(c,im,-262,-232,524,464,.73,680,372);c.restore();put(S.frame,sx+a,y-10+b-(1-p)*700,r+.012);const q=back(P(t,s.k+.4,.25));if(t>=s.k+.4)B(S.play,13,t,sx+262,y+215,0,Math.max(.01,q)*1.05)}
  tagAt(s,t,262,ex,run?300:540)},
 // a big paper "?"; its lines land as cut strips on their own words
 async question(s,t){const q=s.n?back(P(t,s.a+.1,.3)):1,ex=EX(s,t,.35);B(S.q,30,t,540,(s.lines.length?400:470)-(1-q)*700-ex*900,Math.sin(t*6)*.05,s.lines.length?.8:1.02);
  s.lines.forEach((l,i)=>{const p=back(P(t,l.t-.04,.25));if(t<l.t-.04)return;const g=memo(`q${s.n}_${i}`,()=>tag(l.text,[C.tom,C.navy,C.teal][i%3],C.cream,Math.min(74,1500/l.text.length)));B(g,31+i,t,540+(i%2?26:-26)-ex*1100,690+i*112-(s.lines.length-1)*30+(1-p)*260,[-.03,.025,-.02][i%3],1)})},
 // the hub: a paper puppet holding everything on strings, its name in cut letters on the key word
 async hub(s,t){const y0=out(P(t,s.a+(s.n?.0:-1),.42)),ry=lerp(-330,338,s.n?back(P(t,s.a,.42)):1),live=t>s.a+.5,sw=k=>Math.sin((t-s.a)*5+k*2.1)*(live?1:0),hy=[ry+95+sw(0)*22,ry+95-sw(0)*22],hx=[290,790],T=s.tools.slice(0,4),n=T.length,ex=EX(s,t);
  c.save();c.translate(-ex*1200,0);
  T.forEach((q,k)=>{const at=s.a+.3+k*.16;if(t<at)return;const p=back(P(t,at,.25)),X=540+(k-(n-1)/2)*Math.min(300,880/n),Y=700+(k%2)*46+(live?sw(k)*13:0)+(1-p)*420,[a,b]=X<470?[hx[0],hy[0]]:X>610?[hx[1],hy[1]]:[540,ry+150];c.strokeStyle=C.navy;c.lineWidth=4;c.globalAlpha=clamp(p);c.beginPath();c.moveTo(a,b);c.lineTo(X,Y-40);c.stroke();c.globalAlpha=1;B(memo(`t${s.n}_${k}`,()=>tag(q.text,[C.navy,C.tom,C.teal,C.navyL][k%4],C.cream,Math.min(50,(1900/n)/q.text.length*.95+8))),33+k,t,X,Y,live?sw(k+1)*.05:0)});
  for(const sd of [-1,1]){const a=[540+sd*120,ry+92],b=[sd<0?hx[0]:hx[1],sd<0?hy[0]:hy[1]],an=Math.atan2(b[1]-a[1],b[0]-a[0]);put(S.arm,(a[0]+b[0])/2,(a[1]+b[1])/2,an,.85);put(S.hand,b[0],b[1],sd<0?2.2:-2.2+3.1)}
  B(S.body,40,t,540,ry+100,0,.86);const hd=Math.sin(t*4)*.035;B(S.head,41,t,540,ry-75,hd,.92);
  c.save();c.translate(540,ry-75);c.rotate(hd);const bl=(Math.floor(t*12)%22)==9;c.fillStyle=C.must;for(const e of [-58,58]){if(bl)c.fillRect(e-22,-6,44,8);else{c.beginPath();c.arc(e+Math.sin(t*2.2)*7,-4,21,0,7);c.fill()}}c.restore();
  if(s.title){const L=memo('a'+s.n,()=>{const z=Math.min(128,900/s.title.length*1.12);return s.title.toUpperCase().split('').map((ch,i)=>ch==' '?null:letter(ch,i,z))});const ws=L.map(q=>q?q.w0+8:46);let x=540-ws.reduce((a,b)=>a+b,0)/2-(s.last?0:inn(P(t,s.b-.36,.3))*1300);L.forEach((q,k)=>{const at=s.k+k*Math.min(.1,(s.b-s.k-.6)/L.length);if(q&&t>=at){const p=back(P(t,at,.25));B(q,60+k,t,x+q.w0/2,893-(1-p)*240,(h(k+3)-.5)*.16,1)}x+=ws[k]})}
  c.restore()},
 // anything else: a taped cream card with an image, a number, a list, big lines or the closing ask
 async panel(s,t){const e=IN(s,t,.38,back),ex=EX(s,t),k=memo('p'+s.n,()=>mk(860,540)),card0=memo('pc',()=>card(860,540,C.cream,null,14));panel(k[1],860,540,s,t,LOOK);const x=540+(1-e)*1100-ex*1200,[a,b,r]=boil(70,t);
  c.save();c.translate(x+a,556+b);c.rotate(r-.012+(1-e)*.3);put(card0,0,0);c.drawImage(k[0],-430,-270);put(S.tapeS,-405,-256,-.6);put(S.tapeS,405,-252,.6);c.restore()}
};
function tagAt(s,t,y,ex,x=540){if(!s.label)return;const g=memo('l'+s.n,()=>tag(s.label,C.navy,C.cream,Math.min(62,1300/s.label.length))),at=s.a+.12,p=back(P(t,at,.25));if(t>=at)B(g,6,t,x-ex*1100,y+(1-p)*200*(y>500?1:-1),-.035,1.05)}
LOOK.blank=()=>{c.save();c.beginPath();c.rect(0,0,W,851);c.clip();c.drawImage(S.bg,0,0);c.restore();credit(c,LOOK)};
export async function draw(t0){const t=st(t0),i=fi(t0);
 c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.filter='none';c.textAlign='left';c.textBaseline='alphabetic';c.drawImage(S.bg,0,0);
 const n=sceneAt(t0).n;for(const s of SCENES.slice(Math.max(0,n-1),n+1))if(t>=s.a-1/12&&(s.n==n||t<s.b+.32))await D[s.kind](s,t);
 // --- presenter: torn edge, raw footage, head in front of the paper
 const f=await full(i),m=await matte(i),X0=540-680*CS;
 const tear=o=>{c.beginPath();c.moveTo(-20,H+20);S.tear.forEach(([x,y])=>c.lineTo(x,y+o));c.lineTo(W+20,H+20);c.closePath()};
 c.save();c.shadowColor='rgba(40,20,0,.45)';c.shadowBlur=26;c.shadowOffsetY=-6;tear(-13);c.fillStyle=C.white;c.fill();c.restore();
 c.save();tear(-13);c.clip();c.globalCompositeOperation='multiply';c.fillStyle=grain;c.fillRect(0,SEAM-60,W,120);c.restore();
 c.save();tear(4);c.clip();c.imageSmoothingQuality='high';c.drawImage(f,X0,CY,1280*CS,720*CS);c.restore();
 c.save();c.beginPath();c.rect(0,0,W,SEAM+30);c.clip();c.shadowColor='rgba(40,20,0,.35)';c.shadowBlur=14;c.shadowOffsetX=5;c.shadowOffsetY=5;c.drawImage(m,X0,CY,1280*CS,720*CS);c.restore();
 // --- captions on a paper strip (a hub title replaces them)
 const cur=sceneAt(t0);if(!(cur.kind=='hub'&&cur.title&&t0>=cur.k-.1)){const g=cap(t0);if(mute(cur,g,t0)&&!window.COVERING&&cur.kind!='question'){credit(c,LOOK);return}const {ws}=g,z=fitCap(c,ws,q=>`${q}px Brush`,76,860),w=z.tw+84,x=540-w/2,age=t-st(g.s),y=905+[14,0][clamp(Math.floor(age*12),0,1)],[a,b,r]=boil(50,t,.5);
  c.save();c.translate(540+a,y+b);c.rotate(-.012+r);c.translate(-540,-y);const p=[];for(let k=0;k<=5;k++)p.push([x+(k%2?-9:0),y+52-k*21]);for(let k=0;k<=5;k++)p.push([x+w+(k%2?9:0),y-53+k*21]);piece(c,p,C.white,{sh:12,seed:g.a+2});
  let xx=540-z.tw/2;c.font=`${z.size}px Brush`;c.textBaseline='alphabetic';c.textAlign='left';for(const q of ws){c.fillStyle=t0>=q.s-.04?C.tomD:C.navy;c.fillText(q.w,xx,y+24);xx+=c.measureText(q.w).width+z.sp}c.restore()}
 credit(c,LOOK);
}

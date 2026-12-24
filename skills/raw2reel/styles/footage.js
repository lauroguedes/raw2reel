// your own footage: the clip itself is the material (code portrait, stills, grids), hard Swiss type, the split line moves.
import {W,H,N,SCENES,sceneAt,mute,panel,loadPanels,cap,credit,clamp,P,lerp,out,io,back,fi,full,matte,small,font,mk} from './common.js';
const K='#0A0A0A',Wt='#FFFFFF',R='#FF3A1D';let CAP=.8,cv,c;
const BS='Big',MO='Mono';
export async function init(canvas){cv=canvas;c=cv.getContext('2d');await Promise.all([font('Big','big-shoulders-display-900'),font('Mono','dm-mono-500')]);
 await loadPanels();c.font='1000px Big';CAP=c.measureText('H').actualBoundingBoxAscent/1000}
// ---- the footage as the source code of this film. cell 12x20
function fit(txt,w,maxH){c.font=`100px ${BS}`;const m=c.measureText(txt);let s=w/m.width*100;const cap=CAP;if(maxH&&s*cap>maxH)s=maxH/cap;return s}
function big(txt,x,y,s,col,al='left'){c.font=`${s}px ${BS}`;c.textAlign=al;c.textBaseline='alphabetic';c.fillStyle=col;c.fillText(txt,x,y)}
function mono(txt,x,y,s,col,al='left'){c.font=`${s}px ${MO}`;c.textAlign=al;c.textBaseline='alphabetic';c.fillStyle=col;c.fillText(txt,x,y)}
// draw footage into box; the hair top (src y70) at y0+pad
function foot(im,x,y,w,hh,s,cx=680,top=0){c.save();c.beginPath();c.rect(x,y,w,hh);c.clip();c.imageSmoothingQuality='high';c.drawImage(im,x+w/2-cx*s,y-top*s,1280*s,720*s);c.restore()}
function glyphs(m,x,y,w,hh,s,cx,top,t,ink,paper,cw=9,ch=14){
 const tx=src(),nx=Math.ceil(w/cw),ny=Math.ceil(hh/ch);const [k,g]=mk(nx,ny);g.fillStyle='#fff';g.fillRect(0,0,nx,ny);g.imageSmoothingQuality='high';g.drawImage(m,(w/2-cx*s)/cw,(-top*s)/ch,1280*s/cw,720*s/ch);
 const d=g.getImageData(0,0,nx,ny).data;c.save();c.beginPath();c.rect(x,y,w,hh);c.clip();c.fillStyle=paper;c.fillRect(x,y,w,hh);c.textAlign='left';c.textBaseline='top';
 const scr=Math.floor(t*12)*3;const F=[`400 15px ${MO}`,`17px ${MO}`,`20px ${BS}`];
 const L=[[],[],[],[]];
 for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const q=(j*nx+i)*4;let v=1-(d[q]*.3+d[q+1]*.59+d[q+2]*.11)/255;v=clamp((v-.12)*1.35);const hc=tx[(j*nx+i+scr*nx)%tx.length];if(hc==' ')continue;L[v<.10?0:v<.42?1:v<.72?2:3].push([hc,x+i*cw,y+j*ch,v])}
 c.fillStyle=ink;
 c.font=`10px ${MO}`;c.globalAlpha=.20;for(const [a,b,e] of L[0])c.fillText(a,b,e+2);
 c.font=`12px ${MO}`;c.globalAlpha=.62;for(const [a,b,e] of L[1])c.fillText(a,b,e+1);
 c.font=`14px ${MO}`;c.globalAlpha=1;for(const [a,b,e] of L[2])c.fillText(a,b,e);
 c.globalAlpha=1;for(const [a,b,e] of L[3]){c.fillRect(b,e,cw+.5,ch+.5)}c.fillStyle=paper;c.font=`11px ${MO}`;c.globalAlpha=.7;for(const [a,b,e] of L[3])c.fillText(a,b+1,e+2);
 c.restore()}
const crops=(x,y,w,hh,l,col,lw=7)=>{c.strokeStyle=col;c.lineWidth=lw;for(const [a,b,p,q] of [[x,y,1,1],[x+w,y,-1,1],[x,y+hh,1,-1],[x+w,y+hh,-1,-1]]){c.beginPath();c.moveTo(a+p*l,b);c.lineTo(a,b);c.lineTo(a,b+q*l);c.stroke()}};
const tc=t=>`${String(Math.floor(t)).padStart(2,'0')}.${String(Math.floor(t*100)%100).padStart(2,'0')}`;
export const LOOK={disp:'Big',body:'Mono',fg:K,dim:'#6a6a6a',accent:R,on:Wt,r:0,upper:1,items:'disp',coverSize:420,coverMax:900,lead:.92,plate:[K,R],plateInk:[Wt,Wt],credit:['27px Mono','rgba(10,10,10,.8)',0,64,190]};
export const SOUND={code:[['keys','a',0,.05,'scene'],['sub','k',0,.30]],clock:[['ticking','a',.05,.10,'run'],['brake','k',-.06,.16]],photo:[['polaroid','k',-.02,.22,.25],['sub','k',0,.28]],frames:[['burst','a',0,.08,.9],['thunk','k',-.4,.12],['sub','k',0,.26]],question:[['thunk','i',0,.16]],hub:[['sub','a',0,.26],['keys','k',0,.10,.5]],panel:[['thunk','a',0,.12],['sub','k',0,.2]]};
const src=()=>src0||=[glyphs,foot,low,...Object.values(D)].map(f=>f.toString()).join(' ').replace(/\s+/g,' ');let src0;
function low(im,S){const s=Math.max(1.42,(H-S)/(720-44));foot(im,0,S,W,H-S,s,680,44)}
// each scene says where the cut between the two pictures is: y0 while it lasts, and draws above it
const LINE={code:()=>960,clock:(s,t)=>!s.run&&t>=s.k?lerp(960,1000,io(P(t,s.k,.08))):960,photo:()=>960,frames:()=>960,question:()=>700,hub:()=>960,panel:()=>960};
const inkOf=(s,t)=>s.kind=='question'||(s.kind=='clock'&&!s.run&&t>=s.k)||s.kind=='hub'||(s.kind=='frames'&&t>=s.k-.42)?1:0;
const D={
 // a mirror of the speaker made of the film's own source; on the key word the code floods over the real footage and "word" lands on it
 async code(s,t,S,f,i){const m=await matte(i);glyphs(m,0,0,W,960,1.42,680,-86,t,K,Wt);low(f,960);const fl=io(P(t,s.k,.16))*(1-io(P(t,s.b-.2,.2)));if(fl>0){const y=lerp(960,1920,fl);c.save();c.beginPath();c.rect(0,960,W,y-960);c.clip();glyphs(m,0,960,W,960,1.42,680,44,t,K,Wt);c.restore();c.fillStyle=R;c.fillRect(0,y-7,W,14);if(s.word){const w=s.word.toUpperCase(),z=fit(w,W-128,430),p=out(P(t,(s.wordT??s.k)+.02,.1));if(p>0)big(w,64,1010+(1-p)*160,z,R)}}},
 // seconds as wide as the frame; it stops dead on the key word and the frame inverts
 async clock(s,t,S,f){const fr=!s.run&&t>=s.k,ft=fr?s.k:t,fg=fr?Wt:K;c.fillStyle=fr?K:R;c.fillRect(0,0,W,S);const e=out(P(t,s.a,.16)),z=fit('00.00',W-128),y=262+z*CAP;c.save();c.beginPath();c.rect(0,0,W,S);c.clip();
  c.font=`${z}px ${BS}`;const dw=c.measureText('0').width,pw=c.measureText('.').width;let x=64;for(const ch of tc(ft)){const w=ch=='.'?pw:dw;c.textAlign='center';c.textBaseline='alphabetic';c.fillStyle=fg;c.fillText(ch,x+w/2,y+(1-e)*-200);x+=w}
  for(let k=0;k<30;k++){const on=k<=Math.floor(ft*30)%30;c.fillStyle=on?fg:(fr?'#3a3a3a':'rgba(0,0,0,.25)');c.fillRect(64+k*32,y+38,18,on?74:40)}
  if(s.label)mono(s.label,64,y+172,Math.min(40,1500/s.label.length),fr?R:fg);c.restore();low(f,S)},
 // one still of this very moment, slammed in with crop marks on the key word (live until then)
 async photo(s,t,S,f){c.fillStyle=Wt;c.fillRect(0,0,W,S);const bx=64,by=236,bw=W-128,bh=S-236-252,shot=t>=s.k,im=shot?await full(fi(s.k)):f,k=shot?lerp(1.12,1,back(P(t,s.k,.2))):1,w=bw*k,hh=bh*k;foot(im,W/2-w/2,by+bh/2-hh/2,w,hh,.84*k,680,24);crops(bx-22,by-22,bw+44,bh+44,64,shot?R:K,9);if(shot||s.label)mono(shot?`frame-${String(fi(s.k)).padStart(4,'0')}.jpg`:s.label,64,by+bh+62,34,K);low(f,S);if(shot&&t<s.k+.07){c.fillStyle=Wt;c.fillRect(0,0,W,H)}},
 // 4, 16, 64 pictures of the speaker; on the key word they lock into the very footage below
 async frames(s,t,S,f){const lock=s.k-.42;if(t<lock){c.fillStyle=Wt;c.fillRect(0,0,W,S);const L=lock-s.a,t2=s.a+L*.56,t4=s.a+L*.75,G=t<t2?2:t<t4?4:8,bx=64,by=236,bw=W-128,bh=S-236-252,gp=G==2?14:G==4?9:6,cw=(bw-gp*(G-1))/G,chh=(bh-gp*(G-1))/G,st=G==2?s.a:G==4?t2:t4,per=G==2?Math.min(.24,L*.12):G==4?.02:.006;
   for(let k=0;k<G*G;k++){const at=st+k*per;if(t<at)continue;const q=fi(Math.max(0,s.a-.3)+k*(G==8?2:G==4?3:4)/30),im=await small(q),x=bx+(k%G)*(cw+gp),y=by+Math.floor(k/G)*(chh+gp);c.save();c.beginPath();c.rect(x,y,cw,chh);c.clip();const z=Math.max(cw/360,chh/320);c.drawImage(im,x+cw/2-180*z,y+chh*.5-160*z,360*z,320*z);if(t-at<.07){c.fillStyle=R;c.fillRect(x,y,cw,chh)}c.restore();if(G<8)mono(String(q).padStart(4,'0'),x+10,y+(G==2?38:28),G==2?30:20,Wt)}
  }else{c.fillStyle=K;c.fillRect(0,0,W,S);if(t<s.k){const cw=W/8,chh=S/8;for(let k=0;k<64;k++){const im=await small(fi(Math.max(0,t-(63-k)/90))),x=(k%8)*cw,y=Math.floor(k/8)*chh,z=Math.max(cw/360,chh/320)*1.02;c.save();c.beginPath();c.rect(x,y,cw,chh);c.clip();c.drawImage(im,x+cw/2-180*z,y+chh/2-160*z,360*z,320*z);c.restore()}}else foot(f,0,0,W,S,1.55*(1+.05*(1-out(P(t,s.k,.2)))),680,0)}
  low(f,S);if(t>=s.k){const w=P(t,s.k,s.b-s.k)*W;c.fillStyle=R;c.fillRect(0,S-9,w,18);c.beginPath();c.arc(w,S,20,0,7);c.fill()}},
 // the whole frame turns red, the speaker steps in front of the words
 async question(s,t,S,f,i){c.fillStyle=R;c.fillRect(0,0,W,H);let y=250;const room=s.lines.length>2?480:610,L=(s.lines.length?s.lines:[{text:'?',t:s.a}]).map(l=>({...l,T:l.text.toUpperCase()}));let zs=L.map(l=>fit(l.T,W-128,430));const tot=zs.reduce((a,z)=>a+z*CAP+42,0),q=Math.min(1,room/tot);L.forEach((l,k)=>{const z=zs[k]*q;y+=z*CAP;if(t>=l.t-.03||(!s.n&&!k)){const p=s.n||k?out(P(t,l.t-.03,.14)):1;big(l.T,64,y+(1-p)*90,z,K)}y+=42});const m=await matte(i),v=1.75;c.imageSmoothingQuality='high';c.drawImage(m,540-680*v,H-720*v,1280*v,720*v)},
 // the answer is typed as wide as the frame, with the film's own frame counter under it
 async hub(s,t,S,f,i){c.fillStyle=K;c.fillRect(0,0,W,S);const ws=(s.title||'THE HUB').toUpperCase().split(' '),L=ws.length>1?[ws.slice(0,-1).join(' '),ws.at(-1)]:['',ws[0]],all=L[0]?L[0]+' '+L[1]:L[1],n0=Math.floor((t-s.k+.04)/Math.min(.08,(s.b-s.k-.3)/all.length))+1,typed=t<s.k-.04?'':all.slice(0,n0),l1=L[0]?typed.slice(0,L[0].length):'',l2=typed.slice(L[0]?L[0].length+1:0),z0=fit(L[1],W-128,430),zz=L[0]?Math.min(z0*.62,fit(L[0],W-128)):0,zk=Math.min(1,(S-130-276)/((z0+zz)*CAP)),z=z0*zk,z1=zz*zk,y1=236+z1*CAP,y2=y1+z*CAP+(z1?40:60);if(l1)big(l1,58,y1,z1,Wt);if(l2)big(l2,58,y2,z,Wt);
  if((Math.floor(t*2.6)%2==0||t<s.k+.8)&&l2.length<L[1].length){const on2=!L[0]||typed.length>L[0].length,cz=on2?z:z1;c.font=`${cz}px ${BS}`;const w=c.measureText(on2?l2:l1).width;c.fillStyle=R;c.fillRect(66+w+(w?14:0),(on2?y2:y1)-cz*CAP,cz*.30,cz*CAP)}
  mono(`frame ${String(i+1).padStart(3,'0')} / ${N}`,64,S-70,34,R);const T=s.tools.slice(0,3),a=Math.floor(t*5)%Math.max(1,T.length);if(t>s.a+.4){let x=W-64;[...T].reverse().forEach((q,r)=>{const k=T.length-1-r;mono(q.text,x,S-70,28,k==a||i==N-1?Wt:'#7a7a7a','right');x-=c.measureText(q.text).width+34})}
  c.fillStyle='#2a2a2a';c.fillRect(0,S-14,W,14);c.fillStyle=R;c.fillRect(0,S-14,W*(i+1)/N,14);low(f,S)},
 // image, number, list, big lines or the closing ask, on white, hard edges
 async panel(s,t,S,f){c.fillStyle=Wt;c.fillRect(0,0,W,S);const k=PAN[s.n]??=mk(W-60,S-370);panel(k[1],W-60,S-370,s,t,LOOK);const e=s.n?out(P(t,s.a,.14)):1;c.drawImage(k[0],30,206+(1-e)*120);low(f,S)}
};
const PAN={};LOOK.blank=()=>{const s=SCENES[0].kind;c.fillStyle={question:R,clock:R,hub:K}[s]||Wt;c.fillRect(0,0,W,960);credit(c,LOOK)};
export async function draw(t){const i=fi(t),s=sceneAt(t),f=await full(i);c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.filter='none';c.fillStyle=Wt;c.fillRect(0,0,W,H);
 // the cut itself is the instrument: it slides from one scene's line to the next
 const prev=SCENES[s.n-1];let S=LINE[s.kind](s,t);if(prev&&t<s.a+.2)S=lerp(LINE[prev.kind](prev,s.a-.001),S,io(P(t,s.a,.2)));await D[s.kind](s,t,S,f,i);
 // seam captions: one hard band, only where the frame is not already type
 const flood=s.kind=='code'&&t>s.k&&t<s.b,typed=s.kind=='hub'&&t>=s.k-.1;
 if(!(s.kind=='question'&&s.lines.length)&&!flood&&!typed&&!mute(s,cap(t,.1),t)){const g=cap(t,.1),z=118,tx=g.ws.map(w=>w.w.replace(/[.,]$/,'')).map(w=>/^[a-z]+$/.test(w)&&/^ffmpeg$/i.test(w)?w:w.toUpperCase());c.font=`${z}px ${BS}`;const sp=c.measureText(' ').width*1.1,w0=tx.reduce((a,b)=>a+c.measureText(b).width,0)+sp*(tx.length-1),q=Math.min(1,(W-184)/w0),p=out(P(t,g.s,.09)),x=64,y=S-128;c.save();const bw=(w0*q+56)*p;c.fillStyle=(s.kind=='clock'&&(s.run||t<s.k))?K:R;c.fillRect(x,y,bw,128);c.beginPath();c.rect(x,y,bw,128);c.clip();let xx=x+28;c.font=`${z*q}px ${BS}`;tx.forEach((v,k)=>{c.globalAlpha=t>=g.ws[k].s-.05?1:.38;big(v,xx,y+64+z*q*CAP/2,z*q,Wt);xx+=c.measureText(v).width+sp*q});c.restore()}
 credit(c,{credit:[LOOK.credit[0],inkOf(s,t)&&s.kind!='question'?'rgba(255,255,255,.85)':LOOK.credit[1],0,64,190]});
}

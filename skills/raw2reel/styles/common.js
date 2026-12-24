// Shared by the five split styles: clip frames, word cues, scenes, captions, panel content, sound cues.
// Data comes from data.js (written by `r2r build` from r2r/story.json): window.STORY, window.CLIP, window.WORDS, in seconds of the cut.
// The clip is normalised by scripts/py/clip.py: 1280x720, face centre x=680, hair top y=70, chin y=540, whatever was recorded.
const S=window.STORY,CL=window.CLIP;
export const W=1080,H=1920,FPS=CL.fps,N=CL.n,DUR=N/FPS+(S.hold||0),COVER=S.cover?S.coverSec:0,CREDIT=S.handle||'';
export const WORDS=window.WORDS.map((w,i,a)=>({w:w[0],s:w[1],e:w[2]??(a[i+1]?.[1]??DUR)}));
export const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
export const P=(t,a,d)=>clamp((t-a)/d);
export const lerp=(a,b,k)=>a+(b-a)*k;
export const out=k=>1-Math.pow(1-k,3),inn=k=>k*k*k,io=k=>k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2;
export const smooth=k=>{k=clamp(k);return k*k*k*(k*(k*6-15)+10)};
export const back=k=>{const c=1.9;return 1+(c+1)*Math.pow(k-1,3)+c*Math.pow(k-1,2)};
export const spring=(x,f=2.2,z=.42)=>x<=0?0:1-Math.exp(-z*f*2*Math.PI*x)*Math.cos(f*2*Math.PI*Math.sqrt(1-z*z)*x);
export function rng(s){return()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
export const h=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x)};
export const fi=t=>clamp(Math.floor(t*FPS+1e-4),0,N-1);

// ---------- files, relative to r2r/film/
const pad=i=>String(i).padStart(4,'0'),cache=new Map();
export async function img(url){if(cache.has(url))return cache.get(url);const im=new Image();im.src=url;await im.decode().catch(()=>{throw Error('cannot load '+url)});const b=await createImageBitmap(im);cache.set(url,b);
 const big=[...cache.keys()].filter(k=>/clip\/[fm]\//.test(k));if(big.length>24){cache.get(big[0]).close();cache.delete(big[0])}return b}
export const full=i=>img(`../media/clip/f/${pad(i)}.jpg`),matte=i=>img(`../media/clip/m/${pad(i)}.webp`),small=i=>img(`../media/clip/s/${pad(i)}.jpg`),seg=i=>CL.cuts.findLastIndex(q=>i>=q),plate=i=>img(`../media/clip/plate-${seg(i)}.jpg`);
export async function font(name,file){const f=new FontFace(name,`url(fonts/${file}.woff2)`);await f.load();document.fonts.add(f)}
export function mk(w,hh){const c=new OffscreenCanvas(w,hh);return [c,c.getContext('2d',{willReadFrequently:false})]}
export function rr(c,x,y,w,hh,r){c.beginPath();c.roundRect(x,y,w,hh,r)}
export function clip(c,im,x,y,w,hh,scale,cx=680,cy=360){c.save();c.beginPath();c.rect(x,y,w,hh);c.clip();c.imageSmoothingQuality='high';c.drawImage(im,x+w/2-cx*scale,y+hh/2-cy*scale,1280*scale,720*scale);c.restore()}

// ---------- scenes. a = start, k = the scene's big moment ("hit"), b = end, all in seconds of the cut
const timed=(l,s)=>(l||[]).map((q,k,a)=>{const t=q.t??s.k+(s.b-.45-s.k)*(a.length>1?k/a.length:0);return{...q,t:!k&&t-s.a<.2?s.a:t}});   // the first one never leaves the scene empty for a frame
export const SCENES=S.scenes.map((s,n)=>({...s,n,i0:Math.max(0,WORDS.findIndex(w=>w.e>s.at)),a:n?s.at-.1:0}));
// type behind the speaker needs the speaker below; there is no inverted question
SCENES.forEach((s,n)=>{if(s.kind=='question')delete s.split;s.b=SCENES[n+1]?.a??DUR;s.last=n==SCENES.length-1;s.k=s.hit??s.a+Math.min(1.1,(s.b-s.a)*.45);s.lines=timed(s.lines,s);s.items=timed(s.items,s);s.tools=s.tools||[]});
export const sceneAt=t=>SCENES.findLast(s=>t>=s.a)||SCENES[0];
// 0 = the speaker is below, 1 = above; "split":"above" on a scene moves the graphics under the speaker (orbit and swarm)
export const swap=(t,d=.82,ease=smooth)=>SCENES.reduce((v,s,n)=>n?v+((s.split=='above')-(SCENES[n-1].split=='above'))*ease(P(t,s.a-.1,d)):v,+(SCENES[0].split=='above'));
// seconds inside the graphics: a clock scene holds them from its key word to its end (or to the flash of a following photo scene)
export const holdEnd=s=>SCENES[s.n+1]?.kind=='photo'?SCENES[s.n+1].k:s.b;
export const held=t=>SCENES.reduce((v,s)=>s.kind=='clock'&&!s.run&&t>s.k?v-(Math.min(t,holdEnd(s))-s.k):v,t);

// ---------- captions: groups of 2-3 short words, cut at punctuation and pauses, never after a word that leans on the next. "captions":[[0,2],[3,4]] in the story overrides
export const CAPS=S.captions||(()=>{const g=[],max=S.captionChars??15,weak=/^(a|an|the|this|that|these|my|your|our|his|her|its|of|to|in|on|for|and|or|but|is|are|was|at|by|with|from|as|i|i'?ll|i'?m|it|you|we|they|every|each|no|not|so)$/i;
 const split=(a,b)=>{const best=[[0,null]];for(let j=a;j<=b;j++){let m=[1e9,null];for(let i=Math.max(a,j-2);i<=j;i++){const T=WORDS.slice(i,j+1).map(w=>w.w).join(' ');if(i<j&&T.length>max)continue;const c=best[i-a][0]+1+(i==j?T.length<9?3:1:0)+(j<b&&weak.test(WORDS[j].w)?2:0);if(c<m[0])m=[c,i]}best.push(m)}const o=[];for(let j=b;j>=a;){const i=best[j-a+1][1];o.unshift([i,j]);j=i-1}return o};
 let a=0;WORDS.forEach((w,i)=>{const nx=WORDS[i+1];if(!nx||/[.,?!:;]$/.test(w.w)||nx.s-w.s>1.1||SCENES.some(s=>s.i0==i+1)){g.push(...split(a,i));a=i+1}});return g})();
export const cap=(t,lead=.06)=>{const g=CAPS.findLast(([a])=>t>=WORDS[a].s-lead)||CAPS[0];return{a:g[0],first:g==CAPS[0],s:g==CAPS[0]?-9:WORDS[g[0]].s-lead,ws:WORDS.slice(g[0],g[1]+1)}};
// moments without a caption: big type is on screen, the words are about to land as a hub title, or the caption belongs to a scene that had none
const big=s=>s&&(s.kind=='question'&&s.lines.length||s.kind=='hub'&&s.title),bare=w=>w.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
export const mute=(s,g,t)=>window.COVERING||s.kind=='question'&&s.lines.length>0||big(SCENES[s.n-1])&&g.a<s.i0||s.kind=='hub'&&s.title&&t<s.k&&g.ws.every(w=>s.title.split(' ').some(x=>bare(x)==bare(w.w)));
// caption size that always fits the width
export function fitCap(c,ws,font,size,max){c.font=font(size);const m=()=>ws.reduce((q,w)=>q+c.measureText(w.w).width,0)+c.measureText(' ').width*(ws.length-1);const w=m();if(w>max){size*=max/w;c.font=font(size)}return{size,tw:m(),sp:c.measureText(' ').width}}
export function fit(c,txt,font,size,max){c.font=font(size);const w=c.measureText(txt).width;if(w>max){size*=max/w;c.font=font(size)}return size}

// captions of the two dark styles: words focus in on the edge of the speaker window; a hub title takes their place, bigger
export function captionsBig(c,t,s,y,font,size,track,bigSize,blur,sh){const title=s.kind=='hub'&&s.title&&t>=s.k-.07,g=cap(t,.08);if(title?window.COVERING:mute(s,g,t))return;const ws=title?s.title.split(' ').map((w,i,a)=>({w,s:s.k+i*Math.min(.16,.5/a.length)})):g.ws;let z=title?bigSize:size;const set=()=>{c.font=font(z);c.letterSpacing=z*track+'px'};c.save();c.textAlign='left';c.textBaseline='alphabetic';set();const mw=()=>ws.reduce((a,q)=>a+c.measureText(q.w).width,0)+c.measureText(' ').width*(ws.length-1);const w0=mw();if(w0>W-150){z*=(W-150)/w0;set()}const sp=c.measureText(' ').width;let x=540-mw()/2;
 for(const q of ws){const e=g.first&&!title?1:out(P(t,q.s-.07,.26)),ww=c.measureText(q.w).width;if(e>0){c.save();c.globalAlpha=e;c.filter=e<1?`blur(${(1-e)*14}px)`:'none';c.shadowColor=`rgba(0,0,0,${sh})`;c.shadowBlur=blur;c.fillStyle='#fff';c.fillText(q.w,x,y+(1-e)*22);c.restore();set()}x+=ww+sp}c.letterSpacing='0px';c.restore()}

// ---------- content
export const CODE=l=>l&&l.length?l:['async function draw(t) {','  const i = floor(t * 30)','  frame = video[i]','  layer.x = move(t)','  render(scene, camera)','}'];
export function codeText(g,l,x,y,cols,max=1e9){let k=0;for(const p of l.split(/([()=.,\[\]{}"'<>:;]+)/)){const col=/^\s*\/\//.test(l)?cols[3]??cols[2]:k%2?cols[2]:/\d/.test(p)?cols[3]??cols[1]:k==0?cols[0]:cols[1];if(x<max){g.fillStyle=col;g.fillText(p,x,y)}x+=g.measureText(p).width;k++}return x}
// what a "panel" scene shows, drawn into any box in the style's own fonts and colours.
//  image: "assets/x.png" (+ caption) | number: {from,to,unit,decimals} (+ label) | items: [..] revealed on their words | lines: [..] big type | ask: true
export async function loadPanels(){for(const s of SCENES)if(s.image)s.im=await img(s.image)}
export function panel(g,w,hh,s,t,L){const m=w*.07;g.save();g.clearRect(0,0,w,hh);if(L.bg){g.fillStyle=L.bg;g.fillRect(0,0,w,hh)}g.textBaseline='alphabetic';g.textAlign='left';const D=q=>`${q}px ${L.disp}`,B=q=>`${q}px ${L.body}`;let y=m;
 if(s.title){const z=fit(g,s.title,B,w*.068,w-m*2);y+=z*.8;g.fillStyle=L.dim;g.fillText(s.title,m,y);y+=z*.7}
 if(s.im){const pop=s.hit==null||s.hit-s.a<.25?1:out(P(t,s.hit-.08,.26));if(pop<=0){g.restore();return}g.globalAlpha=pop;const ch=s.caption?w*.085:0,W0=w-m*2,H0=hh-y-m-ch,k=Math.min(W0/s.im.width,H0/s.im.height),iw=s.im.width*k,ih=s.im.height*k,x=(w-iw)/2,yy=y+(H0-ih)/2;g.imageSmoothingQuality='high';g.save();rr(g,x,yy,iw,ih,L.r??16);g.clip();g.drawImage(s.im,x,yy,iw,ih);g.restore();if(s.caption){fit(g,s.caption,B,w*.05,W0);g.textAlign='center';g.fillStyle=L.fg;g.fillText(s.caption,w/2,hh-m*.9)}}
 else if(s.number){const q=s.number,t0=s.a+(L.countAt??.25),p=out(P(t,t0,Math.max(.35,s.k+.15-t0))),v=lerp(q.from??0,q.to,p).toFixed(q.decimals??0).replace(/\B(?=(\d{3})+(?!\d))/g,q.decimals?'':',')+(q.unit??''),full=Number(q.to).toFixed(q.decimals??0)+(q.unit??'');const lab=s.label?w*.1:0,z=fit(g,full+(String(q.to).length>3?',':''),D,Math.min(hh*.62,(hh-m-lab-y)*1.08),w-m*2);g.textAlign='center';g.fillStyle=p>=1?L.accent:L.fg;g.fillText(v,w/2,(y+hh-m-lab)/2+z*.35);if(s.label){fit(g,s.label,B,w*.082,w-m*2);g.fillStyle=L.fg;g.fillText(s.label,w/2,hh-m)}}
 else if(s.ask){const chips=s.chips||['Follow','Share','Comment'],z=fit(g,CREDIT||s.title||'',D,w*.16,w-m*2);g.textAlign='center';g.fillStyle=L.fg;g.fillText(CREDIT||'',w/2,hh*.42+z*.3);const cw=(w-m*2-m*.6*(chips.length-1))/chips.length,chh=hh*.2;chips.forEach((q,i)=>{const p=back(P(t,Math.max(s.a+.35,(s.items[i]?.t??s.a+.4+i*.18)),.28));if(p<=0)return;const x=m+i*(cw+m*.6)+cw/2,yy=hh-m-chh/2;g.save();g.translate(x,yy);g.scale(p,p);g.fillStyle=L.accent;rr(g,-cw/2,-chh/2,cw,chh,L.r??chh/2);g.fill();const zz=fit(g,q,B,chh*.42,cw*.82);g.fillStyle=L.on;g.fillText(q,0,zz*.35);g.restore()})}
 else{const l=s.items.length?s.items:s.lines,num=s.items.length&&!s.plain,row=(hh-y-m)/Math.max(1,l.length),font=s.items.length&&L.items!='disp'?B:D;let z=Math.min(row*(s.items.length?.56:.86),w*.2);for(const q of l)z=Math.min(z,fit(g,q.text,font,z,w-m*2-(num?z*1.5:0)));l.forEach((q,i)=>{const p=out(P(t,q.t-.06,.24));if(p<=0)return;const yy=y+row*(i+.5)+z*.35;g.globalAlpha=p;if(num){g.fillStyle=L.accent;g.beginPath();g.arc(m+z*.5,yy-z*.35,z*.52,0,7);g.fill();g.fillStyle=L.on;g.font=B(z*.62);g.textAlign='center';g.fillText(q.mark??i+1,m+z*.5,yy-z*.13);g.textAlign='left'}g.font=font(z);g.fillStyle=L.fg;g.fillText(q.text,m+(num?z*1.5:0)+(1-p)*30,yy);g.globalAlpha=1})}
 g.restore()}

// ---------- cover: the first second, frame 0 of the film with the hook set big over the graphics half
export function cover(c,L){c.save();c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.filter='none';L.blank?.();c.textAlign='left';c.textBaseline='alphabetic';const F=q=>`${q}px ${L.disp}`,x=72,l=S.cover,zs=l.map(q=>fit(c,L.upper?q.toUpperCase():q,F,L.coverSize??220,W-x*2));const top=CREDIT?250:190,z=Math.min(...zs,((L.coverMax??830)-top)/((l.length-1)*(L.lead??1.02)+.95)),gap=z*(L.lead??1.02),y0=top+z*.75;
 if(L.scrim){const g=c.createLinearGradient(0,0,0,960);g.addColorStop(0,L.scrim);g.addColorStop(.72,L.scrim);g.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=g;c.fillRect(0,0,W,960);credit(c,L)}
 l.forEach((q,i)=>{c.font=F(z);const T=L.upper?q.toUpperCase():q,w=c.measureText(T).width,y=y0+i*gap;if(L.plate){c.fillStyle=i%2?L.plate[1]:L.plate[0];rr(c,x-26,y-z*.86,w+52,z*Math.min(1.08,L.lead??1.02),L.r??0);c.fill();c.fillStyle=L.plateInk[i%2]}else c.fillStyle=i==l.length-1?L.accent:L.fg;c.fillText(T,x,y)});c.restore()}
export function credit(c,L){if(!CREDIT)return;c.save();c.font=L.credit[0];c.textAlign='right';c.textBaseline='alphabetic';if(L.credit[2]){c.shadowColor='rgba(0,0,0,.6)';c.shadowBlur=13}c.fillStyle=L.credit[1];c.fillText(CREDIT,W-(L.credit[3]??72),L.credit[4]??152);c.restore()}

// ---------- sound cues: each style maps kind -> [[sound, anchor, offset, gain, length?], ...]; anchors: a start, k the hit, b end, i every item
export function cues(map,level=1){const o=[];for(const s of SCENES)for(const[f,q,d,g,l]of map[s.kind]||[]){const T=q=='i'?(s.items.length?s.items:s.lines.length?s.lines:s.tools.map((x,i)=>({t:s.a+.3+i*.16}))).map(x=>x.t):[s[q]];T.forEach(x=>{const a=Math.max(0,x+d);if(a>s.b-.05&&!s.last)return;const len=l=='scene'?s.b-a:l=='run'?(s.run?s.b:s.k+.1)-a:l&&Math.min(l,s.b-a+.15);o.push({type:f,t:+(COVER+a).toFixed(3),gain:+(g*level*6).toFixed(3),...(l?{len:+Math.max(.1,len).toFixed(2)}:{})})})}
 return o.sort((a,b)=>a.t-b.t)}
// while a clock is held the music is held too
export const HOLDS=SCENES.filter(s=>s.kind=='clock'&&!s.run).map(s=>[+(COVER+s.k).toFixed(3),+(COVER+holdEnd(s)).toFixed(3)]);

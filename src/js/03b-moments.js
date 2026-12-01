/* ---------------- Moments inside clips ----------------
   A clip isn't one shot. Someone walking to the pool edge, winding up, jumping, in the air and hitting the water is five
   different shots for an editor: the jump belongs on the drop, the wind-up on the build, the ripples on the quiet bar.
   So every clip is watched from start to finish (movement measured six times a second, the same measure cut-on-action
   uses) and split into moments:
     burst   - action that rises to a peak and falls away (a jump, a splash, a turn, a hit): its onset, peak and end
     build   - movement growing over a second or more
     flow    - steady movement (a walk, a drive, a pan)
     settle  - movement dying away
     still   - almost nothing moves
   Cuts inside the source split it into scenes first; no moment crosses one. Shots are then chosen from moments: a loud
   beat or a drop asks for a burst, cut so its peak lands just after the cut; a build asks for a build; quiet bars for
   still or settling moments; long takes for flow. A shot never cuts away just before a peak, or joins after it's over.
   Watching runs in the background (fast, playing the clip silently at 4× where the phone allows) and is kept per file,
   so a clip is only ever watched once. */
const MOM_FPS=6, MOM_V=1;
function momKey(c){ return c.name+"|"+(c.file?c.file.size:0); }
function momStore(){ if(S._momStore) return S._momStore; let m=null; try{ m=JSON.parse(localStorage.getItem("beatsplicerMotion")||"null"); }catch(e){} return (S._momStore=(m&&m.v===MOM_V&&m.k)?m:{v:MOM_V,k:{}}); }
let _momSaveT=0; function saveMomSoon(){ clearTimeout(_momSaveT); _momSaveT=setTimeout(()=>{ try{ const m=momStore(), ks=Object.keys(m.k); if(ks.length>4000) ks.slice(0,ks.length-4000).forEach(k=>delete m.k[k]); localStorage.setItem("beatsplicerMotion",JSON.stringify(m)); }catch(e){} },1500); }
/* motion track <-> text: one byte per 1/6 s, value ×4 (0-63.75) */
function momPack(arr){ let s=""; for(const v of arr) s+=String.fromCharCode(Math.max(0,Math.min(255,Math.round(v*4)))); return btoa(s); }
function momUnpack(b){ const s=atob(b), a=new Float32Array(s.length); for(let i=0;i<s.length;i++) a[i]=s.charCodeAt(i)/4; return a; }
/* the clip's motion track: from the store, or what's been measured (cut-on-action fills the same map) */
function momTrack(c){ if(c._mt) return c._mt; if(!c.samples||c.kind==="image") return null; const st=momStore().k[momKey(c)];
  if(st){ c._mt=momUnpack(st); c._act=c._act||new Map(); c._mt.forEach((v,k)=>{ if(!c._act.has(k)) c._act.set(k,v); }); return c._mt; } return null; }
function momHave(c){ return !!momTrack(c); }
/* ---- splitting a track into moments ---- */
function momScale(){ if(S._momScaleG===S._catGen&&S._momScale) return S._momScale; const all=[]; S.clips.forEach(c=>{ const t=momTrack(c); if(t) for(let i=0;i<t.length;i+=2) if(t[i]<34) all.push(t[i]); });
  all.sort((a,b)=>a-b); const p90=all.length>20?all[Math.floor(all.length*0.9)]:8; S._momScaleG=S._catGen; return (S._momScale=Math.max(3,p90)); }
function clipMoments(c){ const t=momTrack(c); if(!t||t.length<3) return null; const sc=momScale(); if(c._mom&&c._momSc===sc&&c._momN===t.length) return c._mom;
  const n=t.length, cut=[]; for(let k=0;k<n;k++) if(t[k]>34) cut.push(k); const isCut=new Set(cut);
  const med=k=>{ const a=t[Math.max(0,k-1)], b=t[k], d=t[Math.min(n-1,k+1)]; return Math.max(Math.min(a,b),Math.min(Math.max(a,b),d)); };
  const e=new Float32Array(n); for(let k=0;k<n;k++) e[k]=isCut.has(k)?0:Math.min(1.5,med(k)/sc);
  const sm=new Float32Array(n); for(let k=0;k<n;k++){ let s=0,w=0; for(let j=-1;j<=1;j++){ const i=k+j; if(i<0||i>=n||isCut.has(i)) continue; s+=e[i]*(j?0.5:1); w+=j?0.5:1; } sm[k]=w?s/w:0; }
  const T=k=>+(k/MOM_FPS).toFixed(2), out=[];
  const scenes=[]; { let a=0; cut.forEach(k=>{ if(k-a>=3) scenes.push([a,k]); a=k+1; }); if(n-a>=3) scenes.push([a,n]); }
  for(const [s0,s1] of scenes){ const seg=[...sm.slice(s0,s1)].sort((a,b)=>a-b), base=seg[Math.floor(seg.length*0.3)]||0, bursts=[];
    for(let k=s0+1;k<s1-1;k++){ const v=sm[k]; if(v<0.3||v<sm[k-1]||v<sm[k+1]) continue; let lo=v,ro=v; for(let j=Math.max(s0,k-9);j<k;j++) lo=Math.min(lo,sm[j]); for(let j=k+1;j<=Math.min(s1-1,k+9);j++) ro=Math.min(ro,sm[j]);
      const prom=v-Math.max(lo,ro); if(prom<0.16||v<Math.max(0.3,base*1.5)) continue; if(bursts.length&&k-bursts[bursts.length-1].p<4){ const b=bursts[bursts.length-1]; if(v>sm[b.p]) b.p=k; continue; } bursts.push({p:k,lo:Math.min(lo,ro)}); }
    let prevEnd=s0; bursts.forEach(b=>{ const pk=sm[b.p], lv=b.lo; let a=b.p, z=b.p; while(a>Math.max(s0,prevEnd,b.p-9)&&sm[a-1]>lv+0.3*(pk-lv)) a--; while(z<Math.min(s1-1,b.p+9)&&sm[z+1]>lv+0.5*(pk-lv)) z++; a=Math.max(prevEnd,a-1); z=Math.min(s1-1,z+1);
      if(z-a<3){ z=Math.min(s1-1,a+3); } b.a=a; b.z=z; prevEnd=z+1; });
    /* the spans between bursts: still, build, settle or flow, at most 4 s each */
    const spans=[]; let a=s0; bursts.forEach(b=>{ if(b.a-a>=6) spans.push([a,b.a]); a=b.z+1; }); if(s1-a>=6) spans.push([a,s1]);
    spans.forEach(([x,y])=>{ for(let p=x;p<y;p+=24){ const q=Math.min(y,p+24); if(q-p<6) continue; const L=q-p; let m=0,sx=0,sy=0,sxy=0,sxx=0; for(let k=p;k<q;k++){ const i=k-p, v=sm[k]; m+=v; sx+=i; sy+=v; sxy+=i*v; sxx+=i*i; } m/=L;
      const slope=(L*sxy-sx*sy)/Math.max(1e-6,L*sxx-sx*sx), rise=slope*L, kind=m<0.12?"still":rise>0.22?"build":rise<-0.22?"settle":"flow";
      out.push({a:T(p),b:T(q),p:T(kind==="build"?q-1:kind==="settle"?p:p+(L>>1)),k:kind,e:+Math.min(1,m).toFixed(2)}); } });
    bursts.forEach(b=>out.push({a:T(b.a),b:T(b.z+1),p:T(b.p)+1/(2*MOM_FPS),k:"burst",e:+Math.min(1,sm[b.p]).toFixed(2)})); }
  out.sort((x,y)=>x.a-y.a); c._mom=out; c._momSc=sc; c._momN=n; c._momCuts=cut.map(k=>T(k)+1/(2*MOM_FPS)); return out; }
/* ---- choosing shots from moments ---- */
function segNeed(seg){ if(seg._take) return "take"; if(seg.build) return "build"; if(seg.drop||(seg.e>0.72&&seg.down)) return "hit"; if(seg._breath||seg.e<0.35) return "calm"; return "mid"; }
const MOM_FIT={hit:{burst:-1.0,build:-0.1,flow:-0.1,settle:0.2,still:0.5}, build:{build:-0.6,burst:-0.2,flow:-0.1,settle:0.3,still:0.3},
  calm:{still:-0.4,settle:-0.4,flow:-0.2,build:0,burst:0.3}, mid:{flow:-0.35,burst:-0.25,build:-0.2,settle:-0.1,still:0.15}, take:{flow:-0.6,build:-0.3,burst:0.2,settle:0.1,still:0.2}};
/* where a shot of length D should start to use moment mo */
function momStart(seg,mo,D,dur){ let s=mo.a; if(mo.k==="burst"){ const need=segNeed(seg); s=need==="hit"?mo.p-Math.min(0.2,D*0.25):Math.max(mo.a,mo.p-D*0.55); } else if(mo.b-mo.a>D) s=mo.k==="build"?mo.b-D:mo.a+0.08;
  return Math.max(0,Math.min(s,dur-D-0.05)); }
function momentCost(seg,c,mo,start,D){ if(!mo) return 0; const need=segNeed(seg); let v=MOM_FIT[need][mo.k]; const ov=Math.max(0,Math.min(mo.b,start+D)-Math.max(mo.a,start)), frac=ov/Math.max(0.2,mo.b-mo.a); v*=0.4+0.6*Math.min(1,frac);
  if(mo.k==="burst"){ if(mo.p>start+D-0.15&&mo.p<start+D+0.4) v+=0.35; /* cuts away just before the payoff */ else if(start>mo.p+0.05) v+=0.25; /* joins after it's over */
    else if(need==="hit"&&mo.p-start<D*0.45) v-=0.2; } /* the peak lands just after the cut */
  if(c._momCuts&&c._momCuts.some(x=>x>start+0.08&&x<start+D-0.08)) v+=1.2; /* runs through a cut in the source */
  return v; }
/* the candidates for a clip: its two best-fitting moments, as start points */
function momCands(seg,c,D){ if(window.BS_NO_MOM) return null; const M=clipMoments(c); if(!M||!M.length) return null; const need=segNeed(seg);
  return M.map(mo=>{ const st=momStart(seg,mo,D,c.dur); return {mo,st,q:momentCost(seg,c,mo,st,D)}; }).sort((a,b)=>a.q-b.q).slice(0,2); }
function nearestSample(c,t){ let b=c.samples[0], d=1e9; for(const s of c.samples){ const x=Math.abs(s.t-t); if(x<d){ d=x; b=s; } } return b; }
function momReason(seg,pick){ const mo=pick.mo; if(!mo||!pick.why||!(pick.why.mm<-0.3)) return null; const need=segNeed(seg);
  return mo.k==="burst"?(need==="hit"?"The action peaks right on the beat":"Catches the whole action, from wind-up to peak"):mo.k==="build"?"Movement building with the music":mo.k==="still"?"A still moment, to let the music breathe":mo.k==="settle"?"Movement settling as the music eases":"Steady movement to carry the passage"; }
/* ---- watching clips (background) ---- */
async function momWatch(c,v,g,W,H){ const url=URL.createObjectURL(c.file), n=Math.max(1,Math.floor((c.dur-0.05)*MOM_FPS)), out=new Float32Array(n).fill(-1);
  const lum=()=>{ g.drawImage(v,0,0,W,H); const d=g.getImageData(0,0,W,H).data, L=new Uint8Array(W*H); for(let i=0;i<L.length;i++) L[i]=(77*d[i*4]+150*d[i*4+1]+29*d[i*4+2])>>8; return L; };
  const diff=(A,B)=>{ let m=0; for(let i=0;i<A.length;i++) m+=Math.abs(A[i]-B[i]); return m/A.length; };
  try{ v.src=url; v.muted=true; await waitEvent(v,"loadeddata",15000);
    if(typeof v.requestVideoFrameCallback==="function"&&!window.BS_MOM_SEEK){ /* fast: play it silently at 4× and catch frames as they come */
      await new Promise(res=>{ let prev=null, pt=0, last=Date.now(), done=false; const fin=()=>{ if(done) return; done=true; clearInterval(iv); try{ v.pause(); }catch(e){} res(); };
        const iv=setInterval(()=>{ if(Date.now()-last>4000||v.ended) fin(); },500);
        const cb=(now,md)=>{ if(done) return; last=Date.now(); const t=md.mediaTime, L=lum();
          if(prev&&t>pt){ const dt=t-pt, k=Math.floor(((pt+t)/2)*MOM_FPS); if(k>=0&&k<n&&dt<0.6){ const m=diff(L,prev)*Math.max(0.5,Math.min(2,(1/MOM_FPS)/dt)); out[k]=out[k]<0?m:Math.max(out[k],m); } }
          prev=L; pt=t; if(t>=c.dur-0.15) return fin(); v.requestVideoFrameCallback(cb); };
        v.requestVideoFrameCallback(cb); v.playbackRate=4; v.play().catch(()=>fin()); }); }
    /* the gaps (or no frame callbacks): look the slow way, two frames 1/6 s apart */
    const gaps=[]; for(let k=0;k<n;k++) if(out[k]<0) gaps.push(k);
    let prevK=-9, prev=null; for(const k of gaps){ let A=prev; if(prevK!==k-1){ await seekTo(v,k/MOM_FPS); A=lum(); }
      await seekTo(v,Math.min(c.dur-0.05,(k+1)/MOM_FPS)); const B=lum(); out[k]=diff(A,B); prev=B; prevK=k; } }
  finally{ try{ v.pause(); v.playbackRate=1; }catch(e){} v.removeAttribute("src"); v.load(); URL.revokeObjectURL(url); }
  for(let k=0;k<n;k++) if(out[k]<0) out[k]=k?out[k-1]:0;
  return out; }
function momTodo(){ const pool=S._castPool; return S.clips.map((c,ci)=>({c,ci})).filter(({c})=>c.samples&&c.kind!=="image"&&c.file&&!c.off&&!momHave(c)&&c.dur>=0.8)
  .sort((a,b)=>(pool&&pool.has(a.ci)?0:1)-(pool&&pool.has(b.ci)?0:1)).map(x=>x.c); }
let _momT=0; function momentsSoon(ms){ clearTimeout(_momT); _momT=setTimeout(()=>momentsAll().catch(e=>crumb("moments: "+(e&&e.message))),ms||3000); }
/* a few clips at a time: between batches the app's other work (a new song, new clips, a preview) goes first */
async function momentsAll(){ if(S._momBusy) return; const todo=momTodo(); if(!todo.length){ if(S._momRun){ momFinish(); } return; } S._momBusy=true;
  const run=S._momRun||(S._momRun={total:todo.length,done:0,t0:Date.now()}); run.total=Math.max(run.total,run.done+todo.length); let k=0, more=false;
  try{ await heavy("Finding the moments in your clips",async()=>{ const v=analysisPlayer(), W=64, H=36, cv=document.createElement("canvas"); cv.width=W; cv.height=H; const g=cv.getContext("2d",{willReadFrequently:true}), t0=performance.now();
      for(const c of momTodo()){ if(k>=6||performance.now()-t0>20000){ more=true; break; } while(S.running) await new Promise(r=>setTimeout(r,2000)); if(!S.clips.includes(c)||momHave(c)) continue;
        let tr=null; try{ tr=await momWatch(c,v,g,W,H); }catch(e){ c._momFail=(c._momFail||0)+1; if(c._momFail>=2) momStore().k[momKey(c)]=momPack([0]); continue; }
        momStore().k[momKey(c)]=momPack(tr); c._mt=null; c._mom=null; momTrack(c); k++; run.done++; saveMomSoon(); bgProgress("mom","Finding the moments in your clips",run.done,run.total);
        if(run.done%5===0) status(`Finding the moments in your clips: ${run.done} of ${run.total}. You can keep working.`); } }); }
  finally{ S._momBusy=false; }
  if(more||momTodo().length) momentsSoon(400); else momFinish(); }
function momFinish(){ const run=S._momRun; S._momRun=null; bgProgress("mom",null); if(!run||!run.done) return; S._momScale=null;
  status(`Every clip's moments are found: shots now use the jump, the turn or the splash where the music wants it.`); if(!S.running&&S.an) bgRebuild(); }
/* after shots are moved (fresh footage, fitting the clip), a shot that no longer shows its moment stops claiming it */
const MOM_REASONS=["The action peaks right on the beat","Catches the whole action, from wind-up to peak","Movement building with the music","A still moment, to let the music breathe","Movement settling as the music eases","Steady movement to carry the passage"];
function momCheck(plan){ if(!plan) return; plan.forEach(s=>{ if(!s._mo) return; const D=(s.end-s.start)*(s._rate||1), a=s.src||0, mo=s._mo;
  const ok=mo.k==="burst"?mo.p>=a&&mo.p<=a+D-0.1:Math.min(mo.b,a+D)-Math.max(mo.a,a)>=Math.min(D,mo.b-mo.a)*0.6;
  if(!ok){ s._mo=null; if(s.why) s.why=s.why.filter(w=>!MOM_REASONS.includes(w.t)); } }); }
/* bursts are scarce: the loud beats and drops get first claim on them, as an editor saves the best action for the drop */
function momScarcity(){ if(S._momScG===S._planGen&&S._momScV!=null) return S._momScV; let bursts=0; S.clips.forEach(c=>{ if(c.off||c.kind==="image") return; const M=clipMoments(c); if(M) bursts+=M.filter(m=>m.k==="burst").length; });
  const hits=(S._segsNow||[]).filter(s=>segNeed(s)==="hit").length; S._momScG=S._planGen; return (S._momScV=hits&&bursts?Math.max(0,Math.min(1,1-(bursts-hits)/(hits*2))):0); }
function momSpendCost(seg,c,start,D){ if(window.BS_NO_MOM||segNeed(seg)==="hit") return 0; const M=c._mom; if(!M) return 0; const sc=momScarcity(); if(!sc) return 0;
  return M.some(m=>m.k==="burst"&&m.p>=start&&m.p<=start+D)?0.6*sc:0; }

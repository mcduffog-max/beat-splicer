/* ---------------- This video's rule: one constraint per cut ----------------
   Limits force invention. Do everything deals each new cut one rule that suits the footage and the song, and not one
   the last two cuts used; a rule can also be chosen by hand ("vidRule"), or switched off. Each rule is a cost term ("ru"):
     faces    no faces until the last chorus, then faces are welcome (not for a portrait story)
     details  verses (and intro, builds) are told only in close details
     colour   one colour family: the library's most common hue, others cost more
     still    still shots until the first chorus lands
     sizes    wides and close-ups only, no mid shots
   A rule is offered only when the library has enough of what it asks for and enough of what it leaves out. */
const RULES={
  faces:{name:"Hold back faces until the last chorus", why:"so the payoff is finally seeing them"},
  details:{name:"Only details in the verses", why:"the verses told in close-ups of things, the choruses open out"},
  colour:{name:"One colour family", why:"the whole cut stays in one hue"},
  still:{name:"Still shots until the first chorus", why:"the camera and the footage hold their breath until the chorus"},
  sizes:{name:"Wides and close-ups only", why:"no mid shots: far away or right up close"}};
function ruleSecs(){ const T=songTreatment(); return T?T.secs:[]; }
function firstChorusT(){ const c=ruleSecs().find(x=>x.kind==="chorus"||x.kind==="climax"); return c?c.t0:null; }
function lastChorusT(){ const c=ruleSecs().filter(x=>x.kind==="chorus"||x.kind==="climax").pop(); return c?c.t0:(S.an?S.an.duration*0.65:null); }
function faceAt(clip,s){ const tg=typeof tagAt==="function"?tagAt(clip,s.t):null; if(tg&&tg.faces!=null&&Math.abs((tg.t??s.t)-s.t)<2.5) return (tg.faces||0)>0;
  const h=momentRM(clip,s); return !!(h&&_trVecs&&h.r[1]+h.r[4]>0.5); }
function scaleAt(clip,s){ const tg=typeof tagAt==="function"?tagAt(clip,s.t):null; return tg&&tg.scale!=null&&Math.abs((tg.t??s.t)-s.t)<2.5?tg.scale:null; }
function hueOf(col){ if(!col) return null; const [r,g,b]=col.map(x=>x/255), mx=Math.max(r,g,b), mn=Math.min(r,g,b), d=mx-mn, sat=mx?d/mx:0; if(d<1e-6) return {h:0,sat:0};
  let h=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4; h*=60; if(h<0) h+=360; return {h,sat}; }
const hueDist=(a,b)=>{ const d=Math.abs(a-b)%360; return d>180?360-d:d; };
/* what the library holds, once per build: shares used to decide which rules can work here */
function ruleLib(){ if(S._ruleLib&&S._ruleLib.gen===S._planGen) return S._ruleLib;
  const ms=[]; S.clips.forEach((c,i)=>{ if(!c.samples||c.off||isExcluded(i)) return; const n=c.samples.length; [0,n>>1,n-1].forEach(k=>{ const s=c.samples[k]; if(s&&!ms.some(x=>x.s===s)) ms.push({c,s}); }); });
  const N=Math.max(1,ms.length), share=f=>ms.filter(f).length/N;
  const bins=new Array(6).fill(0); let sat=0; ms.forEach(({s})=>{ const h=hueOf(s.col); if(h&&h.sat>0.18){ sat++; bins[Math.floor(h.h/60)%6]++; } });
  const bi=bins.indexOf(Math.max(...bins)), hue=sat?(()=>{ let x=0,y=0; ms.forEach(({s})=>{ const h=hueOf(s.col); if(h&&h.sat>0.18&&Math.floor(h.h/60)%6===bi){ x+=Math.cos(h.h*Math.PI/180); y+=Math.sin(h.h*Math.PI/180); } }); let a=Math.atan2(y,x)*180/Math.PI; return a<0?a+360:a; })():0;
  const sc=ms.map(({c,s})=>scaleAt(c,s)).filter(x=>x!=null);
  return (S._ruleLib={gen:S._planGen, n:ms.length, face:share(({c,s})=>faceAt(c,s)), detail:_trVecs?share(({c,s})=>{ const h=momentRM(c,s); return h&&h.r[3]>=Math.max(...h.r)-0.02; }):0,
    still:share(({s})=>(s.mN??1)<0.25), satShare:sat/N, hueShare:sat?bins[bi]/sat:0, hue, scaleN:sc.length/N, mid:sc.length?sc.filter(x=>x>1.8&&x<3.6).length/sc.length:1}); }
function ruleFits(id){ const L=ruleLib(), D=S.an?S.an.duration:0; if(L.n<10||!D) return false;
  if(id==="faces") return $("storyShape").value!=="portrait"&&L.face>=0.12&&L.face<=0.7&&lastChorusT()>D*0.4;
  if(id==="details") return L.detail>=0.15&&ruleSecs().some(x=>x.kind==="verse");
  if(id==="colour") return L.satShare>=0.35&&L.hueShare>=0.3&&L.hueShare<=0.85;
  if(id==="still"){ const t=firstChorusT(); return t!=null&&t>=D*0.1&&t<=D*0.6&&L.still>=0.2; }
  if(id==="sizes") return L.scaleN>=0.5&&L.mid<=0.7&&L.mid>=0.15;
  return false; }
function activeRule(){ const v=optV("vidRule")||"auto"; if(v==="off") return null; if(v==="auto") return S._ruleId&&RULES[S._ruleId]?S._ruleId:null; return RULES[v]?v:null; }
function ruleHistory(){ try{ return JSON.parse(localStorage.getItem("beatsplicerRules")||"[]"); }catch(e){ return []; } }
/* Do everything: one rule for this cut, never one of the last two */
function dealRule(){ const recent=ruleHistory().slice(-2), ok=Object.keys(RULES).filter(id=>ruleFits(id)), fresh=ok.filter(id=>!recent.includes(id));
  const pool=fresh.length?fresh:ok; S._ruleId=pool.length?weightedPick(pool.map(id=>[id,typeof learnW==="function"?learnW("rule",id):1])):null; renderRule(); return S._ruleId; } /* rules that did well for your viewers come up more */
function keepRule(){ if(!S._ruleId) return; try{ const h=ruleHistory(); h.push(S._ruleId); localStorage.setItem("beatsplicerRules",JSON.stringify(h.slice(-8))); }catch(e){} }
function ruleCost(seg,clip,s,ctx){ const r=activeRule(); if(!r||!s) return 0; const t=seg.start+0.01, k=ctx&&ctx.short?0.6:1;
  if(r==="faces"){ const T=lastChorusT(); if(T==null) return 0; const f=faceAt(clip,s); return k*(t<T-0.05?(f?1.6:-0.25):(f?-0.4:0)); }
  if(r==="details"){ const P=treatAt(t); if(!P||!["verse","intro","build"].includes(P.kind)) return 0; const h=momentRM(clip,s); if(!h) return 0;
    return k*(-1.6*(h.r[3]-1/6)+(h.r[0]+h.r[1]>0.5?0.4:0)); }
  if(r==="colour"){ const L=ruleLib(), h=hueOf(s.col); if(!h) return 0; if(h.sat<0.12) return k*0.15; const d=hueDist(h.h,L.hue);
    return k*(1.2*Math.max(0,Math.min(1,(d-30)/60))*Math.min(1,h.sat/0.3)-(d<25?0.25:0)); }
  if(r==="still"){ const T=firstChorusT(); if(T==null||t>=T-0.05) return 0; const m=clip.kind==="image"?0:(s.mN??0.5); return k*(1.4*Math.max(0,m-0.2)-(m<0.15?0.25:0)); }
  if(r==="sizes"){ const sc=scaleAt(clip,s); if(sc==null) return 0; return k*(sc>1.8&&sc<3.6?1.1*(1-Math.abs(sc-2.7)/0.9):-0.2); }
  return 0; }
function ruleReason(W){ const r=activeRule(); return r&&W&&W.ru<-0.15?`Keeps this video's rule: ${RULES[r].name.toLowerCase()}`:null; }
function renderRule(){ const el=$("ruleInfo"); if(!el) return; const r=activeRule(), v=$("vidRule")?$("vidRule").value:"auto";
  el.textContent=r?(v==="auto"?`Dealt: ${RULES[r].name.toLowerCase()}`:RULES[r].why):v==="auto"?"Dealt when you press Do everything":""; }
$("vidRule")&&$("vidRule").addEventListener("change",renderRule);

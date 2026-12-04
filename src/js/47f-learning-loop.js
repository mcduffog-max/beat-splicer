/* ---------------- The learning loop: learning from everything, exploring, and checking that it helps ----------------
   The app already learned from blind comparisons, swaps with a reason, YouTube retention and views. This closes the loop:
     quiet choices   the version you export (out of the versions you made) beats the others, a little; a shot you Keep
                     teaches the judgements it scored well on, a little
     new choices     the video's rule, against the grain, the lyrics mode and cliché steering go into every recipe, so
                     the YouTube and views learning find out which work for your audience
     exploring       Do everything draws each learned weight from what it knows, uncertainty included (Thompson
                     sampling): choices with little evidence still get tried, ones with lots of evidence settle
     checking        1 in 8 Do everything cuts is made with nothing learned (a hold-out). Once enough have numbers,
                     learned cuts are compared with hold-outs; if learning is doing worse, it pauses itself (most cuts
                     then go out unlearned, a few learned ones keep testing) and resumes when it catches up
     AI critic       optional ("aiCritic"): an AI reviewer looks at contact sheets of Do everything's two best cuts and
                     picks one. It is trusted by how often it agrees with your own blind picks. */
Object.assign(LEARN_KEYS,{rule:"Video rule",counter:"Against the grain",lyricMode:"Lyrics and shots",cliche:"Cliché steering"});
Object.assign(LIB_KEYS,{rule:"Video rule",counter:"Against the grain",lyricMode:"Lyrics and shots",cliche:"Cliché steering"});
Object.assign(LIB_VALS,{rule:Object.fromEntries(Object.entries(RULES).map(([k,v])=>[k,v.name]).concat([["none","No rule"]])),counter:{on:"On",off:"Off"},lyricMode:{oblique:"Suggest the words",literal:"Show the words"},cliche:{on:"On",off:"Off"}});
/* every recipe records the new choices and which arm of the check made it */
{ const _rf=recipeFor; recipeFor=function(r){ const x=_rf(r);
    try{ x.rule=activeRule()||"none"; x.counter=optV("counterOn")?"on":"off"; x.lyricMode=lyricMode(); x.cliche=optV("noCliche")?"on":"off"; x.arm=S._arm||"manual"; x.critic=S._critic||null; }catch(e){} return x; }; }
{ const _lf=libFeat; libFeat=function(r){ const f=_lf(r); ["rule","counter","lyricMode","cliche"].forEach(k=>{ if(r[k]!=null) f[k]=r[k]; }); return f; }; }

/* ---- is learning switched on, and is it paused by the check ---- */
function learningActive(){ return has("youtubeLearn")&&!!$("learnOn")&&$("learnOn").checked; }
function learnCheckState(){ try{ return JSON.parse(localStorage.getItem("beatsplicerLearnCheck")||"null")||{}; }catch(e){ return {}; } }
function learnPaused(){ return !!learnCheckState().paused; }

/* ---- Thompson sampling: each weight drawn from what's known, uncertainty included ---- */
function gauss(){ let u=0,v=0; while(!u) u=Math.random(); while(!v) v=Math.random(); return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v); }
function evidenceN(k,val){ const L=learned(), LL=libLearned(), a=L&&L.eff&&L.eff[k]&&L.eff[k][val], b=LL&&LL.eff&&LL.eff[k]&&LL.eff[k][val]; return {y:L?(a?a.n:0):null, l:LL?(b?b.n:0):null}; }
function tsDraw(k,val,scale){ const E=evidenceN(k,val), uY=E.y!=null?0.6/Math.sqrt(E.y+3):0, uL=E.l!=null?0.6/Math.sqrt(E.l+3):0, u=(uY||uL?Math.hypot(uY,uL):0.35)*(scale||1); return Math.exp(gauss()*u); }
{ const _lw=learnW; learnW=function(k,val){ if(S._arm==="holdout") return 1; /* the check: nothing learned in this cut */
    let w=_lw(k,val); if(S._ts&&learningActive()){ const key=k+"|"+val; if(!S._ts.has(key)) S._ts.set(key,tsDraw(k,val)); w*=S._ts.get(key); }
    return Math.max(0.45,Math.min(2.2,w)); }; }
/* a hold-out cut ignores your taste weights and the retention learning too */
{ const _tw=tw; tw=function(k){ if(S._arm==="holdout"&&!TASTE_OVR){ return S.takeMul&&S.takeMul[k]||1; } return _tw(k); }; }
{ const _rc=retentionCost; retentionCost=function(){ return S._arm==="holdout"?0:_rc.apply(null,arguments); }; }

/* ---- Do everything: which arm this cut is, and the learned on/off choices ---- */
function learnPlan(){ S._ts=new Map(); S._critic=null; const on=learningActive(), anyData=!!(learned()||libLearned());
  if(!on){ S._arm="manual"; return null; }
  const paused=learnPaused(), p=paused?0.75:anyData?0.125:0; S._arm=Math.random()<p?"holdout":"learned";
  if(S._arm==="holdout") return paused?"Learning is paused (it was doing worse than cuts made without it), so this cut is made without it. Every few cuts it tries again.":"Check cut: this one is made without anything learned, so the app can measure whether its learning helps.";
  /* the toggles: kept as you set them unless the numbers (or a little exploring) say otherwise; cliché steering is never switched off by itself */
  const said=[]; [["counterOn","counter",["on","off"]],["lyricMode","lyricMode",["oblique","literal"]]].forEach(([id,k,vals])=>{ const cur=$(id).type==="checkbox"?($(id).checked?"on":"off"):$(id).value;
      const sc=vals.map(v=>[v,learnW(k,v)*(v===cur?1.5:1)*tsDraw(k,v,0.6)]).sort((a,b)=>b[1]-a[1]), pick=sc[0][0]; if(pick===cur) return;
      if($(id).type==="checkbox") setControl(id,pick==="on"); else setControl(id,pick); said.push(`${LEARN_KEYS[k].toLowerCase()} ${LIB_VALS[k][pick].toLowerCase()}`); });
  return said.length?`Trying something: ${said.join(", ")} for this cut (the app learns from how it does).`:null; }

/* ---- the check: learned cuts against hold-outs, by views (and % watched) against your usual ---- */
function learnCheck(){ const R=recipes().filter(r=>r.stats&&r.stats.views!=null&&(r.arm==="learned"||r.arm==="holdout")), st=learnCheckState();
  if(!R.length) return st; const byEp={}; recipes().filter(r=>r.stats&&r.stats.views!=null).forEach(r=>{ (byEp[r.ep]=byEp[r.ep]||[]).push(r.stats.views); });
  const all=[].concat(...Object.values(byEp)), med=a=>libMed(a), sc=r=>{ const g=byEp[r.ep]||[]; return Math.log2((r.stats.views+1)/((g.length>=3?med(g):med(all))+1))+(r.stats.watch!=null?r.stats.watch/100:0); };
  const g=a=>{ const x=a.map(sc), n=x.length, m=n?x.reduce((p,q)=>p+q,0)/n:0, v=n>1?x.reduce((p,q)=>p+(q-m)*(q-m),0)/(n-1):1; return {n,m,v}; };
  const L=g(R.filter(r=>r.arm==="learned")), H=g(R.filter(r=>r.arm==="holdout")), out={...st, nL:L.n, nH:H.n, at:Date.now()};
  if(L.n>=4&&H.n>=3){ const diff=L.m-H.m, se=Math.sqrt(L.v/L.n+H.v/H.n); out.diff=+diff.toFixed(3); out.se=+se.toFixed(3);
    if(!st.paused&&diff<-0.15&&diff<-se){ out.paused=true; out.pausedAt=Date.now(); crumb("learning paused by its check"); }
    else if(st.paused&&diff>-0.05){ out.paused=false; crumb("learning resumed"); } }
  try{ localStorage.setItem("beatsplicerLearnCheck",JSON.stringify(out)); }catch(e){} return out; }
function learnCheckLine(){ const c=learnCheckState(); if(c.diff==null) return c.nH?`Learning check: ${c.nH} check cut${c.nH===1?"":"s"} with numbers so far; a verdict comes after 3 check cuts and 4 learned ones.`:null;
  const x=Math.pow(2,c.diff), pct=Math.round((x-1)*100);
  return (c.paused?"Learning is paused: ":"Learning check: ")+`cuts made with what the app has learned get ${pct>=0?"+":""}${pct}% the views of cuts made without it (${c.nL} vs ${c.nH} videos)`+(c.paused?". It tries again every few cuts and resumes when it catches up.":Math.abs(c.diff)<c.se?", too close to call yet.":"."); }
{ const _ll=libLearn; libLearn=function(){ const L=_ll.apply(null,arguments); try{ learnCheck(); }catch(e){} return L; }; }
{ const _rl=renderLibrary; renderLibrary=function(){ _rl.apply(null,arguments); const box=document.querySelector("#libBody .lib-learn"), t=learnCheckLine(); if(box&&t){ const c=learnCheckState(); box.appendChild(libEl("p",c.paused?"lib-down":"small",t)); } }; }

/* ---- quiet choices ---- */
/* each version remembers how its cut scored on every judgement */
{ const _rv=renderVersions; renderVersions=function(){ try{ const v=S.versions&&S.versions[S.verIdx]; if(v&&!v.feat&&S.plan&&S.plan.some(s=>s._W)) v.feat=planFeatures(S.plan); }catch(e){} return _rv.apply(null,arguments); }; }
/* the version you export wins against the ones you made and left (a small step each) */
function learnFromExport(){ const V=(S.versions||[]).filter(v=>v.feat), cur=S.versions&&S.versions[S.verIdx]; if(!cur||!cur.feat||cur._taught||V.length<2) return 0;
  const others=V.filter(v=>v!==cur); others.forEach(o=>tasteUpdate(cur.feat,o.feat,0.15/others.length)); cur._taught=true;
  TASTE.log.push({who:"you",kind:"export",n:others.length,at:Date.now()}); tasteSave(TASTE); crumb(`learned: exported version ${S.verIdx+1} of ${S.versions.length}`); return others.length; }
/* a shot you keep: the judgements it scored better on than the cut's average count a little more */
function learnKeep(s){ if(!s||!s._W||!S.plan) return; const avg=planFeatures(S.plan), T=TASTE, cl=x=>Math.max(0.2,Math.min(3,x));
  for(const k in TASTE_TERMS){ const d=(+avg[k]||0)-(+s._W[k]||0); if(Math.abs(d)>0.05) T.w[k]=cl((T.w[k]??1)*Math.exp(0.03*Math.sign(d)*Math.min(1,Math.abs(d)))); }
  T.log.push({who:"you",kind:"keep",at:Date.now()}); tasteSave(T); }
{ const _ovm=onVideosMade; onVideosMade=async function(){ try{ learnFromExport(); }catch(e){} return _ovm.apply(this,arguments); }; }
setTimeout(()=>{ for(const id of ["shotLock","scKeep"]){ const el=$(id); if(!el||!el.onclick) continue; const f=el.onclick; /* after every part has wired its buttons */
  el.onclick=function(){ const pick=()=>id==="scKeep"?(SC.P&&SC.P[SC.k]&&S.plan[SC.P[SC.k]._pi]):(S.sel!=null&&S.plan[S.sel]), s0=pick(), was=!!(s0&&s0._lock); const r=f.apply(this,arguments); try{ const s=pick(); if(s&&s._lock&&!was) learnKeep(s); }catch(e){} return r; }; } },0);

/* ---- the AI critic ---- */
function criticState(){ try{ return JSON.parse(localStorage.getItem("beatsplicerCritic")||"null")||{n:0,agree:0}; }catch(e){ return {n:0,agree:0}; } }
function criticTrust(){ const c=criticState(); return {n:c.n, t:(c.agree+1)/(c.n+2)}; }
async function criticProvider(){ for(const k of Object.keys(PROVIDERS)) if(await providerReady(k).catch(()=>false)) return k; return null; }
async function criticJudge(id,planA,planB,win){ const a=await sheetOf(planA,win), b=await sheetOf(planB,win), cut=P=>P.filter(s=>s.end>win[0]&&s.start<win[1]).map(s=>(s.end-s.start).toFixed(1)).join(", ");
  const prompt=`You are a music video editor judging two cuts of the same 20 seconds of "${songTitle()}". Image 1 is cut A, image 2 is cut B: eight moments in order, left to right, top to bottom. Shot lengths in seconds: A: ${cut(planA)}. B: ${cut(planB)}. Judge as an editor: does the sequence feel authored and original rather than generic or stock, do shots follow on from each other (subject, scale, movement, colour), does it build, is any shot weak or repetitive? Reply with ONLY JSON: {"better":"A"|"B"|"same","why":"one sentence"}`;
  const j=await askAI(id,prompt,[a,b]), o=typeof j==="string"?parseLoose(j):j; return {pick:/^[AB]$/.test(o&&o.better)?o.better:"same", why:String(o&&o.why||"").slice(0,200)}; }
/* Do everything's two best cuts, judged; the critic's pick stands only while it agrees with you often enough */
async function criticPick(cands,apply){ S._critic="score"; if(!$("aiCritic")||!$("aiCritic").checked||cands.length<2) return null; const id=await criticProvider(); if(!id) return {say:"AI critic: no AI reviewer is set up (see Review with AI), so the checks chose."};
  const tr=criticTrust(); if(tr.n>=4&&tr.t<0.45) return {say:`AI critic sat this one out: it has agreed with your own picks only ${Math.round(tr.t*100)}% of the time.`};
  const top=cands.slice().sort((a,b)=>b.sc.total-a.sc.total).slice(0,2), ep=EP("shorts")||previewEp(), w0=windowFor(ep), win=[w0[0],Math.min(w0[1],w0[0]+20)], plans=[];
  for(const c of top){ apply(c,""); plans.push(S.plan.map(s=>({...s}))); await new Promise(r=>setTimeout(r,0)); }
  try{ const v=await criticJudge(id,plans[0],plans[1],win); if(v.pick==="same") return {best:top[0],say:`AI critic: the two best cuts were about the same, so the checks chose.`};
    S._critic="ai"; return {best:v.pick==="A"?top[0]:top[1], say:`AI critic (${PROVIDERS[id].name}) picked ${v.pick==="A"?"the checks' favourite":"the runner-up"}: ${v.why}${tr.n?` (agrees with your picks ${Math.round(tr.t*100)}% of the time)`:""}`}; }
  catch(e){ return {say:"AI critic couldn't judge this time: "+(typeof aiErrorText==="function"?aiErrorText(e):(e&&e.message||e))}; } }
/* trust: when you pick in a blind comparison, the critic quietly judges the same pair */
{ const _cd=compareDecide; compareDecide=function(pick,who){ const p=_pair; const r=_cd.apply(this,arguments);
    if(p&&who==="you"&&pick!=="same"&&$("aiCritic")&&$("aiCritic").checked) (async()=>{ const id=await criticProvider(); if(!id) return; try{ const v=await criticJudge(id,p.A.plan,p.B.plan,p.win); if(v.pick==="same") return; const c=criticState(); c.n++; if(v.pick===pick) c.agree++; localStorage.setItem("beatsplicerCritic",JSON.stringify(c)); }catch(e){} })();
    return r; }; }

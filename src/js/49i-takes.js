/* ---------------- Three takes ----------------
   One cut and a "New idea" button is a slot machine. An editor shows the director a few cuts made with different
   intentions. So the app makes three takes of the same song and footage, each with its own approach:
     On the beat        - driven by movement: the action in each clip lands on the beats; a quicker pace
     Tells the story    - follows the words and the song's parts: coverage, lyrics, the story arc
     Mood and atmosphere- slower; stays in places; shots that follow on in feel; colours that sit together
   Each take also draws its own collections (its own cast seed) and its own shot order, so they genuinely differ.
   A take is a recipe (approach, seeds, pace), not a frozen list of shots: picking one keeps it through every later
   rebuild (moments found, clips added). Tapping a card plays it; the first take you keep teaches the app which way
   you lean (the same learning as the blind comparisons). */
const TAKES=[
  {id:"beat", name:"On the beat", note:"Movement-driven: each clip's action lands on the beats", pace:1.25, cast:1, seed:101, mul:{mm:1.8,cn:1.4,q:1.2,rf:1.2}},
  {id:"story", name:"Tells the story", note:"Follows the words and the song's parts", pace:1, cast:2, seed:202, mul:{tr:1.8,se:1.8,ly:1.6,ou:1.5,st:1.4,sm:1.3}},
  {id:"mood", name:"Mood and atmosphere", note:"Slower, stays in places, shots that follow on in feel", pace:0.75, cast:3, seed:303, mul:{pl:1.8,sm:1.5,nt:1.5,om:1.4,ca:1.3,mm:1.2}}];
function takeOf(id){ return TAKES.find(t=>t.id===id)||null; }
/* what a take sets: the weights on judgements, the pace, the seeds */
function takeApply(t,base){ S.takeMul=t?t.mul:null; S.takeId=t?t.id:null; S.seed=base.seed+(t?t.seed:0); S._castSeed=base.cast+(t?t.cast:0);
  const p=Math.max(0.5,Math.min(2,Math.round(base.pace*(t?t.pace:1)*4)/4)); if($("pace")) $("pace").value=String(p); }
/* the cut underneath the takes: the current seeds with the take's own offsets taken off, and the pace before any take */
function takeBase(){ const t=S.takeId?takeOf(S.takeId):null, pace=+(($("pace")||{}).value||1); if(!t||S._basePace==null) S._basePace=t?pace/t.pace:pace;
  return {seed:(S.seed||1)-(t?t.seed:0), cast:(S._castSeed||0)-(t?t.cast:0), pace:S._basePace}; }
function takeSummary(){ const P=S.plan||[], ep=previewEp(), w=windowFor(ep), shots=P.filter(s=>s.end>w[0]&&s.start<w[1]); const n=shots.length||1;
  const byC=new Map(); shots.forEach(s=>{ const g=typeof collOf==="function"?collOf(s.clip):null; if(g) byC.set(g,(byC.get(g)||0)+1); });
  const colls=[...byC.entries()].sort((a,b)=>b[1]-a[1]).slice(0,2).map(([g])=>collName(g)).filter(Boolean);
  const pick=[0,0.2,0.4,0.6,0.8,0.95].map(f=>shots[Math.min(shots.length-1,Math.floor(f*shots.length))]).filter(Boolean).map(s=>(S.clips[s.clip]||{}).thumb||"");
  return {n:shots.length, avg:+(shots.reduce((a,s)=>a+(s.end-s.start),0)/n).toFixed(1), colls, thumbs:pick, f:planFeatures(P,w), moments:shots.filter(s=>s._mo&&s._mo.k==="burst").length}; }
/* build all three, then put back the one in use (or the cut you had) */
async function makeTakes(){ if(!S.an||!S.plan||S.running||S._takesBusy) return; S._takesBusy=true; const base=takeBase(), was=S.takeId?takeOf(S.takeId):null, out=[];
  status("Making three takes…");
  try{ for(const t of TAKES){ takeApply(t,base); buildPlan(); out.push({id:t.id, ...takeSummary()}); await new Promise(r=>setTimeout(r,0)); }
    S._takes=out; S._takesLearned=false; }
  finally{ takeApply(was,base); buildPlan(); S._takesBusy=false; }
  renderTakes(); status("Three takes of your video, each made a different way. Tap one to play it."); if($("takesChip")) $("takesChip").textContent=t("3 new takes"); }
function useTake(id,quiet){ const t=takeOf(id); if(!t) return; if(S.running) stopRun(); 
  if(!quiet&&S._takes&&!S._takesLearned){ const me=S._takes.find(x=>x.id===id); if(me) S._takes.filter(x=>x.id!==id).forEach(o=>tasteUpdate(me.f,o.f,0.2)); TASTE.log.push({at:Date.now(),pick:id,who:"take",song:songTitle()}); tasteSave(TASTE); S._takesLearned=true; } /* learn first, so the take you see is the one later rebuilds give */
  const base=takeBase(); takeApply(t,base); buildPlan(); markEdited&&markEdited(); saveProjectSoon&&saveProjectSoon();

  renderTakes(); if(quiet) return; status(`Playing “${window.t?window.t(t.name):t.name}”. Your video uses this take now.`); const ep=previewEp(); setTimeout(()=>playFrom(windowFor(ep)[0]),80); }
function renderTakes(){ const box=$("takes"); if(!box) return; box.innerHTML=""; if(!S._takes||!S.plan){ box.hidden=true; return; } box.hidden=false;
  S._takes.forEach(x=>{ const tk=takeOf(x.id), b=document.createElement("button"); b.type="button"; b.className="take"+(S.takeId===x.id?" on":""); b.setAttribute("aria-pressed",String(S.takeId===x.id));
    const strip=document.createElement("span"); strip.className="take-strip"; x.thumbs.forEach(u=>{ const i=document.createElement("span"); if(u) i.style.backgroundImage=`url(${u})`; strip.appendChild(i); });
    const h=document.createElement("b"); h.textContent=tk.name; const p=document.createElement("span"); p.className="small"; p.textContent=tk.note;
    const m=document.createElement("span"); m.className="small take-meta"; m.textContent=[t(`Shots: ${x.n}`),t(`About ${x.avg} s each`),x.colls.length?t(`Drawn from: ${x.colls.map(c=>"“"+c+"”").join(", ")}`):""].filter(Boolean).join(" · "); m.setAttribute("data-noi18n","");
    b.append(strip,h,p,m); if(S.takeId===x.id){ const on=document.createElement("span"); on.className="take-on small"; on.textContent="In use"; b.appendChild(on); }
    b.onclick=()=>useTake(x.id); box.appendChild(b); }); }
/* forget the takes when the idea underneath changes */
function takesReset(){ S._takes=null; S.takeMul=null; S.takeId=null; S._basePace=null; renderTakes(); }
$("takesChip").onclick=async()=>{ const cur=S.takeId; if(S._takes){ S._castSeed=(S._castSeed||0)+7; S.seed=(S.seed||1)+977; } /* asked again: three new takes from other footage */
  await makeTakes(); if(cur||S._takes) useTake(cur||TAKES[0].id,true); };

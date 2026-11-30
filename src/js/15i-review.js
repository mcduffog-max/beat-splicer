/* ---------------- Review: you make sense of the collections, one at a time ----------------
   The app sorts; you decide. One collection per screen, the messiest first (the one whose clips agree least): its
   suggested name, what its clips show, how they play, and the clips themselves (tap one to star it as a select).
   One tap each: Looks right, a better name, Merge into… (the most similar collections are offered), Split in two (the
   app proposes the two groups), Set aside (left out of edits), or Skip. Every decision is kept on this phone and wins
   over the app's own sorting, and the next organise files the clips to match. */
const REV={id:null, split:null, merge:false};
function coherence(g){ const v=collVec(g); if(!v||g.n<2) return 1; let s=0,n=0; g.clips.forEach(ci=>{ const p=placeVec(S.clips[ci]); if(p){ s+=dotV(v,p); n++; } }); return n?s/n:1; }
function reviewQueue(){ const C=buildCollections(), U=collUser(); U.reviewed=U.reviewed||{};
  return C.list.filter(g=>g.n&&!U.reviewed[g.id]).map(g=>({g,c:coherence(g)})).sort((a,b)=>a.c-b.c||b.g.n-a.g.n).map(x=>x.g); }
function openReview(){ $("revSheet").hidden=false; REV.id=null; REV.split=null; REV.merge=false; renderReview(); crumb("review"); }
function renderReview(){ const box=$("revBody"); box.innerHTML=""; const C=buildCollections(), U=collUser(); U.reviewed=U.reviewed||{}; const Q=reviewQueue(), total=C.list.filter(g=>g.n).length, done=total-Q.length;
  $("revProg").textContent=`${done} of ${total} collections reviewed.`;
  let g=REV.id&&C.byId.get(REV.id); if(!g||!g.n){ g=Q[0]; REV.id=g?g.id:null; REV.split=null; REV.merge=false; }
  if(!g){ const p=document.createElement("p"); p.textContent="All collections are reviewed. New clips join them as they arrive; open this again any time."; box.appendChild(p);
    const b=document.createElement("button"); b.type="button"; b.className="btn"; b.textContent="Review them all again"; b.onclick=()=>{ U.reviewed={}; saveCollUser(); renderReview(); }; box.appendChild(b); return; }
  /* name, and the app's suggestion */
  const nm=document.createElement("input"); nm.type="text"; nm.className="rev-name"; nm.value=g.name; nm.maxLength=40; nm.setAttribute("aria-label","Collection name"); nm.setAttribute("data-noi18n","");
  nm.onchange=()=>{ const v=nm.value.trim(); if(!v||v===g.auto) delete U.names[g.id]; else U.names[g.id]=v; const m=U.made.find(x=>x.id===g.id); if(m&&v) m.name=v; saveCollUser(); buildCollections(); renderCollBar(); };
  box.appendChild(nm);
  if(U.names[g.id]&&U.names[g.id]!==g.auto||g.auto!==g.name){ const sg=document.createElement("button"); sg.type="button"; sg.className="chip"; sg.textContent=`Suggested: ${g.auto}`; sg.setAttribute("data-noi18n",""); sg.onclick=()=>{ delete U.names[g.id]; saveCollUser(); renderReview(); renderCollBar(); }; box.appendChild(sg); }
  /* what it is */
  const tags=new Map(); g.clips.forEach(ci=>clipTags(S.clips[ci]).forEach(t=>tags.set(t,(tags.get(t)||0)+1))); const themes=[...tags.entries()].filter(([,k])=>k>=2||g.n<3).sort((a,b)=>b[1]-a[1]).slice(0,6).map(([t])=>t);
  const plays=new Map(); let issues=0; g.clips.forEach(ci=>{ const c=S.clips[ci]; plays.set(clipPlays(c),(plays.get(clipPlays(c))||0)+1); if(clipIssues(c).length) issues++; });
  const meta=document.createElement("div"); meta.className="small rev-meta"; meta.setAttribute("data-noi18n","");
  meta.textContent=[g.genre?t(GENRE_NAME[g.genre]):"", g.cat?t(CAT_NAME[g.cat]):"", t(`Clips: ${g.n}`), [...plays.entries()].sort((a,b)=>b[1]-a[1])[0]?t([...plays.entries()].sort((a,b)=>b[1]-a[1])[0][0]):"", issues?t(`With problems: ${issues}`):""].filter(Boolean).join(" · ");
  box.appendChild(meta);
  if(themes.length){ const th=document.createElement("div"); th.className="rev-tags"; themes.forEach(x=>{ const s=document.createElement("span"); s.className="rev-tag"; s.textContent=x; s.setAttribute("data-noi18n",""); th.appendChild(s); }); box.appendChild(th); }
  { const caps=g.clips.map(ci=>clipCaption(S.clips[ci])).filter(Boolean).slice(0,2); if(caps.length){ const d=document.createElement("div"); d.className="small rev-caps"; d.setAttribute("data-noi18n",""); d.textContent=caps.map(x=>"“"+x.slice(0,140)+(x.length>140?"…":"")+"”").join("  "); box.appendChild(d); }
    else if(!g.clips.some(ci=>logOf(S.clips[ci]))){ const d=document.createElement("div"); d.className="small rev-caps"; d.textContent="Not described yet: the app writes what each clip shows in the background."; box.appendChild(d); } }
  /* the clips: tap to star the selects */
  const grid=document.createElement("div"); grid.className="rev-grid"; const shown=REV.split?null:g.clips.slice(0,REV.all?999:18);
  const thumb=(ci,cls)=>{ const c=S.clips[ci], b=document.createElement("button"); b.type="button"; b.className="rev-th"+(cls?" "+cls:""); if(c.thumb) b.style.backgroundImage=`url(${c.thumb})`;
    b.title=[c.name,clipCaption(c),clipIssues(c).map(x=>t(x)).join(", ")].filter(Boolean).join(" · "); const st=document.createElement("span"); st.className="rev-star"; st.textContent=c.starsU===3?"★":""; b.appendChild(st);
    if(clipIssues(c).length){ const w=document.createElement("span"); w.className="rev-warn"; w.textContent="!"; b.appendChild(w); }
    b.setAttribute("aria-pressed",String(c.starsU===3)); b.onclick=()=>{ c.starsU=c.starsU===3?0:3; S._userStarsN=null; st.textContent=c.starsU===3?"★":""; b.setAttribute("aria-pressed",String(c.starsU===3)); saveProjectSoon(); }; return b; };
  if(shown){ shown.forEach(ci=>grid.appendChild(thumb(ci))); if(g.n>shown.length){ const m=document.createElement("button"); m.type="button"; m.className="chip"; m.textContent=`+${g.n-shown.length} more`; m.onclick=()=>{ REV.all=true; renderReview(); }; grid.appendChild(m); } box.appendChild(grid);
    const hint=document.createElement("div"); hint.className="small"; hint.textContent="Tap a clip to star it: starred clips are the selects the edit uses first."; box.appendChild(hint); }
  /* split: the two groups the app proposes */
  if(REV.split){ const [A,B]=REV.split; [A,B].forEach((grp,k)=>{ const h=document.createElement("div"); h.className="small rev-grp"; h.textContent=k?`New collection (${grp.length})`:`Stays in “${g.name}” (${grp.length})`; box.appendChild(h); const gr=document.createElement("div"); gr.className="rev-grid"; grp.slice(0,18).forEach(ci=>gr.appendChild(thumb(ci))); box.appendChild(gr); }); }
  /* actions */
  const row=document.createElement("div"); row.className="rev-acts";
  const btn=(label,cls,fn)=>{ const b=document.createElement("button"); b.type="button"; b.className="btn "+cls; b.textContent=label; b.onclick=fn; row.appendChild(b); return b; };
  if(REV.split){ btn("Split","primary",()=>doSplit(g)); btn("Cancel","quiet",()=>{ REV.split=null; renderReview(); }); }
  else if(REV.merge){ const sims=C.list.filter(x=>x.n&&x.id!==g.id).map(x=>{ const a=collVec(g), b=collVec(x); return {x,s:(a&&b?dotV(a,b):0)+(x.genre===g.genre?0.05:0)}; }).sort((a,b)=>b.s-a.s);
    sims.slice(0,4).forEach(({x})=>btn(`Into “${x.name}”`,"",()=>doMerge(g,x))); const sel=document.createElement("select"); sel.setAttribute("aria-label","Merge into"); const o0=document.createElement("option"); o0.value=""; o0.textContent="Another collection…"; sel.appendChild(o0); sims.slice(4).forEach(({x})=>{ const o=document.createElement("option"); o.value=x.id; o.textContent=x.name; sel.appendChild(o); }); sel.onchange=()=>{ const x=C.byId.get(sel.value); if(x) doMerge(g,x); }; row.appendChild(sel);
    btn("Cancel","quiet",()=>{ REV.merge=false; renderReview(); }); }
  else { btn("Looks right","primary",()=>{ U.reviewed[g.id]=Date.now(); saveCollUser(); REV.id=null; REV.all=false; renderReview(); });
    btn("Merge into…","",()=>{ REV.merge=true; renderReview(); });
    if(g.n>=4) btn("Split in two","",()=>{ REV.split=proposeSplit(g); if(!REV.split) status("These clips are too alike to split."); renderReview(); });
    btn("Set aside","",()=>{ g.clips.forEach(ci=>{ S.clips[ci].off=true; }); U.reviewed[g.id]=Date.now(); saveCollUser(); refreshExclusion(true); renderClips(); status(`“${g.name}” is set aside: left out of edits. Find its clips in Video clips to bring them back.`); REV.id=null; renderReview(); if(!S.running&&S.an) buildPlan(); });
    btn("Skip","quiet",()=>{ const Q=reviewQueue(), i=Q.findIndex(x=>x.id===g.id); REV.id=(Q[i+1]||Q[0]||{}).id||null; REV.all=false; if(REV.id===g.id&&Q.length<2) REV.id=null; renderReview(); }); }
  box.appendChild(row); }
/* split by what the clips show (two groups, from the two least alike clips) */
function proposeSplit(g){ const pts=g.clips.map(ci=>({ci,v:placeVec(S.clips[ci])})).filter(x=>x.v); if(pts.length<4) return null;
  let a=pts[0], b=pts[0], lo=2; pts.forEach(p=>pts.forEach(q=>{ const d=dotV(p.v,q.v); if(d<lo){ lo=d; a=p; b=q; } })); if(lo>0.93) return null;
  let ca=a.v, cb=b.v, A=[], B=[]; for(let it=0;it<6;it++){ A=[]; B=[]; pts.forEach(p=>(dotV(p.v,ca)>=dotV(p.v,cb)?A:B).push(p)); const mean=L=>{ const m=new Float32Array(L[0].v.length); L.forEach(p=>{ for(let i=0;i<m.length;i++) m[i]+=p.v[i]; }); return unitVec(m); }; if(!A.length||!B.length) return null; ca=mean(A); cb=mean(B); }
  if(A.length<2||B.length<2) return null; if(B.length>A.length) [A,B]=[B,A]; return [A.map(p=>p.ci),B.map(p=>p.ci)]; }
function doSplit(g){ const U=collUser(), [A,B]=REV.split; U.n=(U.n||0)+1; const id="u:"+U.n+"-"+Date.now().toString(36);
  const tmp={id,clips:B,n:B.length}, nm=(typeof captionName==="function"&&captionName(tmp))||`${g.name} 2`; U.made.push({id,name:nm});
  B.forEach(ci=>{ U.moves[clipKey(ci)]=id; }); U.reviewed[g.id]=Date.now(); saveCollUser(); REV.split=null; REV.id=null; buildCollections(); renderCollBar(); status(`Split: ${B.length} clips are now “${nm}”.`); renderReview(); if(!S.running&&S.an) buildPlan(); }
function doMerge(g,x){ const U=collUser(); g.clips.forEach(ci=>{ const c=S.clips[ci], k=clipKey(ci); if(autoCollId(c)===x.id) delete U.moves[k]; else U.moves[k]=x.id; });
  U.reviewed[x.id]=U.reviewed[x.id]||0; delete U.reviewed[g.id]; saveCollUser(); REV.merge=false; REV.id=null; buildCollections(); renderCollBar(); status(`Merged into “${x.name}”.`); renderReview(); if(!S.running&&S.an) buildPlan(); }

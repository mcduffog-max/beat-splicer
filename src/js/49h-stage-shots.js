/* ---------------- Changing shots from the picture itself ----------------
   Tap the preview: it stops on the shot being shown and a card opens over the picture with what it is, why it was
   chosen, and Swap, Choose…, Reject (this video, or never), Keep and Play from here. After a swap or a rejection the
   card asks why, with one tap, and the answer teaches the edit: the judgement it names counts for more from now on,
   the clip is remembered (a poor-quality clip, or one seen too often, is used less; a wrong match for the words is never
   paired with that line again), and the next swap starts from what it has learned. */
const SC={i:null};
const WHY=[["subject","Wrong subject"],["words","Doesn't fit the words"],["mood","Wrong mood"],["story","Doesn't fit the story"],["quality","Poor quality"],["seen","Seen it too often"],["prefer","Just prefer another"]];
const WHY_TERMS={subject:["ca","sm"],words:["se","ly"],mood:["tr","nt"],quality:["q"],seen:["share"],story:["st","ou","tr"],prefer:[]};
/* clips you've turned down, by file, kept on this device */
function clipFb(){ if(S._clipFb) return S._clipFb; let m=null; try{ m=JSON.parse(localStorage.getItem("beatsplicerClipFb")||"null"); }catch(e){} return (S._clipFb=m&&typeof m==="object"?m:{}); }
function saveClipFb(){ try{ const m=clipFb(), k=Object.keys(m); if(k.length>3000) k.slice(0,k.length-3000).forEach(x=>delete m[x]); localStorage.setItem("beatsplicerClipFb",JSON.stringify(m)); }catch(e){} }
function bannedSet(){ if(S._banned) return S._banned; let a=[]; try{ a=JSON.parse(localStorage.getItem("beatsplicerBanned")||"[]"); }catch(e){} return (S._banned=new Set(Array.isArray(a)?a:[])); }
function saveBanned(){ try{ localStorage.setItem("beatsplicerBanned",JSON.stringify([...bannedSet()])); }catch(e){} }
/* the cost a remembered clip carries: less of what you've turned down, more strongly where the reason applies */
function fbCost(ci,seg){ const m=clipFb()[clipKey(ci)]; if(!m) return 0; const R=m.r||{}; let c=0.45*Math.min(3,(R.quality||0)+(R.seen||0)*0.7+(R.prefer||0)*0.6+(R.subject||0)*0.5);
  if(R.mood&&m.mood&&typeof treatAt==="function"){ const P=treatAt(seg.start+0.01); if(P&&MOOD_IDS[P.mood.indexOf(Math.max(...P.mood))]===m.mood) c+=0.6*Math.min(2,R.mood); }
  if(R.story&&m.kind&&typeof treatAt==="function"){ const P=treatAt(seg.start+0.01); if(P&&P.kind===m.kind) c+=0.5*Math.min(2,R.story); }
  return c; }
function learnFromChange(reason,oldW,newW,ci,i){ const T=TASTE, cl=x=>Math.max(0.2,Math.min(3,x));
  (WHY_TERMS[reason]||[]).forEach(k=>{ T.w[k]=cl((T.w[k]??1)*1.12); }); // the judgement you named counts for more
  if(oldW&&newW) for(const k in TASTE_TERMS){ const d=(+oldW[k]||0)-(+newW[k]||0); if(Math.abs(d)>0.05) T.w[k]=cl((T.w[k]??1)*Math.exp(0.06*Math.sign(d)*Math.min(1,Math.abs(d)))); } // and whatever your pick was better at, a little
  T.fb=(T.fb||0)+1; T.log.push({who:"you",kind:"change",why:reason,at:Date.now()}); tasteSave(T);
  const k=clipKey(ci), m=clipFb()[k]||{n:0,r:{}}; m.n++; m.r[reason]=(m.r[reason]||0)+1; m.at=Date.now();
  const seg=S.plan&&S.plan[i]; if(seg&&typeof treatAt==="function"){ const P=treatAt(seg.start+0.01); if(P){ m.mood=MOOD_IDS[P.mood.indexOf(Math.max(...P.mood))]; m.kind=P.kind; } }
  if(reason==="words"&&seg&&S.lyrics){ const ln=lyricAt(seg.start+Math.min(0.4,(seg.end-seg.start)/2)); if(ln) S.vetoes.add(lyKey(ln.text)+"|"+k); } // never paired with that line again
  clipFb()[k]=m; saveClipFb(); saveProjectSoon(); crumb(`learned: ${reason} (${S.clips[ci]?S.clips[ci].name:"?"})`); }
/* ---- the card ---- */
/* the shots as the preview shows them (the export's own cut of this part of the song); a change is made to the edit's
   shot under the same moment, so it carries into every format */
function stageWin(){ return windowFor(previewEp()); }
function stagePlan(){ const ep=previewEp(), w=stageWin(); return makeExportPlan(ep,w)||S.plan.filter(s=>s.end>w[0]&&s.start<w[1]); }
function planIndexAt(t){ let i=S.plan.findIndex(s=>t>=s.start-1e-3&&t<s.end); return i<0?S.plan.length-1:i; }
function stageShotAt(rel){ const w=stageWin(), P=stagePlan(), t=w[0]+(rel||0)+0.01; let k=P.findIndex(s=>t>=s.start&&t<s.end); if(k<0) k=0; return k; }
function openStageShot(k){ if(!S.plan||S.running) return; const P=stagePlan(); if(!P[k]) return; const e=P[k], mid=(Math.max(e.start,stageWin()[0])+e.end)/2;
  SC.k=k; SC.P=P; SC.i=e._pi!=null&&S.plan[e._pi]?e._pi:planIndexAt(mid); S.sel=SC.i; ["scAlts","scRej","scAsk"].forEach(id=>$(id).hidden=true); $("scBtns").hidden=false; renderShotCard(); $("shotCard").hidden=false; stageStill(); drawTimeline(); }
function stageStill(){ const e=SC.P&&SC.P[SC.k], w=stageWin(); if(!e) return; $("stage").hidden=false; $("stageEmpty").hidden=true; showFrameAt(Math.max(w[0],Math.min(w[1]-0.05,Math.max(e.start,w[0])+Math.min(0.4,(e.end-e.start)/2)))); }
function renderShotCard(){ const P=SC.P, k=SC.k, e=P&&P[k], s=S.plan&&S.plan[SC.i]; if(!e||!s){ closeShotCard(); return; } const c=S.clips[e.clip];
  $("scTitle").textContent=`Shot ${k+1} of ${P.length}`; $("scClip").textContent=(c?(typeof clipAbout==="function"&&clipAbout(c)?clipAbout(c)+" · ":"")+c.name:"");
  const loop=!!e._loop; SC.loop=loop;
  $("scWhy").textContent=loop?t("This last shot runs back into the opening, so it always matches the first shot. Change the first shot to change it."):(s._manual&&!(S._redoKeys&&S._redoKeys.has(lockKey(s)))?t("Your choice."):(s.clip===e.clip&&s.why&&s.why.length?s.why.slice(0,2).map(r=>t(r.t)).join(" · "):""));
  ["scSwap","scMore","scReject","scKeep","scStar","scRedo"].forEach(id=>$(id).disabled=loop);
  { const cap=c?clipCaption(c):""; $("scCap").textContent=cap?"“"+cap.slice(0,160)+(cap.length>160?"…":"")+"”":""; $("scCap").hidden=!cap; }
  if(c){ const st=starsOf(c); $("scStar").textContent=c.starsU===3?"★ Starred":"☆ Star"; $("scStar").setAttribute("aria-pressed",String(c.starsU===3)); $("scStar").title=c.starsU?"":`${"★".repeat(st)}${"☆".repeat(3-st)}`; }
  $("scKeep").textContent=s._lock?"Kept":"Keep"; $("scKeep").setAttribute("aria-pressed",String(!!s._lock)); $("scPrev").disabled=k<=0; $("scNext").disabled=k>=P.length-1; }
function closeShotCard(){ $("shotCard").hidden=true; SC.i=null; SC.P=null; }
function shotStep(d){ if(!SC.P) return; const k=SC.k+d; if(k<0||k>=SC.P.length) return; openStageShot(k); }
function refreshCard(){ SC.P=stagePlan(); renderShotCard(); stageStill(); }
/* a change, then the question */
function changeShot(i,o,how){ const s=S.plan[i], seen=SC.P&&SC.P[SC.k], old={clip:seen?seen.clip:s.clip,W:seen&&seen.clip===s.clip?(s._W||null):null}; /* what you saw is what you turned down */ setShot(i,o.clip,o.src,`Shot changed to ${S.clips[o.clip].name}.`); S.plan[i]._W=o.why||null;
  SC.pending={i,oldClip:old.clip,oldW:old.W,newW:o.why||null,how}; refreshCard(); askWhy(); }
function askWhy(){ const box=$("scAsk"); box.innerHTML=""; const q=document.createElement("span"); q.textContent="Why? It helps the next edit."; box.appendChild(q);
  WHY.forEach(([k,label])=>{ const b=document.createElement("button"); b.type="button"; b.className="chip"; b.textContent=label; b.onclick=e=>{ e.stopPropagation(); const P=SC.pending; if(P) learnFromChange(k,P.oldW,P.newW,P.oldClip,P.i); SC.pending=null; box.hidden=true; $("scBtns").hidden=false; status("Thanks: the next edits take that into account."); }; box.appendChild(b); });
  const sk=document.createElement("button"); sk.type="button"; sk.className="chip"; sk.textContent="Skip"; sk.onclick=e=>{ e.stopPropagation(); SC.pending=null; box.hidden=true; $("scBtns").hidden=false; }; box.appendChild(sk);
  $("scAlts").hidden=true; $("scRej").hidden=true; $("scBtns").hidden=true; box.hidden=false; }
function swapStage(){ const i=SC.i; if(i==null) return; const o=shotOptions(i,1)[0]; if(!o){ status("No other clip fits this shot.",true); return; } changeShot(i,o,"swap"); }
function chooseStage(){ const i=SC.i; if(i==null) return; const box=$("scAlts"); box.innerHTML=""; box.hidden=false; $("scRej").hidden=true; $("scAsk").hidden=true;
  for(const o of shotOptions(i,6)){ const c=S.clips[o.clip], b=document.createElement("button"); b.type="button"; b.className="sc-alt"; b.title=c.name+(typeof clipAbout==="function"&&clipAbout(c)?" · "+clipAbout(c):"");
    if(c.thumb) b.style.backgroundImage=`url(${c.thumb})`; b.onclick=e=>{ e.stopPropagation(); changeShot(i,o,"choose"); }; box.appendChild(b); }
  if(!box.children.length) box.textContent="No other clip fits this shot."; }
function rejectStage(never){ const i=SC.i; if(i==null) return; const s=S.plan[i], seen=SC.P&&SC.P[SC.k], ci=seen?seen.clip:s.clip, c=S.clips[ci], oldW=s._W||null; if(!c) return;
  if(never){ bannedSet().add(clipKey(ci)); saveBanned(); }
  c.off=true; pushUndo(); let first=null; // out of this video: every shot that used it gets the next best clip
  S.plan.forEach((x,j)=>{ if(x.clip!==ci) return; const o=shotOptions(j,1)[0]; if(!o) return; x.clip=o.clip; x.src=o.src; x._manual=true; x._W=o.why||null; if(j===i) first=o; });
  markEdited(); drawTimeline(); refreshExclusion(true); renderClips(); saveProjectSoon();
  status(never?`${c.name} won't be used again. Find it in Video clips to bring it back.`:`${c.name} is out of this video.`);
  SC.pending={i,oldClip:ci,oldW,newW:first?first.why:null,how:"reject"}; refreshCard(); askWhy(); }
function keepStage(){ const i=SC.i; if(i==null) return; S.sel=i; $("shotLock").click(); refreshCard(); }
function playStage(){ const e=SC.P&&SC.P[SC.k]; if(!e) return; closeShotCard(); playFrom(Math.max(stageWin()[0],e.start-0.3)); }
/* tap the picture: while it plays, stop on this shot; when stopped, open the shot where it stopped */
$("stageBox").addEventListener("click",e=>{ if(e.target.closest&&e.target.closest("#shotCard,#playOv")) return; if(!S.plan) return;
  if(S.running&&!S.running.record){ stopRun(); setTimeout(()=>openStageShot(stageShotAt(S._pvStop)),250); return; }
  if(S.running) return; if($("shotCard").hidden) openStageShot(stageShotAt(S._pvStop)); else closeShotCard(); },true);
$("shotCard").addEventListener("click",e=>e.stopPropagation());
$("scClose").onclick=closeShotCard; $("scStar").onclick=()=>{ const e=SC.P&&SC.P[SC.k], c=e&&S.clips[e.clip]; if(!c) return; c.starsU=c.starsU===3?0:3; S._userStarsN=null; saveProjectSoon(); renderShotCard(); status(c.starsU?`${c.name} is a select: the edit uses it first.`:`${c.name} is no longer starred.`); }; $("scSwap").onclick=swapStage; $("scMore").onclick=chooseStage; $("scKeep").onclick=keepStage; $("scPlay").onclick=playStage;
$("scReject").onclick=()=>{ const r=$("scRej"); r.hidden=!r.hidden; $("scAlts").hidden=true; $("scAsk").hidden=true; };
$("scRejVid").onclick=()=>rejectStage(false); $("scRejNever").onclick=()=>rejectStage(true);
$("scPrev").onclick=()=>shotStep(-1); $("scNext").onclick=()=>shotStep(1);
/* ---- what the video is about: a category, or a few words ---- */
function aboutNow(){ return S.about||{cat:"",text:""}; }
function renderAbout(){ const sel=$("aboutCat"); if(!sel) return; if(sel.options.length<2){ sel.innerHTML=""; const o=document.createElement("option"); o.value=""; o.textContent="About: let the app decide"; sel.appendChild(o);
    CATS.forEach(([k,n])=>{ const x=document.createElement("option"); x.value=k; x.textContent=n; sel.appendChild(x); }); }
  { const gs=$("aboutGenre"), sg=S.meta&&S.meta.genre?songGenre&&(()=>{ const keep=S.about; S.about={...(keep||{}),genre:""}; const r=songGenre(); S.about=keep; return r; })():null; gs.innerHTML="";
    const o=document.createElement("option"); o.value=""; o.textContent=sg?`Song genre: ${t(SONG_GENRE_NAME[sg.id])} (from the song)`:"Song genre: not known"; o.setAttribute("data-noi18n",""); gs.appendChild(o);
    SONG_GENRES.forEach(([k,n])=>{ const x=document.createElement("option"); x.value=k; x.textContent=n; gs.appendChild(x); }); gs.value=(S.about&&S.about.genre)||""; }
  const A=aboutNow(); sel.value=A.cat||""; if(document.activeElement!==$("aboutText")) $("aboutText").value=A.text||""; $("aboutBar").hidden=!S.clips.some(c=>c.samples); }
function aboutChanged(){ S.about={cat:$("aboutCat").value,genre:$("aboutGenre").value,text:$("aboutText").value.trim().slice(0,120)}; S._theme=null; S._treat=null; saveProjectSoon(); themeSoon(); if(!S.running&&S.an) buildPlan(); }
$("aboutCat").addEventListener("change",aboutChanged); $("aboutGenre").addEventListener("change",aboutChanged);
{ let ta=0; $("aboutText").addEventListener("input",()=>{ clearTimeout(ta); ta=setTimeout(aboutChanged,900); }); }

$("scRedo").onclick=e=>{ e.stopPropagation(); if(SC.loop||SC.i==null) return; redoPart(SC.i); refreshCard(); };

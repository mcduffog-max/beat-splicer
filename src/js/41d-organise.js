/* ---------------- Organising the clips folder on the phone ----------------
   The collections become real folders: each clip is moved into <category>/<collection> inside the folder you chose
   ("People/Beach · 12 Oct"). Android moves the file in place, so no space is used. Every move is written down, and
   "Put them back" returns the last organising to where the files were. Clips already in one of your own subfolders stay
   where you put them. The next time the folder is loaded, the subfolders are read back as these collections. */
const MOVES_KEY="beatsplicerMoves";
function movesLog(){ try{ const L=JSON.parse(localStorage.getItem(MOVES_KEY)||"[]"); return Array.isArray(L)?L:[]; }catch(e){ return []; } }
function saveMovesLog(L){ try{ localStorage.setItem(MOVES_KEY,JSON.stringify(L.slice(-5))); }catch(e){} }
function safeName(s){ return String(s||"").replace(/[\\/:*?"<>|]/g," ").replace(/\s+/g," ").trim().slice(0,60)||"Clips"; }
/* the top-level folders the app makes: genres now, categories in the first layout; anything else is yours */
function appTops(){ return [...new Set(GENRES.map(g=>safeName(g[1])).concat(CATS.map(c=>safeName(c[1])),["Other"]))]; }
function isAppFolder(path){ const top=String(path||"").split("/")[0]; return !!top&&appTops().includes(top); }
function genrePath(g){ return `${safeName(g.genre?GENRE_NAME[g.genre]:"Other")}/${safeName(g.name)}`; }
function canOrganise(){ return !!(NATIVE&&NP("Folder")&&savedFolders().clips); }
/* which clips go where: only clips that came from the remembered clips folder, and not those already in their place */
function organisePlan(onlyKnown){ const fo=savedFolders().clips; if(!fo) return []; const C=buildCollections(), root=fo.uri+"/document/", out=[];
  S.clips.forEach((c,ci)=>{ if(!c.samples||c._dupOf||!c.doc||!c.docParent||!String(c.doc).startsWith(root)) return; const g=C.byId.get(C.byClip[ci]); if(!g) return;
    if(g.id.startsWith("f:")){ if(!isAppFolder(g.id.slice(2))) return; const path=genrePath(g); if((c.folder||"")!==path) out.push({ci,path}); return; } /* the app's own folders move to the current layout; yours stay as they are */
    if(onlyKnown&&!catOf(c)) return; // filing by itself waits until the clip has been read
    const path=fileTarget(ci,g,C); if((c.folder||"")===path) return; out.push({ci,path}); });
  return out; }
/* where a clip goes: an existing collection folder when it belongs with that scene (same kind, close in look), so new
   clips join the folders you have instead of starting near-identical new ones; otherwise its own collection's folder */
function fileTarget(ci,g,C){ const c=S.clips[ci], r=catOf(c), v=placeVec(c); let best=null, bs=0;
  for(const f of C.list){ if(!f.id.startsWith("f:")||!f.n) continue; if(r&&f.cat&&f.cat!==r.c) continue; const fv=collVec(f); if(!fv||!v) continue;
    let sc=dotV(fv,v); if(f.name.split(" · ")[0]===g.auto.split(" · ")[0]) sc+=0.04; if(sc>bs){ bs=sc; best=f; } }
  if(best&&bs>=0.84) return isAppFolder(best.id.slice(2))?genrePath(best):best.id.slice(2);
  return genrePath(g); }
/* after every organising: empty folders the app made (old category folders included) are removed */
async function tidyFolders(fo){ const FP=NP("Folder"); if(!FP||!fo||!FP.cleanEmpty) return 0; try{ const r=await FP.cleanEmpty({uri:fo.uri,names:appTops()}); if(r&&r.removed) crumb(`tidied: ${r.removed} empty folder${r.removed===1?"":"s"} removed`); return (r&&r.removed)||0; }catch(e){ crumb("tidy failed: "+(e&&e.message||e)); return 0; } }
function autoFileOn(){ try{ return localStorage.getItem("beatsplicerAutoFile")==="1"; }catch(e){ return false; } }
let _afT=0; function autoFileSoon(){ if(!canOrganise()||!autoFileOn()) return; clearTimeout(_afT); _afT=setTimeout(()=>{ if(!S.running&&!S._organising&&organisePlan(true).length) organiseFolder({auto:true}).catch(()=>{}); },4000); }
let _orgArm=0;
async function organiseFolder(opts){ const auto=!!(opts&&opts.auto), FP=NP("Folder"), b=$("collOrg"); let fo=savedFolders().clips; if(!FP||!fo||S.running||S._organising) return;
  const plan=organisePlan(auto); if(!plan.length){ if(!auto) status("Everything is already in its folder."); return; }
  if(auto){ let w=false; try{ w=!!(await FP.check({uri:fo.uri})).write; }catch(e){} if(!w){ S._autoFileBlocked=true; renderOrganise(); return; } } // by itself it never asks; the sheet says how to allow it
  else if(Date.now()-_orgArm>5000){ _orgArm=Date.now(); b.textContent=`Tap again to move ${plan.length} clips into subfolders of “${fo.name}”`; setTimeout(()=>{ if(Date.now()-_orgArm>=5000) renderOrganise(); },5100); return; }
  _orgArm=0; let ok=auto; if(!ok) try{ ok=!!(await FP.check({uri:fo.uri})).write; }catch(e){}
  if(!ok){ status(`Choose “${fo.name}” again and allow the app to change it, so it can organise the folder.`); let f; try{ f=await FP.pick(); }catch(e){ renderOrganise(); return; }
    if(f.uri!==fo.uri){ status(`That’s a different folder from “${fo.name}”. Choose “${fo.name}” itself to organise it.`,true); renderOrganise(); return; }
    saveFolder("clips",{uri:f.uri,name:f.name||fo.name}); fo=savedFolders().clips; }
  S._organising=true; const log={at:Date.now(), folder:fo.name, uri:fo.uri, items:[]}, dirs=new Map(); let moved=0, failed=0;
  try{ for(let k=0;k<plan.length;k++){ const {ci,path}=plan[k], c=S.clips[ci]; if(!c) continue;
      if(k%5===0) status(`Organising “${fo.name}”: ${k+1} of ${plan.length}…`);
      try{ if(!dirs.has(path)) dirs.set(path,(await FP.mkdirs({uri:fo.uri,path})).dir); const to=dirs.get(path);
        const r=await FP.move({doc:c.doc,from:c.docParent,to}); log.items.push({key:clipKey(ci),name:c.name,doc:r.doc,at:to,back:c.docParent,folder:c.folder||""});
        c.doc=r.doc; c.docParent=to; c.folder=path; delete collUser().moves[clipKey(ci)]; moved++; }
      catch(e){ failed++; if(failed<=3) crumb(`organise: couldn't move ${c.name}: ${e&&e.message||e}`); } } }
  finally{ S._organising=false; if(log.items.length){ const L=movesLog(); L.push(log); saveMovesLog(L); } saveCollUser(); buildCollections(); saveProjectSoon(); }
  const tidied=moved?await tidyFolders(fo):0;
  crumb(`organised “${fo.name}”: ${moved} moved into ${dirs.size} folders, ${failed} failed`);
  if(moved) try{ if(!auto) localStorage.setItem("beatsplicerAutoFile","1"); }catch(e){} S._autoFileBlocked=false; // from now on new clips are filed as they arrive
  if(auto) status(moved===1?`Filed 1 new clip into its folder in “${fo.name}”.`:`Filed ${moved} new clips into their folders in “${fo.name}”.`);
  else status(`Moved ${moved} clips into ${dirs.size} folders in “${fo.name}”.`+(tidied?(tidied===1?" Removed 1 empty folder.":` Removed ${tidied} empty folders.`):"")+(failed?` Couldn’t move ${failed}.`:"")+" Put them back undoes it.",failed>0);
  renderCollSheet(); renderCollBar(); }
async function unorganiseFolder(){ const FP=NP("Folder"), L=movesLog(), log=L[L.length-1]; if(!FP||!log||S.running||S._organising) return;
  S._organising=true; let back=0, failed=0;
  try{ for(let k=log.items.length-1;k>=0;k--){ const it=log.items[k]; if(k%5===0) status(`Putting clips back in “${log.folder}”: ${log.items.length-k} of ${log.items.length}…`);
      try{ const r=await FP.move({doc:it.doc,from:it.at,to:it.back}); const ci=S.clips.findIndex((c,i)=>clipKey(i)===it.key); if(ci>=0){ const c=S.clips[ci]; c.doc=r.doc; c.docParent=it.back; c.folder=it.folder; } back++; }
      catch(e){ failed++; if(failed<=3) crumb(`put back: couldn't move ${it.name}: ${e&&e.message||e}`); } } }
  finally{ S._organising=false; L.pop(); saveMovesLog(L); buildCollections(); saveProjectSoon(); }
  const tidied=await tidyFolders(savedFolders().clips);
  status(`Put ${back} clips back where they were in “${log.folder}”.`+(tidied?(tidied===1?" Removed 1 empty folder.":` Removed ${tidied} empty folders.`):"")+(failed?` Couldn’t move ${failed}.`:""),failed>0);
  renderCollSheet(); renderCollBar(); }
function renderOrganise(){ const row=$("collOrgRow"); if(!row) return; row.hidden=!canOrganise(); if(row.hidden) return; const fo=savedFolders().clips, n=organisePlan().length, L=movesLog();
  const af=$("collAuto"); if(af){ af.checked=autoFileOn(); $("collAutoNote").hidden=!S._autoFileBlocked; }
  $("collOrg").textContent=n?`Organise “${fo.name}” into subfolders (${n} clips)`:`“${fo.name}” is organised`; $("collOrg").disabled=!n;
  $("collUndo").hidden=!L.length; if(L.length) $("collUndo").textContent=`Put them back (${L[L.length-1].items.length} clips)`; }

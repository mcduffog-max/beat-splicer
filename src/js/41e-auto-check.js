/* ---------------- New clips in your linked folders, when the app opens ----------------
   When the app opens (or you come back to it after 10 minutes or more), it looks in the folders this project is
   linked to and brings in clips that are new since it last looked:
   - the phone folder (Android app): no data used, so always;
   - the Google Drive folder: downloads on Wi-Fi; on mobile data it says how many are waiting, with a button. On the
     website Google doesn't allow signing in by itself, so it offers the check as one tap instead.
   Only clips it has never seen come in, so a clip you removed from the project stays removed (Check for new clips /
   Load again still bring back anything missing). Nothing happens when the open project doesn't use that folder. */
function onMobileData(){ const c=navigator.connection; return !!(c&&(c.saveData||c.type==="cellular")); }
function seenStore(){ try{ return JSON.parse(localStorage.getItem("beatsplicerSeen")||"{}")||{}; }catch(e){ return {}; } }
function seenGet(k){ const v=seenStore()[k]; return v?new Set(v):null; }
function seenPut(k,set){ const all=seenStore(); all[k]=[...set].slice(-6000); try{ localStorage.setItem("beatsplicerSeen",JSON.stringify(all)); }catch(e){} }
/* a small bar under the video: what's waiting, one button */
function autoNudge(text,go,fn){ const b=$("autoNudge"); if(!b) return; $("autoNudgeT").textContent=text; $("autoNudgeGo").textContent=go; b.hidden=false;
  $("autoNudgeGo").onclick=()=>{ b.hidden=true; fn(); }; $("autoNudgeX").onclick=()=>{ b.hidden=true; }; }
async function autoFolderCheck(){ const fo=savedFolders().clips, FP=NP("Folder"); if(!fo||!FP||!S.clips.length) return 0;
  let list; try{ list=((await FP.list({uri:fo.uri})).files||[]).filter(f=>MEDIA_RE.test(f.name)&&!/^audio\//.test(f.mime||mimeGuess(f.name))); }catch(e){ crumb("auto check: phone folder not readable"); return 0; }
  const key=f=>f.name+"|"+f.size, inProj=new Set(S.clips.map(c=>c.name+"|"+(c.file?c.file.size:0)));
  if(!list.some(f=>inProj.has(key(f)))) return 0; /* this project doesn't use the folder */
  const k="f:"+fo.uri; const seen=seenGet(k)||new Set(list.filter(f=>inProj.has(key(f))).map(key)); list.forEach(f=>{ if(inProj.has(key(f))) seen.add(key(f)); });
  const fresh=list.filter(f=>!seen.has(key(f))&&!inProj.has(key(f))); seenPut(k,seen); if(!fresh.length) return 0;
  const want=new Set(fresh.map(key)); const r=await nativeFolderFiles(fo,f=>want.has(key(f)),t=>status(t));
  if(r.files.length) await takeFiles(r.files); fresh.forEach(f=>seen.add(key(f))); seenPut(k,seen);
  status(r.files.length===1?`Brought in 1 new clip from “${fo.name}”.`:`Brought in ${r.files.length} new clips from “${fo.name}”.`); return r.files.length; }
let _autoAt=0;
async function autoCheckLinked(why){ if(Date.now()-_autoAt<60e3) return; _autoAt=Date.now();
  /* after the project has reopened (or you've chosen not to), never during an export. On a phone with a big library the
     restore takes much longer than 6 s, and checking the folder in the middle of it brought clips in while the project was
     still being rebuilt (Paul's app got stuck on reopening, Dec 2026). */
  const busy=()=>_heavyN>0||S.running||S._restoring||!$("restoreBox").hidden;
  for(let k=0;k<150&&busy();k++) await new Promise(r=>setTimeout(r,2000));
  if(busy()){ _autoAt=0; return; } crumb(`auto check (${why})`);
  try{ if(NATIVE) await autoFolderCheck(); }catch(e){ crumb("auto check folder: "+(e&&e.message)); }
  const L=typeof driveLink==="function"&&driveLink(); if(!L) return;
  if(NATIVE) { try{ await driveSync(false,true); }catch(e){} }
  else if(S.clips.length&&!DRV.token) autoNudge(t(`Look in “${L.name||"your Google Drive folder"}” for new clips?`),t("Check now"),()=>driveSync(true,true));
  else if(S.clips.length){ try{ await driveSync(false,true); }catch(e){} } }
setTimeout(()=>autoCheckLinked("open"),6000);
{ let hiddenAt=0; document.addEventListener("visibilitychange",()=>{ if(document.hidden){ hiddenAt=Date.now(); return; } if(hiddenAt&&Date.now()-hiddenAt>10*60e3) autoCheckLinked("back"); }); }

/* ---------------- A linked Google Drive folder ----------------
   Paste a Drive folder's link and the app brings its videos and photos in, subfolders included (each becomes its own
   collection, like a folder on the phone). The link is remembered: "Check for new clips" brings in only what's new,
   and in the Android app it checks by itself on Wi-Fi when the app opens.
   - Sign-in: on the website, Google's web sign-in with the same Google client ID as YouTube (read-only Drive access).
     Google refuses that inside app web views, so the Android app asks Android's own Google sign-in (DriveAuthPlugin).
   - Files stream straight into the app's own storage (the "kept" folder the app already tidies), so big videos never
     sit in memory, a reopened project finds them, and a clip already brought in is never downloaded twice.
   - Newest first; when the phone hasn't room for everything, it brings in what fits and says so.
   - Read-only: nothing in Drive is moved or changed. */
const DRIVE_SCOPE="https://www.googleapis.com/auth/drive.readonly", DRIVE_API="https://www.googleapis.com/drive/v3/files", DRIVE_FOLDER="application/vnd.google-apps.folder";
const DRV={token:null,exp:0,busy:false,stop:false};
function driveLink(){ try{ return JSON.parse(localStorage.getItem("beatsplicerDrive")||"null"); }catch(e){ return null; } }
function setDriveLink(v){ try{ if(v) localStorage.setItem("beatsplicerDrive",JSON.stringify(v)); else localStorage.removeItem("beatsplicerDrive"); }catch(e){} }
function driveAvailable(){ return !HOSTED; }
function driveFolderId(s){ s=String(s||"").trim(); const m=/\/folders\/([\w-]{10,})/.exec(s)||/[?&]id=([\w-]{10,})/.exec(s); if(m) return m[1]; return /^[\w-]{20,}$/.test(s)?s:null; }
function driveErr(code,msg){ const e=new Error(msg||code); e.code=code; return e; }
async function driveToken(interactive){ if(DRV.token&&Date.now()<DRV.exp-60000) return DRV.token;
  if(NATIVE){ const P=window.Capacitor&&Capacitor.Plugins&&Capacitor.Plugins.DriveAuth; if(!P) throw driveErr("UPDATE");
    let r; try{ r=await P.authorize({scope:DRIVE_SCOPE,interactive:!!interactive}); }catch(e){ throw driveErr(String(e&&e.code||"ERR"),String(e&&e.message||e)); }
    if(!r||!r.token) throw driveErr("CANCELLED"); DRV.token=r.token; DRV.exp=Date.now()+50*60e3; return DRV.token; }
  const id=ytClientId(); if(!id) throw driveErr("NEED_CLIENT"); if(!interactive) throw driveErr("NEED_TAP");
  await loadGIS(); return new Promise((res,rej)=>{ const tc=google.accounts.oauth2.initTokenClient({client_id:id, scope:DRIVE_SCOPE,
    callback:r=>{ if(r&&r.access_token){ DRV.token=r.access_token; DRV.exp=Date.now()+(+r.expires_in||3600)*1000; res(DRV.token); } else rej(driveErr("CANCELLED",r&&r.error)); },
    error_callback:e=>rej(driveErr("CANCELLED",e&&e.type))}); tc.requestAccessToken({prompt:""}); }); }
async function driveGet(url,interactive){ const go=async()=>fetch(url,{headers:{Authorization:"Bearer "+await driveToken(interactive)}});
  let r=await go(); if(r.status===401){ DRV.token=null; r=await go(); }
  if(!r.ok){ let m=""; try{ const j=await r.json(); m=j.error&&j.error.message||""; }catch(e){} throw driveErr("HTTP"+r.status,m); } return r; }
const isDriveMedia=f=>/^(video|image)\//.test(f.mimeType||"")||/\.(mp4|mov|m4v|webm|3gp|mkv|jpe?g|png|webp|heic)$/i.test(f.name||"");
async function driveList(folderId,interactive){ const meta=await (await driveGet(`${DRIVE_API}/${folderId}?fields=id,name,mimeType&supportsAllDrives=true`,interactive)).json();
  if(meta.mimeType!==DRIVE_FOLDER) throw driveErr("NOT_FOLDER");
  const out=[], queue=[{id:folderId,path:""}]; let folders=0;
  while(queue.length){ const q=queue.shift(); let page="";
    do{ const u=`${DRIVE_API}?q=${encodeURIComponent(`'${q.id}' in parents and trashed=false`)}&fields=${encodeURIComponent("nextPageToken,files(id,name,mimeType,size,modifiedTime)")}&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true${page?"&pageToken="+encodeURIComponent(page):""}`;
      const j=await (await driveGet(u,interactive)).json();
      for(const f of j.files||[]){ if(f.mimeType===DRIVE_FOLDER){ if(q.path.split("/").filter(Boolean).length<4&&folders<400){ folders++; queue.push({id:f.id,path:(q.path?q.path+"/":"")+f.name}); } }
        else if(isDriveMedia(f)&&+f.size>0) out.push({id:f.id,name:f.name,mimeType:f.mimeType,size:+f.size,lm:Date.parse(f.modifiedTime)||0,path:q.path}); }
      page=j.nextPageToken||""; } while(page);
    status(`Looking in “${meta.name}”: ${out.length} clips so far…`); }
  return {name:meta.name,files:out}; }
const driveProbe=d=>({name:d.name,size:d.size,lastModified:d.lm});
/* one file: from the app's own copy if it's already there, else streamed from Drive into it */
async function driveFetch(d,onBytes){ const n=keptName(driveProbe(d)), dir=await keptDir(), type=d.mimeType||mimeGuessAny(d.name);
  const mk=g=>{ const f=new File([g],d.name,{type,lastModified:d.lm}); if(dir) f._kept=n; f._drive=d.id; f._path=(d.path?d.path+"/":"")+d.name; return f; };
  if(dir){ try{ const g=await (await dir.getFileHandle(n)).getFile(); if(g.size===d.size){ onBytes(d.size); return mk(g); } }catch(e){} }
  const r=await driveGet(`${DRIVE_API}/${d.id}?alt=media&supportsAllDrives=true`,false);
  if(dir&&r.body){ const h=await dir.getFileHandle(n,{create:true}), w=await h.createWritable(), rd=r.body.getReader();
    try{ for(;;){ if(DRV.stop) throw driveErr("STOPPED"); const {done,value}=await rd.read(); if(done) break; await w.write(value); onBytes(value.length); } await w.close(); }
    catch(e){ try{ await w.abort(); }catch(x){} try{ await dir.removeEntry(n); }catch(x){} try{ rd.cancel(); }catch(x){} throw e; }
    return mk(await h.getFile()); }
  const b=await r.blob(); onBytes(b.size); return mk(b); }
function driveHave(){ const s=new Set(); (S.clips||[]).forEach(c=>{ const f=c.file; if(!f) return; if(f._drive) s.add(f._drive); if(f._kept) s.add(f._kept); /* a reopened project's file keeps its copy's name, not its date */ s.add(keptName(f)); }); return s; }
async function driveSync(interactive,auto){ const L=driveLink(); if(!L||DRV.busy) return; DRV.busy=true; DRV.stop=false; renderDrive(); let got=0, skipped=0;
  try{ const {name,files}=await driveList(L.id,interactive); L.name=name; L.count=files.length;
    const have=driveHave(), inProj=d=>have.has(d.id)||have.has(keptName(driveProbe(d)));
    const seen=new Set(L.seen||files.filter(inProj).map(d=>d.id)); files.forEach(d=>{ if(inProj(d)) seen.add(d.id); }); L.seen=[...seen];
    let todo=files.filter(d=>!inProj(d)&&(!auto||!seen.has(d.id))).sort((a,b)=>b.lm-a.lm); /* by itself: only clips it has never seen, so clips you removed stay removed */
    if(auto){ if(!files.some(inProj)){ setDriveLink(L); return; } /* this project doesn't use the folder */
      if(!todo.length){ L.checked=Date.now(); setDriveLink(L); return; }
      if(onMobileData()){ setDriveLink(L); autoNudge(todo.length===1?t(`1 new clip in “${name}” on Google Drive.`):t(`${todo.length} new clips in “${name}” on Google Drive.`),t("Bring them in"),()=>driveSync(true)); return; } }
    if(!todo.length){ L.checked=Date.now(); setDriveLink(L); status(`“${name}” has nothing new: all ${files.length} clips are already here.`); return; }
    const need=todo.reduce((a,d)=>a+d.size,0); const {room}=typeof tidyKept==="function"?await tidyKept(need,todo.map(d=>keptName(driveProbe(d)))):{room:Infinity};
    if(need>room){ let sum=0; const fit=[]; for(const d of todo){ if(sum+d.size>room) continue; sum+=d.size; fit.push(d); } skipped=todo.length-fit.length; todo=fit; }
    const total=todo.reduce((a,d)=>a+d.size,0); let done=0, batch=[], lastAdd=Date.now(); const adds=[];
    const flush=()=>{ if(batch.length){ adds.push(addClips(batch)); batch=[]; lastAdd=Date.now(); } };
    let i=0; const worker=async()=>{ while(i<todo.length&&!DRV.stop){ const d=todo[i++];
        try{ const f=await driveFetch(d,b=>{ done+=b; bgProgress("drive","Bringing in clips from Google Drive",done,total); }); batch.push(f); got++; }
        catch(e){ if(e.code==="STOPPED") break; if(e.code==="NEED_TAP"||e.code==="HTTP401"){ DRV.stop=true; DRV.stopWhy="token"; break; } crumb(`drive: couldn't bring in ${d.name}: ${e.message}`); }
        if(batch.length>=8||Date.now()-lastAdd>30000) flush(); } };
    await Promise.all([worker(),worker()]); flush(); await Promise.all(adds);
    L.checked=Date.now(); todo.forEach(d=>seen.add(d.id)); L.seen=[...seen]; setDriveLink(L);
    const left=todo.length-got;
    status(DRV.stopWhy==="token"?`Brought in ${got} clips from “${name}”. Google's sign-in ran out: tap Check for new clips to bring in the other ${left}.`
      :skipped?`Brought in ${got} clips from “${name}”, newest first. There's no room on this device for the other ${skipped}: free some space, then check again.`
      :left?`Brought in ${got} of ${todo.length} new clips from “${name}”. Check again to try the rest.`
      :got===1?`Brought in 1 new clip from “${name}”.`:`Brought in ${got} new clips from “${name}”.`); }
  catch(e){ if(!L.name&&/^(HTTP404|HTTP403|NOT_FOLDER)$/.test(e.code||"")){ setDriveLink(null); } /* a link that never worked isn't kept */
    if(!interactive&&/^(NEED_TAP|CANCELLED|UPDATE|NEED_CLIENT)$/.test(e.code||"")) crumb(`drive: quiet check skipped (${e.code})`); else driveShowError(e); }
  finally{ DRV.busy=false; DRV.stopWhy=null; bgProgress("drive",null); renderDrive(); } }
function driveShowError(e){ const c=e&&e.code||"", m=String(e&&e.message||"");
  crumb(`drive: ${c} ${m}`.slice(0,200));
  if(c==="NEED_CLIENT"){ $("driveSetup").hidden=false; status("Linking Google Drive needs your Google client ID first: see the steps under the folder link.",true); return; }
  if(c==="NEED_TAP"){ status("Tap Check for new clips to sign in to Google Drive again."); return; }
  if(c==="UPDATE"){ status("This version of the app can't sign in to Google Drive yet. Update the app, then try again.",true); return; }
  if(c==="CANCELLED"){ status("Google Drive sign-in was cancelled."); return; }
  if(c==="NOT_FOLDER"){ status("That link is to a file, not a folder. Open the folder in Google Drive and copy its link instead.",true); return; }
  if(c==="HTTP404"){ status("Couldn't find that folder. Check the link, and that the Google account you signed in with can open it.",true); return; }
  if(c==="HTTP403"&&/has not been used|is disabled|not enabled/i.test(m)){ status("Turn on the Google Drive API in your Google Cloud project (APIs & Services › Library › Google Drive API), then try again.",true); $("driveSetup").hidden=false; return; }
  if(NATIVE&&(c==="10"||c==="8"||/DEVELOPER_ERROR|UNREGISTERED_ON_API_CONSOLE|^10:/i.test(m))){ status("Google Drive linking isn't switched on for this app yet: it needs a one-time registration with Google. Until then, use Choose from Google Drive or Files.",true); return; } /* 8 UNREGISTERED_ON_API_CONSOLE / 10 DEVELOPER_ERROR: no Android client for this package and key */
  status(`Couldn't reach Google Drive: ${m||c}. Check the connection and try again.`,true); }
/* ---- the panel ---- */
function renderDrive(){ const box=$("driveBox"); if(!box) return; const L=driveLink(), on=!!L;
  $("driveBtn").hidden=!driveAvailable(); $("driveBtnWord").textContent=on?(L.name?t(`Google Drive: ${L.name}`):t("Linking the Google Drive folder…")):t("Link a Google Drive folder");
  $("driveLinked").hidden=!on; $("driveNew").hidden=on;
  if(on){ const ago=L.checked?Math.round((Date.now()-L.checked)/60000):null;
    $("driveWho").textContent=[L.name?t(`Linked: “${L.name}”`):t("Looking in the folder…"), L.count!=null?t(`Clips in it: ${L.count}`):"", ago==null?"":ago<1?t("Checked just now"):ago<120?t(`Checked ${ago} min ago`):t(`Checked ${Math.round(ago/60)} h ago`)].filter(Boolean).join(" · "); }
  $("driveCheck").disabled=DRV.busy; $("driveGo").disabled=DRV.busy; $("driveStop").hidden=!DRV.busy;
  $("driveHow").hidden=NATIVE||!!GOOGLE.webClientId; /* registered: nothing to set up */ $("driveSetupWeb").hidden=NATIVE; $("driveSetupApp").hidden=!NATIVE; $("driveClientRow").hidden=NATIVE; if($("driveClient")&&!$("driveClient").value) $("driveClient").value=ytClientId(); }
$("driveBtn").onclick=()=>{ const b=$("driveBox"); b.hidden=!b.hidden; renderDrive(); if(!b.hidden&&!NATIVE&&ytClientId()) loadGIS().catch(()=>{}); if(!b.hidden&&!driveLink()) setTimeout(()=>$("driveUrl").focus(),50); };
$("driveGo").onclick=()=>{ const id=driveFolderId($("driveUrl").value); if(!id){ status("Paste the link of a Google Drive folder (it has /folders/ in it).",true); return; }
  setDriveLink({id,name:"",linkedAt:Date.now()}); renderDrive(); driveSync(true); };
$("driveCheck").onclick=()=>driveSync(true);
$("driveStop").onclick=()=>{ DRV.stop=true; };
$("driveUnlink").onclick=()=>{ setDriveLink(null); DRV.token=null; renderDrive(); status("Unlinked the Google Drive folder. Clips already brought in stay in your project."); };
$("driveSave").onclick=()=>{ const v=$("driveClient").value.trim(); if(!/\.apps\.googleusercontent\.com$/.test(v)){ status("That doesn't look like a Google client ID: it ends in .apps.googleusercontent.com.",true); return; }
  try{ localStorage.setItem("beatsplicerYTClient",v); }catch(e){} $("driveSetup").hidden=true; status("Saved. Now link the folder."); if(typeof renderYT==="function") renderYT(); };
$("driveHow").onclick=()=>{ $("driveSetup").hidden=!$("driveSetup").hidden; };
setTimeout(renderDrive,0); /* after the rest of the app has set up */
/* ---- choosing the folder: a small Drive browser, instead of pasting a link ---- */
const DP={stack:[],busy:false,n:0};
async function drivePickOpen(){ try{ await driveToken(true); }catch(e){ driveShowError(e); return; }
  DP.stack=[{id:"root",name:t("My Drive")}]; $("drivePicker").hidden=false; $("drivePick").hidden=true; driveBrowse(); }
async function driveBrowse(){ const cur=DP.stack[DP.stack.length-1], list=$("driveList"); DP.busy=true; renderCrumbs();
  list.textContent=t("Opening…"); $("driveUse").disabled=true; $("driveHere").textContent="";
  try{ const shared=cur.id==="shared";
    const q=shared?`sharedWithMe=true and mimeType='${DRIVE_FOLDER}' and trashed=false`:`'${cur.id}' in parents and trashed=false and (mimeType='${DRIVE_FOLDER}' or mimeType contains 'video/' or mimeType contains 'image/')`;
    const j=await (await driveGet(`${DRIVE_API}?q=${encodeURIComponent(q)}&fields=${encodeURIComponent("files(id,name,mimeType)")}&orderBy=folder,name&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true`,true)).json();
    if(DP.stack[DP.stack.length-1]!==cur) return; /* moved on meanwhile */
    const files=j.files||[], folders=files.filter(f=>f.mimeType===DRIVE_FOLDER); DP.n=files.length-folders.length; list.innerHTML="";
    const row=(name,cls,fn)=>{ const b=document.createElement("button"); b.type="button"; b.className="drive-row "+cls; b.textContent=name; b.onclick=fn; list.appendChild(b); };
    if(cur.id==="root") row(t("Shared with me"),"is-shared",()=>{ DP.stack.push({id:"shared",name:t("Shared with me")}); driveBrowse(); });
    folders.forEach(f=>row(f.name,"is-folder",()=>{ DP.stack.push({id:f.id,name:f.name}); driveBrowse(); }));
    if(!folders.length&&cur.id!=="root") { const p=document.createElement("p"); p.className="small"; p.textContent=t("No folders inside this one."); list.appendChild(p); }
    $("driveHere").textContent=shared?t("Open a shared folder to use it."):DP.n?t(`Clips and photos here: ${DP.n}, plus any in the folders inside`):t("No clips directly in this folder; any in the folders inside come in too.");
    $("driveUse").disabled=shared; $("driveUse").textContent=cur.id==="root"?t("Use all of My Drive"):t(`Use “${cur.name}”`); }
  catch(e){ list.textContent=""; driveShowError(e); }
  finally{ DP.busy=false; } }
function renderCrumbs(){ const c=$("driveCrumbs"); c.innerHTML=""; DP.stack.forEach((x,k)=>{ if(k){ const s=document.createElement("span"); s.textContent=" › "; s.setAttribute("aria-hidden","true"); c.appendChild(s); }
  const b=document.createElement("button"); b.type="button"; b.className="drive-crumb"; b.textContent=x.name; if(k===DP.stack.length-1) b.setAttribute("aria-current","location");
  b.onclick=()=>{ DP.stack=DP.stack.slice(0,k+1); driveBrowse(); }; b.setAttribute("data-noi18n",""); c.appendChild(b); }); }
$("drivePick").onclick=()=>drivePickOpen();
$("driveUse").onclick=()=>{ const cur=DP.stack[DP.stack.length-1]; if(!cur||cur.id==="shared") return; $("drivePicker").hidden=true; $("drivePick").hidden=false;
  setDriveLink({id:cur.id,name:cur.id==="root"?t("My Drive"):cur.name,linkedAt:Date.now()}); renderDrive(); driveSync(true); };

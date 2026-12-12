/* ---------------- You: your photo and name, quietly in the top bar ----------------
   The photo is cropped to a circle and kept small (160 px) on this device with the name; nothing is sent anywhere.
   A GIF (or animated WebP) is kept as it is, in the app's own storage, so it keeps moving; its first frame is kept as
   the still, shown when the phone asks for reduced motion or if the animated file can't be read.
   The top bar stays pinned while the page scrolls, so they're always in view. On phones the theme switch moves into
   this panel to make room. */
function meLoad(){ try{ return JSON.parse(localStorage.getItem("beatsplicerMe")||"{}")||{}; }catch(e){ return {}; } }
let ME=meLoad();
function meSave(){ try{ localStorage.setItem("beatsplicerMe",JSON.stringify(ME)); }catch(e){ status("Couldn't keep your photo on this device (storage is full).",true); } }
function initials(n){ const w=String(n||"").trim().split(/\s+/).filter(Boolean); return (w.length>1?w[0][0]+w[w.length-1][0]:(w[0]||"").slice(0,2)).toUpperCase(); }
const ME_ANIM_MAX=8e6, meCalm=()=>!!(window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches); let meAnimUrl=null;
async function meDir(){ try{ return await navigator.storage.getDirectory(); }catch(e){ return null; } }
async function meAnimSave(file){ const d=await meDir(); if(!d) throw new Error("no storage"); const h=await d.getFileHandle("me-avatar",{create:true}), w=await h.createWritable(); await w.write(file); await w.close(); }
async function meAnimLoad(){ if(!ME.anim) return; try{ const d=await meDir(), f=await (await d.getFileHandle("me-avatar")).getFile(); if(meAnimUrl) URL.revokeObjectURL(meAnimUrl); meAnimUrl=URL.createObjectURL(f); renderMe(); }catch(e){ delete ME.anim; meSave(); } }
async function meAnimDrop(){ if(meAnimUrl){ URL.revokeObjectURL(meAnimUrl); meAnimUrl=null; } try{ const d=await meDir(); if(d) await d.removeEntry("me-avatar"); }catch(e){} }
function renderMe(){ const n=(ME.name||"").trim(), ini=initials(n), src=ME.anim&&meAnimUrl&&!meCalm()?meAnimUrl:ME.img;
  [["meImg","meInit"],["meBigImg","meBigInit"]].forEach(([im,it])=>{ const I=$(im); if(ME.img){ if(I.getAttribute("src")!==src) I.src=src; I.hidden=false; $(it).textContent=""; $(it).hidden=true; } else { I.hidden=true; I.removeAttribute("src"); $(it).hidden=false; $(it).textContent=ini; } });
  $("whoName").hidden=!n; $("whoName").textContent=n; $("meNoImg").hidden=!ME.img;
  const lab=n?`${n}: photo, name and theme`:"Your profile: photo, name and theme"; $("meBtn").title=lab; $("meBtn").setAttribute("aria-label",lab);
  const t=document.documentElement.getAttribute("data-theme")||"system"; document.querySelectorAll("[data-theme-set]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.themeSet===t))); }
async function setMePhoto(file){ const anim=/^image\/(gif|webp|apng)$/i.test(file.type)||/\.(gif|webp)$/i.test(file.name||"");
  try{ const bmp=await createImageBitmap(file), z=Math.min(bmp.width,bmp.height), c=document.createElement("canvas"); c.width=c.height=160;
    const g=c.getContext("2d"); g.imageSmoothingQuality="high"; g.drawImage(bmp,(bmp.width-z)/2,(bmp.height-z)/2.6,z,z,0,0,160,160); bmp.close&&bmp.close(); /* centred, a touch high: faces sit in the upper middle */
    ME.img=c.toDataURL("image/jpeg",0.86); await meAnimDrop(); delete ME.anim;
    if(anim&&file.size<=ME_ANIM_MAX){ try{ await meAnimSave(file); ME.anim=true; meAnimUrl=URL.createObjectURL(file); }catch(e){} } /* keep it moving */
    else if(anim) status("That GIF is over 8 MB, so its first frame is used as your photo. A smaller GIF will keep moving.");
    meSave(); renderMe(); }
  catch(e){ status("Couldn't read that photo. Try a JPEG, PNG or GIF.",true); } }
$("meBtn").onclick=()=>{ const b=$("meBox"); b.hidden=!b.hidden; if(!b.hidden){ $("meName").value=ME.name||""; renderMe(); renderMeBuild(); if(!ME.name) $("meName").focus(); } };
/* which version is running, so "is my phone on the latest?" has an answer: the Android build number, and the latest one
   when the app has checked; on the website, the date and commit the page was built from */
async function renderMeBuild(){ const el=$("meBuild"); if(!el) return; const stamp=String(BUILD).replace(/^dev$/,"");
  if(!NATIVE){ el.textContent=t("This version: website")+(stamp?" · "+stamp:""); return; }
  let have=null; try{ have=+(await NP("AppUpdate").info()).versionCode||null; }catch(e){}
  const u=S._appUpd, latest=u&&u.latest>0?u.latest:null;
  el.textContent=(have?t(`This version: Android app build ${have}`):t("This version: Android app"))+(latest?(latest>have?" · "+t(`build ${latest} is ready`):" · "+t("up to date")):"")+(stamp?" · "+stamp:"");
  $("meUpd").hidden=false; }
$("meUpd").onclick=async()=>{ const b=$("meUpd"); b.disabled=true; try{ const i=await appUpdateCheck(false); if(i&&i.latest>i.have) await appUpdateNow(); }finally{ b.disabled=false; renderMeBuild(); } };
$("meClose").onclick=()=>{ $("meBox").hidden=true; };
$("meFile").onchange=e=>{ const f=e.target.files&&e.target.files[0]; e.target.value=""; if(f) setMePhoto(f); };
$("meNoImg").onclick=()=>{ delete ME.img; delete ME.anim; meAnimDrop(); meSave(); renderMe(); };
$("meName").addEventListener("input",()=>{ ME.name=$("meName").value.replace(/\s+/g," ").slice(0,30); meSave(); renderMe(); });
$("meName").addEventListener("keydown",e=>{ if(e.key==="Enter"){ e.preventDefault(); $("meBox").hidden=true; } });
document.querySelectorAll("[data-theme-set]").forEach(b=>b.onclick=()=>{ applyTheme(b.dataset.themeSet); renderMe(); });
renderMe(); meAnimLoad();
if(window.matchMedia) try{ matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change",renderMe); }catch(e){}

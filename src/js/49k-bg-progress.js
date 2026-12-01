/* ---------------- Background work you can watch ----------------
   Learning what's in the clips, finding their moments and describing them run in the background and can take a while
   with hundreds of clips. A slim bar under the video shows the job, how far it is (%) and roughly how long is left,
   worked out from the pace so far (shown once there's enough to go on). The status wheel shows the same percentage. */
var BG={}; /* var: the status wheel asks before this part has run */
function bgProgress(key,label,done,total){ BG=BG||{}; if(label==null){ delete BG[key]; renderBg(); return; }
  let b=BG[key]; if(!b||b.label!==label){ b=BG[key]={label,t0:performance.now(),d0:done,at:Date.now()}; }
  b.done=Math.max(0,Math.min(total,done)); b.total=Math.max(1,total); b.upd=Date.now(); renderBg(); }
function bgActive(){ if(!BG) return null; for(const k in BG) if(Date.now()-(BG[k].upd||0)>180e3) delete BG[k]; /* a job that stopped without saying so (an error) */ const L=Object.values(BG); return L.length?L.sort((a,b)=>b.at-a.at)[0]:null; }
function bgFrac(){ const b=bgActive(); return b?b.done/b.total:null; }
function bgEta(b){ const el=(performance.now()-b.t0)/1000, got=b.done-b.d0; if(el<8||got<=0||got/b.total<0.02) return "";
  const s=(b.total-b.done)/(got/el); if(s<45) return t("Less than a minute left"); if(s<90) return t("About a minute left"); if(s<3600) return t(`About ${Math.round(s/60)} min left`);
  return t(`About ${Math.floor(s/3600)} h ${Math.round((s%3600)/60)} min left`); } /* numbered {0}{1} in the catalogue */
let _bgT=0; function renderBg(){ if(_bgT) return; _bgT=setTimeout(()=>{ _bgT=0; const box=$("bgProg"); if(!box) return; const b=bgActive(); box.hidden=!b; if(!b) return;
  const p=Math.floor(100*b.done/b.total); $("bgProgT").textContent=t(b.label); $("bgProgP").textContent=p+"%"; $("bgProgE").textContent=bgEta(b); $("bgProgBar").style.width=p+"%";
  box.setAttribute("aria-valuenow",String(p)); },150); }
setInterval(()=>{ if(bgActive()) renderBg(); },5000); /* the time left keeps counting down between updates */

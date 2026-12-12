/* ---------------- What each shot shows: a picture-and-word model ----------------
   CLIP reads a frame from every moment of every clip once and keeps a 512-number description of it. A lyric line,
   a search ("night city") or a story beat is described the same way, and the closest moments win. No AI service
   is asked about each clip; the model (about 150 MB, downloaded once and kept by the browser) runs on the phone.
   Only where the app has its own address: inside claude.ai the model can't be downloaded. */
const SEE={lib:"https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2", model:"Xenova/clip-vit-base-patch32", dtype:"q8", local:null, prefix:"a photo of "};
let _see=null, _seeLoading=null;
function seeAvailable(){ return !HOSTED&&typeof WebAssembly!=="undefined"; }
async function seeModel(onProg){ if(_see) return _see; if(_seeLoading) return _seeLoading;
  _seeLoading=(async()=>{ const T=await import(SEE.lib); if(SEE.local){ T.env.allowRemoteModels=false; T.env.allowLocalModels=true; T.env.localModelPath=SEE.local; }
    if(T.env.backends&&T.env.backends.onnx&&T.env.backends.onnx.wasm) T.env.backends.onnx.wasm.numThreads=1; // phones: one thread keeps memory flat
    const gpu=(navigator.deviceMemory||4)>=8&&!/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)&&await webgpuReady().catch(()=>false), opt={dtype:SEE.dtype, ...(gpu&&!SEE.local?{device:"webgpu"}:{}), progress_callback:p=>{ if(onProg&&p&&p.status==="progress"&&p.total) onProg(p.file,p.loaded/p.total); }};
    const proc=await T.AutoProcessor.from_pretrained(SEE.model), tok=await T.AutoTokenizer.from_pretrained(SEE.model);
    const vis=await T.CLIPVisionModelWithProjection.from_pretrained(SEE.model,opt), txt=await T.CLIPTextModelWithProjection.from_pretrained(SEE.model,opt);
    _see={T,proc,tok,vis,txt}; return _see; })();
  try{ return await _seeLoading; } finally{ _seeLoading=null; } }
const unitVec=a=>{ let s=0; for(let i=0;i<a.length;i++) s+=a[i]*a[i]; s=Math.sqrt(s)||1; const o=new Float32Array(a.length); for(let i=0;i<a.length;i++) o[i]=a[i]/s; return o; };
// stored compactly with the project: each number to one byte
function packVec(v){ const b=new Int8Array(v.length); for(let i=0;i<v.length;i++) b[i]=Math.max(-127,Math.min(127,Math.round(v[i]*127*4))); let s=""; for(let i=0;i<b.length;i++) s+=String.fromCharCode(b[i]&255); return btoa(s); }
function unpackVec(p){ if(!p) return null; if(p._v) return p._v; const s=atob(p), v=new Float32Array(s.length); for(let i=0;i<s.length;i++){ let x=s.charCodeAt(i); if(x>127) x-=256; v[i]=x/(127*4); } return unitVec(v); }
const _ceCache=new Map(); function sampleVec(s){ if(!s||!s.ce) return null; let v=_ceCache.get(s.ce); if(!v){ v=unpackVec(s.ce); _ceCache.set(s.ce,v); } return v; }
async function embedCanvas(cv){ const {T,proc,vis}=await seeModel(); const img=await T.RawImage.fromCanvas(cv); const inp=await proc(img); const out=await vis(inp); return unitVec(out.image_embeds.data); }
const _txtCache=new Map();
async function embedTexts(list){ const need=list.filter(t=>!_txtCache.has(t)); if(need.length){ const {tok,txt}=await seeModel();
    for(let i=0;i<need.length;i+=16){ const part=need.slice(i,i+16), inp=tok(part.map(t=>SEE.prefix+t.toLowerCase()),{padding:true,truncation:true}); const out=await txt(inp), d=out.text_embeds.data, n=d.length/part.length;
      part.forEach((t,k)=>_txtCache.set(t,unitVec(d.slice(k*n,(k+1)*n)))); } }
  return list.map(t=>_txtCache.get(t)); }
const dotV=(a,b)=>{ let s=0; for(let i=0;i<a.length;i++) s+=a[i]*b[i]; return s; };
/* read every moment of every clip once; runs in the background, pauses during exports, saves as it goes */
/* the moments read for a clip: spread over the whole clip, more for long clips (5 to 8) */
const SEE_V=2;
function seePicks(c){ const sm=c.samples||[]; if(c.kind==="image") return sm.slice(0,1); const n=Math.max(5,Math.min(8,Math.round((c.dur||0)/6))); if(sm.length<=n) return sm; return [...Array(n).keys()].map(k=>sm[Math.round(k*(sm.length-1)/(n-1))]); }
async function seeAll(auto){ if(!seeAvailable()||S._seeBusy) return; if(auto&&S._seeFailAt&&Date.now()-S._seeFailAt<10*60e3) return; /* started by itself: a failed download waits ten minutes before trying again */ const todo=S.clips.filter(c=>c.samples&&(c.file||c.img)&&(c.samples.some(s=>!s.ce)||seePicks(c).some(s=>s.cev!==SEE_V))); if(!todo.length){ seeReady(); logSoon(); return; } S._seeBusy=true; renderSee();
  try{ await heavy("Learning what's in your clips",async()=>{
      if(!auto) status("Downloading the picture-and-word model (about 150 MB, once)…"); await seeModel((f,q)=>{ status(`Downloading the picture-and-word model: ${Math.round(q*100)}%…`); bgProgress("see","Downloading the picture-and-word model",Math.round(q*1000),1000); });
      const v=analysisPlayer(), cv=document.createElement("canvas"); cv.width=224; cv.height=224; const g=cv.getContext("2d",{willReadFrequently:true});
      /* each moment is read twice: the whole frame (where it is, what's going on around the person) and the centre (the
         subject), and the two readings are combined; a square crop alone cuts most of a phone video's scene away */
      const read=async src=>{ const w=src.videoWidth||src.naturalWidth, h=src.videoHeight||src.naturalHeight;
        let k=Math.max(224/w,224/h); g.drawImage(src,(224-w*k)/2,(224-h*k)/2,w*k,h*k); const a=await embedCanvas(cv);
        k=Math.min(224/w,224/h); g.fillStyle="#808080"; g.fillRect(0,0,224,224); g.drawImage(src,(224-w*k)/2,(224-h*k)/2,w*k,h*k); const b=await embedCanvas(cv);
        const m=new Float32Array(a.length); for(let i=0;i<m.length;i++) m[i]=a[i]+b[i]; return unitVec(m); };
      const shot=async(c,ks)=>{ const sm=c.samples, pick=seePicks(c), want=ks.map(k=>pick[Math.min(pick.length-1,k)]).filter(s=>s&&(!s.ce||s.cev!==SEE_V));
        if(c.kind==="image"){ if(want.length||!sm.some(s=>s.ce)){ const e=packVec(await read(c.img)); sm.forEach(s=>{ s.ce=e; s.cev=SEE_V; }); } return; }
        if(!want.length) return; const url=URL.createObjectURL(c.file); try{ v.src=url; await waitEvent(v,"loadeddata",15000);
          for(const s of want){ await seekTo(v,s.t); s.ce=packVec(await read(v)); s.cev=SEE_V; s.ceb=0; } }catch(e){} finally{ v.removeAttribute("src"); v.load(); URL.revokeObjectURL(url); }
        c._pv=null; c._catN=null; };
      // first one moment of every clip, so the whole library is catalogued early; then the other four moments of each
      try{ await genreVecs(); await labelVecs(); await treatVecs(); await clicheVecs(); }catch(e){}
      S._seeYield=false; for(let pass=0;pass<2;pass++){ for(let n=0;n<todo.length;n++){ while(S.running) await new Promise(r=>setTimeout(r,2000)); if(_heavyN>1){ S._seeYield=true; break; } /* something you asked for is waiting (a song, new clips): it goes first, learning carries on after */ const c=todo[n]; if(!S.clips.includes(c)) continue;
          const np=seePicks(c).length; await shot(c,pass===0?[Math.floor(np/2)]:[...Array(np).keys()]);
          if(pass===1&&c.kind!=="image"){ const sm=c.samples, pk=seePicks(c).filter(s=>s.ce&&s.cev===SEE_V); sm.forEach(s=>{ if(pk.includes(s)||!pk.length) return; if(!s.ce||s.ceb||s.cev!==SEE_V){ const nb=pk.reduce((a,x)=>Math.abs(x.t-s.t)<Math.abs(a.t-s.t)?x:a,pk[0]); s.ce=nb.ce; s.cev=SEE_V; s.ceb=1; } }); c._pv=null; c._catN=null; } // moments in between borrow the nearest reading
          { const [rd,tot]=seeCount(); bgProgress("see","Learning what's in your clips",rd,tot); }
          if(n%3===0||n===todo.length-1) status(pass===0?`Cataloguing your clips: ${n+1} of ${todo.length}. You can keep working.`:`Learning what's in your clips: ${n+1} of ${todo.length}. You can keep working.`);
          if(n%25===24){ saveProjectSoon(); try{ buildCollections(); renderCollBar(); }catch(e){} } }
        if(S._seeYield) break; try{ buildCollections(); renderCollBar(); autoFileSoon(); }catch(e){} if(pass===0&&!S.running&&S.an) bgRebuild(); }
      if(S._seeYield){ saveProjectSoon(); return; }
      await seeShotLanguage(); S._placeKey=null; seeReady(); saveProjectSoon(); status("Done: your clips are catalogued into collections, and lyrics find shots that show what's sung."); themeSoon(); logSoon(); if(!S.running) bgRebuild(); }); }
  catch(e){ S._seeFailAt=Date.now(); if(auto) crumb("picture model unavailable: "+String(e&&e.message||e).slice(0,80)); else status("Couldn't load the picture-and-word model: "+(e&&e.message||e),true); } // by itself: no alarm (no signal, say); it tries again later
  finally{ S._seeBusy=false; if(S._seeYield){ S._seeYield=false; setTimeout(()=>seeAll(auto),1500); } else bgProgress("see",null); renderSee(); } }
function seeCount(){ let n=0,t=0; S.clips.forEach(c=>(c.samples||[]).forEach(s=>{ t++; if(s.ce&&s.cev===SEE_V) n++; })); return [n,t]; }
/* once clips are read, each lyric line is described too, and scored against every moment of footage */
async function seeReady(){ S._seeLines=null; themeSoon(); if(!labelVecsSaved()||!treatVecsSaved()||!genreVecsSaved()||!clicheVecsSaved()) genreVecs().then(()=>labelVecs()).then(()=>treatVecs()).then(()=>clicheVecs()).then(()=>{ if(!S.running&&S.an) bgRebuild(); }).catch(()=>{}); if(!seeShotLanguageSaved()&&S.clips.some(c=>c.samples&&c.samples.some(x=>x.ce))) seeShotLanguage().then(()=>{ S._placeKey=null; if(S._seeScale&&!S.running) buildPlan(); }); if(!S.lyrics||!S.lyrics.lines.length) return; try{ const texts=[...new Set(S.lyrics.lines.map(l=>l.text).filter(Boolean))]; const vs=await embedTexts(texts); let va=null; try{ va=await embedTexts(texts.map(t=>TRACE_PREFIX+t)); }catch(e){} /* the traces the words leave, for oblique matching */
    const all=[]; S.clips.forEach(c=>(c.samples||[]).forEach(s=>{ const v=sampleVec(s); if(v) all.push(v); })); if(!all.length) return;
    const map=new Map(); const zs=q=>{ let m=0,m2=0; for(const v of all){ const d=dotV(q,v); m+=d; m2+=d*d; } m/=all.length; return [m,Math.sqrt(Math.max(1e-6,m2/all.length-m*m))]; };
    texts.forEach((t,i)=>{ const q=vs[i], [m,sd]=zs(q), e={q,m,sd}; if(va&&va[i]){ const [ma,sda]=zs(va[i]); e.qa=va[i]; e.ma=ma; e.sda=sda; } map.set(t,e); });
    S._seeLines=map; if(!S.running) bgRebuild(); }catch(e){} }
/* the cost term: a moment that shows what's being sung wins the shot */
function seeCost(seg,s,ci){ const M=S._seeLines; if(!M||!S.lyrics) return 0; const ln=lyricAt(seg.start+Math.min(0.4,(seg.end-seg.start)/2)); if(!ln) return 0; const L=M.get(ln.text), v=sampleVec(s); if(!L||!v) return 0;
  if(lyricMode()==="oblique") return obliqueSeeCost(L,v); /* suggest the words, don't spell them out */
  const z=(dotV(L.q,v)-L.m)/L.sd; return -0.45*Math.max(0,Math.min(3,z-0.5)); }
/* search: type what you're after, see the clips that show it */
async function seeSearch(q){ q=String(q||"").trim(); if(!q) return []; const ch=typeof captionHits==="function"?captionHits(q):[]; let qv=null; try{ [qv]=await embedTexts([q]); }catch(e){} const hits=ch.slice(); if(!qv){ const seen=new Set(), out=[]; for(const h of hits){ if(!seen.has(h.ci)){ seen.add(h.ci); out.push(h); } } return out.slice(0,12); }
  S.clips.forEach((c,ci)=>(c.samples||[]).forEach(s=>{ const v=sampleVec(s); if(v) hits.push({ci,t:s.t,d:dotV(qv,v)}); }));
  hits.sort((a,b)=>b.d-a.d); const seen=new Set(), out=[]; for(const h of hits){ if(seen.has(h.ci)) continue; seen.add(h.ci); out.push(h); if(out.length>=12) break; } return out; }
$("seeBtn").onclick=()=>seeAll();
{ let tq=0; $("seeQ").addEventListener("input",()=>{ clearTimeout(tq); tq=setTimeout(async()=>{ const box=$("seeHits"); box.innerHTML=""; const hits=await seeSearch($("seeQ").value);
    hits.forEach(h=>{ const c=S.clips[h.ci], im=document.createElement("img"); im.src=c.thumb||""; im.alt=c.name; im.title=`${c.name} at ${fmtTime(h.t)}`; im.style.cssText="width:96px;height:54px;object-fit:cover;border-radius:6px;cursor:pointer"; im.onclick=()=>openCrop&&openCrop(h.ci); box.appendChild(im); }); },350); }); }
function renderSee(){ const box=$("seeBox"); if(!box) return; box.hidden=!seeAvailable()||!S.clips.some(c=>c.samples); if(box.hidden) return;
  const [n,t]=seeCount(), done=t&&n>=t; $("seeBtn").hidden=done||!!S._seeBusy; $("seeBtn").textContent=n?`Finish learning what's in your clips (${t-n} moments left)`:"Learn what's in my clips";
  $("seeInfo").textContent=S._seeBusy?"Learning what's in your clips…":done?`The app knows what's in all ${S.clips.filter(c=>c.samples).length} clips. Search them, and lyrics find matching shots.`:"Lets lyrics and searches find shots by what they show. Downloads a 150 MB model once; then works offline.";
  $("seeSearchRow").hidden=!n; }

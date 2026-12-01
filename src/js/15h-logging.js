/* ---------------- The logging pass: what each clip is, in words ----------------
   Folders say where a clip is; only a log says what it is. Like an editor's logging pass, every clip gets:
     what it shows   a sentence, from a captioning model on the phone (Florence-2, downloaded once, Wi-Fi only) or, when
                     you ask for it, from your AI service; long clips get more than one moment described
     tags, themes    the words that matter in those sentences; a theme is a tag shared by a few clips, and a clip can
                     have several, so one moment can serve more than one sequence
     how it plays    calm, steady, lively or fast, from its movement
     problems        shaky, out of focus, dark, flash cuts, too short (the edit cuts around them)
     rating          1 to 3 stars from quality and interest; your own stars win; starred clips are the selects the edit
                     reaches for first
   Collection names come from what the clips show ("Jetty, sunset · Oct"), and search finds clips by their descriptions.
   It runs in the background after the clips are catalogued, pauses while a video is made, and is kept by file. */
const LOGM={id:"onnx-community/Florence-2-base-ft", task:"<MORE_DETAILED_CAPTION>", local:null, dtype:"q8"};
const LOG_V=1;
let _cap=null, _capLoading=null;
async function capModel(onProg){ if(_cap) return _cap; if(_capLoading) return _capLoading;
  _capLoading=(async()=>{ const T=await import(SEE.lib); if(LOGM.local){ T.env.allowRemoteModels=false; T.env.allowLocalModels=true; T.env.localModelPath=LOGM.local; }
    if(T.env.backends&&T.env.backends.onnx&&T.env.backends.onnx.wasm) T.env.backends.onnx.wasm.numThreads=1;
    const opt={dtype:LOGM.dtype, progress_callback:p=>{ if(onProg&&p&&p.status==="progress"&&p.total) onProg(p.loaded/p.total); }};
    const model=await T.Florence2ForConditionalGeneration.from_pretrained(LOGM.id,opt), proc=await T.AutoProcessor.from_pretrained(LOGM.id), tok=await T.AutoTokenizer.from_pretrained(LOGM.id);
    _cap={T,model,proc,tok}; return _cap; })();
  try{ return await _capLoading; } finally{ _capLoading=null; } }
async function captionCanvas(cv,c){ if(window.BS_CAP_MOCK) return window.BS_CAP_MOCK(cv,c); const {T,model,proc,tok}=await capModel(); const img=await T.RawImage.fromCanvas(cv);
  const vi=await proc(img), ti=tok(proc.construct_prompts(LOGM.task)), ids=await model.generate({...ti,...vi,max_new_tokens:64});
  const txt=tok.batch_decode(ids,{skip_special_tokens:false})[0], r=proc.post_process_generation(txt,LOGM.task,img.size);
  return String((r&&r[LOGM.task])||txt||"").replace(/<[^>]+>/g,"").replace(/^the image (shows|is)\s+/i,"").replace(/\s+/g," ").trim(); }
/* ---- kept by file, so a clip added again is already logged ---- */
function logStore(){ if(S._logStore) return S._logStore; let m=null; try{ m=JSON.parse(localStorage.getItem("beatsplicerLog")||"null"); }catch(e){} return (S._logStore=m&&m.v===LOG_V&&m.k?m:{v:LOG_V,k:{}}); }
let _logSaveT=0; function saveLogSoon(){ clearTimeout(_logSaveT); _logSaveT=setTimeout(()=>{ try{ const m=logStore(), k=Object.keys(m.k); if(k.length>4000) k.slice(0,k.length-4000).forEach(x=>delete m.k[x]); localStorage.setItem("beatsplicerLog",JSON.stringify(m)); }catch(e){} },1500); }
function logOf(c){ if(!c) return null; if(c.log&&c.log.v===LOG_V) return c.log; const k=c.name+"|"+(c.file?c.file.size:0), s=logStore().k[k]; if(s){ c.log=s; return s; } return null; }
function setLog(c,log){ c.log=log; logStore().k[c.name+"|"+(c.file?c.file.size:0)]=log; saveLogSoon(); }
/* ---- words ---- */
const STOPW=new Set("a an the of in on at to with and or is are was were be being been it its this that these those there their his her him she he they them we you your our my me i image picture photo photograph shows showing shown which who while from into onto over under near by for as up down out off very some several two three four one first second background foreground front left right side top bottom view appears looks like seems scene shot close closeup wide also other each another has have having can could would will just only around through behind next above below across along against between".split(" "));
function stem(w){ return w.length>4&&/ies$/.test(w)?w.slice(0,-3)+"y":w.length>3&&/[^s]s$/.test(w)?w.slice(0,-1):w; }
function capTags(s){ return [...new Set(String(s||"").toLowerCase().replace(/[^a-z\s-]/g," ").split(/\s+/).filter(w=>w.length>=3&&!STOPW.has(w)&&!/^(slow|motion|seen|above|camera|footage|video)$/.test(w)).map(stem))]; }
function clipCaption(c){ const L=logOf(c); if(!L||!L.caps||!L.caps.length) return ""; const u=[]; L.caps.forEach(x=>{ const k=String(x.cap||"").toLowerCase().slice(0,40); if(x.cap&&!u.some(y=>y.toLowerCase().slice(0,40)===k)) u.push(x.cap); }); return u.join(" / "); }
function clipTags(c){ const L=logOf(c); return L?(L.tags||(L.tags=capTags(clipCaption(c)))):[]; }
/* words about how it was filmed, colours and qualities say little about what a clip is: names prefer the things in it */
const STYLEW=new Set("slow motion seen above below aerial camera shot shots closeup close blurry blur bright dark light lighting colorful colourful color colour black white red blue green yellow orange purple pink brown grey gray golden silver small large big tall little huge beautiful nice young old wooden sandy sunny cloudy footage video clip frame focus angle zoom moving standing sitting looking".split(" "));
function nounish(w){ return !STYLEW.has(w)&&!/(ing|ed|ly|ful|ous|ive|ish|ical|less)$/.test(w); }
/* themes: tags a few clips share (not one-offs, not words on everything) */
function libraryThemes(){ const n=new Map(), N=S.clips.filter(c=>c.samples).length; S.clips.forEach(c=>{ if(c.samples) clipTags(c).forEach(t=>n.set(t,(n.get(t)||0)+1)); });
  return [...n.entries()].filter(([t,k])=>k>=3&&k<=Math.max(3,N*0.4)).sort((a,b)=>b[1]-a[1]).slice(0,40); }
/* ---- how it plays, what's wrong with it, how good it is (from what was measured; no model needed) ---- */
function clipPlays(c){ const sm=c.samples||[], m=sm.reduce((a,s)=>a+(s.mN!=null?s.mN:Math.min(1,(s.motion||0)/12)),0)/Math.max(1,sm.length); return c.kind==="image"?"still":m<0.12?"calm":m<0.3?"steady":m<0.55?"lively":"fast"; }
function clipIssues(c){ const sm=c.samples||[], out=[]; if(!sm.length) return out; const P20=S._sharpP20||0, k=x=>sm.filter(x).length/sm.length;
  if(c.kind!=="image"&&k(s=>(s.motion||0)>14&&s.sharp!=null&&P20&&s.sharp<P20)>=0.3) out.push("shaky");
  else if(P20&&k(s=>s.sharp!=null&&s.sharp<P20*0.8)>=0.5) out.push("out of focus");
  if(k(s=>s.dark||s.bright<30)>=0.5) out.push("dark");
  if(c.kind!=="image"&&sm.filter(s=>s.cut).length>=Math.max(2,sm.length*0.4)) out.push("flash cuts");
  if(c.kind!=="image"&&c.dur<1.5) out.push("too short");
  return out; }
function autoStars(c){ if(c._starsG===S._catGen&&c._starsA) return c._starsA; const all=S.clips.filter(x=>x.samples), score=x=>{ const sm=x.samples||[], sh=sm.reduce((a,s)=>a+(s.sharp||0),0)/Math.max(1,sm.length), m=sm.reduce((a,s)=>a+(s.mN||0),0)/Math.max(1,sm.length);
    return sh*(1-0.25*clipIssues(x).length)*(0.6+Math.min(0.6,m))*(logOf(x)&&clipTags(x).length>=4?1.08:1); };
  if(!S._starRank||S._starRankG!==S._catGen){ const sc=all.map(x=>[x,score(x)]).sort((a,b)=>a[1]-b[1]); S._starRank=new Map(sc.map(([x],i)=>[x,i/Math.max(1,sc.length-1)])); S._starRankG=S._catGen; }
  const r=S._starRank.get(c)??0.5; c._starsG=S._catGen; return (c._starsA=r>=0.75?3:r>=0.25?2:1); }
function starsOf(c){ return c.starsU||autoStars(c); }
/* the cost term: selects first, logged problems avoided */
function selectCost(c){ if(!c) return 0; const st=starsOf(c); if(c.starsU) return st===3?-1.1:st===1?0.6:0;
  if(S._userStarsG!==S._catGen||S._userStarsN==null){ S._userStarsN=S.clips.filter(x=>x.starsU===3).length; S._userStarsG=S._catGen; }
  return (st-2)*(S._userStarsN?-0.08:-0.22); } /* once you pick selects, yours lead and the app's own guesses step back */
/* ---- the pass itself ---- */
function logAvailable(){ return seeAvailable()&&(typeof Promise!=="undefined"); }
async function logAll(auto){ if(!logAvailable()||S._logBusy) return; if(auto&&S._logFailAt&&Date.now()-S._logFailAt<30*60e3) return;
  const todo=S.clips.filter(c=>c.samples&&!c._dupOf&&(c.file||c.img)&&!logOf(c)); if(!todo.length) return; S._logBusy=true;
  try{ await heavy("Describing your clips",async()=>{
      if(!window.BS_CAP_MOCK){ if(!auto) status("Downloading the describing model (about 250 MB, once)…"); await capModel(q=>{ status(`Downloading the describing model: ${Math.round(q*100)}%…`); bgProgress("log","Downloading the describing model",Math.round(q*1000),1000); }); }
      const v=analysisPlayer(), cv=document.createElement("canvas"), g=cv.getContext("2d");
      const grab=async src=>{ const w=src.videoWidth||src.naturalWidth, h=src.videoHeight||src.naturalHeight, k=Math.min(1,512/Math.max(w,h)); cv.width=Math.round(w*k); cv.height=Math.round(h*k); g.drawImage(src,0,0,cv.width,cv.height); return cv; };
      for(let n=0;n<todo.length;n++){ while(S.running) await new Promise(r=>setTimeout(r,2000)); const c=todo[n]; if(!S.clips.includes(c)) continue;
        const ts=c.kind==="image"?[0]:c.dur>=8?[c.dur*0.25,c.dur*0.55,c.dur*0.85]:[c.dur*0.5], caps=[];
        try{ if(c.kind==="image"){ caps.push({t:0,cap:await captionCanvas(await grab(c.img),c)}); }
          else { const url=URL.createObjectURL(c.file); try{ v.src=url; await waitEvent(v,"loadeddata",15000); for(const t of ts){ await seekTo(v,Math.min(c.dur-0.05,t)); caps.push({t:+t.toFixed(2),cap:await captionCanvas(await grab(v),c)}); } } finally{ v.removeAttribute("src"); v.load(); URL.revokeObjectURL(url); } } }
        catch(e){ if(!caps.length){ if(n===0) throw e; continue; } }
        const log={v:LOG_V, caps:caps.filter(x=>x.cap), src:window.BS_CAP_MOCK?"test":"device"}; log.tags=capTags(log.caps.map(x=>x.cap).join(" ")); setLog(c,log);
        bgProgress("log","Describing your clips",n+1,todo.length); if(n%3===0||n===todo.length-1) status(`Describing your clips: ${n+1} of ${todo.length}. You can keep working.`);
        if(n%10===9){ S._colls=null; try{ buildCollections(); renderCollBar(); }catch(e){} saveProjectSoon(); } }
      S._colls=null; buildCollections(); renderCollBar(); saveProjectSoon(); status("Every clip is described: search them by what they show, and review your collections in Organise."); if(!S.running&&S.an) bgRebuild(); }); }
  catch(e){ S._logFailAt=Date.now(); if(auto) crumb("describing model unavailable: "+String(e&&e.message||e).slice(0,80)); else status("Couldn't load the describing model: "+(e&&e.message||e),true); }
  finally{ S._logBusy=false; bgProgress("log",null); } }
/* with your AI service: contact sheets of 12 frames, one request per sheet (faster and richer; uses your account) */
async function logWithAI(){ const id=typeof aiProvider==="function"?aiProvider():null; if(!id){ status("Add an AI key first: tap All settings, then Where it’s going › Connect ChatGPT, Gemini or Grok.",true); return; }
  const todo=S.clips.filter(c=>c.samples&&!c._dupOf&&(c.file||c.img)&&!(logOf(c)&&logOf(c).src==="ai")); if(!todo.length){ status("Every clip is already described by your AI."); return; }
  await heavy("Describing your clips with AI",async()=>{ const T=230, cols=4, per=12;
    for(let b=0;b<todo.length;b+=per){ const batch=todo.slice(b,b+per), sheet=document.createElement("canvas"); sheet.width=T*cols; sheet.height=T*Math.ceil(batch.length/cols); const g=sheet.getContext("2d"); g.fillStyle="#111"; g.fillRect(0,0,sheet.width,sheet.height);
      for(let k=0;k<batch.length;k++){ const c=batch[k], f=await frameAt(c,c.kind==="image"?0:c.dur*0.5,T-8), x=(k%cols)*T, y=Math.floor(k/cols)*T; if(f) g.drawImage(f,x+(T-f.width)/2,y+(T-f.height)/2); g.fillStyle="#FFE14D"; g.font="bold 20px system-ui"; g.fillText(String(k+1),x+6,y+22); }
      status(`Describing your clips with AI: ${Math.min(todo.length,b+per)} of ${todo.length}…`); bgProgress("logai","Describing your clips with AI",b,todo.length);
      const blob=await new Promise(r=>sheet.toBlob(r,"image/jpeg",0.85));
      const r=await askAI(id,`Image 1 is a grid of ${batch.length} video frames, numbered in yellow. For EACH frame, log it like a film editor. Reply with ONLY JSON: {"frames":[{"n":1,"caption":"one plain sentence: who or what, doing what, where","tags":["5-8 single words: subjects, setting, action, mood"],"function":"establishing|people|action|detail|reaction|atmosphere"}]}. Describe only what is visible; never name real people.`,[blob]);
      for(const fr of (Array.isArray(r&&r.frames)?r.frames:[])){ const c=batch[(+fr.n)-1]; if(!c||!fr.caption) continue; const tags=[...new Set([...(Array.isArray(fr.tags)?fr.tags:[]).map(x=>stem(String(x).toLowerCase().trim())).filter(x=>x.length>=3),...capTags(fr.caption)])];
        setLog(c,{v:LOG_V,caps:[{t:+(c.dur*0.5||0).toFixed(2),cap:String(fr.caption).slice(0,240)}],tags,fn:String(fr.function||"").slice(0,14),src:"ai"}); } }
    S._colls=null; buildCollections(); renderCollBar(); saveProjectSoon(); bgProgress("logai",null); status("Your AI has described every clip."); if(!S.running&&S.an) bgRebuild(); }); }
function logSoon(){ if(!logAvailable()||!autoLearnOk()||S._logBusy) return; clearTimeout(S._logT); S._logT=setTimeout(()=>{ if(!S.running&&!S._seeBusy&&S.clips.some(c=>c.samples&&!c._dupOf&&!logOf(c))) logAll(true); },5000); }
/* ---- names from what the clips show ---- */
function captionName(g){ const withLog=g.clips.filter(ci=>logOf(S.clips[ci])); if(withLog.length<Math.max(2,g.clips.length*0.5)) return null;
  const df=new Map(), N=Math.max(1,S.clips.filter(c=>c.samples&&logOf(c)).length); S.clips.forEach(c=>{ if(c.samples&&logOf(c)) clipTags(c).forEach(t=>df.set(t,(df.get(t)||0)+1)); });
  const tf=new Map(); withLog.forEach(ci=>clipTags(S.clips[ci]).forEach(t=>tf.set(t,(tf.get(t)||0)+1)));
  const sc=[...tf.entries()].filter(([t,k])=>k>=Math.max(2,withLog.length*0.3)&&nounish(t)).map(([t,k])=>[t,(k/withLog.length)*Math.log(1+N/(df.get(t)||1))]).sort((a,b)=>b[1]-a[1]).slice(0,2).map(([t])=>t);
  if(!sc.length) return null; const nm=sc.map(w=>w.charAt(0).toUpperCase()+w.slice(1)).join(", "), day=/^a:[^:]*:(.+)$/.exec(g.id); return nm+(day&&day[1]?" · "+dayLabel(day[1]):""); }
function distinctTag(g,taken){ const tf=new Map(); g.clips.forEach(ci=>{ const c=S.clips[ci]; if(logOf(c)) clipTags(c).forEach(t=>tf.set(t,(tf.get(t)||0)+1)); });
  const best=[...tf.entries()].filter(([t])=>nounish(t)&&!taken.includes(t)).sort((a,b)=>b[1]-a[1])[0]; return best?best[0].charAt(0).toUpperCase()+best[0].slice(1):null; }
/* search: descriptions first, then the picture model's reading */
function captionHits(q){ const words=capTags(q); if(!words.length) return []; const out=[]; S.clips.forEach((c,ci)=>{ if(!c.samples) return; const tg=new Set(clipTags(c)); const k=words.filter(w=>tg.has(w)).length; if(k) out.push({ci,t:(logOf(c).caps[0]||{}).t||0,d:k/words.length+0.5}); }); return out.sort((a,b)=>b.d-a.d); }

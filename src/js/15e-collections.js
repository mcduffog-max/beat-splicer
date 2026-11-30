/* ---------------- Collections: a catalogue of the clip library, and casting a video from it ----------------
   Every clip is placed in one category from a fixed list (the same list every time, so the labels are dependable) by the
   picture-and-word model: People, City, Water, Night… Clips of the same category shot on the same day form a collection
   ("Beach · 12 Oct"); a clip in one of your own subfolders belongs to that folder's collection instead. You can rename
   collections, move clips between them and make your own; those choices are kept on this device and always win.
   Before an edit picks any shot, it casts the video: it chooses the few collections that fit the song (its sections,
   energy, title, lyrics and your direction note) and gives each section one to draw from, so a video is about
   something, choruses return to the same world, and drops change it. Every shot can say which collection it came from. */
const CATS=[["people","People"],["crowd","Crowds & events"],["city","City & streets"],["nature","Nature"],["water","Water & beach"],["sky","Sky & sunsets"],["indoors","Indoors"],["vehicles","Cars & travel"],["animals","Animals"],["food","Food & drink"],["music","Music & dance"],["night","Night & lights"],["sport","Sport & action"],["screens","Screens & text"]];
const CAT_NAME=Object.fromEntries(CATS), CAT_IDS=CATS.map(c=>c[0]);
/* [what the model is asked, the name a collection gets, its category] */
const COLL_LABELS=[
  ["a close-up portrait of a person's face","Portraits","people"],["a person posing for the camera","People","people"],["a group of friends together","Friends","people"],["children playing","Kids","people"],["a couple together","Couple","people"],["a selfie","Selfies","people"],
  ["a big crowd of people at an event","Crowd","crowd"],["people at a party","Party","crowd"],["a wedding","Wedding","crowd"],["an outdoor festival","Festival","crowd"],
  ["a busy city street","Street","city"],["tall city buildings and a skyline","Skyline","city"],["a shop or market","Market","city"],["old buildings and architecture","Architecture","city"],
  ["mountains and hills","Mountains","nature"],["a forest with trees","Forest","nature"],["green fields and countryside","Countryside","nature"],["a garden with flowers","Garden","nature"],["a desert with sand","Desert","nature"],["snow and ice","Snow","nature"],
  ["a beach with waves and sand","Beach","water"],["the open sea","Sea","water"],["a lake or a river","River","water"],["a swimming pool","Pool","water"],["people swimming","Swimming","water"],
  ["a sunset sky","Sunset","sky"],["blue sky and clouds","Sky","sky"],["the view from an aeroplane window","Flight","sky"],
  ["a living room at home","Home","indoors"],["a kitchen","Kitchen","indoors"],["an office","Work","indoors"],["a restaurant or a cafe","Cafe","indoors"],["a bedroom","Bedroom","indoors"],
  ["a car","Cars","vehicles"],["a road seen through a car windscreen","Road trip","vehicles"],["a motorbike","Bikes","vehicles"],["a boat on the water","Boat","vehicles"],["an airport or an aeroplane","Airport","vehicles"],["a train","Train","vehicles"],
  ["a dog","Dog","animals"],["a cat","Cat","animals"],["a horse","Horses","animals"],["birds","Birds","animals"],["wild animals","Wildlife","animals"],
  ["food on a plate","Food","food"],["drinks in glasses","Drinks","food"],["someone cooking","Cooking","food"],
  ["a concert stage with lights","Concert","music"],["someone playing a guitar","Playing music","music"],["a DJ playing music","DJ","music"],["people dancing","Dancing","music"],
  ["city lights at night","Night city","night"],["neon lights","Neon","night"],["fireworks","Fireworks","night"],["a campfire","Fire","night"],
  ["people playing a sport","Sport","sport"],["a gym workout","Gym","sport"],["skateboarding or surfing","Board sports","sport"],["someone running","Running","sport"],["a sports stadium","Stadium","sport"],
  ["a phone or computer screen","Screens","screens"],["a sign with text","Signs","screens"],["a video game","Gaming","screens"]];
const COLL_ATTR=["a scene at night","a scene in daylight","inside a room","outdoors in the open air"];
const COLL_VER=3;
/* ---- what you've decided: kept on this device, across projects ---- */
function collUser(){ if(S._collUser) return S._collUser; let u=null; try{ u=JSON.parse(localStorage.getItem("beatsplicerColls")||"null"); }catch(e){}
  u=u&&typeof u==="object"?u:{}; u.names=u.names||{}; u.moves=u.moves||{}; u.made=u.made||[]; u.n=u.n||0; return (S._collUser=u); }
function saveCollUser(){ try{ localStorage.setItem("beatsplicerColls",JSON.stringify(collUser())); }catch(e){} }
/* ---- the catalogue: each clip's category, kept by file so a clip added again is known straight away ---- */
function catalogStore(){ if(S._catalog) return S._catalog; let m=null; try{ m=JSON.parse(localStorage.getItem("beatsplicerCatalog")||"null"); }catch(e){} return (S._catalog=(m&&m.v===COLL_VER&&m.k)?m:{v:COLL_VER,k:{}}); }
let _catSaveT=0; function saveCatalogSoon(){ clearTimeout(_catSaveT); _catSaveT=setTimeout(()=>{ try{ const m=catalogStore(), keys=Object.keys(m.k); if(keys.length>6000) keys.slice(0,keys.length-6000).forEach(k=>delete m.k[k]); localStorage.setItem("beatsplicerCatalog",JSON.stringify(m)); }catch(e){} },1500); }
let _labVecs=null, _labLoading=null;
function labelVecsSaved(){ if(!_genVecs) genreVecsSaved(); if(_labVecs) return true; try{ const v=JSON.parse(localStorage.getItem("beatsplicerLabelVecs")||"null"); if(v&&v.n===COLL_LABELS.length+COLL_ATTR.length&&v.ver===COLL_VER){ _labVecs=v.p.map(unpackVec); return true; } }catch(e){} return false; }
async function labelVecs(){ if(labelVecsSaved()) return _labVecs; if(_labLoading) return _labLoading;
  _labLoading=(async()=>{ try{ await genreVecs(); }catch(e){} const v=await embedTexts(COLL_LABELS.map(x=>x[0]).concat(COLL_ATTR)); _labVecs=v; try{ localStorage.setItem("beatsplicerLabelVecs",JSON.stringify({n:v.length,ver:COLL_VER,p:v.map(packVec)})); }catch(e){} return v; })();
  try{ return await _labLoading; } finally{ _labLoading=null; } }
/* one clip: what it is about, from all its moments. Where it is and what's going on decide the category; a person seen
   close up in a place is filed by the place (the person is coverage within that scene, see 15f), so People is a clip's
   category only when nothing around the person says where or what. An activity (dancing, running, surfing…) counts
   only when the clip actually moves. */
const ACTION_LABELS=new Set(["children playing","people swimming","people dancing","someone playing a guitar","people playing a sport","a gym workout","skateboarding or surfing","someone running","someone cooking","a road seen through a car windscreen","people at a party"]);
function classifyClip(c){ const V=_labVecs; if(!V) return null; const own=(c.samples||[]).filter(s=>s.ce&&!s.ceb), vs=(own.length?own:(c.samples||[])).map(sampleVec).filter(Boolean); if(!vs.length) return null;
  const nL=COLL_LABELS.length, mot=(c.samples||[]).reduce((a,s)=>a+(s.mN!=null?s.mN:Math.min(1,(s.motion||0)/12)),0)/Math.max(1,(c.samples||[]).length), moving=c.kind!=="image"&&mot>=0.18;
  const P=vs.map(v=>{ const p=softmax(V.slice(0,nL).map(q=>100*dotV(q,v))); COLL_LABELS.forEach((x,i)=>{ if(ACTION_LABELS.has(x[0])&&!moving) p[i]*=0.45; }); const s=p.reduce((a,b)=>a+b,0); return p.map(x=>x/s); });
  const lab=COLL_LABELS.map((_,i)=>{ let mx=0,mean=0; P.forEach(p=>{ mx=Math.max(mx,p[i]); mean+=p[i]; }); return 0.5*mx+0.5*mean/P.length; }); // a place seen in any moment counts, not just the average
  { const tg=typeof logOf==="function"&&logOf(c)?new Set(clipTags(c)):null; if(tg&&tg.size){ COLL_LABELS.forEach((x,i)=>{ const w=labelWords(i); if(!w.length) return; const hit=w.filter(t=>tg.has(t)).length; if(hit) lab[i]+=0.35*hit/w.length; }); } } /* what the clip's description names counts too */
  const cat={}; lab.forEach((x,i)=>{ const k=COLL_LABELS[i][2]; cat[k]=(cat[k]||0)+x; });
  const ctx=CAT_IDS.filter(k=>k!=="people"&&k!=="screens").reduce((a,k)=>Math.max(a,cat[k]||0),0); if(ctx>=0.18) cat.people=(cat.people||0)*0.55; // context outranks a face
  const best=CAT_IDS.reduce((a,k)=>(cat[k]||0)>(cat[a]||0)?k:a,CAT_IDS[0]), top=lab.map((x,i)=>[i,x]).sort((a,b)=>((COLL_LABELS[b[0]][2]===best)-(COLL_LABELS[a[0]][2]===best))||b[1]-a[1]).filter(([i])=>COLL_LABELS[i][2]===best||lab[i]>=0.12).slice(0,3).filter(x=>x[1]>=0.05).map(x=>[x[0],+x[1].toFixed(2)]);
  const act=lab.map((x,i)=>[i,x]).filter(([i])=>ACTION_LABELS.has(COLL_LABELS[i][0])).sort((a,b)=>b[1]-a[1])[0];
  const m=new Float32Array(vs[0].length); vs.forEach(v=>{ for(let i=0;i<m.length;i++) m[i]+=v[i]; }); const v=unitVec(m);
  const night=softmax([100*dotV(V[nL],v),100*dotV(V[nL+1],v)])[0], indoor=softmax([100*dotV(V[nL+2],v),100*dotV(V[nL+3],v)])[0];
  const pp=P.reduce((a,p)=>a+COLL_LABELS.reduce((t,x,i)=>t+(x[2]==="people"?p[i]:0),0),0)/P.length;
  const G=typeof clipGenre==="function"?clipGenre(vs,best,typeof logOf==="function"&&logOf(c)?new Set(clipTags(c)):null):{g:null,gp:0};
  return {c:best, p:+(cat[best]||0).toFixed(2), l:top, n:+night.toFixed(2), i:+indoor.toFixed(2), a:act&&act[1]>=0.1&&moving?act[0]:null, pe:+pp.toFixed(2), g:G.g, gp:G.gp}; }
/* a clip in words: "Beach · dancing · people · night" */
function clipAbout(c){ const r=catOf(c); if(!r) return ""; const parts=[]; const li=r.l&&r.l[0]?r.l[0][0]:null; if(li!=null) parts.push(t(COLL_LABELS[li][1])); else parts.push(t(CAT_NAME[r.c]));
  if(r.g&&r.gp>=0.2) parts.unshift(t(GENRE_NAME[r.g])); if(r.a!=null&&r.a!==li) parts.push(t(COLL_LABELS[r.a][1])); if(r.pe>=0.35&&r.c!=="people") parts.push(t("People")); if(r.n>=0.65) parts.push(t("Night")); return parts.join(" · "); }
const _labWords=[]; function labelWords(i){ if(_labWords[i]) return _labWords[i]; const generic=new Set(["person","people","someone","scene","place","view","front","together","thing","group","doing"]);
  return (_labWords[i]=(typeof capTags==="function"?capTags(COLL_LABELS[i][0]+" "+COLL_LABELS[i][1]):[]).filter(w=>!generic.has(w))); }
function catOf(c){ if(!c) return null; if(c._catG===S._catGen&&c._cat!==undefined) return c._cat; const k=c.name+"|"+(c.file?c.file.size:0), st=catalogStore();
  let r=null; if(_labVecs&&c.samples&&c.samples.some(s=>s.ce)){ const fresh=c._catN===c.samples.filter(s=>s.ce).length&&c._cat&&(c._cat.gp>0||!_genVecs)&&c._catL===!!(typeof logOf==="function"&&logOf(c))&&c._cat; r=fresh||classifyClip(c); if(r&&!fresh){ c._catN=c.samples.filter(s=>s.ce).length; c._catL=!!(typeof logOf==="function"&&logOf(c)); st.k[k]=r; saveCatalogSoon(); } }
  if(!r) r=st.k[k]||null; c._cat=r; c._catG=S._catGen; return r; }
/* ---- collections ---- */
function shootDay(c){ const t=c.file&&c.file.lastModified; if(!t||t<9e11) return ""; const d=new Date(t); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; }
function dayLabel(day){ if(!day) return ""; const [y,m,d]=day.split("-").map(Number), dt=new Date(y,m-1,d||1); try{ return dt.toLocaleDateString(I18N&&I18N.lang&&I18N.lang!=="en"?I18N.lang:undefined,{...(d?{day:"numeric"}:{}),month:"short",...(y!==new Date().getFullYear()?{year:"numeric"}:{})}).replace(/\./g,"").replace(/\s+/g," ").trim(); }catch(e){ return day; } } // no full stops: "14. Nov." would read as the end of a sentence
function autoCollId(c){ if(c.folder) return "f:"+c.folder; const r=catOf(c); return "a:"+(r?r.c:"any")+":"+shootDay(c); }
function collIdOf(c){ const k=c.name+"|"+(c.file?c.file.size:0), mv=collUser().moves[k]; return mv&&collExists(mv)?mv:autoCollId(c); }
function collExists(id){ return !/^u:/.test(id)||collUser().made.some(x=>x.id===id); }
function collOf(ci){ return S._colls&&S._colls.byClip?S._colls.byClip[ci]:null; }
/* the whole library as collections, rebuilt when clips change; deterministic, so names and moves stick */
function buildCollections(){ S._catGen=(S._catGen||0)+1; labelVecsSaved(); treatVecsSaved(); genreVecsSaved(); const U=collUser(), map=new Map(), byClip=[];
  /* a day with only one or two clips of a kind joins that month; a month with one or two joins the kind as a whole */
  const ids=S.clips.map(c=>c.samples?collIdOf(c):null), merge=(re,to)=>{ const n=new Map(); ids.forEach(id=>{ if(id) n.set(id,(n.get(id)||0)+1); }); ids.forEach((id,i)=>{ const m=id&&re.exec(id); if(m&&n.get(id)<3&&!S.clips[i]._userColl) ids[i]=to(m); }); };
  S.clips.forEach((c,i)=>{ c._userColl=!!collUser().moves[c.name+"|"+(c.file?c.file.size:0)]; });
  merge(/^a:([^:]+):(\d{4}-\d\d)-\d\d$/,m=>`a:${m[1]}:${m[2]}`); merge(/^a:([^:]+):\d{4}-\d\d$/,m=>`a:${m[1]}:`);
  S.clips.forEach((c,ci)=>{ if(!c.samples||c._dupOf&&!c._dupUse) return; const id=ids[ci]; byClip[ci]=id; if(!map.has(id)) map.set(id,{id,clips:[],cats:{},labs:{},mot:0,vec:null}); const g=map.get(id); g.clips.push(ci);
    const r=catOf(c); if(r){ const gg=r.g||CAT_GENRE[r.c]; if(gg){ g.gens=g.gens||{}; g.gens[gg]=(g.gens[gg]||0)+1; } g.cats[r.c]=(g.cats[r.c]||0)+1; (r.l||[]).slice(0,1).forEach(([li])=>{ g.labs[li]=(g.labs[li]||0)+1; }); }
    let m=0; (c.samples||[]).forEach(s=>m+=s.mN!=null?s.mN:Math.min(1,(s.motion||0)/12)); g.mot+=m/Math.max(1,c.samples.length); });
  U.made.forEach(x=>{ if(!map.has(x.id)) map.set(x.id,{id:x.id,clips:[],cats:{},labs:{},mot:0}); });
  const list=[...map.values()]; list.forEach(g=>{ g.genre=g.gens?Object.keys(g.gens).sort((a,b)=>g.gens[b]-g.gens[a])[0]:null; g.n=g.clips.length; g.mot=g.n?g.mot/g.n:0; g.cat=Object.keys(g.cats).sort((a,b)=>g.cats[b]-g.cats[a])[0]||(/^a:([^:]+)/.exec(g.id)||[])[1]||null; if(g.cat==="any") g.cat=null;
    const li=Object.keys(g.labs).sort((a,b)=>g.labs[b]-g.labs[a])[0], day=/^a:[^:]*:(.+)$/.exec(g.id);
    g.auto=g.id.startsWith("a:")?((li!=null?COLL_LABELS[li][1]:g.cat?CAT_NAME[g.cat]:"Clips")+(day&&day[1]?" · "+dayLabel(day[1]):"")):g.id.startsWith("f:")?g.id.slice(2).split("/").filter(Boolean).pop():(U.made.find(x=>x.id===g.id)||{}).name||"Collection";
    if(g.id.startsWith("a:")){ const cn=typeof captionName==="function"?captionName(g):null; if(cn) g.auto=cn; } /* the clips' own descriptions name it */
    g.name=U.names[g.id]||g.auto; g.own=g.id.startsWith("u:")||g.id.startsWith("f:")||!!U.names[g.id]; });
  list.forEach(g=>{ if(!g.genre&&g.cat) g.genre=CAT_GENRE[g.cat]||null; }); list.sort((a,b)=>(GENRE_IDS.indexOf(a.genre)+1||99)-(GENRE_IDS.indexOf(b.genre)+1||99)||(CAT_IDS.indexOf(a.cat)+1||99)-(CAT_IDS.indexOf(b.cat)+1||99)||b.n-a.n||a.name.localeCompare(b.name));
  { const seen=new Map(); list.forEach(g=>{ if(!g.n) return; const k=g.name.toLowerCase(), m=(seen.get(k)||0)+1; seen.set(k,m); if(m>1&&!U.names[g.id]){ const x=typeof distinctTag==="function"?distinctTag(g,k):null; const nm=x?g.name.replace(/^([^·]+?)(\s·|$)/,(a,b,c)=>b+", "+x+c):null;
      g.auto=g.name=nm&&!seen.has(nm.toLowerCase())?nm:`${g.name} ${m}`; seen.set(g.name.toLowerCase(),1); } }); } /* two collections never share a name: the second gets the word that sets it apart */
  S._colls={list, byId:new Map(list.map(g=>[g.id,g])), byClip}; return S._colls; }
function collVec(g){ if(g.vec!==null&&g.vec!==undefined) return g.vec; const vs=g.clips.map(ci=>placeVec(S.clips[ci])).filter(Boolean); if(!vs.length) return (g.vec=false); const m=new Float32Array(vs[0].length); vs.forEach(v=>{ for(let i=0;i<m.length;i++) m[i]+=v[i]; }); return (g.vec=unitVec(m)); }
function collName(id){ const g=S._colls&&S._colls.byId.get(id); return g?g.name:""; }
/* ---- what the song is about, in the same terms: its title, your direction note, each section's words ---- */
async function themeVecs(){ if(!seeAvailable()||!S.clips.some(c=>c.samples&&c.samples.some(s=>s.ce))) return null;
  const st=typeof songTitle==="function"?songTitle():"", dir=typeof noteText==="function"?noteText():"", ab=(S.about&&S.about.text)||"", key=[st,dir,ab,S.lyrics?S.lyrics.lines.length:0,S.an?S.an.duration:0].join("|");
  if(S._theme&&S._theme.key===key) return S._theme; const texts=[st,dir,ab,ab].filter(t=>t&&t.length>2); // your own words about the video count twice
  const bySec=new Map(); if(S.lyrics&&S.an&&S.an.sections) S.lyrics.lines.forEach(l=>{ if(!l.text) return; const i=secIdx(l.t||l.start||0); if(!bySec.has(i)) bySec.set(i,[]); bySec.get(i).push(l.text); });
  const all=[...texts,...[...bySec.values()].flat()]; if(!all.length){ S._theme={key,v:null,sec:new Map()}; return S._theme; }
  try{ const vs=await embedTexts([...new Set(all)]), get=t=>vs[[...new Set(all)].indexOf(t)], mean=arr=>{ const a=arr.filter(Boolean); if(!a.length) return null; const m=new Float32Array(a[0].length); a.forEach(v=>{ for(let i=0;i<m.length;i++) m[i]+=v[i]; }); return unitVec(m); };
    const sec=new Map(); bySec.forEach((ls,i)=>sec.set(i,mean(ls.map(get))));
    S._theme={key, v:mean(texts.map(get)), sec}; return S._theme; }catch(e){ return null; } }
function themeSoon(){ clearTimeout(S._themeT); S._themeT=setTimeout(async()=>{ const k=S._theme&&S._theme.key; const t=await themeVecs(); if(t&&t.key!==k&&!S.running&&S.an) buildPlan(); },1200); }
/* ---- casting: which collections this video draws from, and which one each section leans on ---- */
function castVideo(segs){ S._cast=null; S._castPool=null; const C=S._colls||buildCollections(); if(!C.list.length) return null;
  const usable=g=>g.clips.filter(ci=>{ const c=S.clips[ci]; return c&&c.samples&&!c.off&&!isExcluded(ci); });
  const pool=C.list.map(g=>({g,cl:usable(g)})).filter(x=>x.cl.length);
  if(!pool.length) return null;
  const sel=S.collSel&&S.collSel.size?pool.filter(x=>S.collSel.has(x.g.id)):null;
  const nShots=segs.length, total=pool.reduce((a,x)=>a+x.cl.length,0), shortForm=(S.an?S.an.duration:60)<=75;
  if(!sel&&(pool.length<2||total<10)) return null; // a small library is one collection already
  const T=S._theme&&S._theme.key?S._theme:null, theme=T&&T.v, r=rng(9173+(S._castSeed||0)*131+Math.round((S.an?S.an.duration:0)*10));
  const fitOf=x=>{ let f=Math.log(1+x.cl.length)*0.6; const v=collVec(x.g); if(theme&&v) x.th=dotV(theme,v); return f; };
  pool.forEach(x=>{ x.fit=fitOf(x)+1.6*genreSuits(x.g.genre); }); /* footage of a genre that suits the song */ { const ac=S.about&&S.about.cat; if(ac) pool.forEach(x=>{ x.fit+=x.g.cat===ac?3:-0.8; }); } // the category you said the video is about
  if(theme){ const ths=pool.filter(x=>x.th!=null).map(x=>x.th), m=ths.reduce((a,b)=>a+b,0)/Math.max(1,ths.length), sd=Math.sqrt(ths.reduce((a,b)=>a+(b-m)*(b-m),0)/Math.max(1,ths.length))||0.02; pool.forEach(x=>{ if(x.th!=null) x.fit+=0.9*Math.max(-2,Math.min(3,(x.th-m)/sd)); }); }
  pool.forEach(x=>{ x.fit+=-Math.log(-Math.log(Math.max(1e-6,r())))*0.55; }); // a different, still sensible cast for each new idea
  let cast;
  if(sel&&sel.length) cast=sel;
  else { const want=Math.max(2,Math.min(shortForm?3:5,Math.round(nShots/9))), need=Math.min(total,Math.max(8,Math.round(nShots*(shortForm?1:0.6)))); cast=[];
    const left=[...pool]; while(left.length&&(cast.length<want||cast.reduce((a,x)=>a+x.cl.length,0)<need)&&cast.length<8){
      left.forEach(x=>{ let s=x.fit; const v=collVec(x.g); cast.forEach(y=>{ const w=collVec(y.g); if(v&&w){ const d=dotV(v,w); s+=d>0.93?-0.6:d>0.72?0.35:0; } if(x.g.cat&&x.g.cat===y.g.cat) s-=0.25; const dx=/:(\d{4}-\d\d-\d\d)$/.exec(x.g.id), dy=/:(\d{4}-\d\d-\d\d)$/.exec(y.g.id); if(dx&&dy&&dx[1]===dy[1]) s+=0.5; }); x._s=s; }); // a cast that belongs together: same day, related places, not five of the same thing
      left.sort((a,b)=>b._s-a._s); cast.push(left.shift()); } }
  if(!cast.length) return null;
  /* sections: each part of the song gets its own world. Parts are grouped as the song repeats them (every chorus is one
     part), ordered by loudness, and dealt out over the cast ordered by liveliness, so every collection leads somewhere,
     the loudest part gets the liveliest one and a repeated part always returns to its collection. Words win when a part has them. */
  const AS=(S.an&&S.an.sections&&S.an.sections.length)?S.an.sections:null, secs=AS?AS.map((x,i)=>({i,e:x.energy!=null?x.energy:0.5,kind:x.kind,g:x.group!=null?x.group:"s"+i})):[...new Set(segs.map(s=>secIdx(s.start)))].map(i=>{ const ss=segs.filter(s=>secIdx(s.start)===i); return {i,g:"s"+i,e:ss.reduce((a,s)=>a+(s.e||0),0)/Math.max(1,ss.length)}; });
  const parts=new Map(); secs.forEach(x=>{ const k=x.kind==="chorus"?"chorus":x.g; if(!parts.has(k)) parts.set(k,{k,e:0,n:0,secs:[]}); const P=parts.get(k); P.e+=x.e; P.n++; P.secs.push(x.i); });
  const PL=[...parts.values()].map(P=>({...P,e:P.e/P.n})).sort((a,b)=>a.e-b.e), byE=[...cast].sort((a,b)=>a.g.mot-b.g.mot), bySec=new Map(), used=new Set();
  const TR=typeof songTreatment==="function"?songTreatment():null, moodOf=g=>{ if(g._mood!==undefined) return g._mood; const m=new Array(7).fill(0); let n=0; g.clips.forEach(ci=>{ const r=clipRM(S.clips[ci]); if(r){ r.m.forEach((v,i)=>m[i]+=v); n++; } }); return (g._mood=n?m.map(v=>v/n):null); };
  PL.forEach((P,k)=>{ const words=P.secs.map(i=>T&&T.sec&&T.sec.get(i)).filter(Boolean)[0], pm=TR?(TR.secs.find(x=>x.i===P.secs[0])||{}).mood:null, q=PL.length>1?k/(PL.length-1):0.5;
    let pick=null, bs=-1e9; cast.forEach(x=>{ const ei=byE.indexOf(x)/Math.max(1,byE.length-1); let v=-1.6*Math.abs(ei-q); // loud parts to lively scenes, quiet parts to calm ones
      const gm=moodOf(x.g); if(pm&&gm) v+=8*(pm.reduce((a,w,i)=>a+w*gm[i],0)-1/7); // the scene that feels like this part
      if(words){ const vv=collVec(x.g); if(vv) v+=6*dotV(words,vv); } // the scene this part's words describe
      if(P.k==="chorus"&&x===byE[byE.length-1]) v+=0.8; if(used.has(x.g.id)) v-=0.9; if(S.about&&S.about.cat&&x.g.cat===S.about.cat) v+=used.has(x.g.id)?1.6:2.4; /* the video is about this: it leads most parts */ v+=2.2*genreSuits(x.g.genre); /* footage of a genre that suits the song leads more parts */ if(v>bs){ bs=v; pick=x; } });
    used.add(pick.g.id); P.secs.forEach(i=>bySec.set(i,pick.g.id)); });
  const set=new Set(cast.map(x=>x.g.id)), clips=new Set(cast.flatMap(x=>x.cl));
  S._cast={ids:cast.map(x=>x.g.id), set, bySec, manual:!!(sel&&sel.length)};
  if(clips.size>=Math.max(10,Math.min(nShots,total))*0.8||S._cast.manual) S._castPool=clips; // big libraries: judge the cast's clips properly instead of skimming everything
  return S._cast; }
/* the cost term: this section's collection first, the rest of the cast next, everything else only when it must */
function castCost(seg,ci){ const C=S._cast; if(!C) return 0; const id=collOf(ci); if(id==null) return 0; const prim=C.bySec.get(secIdx(seg.start));
  let ab=0; if(S._colls){ const g=S._colls.byId.get(id); if(g&&S.about&&S.about.cat&&g.cat===S.about.cat) ab=-0.6; if(g) ab-=0.45*genreSuits(g.genre); } // what you said the video is about wins close calls
  if(id===prim) return -1.2+ab; if(C.set.has(id)) return (seg.drop?-0.6:-0.25)+ab; return (C.manual?3:0.9)+ab; }
/* neighbouring shots relate in what they show: not the same shot again, not a random leap mid-phrase */
function meaningCost(seg,s,ctx){ const p=ctx.prevSm, pv=p&&sampleVec(p), v=sampleVec(s); if(!pv||!v) return 0; const d=dotV(pv,v);
  if(d>0.95) return 0.35; if(seg.drop||seg._newSection) return d>0.86?0.15:-0.1; return d>=0.78?-0.2:d<0.6?0.12:0; }
/* ---- the clip library's Collections bar and the Organise sheet ---- */
function renderCollBar(){ const box=$("collBar"); if(!box) return; const C=S._colls; box.innerHTML="";
  if(!C||!C.list.length||!S.clips.some(c=>c.samples)){ box.hidden=true; box.style.display="none"; return; } box.hidden=false; box.style.display="flex";
  const lab=document.createElement("span"); lab.textContent="Collections:"; lab.style.marginRight="4px"; box.appendChild(lab);
  const cast=S._cast, shown=C.list.filter(g=>g.n).slice(0,S._collAll?999:12);
  shown.forEach(g=>{ const b=document.createElement("button"); b.type="button"; b.className="chip"+(cast&&cast.set.has(g.id)?" in-cast":""); b.textContent=`${g.name} (${g.n})`; b.setAttribute("aria-pressed",String(!!(S.collSel&&S.collSel.has(g.id))));
    b.title=cast&&cast.set.has(g.id)?"This video draws from it. Tap to choose the collections yourself":"Tap to make the video draw from this collection (choose several to combine)";
    b.onclick=()=>{ S.collSel=S.collSel||new Set(); S.collSel.has(g.id)?S.collSel.delete(g.id):S.collSel.add(g.id); collChanged(); }; box.appendChild(b); });
  if(C.list.filter(g=>g.n).length>12){ const m=document.createElement("button"); m.type="button"; m.className="chip"; m.textContent=S._collAll?"Fewer":`Show all ${C.list.filter(g=>g.n).length}`; m.onclick=()=>{ S._collAll=!S._collAll; renderCollBar(); }; box.appendChild(m); }
  if(S.collSel&&S.collSel.size){ const cl=document.createElement("button"); cl.type="button"; cl.className="chip"; cl.textContent="Let the app choose"; cl.onclick=()=>{ S.collSel.clear(); collChanged(); }; box.appendChild(cl); }
  { const rv=document.createElement("button"); rv.type="button"; rv.className="chip"; const left=reviewQueue().length; rv.textContent=left?`Review (${left})`:"Review"; rv.onclick=openReview; box.appendChild(rv); }
  const org=document.createElement("button"); org.type="button"; org.className="chip"; org.textContent="Organise…"; org.onclick=openCollections; box.appendChild(org);
  const info=$("collInfo"); if(info){ info.hidden=!cast; if(cast){ info.innerHTML=""; const a=document.createElement("span"); a.textContent=cast.manual?"Drawing from:":"This video draws from:"; const b=document.createElement("b"); b.setAttribute("data-noi18n",""); b.textContent=" "+cast.ids.map(id=>t(collName(id))).join(", "); info.append(a,b); } } }
function collChanged(){ saveProjectSoon(); _rcT=0; if(!S.running&&S.an) buildPlan(); else renderCollBar(); }
function openCollections(){ $("collSheet").hidden=false; S._collPick=new Set(); renderCollSheet(); crumb("collections"); }
function renderCollSheet(){ const box=$("collBody"); if(!box) return; const C=buildCollections(); box.innerHTML=""; const U=collUser(); S._collPick=S._collPick||new Set();
  const learned=S.clips.filter(c=>c.samples&&catOf(c)).length, all=S.clips.filter(c=>c.samples).length;
  const st=document.createElement("p"); st.className="small"; st.textContent=learned>=all?`All ${all} clips are catalogued.`:seeAvailable()?`${learned} of ${all} clips catalogued so far. The rest are sorted as the app learns what's in them.`:`Collections here follow when clips were shot and your folders.`; box.appendChild(st);
  let cat=undefined; (S._collOpen||new Set()).forEach(id=>{ const g=C.byId.get(id); if(g) g._open=true; });
  C.list.forEach(g=>{ if(g.genre!==cat){ cat=g.genre; const h=document.createElement("h3"); h.className="coll-cat"; h.textContent=cat?GENRE_NAME[cat]:"Other"; box.appendChild(h); }
    const row=document.createElement("div"); row.className="coll-row";
    const top=document.createElement("div"); top.className="coll-top"; const nm=document.createElement("input"); nm.type="text"; nm.value=g.name; nm.maxLength=40; nm.setAttribute("aria-label","Collection name"); nm.setAttribute("data-noi18n","");
    nm.onchange=()=>{ const v=nm.value.trim(); if(!v||v===g.auto) delete U.names[g.id]; else U.names[g.id]=v; if(g.id.startsWith("u:")){ const m=U.made.find(x=>x.id===g.id); if(m) m.name=v||m.name; } saveCollUser(); buildCollections(); renderCollBar(); };
    const n=document.createElement("span"); n.className="small coll-n"; n.textContent=String(g.n); n.title=n.ariaLabel=`${g.n}`; top.append(nm,n);
    if(g.id.startsWith("u:")&&!g.n){ const del=document.createElement("button"); del.type="button"; del.className="chip"; del.textContent="Remove"; del.onclick=()=>{ U.made=U.made.filter(x=>x.id!==g.id); delete U.names[g.id]; saveCollUser(); renderCollSheet(); renderCollBar(); }; top.appendChild(del); }
    row.appendChild(top);
    /* inside a collection, the coverage a director cuts between, the way an editor bins a scene */
    const rms=g.clips.map(ci=>({ci,rm:typeof clipRM==="function"?clipRM(S.clips[ci]):null})), byRole=new Map(), moodN={};
    rms.forEach(x=>{ const k=x.rm?x.rm.role:"other"; if(!byRole.has(k)) byRole.set(k,[]); byRole.get(k).push(x.ci); if(x.rm) moodN[x.rm.mood]=(moodN[x.rm.mood]||0)+1; });
    const moods=Object.keys(moodN).sort((a,b)=>moodN[b]-moodN[a]).slice(0,2).map(k=>MOOD_NAME[k]), cover=[...byRole.entries()].filter(([k])=>k!=="other").sort((a,b)=>b[1].length-a[1].length).map(([k,v])=>`${t(ROLE_NAME[k])} ${v.length}`);
    if(cover.length||moods.length){ const meta=document.createElement("div"); meta.className="coll-meta"; meta.setAttribute("data-noi18n",""); meta.textContent=[g.cat?t(CAT_NAME[g.cat]):"",cover.join(" · "),moods.length?t("Feels {}").replace("{}",moods.map(m=>t(m)).join(", ")):""].filter(Boolean).join(". "); row.appendChild(meta); }
    const strip=document.createElement("div"); strip.className="coll-strip"; let shownN=0; const lim=g._open?g.n:12;
    const order=ROLE_IDS.concat(["other"]).filter(k=>byRole.has(k)), oneRole=order.length<=1;
    order.forEach(k=>{ const list=byRole.get(k); if(shownN>=lim) return; let dst=strip; if(!oneRole){ dst=document.createElement("div"); dst.className="coll-grp"; const h=document.createElement("span"); h.className="coll-role"; h.textContent=k==="other"?"Not read yet":ROLE_NAME[k]; dst.appendChild(h); strip.appendChild(dst); }
      list.forEach(ci=>{ if(shownN>=lim) return; shownN++; const c=S.clips[ci], key=clipKey(ci), im=document.createElement("button"); im.type="button"; im.className="coll-th"; im.title=c.name+(clipAbout(c)?" · "+clipAbout(c):""); im.setAttribute("aria-pressed",String(S._collPick.has(key)));
        if(c.thumb) im.style.backgroundImage=`url(${c.thumb})`; im.onclick=()=>{ S._collPick.has(key)?S._collPick.delete(key):S._collPick.add(key); im.setAttribute("aria-pressed",String(S._collPick.has(key))); renderCollMove(); }; dst.appendChild(im); }); });
    if(g.n>lim){ const more=document.createElement("button"); more.type="button"; more.className="chip"; more.textContent=`+${g.n-lim} more`; more.onclick=()=>{ g._open=true; S._collOpen=(S._collOpen||new Set()).add(g.id); renderCollSheet(); }; strip.appendChild(more); }
    row.appendChild(strip); box.appendChild(row); });
  (S._collOpen||new Set()).forEach(id=>{ const g=C.byId.get(id); if(g) g._open=true; });
  { const D=duplicateClips(); if(D.length){ const h=document.createElement("h3"); h.className="coll-cat"; h.textContent=`Duplicates set aside (${D.length})`; box.appendChild(h);
      const p=document.createElement("p"); p.className="small"; p.textContent="The same footage as a clip already in. They're left out of edits and folders."; box.appendChild(p);
      const strip=document.createElement("div"); strip.className="coll-strip"; D.slice(0,24).forEach(({c})=>{ const im=document.createElement("span"); im.className="coll-th"; im.title=c.name; if(c.thumb) im.style.backgroundImage=`url(${c.thumb})`; strip.appendChild(im); });
      if(D.some(x=>!x.c._dupUse)){ const b=document.createElement("button"); b.type="button"; b.className="chip"; b.textContent="Use them anyway"; b.onclick=useDuplicates; strip.appendChild(b); } box.appendChild(strip); } }
  $("collAI").hidden=!(typeof aiProvider==="function"&&aiProvider());
  renderCollMove(); try{ renderOrganise(); }catch(e){} }
function renderCollMove(){ const bar=$("collMove"); if(!bar) return; const n=(S._collPick||new Set()).size; bar.hidden=!n; if(!n) return; const C=S._colls;
  $("collMoveN").textContent=`${n} clip${n===1?"":"s"} selected`; const sel=$("collTo"); sel.innerHTML="";
  C.list.forEach(g=>{ const o=document.createElement("option"); o.value=g.id; o.textContent=g.name; sel.appendChild(o); }); const o=document.createElement("option"); o.value="new"; o.textContent="New collection…"; sel.appendChild(o); $("collNew").hidden=sel.value!=="new"; }
function moveToCollection(){ const U=collUser(), to=$("collTo").value; let id=to;
  if(to==="new"){ const name=($("collNew").value||"").trim()||`Collection ${U.n+1}`; U.n++; id="u:"+U.n+"-"+Date.now().toString(36); U.made.push({id,name}); $("collNew").value=""; }
  const keys=[...S._collPick]; S.clips.forEach((c,ci)=>{ const k=clipKey(ci); if(keys.includes(k)){ const auto=autoCollId(c); if(id===auto) delete U.moves[k]; else U.moves[k]=id; } });
  saveCollUser(); S._collPick=new Set(); buildCollections(); renderCollSheet(); renderCollBar(); status(`Moved ${keys.length} clip${keys.length===1?"":"s"} to “${collName(id)}”.`); if(!S.running&&S.an) buildPlan(); }
/* learning what's in the clips runs by itself once clips are in (not on mobile data: the model is 150 MB) */
function autoLearnOk(){ const c=navigator.connection; if(c&&(c.saveData||c.type==="cellular")) return false; let off=false; try{ off=localStorage.getItem("beatsplicerAutoLearn")==="0"; }catch(e){} return !off; }
function learnSoon(){ if(!seeAvailable()||!autoLearnOk()||S._seeBusy) return; clearTimeout(S._learnT); S._learnT=setTimeout(()=>{ if(!S.running&&S.clips.some(c=>c.samples&&c.samples.some(s=>!s.ce))) seeAll(true); },2500); }

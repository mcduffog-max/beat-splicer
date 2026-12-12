/* ---------------- Originality: away from stock imagery, the words told obliquely, one part against the grain ----------------
   Three habits that keep an edit from looking like everyone else's, using the picture-and-word readings already made:
     clichés      a set of stock-footage tropes (sunset silhouettes, bokeh, drone sweeps…) is described in words; moments that
                  read strongly as one of them cost more, relative to the rest of the library, and moments far from the
                  library's own average (particular to this footage) cost less. Setting "noCliche".
     oblique      lyrics no longer pull the most literal shot ("rain" → rain). The best fit is a moment that is related but not
                  the obvious picture, or one that reads as the traces the words leave ("the traces left behind by rain":
                  wet streets). The most literal matches are nudged away. Setting "lyricMode" (oblique / literal).
     counterpoint one part of the song is cut against the grain: its mood is turned round and loud passages get still footage
                  (quiet passages, lively). A bridge first, else a middle chorus, else a later verse. Setting "counterOn". */
const CLICHE_PROMPTS=["a silhouette against a sunset","city lights out of focus at night","an aerial drone shot over the coast","a slow motion hair flip","hands on a steering wheel","a person walking away down an empty road","sparklers at night","sun flare through the trees","waves crashing at golden hour","a timelapse of clouds over a city skyline","a couple holding hands against the sun","a neon sign at night","raindrops on a window","fairy lights out of focus","a person on a cliff with arms spread wide","a drink being raised in a toast"];
const CLICHE_VER=1;
let _clVecs=null, _clLoading=null;
var _clMiss=0; // not saved yet: checked at most every 30 s, not on every candidate shot (it parsed localStorage each time and cost ~8% of planning)
function clicheVecsSaved(){ if(_clVecs) return true; if(Date.now()-_clMiss<30000) return false; _clMiss=Date.now(); try{ const v=JSON.parse(localStorage.getItem("beatsplicerClicheVecs")||"null"); if(v&&v.ver===CLICHE_VER&&v.p&&v.p.length===CLICHE_PROMPTS.length){ _clVecs=v.p.map(unpackVec); return true; } }catch(e){} return false; }
async function clicheVecs(){ if(clicheVecsSaved()) return _clVecs; if(_clLoading) return _clLoading;
  _clLoading=(async()=>{ const v=await embedTexts(CLICHE_PROMPTS); _clVecs=v; _clMiss=0; try{ localStorage.setItem("beatsplicerClicheVecs",JSON.stringify({ver:CLICHE_VER,p:v.map(packVec)})); }catch(e){} return v; })();
  try{ return await _clLoading; } finally{ _clLoading=null; } }
/* the library's own spread: how stock-like and how ordinary a moment is, compared with the rest of this footage.
   Read again when the readings grow by a tenth (not after every clip while learning runs). */
function clicheStats(){ const g=S._planGen; if(S._clMemo&&S._clMemo.g===g&&g!=null) return S._clMemo.v; const v=clicheStats0(); S._clMemo={g,v}; return v; } // once per build
function clicheStats0(){ if(!_clVecs&&!clicheVecsSaved()) return null; const n=seeCount()[0]; if(n<20) return null;
  const C=S._clStat; if(C&&C.lib===S.clips.length&&n<=C.n*1.1&&n>=C.n) return C;
  const vs=[]; S.clips.forEach(c=>(c.samples||[]).forEach(s=>{ if(s.ce&&!s.ceb){ const v=sampleVec(s); if(v) vs.push(v); } }));
  if(vs.length<12) return null; const step=Math.max(1,Math.floor(vs.length/2500)), use=vs.filter((_,i)=>i%step===0);
  const cen=new Float32Array(use[0].length); use.forEach(v=>{ for(let i=0;i<v.length;i++) cen[i]+=v[i]; }); const cu=unitVec(cen);
  /* median and spread of the middle (not mean and sd): a library heavy in one trope still sees it as unusual for footage */
  const st=a=>{ const o=a.slice().sort((x,y)=>x-y), med=o[o.length>>1], mad=a.map(x=>Math.abs(x-med)).sort((x,y)=>x-y)[a.length>>1]; return [med,Math.max(0.02,1.4826*mad)]; };
  const [cm,csd]=st(use.map(v=>Math.max(..._clVecs.map(q=>dotV(q,v))))), [pm,psd]=st(use.map(v=>1-dotV(cu,v)));
  return (S._clStat={n, lib:S.clips.length, gen:((C&&C.gen)||0)+1, cen:cu, cm, csd, pm, psd}); }
/* one moment: z for "reads as stock footage", which trope, and z for "particular to this footage" */
function momentCliche(s){ const St=clicheStats(); if(!St) return null; const v=sampleVec(s); if(!v) return null;
  if(s._cl&&s._clK===s.ce&&s._clG===St.gen) return s._cl;
  let best=-1, bi=0; _clVecs.forEach((q,i)=>{ const d=dotV(q,v); if(d>best){ best=d; bi=i; } });
  s._clK=s.ce; s._clG=St.gen; return (s._cl={z:(best-St.cm)/St.csd, which:bi, pz:((1-dotV(St.cen,v))-St.pm)/St.psd}); }
function clicheCost(seg,clip,s){ if(!optV("noCliche")) return 0; const m=momentCliche(s); if(!m) return 0;
  return 0.6*Math.max(0,Math.min(2.5,m.z-1))-0.3*Math.max(0,Math.min(2,m.pz-0.5)); }
function clicheReason(W){ return W.cl<-0.15?"A moment particular to your footage, not stock imagery":null; }

/* ---- the words, told obliquely ---- */
function lyricMode(){ return optV("lyricMode")==="literal"?"literal":"oblique"; }
const TRACE_PREFIX="the traces left behind by ";
/* seeCost in oblique mode: L carries the line's literal reading (q, m, sd) and its traces reading (qa, ma, sda) */
function obliqueSeeCost(L,v){ const z=(dotV(L.q,v)-L.m)/L.sd, za=L.qa?(dotV(L.qa,v)-L.ma)/L.sda:z;
  const band=Math.max(0,1-Math.abs(z-0.9)/0.75); /* related, not the obvious picture */
  const trace=Math.max(0,Math.min(2.5,za-0.5))*(z>1.8?0.3:1); /* reads as what the words leave behind */
  return -0.6*(0.5*band+0.35*trace)+(z>2.2?0.2*Math.min(1,z-2.2):0); }

/* ---- one part against the grain ---- */
const MOOD_OPP=[2,6,0,4,1,1,1]; /* joyful→melancholy, calm→energetic, melancholy→joyful, romantic→tense, tense/epic/energetic→calm */
function applyCounter(secs){ secs.forEach(x=>{ x.counter=false; }); if(!optV("counterOn")||secs.length<4) return;
  const D=S.an?S.an.duration:1, last=secs.length-1;
  const cand=secs.filter((x,k)=>k>0&&k<last&&x.t1-x.t0>=8&&(x.kind==="bridge"||x.kind==="chorus"||(x.kind==="verse"&&secs.slice(0,k).some(y=>y.kind==="verse"))))
    .map(x=>({x,p:(x.kind==="bridge"?3:x.kind==="chorus"?2:1)-Math.abs((x.t0+x.t1)/2/D-0.55)})).sort((a,b)=>b.p-a.p);
  if(!cand.length) return; const x=cand[0].x, m=new Array(MOOD_IDS.length).fill(0); x.mood.forEach((w,i)=>{ m[MOOD_OPP[i]]+=w; });
  x.counter=true; x.moodOrig=x.mood; x.mood=trNorm(m); x.purpose=x.purpose+", against the grain"; }
/* the treatment section a shot sits in, when it plays against the grain (a Short only takes a bridge that way:
   its opening has to land) */
function counterAt(seg,ctx){ if(!optV("counterOn")) return null; const P=treatAt(seg.start+0.01); if(!P||!P.counter) return null; if(ctx&&ctx.short&&P.kind!=="bridge") return null; return P; }
function counterReason(seg){ const P=counterAt(seg,null); if(!P) return null; return seg.e>0.55?"Against the grain: still footage under a loud passage":"Against the grain: lively footage in a quiet passage"; }

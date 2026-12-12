/* ---------------- The treatment: how a director tells the song, and the coverage they cut from ----------------
   A director doesn't pick shots one by one. They read the song first: what each part is for (set up the world, tell the
   story, build, pay off, turn, resolve), what it feels like, and what the words are about. Then, inside the scene a part
   plays in (its collection), they cut between kinds of coverage: an establishing wide, the people, the action, close-up
   details, reactions and atmosphere. Here:
     coverage   every moment of every clip gets a role (establishing, people, action, detail, reaction, atmosphere) and a
                mood (joyful, calm, melancholy, romantic, tense, epic, energetic), read by the picture-and-word model and
                checked against shot size, faces and movement
     treatment  each part of the song gets a purpose, the roles it wants and a mood, from its place in the song, its energy
                and its lyrics (each line's words lean the shots under it: "I/you" towards people, places towards
                establishing, verbs of movement towards action, hands/eyes/fire towards details)
     selection  a shot is chosen for the role and mood its moment in the treatment asks for; each new scene opens on an
                establishing shot; the plan is shown in words ("Verse 1: tell the story, people and details, in Beach") */
const ROLES=[["establishing","Establishing"],["people","People"],["action","Action"],["detail","Details"],["reaction","Reactions"],["atmosphere","Atmosphere"]];
const ROLE_IDS=ROLES.map(r=>r[0]), ROLE_NAME=Object.fromEntries(ROLES);
const ROLE_PROMPTS=[["a wide establishing shot of a place","a landscape view from far away","an aerial view of a town"],["a person in the frame","people together","someone looking at the camera"],["people moving fast","an action shot full of motion","someone dancing or jumping"],["a close-up of an object","hands close-up","a close-up of a texture or surface"],["a close-up of a face showing emotion","someone laughing","someone looking thoughtful"],["abstract light and colour","lights out of focus at night","the surface of water or clouds moving"]];
const TR_MOODS=[["joyful","Joyful"],["calm","Calm"],["melancholy","Melancholy"],["romantic","Romantic"],["tense","Tense"],["epic","Epic"],["energetic","Energetic"]];
const MOOD_IDS=TR_MOODS.map(m=>m[0]), MOOD_NAME=Object.fromEntries(TR_MOODS);
const MOOD_PROMPTS=["a happy joyful moment","a calm peaceful scene","a sad lonely moment","a romantic intimate moment","a dark tense scene","an epic grand view","an exciting energetic moment"];
const TREAT_VER=1;
let _trVecs=null, _trLoading=null;
function treatVecsSaved(){ if(_trVecs) return true; try{ const v=JSON.parse(localStorage.getItem("beatsplicerTreatVecs")||"null"); if(v&&v.ver===TREAT_VER&&v.p){ _trVecs=v.p.map(unpackVec); return true; } }catch(e){} return false; }
async function treatVecs(){ if(treatVecsSaved()) return _trVecs; if(_trLoading) return _trLoading;
  _trLoading=(async()=>{ const v=await embedTexts(ROLE_PROMPTS.flat().concat(MOOD_PROMPTS)); _trVecs=v; try{ localStorage.setItem("beatsplicerTreatVecs",JSON.stringify({ver:TREAT_VER,p:v.map(packVec)})); }catch(e){} return v; })();
  try{ return await _trLoading; } finally{ _trLoading=null; } }
const trNorm=a=>{ const s=a.reduce((x,y)=>x+y,0)||1; return a.map(x=>x/s); };
/* ---- coverage: the role and mood of one moment ---- */
function momentRM(c,s){ if(!c||!s) return null; const key=(s.ce||"")+"|"+(c.kind||""); if(s._rm&&s._rmK===key) return s._rm;
  let r=[1,1,1,1,1,1].map(x=>x/6), m=null; const v=sampleVec(s), V=_trVecs;
  if(v&&V){ let k=0; const rl=ROLE_PROMPTS.map(ps=>{ let best=-1; ps.forEach(()=>{ best=Math.max(best,dotV(V[k++],v)); }); return 100*best; }); r=softmax(rl);
    m=softmax(MOOD_PROMPTS.map((_,i)=>100*dotV(V[k+i],v))); }
  /* checked against what's measured: shot size, faces, movement */
  const tg=typeof tagAt==="function"?tagAt(c,s.t):null, mot=s.mN!=null?s.mN:Math.min(1,(s.motion||0)/12), w=r.slice();
  if(tg&&tg.role){ const ix={establishing:0,subject:1,action:2,detail:3,reaction:4}[tg.role]; if(ix!=null) w[ix]+=0.6; } // what the AI review said, when it was run
  if(tg&&tg.scale!=null&&Math.abs((tg.t||s.t)-s.t)<2.5){ const sc=tg.scale, face=(tg.faces||0)>0; if(sc<=1.2) w[0]+=0.35; if(sc>=4.4&&!face) w[3]+=0.3; if(sc>=3.4&&face) w[4]+=0.3; if(face&&sc>=1.6&&sc<3.4) w[1]+=0.25; }
  if(c.kind==="image") w[2]*=0.3; else { w[2]*=0.5+1.5*mot; if(mot<0.15) w[0]+=0.08; }
  r=trNorm(w);
  if(!m){ m=trNorm([0.5+0.4*(s.bN??0.5),0.6+0.6*(1-mot),0.35+0.4*(1-(s.bN??0.5)),0.4,0.3+0.5*((s.bright||128)<60?1:0),0.4,0.4+1.2*mot]); } // without the model: brightness and movement only
  s._rmK=key; return (s._rm={r,m}); }
function clipRM(c){ if(!c||!c.samples||!c.samples.length) return null; const key=c.samples.map(s=>s.ce?s.ce.length:0).join(",")+(_trVecs?"v":""); if(c._crm&&c._crmK===key) return c._crm;
  const r=new Array(6).fill(0), m=new Array(7).fill(0); c.samples.forEach(s=>{ const x=momentRM(c,s); x.r.forEach((v,i)=>r[i]+=v); x.m.forEach((v,i)=>m[i]+=v); });
  const R=trNorm(r), M=trNorm(m); c._crmK=key; return (c._crm={r:R, m:M, role:ROLE_IDS[R.indexOf(Math.max(...R))], mood:MOOD_IDS[M.indexOf(Math.max(...M))]}); }
/* ---- reading the words of a line: which coverage and mood they ask for ---- */
const LEX={
  people:/\b(i|i'm|im|me|my|mine|you|you're|your|we|us|our|she|he|her|him|they|them|baby|girl|boy|friend|friends|man|woman|mama|daddy|lover|together)\b/,
  action:/\b(run|running|ran|dance|dancing|jump|jumping|fly|flying|drive|driving|ride|riding|fight|fighting|move|moving|chase|chasing|fall|falling|rise|rising|burn|burning|shake|spin|spinning|race|racing|climb|swim|go|going|wild|faster)\b/,
  establishing:/\b(city|street|streets|road|roads|highway|town|ocean|sea|sky|skies|mountain|mountains|river|world|home|land|beach|desert|country|island|horizon|valley|coast|downtown|places?)\b/,
  detail:/\b(hands?|eyes?|lips|heart|ring|phone|letter|door|window|glass|fire|light|lights|candle|tears?|smoke|key|photo|picture|watch|money|rose|knife|gun)\b/,
  reaction:/\b(cry|crying|tears|smile|smiling|laugh|laughing|scream|screaming|alone|lonely|broken|afraid|scared|alive|feel|feeling|miss|missing|sorry|hurt|pain|shaking|breathe)\b/,
  atmosphere:/\b(night|dark|darkness|rain|stars|moon|sun|sunset|sunrise|dream|dreams|shadows?|clouds?|wind|snow|summer|winter|midnight|neon|haze|fog|light)\b/};
const MOOD_LEX={joyful:/\b(happy|smile|sun|sunshine|alive|dance|party|gold|golden|fun|laugh|celebrate|good|yeah|high)\b/,calm:/\b(slow|quiet|breathe|still|dream|sleep|easy|soft|gentle|peace|float)\b/,melancholy:/\b(cry|alone|lonely|gone|cold|rain|tears|goodbye|broken|lost|sad|empty|miss|never|leave|left)\b/,romantic:/\b(love|kiss|heart|hold|baby|touch|darling|yours|mine|forever|close)\b/,tense:/\b(dark|fear|fight|blood|run|danger|war|kill|scream|hate|devil|monster|storm)\b/,epic:/\b(rise|world|forever|fire|sky|stars|kingdom|legend|hero|thunder|glory|heaven|infinite)\b/,energetic:/\b(go|faster|wild|loud|now|jump|move|electric|fire|crazy|tonight|run)\b/};
function lineLean(text){ const T=" "+String(text||"").toLowerCase().replace(/[’']/g,"'")+" "; const r=ROLE_IDS.map(k=>(T.match(new RegExp(LEX[k].source,"g"))||[]).length), m=MOOD_IDS.map(k=>(T.match(new RegExp(MOOD_LEX[k].source,"g"))||[]).length);
  const hits=r.reduce((a,b)=>a+b,0), mh=m.reduce((a,b)=>a+b,0); if(r[0]>0&&r[1]>0) r[1]*=0.7; // "my city": the place more than the person
  return {r:hits?trNorm(r):null, m:mh?trNorm(m):null}; }
/* ---- the treatment: what each part of the song is for ---- */
const PURPOSE={intro:["set up the world",[0.42,0.1,0.05,0.1,0.03,0.3]],verse:["tell the story",[0.14,0.38,0.08,0.18,0.14,0.08]],build:["build the tension",[0.04,0.22,0.22,0.18,0.3,0.04]],chorus:["pay it off",[0.1,0.24,0.42,0.06,0.1,0.08]],bridge:["turn somewhere new",[0.18,0.12,0.06,0.18,0.2,0.26]],climax:["the biggest moment",[0.08,0.26,0.46,0.04,0.14,0.02]],outro:["resolve and let go",[0.36,0.16,0.04,0.08,0.08,0.28]]};
function songTreatment(){ if(!S.an) return null; const AS=S.an.sections&&S.an.sections.length?S.an.sections:null, key=[(S.about&&S.about.text)||"",AS?AS.length:0,S.an.duration,S.lyrics?S.lyrics.lines.length:0,S._cast?S._cast.ids.join(","):"",_trVecs?1:0,optV("counterOn")?1:0].join("|");
  if(S._treat&&S._treat.key===key) return S._treat;
  const secs=AS?AS.map((x,i)=>({i,t0:x.t0,t1:x.t1||(AS[i+1]?AS[i+1].t0:S.an.duration),kind:x.kind||"verse",label:x.label||x.kind,e:x.energy??0.5})):[{i:0,t0:0,t1:S.an.duration,kind:"verse",label:"song",e:0.5}];
  const lastCh=secs.filter(x=>x.kind==="chorus").pop(), es=secs.map(x=>x.e), eMax=Math.max(...es), eMin=Math.min(...es);
  const out=secs.map((x,k)=>{ let kind=x.kind; if(x===lastCh&&secs.filter(y=>y.kind==="chorus").length>1) kind="climax";
      const nx=secs[k+1]; if(kind==="verse"&&nx&&nx.kind==="chorus"&&x.t1-x.t0<22&&k>0&&secs[k-1].kind==="verse") kind="build"; // a short part between a verse and the chorus
      const P=PURPOSE[kind]||PURPOSE.verse; let want=P[1].slice();
      const lines=S.lyrics?S.lyrics.lines.filter(l=>l.text&&l.t>=x.t0-0.2&&l.t<x.t1):[], text=lines.map(l=>l.text).join(" "), lean=lineLean(text);
      if(lean.r) want=trNorm(want.map((w,i)=>w*0.65+lean.r[i]*0.35)); // the words of this part shift its coverage
      const eRel=eMax>eMin?(x.e-eMin)/(eMax-eMin):0.5;
      let mood=trNorm(MOOD_IDS.map(k=>({joyful:0.5+0.5*eRel,calm:0.9*(1-eRel),melancholy:0.35*(1-eRel),romantic:0.3,tense:0.25,epic:kind==="climax"||kind==="chorus"?0.6:0.2,energetic:1.1*eRel})[k]));
      if(lean.m) mood=trNorm(mood.map((w,i)=>w*0.4+lean.m[i]*0.6)); // what the words feel like wins over loudness
      { const ab=S.about&&S.about.text; if(ab){ const al=lineLean(ab); if(al.m) mood=trNorm(mood.map((w,i)=>w*0.6+al.m[i]*0.4)); } } // what you said the video is about
      { const nt=typeof notePhaseAt==="function"?notePhaseAt((x.t0+x.t1)/2):null; if(nt&&nt.text){ const nl=lineLean(nt.text); if(nl.m) mood=trNorm(mood.map((w,i)=>w*0.3+nl.m[i]*0.7)); } } // your director's note has the last word on feeling
      const coll=S._cast&&S._cast.bySec?S._cast.bySec.get(x.i):null;
      return {...x, kind, purpose:P[0], want, mood, words:lines.slice(0,2).map(l=>l.text), coll}; });
  applyCounter(out); /* one part told against the grain */
  return (S._treat={key, secs:out}); }
function treatAt(t){ const T=songTreatment(); if(!T) return null; return T.secs.find(x=>t>=x.t0-0.01&&t<x.t1)||T.secs[T.secs.length-1]; }
/* the cost term: the role and mood this moment of the treatment asks for */
function treatCost(seg,clip,s,ctx){ const P=treatAt(seg.start+0.01); if(!P) return 0; const h=momentRM(clip,s); if(!h) return 0;
  let want=P.want; const ln=S.lyrics?lyricAt(seg.start+Math.min(0.4,(seg.end-seg.start)/2)):null;
  if(ln&&ln.text){ const L=lineLean(ln.text); if(L.r) want=want.map((w,i)=>w*0.5+L.r[i]*0.5); } // a line's own words lean the shots under it
  if(seg.build) want=want.map((w,i)=>w*0.6+[0,0.25,0.25,0.15,0.35,0][i]*0.4);
  const opens=Math.abs(seg.start-P.t0)<0.08;
  if(opens&&P.kind!=="chorus"&&P.kind!=="climax"&&P.kind!=="build") want=want.map((w,i)=>w*0.45+(i===0?0.55:0)); // a new scene opens wide, so we know where we are
  const base=want.reduce((a,w)=>a+w/6,0), fit=want.reduce((a,w,i)=>a+w*h.r[i],0);
  let cost=-2.4*(fit-base);
  // a Short only plays a bridge against the grain (its opening has to land), so elsewhere it keeps the section's own mood
  const PM=P.counter&&P.moodOrig&&ctx&&ctx.short&&P.kind!=="bridge"?P.moodOrig:P.mood;
  if(h.m){ const mb=1/7, mf=PM.reduce((a,w,i)=>a+w*h.m[i],0); cost+=-1.6*(mf-mb); }
  return cost; }
/* ---- the plan in words ---- */
function renderTreatment(){ const box=$("treatBox"); if(!box) return; const T=S.plan&&songTreatment(); if(!T){ box.hidden=true; return; } box.hidden=false; const list=$("treatList"); list.innerHTML="";
  T.secs.forEach(x=>{ const li=document.createElement("li"), top=x.want.map((w,i)=>[w,i]).sort((a,b)=>b[0]-a[0]).slice(0,2).map(([,i])=>t(ROLE_NAME[ROLE_IDS[i]])), md=MOOD_IDS[x.mood.indexOf(Math.max(...x.mood))];
    li.setAttribute("data-noi18n",""); const head=document.createElement("b"); head.textContent=`${t(cap(x.label))} (${fmtTime(x.t0)})`; const body=document.createElement("span");
    body.textContent=`: ${t(x.purpose)} · ${top.join(", ")} · ${t(MOOD_NAME[md])}`+(x.coll?` · ${t(collName(x.coll))}`:"");
    li.append(head,body); if(x.words.length){ const w=document.createElement("i"); w.textContent=` “${x.words[0]}”`; li.appendChild(w); } list.appendChild(li); }); }
/* the reason a shot gives */
const ROLE_SHOT={establishing:"An establishing shot",people:"People",action:"Action",detail:"A detail",reaction:"A reaction",atmosphere:"Atmosphere"};
const PURPOSE_WHY={intro:"{} to set up the world",verse:"{} to tell the story",build:"{} to build the tension",chorus:"{} for the chorus payoff",bridge:"{} as the song turns somewhere new",climax:"{} for the biggest moment",outro:"{} as the song resolves"};
function treatReason(seg,pick){ const P=treatAt(seg.start+0.01), c=S.clips[pick.clip], s=pick.sm; if(!P||!c||!s) return null; const h=momentRM(c,s); if(!h) return null;
  const ri=h.r.indexOf(Math.max(...h.r)), role=ROLE_SHOT[ROLE_IDS[ri]], opens=Math.abs(seg.start-P.t0)<0.08;
  if(opens&&ri===0) return "Opens the scene wide, so we know where we are";
  const ln=S.lyrics?lyricAt(seg.start+Math.min(0.4,(seg.end-seg.start)/2)):null; if(ln&&ln.text){ const L=lineLean(ln.text); if(L.r&&L.r.indexOf(Math.max(...L.r))===ri) return `${role} for the words “${ln.text}”`; }
  return (PURPOSE_WHY[P.kind]||PURPOSE_WHY.verse).replace("{}",role); }

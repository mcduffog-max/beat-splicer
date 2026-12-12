"""Originality pass with stand-in picture readings (cwd /home/claude; lib40 + tracks/rocket110.wav).
  clichés      10 of 40 clips read as one of the stock tropes: they should feature less with "noCliche" on
  oblique      a sung line, 8 clips that show it literally and 8 that show its traces: oblique mode leans to the traces
  counterpoint the section played against the grain gets stiller footage than the same section without it
  rule         "One colour family" narrows the spread of hues in the cut"""
import asyncio, sys, json
from playwright.async_api import async_playwright
URL="file://"+(sys.argv[1] if len(sys.argv)>1 else "/home/claude/bs/dist-claude/index.html")
SETUP="""()=>{ const r=rng(11), rv=()=>{ const v=new Float32Array(512); for(let i=0;i<512;i++) v[i]=r()*2-1; return unitVec(v); };
  const mix=(a,b,w)=>{ const v=new Float32Array(512); for(let k=0;k<512;k++) v[k]=a[k]+w*b[k]; return unitVec(v); };
  const CL=CLICHE_PROMPTS.map(rv); _clVecs=CL; const LQ=rv(), LA=rv(), base=[...Array(6)].map(rv);
  S.clips.forEach((c,i)=>{ c._kind=i%4===0?"cliche":(i%5===1?"literal":(i%5===2?"trace":"plain")); c.tags=[]; c._pv=null;
    c.samples.forEach(s=>{ const n=rv(); let v=mix(base[i%6],n,0.9);
      if(c._kind==="cliche") v=mix(CL[i%CL.length],n,0.45); else if(c._kind==="literal") v=mix(LQ,n,0.5); else if(c._kind==="trace") v=mix(LA,mix(LQ,n,1.6),0.9);
      s.ce=packVec(v); s.cev=SEE_V; s._cl=null;
      const hh=i%5<2?15+(i%3)*6:(i*37)%360, f=k=>{ const x=(k+hh/60)%6; return 255*(1-0.6*Math.max(0,Math.min(1,Math.min(x,4-x)))); }; s.col=[f(5),f(3),f(1)].map(Math.round); }); });
  S._clStat=null; const dur=S.an.duration; S.lyrics={lines:[...Array(Math.floor(dur/6))].map((_,k)=>({t:k*6,end:k*6+5.5,text:"walking in the rain"}))};
  const all=[]; S.clips.forEach(c=>c.samples.forEach(s=>all.push(sampleVec(s)))); const zs=q=>{ let m=0,m2=0; for(const v of all){ const d=dotV(q,v); m+=d; m2+=d*d; } m/=all.length; return [m,Math.sqrt(Math.max(1e-6,m2/all.length-m*m))]; };
  const [m,sd]=zs(LQ), [ma,sda]=zs(LA); S._seeLines=new Map([["walking in the rain",{q:LQ,m,sd,qa:LA,ma,sda}]]); S.seed=5; return 0; }"""
COUNT="""(k)=>{ const p=S.plan; return p.filter(s=>S.clips[s.clip]._kind===k).length/p.length; }"""
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":1280,"height":900}); pg=await ctx.new_page(); errs=[]; pg.on("pageerror",lambda e: errs.append(str(e)))
    await ctx.route("https://fonts.googleapis.com/**", lambda r: r.abort()); mb=open("lib/mp4box/package/dist/mp4box.all.min.js").read(); wm=open("lib/webm-muxer/package/build/webm-muxer.js").read()
    await ctx.route("https://cdn.jsdelivr.net/npm/mp4box@0.5.2/dist/mp4box.all.min.js", lambda r: r.fulfill(status=200, content_type="application/javascript", body=mb))
    await ctx.route("https://cdn.jsdelivr.net/npm/webm-muxer@5.1.4/build/webm-muxer.js", lambda r: r.fulfill(status=200, content_type="application/javascript", body=wm))
    await pg.goto(URL); await pg.set_input_files("#folderInput","lib40"); await pg.wait_for_function("S.clips.length>=40 && S.clips.every(c=>c.samples||c.error)", timeout=300000)
    await pg.set_input_files("#audioInput","tracks/rocket110.wav"); await pg.wait_for_function("S.an && S.plan", timeout=120000)
    await pg.evaluate(SETUP); ok=True; out={}
    async def build(js): await pg.evaluate("(()=>{ "+js+"; S.seed=5; S._treat=null; buildPlan(); return 0; })()")
    # clichés
    await build("$('noCliche').checked=false; $('lyricMode').value='literal'; $('counterOn').checked=false; $('vidRule').value='off'"); c0=await pg.evaluate(COUNT,"cliche")
    await build("$('noCliche').checked=true"); c1=await pg.evaluate(COUNT,"cliche"); out["cliche share off/on"]=[round(c0,3),round(c1,3)]; ok&=c1<c0*0.75
    rs=await pg.evaluate("[...new Set(S.plan.flatMap(s=>(s.why||[]).map(w=>w.t)))].filter(t=>/stock|Suggests|grain|rule/.test(t)).slice(0,6)"); out["reasons"]=rs
    # oblique
    lit=await pg.evaluate(COUNT,"literal"); tr=await pg.evaluate(COUNT,"trace")
    await build("$('lyricMode').value='oblique'"); lit2=await pg.evaluate(COUNT,"literal"); tr2=await pg.evaluate(COUNT,"trace")
    out["literal/trace literal mode"]=[round(lit,3),round(tr,3)]; out["literal/trace oblique mode"]=[round(lit2,3),round(tr2,3)]; ok&=lit2<lit and tr2>tr
    # counterpoint
    CM="""(()=>{ const T=songTreatment(), x=T&&T.secs.find(y=>y.counter)||null, P=x||(T&&T.secs.find(y=>y.kind==="bridge"||y.kind==="chorus")); if(!P) return null; const ss=S.plan.filter(s=>s.start>=P.t0&&s.start<P.t1); return {sec:P.label||P.kind,counter:!!x,e:ss.reduce((a,s)=>a+(s.e||0),0)/Math.max(1,ss.length),mN:ss.reduce((a,s)=>a+(S.clips[s.clip].samples.reduce((q,m)=>q+(m.mN||0),0)/S.clips[s.clip].samples.length),0)/Math.max(1,ss.length)}; })()"""
    await build("$('counterOn').checked=true"); con=await pg.evaluate(CM); sec=await pg.evaluate("(()=>{ const x=songTreatment().secs.find(y=>y.counter); return x?[x.t0,x.t1]:null; })()")
    await build("$('counterOn').checked=false"); coff=await pg.evaluate("(r)=>{ if(!r) return null; const ss=S.plan.filter(s=>s.start>=r[0]&&s.start<r[1]); return ss.reduce((a,s)=>a+(S.clips[s.clip].samples.reduce((q,m)=>q+(m.mN||0),0)/S.clips[s.clip].samples.length),0)/Math.max(1,ss.length); }",sec)
    out["counter section"]=con; out["its movement without counterpoint"]=coff
    if con and con["counter"] and coff is not None: ok&=(con["mN"]<coff) if con["e"]>0.55 else (con["mN"]>coff)
    else: out["counter"]="no section suited (song too short?)"
    # rule: one colour family
    HS="""(()=>{ const L=ruleLib(); const ds=S.plan.map(s=>{ const c=S.clips[s.clip], sm=c.samples.reduce((a,m)=>Math.abs(m.t-s.src)<Math.abs(a.t-s.src)?m:a,c.samples[0]), h=hueOf(sm.col); return h&&h.sat>0.18?hueDist(h.h,L.hue):null; }).filter(x=>x!=null); return {fits:ruleFits('colour'),hue:Math.round(L.hue),meanDist:ds.reduce((a,b)=>a+b,0)/Math.max(1,ds.length)}; })()"""
    await build("$('counterOn').checked=true; $('vidRule').value='off'"); h0=await pg.evaluate(HS)
    await build("$('vidRule').value='colour'"); h1=await pg.evaluate(HS); out["hue distance rule off/on"]=[round(h0["meanDist"],1),round(h1["meanDist"],1)]; out["colour rule fits"]=h1["fits"]
    ok&=h1["meanDist"]<h0["meanDist"]*0.8
    await build("$('vidRule').value='auto'"); dealt=await pg.evaluate("(()=>{ const r=dealRule(); buildPlan(); return [r, $('ruleInfo').textContent, Object.keys(RULES).filter(ruleFits)]; })()"); out["dealt"]=dealt
    await build("$('vidRule').value='colour'; $('lyricMode').value='oblique'"); out["reasons now"]=await pg.evaluate("[...new Set(S.plan.flatMap(s=>(s.why||[]).map(w=>w.t.split(\":\")[0])))]")
    out["rule lib"]=await pg.evaluate("(()=>{ const L=ruleLib(); return {face:L.face,detail:L.detail,still:L.still,sat:L.satShare,hueShare:L.hueShare,scaleN:L.scaleN,mid:L.mid}; })()")
    ok&=not errs
    for k,v in out.items(): print(k, json.dumps(v))
    print(("PASS" if ok else "FAIL")+" originality: clichés, oblique lyrics, counterpoint, rule", errs[:2]); sys.exit(0 if ok else 1)
asyncio.run(main())

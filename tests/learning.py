"""The learning loop (cwd /home/claude; lib40 + tracks/rocket110.wav): new recipe fields, Thompson sampling, hold-out
cuts, the learning check pausing and resuming, learning from the exported version and from Keep, and the AI critic
(mocked) inside Do everything."""
import asyncio, sys, json
from playwright.async_api import async_playwright
URL="file://"+(sys.argv[1] if len(sys.argv)>1 else "/home/claude/bs/dist-claude/index.html")
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":1280,"height":900}); pg=await ctx.new_page(); errs=[]; pg.on("pageerror",lambda e: errs.append(str(e)))
    await ctx.route("https://fonts.googleapis.com/**", lambda r: r.abort()); mb=open("lib/mp4box/package/dist/mp4box.all.min.js").read(); wm=open("lib/webm-muxer/package/build/webm-muxer.js").read()
    await ctx.route("https://cdn.jsdelivr.net/npm/mp4box@0.5.2/dist/mp4box.all.min.js", lambda r: r.fulfill(status=200, content_type="application/javascript", body=mb))
    await ctx.route("https://cdn.jsdelivr.net/npm/webm-muxer@5.1.4/build/webm-muxer.js", lambda r: r.fulfill(status=200, content_type="application/javascript", body=wm))
    await pg.goto(URL); await pg.set_input_files("#folderInput","lib40"); await pg.wait_for_function("S.clips.length>=40 && S.clips.every(c=>c.samples||c.error)", timeout=300000)
    await pg.set_input_files("#audioInput","tracks/rocket110.wav"); await pg.wait_for_function("S.an && S.plan", timeout=120000)
    R={}; ok=True
    # 1. recipes carry the new choices
    rec=await pg.evaluate("(()=>{ const r=recipeFor({ep:EP('shorts'),win:[0,20],plan:S.plan}); return [r.rule,r.counter,r.lyricMode,r.cliche,r.arm]; })()"); R["recipe"]=rec; ok&=rec[1]=="on" and rec[2]=="oblique" and rec[3]=="on"
    # 2. Thompson: a well-known choice varies little, an untried one a lot
    ts=await pg.evaluate("""(()=>{ localStorage.setItem('beatsplicerLearn',JSON.stringify({eff:{style:{Known:{eff:0.05,n:30}}},n:30,at:Date.now()})); $('learnOn').checked=true;
      const sd=v=>{ const a=[]; for(let i=0;i<300;i++){ S._ts=new Map(); a.push(Math.log(learnW('style',v))); } S._ts=null; const m=a.reduce((x,y)=>x+y,0)/a.length; return [m, Math.sqrt(a.reduce((x,y)=>x+(y-m)**2,0)/a.length)]; };
      return {known:sd('Known'), untried:sd('Never tried')}; })()"""); R["thompson (mean, sd of log w)"]=ts; ok&=ts["known"][1]<ts["untried"][1]*0.85 and ts["known"][0]>ts["untried"][0]
    # 3. hold-out: nothing learned
    ho=await pg.evaluate("(()=>{ TASTE.w.st=2.5; S._ts=new Map(); S._arm='holdout'; const a=[learnW('style','Known'),tw('st')]; S._arm='learned'; const b=tw('st'); S._ts=null; TASTE.w.st=1; return a.concat([b]); })()"); R["holdout learnW, tw / learned tw"]=ho; ok&=ho[0]==1 and ho[1]==1 and ho[2]>2
    # 4. the check pauses learning when it does worse, and resumes when it catches up
    chk=await pg.evaluate("""(()=>{ const mk=(arm,v,i)=>({key:'t'+arm+i,at:Date.now(),ep:'shorts',dur:20,arm,stats:{views:v,at:Date.now(),src:'manual'}});
      saveRecipes([...[0,1,2,3,4].map(i=>mk('learned',100+i*5,i)),...[0,1,2].map(i=>mk('holdout',400+i*10,i))]); localStorage.removeItem('beatsplicerLearnCheck'); libLearn(); const a=learnCheckState(), l1=learnCheckLine();
      saveRecipes([...[0,1,2,3,4,5,6,7].map(i=>mk('learned',900+i*5,i)),...[0,1,2].map(i=>mk('holdout',400+i*10,i))]); libLearn(); const b=learnCheckState();
      saveRecipes([]); localStorage.removeItem('beatsplicerLearnCheck'); localStorage.removeItem('beatsplicerLearnLib'); return [a.paused,b.paused,l1]; })()"""); R["paused, resumed, line"]=chk; ok&=chk[0] is True and chk[1] is False
    # 5. the exported version teaches taste; Keep does too
    ex=await pg.evaluate("""(()=>{ TASTE={w:{},n:0,log:[]}; const f1={}, f2={}; for(const k in TASTE_TERMS){ f1[k]=0; f2[k]=0; } f1.st=-1; f2.st=0.5;
      S.versions=[{print:{},feat:f2},{print:{},feat:f1}]; S.verIdx=1; const n=learnFromExport(), w=TASTE.w.st; const again=learnFromExport();
      const s=S.plan.find(x=>x._W); learnKeep(s); return [n,w,again,TASTE.log.map(x=>x.kind)]; })()"""); R["export: n, st weight, second time; log"]=ex; ok&=ex[0]==1 and ex[1]>1 and ex[2]==0 and "keep" in ex[3]
    # 6. Do everything: a hold-out cut says so; the critic (mocked) judges the two best cuts
    await pg.evaluate("localStorage.setItem('beatsplicerLearn',JSON.stringify({eff:{style:{}},n:3,at:Date.now()})); 0")
    out1=await pg.evaluate("(async()=>{ const r=Math.random; Math.random=()=>0.01; try{ await autopilot(); } finally{ Math.random=r; } return [S._arm,$('autoOut').textContent]; })()")
    R["do everything arm"]=out1[0]; ok&=out1[0]=="holdout" and "Check cut" in out1[1]
    out2=await pg.evaluate("""(async()=>{ $('aiCritic').checked=true; criticProvider=async()=>Object.keys(PROVIDERS)[0]; askAI=async()=>'{"better":"B","why":"B builds and its shots follow on"}';
      await autopilot(); return [S._arm,S._critic,$('autoOut').textContent.match(/AI critic[^•]*/)?.[0]||'', recipeFor({ep:EP('shorts'),win:[0,20],plan:S.plan}).critic]; })()""")
    R["critic"]=out2; ok&=out2[1]=="ai" and "runner-up" in out2[2] and out2[3]=="ai"
    ok&=not errs
    for k,v in R.items(): print(k, json.dumps(v))
    print(("PASS" if ok else "FAIL")+" learning loop", errs[:3]); sys.exit(0 if ok else 1)
asyncio.run(main())

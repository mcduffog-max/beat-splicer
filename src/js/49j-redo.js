/* ---------------- Redo this part ----------------
   You like the cut except the second verse. Rebuilding everything throws away what works; swapping shot by shot is
   tedious. "Redo this part" re-chooses every shot in the song part under the shot card (verse, chorus, bridge…, from
   the song's structure; eight bars either side when the song has none), and nothing else:
   - shots outside the part stay exactly as they are, and so do shots inside it you've kept or chosen yourself;
   - the new shots avoid the footage the part had before, so the redo is genuinely different, and avoid footage the
     rest of the video already uses;
   - each new shot is chosen knowing the one before it (colour, movement, place), starting from the shot just before
     the part, so both joins still flow.
   The redone shots are kept (like Keep) so later rebuilds don't undo them; Undo puts the part back. */
const PART_NAME={intro:"the intro",verse:"this verse",prechorus:"the build-up",chorus:"this chorus",bridge:"the bridge",outro:"the outro",breakdown:"the breakdown",drop:"the drop"};
function partAt(t){ const L=songSections(); const p=L.find(x=>t>=x.t0-0.01&&t<x.t1-0.01);
  if(p&&p.t1-p.t0>=2) return {a:p.t0,b:p.t1,kind:p.kind||null};
  const B=S.an.beats||[], bar=(S.an.meter||4)*(60/(S.an.bpm||120)); return {a:Math.max(0,t-4*bar),b:Math.min(S.an.duration,t+4*bar),kind:null}; }
function partName(p){ return t(p.kind&&PART_NAME[p.kind]?PART_NAME[p.kind]:"this part"); }
S._redoKeys=S._redoKeys||new Set();
function redoPart(i){ if(!S.plan||!S.plan[i]||S.running) return 0; const P=S.plan, p=partAt(P[i].start+0.01);
  const mine=s=>s._lock&&!S._redoKeys.has(lockKey(s)); /* kept by you, not by an earlier redo */
  const idx=P.map((s,j)=>j).filter(j=>P[j].start>=p.a-0.02&&P[j].start<p.b-0.02&&!mine(P[j])&&!(P[j]._manual&&!P[j]._lock));
  if(!idx.length){ status("Every shot in this part is one you chose or kept, so there's nothing to change."); return 0; }
  pushUndo(); const inPart=new Set(idx), old=idx.map(j=>({clip:P[j].clip,src:P[j].src,D:P[j].end-P[j].start}));
  const ctx={recent:[], usage:new Map(), rand:rng((Math.random()*1e9)|0)}; ctx.fresh=undefined;
  P.forEach((s,j)=>{ if(inPart.has(j)) return; if(!ctx.usage.has(s.clip)) ctx.usage.set(s.clip,[]); ctx.usage.get(s.clip).push([s.src,s.src+(s.end-s.start)*(s._rate||1)]); });
  old.forEach(o=>{ if(!ctx.usage.has(o.clip)) ctx.usage.set(o.clip,[]); ctx.usage.get(o.clip).push([o.src-0.5,o.src+o.D+0.5]); }); /* what the part showed before: something new this time */
  ctx.count=new Map(); P.forEach((s,j)=>{ if(!inPart.has(j)) ctx.count.set(s.clip,(ctx.count.get(s.clip)||0)+1); }); old.forEach(o=>ctx.count.set(o.clip,(ctx.count.get(o.clip)||0)+2)); ctx.total=P.length-idx.length;
  const before=P[idx[0]-1]; if(before){ noteUse(ctx,{...before},before.clip,before.src); ctx.count.set(before.clip,(ctx.count.get(before.clip)||1)); }
  let changed=0; for(const j of idx){ const s=P[j]; ctx.recent=ctx.recent.slice(-6); const pick=chooseClip(s,ctx,-1); if(!pick) continue;
    if(pick.clip!==s.clip||Math.abs((pick.src||0)-(s.src||0))>0.3) changed++; s._act=null; s._actBase=null; applyPick(s,pick); noteUse(ctx,s,pick.clip,pick.src);
    s._lock=true; s._manual=true; S.locks.set(lockKey(s),{clip:s.clip,src:s.src,rev:!!s._rev}); S._redoKeys.add(lockKey(s)); }
  fitFootage(P); momCheck(P); drawTimeline(); markEdited(); renderStats&&renderStats();
  status(`New shots for ${partName(p)} (${fmtTime(p.a)}–${fmtTime(p.b)}): ${changed} changed. The rest of the video is unchanged; Undo puts it back.`);
  return changed; }

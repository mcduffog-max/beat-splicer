/* ---------------- Duplicates: the same footage twice is skipped ----------------
   Exact copies (the same file under another name, a clip picked twice, a folder loaded over one already in) are found
   before anything is read: a copy has the same size, and only files that share a size are fingerprinted (three 64 KB
   slices, hashed). Near copies (the same footage saved again, exported twice at another quality) are found once clips
   are read: the same length and the same picture at the start, middle and end. The first one in stays; later copies
   are set aside (left out of edits and of folder organising) and listed, with a way to use them anyway. */
async function fileHash(f){ const n=f.size, at=[0,Math.max(0,Math.floor(n/2)-32768),Math.max(0,n-65536)], bufs=[];
  for(const a of at){ try{ bufs.push(new Uint8Array(await f.slice(a,Math.min(n,a+65536)).arrayBuffer())); }catch(e){ return null; } }
  const all=new Uint8Array(bufs.reduce((x,b)=>x+b.length,0)); let o=0; bufs.forEach(b=>{ all.set(b,o); o+=b.length; });
  try{ if(crypto&&crypto.subtle){ const h=new Uint8Array(await crypto.subtle.digest("SHA-1",all)); return n+":"+[...h.slice(0,10)].map(x=>x.toString(16).padStart(2,"0")).join(""); } }catch(e){}
  let h1=0x811c9dc5, h2=0x01000193; for(let i=0;i<all.length;i++){ h1=Math.imul(h1^all[i],16777619)>>>0; h2=Math.imul(h2^all[i],2246822519)>>>0; } return n+":"+h1.toString(16)+h2.toString(16); } // no secure context: a plain hash
async function hashOf(c){ if(c._hash!==undefined) return c._hash; c._hash=c.file?await fileHash(c.file):null; return c._hash; }
/* new files: drop exact copies of clips already in (or of each other) before they are read */
async function dropExactCopies(files){ const bySize=new Map(); S.clips.forEach(c=>{ if(c.file&&!c.error){ const k=c.file.size; if(!bySize.has(k)) bySize.set(k,[]); bySize.get(k).push(c); } });
  const keep=[], seen=new Map(); let skipped=0;
  for(const f of files){ const same=bySize.get(f.size)||[], batch=seen.get(f.size)||[]; if(!same.length&&!batch.length){ seen.set(f.size,[f]); keep.push(f); continue; }
    const h=await fileHash(f); let dup=false;
    for(const c of same){ if(c.name===f.name||(await hashOf(c))===h){ dup=true; break; } }
    if(!dup) for(const g of batch){ if(g.name===f.name&&g.size===f.size){ dup=true; break; } if((g._hash!==undefined?g._hash:(g._hash=await fileHash(g)))===h){ dup=true; break; } }
    f._hash=h; if(dup){ skipped++; continue; } batch.push(f); seen.set(f.size,batch); keep.push(f); }
  if(skipped) crumb(`skipped ${skipped} duplicate file${skipped===1?"":"s"}`); S._dupSkipped=(S._dupSkipped||0)+skipped; return keep; }
/* the whole library: exact copies by fingerprint, near copies by length and picture */
async function findDuplicates(){ const ok=S.clips.map((c,i)=>({c,i})).filter(x=>x.c.samples&&!x.c.error), dupOf=new Map();
  const bySize=new Map(); ok.forEach(x=>{ const k=x.c.file?x.c.file.size:-1; if(k<0) return; if(!bySize.has(k)) bySize.set(k,[]); bySize.get(k).push(x); });
  for(const grp of bySize.values()){ if(grp.length<2) continue; const seen=new Map(); for(const x of grp){ const h=await hashOf(x.c); if(!h) continue; if(seen.has(h)) dupOf.set(x.i,seen.get(h)); else seen.set(h,x.i); } }
  const vids=ok.filter(x=>x.c.kind!=="image"&&x.c.fp&&x.c.fp.length>=2&&!dupOf.has(x.i)).sort((a,b)=>a.c.dur-b.c.dur);
  for(let a=0;a<vids.length;a++){ const A=vids[a]; if(dupOf.has(A.i)) continue;
    for(let b=a+1;b<vids.length;b++){ const B=vids[b]; if(B.c.dur-A.c.dur>Math.max(0.2,A.c.dur*0.02)) break; if(dupOf.has(B.i)||A.c.fp.length!==B.c.fp.length) continue;
      let same=true; for(let k=0;k<A.c.fp.length;k++){ const d=fpDist(A.c.fp[k],B.c.fp[k]); if(d.cd>FAM_CD*0.45||d.hd>FAM_HD*0.5){ same=false; break; } } // every moment the same picture, in the same order
      if(same) dupOf.set(Math.max(A.i,B.i),Math.min(A.i,B.i)); } }
  let n=0; S.clips.forEach((c,i)=>{ const o=dupOf.get(i); if(o!=null){ if(!c._dupOf){ c._dupOf=clipKey(o); if(!c._dupUse){ c.off=true; c._dupOff=true; } n++; } } else if(c._dupOf){ c._dupOf=null; if(c._dupOff){ c.off=false; c._dupOff=false; } } });
  if(n){ crumb(`set aside ${n} duplicate clip${n===1?"":"s"}`); refreshExclusion(true); }
  return n; }
function duplicateClips(){ return S.clips.map((c,i)=>({c,i})).filter(x=>x.c._dupOf); }
function useDuplicates(){ S.clips.forEach(c=>{ if(c._dupOf){ c._dupUse=true; if(c._dupOff){ c.off=false; c._dupOff=false; } } }); status("Duplicates are back in the edit."); renderClips(); if(!S.running&&S.an) buildPlan(); renderCollSheet&&!$("collSheet").hidden&&renderCollSheet(); }
let _dupT=0; function checkDuplicatesSoon(){ clearTimeout(_dupT); _dupT=setTimeout(async()=>{ try{ const n=await findDuplicates(); const sk=S._dupSkipped||0; S._dupSkipped=0;
    if(n||sk) status([sk?(sk===1?"Skipped 1 duplicate file.":`Skipped ${sk} duplicate files.`):"",n?(n===1?"Set aside 1 duplicate clip.":`Set aside ${n} duplicate clips.`):""].filter(Boolean).join(" ")+" See them in Collections › Organise.");
    if(n){ renderClips(); if(!S.running&&S.an) buildPlan(); } if(typeof autoFileSoon==="function") autoFileSoon(); }catch(e){ crumb("duplicates check failed: "+(e&&e.message||e)); } },800); }

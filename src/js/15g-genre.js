/* ---------------- Genre: of the footage, and of the song ----------------
   Footage: every clip gets a genre (sci-fi, western, fantasy, action, horror, war, romance, drama, animation, nature,
   travel, sport, concert, party, family, street, cars, gaming), read by the picture-and-word model from all its moments;
   without the model, its category stands in. A collection's genre is its clips' most common one, and the phone folders
   are laid out Genre/Collection.
   Song: its genre comes from its tags (or you choose it under the preview). Each song genre suits some footage genres
   (EDM: party, sci-fi, street; country: western, travel, nature…), and casting leans towards collections of those. */
const GENRES=[
  ["scifi","Sci-fi",["a futuristic science fiction scene","a spaceship or a robot","a neon cyberpunk city"]],
  ["western","Western",["a western scene with cowboys","a desert ranch with horses and a saloon"]],
  ["fantasy","Fantasy",["a fantasy scene with magic","a medieval castle and knights"]],
  ["action","Action",["an action movie scene with an explosion","a car chase or a fight scene"]],
  ["horror","Horror",["a dark horror movie scene","a creepy abandoned place at night"]],
  ["war","War",["soldiers in a war scene","military tanks and helicopters"]],
  ["romance","Romance",["a romantic couple kissing","a romantic candlelit evening"]],
  ["drama","Drama",["a dramatic movie scene with actors talking","an emotional film scene"]],
  ["animation","Animation",["an animated cartoon","an anime scene"]],
  ["nature","Nature",["a nature documentary shot","wild animals in nature","a beautiful landscape"]],
  ["travel","Travel",["a travel video of a holiday destination","tourists sightseeing on holiday"]],
  ["sport","Sport",["a sports match","extreme sports"]],
  ["concert","Concert",["a live concert with a crowd","a band playing on stage"]],
  ["party","Party",["a party in a nightclub","people dancing at a party"]],
  ["family","Family & friends",["a family home video","friends hanging out together"]],
  ["urban","Street",["street life in a city","skateboarding and graffiti in the city"]],
  ["auto","Cars",["sports cars and driving","a car show"]],
  ["gaming","Gaming",["video game footage","someone playing a video game"]]];
const GENRE_IDS=GENRES.map(g=>g[0]), GENRE_NAME=Object.fromEntries(GENRES.map(g=>[g[0],g[1]]));
const CAT_GENRE={people:"family",crowd:"party",city:"urban",nature:"nature",water:"travel",sky:"travel",indoors:"family",vehicles:"auto",animals:"nature",food:"family",music:"concert",night:"party",sport:"sport",screens:"gaming"};
const GENRE_VER=1;
let _genVecs=null, _genLoading=null;
function genreVecsSaved(){ if(_genVecs) return true; try{ const v=JSON.parse(localStorage.getItem("beatsplicerGenreVecs")||"null"); if(v&&v.ver===GENRE_VER&&v.p){ _genVecs=v.p.map(unpackVec); return true; } }catch(e){} return false; }
async function genreVecs(){ if(genreVecsSaved()) return _genVecs; if(_genLoading) return _genLoading;
  _genLoading=(async()=>{ const v=await embedTexts(GENRES.flatMap(g=>g[2])); _genVecs=v; try{ localStorage.setItem("beatsplicerGenreVecs",JSON.stringify({ver:GENRE_VER,p:v.map(packVec)})); }catch(e){} return v; })();
  try{ return await _genLoading; } finally{ _genLoading=null; } }
/* a clip's genre from its own readings: each genre scores its best prompt, every moment votes */
function clipGenre(vs,cat){ const V=_genVecs; if(!V||!vs.length) return {g:CAT_GENRE[cat]||"family",gp:0};
  const tot=new Array(GENRES.length).fill(0); vs.forEach(v=>{ let k=0; const sc=GENRES.map(G=>{ let b=-1; G[2].forEach(()=>{ b=Math.max(b,dotV(V[k++],v)); }); return 100*b; }); softmax(sc).forEach((p,i)=>tot[i]+=p); });
  const p=tot.map(x=>x/vs.length);
  if(arguments[2]){ const tg=arguments[2]; GENRES.forEach((G,i)=>{ const w=[...new Set(capTags(G[2].join(" ")+" "+G[1]))].filter(x=>!["scene","someone","people","together"].includes(x)); const hit=w.filter(x=>tg.has(x)).length; if(hit) p[i]+=0.3*Math.min(1,hit/2); }); } /* words in the description: "concert", "spaceship", "cowboy"… */
  const i=p.indexOf(Math.max(...p)); return {g:GENRE_IDS[i],gp:+Math.min(1,p[i]).toFixed(2)}; }
function genreOfClip(c){ const r=typeof catOf==="function"?catOf(c):null; return r?(r.g||CAT_GENRE[r.c]||"family"):null; }
/* ---- the song ---- */
const SONG_GENRES=[["edm","Electronic / dance"],["rock","Rock / metal"],["pop","Pop"],["hiphop","Hip hop / rap"],["country","Country / folk"],["rnb","R&B / soul"],["cinematic","Cinematic / classical"],["jazz","Jazz / blues"],["latin","Latin / reggae"],["chill","Chill / ambient"]];
const SONG_GENRE_NAME=Object.fromEntries(SONG_GENRES);
const SONG_GENRE_RE=[["edm",/edm|electro|dance|house|techno|trance|dubstep|drum ?(&|and|n) ?bass|dnb|synthwave|synth|edm|hardstyle|club/i],["hiphop",/hip.?hop|rap|trap|grime|drill/i],["rock",/rock|metal|punk|grunge|alternative|indie|emo|hardcore/i],["country",/country|folk|americana|bluegrass|western/i],["rnb",/r&b|rnb|soul|funk|motown/i],["cinematic",/classical|orchestra|soundtrack|score|cinematic|epic|film/i],["jazz",/jazz|blues|swing/i],["latin",/latin|reggae|reggaeton|salsa|bachata|afro|dancehall/i],["chill",/chill|ambient|lo.?fi|downtempo|new age/i],["pop",/pop|k-pop|j-pop|top 40/i]];
/* the footage genres each song genre suits, strongest first */
const GENRE_SUITS={edm:["party","scifi","urban","concert","auto"],rock:["concert","action","urban","auto","war"],pop:["party","travel","family","romance","urban"],hiphop:["urban","auto","party","sport"],country:["western","travel","nature","family"],rnb:["romance","urban","party","drama"],cinematic:["fantasy","nature","drama","war","scifi","action"],jazz:["urban","romance","drama"],latin:["travel","party","family"],chill:["nature","travel","urban","animation"]};
function songGenre(){ const a=S.about&&S.about.genre; if(a) return {id:a,src:"you"}; const g=S.meta&&S.meta.genre; if(g){ for(const [k,re] of SONG_GENRE_RE) if(re.test(g)) return {id:k,src:"tags",raw:g}; } return null; }
/* how well a footage genre suits the song: 1 for its best match, less down the list, 0 when it doesn't */
function genreSuits(fg){ const sg=songGenre(); if(!sg||!fg) return 0; const L=GENRE_SUITS[sg.id]||[], i=L.indexOf(fg); return i<0?0:Math.max(0.35,1-i*0.18); }

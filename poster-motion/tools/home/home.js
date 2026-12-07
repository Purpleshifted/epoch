// HOME: no list of contents. What is further in opens from the place it belongs to: a line with an arrow lays a sheet
// of paper over the page (the text, the rules and their values, the literature); a node of the map unfolds what it is.
(function(){
"use strict";
// the eroded boundary between the paper and the ground, as on the poster, the deck and the gallery (the same cells and beat)
const edge=document.getElementById("edge");
if(edge){ const ex=edge.getContext("2d"), hash=(x,y)=>{let h=(x*374761393+y*668265263)|0;h=(h^(h>>13))*1274126177|0;return((h^(h>>16))>>>0)/4294967296;};
  const drawEdge=t=>{const w=edge.width=edge.clientWidth, c=8; ex.clearRect(0,0,w,40);
    for(let x=0;x<w/c;x++)for(let r=0;r<4;r++){const dn=[0.62,0.34,0.16,0.06][r]; if((hash(x*3+r,11)<dn)!==(hash(x*7+r,t)<0.05)){ex.fillStyle="#fff";ex.fillRect(x*c,r*c,c,c);}}};
  let tick=0; drawEdge(tick); setInterval(()=>drawEdge(++tick),500); addEventListener("resize",()=>drawEdge(tick)); }
// THE SHEET. The address says what is open (#text, #rules, #lit, or anything inside one of them: #trace, #n-malm2014),
// so Back closes it, and a link from outside can open it. From one document to another (a citation's ↓ to its entry)
// the head offers the way back, and the place one was reading is kept.
const html=document.documentElement, R=document.getElementById("reader"), rbd=R.querySelector(".rbd"), rwhere=R.querySelector(".rwhere"), rback=R.querySelector(".rback"), rprog=R.querySelector(".rprog");
const DOCS=Object.fromEntries([...R.querySelectorAll(".doc")].map(d=>[d.id.slice(4),d])), pos={};
const two=(k,e)=>`<span class="ko">${k}</span><span class="en">${e}</span>`, name=k=>two(DOCS[k].dataset.ko,DOCS[k].dataset.en);
let open=null, opener=null;
function target(id){ if(!id)return null; if(DOCS[id])return [id,null]; const el=document.getElementById(id), d=el&&el.closest(".doc"); return d?[d.id.slice(4),el]:null; }
function show(k,el,restore){ if(open&&open!==k) pos[open]=rbd.scrollTop;
  const first=!open, same=open===k; open=k; for(const x in DOCS) DOCS[x].classList.toggle("on",x===k);
  if(first){ opener=document.activeElement; html.classList.add("reading"); R.inert=false; R.setAttribute("aria-hidden","false"); figs.forEach(stop); }
  R.querySelectorAll(".entry.hit").forEach(x=>x.classList.remove("hit"));
  if(el){ const en=el.classList.contains("entry"), p=en&&el.previousElementSibling, at=p&&p.tagName==="H3"?p:el; if(en) el.classList.add("hit");   // (an entry is marked; a branch's first comes with its heading)
    rbd.scrollTop=0; rbd.scrollTop=Math.max(0,at.getBoundingClientRect().top-rbd.getBoundingClientRect().top-24); }
  else if(!same||!restore) rbd.scrollTop=restore?(pos[k]||0):0;
  const from=(history.state||{}).from; rback.hidden=!(from&&DOCS[from]&&from!==k); if(!rback.hidden) rback.innerHTML="← "+name(from);
  where(); if(first) R.querySelector(".rx").focus({preventScroll:true}); }
function hide(){ if(!open)return; pos[open]=rbd.scrollTop; open=null; html.classList.remove("reading"); R.inert=true; R.setAttribute("aria-hidden","true");
  if(opener&&opener.focus) opener.focus({preventScroll:true}); opener=null; later(); }
// the head: which document, which chapter one is in, and a hairline for how far
function where(){ if(!open)return; const d=DOCS[open], line=rbd.getBoundingClientRect().top+48; let h=null;
  for(const x of d.querySelectorAll(open==="lit"?"#entries h3, h2":"h2")){ if(x.getBoundingClientRect().top<line) h=x; else break; }
  const s=name(open)+(h?"<u>/</u>"+[...h.querySelectorAll(":scope > .ko, :scope > .en")].map(x=>x.outerHTML).join(""):""); if(rwhere.innerHTML!==s) rwhere.innerHTML=s;
  const max=rbd.scrollHeight-rbd.clientHeight; rprog.style.width=(max>0?Math.min(100,rbd.scrollTop/max*100):0).toFixed(2)+"%"; }
let wq=false; rbd.addEventListener("scroll",()=>{ if(wq)return; wq=true; requestAnimationFrame(()=>{wq=false; where();}); },{passive:true});
function sync(){ const t=target(decodeURIComponent(location.hash.slice(1))); if(t) show(t[0],t[1],true); else hide(); }
// (closing steps back out of every step the sheet took; opened straight from an address, there is no step to take back)
let closing=false; const bare=()=>{ history.replaceState(null,"",location.pathname+location.search); hide(); };
function close(){ const st=history.state; if(st&&st.reader&&st.depth>0){ closing=true; history.go(-st.depth); } else bare(); }
addEventListener("popstate",()=>{ if(closing){ closing=false; if(target(decodeURIComponent(location.hash.slice(1)))){ bare(); return; } } sync(); });
document.addEventListener("click",e=>{ if(e.target.closest(".rx, #scrim")){ close(); return; } if(e.target.closest(".rback")){ history.back(); return; }
  const a=e.target.closest('a[href^="#"]'); if(!a)return; const id=decodeURIComponent(a.getAttribute("href").slice(1)), t=target(id); if(!t)return; e.preventDefault();
  const st=history.state||{};
  if(open===t[0]) history.replaceState(st.reader?st:{reader:1,depth:0},"","#"+id);          // (a jump inside the document one is in: no new step)
  else history.pushState({reader:1,depth:open?(st.depth||0)+1:1,from:open},"","#"+id);
  show(t[0],t[1],false); });
addEventListener("keydown",e=>{ if(e.key==="Escape"&&open){ e.preventDefault(); close(); } });
// the motion graphic (the talk's diagram, the diagram only): it runs while it is on screen, and stops when it leaves or the sheet is over it.
// (the deck draws on a 1920 × 1080 stage; its iframe is 1280 × 720, scaled and shifted so that the window shows only what is drawn;
//  opened as a local file the deck cannot read its data — the browser refuses fetch() from file:// — so say it, not a black box)
const DECK="talk.html", LOCAL=location.protocol==="file:";
// (the window shows a part of the stage — data-crop: x, y, width, height on the 1920 × 1080 stage — scaled to its own width)
function fit(f){ const w=f.querySelector(".dfw"), [x,y,cw]=(f.dataset.crop||"0,118,1920,806").split(",").map(Number), k=1280/1920;
  f.querySelector("iframe").style.transform=`scale(${(w.clientWidth/(cw*k)).toFixed(4)}) translate(${(-x*k).toFixed(2)}px,${(-y*k).toFixed(2)}px)`; }
function play(f){ if(f.dataset.on)return; f.dataset.on="1"; fit(f);
  if(LOCAL){ const w=f.querySelector(".dfw"); if(!w.querySelector(".nofile")){ const n=document.createElement("p"); n.className="nofile"; n.innerHTML='<span class="ko">파일로 열면 이 그림은 재생되지 않습니다. 웹 주소(http)로 열어 주세요.</span><span class="en">This figure does not play from a local file. Open the page from a web address (http).</span>'; w.appendChild(n); } return; }
  f.querySelector("iframe").src=`${DECK}?step=${f.dataset.step}&embed=1&live=0`; }
function stop(f){ if(!f.dataset.on)return; delete f.dataset.on; f.querySelector("iframe").src="about:blank"; }
const figs=[...document.querySelectorAll(".deckfig")];
function watch(){ const vh=innerHeight; for(const f of figs){ const r=f.querySelector(".dfw").getBoundingClientRect(), vis=!open&&r.height>0&&r.top<vh*0.8&&r.bottom>vh*0.2; if(vis)play(f); else stop(f); if(f.dataset.on)fit(f); } }
let q=false; function later(){ if(q)return; q=true; requestAnimationFrame(()=>{q=false; watch();}); }
addEventListener("scroll",later,{passive:true}); addEventListener("resize",later);
// 구조: the work as a map of nodes. A node is chosen (pointer, or Tab and Enter) and what it is unfolds below the map: a
// line about it, then its values, one per beat; the nodes it is joined to stay, the others step back. The map itself
// holds names and joins only (values under a node ran into the joins).
// (values: the code's defaults, early December 2026 — the same as the attached rules table)
const NET={ n:[
 ["visitor",0,0.35,"관객","Visitor","약 3분의 삶을 한 번 산다. 걷고, 머물고, 응답한다. 화면에는 자기 둘레만 보인다.","Lives one life of about three minutes: walks, stays, answers. The screen shows only what is around.",[["삶 180초","LIFE 180 S"],["시야 24","SIGHT 24"],["응답 7초","ANSWER WITHIN 7 S"]]],
 ["bots",0,0.8,"봇","Bots","관객이 없을 때도 무리 지어 마을을 이루고 이 세계를 산다.","Live this world in herds and villages, also when no visitor is there.",[["무리 6 · 외톨이 2","6 HERDS · 2 LONERS"],["마을 5","5 VILLAGES"],["사람 1 = 봇 10","1 PERSON = 10 BOTS"]]],
 ["card",2,0.05,"표본 카드","Specimen card","삶이 끝나면 받는 기록 한 장. 개체 번호, 존속 시간, 세계선, 사인.","One sheet of record at the end of a life: number, span, worldline, cause of death.",[["50 × 90 mm","50 × 90 MM"]]],
 ["log",1,0.6,"사건 기록","Event log","누가, 언제, 어디에 있었는가. 작품이 저장하는 것은 이것뿐이고, 서버에 하나만 있다.","Who was where, and when. It is all the work stores, and there is one, on a server.",[["하나의 공유된 세계","ONE SHARED WORLD"],["위치 초당 8회","PLACES 8 TIMES A SECOND"]]],
 ["name",1,.2,"이름","Name","그 삶의 멜로디를 적은 기호. 관객도 봇도 하나씩 가진다. 가로 여덟 칸은 마디의 박, 세로 여덟 칸은 음 높이. 표본 카드에 남고, 곁에 있는 이들의 이름도 화면에 뜬다.","The notation of a life's melody; visitors and bots each have one. Eight steps across, eight pitches up. It stays on the specimen card, and the names of those nearby show on the screen.",[["8 × 8 칸","8 × 8 CELLS"]]],
 ["sound",3,.75,"개인 소리","Personal sound","헤드셋에서 듣는 음악. 내 멜로디가 앞에 선다. 걸으면 리듬, 머물면 화음, 길 위에선 심장박동 같은 저음, 건물 안에선 지은 이들의 조성, 풀밭에선 밝은 잡음.","The music in the headset, one's own melody in front: walking makes a rhythm, staying a harmony; a path lays a heartbeat under it, a building turns it to its builders' key, grass adds a bright hiss.",[["헤드셋","HEADSET"],["곁의 멜로디: 머리 둘레에","OTHERS' MELODIES: AROUND THE HEAD"]]],
 ["gsound",4,.9,"전체 소리","Global sound","벽 스피커의 저역. 최근 10분 동안 있었던 모두의 멜로디가 두 옥타브 아래에서 한 덩어리가 된다. 사람이 많을수록 바닥이 두꺼워지고, 걷는 이가 많을수록 열린다.","The wall's low end, from the speakers: everyone of the last ten minutes, their melodies two octaves down, as one mass. More people thicken its floor; more walking opens it.",[["창 600초","WINDOW 600 S"],["두 옥타브 아래","TWO OCTAVES DOWN"]]],
 ["beam",2,0.0,"빛기둥","Light column","살아 있는 관객마다 벽에 하나씩 서고, 미래의 땅까지 이어진다.","One stands on the wall for every visitor alive, and reaches the future's ground.",[["30초 유지","HELD 30 S"]]],
 ["build",2,0.3,"건물","Buildings","서로 다른 여럿이 가까이 함께 머문 곳에 오른다.","Rise where several different people stay close together.",[["4명 이상","4 OR MORE"],["반경 2.75","RADIUS 2.75"],["60초 안","WITHIN 60 S"]]],
 ["path",2,0.55,"길","Paths","여럿이 거듭 지난 곳에 난다.","Form where several keep passing.",[["보행자 4명 이상","4 WALKERS OR MORE"]]],
 ["veg",2,0.85,"식생","Vegetation","사람과 반대로 움직인다. 발길이 끊긴 곳으로 돌아온다.","Moves against people: it returns where the steps stop.",[]],
 ["fossil",3,0.1,"화석","Fossils","지어진 것은 저마다 시간을 세며 깎이고, 한 덩어리로 엉기고, 화석이 되었다가 사라진다.","What was built counts its own time: it erodes, fuses into one mass, becomes a fossil and leaves.",[["12초 뒤 깎임","ERODES AFTER 12 S"],["화석 2.5분","FOSSIL 2.5 MIN"],["삭기 5.5분","DECAY 5.5 MIN"],["사라짐 8.5분","GONE 8.5 MIN"]]],
 ["pipe",3,0.45,"배관","Pipes","건물과 길이 땅을 덮으면, 빗물은 배관을 따라 열린 땅으로 간다.","Where buildings and paths seal the ground, rain runs through pipes to open ground.",[["덮인 땅 → 열린 땅","SEALED → OPEN GROUND"]]],
 ["wall",4,0.55,"벽","The wall","시공간의 기둥. 아래가 과거, 맨 위가 현재다.","A column of spacetime: the past below, the present at the top.",[["한 단 20초","A SLOT 20 S"]]],
 ["future",5,0.15,"미래층","The future layer","인류가 사라진 뒤 남아서 발견되는 땅. 발굴자들이 그 위를 걷는다.","The ground found after humanity has gone. Excavators walk it.",[["발굴자 6명","6 EXCAVATORS"],["가까움 10 · 발견 4","NEAR 10 · FOUND 4"]]] ],
 l:[["visitor","log"],["bots","log"],["log","build"],["log","path"],["log","veg"],["build","pipe"],["path","pipe"],["build","fossil"],["fossil","wall"],["path","wall"],["pipe","wall"],["veg","wall"],["wall","future"],["visitor","beam"],["beam","future"],
   ["visitor","name"],["bots","name"],["name","card"],["name","sound"],["name","gsound"],["log","sound"],["path","sound"],["build","sound"],["veg","sound"],["log","gsound"],["build","gsound"],["gsound","wall"]] };
const netEl=document.getElementById("net");
// The map places itself (2026-12-07, the artist: "맵 동적으로 리포지셔닝되게"): the work flows one way — from the visitor to
// the future's ground, across on a screen, down on a phone — each node held to its step of that flow; along the other
// way the joins pull, the names push each other apart, and nothing leaves the frame. Choosing a node draws what it is
// joined to in around it, and the map moves there; choosing it again lets them go.
if(netEl){ const lb=document.getElementById("listenbox"), ts=(k,e)=>`<tspan class="ko">${k}</tspan><tspan class="en">${e}</tspan>`; let mode=null, cur=null, tm=null;
  const P=Object.fromEntries(NET.n.map(n=>[n[0],n])), RK=Math.max(...NET.n.map(n=>n[1]));
  let W=0,H=0,S={},G={},Ls=[];
  // (the sound's situations stand under the map)
  function listen(on){ if(!lb)return; if(!on&&lb.classList.contains("on")){ const s=document.getElementById("listen-stop"); if(s) s.click(); } lb.classList.toggle("on",on); }
  const ph=()=>mode==="phone";
  // a node's box: its dot and its name, with a margin
  const box=n=>({l:n.x-10,r:n.x+22+n.w,t:n.y-15,b:n.y+15});
  function measure(){ for(const id in G){ const t=G[id].querySelector("text:not(.h)"); let w=0; try{ w=t.getBBox().width; }catch(e){} S[id].w=w||70; G[id].querySelector(".hit").setAttribute("width",S[id].w+32); } }
  function tick(){ const ids=Object.keys(S), L=ph()?Math.min(100,W*0.28):Math.min(160,W*0.15), flow=ph()?"y":"x", cross=ph()?"x":"y";
    const fpad=ph()?24:20, fspan=(ph()?H:W)-fpad*2-(ph()?0:140);
    for(const [u,v] of Ls){ const A=S[u],B=S[v], dx=B.x-A.x, dy=B.y-A.y, d=Math.hypot(dx,dy)||1, k=0.012*(d-L)/d; A.vx+=dx*k; A.vy+=dy*k; B.vx-=dx*k; B.vy-=dy*k; }
    for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){ const A=S[ids[i]],B=S[ids[j]], p=box(A), q=box(B), ox=Math.min(p.r,q.r)-Math.max(p.l,q.l), oy=Math.min(p.b,q.b)-Math.max(p.t,q.t);
      if(ox>0&&oy>0){ if(oy<ox){ const s=(A.y<B.y?-1:1)*oy*0.5; A.vy+=s; B.vy-=s; } else { const s=(A.x<B.x?-1:1)*ox*0.5; A.vx+=s; B.vx-=s; } }
      else { const dx=B.x-A.x, dy=B.y-A.y, d2=dx*dx+dy*dy+1, f=Math.min(2,(ph()?1700:7000)/d2); A.vx-=dx*f*0.02; A.vy-=dy*f*0.02; B.vx+=dx*f*0.02; B.vy+=dy*f*0.02; } }
    for(const id of ids){ const n=S[id], target=fpad+n.rank/RK*fspan; n["v"+flow]+=(target-n[flow])*0.02; n["v"+cross]+=(((ph()?W*0.42:H*0.5))-n[cross])*(ph()?0.004:0.0015);
      n.vx*=0.5; n.vy*=0.5; n.x+=n.vx; n.y+=n.vy; n.x=Math.max(10,Math.min(W-n.w-26,n.x)); n.y=Math.max(18,Math.min(H-18,n.y)); } }
  function draw(){ for(const id in S) G[id].setAttribute("transform",`translate(${S[id].x.toFixed(1)},${S[id].y.toFixed(1)})`);
    netEl.querySelectorAll("line").forEach(l=>{ const A=S[l.dataset.a],B=S[l.dataset.b]; l.setAttribute("x1",A.x.toFixed(1)); l.setAttribute("y1",A.y.toFixed(1)); l.setAttribute("x2",B.x.toFixed(1)); l.setAttribute("y2",B.y.toFixed(1)); }); }
  function settle(n){ for(let i=0;i<n;i++) tick(); draw(); }
  function build(){ const m=innerWidth<760?"phone":"map", w=netEl.clientWidth; if(m===mode&&Math.abs(w-W)<40)return; mode=m; W=w; cur=null; clearInterval(tm); if(lb){ listen(false); netEl.after(lb); }
    H=ph()?Math.max(520,NET.n.length*40):Math.round(Math.max(380,Math.min(540,innerHeight-330,W*0.5)));
    netEl.className="net"+(ph()?" ph":"");
    netEl.innerHTML=`<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="group" aria-label="The work's system">`+NET.l.map(([a,b])=>`<line data-a="${a}" data-b="${b}"/>`).join("")
      +NET.n.map(n=>`<g class="n" data-id="${n[0]}" tabindex="0" role="button"><rect class="hit" x="-12" y="-16" width="150" height="32"/><rect class="dot" x="-4" y="-4" width="8" height="8"/><text class="h" x="16" y="4.5" aria-hidden="true">${ts(n[3],n[4])}</text><text x="16" y="4.5">${ts(n[3],n[4])}</text></g>`).join("")+`</svg><p class="netd" aria-live="polite"></p>`;
    G=Object.fromEntries([...netEl.querySelectorAll("g.n")].map(g=>[g.dataset.id,g])); Ls=NET.l;
    S={}; for(const n of NET.n){ const f=(ph()?24:20)+n[1]/RK*((ph()?H:W)-(ph()?48:180)), c=20+n[2]*((ph()?W*0.55:H-40)); S[n[0]]=ph()?{x:c,y:f,vx:0,vy:0,rank:n[1],w:70}:{x:f,y:c,vx:0,vy:0,rank:n[1],w:70}; }
    measure(); settle(700); }
  function pick(id){
    clearInterval(tm); cur=cur===id?null:id; const nb=new Set(); netEl.classList.toggle("sel",!!cur);
    netEl.querySelectorAll("line").forEach(l=>{ const on=!!cur&&(l.dataset.a===cur||l.dataset.b===cur); l.classList.toggle("on",on); if(on){ nb.add(l.dataset.a); nb.add(l.dataset.b); } });
    netEl.querySelectorAll("g.n").forEach(g=>{ g.classList.toggle("on",g.dataset.id===cur); g.classList.toggle("nb",nb.has(g.dataset.id)&&g.dataset.id!==cur); });
    const d=netEl.querySelector(".netd"); d.innerHTML=cur?two(P[cur][5],P[cur][6])+`<span class="vals">${P[cur][7].map(s=>`<i class="sp">${two(s[0],s[1])}</i>`).join("")}</span>`:""; listen(cur==="sound");
    if(cur){ const sp=[...d.querySelectorAll(".sp")]; let i=0; tm=setInterval(()=>{ if(i>=sp.length){ clearInterval(tm); return; } sp[i++].style.visibility="visible"; },130); } }
  netEl.addEventListener("click",e=>{ if(e.target.closest(".listenbox"))return; const t=e.target.closest("g.n"); if(t) pick(t.dataset.id); });
  netEl.addEventListener("keydown",e=>{ if(e.key!=="Enter"&&e.key!==" ")return; const t=e.target.closest("g.n"); if(t){ e.preventDefault(); pick(t.dataset.id); } });
  // a situation that is playing stops when its own row is pressed again
  if(lb) lb.addEventListener("click",e=>{ const c=e.target.closest(".lcard"); if(c&&c.classList.contains("on")){ e.stopPropagation(); e.preventDefault(); document.getElementById("listen-stop").click(); } },true);
  build(); addEventListener("resize",build);
  // (the names change length with the language: measure again, and let the map find its places)
  document.querySelectorAll("header.top .lang button").forEach(b=>b.addEventListener("click",()=>setTimeout(()=>{ measure(); settle(400); },0)));
  // the map says how it is used by being used once: when it first comes on screen the visitor's node is chosen
  if("IntersectionObserver" in window){ const io=new IntersectionObserver(es=>{ if(!es.some(x=>x.isIntersecting))return; io.disconnect(); if(!cur) pick("visitor"); },{threshold:.4}); io.observe(netEl); } }
// SCREENS: the scroll settles on each part (CSS scroll snap: touch, a trackpad, the keys). A mouse wheel turns in notches
// too small to leave a part — the page would spring back — so a notch goes one part on. Inside a part taller than the
// screen (the map with the sound's rows open) the wheel scrolls it as usual, up to its edge.
const parts=[...document.querySelectorAll("header.top, .sec")]; let busyTo=0;
addEventListener("wheel",e=>{ if(open||e.ctrlKey||e.metaKey||innerWidth<=900||Math.abs(e.deltaY)<=Math.abs(e.deltaX))return; const wd=e.wheelDeltaY||0;
  if(!(e.deltaMode===1||(wd!==0&&Math.abs(wd)%120===0&&Math.abs(Math.abs(e.deltaY)*3-Math.abs(wd))>1)))return;   // (a trackpad's wheelDelta is exactly three times its delta)
  const dir=Math.sign(e.deltaY), vh=innerHeight, y=scrollY, cur=parts.find(p=>{ const r=p.getBoundingClientRect(); return r.top<=1&&r.bottom>=vh-1; });
  if(cur){ const r=cur.getBoundingClientRect(); if(dir>0?r.bottom>vh+2:r.top<-2)return; }
  e.preventDefault(); const now=performance.now(); if(now<busyTo)return; busyTo=now+520;
  const end=document.documentElement.scrollHeight-vh, stops=[...new Set(parts.map(p=>Math.min(end,Math.round(p.getBoundingClientRect().top+y))).concat(end))].sort((m,n)=>m-n);
  const to=dir>0?stops.find(s=>s>y+2):stops.reverse().find(s=>s<y-2); if(to==null)return;
  scrollTo({top:to,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"}); },{passive:false});
later();
if(location.hash.length>1) sync();   // (after everything above exists)
})();

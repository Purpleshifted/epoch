// HOME: one interaction — a row is chosen (pointer, or ↑ ↓ and Enter) and opens where it stands. Esc closes it.
(function(){
"use strict";
// the eroded boundary between the paper and the ground, as on the poster, the deck and the gallery (the same cells and beat)
const edge=document.getElementById("edge");
if(edge){ const ex=edge.getContext("2d"), hash=(x,y)=>{let h=(x*374761393+y*668265263)|0;h=(h^(h>>13))*1274126177|0;return((h^(h>>16))>>>0)/4294967296;};
  const drawEdge=t=>{const w=edge.width=edge.clientWidth, c=8; ex.clearRect(0,0,w,40);
    for(let x=0;x<w/c;x++)for(let r=0;r<4;r++){const dn=[0.62,0.34,0.16,0.06][r]; if((hash(x*3+r,11)<dn)!==(hash(x*7+r,t)<0.05)){ex.fillStyle="#fff";ex.fillRect(x*c,r*c,c,c);}}};
  let tick=0; drawEdge(tick); setInterval(()=>drawEdge(++tick),500); addEventListener("resize",()=>drawEdge(tick)); }
// the literature's branches become rows of the same kind (their number: how many works)
const E=document.getElementById("entries");
if(E){ let cur=null;
  for(const k of [...E.children]){
    if(k.tagName==="H3"){ cur=document.createElement("section"); cur.className="row sub"; cur.id=k.id; k.removeAttribute("id");
      const b=document.createElement("button"); b.type="button"; b.className="rh"; b.setAttribute("aria-expanded","false"); b.innerHTML=`<i></i><span class="rt">${k.innerHTML}</span><b class="pm" aria-hidden="true"></b>`;
      const body=document.createElement("div"); body.className="rb"; cur.append(b,body); E.insertBefore(cur,k); k.remove(); }
    else if(cur) cur.lastElementChild.appendChild(k);
  }
  E.querySelectorAll(".row.sub").forEach(r=>{ r.querySelector(".rh i").textContent=String(r.querySelectorAll(".entry").length).padStart(2,"0"); });
}
const tops=[...document.querySelectorAll("main > .row")], allBtn=document.getElementById("allrows");
function setOpen(r,on){ if(r.classList.contains("open")===on)return; r.classList.toggle("open",on); r.querySelector(":scope > .rh").setAttribute("aria-expanded",String(on));
  if(!on) r.querySelectorAll(".deckfig").forEach(stop); later();
  if(allBtn){ allBtn.setAttribute("aria-pressed",String(tops.every(x=>x.classList.contains("open")))); label(); } }
function label(){ if(!allBtn)return; const all=allBtn.getAttribute("aria-pressed")==="true"; allBtn.innerHTML=all?'<span class="ko">모두 접기</span><span class="en">CLOSE ALL</span>':'<span class="ko">모두 펼치기</span><span class="en">OPEN ALL</span>'; }
document.addEventListener("click",e=>{ const h=e.target.closest(".rh"); if(h){ const r=h.parentElement, on=!r.classList.contains("open"); setOpen(r,on);
    if(on&&r.parentElement.tagName==="MAIN"){ const y=r.getBoundingClientRect().top; if(y<0||y>innerHeight*0.6) r.scrollIntoView({block:"start"}); } return; }
  const a=e.target.closest('a[href^="#"]'); if(a){ const id=decodeURIComponent(a.getAttribute("href").slice(1)); if(id&&document.getElementById(id)){ e.preventDefault(); history.replaceState(null,"","#"+id); reveal(id); } } });
// OPEN ALL opens every row, the rows inside rows too (to read straight through, or to print)
if(allBtn) allBtn.addEventListener("click",()=>{ const on=allBtn.getAttribute("aria-pressed")!=="true"; document.querySelectorAll(".row").forEach(r=>setOpen(r,on)); });
// ↑ ↓ walk the rows that can be seen, Enter opens (a button's own), Esc closes the row one is in
const heads=()=>[...document.querySelectorAll(".rh")].filter(h=>h.offsetParent!==null&&getComputedStyle(h).visibility!=="hidden");
addEventListener("keydown",e=>{ if(e.metaKey||e.ctrlKey||e.altKey)return; const t=e.target; if(t&&/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))return;
  if(e.key==="ArrowDown"||e.key==="ArrowUp"){ const hs=heads(); if(!hs.length)return; let i=hs.indexOf(document.activeElement);
    if(i<0){ if(e.key==="ArrowUp")return; i=-1; } const n=Math.max(0,Math.min(hs.length-1,i+(e.key==="ArrowDown"?1:-1))); if(n===i)return; e.preventDefault(); hs[n].focus(); hs[n].scrollIntoView({block:"nearest"}); }
  else if(e.key==="Escape"){ const r=(document.activeElement&&document.activeElement.closest(".row.open"))||[...document.querySelectorAll("main > .row.open")].find(x=>{const b=x.getBoundingClientRect();return b.top<innerHeight*0.5&&b.bottom>0;}); if(r){ setOpen(r,false); r.querySelector(":scope > .rh").focus(); r.scrollIntoView({block:"nearest"}); } } });
// a link to something inside a closed row opens the rows around it (the talk's and the mind map's links: #n-…, #b-…)
function reveal(id){ const el=document.getElementById(id); if(!el)return; const chain=[]; let p=el.closest(".row"); while(p){ chain.unshift(p); p=p.parentElement.closest(".row"); }
  chain.forEach(r=>setOpen(r,true)); requestAnimationFrame(()=>el.scrollIntoView({block:"start"})); }
addEventListener("hashchange",()=>reveal(decodeURIComponent(location.hash.slice(1))));
// the motion graphic (the talk's diagram, the diagram only): it runs while it is on screen in an open row, and stops when it leaves.
// (the deck draws on a 1920 × 1080 stage; its iframe is 1280 × 720, scaled to the band and lifted so that the diagram — y 118–924 — fills it;
//  opened as a local file the deck cannot read its data — the browser refuses fetch() from file:// — so say it, not a black box)
const DECK="index.html", LOCAL=location.protocol==="file:";
function shownIn(el){ let p=el.closest(".row"); while(p){ if(!p.classList.contains("open"))return false; p=p.parentElement.closest(".row"); } return true; }
function fit(f){ const w=f.querySelector(".dfw"); f.querySelector("iframe").style.transform=`scale(${(w.clientWidth/1280).toFixed(4)}) translateY(${(-118*720/1080).toFixed(2)}px)`; }
function play(f){ if(f.dataset.on)return; f.dataset.on="1"; fit(f);
  if(LOCAL){ const w=f.querySelector(".dfw"); if(!w.querySelector(".nofile")){ const n=document.createElement("p"); n.className="nofile"; n.innerHTML='<span class="ko">파일로 열면 이 그림은 재생되지 않습니다. 웹 주소(http)로 열어 주세요.</span><span class="en">This figure does not play from a local file. Open the page from a web address (http).</span>'; w.appendChild(n); } return; }
  f.querySelector("iframe").src=`${DECK}?step=${f.dataset.step}&embed=1&live=0`; }
function stop(f){ if(!f.dataset.on)return; delete f.dataset.on; f.querySelector("iframe").src="about:blank"; }
const figs=[...document.querySelectorAll(".deckfig")];
function watch(){ const vh=innerHeight; for(const f of figs){ const r=f.querySelector(".dfw").getBoundingClientRect(), vis=shownIn(f)&&r.height>0&&r.top<vh*0.8&&r.bottom>vh*0.2; if(vis)play(f); else stop(f); if(f.dataset.on)fit(f); } }
let q=false; function later(){ if(q)return; q=true; requestAnimationFrame(()=>{q=false; watch();}); }
addEventListener("scroll",later,{passive:true}); addEventListener("resize",later);
// 구조: the work as a map of nodes. A node is chosen (pointer, or Tab and Enter) and what it is unfolds: its values under
// it, one per beat, and a line about it below the map; the nodes it is joined to stay, the others step back.
// (values: the code's defaults, early December 2026 — the same as the attached rules table)
const NET={ n:[
 ["visitor",70,240,"관객","Visitor","약 3분의 삶을 한 번 산다. 걷고, 머물고, 응답한다. 화면에는 자기 둘레만 보인다.","Lives one life of about three minutes: walks, stays, answers. The screen shows only what is around.",[["삶 180초","LIFE 180 S"],["시야 24","SIGHT 24"],["응답 7초","ANSWER WITHIN 7 S"]]],
 ["bots",70,400,"봇","Bots","관객이 없을 때도 무리 지어 마을을 이루고 이 세계를 산다.","Live this world in herds and villages, also when no visitor is there.",[["무리 6 · 외톨이 2","6 HERDS · 2 LONERS"],["마을 5","5 VILLAGES"],["사람 1 = 봇 10","1 PERSON = 10 BOTS"]]],
 ["card",250,110,"표본 카드","Specimen card","삶이 끝나면 받는 기록 한 장. 개체 번호, 존속 시간, 세계선, 사인.","One sheet of record at the end of a life: number, span, worldline, cause of death.",[["50 × 90 mm","50 × 90 MM"]]],
 ["log",290,300,"사건 기록","Event log","누가, 언제, 어디에 있었는가. 작품이 저장하는 것은 이것뿐이고, 서버에 하나만 있다.","Who was where, and when. It is all the work stores, and there is one, on a server.",[["하나의 공유된 세계","ONE SHARED WORLD"],["위치 초당 8회","PLACES 8 TIMES A SECOND"]]],
 ["sound",280,440,"이름과 소리","Name and sound","이름은 그 삶의 멜로디다. 묻고 답하면 두 멜로디가 얽힌다. 소리는 브라우저가 만든다.","A name is the melody of a life. A question answered weaves two melodies. The browser makes the sound.",[["여덟 박의 멜로디","A MELODY OF EIGHT STEPS"]]],
 ["beam",470,70,"빛기둥","Light column","살아 있는 관객마다 벽에 하나씩 서고, 미래의 땅까지 이어진다.","One stands on the wall for every visitor alive, and reaches the future's ground.",[["30초 유지","HELD 30 S"]]],
 ["build",500,200,"건물","Buildings","서로 다른 여럿이 가까이 함께 머문 곳에 오른다.","Rise where several different people stay close together.",[["4명 이상","4 OR MORE"],["반경 2.75","RADIUS 2.75"],["60초 안","WITHIN 60 S"]]],
 ["path",500,300,"길","Paths","여럿이 거듭 지난 곳에 난다.","Form where several keep passing.",[["보행자 4명 이상","4 WALKERS OR MORE"]]],
 ["veg",500,400,"식생","Vegetation","사람과 반대로 움직인다. 발길이 끊긴 곳으로 돌아온다.","Moves against people: it returns where the steps stop.",[]],
 ["fossil",690,130,"화석","Fossils","지어진 것은 저마다 시간을 세며 깎이고, 한 덩어리로 엉기고, 화석이 되었다가 사라진다.","What was built counts its own time: it erodes, fuses into one mass, becomes a fossil and leaves.",[["12초 뒤 깎임","ERODES AFTER 12 S"],["화석 2.5분","FOSSIL 2.5 MIN"],["삭기 5.5분","DECAY 5.5 MIN"],["사라짐 8.5분","GONE 8.5 MIN"]]],
 ["pipe",690,260,"배관","Pipes","건물과 길이 땅을 덮으면, 빗물은 배관을 따라 열린 땅으로 간다.","Where buildings and paths seal the ground, rain runs through pipes to open ground.",[["덮인 땅 → 열린 땅","SEALED → OPEN GROUND"]]],
 ["wall",850,300,"벽","The wall","시공간의 기둥. 아래가 과거, 맨 위가 현재다.","A column of spacetime: the past below, the present at the top.",[["한 단 20초","A SLOT 20 S"]]],
 ["future",850,90,"미래층","The future layer","인류가 사라진 뒤 남아서 발견되는 땅. 발굴자들이 그 위를 걷는다.","The ground found after humanity has gone. Excavators walk it.",[["발굴자 6명","6 EXCAVATORS"],["가까움 10 · 발견 4","NEAR 10 · FOUND 4"]]] ],
 l:[["visitor","log"],["bots","log"],["log","build"],["log","path"],["log","veg"],["build","pipe"],["path","pipe"],["build","fossil"],["fossil","wall"],["path","wall"],["pipe","wall"],["veg","wall"],["wall","future"],["visitor","beam"],["beam","future"],["visitor","sound"],["log","sound"],["visitor","card"]] };
const netEl=document.getElementById("net");
if(netEl){ const two=(k,e)=>`<span class="ko">${k}</span><span class="en">${e}</span>`, ts=(k,e)=>`<tspan class="ko">${k}</tspan><tspan class="en">${e}</tspan>`; let mode=null, cur=null, tm=null;
  const P=Object.fromEntries(NET.n.map(n=>[n[0],n]));
  function build(){ const m=innerWidth<760?"list":"map"; if(m===mode)return; mode=m; cur=null; clearInterval(tm);
    if(m==="list"){ netEl.className="net"; netEl.innerHTML='<ul class="netlist">'+NET.n.map(n=>`<li data-id="${n[0]}"><button type="button">${two(n[3],n[4])}</button><div class="more">${two(n[5],n[6])}${n[7].map(s=>`<i>${two(s[0],s[1])}</i>`).join("")}</div></li>`).join("")+"</ul>"; return; }
    netEl.innerHTML=`<svg viewBox="0 0 1000 500" role="group" aria-label="The work's system">`+NET.l.map(([a,b])=>`<line data-a="${a}" data-b="${b}" x1="${P[a][1]}" y1="${P[a][2]}" x2="${P[b][1]}" y2="${P[b][2]}"/>`).join("")
      +NET.n.map(n=>`<g class="n" data-id="${n[0]}" tabindex="0" role="button" transform="translate(${n[1]},${n[2]})"><rect class="hit" x="-12" y="-16" width="170" height="32"/><rect class="dot" x="-4" y="-4" width="8" height="8"/><text x="16" y="5">${ts(n[3],n[4])}</text>`
        +n[7].map((s,i)=>`<text class="sp" x="16" y="${27+i*17}">${ts(s[0],s[1])}</text>`).join("")+"</g>").join("")+`</svg><p class="netd" aria-live="polite"></p>`; }
  function pick(id){ if(mode==="list"){ netEl.querySelectorAll("li").forEach(li=>li.classList.toggle("on",li.dataset.id===id&&!li.classList.contains("on"))); return; }
    clearInterval(tm); cur=cur===id?null:id; const nb=new Set(); netEl.classList.toggle("sel",!!cur);
    netEl.querySelectorAll("line").forEach(l=>{ const on=!!cur&&(l.dataset.a===cur||l.dataset.b===cur); l.classList.toggle("on",on); if(on){ nb.add(l.dataset.a); nb.add(l.dataset.b); } });
    netEl.querySelectorAll("g.n").forEach(g=>{ g.classList.toggle("on",g.dataset.id===cur); g.classList.toggle("nb",nb.has(g.dataset.id)&&g.dataset.id!==cur); g.querySelectorAll(".sp").forEach(s=>{s.style.visibility="hidden";}); });
    const d=netEl.querySelector(".netd"); d.innerHTML=cur?two(P[cur][5],P[cur][6]):"";
    if(cur){ const sp=[...netEl.querySelector(`g.n[data-id="${cur}"]`).querySelectorAll(".sp")]; let i=0; tm=setInterval(()=>{ if(i>=sp.length){ clearInterval(tm); return; } sp[i++].style.visibility="visible"; },130); } }
  netEl.addEventListener("click",e=>{ const t=e.target.closest("g.n, .netlist li"); if(t) pick(t.dataset.id); });
  netEl.addEventListener("keydown",e=>{ if(e.key!=="Enter"&&e.key!==" ")return; const t=e.target.closest("g.n"); if(t){ e.preventDefault(); pick(t.dataset.id); } });
  build(); addEventListener("resize",build); }
label(); later();
if(location.hash.length>1) reveal(decodeURIComponent(location.hash.slice(1)));   // (after everything above exists)
})();

// HOME: one interaction — a row is chosen (pointer, or ↑ ↓ and Enter) and opens where it stands. Esc closes it.
(function(){
"use strict";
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
// the eroded boundary between the paper and the ground, as on the poster, the deck and the gallery (the same cells and beat)
const edge=document.getElementById("edge");
if(edge){ const ex=edge.getContext("2d"), hash=(x,y)=>{let h=(x*374761393+y*668265263)|0;h=(h^(h>>13))*1274126177|0;return((h^(h>>16))>>>0)/4294967296;};
  const drawEdge=t=>{const w=edge.width=edge.clientWidth, c=8; ex.clearRect(0,0,w,40);
    for(let x=0;x<w/c;x++)for(let r=0;r<4;r++){const dn=[0.62,0.34,0.16,0.06][r]; if((hash(x*3+r,11)<dn)!==(hash(x*7+r,t)<0.05)){ex.fillStyle="#fff";ex.fillRect(x*c,r*c,c,c);}}};
  let tick=0; drawEdge(tick); setInterval(()=>drawEdge(++tick),500); addEventListener("resize",()=>drawEdge(tick)); }
const tops=[...document.querySelectorAll("main > .row")], allBtn=document.getElementById("allrows");
function setOpen(r,on){ if(r.classList.contains("open")===on)return; r.classList.toggle("open",on); r.querySelector(":scope > .rh").setAttribute("aria-expanded",String(on));
  if(!on) r.querySelectorAll(".deckfig").forEach(stop); requestAnimationFrame(()=>later());
  if(allBtn) allBtn.setAttribute("aria-pressed",String(tops.every(x=>x.classList.contains("open")))); label(); }
function label(){ if(!allBtn)return; const all=allBtn.getAttribute("aria-pressed")==="true"; allBtn.innerHTML=all?'<span class="ko">모두 접기</span><span class="en">CLOSE ALL</span>':'<span class="ko">모두 펼치기</span><span class="en">OPEN ALL</span>'; }
document.addEventListener("click",e=>{ const h=e.target.closest(".rh"); if(h){ const r=h.parentElement, on=!r.classList.contains("open"); setOpen(r,on);
    if(on&&r.parentElement.tagName==="MAIN"){ const y=r.getBoundingClientRect().top; if(y<0||y>innerHeight*0.6) r.scrollIntoView({block:"start"}); } return; }
  const rp=e.target.closest(".replay"); if(rp){ const f=rp.closest(".deckfig"); stop(f); play(f); return; }
  const a=e.target.closest('a[href^="#"]'); if(a){ const id=decodeURIComponent(a.getAttribute("href").slice(1)); if(id&&document.getElementById(id)){ e.preventDefault(); history.replaceState(null,"","#"+id); reveal(id); } } });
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
if(location.hash.length>1) reveal(decodeURIComponent(location.hash.slice(1)));
// the talk's screens: one plays while it is on screen in an open row, and stops when it leaves
const DECK="index.html";
// (the deck draws on a 1920 × 1080 stage; its iframe is 1280 × 720, scaled to the band and lifted so that the diagram — y 118–924 — fills it)
function fit(f){ const w=f.querySelector(".dfw"); f.querySelector("iframe").style.transform=`scale(${(w.clientWidth/1280).toFixed(4)}) translateY(${(-118*720/1080).toFixed(2)}px)`; }
// (opened as a local file the deck cannot read its data — the browser refuses fetch() from file:// — so say it, not a black box)
const LOCAL=location.protocol==="file:";
function play(f){ if(f.dataset.on)return; f.dataset.on="1"; fit(f);
  if(LOCAL){ const w=f.querySelector(".dfw"); if(!w.querySelector(".nofile")){ const n=document.createElement("p"); n.className="nofile"; n.innerHTML='<span class="ko">파일로 열면 이 그림은 재생되지 않습니다. 웹 주소(http)로 열어 주세요.</span><span class="en">This figure does not play from a local file. Open the page from a web address (http).</span>'; w.appendChild(n); } return; } f.querySelector("iframe").src=`${DECK}?step=${f.dataset.step}&embed=1&live=0`; }
function stop(f){ if(!f.dataset.on)return; delete f.dataset.on; f.querySelector("iframe").src="about:blank"; }
const figs=[...document.querySelectorAll(".deckfig")];
function watch(){ const vh=innerHeight; for(const f of figs){ const r=f.querySelector(".dfw").getBoundingClientRect(); const shown=f.closest(".rb")&&![...parents(f)].some(x=>!x.classList.contains("open"));
    const vis=shown&&r.height>0&&r.top<vh*0.75&&r.bottom>vh*0.25; if(vis)play(f); else stop(f); if(f.dataset.on)fit(f); } }
function* parents(f){ let p=f.closest(".row"); while(p){ yield p; p=p.parentElement.closest(".row"); } }
// 질문's graphics, as elements of the page. They arrive in steps on a beat (no fades), and start again when they come back.
const BEAT=190;
// (the strata column beside the text: it stacks from the bottom; the 1952 line is drawn once the text reaches Crawford
//  Lake, and is marked rejected once it reaches the vote)
const S=document.getElementById("g-strata"), Sb=S?[...S.querySelectorAll(".col i")]:[], Sm=["crawford","vote"].map(id=>document.getElementById(id)); let sN=0, sT=null;
function strata(){ if(!S)return; const r=S.getBoundingClientRect(), vis=shownIn(S)&&r.bottom>0&&r.top<innerHeight;
  if(!vis){ clearInterval(sT); sT=null; sN=0; Sb.forEach(b=>b.classList.remove("on")); S.classList.remove("full","s2","s3"); return; }
  if(!sT&&sN<Sb.length) sT=setInterval(()=>{ Sb[sN++].classList.add("on"); if(sN>=Sb.length){ clearInterval(sT); sT=null; S.classList.add("full"); } },BEAT);
  const y=innerHeight*0.62; S.classList.toggle("s2",!!Sm[0]&&Sm[0].getBoundingClientRect().top<y); S.classList.toggle("s3",!!Sm[1]&&Sm[1].getBoundingClientRect().top<y); }
// (the vote: sixteen seats resolve one by one — four for, twelve against — and the count follows them)
const V=document.getElementById("g-vote"), Vs=V?[...V.querySelectorAll(".sq i")]:[], Vn=V?V.querySelectorAll(".num b"):[]; let vN=0, vT=null;
function vote(){ if(!V)return; const r=V.getBoundingClientRect(), vis=shownIn(V)&&r.bottom>0&&r.top<innerHeight*0.88;
  if(!vis){ if(r.bottom<0||r.top>innerHeight||!shownIn(V)){ clearInterval(vT); vT=null; vN=0; Vs.forEach(s=>{s.className="";}); Vn[0].textContent="0"; Vn[1].textContent="0"; } return; }
  if(!vT&&vN<16) vT=setInterval(()=>{ Vs[vN].className=vN<4?"for":"ag"; vN++; Vn[0].textContent=String(Math.min(vN,4)); Vn[1].textContent=String(Math.max(0,vN-4)); if(vN>=16){ clearInterval(vT); vT=null; } },BEAT); }
function shownIn(el){ let p=el.closest(".row"); while(p){ if(!p.classList.contains("open"))return false; p=p.parentElement.closest(".row"); } return true; }
let q=false; const later=()=>{ if(q)return; q=true; requestAnimationFrame(()=>{q=false; watch(); strata(); vote();}); };
addEventListener("scroll",later,{passive:true}); addEventListener("resize",later);
label();
})();

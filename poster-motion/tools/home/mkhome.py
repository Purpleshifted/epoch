#!/usr/bin/env python3
"""home.html — the work's archive, in the site's own frame (paper band, eroded boundary, ground).

Three parts, kept apart (the artist, 2026-12-06: "이미지 아카이브 / 작품 설명(취지, 내부 로직, 의도한 경험 등) / 그 배경의 상세
내용과 인류세 이야기 — 이걸 딱 구분"):
  01 갤러리      the renders, as they are, with their dates
  02 작품 설명   개념 · 경험 · 구조 (규칙, 공유 세계, 소리)
  03 배경        인류세 · 생흔화석 · 하이퍼객체 · 인간과 자연 · 누구의 인류인가 · 문헌
  04 정보        who made it
(Nothing on the page says which class it was handed in to: it is also the web poster on at the show, her archive and her
portfolio — the artist, 2026-12-06.)
Graphics do not try to explain: the text is text. One motion graphic stays — the future looking down into the past
(the talk's ①′, the diagram only) — at the head of 취지.
One interaction: a row is chosen (pointer, or ↑ ↓ and Enter) and opens where it stands.
Built from the report page (references.html), so the text stays in one place.
Run: python3 tools/home/mkhome.py <poster-motion dir>
"""
import re, sys, pathlib

D = pathlib.Path(sys.argv[1])
HERE = pathlib.Path(__file__).parent
src = (D / "references.html").read_text()

head_end = src.index("</head>")
h0 = src.index("<header>")
m0, m1 = src.index("<main>") + len("<main>"), src.index("</main>")
main, tail = src[m0:m1], src[m1 + len("</main>"):]
first = main.index("<h2 ")
pre, rest = main[:first], main[first:]
body = rest[:rest.index("<footer")]

def grab(pat, s):
    m = re.search(pat, s, re.S)
    assert m, pat
    return m

def L(ko, en): return f'<span class="ko">{ko}</span><span class="en">{en}</span>'

h1 = grab(r"<h1>(.*?)</h1>", pre).group(1)                      # the statement's title (both languages)
lead = grab(r'<p class="lead ko">.*?</p>', pre).group(0) + "\n  " + grab(r'<p class="lead en">.*?</p>', pre).group(0)
lead = re.sub(r" 이 글은 작품이 인류세 논쟁에서.*?싣는다\.", "", lead)
lead, n = re.subn(r" This statement sets out.*?lean on\.", "", lead); assert n == 1 and "이 글은" not in lead
note = grab(r'<p class="note ko">.*?</p>', pre).group(0) + "\n  " + grab(r'<p class="note en">.*?</p>', pre).group(0)

# the drawn figures leave the text; they are kept, hidden, so the page's scripts still find the elements they fill
STORE = []
def plain(c):
    def take(m):
        STORE.append(m.group(0)); return ""
    c = re.sub(r'\s*<div class="fig(?: dark)?">.*?</div></div>', take, c, flags=re.S)
    return re.sub(r'\s*<div class="vote"[^>]*>.*?</div>', "", c, flags=re.S)

SEC = {}
for p in re.split(r'(?=<h2 id=")', body):
    if not p.strip():
        continue
    m = re.match(r'<h2 id="([^"]+)"[^>]*>(.*?)</h2>', p, re.S)
    assert m, p[:80]
    SEC[m.group(1)] = plain(p[m.end():])
assert len(SEC) == 12, list(SEC)

def head(idx, ko, en):
    return (f'<button type="button" class="rh" aria-expanded="false"><i>{idx}</i><span class="rtw"><span class="rt">{L(ko, en)}</span></span>'
            f'<b class="pm" aria-hidden="true"></b></button>')
def row(sid, idx, ko, en, content, cls="row"):
    return f'  <section class="{cls}" id="{sid}">\n    {head(idx, ko, en)}\n    <div class="rb">{content}</div>\n  </section>\n'
def sub(sid, idx, ko, en, content, cls="row sub chap"):
    return row(sid, idx, ko, en, content, cls)

# ── 01 이미지 아카이브 ───────────────────────────────────────────────────────────────────────────────────────────────
def shot(n, w, h, ko, en):
    return (f'<figure><a href="assets/gallery/shot{n}-full.jpg" target="_blank" rel="noopener"><img src="assets/gallery/shot{n}-2560.webp" srcset="assets/gallery/shot{n}-1280.webp 1280w, assets/gallery/shot{n}-2560.webp 2560w" sizes="(max-width: 760px) 100vw, 50vw" width="2560" height="{h}" loading="lazy" alt="{en}"></a>'
            f'<figcaption>{L(ko, en.upper())}</figcaption></figure>\n    ')
images = f'''
  <div class="arch">
    {shot(3, 2560, 1818, "기둥 전체 · 렌더 · 2026-11-03", "The whole column · render · 2026-11-03").replace("<figure>", '<figure class="wide">', 1)}{shot(2, 2560, 1646, "기둥 안 · 렌더 · 2026-11-03", "Inside the column · render · 2026-11-03")}{shot(1, 2560, 1443, "위에서 본 땅 · 렌더 · 2026-11-03", "The ground from above · render · 2026-11-03")}
  </div>
'''

# ── 02 작품 설명 ─────────────────────────────────────────────────────────────────────────────────────────────────────
# the one motion graphic: the future looking down into the past (the talk's ①′, the diagram only)
LOOK = ('<figure class="deckfig" data-step="2"><div class="dfw"><iframe title="" tabindex="-1" aria-hidden="true"></iframe></div></figure>\n  ')
work = re.sub(r'\s*<p class="lead ko">관객은 자기 화면에서.*?</p>\s*<p class="lead en">A visitor lives one life.*?</p>', "", SEC["work"], flags=re.S)
k = work.index('<h3><span class="ko">하나의 공유된 세계</span>')
work_exp, work_world = work[:k], work[k:]
hy = SEC["hyper"]
a, b = hy.index("<h3>"), hy.index('<h3><span class="ko">전체를 감추지 않는다')
hy_lead, hy_theory, hy_exp = hy[:a], hy[a:b], hy[b:]
info = f'''
  <div class="cover">
    <div><b>{L("작품", "WORK")}</b>〈발견된 인류〉 <i>Homo inventus</i>, 2026<br>{L("참여형 미디어아트 설치 · 실시간 웹 · 3D · 공간 음향", "participatory media art installation · real-time web · 3D · spatial sound")}</div>
    <div><b>{L("작가", "ARTIST")}</b>{L("박하연", "Hayeon Park")}<br>{L("지도 강이연", "supervised by Yiyun Kang")}</div>
    <div><b>{L("전시", "SHOWN")}</b>KAIST · Graduation Design Studio, 2026</div>
    <div><b>{L("더 보기", "MORE")}</b><a href="index.html">{L("졸업심사 발표", "the graduation talk")}</a></div>
  </div>
'''
SOUND = f'\n  <h3 id="sound">{L("소리", "Sound")}</h3>' + SEC["sound"]
about = (f'\n  <div class="essayhead"><h2 class="et">{h1}</h2>\n  {lead}</div>\n'
         + sub("object", "1", "개념", "Concept", "\n  " + LOOK + SEC["object"])
         + sub("work", "2", "경험", "Experience", hy_lead + work_exp + hy_exp)
         + sub("rules", "3", "구조", "System", work_world + SEC["rules"] + SOUND))

# ── 03 배경 ──────────────────────────────────────────────────────────────────────────────────────────────────────────
lit = SEC["lit"]
i = lit.index('<div id="entries">')
lit = "\n  " + note + lit[:i] + sub("mindmap", "", "마인드맵", "Mind map", SEC["mindmap"], "row sub") + lit[i:] + sub("press", "", "보도 · 링크", "Press &amp; links", SEC["press"], "row sub")
back = (sub("start", "1", "인류세", "The Anthropocene", SEC["start"])
        + sub("trace", "2", "생흔화석", "Trace fossils", SEC["trace"])
        + sub("hyper", "3", "하이퍼객체", "Hyperobjects", "\n  " + hy_theory)
        + sub("nature", "4", "인간과 자연", "Human and nature", SEC["nature"])
        + sub("limits", "5", "누구의 인류인가", "Whose humanity", SEC["limits"])
        + sub("lit", "6", "문헌", "Literature", lit))

rows = (row("images", "01", "갤러리", "Gallery", images)
        + row("about", "02", "작품 설명", "The work", about)
        + row("background", "03", "배경", "Background", "\n" + back)
        + row("info", "04", "정보", "Info", info))
store = '  <div id="figstore" hidden>' + "".join(STORE) + "</div>\n"

ENTER = "https://anthropocene-redesign.vercel.app/exhibition/experiment"
WALL = "https://anthropocene-redesign.vercel.app/exhibition/global"
top = f'''<header class="top">
  <h1 class="t"><a href="home.html">발견된 인류</a><small>Homo inventus</small></h1>
  <nav><span class="lang" role="group" aria-label="Language"><button type="button" data-l="ko" aria-pressed="false">KR</button><button type="button" data-l="en" aria-pressed="false">EN</button></span></nav>
</header>
'''
hero = f'''  <canvas id="edge" height="40" aria-hidden="true"></canvas>
  <section class="hero2">
    <div class="hb">
      <p class="line ko">미래의 고고학자들이 멸망한 인류를 발굴 중입니다.<br>현재의 당신은 무엇을 남기시겠습니까?</p>
      <p class="line en">Future archaeologists are excavating extinct humanity.<br>You, in the present: what will you leave?</p>
      <div class="ways">
        <a class="way" href="{ENTER}" target="_blank" rel="noopener"><i>{L("체험", "ONE LIFE")}</i><b>{L("태어나기 ↗", "Be born ↗")}</b></a>
        <a class="way" href="{WALL}" target="_blank" rel="noopener"><i>{L("벽", "THE WALL")}</i><b>{L("발굴하기 ↗", "Excavate ↗")}</b></a>
      </div>
    </div>
  </section>
  <div class="listbar"><button type="button" id="allrows" aria-pressed="false">{L("모두 펼치기", "OPEN ALL")}</button></div>
'''
footer = f'<footer><span>{L("박하연 · KAIST · 2026", "Hayeon Park · KAIST · 2026")}</span></footer>\n'
css = "<style>\n" + (HERE / "home.css").read_text() + "</style>\n"
js = "<script>\n" + (HERE / "home.js").read_text() + "</script>\n"
out = src[:head_end] + css + src[head_end:h0] + top + "<main>\n" + hero + rows + store + "  " + footer + "</main>" + tail
out = out.replace("</body>", js + "</body>")
assert 'fonts/neodgm.woff2' in out or 'fonts/GalmuriMono11.woff2' in out
out = out.replace('url("fonts/neodgm.woff2")', 'url("fonts/GalmuriMono11.woff2")')   # (family name "Neo" kept as the label face's alias)
out = out.replace("<title>Homo inventus — 작품설명 · Statement and references</title>", "<title>발견된 인류 — Homo inventus</title>")
(D / "home.html").write_text(out)
print("ok", len(out), "figures stored:", len(STORE))

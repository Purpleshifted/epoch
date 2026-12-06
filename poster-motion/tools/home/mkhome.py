#!/usr/bin/env python3
"""home.html — the work's site as ONE LIST, in the site's own frame (paper band, eroded boundary, ground).

The order a visitor needs (the artist's three tests, 2026-12-06: a natural order, graphics that are page elements and
not embeds, "does it read as the ARTWORK's site"):
  the work first (its name, the wall moving, the way in) — then 7 rows:
  작품 · 질문 · 글 (the statement, its chapters as rows of the same kind) · 규칙 · 소리 · 문헌 · 정보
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
foot_i = rest.index("<footer")
body, footer = rest[:foot_i], rest[foot_i:]

def grab(pat, s):
    m = re.search(pat, s, re.S)
    assert m, pat
    return m

h1 = grab(r"<h1>(.*?)</h1>", pre).group(1)                      # the statement's title (both languages)
lead = grab(r'<p class="lead ko">.*?</p>', pre).group(0) + "\n  " + grab(r'<p class="lead en">.*?</p>', pre).group(0)
note = grab(r'<p class="note ko">.*?</p>', pre).group(0) + "\n  " + grab(r'<p class="note en">.*?</p>', pre).group(0)

SEC = {}
for p in re.split(r'(?=<h2 id=")', body):
    if not p.strip():
        continue
    m = re.match(r'<h2 id="([^"]+)"[^>]*>(.*?)</h2>', p, re.S)
    assert m, p[:80]
    inner = m.group(2)
    ko = re.sub(r"^부록 [A-D] · ", "", re.search(r'<span class="ko">(.*?)</span>', inner, re.S).group(1))
    en = re.sub(r"^Appendix [A-D] · ", "", re.search(r'<span class="en">(.*?)</span>', inner, re.S).group(1))
    SEC[m.group(1)] = (ko, en, p[m.end():])
assert len(SEC) == 12, list(SEC)

# ── the talk's diagrams still shown as bands (until each is rebuilt as page elements, as 질문's are) ───────────────────
FIGS = {"work": [(5, None), (7, '<h3><span class="ko">벽</span>')], "object": [(2, None)],
        "trace": [(3, None), (4, '<h3><span class="ko">도시 인류라는 개체군</span>')], "hyper": [(6, None)], "nature": [(10, None)]}
def fig(step):
    return (f'<figure class="deckfig" data-step="{step}"><div class="dfw"><iframe title="" tabindex="-1" aria-hidden="true"></iframe></div>'
            f'<figcaption class="cap"><a href="index.html?step={step}" target="_blank" rel="noopener"><span class="ko">크게 보기 ↗</span><span class="en">FULL SCREEN ↗</span></a>'
            f'<button type="button" class="replay"><span class="ko">다시 보기 ↻</span><span class="en">REPLAY ↻</span></button></figcaption></figure>\n')
def with_figs(sid, content):
    for step, before in FIGS.get(sid, []):
        f = fig(step)
        content = content.replace(before, f + "  " + before, 1) if before and before in content else "\n  " + f + content
    return content

# ── 질문: the vote's graphics as elements of the page (a strata column beside the text, the count in the page's type) ──
STRATA = '''<aside class="duo-g" aria-hidden="true"><div class="strata" id="g-strata">
    <span class="lab"><span class="ko">현재</span><span class="en">NOW</span></span>
    <div class="col">''' + "<i></i>" * 14 + '''<div class="spike"><b>1952 · Pu</b><em><span class="ko">부결</span><span class="en">REJECTED</span></em></div></div>
    <span class="lab"><span class="ko">홀로세</span><span class="en">HOLOCENE</span></span>
    <p class="capg"><span class="ko">골든 스파이크: 암석 속의 표지 하나, 전 세계에서 같은 순간.</span><span class="en">A golden spike: one marker in the rock, found worldwide at the same moment.</span></p>
  </div></aside>
'''
VOTE = ('<div class="votebig" id="g-vote" role="img" aria-label="4 for, 12 against"><div class="num"><b>0</b><span>:</span><b>0</b></div>'
        '<div class="vr"><div class="sq">' + "<i></i>" * 16 + '</div>'
        '<div class="vl"><span><span class="ko">찬성</span><span class="en">FOR</span></span><span><span class="ko">반대</span><span class="en">AGAINST</span></span></div></div></div>')
def questions(c):
    c, n = re.subn(r'\s*<div class="fig"><div id="fig-crawford"></div>.*?</div></div>', "", c, count=1, flags=re.S); assert n == 1
    c, n = re.subn(r'<div class="vote"[^>]*>.*?</div>', lambda m: VOTE, c, count=1, flags=re.S); assert n == 1
    a, b = c.index('<h3 id="gssp">'), c.index('<h3 id="questions">')
    return c[:a] + '<div class="duo"><div class="duo-t">\n  ' + c[a:b] + "</div>\n  " + STRATA + "  </div>\n  " + c[b:]

def head(idx, ko, en, dko="", den=""):
    d = f'<span class="rd"><span class="ko">{dko}</span><span class="en">{den}</span></span>' if dko else ""
    return (f'<button type="button" class="rh" aria-expanded="false"><i>{idx}</i><span class="rtw"><span class="rt"><span class="ko">{ko}</span><span class="en">{en}</span></span>{d}</span>'
            f'<b class="pm" aria-hidden="true"></b></button>')
def row(sid, idx, ko, en, dko, den, content, cls="row"):
    return f'  <section class="{cls}" id="{sid}">\n    {head(idx, ko, en, dko, den)}\n    <div class="rb">{content}</div>\n  </section>\n'
def sub(sid, idx, content, cls="row sub chap"):
    ko, en, _ = SEC[sid]
    return row(sid, idx, ko, en, "", "", content, cls)

work = SEC["work"][2]
work = re.sub(r'\s*<p class="lead ko">관객은 자기 화면에서.*?</p>\s*<p class="lead en">A visitor lives one life.*?</p>', "", work, flags=re.S)
work = with_figs("work", "\n  " + lead + work)

essay = (f'''
  <div class="essayhead"><h2 class="et">{h1}</h2>
  <p class="by"><span class="ko">박하연 20220875 · 인류세 인문학 기말과제 작품설명 · 2026-12-06</span><span class="en">HAYEON PARK 20220875 · ANTHROPOCENE HUMANITIES, FINAL PROJECT STATEMENT · 2026-12-06</span></p>
  <p class="lead ko">〈발견된 인류〉가 인류세 논쟁에서 어디에 서는지를 다섯 장으로 밝힌다. 출발점은 위 「질문」 줄의 2024년 부결과 세 질문이다.</p>
  <p class="lead en">Where <i>Homo inventus</i> stands in the Anthropocene debate, in five chapters. It starts from the 2024 vote and the three questions in the row above.</p></div>
''' + "".join(sub(s, str(i + 1), with_figs(s, SEC[s][2])) for i, s in enumerate(["object", "trace", "hyper", "nature", "limits"])))

lit = SEC["lit"][2]
i = lit.index('<div id="entries">')
lit = ("\n  " + note + lit[:i] + sub("mindmap", "", SEC["mindmap"][2], "row sub") + lit[i:] + sub("press", "", SEC["press"][2], "row sub"))

info = '''
  <div class="cover">
    <div><b><span class="ko">작품</span><span class="en">WORK</span></b>〈발견된 인류〉 <i>Homo inventus</i>, 2026<br><span class="ko">참여형 미디어아트 설치 · 실시간 웹 · 3D · 공간 음향</span><span class="en">participatory media art installation · real-time web · 3D · spatial sound</span></div>
    <div><b><span class="ko">작가</span><span class="en">ARTIST</span></b><span class="ko">박하연 (20220875)</span><span class="en">Hayeon Park (20220875)</span><br><span class="ko">지도 강이연</span><span class="en">supervised by Yiyun Kang</span></div>
    <div><b><span class="ko">소속</span><span class="en">AT</span></b>KAIST · ID40009 Graduation Design Studio</div>
    <div><b><span class="ko">이 페이지의 글</span><span class="en">THE STATEMENT HERE</span></b><span class="ko">인류세 인문학 기말과제 작품설명 · 2026-12-06 기준</span><span class="en">Anthropocene Humanities, final project statement · as of 2026-12-06</span></div>
    <div><b><span class="ko">더 보기</span><span class="en">MORE</span></b><a href="index.html"><span class="ko">졸업심사 발표</span><span class="en">the graduation talk</span></a> · <a href="gallery.html"><span class="ko">렌더 갤러리</span><span class="en">gallery of renders</span></a></div>
  </div>
'''

rows = (row("work", "01", "작품", "The work", "한 번의 삶과 벽", "one life and the wall", work)
        + row("start", "02", "질문", "The questions", "2024년 부결과 세 질문", "the 2024 vote and three questions", questions(SEC["start"][2]))
        + row("essay", "03", "글", "The statement", re.search(r'<span class="ko">(.*?)</span>', h1).group(1), re.search(r'<span class="en">(.*?)</span>', h1).group(1), essay)
        + row("rules", "04", "규칙", "The rules", "작품이 움직이는 방식", "how the work runs", SEC["rules"][2])
        + row("sound", "05", "소리", "Sound", "브라우저가 만드는 소리", "made in the browser", SEC["sound"][2])
        + row("lit", "06", "문헌", "Literature", "74편 · 마인드맵 · 보도", "74 works · mind map · press", lit)
        + row("info", "07", "정보", "Credits", "만든 사람", "who made it", info))

ENTER = "https://anthropocene-redesign.vercel.app/exhibition/experiment"
WALL = "https://anthropocene-redesign.vercel.app/exhibition/global"
top = f'''<header class="top">
  <a class="t" href="home.html">HOMO INVENTUS<small><span class="ko">참여형 미디어아트 설치 · 2026</span><span class="en">PARTICIPATORY MEDIA ART INSTALLATION · 2026</span></small></a>
  <nav><a href="{WALL}" target="_blank" rel="noopener"><span class="ko">벽 ↗</span><span class="en">THE WALL ↗</span></a><a href="gallery.html"><span class="ko">갤러리</span><span class="en">GALLERY</span></a><a href="index.html"><span class="ko">발표</span><span class="en">PRESENTATION</span></a><span class="lang" role="group" aria-label="Language"><button type="button" data-l="ko" aria-pressed="false">KR</button><button type="button" data-l="en" aria-pressed="false">EN</button></span></nav>
</header>
'''
hero = f'''  <canvas id="edge" height="40" aria-hidden="true"></canvas>
  <section class="hero2">
    <video class="hv" muted loop playsinline autoplay preload="metadata" poster="assets/shot4.jpg?v=3" aria-label="The wall: one crowd under the work's own rules, recorded from the work"><source media="(max-width:760px)" src="assets/shot4-phone.mp4" type="video/mp4"><source src="assets/shot4.mp4?v=3" type="video/mp4"></video>
    <div class="hb">
      <h1>발견된 인류<em>Homo inventus</em></h1>
      <div class="hl">
        <p class="ko">미래의 고고학자들이 멸망한 인류를 발굴 중입니다.<br>현재의 당신은 무엇을 남기시겠습니까?</p>
        <p class="en">Future archaeologists are excavating extinct humanity.<br>You, in the present: what will you leave?</p>
        <a class="enter" href="{ENTER}" target="_blank" rel="noopener"><span class="ko">작품 입장 ↗</span><span class="en">ENTER THE WORK ↗</span></a>
      </div>
    </div>
  </section>
  <div class="listbar"><span><span class="ko">↑ ↓ 고르기 · ENTER 열기 · 또는 누르기</span><span class="en">↑ ↓ SELECT · ENTER OPEN · OR CLICK / TAP</span></span><button type="button" id="allrows" aria-pressed="false"><span class="ko">모두 펼치기</span><span class="en">OPEN ALL</span></button></div>
'''
css = "<style>\n" + (HERE / "home.css").read_text() + "</style>\n"
js = "<script>\n" + (HERE / "home.js").read_text() + "</script>\n"
out = src[:head_end] + css + src[head_end:h0] + top + "<main>\n" + hero + rows + "  " + footer + "</main>" + tail
out = out.replace("</body>", js + "</body>")
out = out.replace("<title>Homo inventus — 작품설명 · Statement and references</title>", "<title>발견된 인류 — Homo inventus</title>")
(D / "home.html").write_text(out)
print("ok", len(out))

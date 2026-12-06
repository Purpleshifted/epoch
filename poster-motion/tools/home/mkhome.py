#!/usr/bin/env python3
"""home.html — the report as ONE LIST (the artist's references, 2026-12-06: xdlab.net, jeanyoon.ch/oi).

One typeface for reading, one for labels, paper and ink. One interaction everywhere: a row is chosen (pointer or
↑ ↓ + Enter) and opens where it stands; the talk's motion graphics sit inside the rows as figures that play while they
are on screen. Built from the report page (references.html), so the text stays in one place.
Run: python3 mkhome.py <poster-motion dir>
"""
import re, sys, pathlib

D = pathlib.Path(sys.argv[1])
SP = pathlib.Path(__file__).parent
src = (D / "references.html").read_text()

head_end = src.index("</head>")
h0, h1 = src.index("<header>"), src.index("</header>") + len("</header>")
m0, m1 = src.index("<main>") + len("<main>"), src.index("</main>")
main = src[m0:m1]
tail = src[m1 + len("</main>"):]

first = main.index("<h2 ")
pre, rest = main[:first], main[first:]
foot_i = rest.index("<footer")
body, footer = rest[:foot_i], rest[foot_i:]

def grab(pat, s):
    m = re.search(pat, s, re.S)
    assert m, pat
    return m.group(0)

h1_html = grab(r"<h1>.*?</h1>", pre)
lead = grab(r'<p class="lead ko">.*?</p>', pre) + "\n  " + grab(r'<p class="lead en">.*?</p>', pre)
note = grab(r'<p class="note ko">.*?</p>', pre) + "\n  " + grab(r'<p class="note en">.*?</p>', pre)

IDX = {"work": "01", "start": "02", "object": "03", "trace": "04", "hyper": "05", "nature": "06", "limits": "07",
       "rules": "08", "mindmap": "A", "sound": "B", "lit": "C", "press": "D"}
SHORT = {"work": ("The work", "작품"), "start": ("The vote · three questions", "부결 · 세 질문"), "object": ("Humanity as an object", "객체가 된 인류"),
         "trace": ("Trace fossils", "생흔화석"), "hyper": ("Scale", "규모"), "nature": ("Human and nature", "인간과 자연"),
         "limits": ("Limits", "한계"), "rules": ("Rules", "규칙"), "mindmap": ("Mind map", "마인드맵"), "sound": ("Sound", "소리"),
         "lit": ("Literature", "문헌"), "press": ("Press & links", "보도 · 링크")}
# the talk's screens inside the rows: (deck step, its mark, a heading in the row the figure goes before — None: at the top)
FIGS = {"work": [(5, "④", None), (7, "⑥", '<h3><span class="ko">벽</span>')],
        "start": [(1, "①", None)],
        "object": [(2, "①′", None)],
        "trace": [(3, "②", None), (4, "③", '<h3><span class="ko">도시 인류라는 개체군</span>')],
        "hyper": [(6, "⑤", None)],
        "nature": [(10, "⑦", None)],
        "sound": [(8, "⑥′", None)]}

def fig(step, mark):
    return (f'<figure class="deckfig" data-step="{step}"><div class="dfw"><iframe title="From the talk {mark}" tabindex="-1" aria-hidden="true"></iframe></div>'
            f'<figcaption class="cap"><span><span class="ko">발표 그림 {mark}</span><span class="en">FROM THE TALK {mark}</span></span>'
            f'<a href="index.html?step={step}" target="_blank" rel="noopener"><span class="ko">크게 보기 ↗</span><span class="en">FULL SCREEN ↗</span></a>'
            f'<button type="button" class="replay"><span class="ko">다시 보기 ↻</span><span class="en">REPLAY ↻</span></button></figcaption></figure>\n')

rows = []
parts = re.split(r'(?=<h2 id=")', body)
for p in parts:
    if not p.strip():
        continue
    m = re.match(r'<h2 id="([^"]+)"[^>]*>(.*?)</h2>', p, re.S)
    assert m, p[:80]
    sid, inner = m.group(1), m.group(2)
    ko = re.search(r'<span class="ko">(.*?)</span>', inner, re.S).group(1)
    en = re.search(r'<span class="en">(.*?)</span>', inner, re.S).group(1)
    ko = re.sub(r"^부록 [A-D] · ", "", ko)
    en = re.sub(r"^Appendix [A-D] · ", "", en)
    en_short, ko_short = SHORT[sid]
    content = p[m.end():]
    if sid == "work":
        content = "\n  " + lead + content
        content = re.sub(r'\s*<p class="lead ko">관객은 자기 화면에서.*?</p>\s*<p class="lead en">A visitor lives one life.*?</p>', "", content, flags=re.S)
    if sid == "lit":
        content = "\n  " + note + content
    for step, mark, before in FIGS.get(sid, []):
        f = fig(step, mark)
        if before and before in content:
            content = content.replace(before, f + "  " + before, 1)
        else:
            content = "\n  " + f + content
    rows.append(f'''  <section class="row" id="{sid}">
    <button type="button" class="rh" aria-expanded="false"><i>{IDX[sid]}</i><span class="rt"><span class="ko">{ko}</span><span class="en">{en}</span></span><span class="ro" aria-hidden="true"><span class="ko">{en_short}</span><span class="en">{ko_short}</span></span><b class="pm" aria-hidden="true"></b></button>
    <div class="rb">{content}</div>
  </section>
''')
assert len(rows) == 12, len(rows)

top = '''<header class="top">
  <a class="t" href="home.html">발견된 인류<small>HOMO INVENTUS · <span class="ko">작품설명</span><span class="en">STATEMENT</span></small></a>
  <nav><a href="https://anthropocene-redesign.vercel.app/exhibition/experiment" target="_blank" rel="noopener"><span class="ko">작품 입장 ↗</span><span class="en">ENTER ON A PHONE ↗</span></a><a href="https://anthropocene-redesign.vercel.app/exhibition/global" target="_blank" rel="noopener"><span class="ko">벽 ↗</span><span class="en">THE WALL ↗</span></a><a href="gallery.html"><span class="ko">갤러리</span><span class="en">GALLERY</span></a><a href="index.html"><span class="ko">발표</span><span class="en">PRESENTATION</span></a><span class="lang" role="group" aria-label="Language"><button type="button" data-l="ko" aria-pressed="false">KR</button><button type="button" data-l="en" aria-pressed="false">EN</button></span></nav>
</header>
'''
hero = f'''  <div class="hero">
    {h1_html}
    <p class="by"><span class="ko">박하연 20220875 · 인류세 인문학 기말과제 · KAIST ID40009 GRADUATION DESIGN STUDIO · 2026-12-06</span><span class="en">HAYEON PARK 20220875 · ANTHROPOCENE HUMANITIES, FINAL PROJECT · KAIST ID40009 GRADUATION DESIGN STUDIO · 2026-12-06</span></p>
  </div>
  <canvas id="edge" height="40" aria-hidden="true"></canvas>
  <div class="listbar"><span><span class="ko">↑ ↓ 고르기 · ENTER 열기 · 또는 누르기</span><span class="en">↑ ↓ SELECT · ENTER OPEN · OR CLICK / TAP</span></span><button type="button" id="allrows" aria-pressed="false"><span class="ko">모두 펼치기</span><span class="en">OPEN ALL</span></button></div>
'''

css = "<style>\n" + (SP / "home.css").read_text() + "</style>\n"
js = "<script>\n" + (SP / "home.js").read_text() + "</script>\n"
out = (src[:head_end] + css + src[head_end:h0] + top + "<main>\n" + hero + "".join(rows) + "  " + footer + "</main>" + tail)
out = out.replace("</body>", js + "</body>")
out = out.replace("<title>Homo inventus — 작품설명 · Statement and references</title>", "<title>발견된 인류 — Homo inventus</title>")
(D / "home.html").write_text(out)
print("ok", len(out), "rows", len(rows))

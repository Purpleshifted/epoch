#!/usr/bin/env python3
"""home.html — the work's page: between an artwork's archive and a paper (the artist, 2026-12-06).

Three levels of information, kept apart ("어떤 것까지 내세워야 하고 어떤 것까지 열거해야 하고 어떤 것까지 '첨부'에 그쳐야 하는지"):
  PUT FORWARD   the work's own two sentences and the two ways in; the claim, in five lines (it has to persuade:
                the fact, the turn, what will be dug up, what the visitor does, what follows); the one motion graphic —
                the future looking down into the past (the talk's ①′, the diagram only); the renders.
  개념 / 경험 / 구조 — the description stops at the concept (the claim and the one motion graphic); the experience opens on
                the everyday feeling of hesitating and giving up before a change too large, then says how to try it;
                the system is a map of nodes — choose one and what it is unfolds (the artist, 2026-12-06).
  ATTACHED      the full text (the statement and its seven chapters), the rules with their values, the sound, the
                literature — rows that open for whoever wants them ("궁금하면 알아보되 굳이 내세우지는 않는 방식").
Nothing says which class it was handed in to: it is also the web poster on at the show, her archive and her portfolio.
One interaction: a row is chosen (pointer, or ↑ ↓ and Enter) and opens where it stands.
Built from the report page (references.html), so the long text stays in one place.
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
note = grab(r'<p class="note ko">.*?</p>', pre).group(0) + "\n  " + grab(r'<p class="note en">.*?</p>', pre).group(0)

# the drawn figures leave the text; they are kept, hidden, so the page's scripts still find the elements they fill
STORE = []
def plain(c):
    def take(m):
        STORE.append(m.group(0)); return ""
    c = re.sub(r'\s*<div class="fig(?: dark)?">.*?</div></div>', take, c, flags=re.S)
    return re.sub(r'\s*<div class="vote"[^>]*>.*?</div>', "", c, flags=re.S)

SEC, TITLE = {}, {}
for p in re.split(r'(?=<h2 id=")', body):
    if not p.strip():
        continue
    m = re.match(r'<h2 id="([^"]+)"[^>]*>(.*?)</h2>', p, re.S)
    assert m, p[:80]
    inner = m.group(2)
    TITLE[m.group(1)] = (re.search(r'<span class="ko">(.*?)</span>', inner, re.S).group(1), re.search(r'<span class="en">(.*?)</span>', inner, re.S).group(1))
    SEC[m.group(1)] = plain(p[m.end():])
assert len(SEC) == 12, list(SEC)

def head(idx, ko, en):
    return (f'<button type="button" class="rh" aria-expanded="false"><i>{idx}</i><span class="rtw"><span class="rt">{L(ko, en)}</span></span>'
            f'<b class="pm" aria-hidden="true"></b></button>')
def row(sid, idx, ko, en, content, cls="row"):
    return f'  <section class="{cls}" id="{sid}">\n    {head(idx, ko, en)}\n    <div class="rb">{content}</div>\n  </section>\n'

ENTER = "https://anthropocene-redesign.vercel.app/exhibition/experiment"
WALL = "https://anthropocene-redesign.vercel.app/exhibition/global"

# ── PUT FORWARD ──────────────────────────────────────────────────────────────────────────────────────────────────────
top = '''<header class="top">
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
'''
# the claim: the fact, the turn, what will be dug up, what the visitor does, what follows
CLAIM = [("2024년, 인류세는 공식 지질 시대가 되지 못했다.", "In 2024 the Anthropocene failed to become a formal geological epoch."),
         ("시대의 이름은 그 안에 사는 사람이 붙이지 못한다. 미래가 돌아보며 붙인다.", "No one names the epoch they live in. The future does, looking back."),
         ("그때 발굴되는 것은 한 번의 사건이 아니라 우리가 날마다 되풀이한 일이다. 모여 살고, 같은 길을 걷고, 땅을 덮는 일.", "What it digs up will not be one event but what we repeated every day: gathering, walking the same paths, sealing the ground."),
         ("〈발견된 인류〉에서 관객은 약 3분의 삶을 살고, 그 삶이 지층이 되는 것을 미래의 자리에서 내려다본다.", "In <i>Homo inventus</i> a visitor lives a life of about three minutes, and looks down from the future as it becomes strata."),
         ("우리는 세계를 아는 주체이면서, 흔적으로 읽힐 한 종이다.", "We are the subject that knows the world, and a species that will be read by its traces.")]
claim = ('  <section class="sec claim" id="concept">\n    <h2 class="sl">' + L("개념", "CONCEPT") + '</h2>\n' + "".join(f"    <p>{L(k, e)}</p>\n" for k, e in CLAIM) + "  </section>\n")
look = '  <figure class="deckfig look" data-step="2"><div class="dfw"><iframe title="" tabindex="-1" aria-hidden="true"></iframe></div></figure>\n'

# ── 경험: the everyday feeling first, then how to try it ───────────────────────────────────────────────────────────────
FEEL = [("더운 날은 느끼지만, 기후는 보이지 않는다.", "You feel a hot day, but you never see the climate."),
        ("변화가 너무 크면 내가 무엇을 해도 달라질 것 같지 않다. 그래서 망설이고, 체념한다.", "When a change is too large, nothing one does seems to matter. So we hesitate, and give up."),
        ("여기서는 3분 동안 한 사람으로 살아 본다.", "Here you live as one person, for three minutes."),
        ("그리고 내가 한 작은 일이 보이지 않던 전체에 들어가는 것을 벽에서 본다.", "And on the wall you watch your small act enter a whole you could not see.")]
HOW = [("휴대폰으로 들어가 이어폰을 끼세요.", "Open it on your phone and put in earphones."),
       ("태어나세요.", "Be born."),
       ("걸어 보세요. 누가 곁에 오면 머물러 보세요. 물으면 응답해 보세요.", "Walk. Stay when someone comes near. Answer when asked."),
       ("벽에서 당신의 빛기둥을 찾아보세요.", "Find your column of light on the wall."),
       ("삶이 끝나면 표본 카드를 받으세요.", "When the life ends, take your specimen card.")]
exp = ('  <section class="sec exp" id="experience">\n    <h2 class="sl">' + L("경험", "EXPERIENCE") + '</h2>\n    <div class="two"><div class="feel">'
       + "".join(f"<p>{L(k, e)}</p>" for k, e in FEEL) + '</div>\n    <div><ol class="how">' + "".join(f"<li>{L(k, e)}</li>" for k, e in HOW) + "</ol>"
       + '</div></div>\n  </section>\n')
# ── 구조: a map of nodes; choosing one unfolds what it is (home.js NET) ─────────────────────────────────────────────────
sysmap = ('  <section class="sec sys" id="system">\n    <h2 class="sl">' + L("구조", "SYSTEM") + '</h2>\n'
          '    <div class="net" id="net"></div>\n  </section>\n')
facts = exp + sysmap

def shot(n, h, ko, en, cls=""):
    return (f'<figure{cls}><a href="assets/gallery/shot{n}-full.jpg" target="_blank" rel="noopener"><img src="assets/gallery/shot{n}-2560.webp" srcset="assets/gallery/shot{n}-1280.webp 1280w, assets/gallery/shot{n}-2560.webp 2560w" sizes="(max-width: 760px) 100vw, 50vw" width="2560" height="{h}" loading="lazy" alt="{en}"></a>'
            f'<figcaption>{L(ko, en.upper())}</figcaption></figure>\n    ')
gallery = ('  <section class="sec" id="gallery">\n    <h2 class="sl">' + L("갤러리", "GALLERY") + '</h2>\n    <div class="arch">\n    ' + shot(3, 1818, "기둥 전체 · 렌더 · 2026-11-03", "The whole column · render · 2026-11-03", ' class="wide"')
           + shot(2, 1646, "기둥 안 · 렌더 · 2026-11-03", "Inside the column · render · 2026-11-03") + shot(1, 1443, "위에서 본 땅 · 렌더 · 2026-11-03", "The ground from above · render · 2026-11-03") + "\n    </div>\n  </section>\n")

# ── ATTACHED: for whoever wants it ───────────────────────────────────────────────────────────────────────────────────
CH = ["work", "start", "object", "trace", "hyper", "nature", "limits"]
text = "".join(row(s, str(i + 1), *TITLE[s], SEC[s], "row sub chap") for i, s in enumerate(CH))
lit = SEC["lit"]
i = lit.index('<div id="entries">')
lit = ("\n  " + note + lit[:i] + row("mindmap", "", "마인드맵", "Mind map", SEC["mindmap"], "row sub") + lit[i:] + row("press", "", "보도 · 링크", "Press &amp; links", SEC["press"], "row sub")
       + f'\n  <p class="note"><a href="index.html">{L("졸업심사 발표 (슬라이드)", "The graduation talk (slides)")}</a></p>')
t_ko, t_en = re.search(r'<span class="ko">(.*?)</span>', h1).group(1), re.search(r'<span class="en">(.*?)</span>', h1).group(1)
rows = (f'  <div class="listbar"><h2 class="sl">{L("첨부", "ATTACHED")}</h2><button type="button" id="allrows" aria-pressed="false">{L("모두 펼치기", "OPEN ALL")}</button></div>\n'
        + row("text", "A", f"글 · {t_ko}", f"Text · {t_en}", "\n" + text)
        + row("rules", "B", "규칙과 값", "The rules and their values", SEC["rules"])
        + row("sound", "C", "소리", "Sound", SEC["sound"])
        + row("lit", "D", "문헌", "Literature", lit))
store = '  <div id="figstore" hidden>' + "".join(STORE) + "</div>\n"
footer = (f'<footer><span>{L("참여형 미디어아트 설치 · 실시간 웹 · 3D · 공간 음향 · 2026", "PARTICIPATORY MEDIA ART INSTALLATION · REAL-TIME WEB · 3D · SPATIAL SOUND · 2026")}</span>'
          f'<span>{L("박하연 · 지도 강이연 · KAIST Graduation Design Studio", "HAYEON PARK · SUPERVISED BY YIYUN KANG · KAIST GRADUATION DESIGN STUDIO")}</span></footer>\n')
css = "<style>\n" + (HERE / "home.css").read_text() + "</style>\n"
js = "<script>\n" + (HERE / "home.js").read_text() + "</script>\n"
out = src[:head_end] + css + src[head_end:h0] + top + "<main>\n" + hero + claim + look + facts + gallery + rows + store + "  " + footer + "</main>" + tail
out = out.replace("</body>", js + "</body>")
assert 'fonts/neodgm.woff2' in out or 'fonts/GalmuriMono11.woff2' in out
out = out.replace('url("fonts/neodgm.woff2")', 'url("fonts/GalmuriMono11.woff2")')   # (family name "Neo" kept as the label face's alias)
out = out.replace("<title>Homo inventus — 작품설명 · Statement and references</title>", "<title>발견된 인류 — Homo inventus</title>")
(D / "home.html").write_text(out)
print("ok", len(out), "figures stored:", len(STORE))

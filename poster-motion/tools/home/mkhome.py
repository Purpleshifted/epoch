#!/usr/bin/env python3
"""index.html — the site's first page (since 2026-12-07; the talk's slides are talk.html) — the work's page: between an artwork's archive and a paper (the artist, 2026-12-06).

Three levels of information, kept apart ("어떤 것까지 내세워야 하고 어떤 것까지 열거해야 하고 어떤 것까지 '첨부'에 그쳐야 하는지"):
  PUT FORWARD   the work's own two sentences and the two ways in; the claim, in five lines (it has to persuade:
                the fact, the turn, what will be dug up, what the visitor does, what follows); the one motion graphic —
                the future looking down into the past (the talk's ①′, the diagram only); the renders.
  개념 / 경험 / 구조 — the description stops at the concept (the claim and the one motion graphic); the experience opens on
                the everyday feeling of hesitating and giving up before a change too large, then says how to try it;
                the system is a map of nodes — choose one and what it is unfolds (the artist, 2026-12-06).
  FURTHER IN    nothing is listed as a table of contents ("목차가 웹페이지의 경우에 꼭 필요한 게 아니라 UI 조작이나 플로우로
                충분히 나타낼 수 있는 거잖아", 2026-12-06). What is deeper hangs from the place it belongs to, as one
                line that opens a sheet of paper over the page: the text from the claim, the rules and their values
                from the map, the literature from the text's own citations and from the page's end. The sound is
                listened to where its node is chosen. ("궁금하면 알아보되 굳이 내세우지는 않는 방식")
Nothing says which class it was handed in to: it is also the web poster on at the show, her archive and her portfolio.
One interaction: a line with an arrow opens the sheet; a node of the map unfolds what it is.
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
# the artist's line breaks, kept as lines: each line its own block, balanced on its own, so that on a phone a line too long
# for the screen breaks in two even halves and never leaves a word alone before the next line (2026-12-07: "모바일 문단나눔")
# (words that read as one, never split at a line's end: "퍼져 / 나가는" — the artist, 2026-12-07: "왜 끊겨있는 거지")
def KEEP(t):
    t = re.sub(r"(\S+) 수 (있|없)", "\\1\u00a0수\u00a0\\2", t)          # 관찰할 수 있어야, 되돌릴 수 없는
    t = re.sub(r"(\S+) (것)", "\\1\u00a0\\2", t)                        # 나가는 것을, 머무르는 것이
    for a in ("퍼져 나가", "보이기도 한다", "발견될 것인지", "남고 싶은지", "발견될 흔적"):
        t = t.replace(a, a.replace(" ", "\u00a0"))
    return t
def LN(ko, en):
    ln = lambda t: "".join(f'<span class="ln">{KEEP(x)}</span>' for x in t.split("<br>"))
    return L(ln(ko), ln(en))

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

ENTER = "https://anthropocene-redesign.vercel.app/exhibition/experiment"
WALL = "https://anthropocene-redesign.vercel.app/exhibition/global"

# three QR codes above the two sentences ("큐알이 더 위에"), for a phone at the show (the artist, 2026-12-07: "세개 연달아 … 미니멀 레이아웃에
# 어울리게"): the experience on the phone, this page, the gallery. Drawn here (tools/home/qr.py), no library, no request.
sys.path.insert(0, str(HERE))
import qr as _qr
# (its word under it, in English whatever the page's language: "아래 설명은 늘 영어로 … experience / documentation / gallery")
QR = [("https://anthropocene-redesign.vercel.app/v2/mobile?experiment=1&ui=0&lang=ko", "Experience"),
      ("https://homo-inventus.vercel.app", "Documentation"),
      ("https://anthropocene-redesign.vercel.app/exhibition/gallery", "Gallery")]
def qrsvg(url):
    M = _qr.encode(url, "M"); n = len(M) + 8
    p = "".join(f"M{x + 4},{y + 4}h1v1h-1z" for y, r in enumerate(M) for x, c in enumerate(r) if c)
    return f'<svg viewBox="0 0 {n} {n}" shape-rendering="crispEdges" aria-hidden="true"><rect width="{n}" height="{n}" fill="#fff"/><path d="{p}" fill="#000"/></svg>'
QRS = "".join(f'<a class="qr" href="{u}" target="_blank" rel="noopener">{qrsvg(u)}<b>{w}</b></a>' for u, w in QR)

# ── PUT FORWARD ──────────────────────────────────────────────────────────────────────────────────────────────────────
top = '''<header class="top">
  <h1 class="t"><a href="./">발견된 인류</a><small>Homo inventus</small></h1>
  <nav><span class="lang" role="group" aria-label="Language"><button type="button" data-l="ko" aria-pressed="false">KR</button><button type="button" data-l="en" aria-pressed="false">EN</button></span></nav>
</header>
'''
hero = f'''  <canvas id="edge" height="40" aria-hidden="true"></canvas>
  <section class="hero2">
    <span class="cue" aria-hidden="true">↓</span>
    <div class="hb">
      <div class="qrs">{QRS}</div>
      <p class="line">{LN("미래의 고고학자들이 멸망한 인류를 발굴 중입니다.<br>현재의 당신은 무엇을 남기시겠습니까?", "Future archaeologists are excavating extinct humanity.<br>You, in the present: what will you leave?")}</p>
      <div class="ways">
        <a class="way" href="{ENTER}" target="_blank" rel="noopener"><i>{L("체험", "ONE LIFE")}</i><b>{L("태어나기", "Be born")}</b><u aria-hidden="true">↗</u></a>
        <a class="way" href="{WALL}" target="_blank" rel="noopener"><i>{L("벽", "THE WALL")}</i><b>{L("발굴하기", "Excavate")}</b><u aria-hidden="true">↗</u></a>
      </div>
    </div>
  </section>
'''
def sec(sid, ko, en, inner, cls=""):
    return (f'  <section class="sec{cls}" id="{sid}">\n    <h2 class="sl">{L(ko, en)}</h2>\n    <div class="sc">\n{inner}    </div>\n  </section>\n')
# a way further in: one line with an arrow, where it belongs; it opens the sheet (home.js: the reader)
def more(doc, ko, en, lab=None):
    k = f'<i>{L(*lab)}</i>' if lab else ""
    return f'<p class="more"><a href="#{doc}" data-doc="{doc}">{k}<b>{L(ko + " →", en + " →")}</b></a></p>'
t_ko, t_en = re.search(r'<span class="ko">(.*?)</span>', h1).group(1), re.search(r'<span class="en">(.*?)</span>', h1).group(1)
# 개념 — the text's title first, larger (the artist, 2026-12-07: "개념 바로 아래에 글 제목이 더 크게"); then the artist's own text (2026-12-06, "아래버전으로 고쳐봤는데 손봐줘"), touched up lightly: the passive "~에 의해 ~되고"
# made active, spacing, 〈 〉. It opens on the words of the Crawford Lake team's lead, quoted as they stood on the site's
# first references page (The New York Times, 5 March 2024) — her "인류세는 이미 존재하는 개념이다 … 그대로 인용해".
QUOTE = ("“We are in the Anthropocene, irrespective of a line on the time scale.”",
         "프랜신 매카시 · 크로퍼드 호수 연구 책임<br>인류세 제안이 부결된 직후, 『뉴욕 타임스』 2024년 3월 5일",
         "Francine McCarthy · lead of the Crawford Lake research<br>just after the proposal was voted down, The New York Times, 5 March 2024")
CLAIM = [("시대의 전체 풍경은 과거가 상상하고, 미래가 해석하며, 현재가 구성한다.", "The whole landscape of an epoch is imagined by the past, interpreted by the future, and composed by the present."),
         ("〈발견된 인류〉는 이 세 시선을 한 교차로에 놓는다.<br>그리고 질문을 던진다.<br>인류라는 종은 어떤 모습으로 발견될 것인지,<br>그 속에서 자신은 무엇으로 남고 싶은지.",
          "<i>Homo inventus</i> sets these three gazes at one crossing.<br>And it asks:<br>in what form will the species called humanity be found,<br>and what, within it, does one want to remain as?"),
         ("우리는 세계를 살아가는 주체이자 발견될 흔적이다.", "We are subjects who live the world, and traces still to be found.")]
# the one motion graphic — the future looking down into the past (the talk's ①′, the diagram only) — stands beside the
# concept, on the same screen (the artist, 2026-12-06: "이 모션 그래픽이 '개념' 수정버전 옆에 뜨도록 비율 조정해"): the text on four
# of the content's columns, the graphic on five; its window shows only what is drawn (x 580–1340, y 190–900 of the stage)
LOOK = '<figure class="deckfig look" data-step="2" data-crop="580,190,760,710"><div class="dfw"><iframe title="" tabindex="-1" aria-hidden="true"></iframe></div></figure>'
claim = sec("concept", "개념", "CONCEPT", f'      <div class="ctext">\n      <h3 class="ct">{L(t_ko + ".", t_en)}</h3>\n      <p class="q">{QUOTE[0]}<small>{L(QUOTE[1], QUOTE[2])}</small></p>\n'
            + "".join(f"      <p>{LN(k, e)}</p>\n" for k, e in CLAIM) + "      " + more("text", t_ko, t_en, ("글", "TEXT")) + "\n      </div>\n      " + LOOK + "\n", " claim")
look = ""

# ── 경험: the everyday feeling first, then how to try it ───────────────────────────────────────────────────────────────
# (a sentence a line; the artist's own text, 2026-12-06 — second version, her words kept: spacing, "그것" named, "원한다" →
#  "하고자 한다"; the opener begins "기후 위기를 이야기할 때", as she asked, and is worded here: hers to change)
FEEL = [("기후 위기를 이야기할 때 우리는 티핑 포인트를 말한다.<br>한번 넘으면 되돌릴 수 없는 문턱이다.", "When we talk about the climate crisis, we speak of tipping points:<br>thresholds that cannot be uncrossed."),
        ("거대한 현상 앞에서 개인의 삶은 작아진다.<br>알고자 할수록 회의주의와 비관론은 달콤해지고,<br>무지에 머무르는 것이 그럴싸한 선택지로 보이기도 한다.<br>어차피 그 삶이 너무 작아 아무것도 아니라면.",
         "Before a phenomenon so vast, an individual life grows small.<br>The more one tries to know, the sweeter scepticism and pessimism become, and staying ignorant can look like a plausible choice.<br>If that life is too small to be anything at all, anyway."),
        ("한편 태어난 이상 우리는 무엇을 하며 살아갈지 매 순간 사유하고 결정하며<br>나로 인한 파문이 세상으로 퍼져 나가는 것을 관찰할 수 있어야 한다.<br>나는 그 관찰의 순간을 포착하고 재현하고자 한다.",
         "Yet, having been born, we should think and decide at every moment what to do with our lives,<br>and be able to observe the ripple we cause spreading into the world.<br>I want to capture that moment of observation, and reproduce it.")]
HOW = [("휴대폰으로 들어가 이어폰을 끼세요.", "Open it on your phone and put in earphones."),
       ("태어나세요.", "Be born."),
       ("걸어 보세요. 누가 곁에 오면 머물러 보세요. 물으면 응답해 보세요.", "Walk. Stay when someone comes near. Answer when asked."),
       ("벽에서 당신의 빛기둥을 찾아보세요.", "Find your column of light on the wall."),
       ("삶이 끝나면 표본 카드를 받으세요.", "When the life ends, take your specimen card.")]
exp = sec("experience", "경험", "EXPERIENCE", '      <div class="feel">' + "".join(f"<p>{LN(k, e)}</p>" for k, e in FEEL) + '</div>\n      <ol class="how">' + "".join(f"<li>{L(k, e)}</li>" for k, e in HOW) + "</ol>\n", " exp")
# ── 구조: a map of nodes; choosing one unfolds what it is (home.js NET) ─────────────────────────────────────────────────
# the sound is listened to in the map: its situations open under the map when the 이름과 소리 node is chosen
# (the report's cards, as plain rows: ▶, the situation's name, one line)
_s = SEC["sound"]
_a, _b = _s.index('<div id="listen-cards"'), _s.index('<div class="lbar">')
_c = _s.index("</div>", _b) + len("</div>")
LISTEN = re.sub(r"<span>(.*?) · [^<]*</span>", r"<span>\1</span>", _s[_a:_c]).replace("▶ PLAY", "▶")
assert LISTEN.count('class="lcard"') == 7 and LISTEN.count(">▶<") == 7, LISTEN[:200]
SOUND_TEXT = _s[:_s.index('<h3 id="listen">')] + _s[_c:]
LNOTE = L("녹음이 아니라 작품의 엔진이 이 페이지에서 연주한다. 헤드폰으로 들으면 다른 이의 소리가 머리 둘레에 놓인다.",
          "Not a recording: the work's engine, playing in this page. With headphones, the others are placed around your head.")
sysmap = sec("system", "구조", "SYSTEM", '      <div class="net" id="net"></div>\n      <div class="listenbox" id="listenbox">' + LISTEN + f'<p class="lnote">{LNOTE}</p></div>\n      '
             + more("rules", "규칙과 값", "The rules and their values") + "\n", " sys")
facts = exp + sysmap

def shot(n, h, ko, en, first=False):
    fig = (f'<figure><a href="assets/gallery/shot{n}-full.jpg" target="_blank" rel="noopener"><img src="assets/gallery/shot{n}-2560.webp" srcset="assets/gallery/shot{n}-1280.webp 1280w, assets/gallery/shot{n}-2560.webp 2560w" sizes="(max-width: 900px) 100vw, 75vw" width="2560" height="{h}" loading="lazy" alt="{en}"></a>'
           f'<figcaption>{L(ko, en.upper())}</figcaption></figure>')
    if first: return sec("gallery", "갤러리", "GALLERY", "      " + fig + "\n", " gal")
    return f'  <section class="sec gal">\n    <div class="sc">\n      {fig}\n    </div>\n  </section>\n'
gallery = (shot(3, 1818, "기둥 전체 · 렌더 · 2026-11-03", "The whole column · render · 2026-11-03", True)
           + shot(2, 1646, "기둥 안 · 렌더 · 2026-11-03", "Inside the column · render · 2026-11-03") + shot(1, 1443, "위에서 본 땅 · 렌더 · 2026-11-03", "The ground from above · render · 2026-11-03"))

# ── THE SHEET: what is further in, to read. Three documents; each is opened from the place it belongs to ────────────────
CH = ["work", "start", "object", "trace", "hyper", "nature", "limits"]
# (the text's chapters keep their numbers: the literature's entries point to them — "04장")
def chap(sid, ko, en, content, n=""): return f'\n  <h2 id="{sid}">{f"<i>{n}</i>" if n else ""}{L(ko, en)}</h2>{content}'
doc_text = (f'<h1 class="et">{h1}</h1>' + "".join(chap(s, *TITLE[s], SEC[s], f"{i + 1:02d}") for i, s in enumerate(CH))
            + "\n  " + more("lit", "문헌", "Literature"))
doc_rules = (f'<h1 class="et">{L("규칙과 값", "The rules and their values")}</h1>' + SEC["rules"] + chap("sound", "소리", "Sound", SOUND_TEXT)
             + "\n  " + more("lit", "문헌", "Literature"))
doc_lit = (f'<h1 class="et">{L("문헌", "Literature")}</h1>\n  ' + note + SEC["mindmap"] + SEC["lit"] + chap("press", "보도 · 링크", "Press &amp; links", SEC["press"]))
def doc(name, ko, en, content): return f'      <article class="doc" id="doc-{name}" data-ko="{ko}" data-en="{en}">{content}\n      </article>\n'
reader = ('  <aside class="reader" id="reader" aria-hidden="true" inert>\n'
          f'    <div class="rhd"><button type="button" class="rback" hidden></button><span class="rwhere"></span><button type="button" class="rx">{L("닫기 ×", "CLOSE ×")}</button><i class="rprog"></i></div>\n'
          '    <div class="rbd" tabindex="-1">\n' + doc("text", "글", "TEXT", doc_text) + doc("rules", "규칙과 값", "RULES AND VALUES", doc_rules) + doc("lit", "문헌", "LITERATURE", doc_lit)
          + '    </div>\n  </aside>\n  <div class="scrim" id="scrim"></div>\n')
store = '  <div id="figstore" hidden>' + "".join(STORE) + "</div>\n"
footer = (f'<footer><span class="sl">{L("정보", "INFO")}</span><div class="sc"><span>〈발견된 인류〉 <i>Homo inventus</i>, 2026</span>'
          f'<span>{L("참여형 미디어아트 설치 · 실시간 웹 · 3D · 공간 음향", "Participatory media art installation · real-time web · 3D · spatial sound")}</span>'
          f'<span>{L("박하연 · 지도 강이연 · KAIST Graduation Design Studio", "Hayeon Park · supervised by Yiyun Kang · KAIST Graduation Design Studio")}</span>'
          f'<span class="flinks"><a href="#lit" data-doc="lit">{L("문헌 →", "LITERATURE →")}</a><a href="talk.html">{L("졸업심사 발표 ↗", "THE GRADUATION TALK ↗")}</a></span></div></footer>\n')
css = "<style>\n" + (HERE / "home.css").read_text() + "</style>\n"
js = "<script>\n" + (HERE / "home.js").read_text() + "</script>\n"
out = src[:head_end] + css + src[head_end:h0] + top + "<main>\n" + hero + claim + look + facts + gallery + store + "  " + footer + "</main>\n" + reader + tail
out = out.replace("</body>", js + "</body>")
assert 'fonts/neodgm.woff2' in out or 'fonts/GalmuriMono11.woff2' in out
out = out.replace('url("fonts/neodgm.woff2")', 'url("fonts/GalmuriMono11.woff2")')   # (family name "Neo" kept as the label face's alias)
out = out.replace("<title>Homo inventus — 작품설명 · Statement and references</title>", "<title>발견된 인류 — Homo inventus</title>")
# the first page's own description (the head comes from the report page)
import html as _html
def meta(prop, key, val):
    global out
    m = re.search(rf'<meta {prop}="{re.escape(key)}" content="[^"]*">', out); assert m, key
    out = out[:m.start()] + f'<meta {prop}="{key}" content="{_html.escape(val, quote=True)}">' + out[m.end():]
TWO = "미래의 고고학자들이 멸망한 인류를 발굴 중입니다. 현재의 당신은 무엇을 남기시겠습니까?"
meta("name", "description", "〈발견된 인류〉(Homo inventus), 참여형 미디어아트 설치. " + TWO + " Homo inventus, a participatory media art installation.")
meta("property", "og:title", "발견된 인류 — Homo inventus")
meta("property", "og:description", TWO)
(D / "index.html").write_text(out)
print("ok", len(out), "figures stored:", len(STORE))

# 공매 가이드 27편 → '왕초보 공매 가이드북'과 같은 양식의 그림 카드(1080x1350) + 편별 PDF
# 쓰는 법(PC): python scripts/guide_cards.py   (playwright + 크롬 필요, 글이나 카드 문구를 고쳤을 때만 다시 실행)
# 결과: static/guides/cards/{slug}-{1..4}.webp, static/guides/cards/{slug}.pdf
# 문구: content/guide-cards.json(제목·소제목·말풍선) + 각 글의 front matter(easy·3줄 요약·용어)·## 제목
import html, json, os, re, shutil, sys, tempfile
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
GUIDES = ROOT / 'content' / 'guides'
OUT = ROOT / 'static' / 'guides' / 'cards'
MASCOT = ROOT / 'static' / 'mascot'
CHROME = os.environ.get('CHROME') or shutil.which('google-chrome') or shutil.which('chromium')

def front(md):
    m = re.match(r'^---\n([\s\S]*?)\n---\n?', md)
    meta = {}
    for line in (m.group(1).split('\n') if m else []):
        if ':' not in line: continue
        k, v = line.split(':', 1)
        meta[k.strip()] = v.strip().strip('"\'')
    return meta, md[m.end():] if m else md

def e(s): return html.escape(str(s))
def br(s): return '<br>'.join(e(x) for x in str(s).split('\n'))

CSS = """
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1080px;height:1350px}
body{font-family:'Noto Sans CJK KR','Noto Sans KR',sans-serif;background:#F6EEE2;color:#1E2A3B;-webkit-font-smoothing:antialiased;word-break:keep-all}
.pg{position:absolute;inset:30px;border-radius:40px;background:linear-gradient(160deg,#FCF8F1 0%,#F8F0E3 100%);border:2px solid #EBDDC6;overflow:hidden;padding:64px 70px}
.top{display:flex;justify-content:space-between;align-items:flex-start}
.kick{display:flex;align-items:center;gap:16px;font-size:25px;color:#7A6A55;font-weight:500}
.kick i{display:block;width:40px;height:7px;border-radius:4px;background:#E59A2F}
.no{text-align:right;color:#D98A1E;font-weight:900;font-size:40px;line-height:1}
.no small{display:block;color:#9A8C78;font-size:21px;font-weight:500;margin-top:8px}
h1{font-size:76px;line-height:1.24;font-weight:900;letter-spacing:-2.5px;margin:40px 0 22px;color:#1C2638}
.sub{font-size:28px;color:#5D5446;line-height:1.5;margin-bottom:34px}
.it{position:relative;background:#fff;border:2px solid #EADFCC;border-radius:24px;padding:24px 30px 24px 112px;margin-bottom:18px;box-shadow:0 3px 0 #EFE5D4}
.it b{display:block;font-size:34px;font-weight:800;letter-spacing:-.8px;color:#1C2638;line-height:1.3}
.it span{display:block;font-size:26px;color:#5D5446;margin-top:6px;line-height:1.45}
.it em{position:absolute;left:30px;top:50%;margin-top:-27px;width:54px;height:54px;border-radius:50%;background:#E59A2F;color:#fff;font-style:normal;font-weight:900;font-size:30px;display:flex;align-items:center;justify-content:center}
.it.solo{padding-top:20px;padding-bottom:20px}
.tight h1{margin:30px 0 16px}.tight .sub{margin-bottom:24px}.tight .it{padding-top:18px;padding-bottom:18px;margin-bottom:14px}.tight .it b{font-size:31px}.tight .it span{font-size:24px;margin-top:3px}
.char{position:absolute;bottom:34px;filter:drop-shadow(0 18px 14px rgba(120,90,50,.16))}
.bub{position:absolute;background:#fff;border:3px solid #1E2A3B;border-radius:30px;padding:28px 36px;font-size:33px;font-weight:700;line-height:1.42;text-align:center;color:#1E2A3B;box-shadow:0 6px 0 rgba(30,42,59,.08)}
.bub:after{content:'';position:absolute;top:50%;width:26px;height:26px;background:#fff;border:3px solid #1E2A3B;border-left:0;border-bottom:0;margin-top:-13px}
.bub.r:after{right:-16px;transform:rotate(45deg)}
.bub.l:after{left:-16px;transform:rotate(-135deg)}
.pill{display:inline-block;background:#1E2A3B;color:#fff;font-size:24px;font-weight:700;padding:12px 26px;border-radius:30px}
.brand{color:#E0861A;font-size:40px;font-weight:900;margin-top:58px}
.cover h1{font-size:88px;margin-top:14px;line-height:1.2;letter-spacing:-3px}
.cover .sub{font-size:31px;max-width:560px;line-height:1.55;color:#4C4437}
.foot{position:absolute;left:70px;right:70px;bottom:56px;background:#fff;border:2px solid #EADFCC;border-radius:24px;padding:24px 30px;display:flex;justify-content:space-between;align-items:center}
.foot b{font-size:31px;font-weight:900}.foot span{display:block;font-size:21px;color:#7A6A55;margin-top:4px}
.foot i{font-style:normal;color:#D98A1E;font-weight:800;font-size:23px}
.dark{background:#1E2A3B;color:#fff;border-radius:24px;padding:28px 34px;margin-top:8px}
.dark b{display:block;font-size:36px;font-weight:900;letter-spacing:-.5px}
.dark span{display:block;font-size:24px;color:#C9CED8;margin-top:8px}
.note{font-size:20px;color:#8D806C;line-height:1.6;margin-top:22px;max-width:560px}
.dots{position:absolute;left:70px;bottom:250px;width:130px;height:80px;background-image:radial-gradient(#E9B877 2.6px,transparent 3px);background-size:22px 22px;opacity:.7}
"""

def page(inner, cls=''):
    return f'<!doctype html><html><head><meta charset="utf-8"><style>{CSS}</style></head><body><div class="pg {cls}">{inner}</div></body></html>'

def top(cat, n, total):
    return f'<div class="top"><div class="kick"><i></i>{e(cat)}</div><div class="no">{n:02d}<small>/ {total:02d}</small></div></div>'

def img(name): return (MASCOT / name).as_uri()

def cards_for(g, c, total_guides):
    cat = g['category'] or '공매 가이드'
    n = 3  # 내용 카드 수(표지 제외)
    out = []
    # 0) 표지
    out.append(page(f'''
<span class="pill">공매24 공매 학교 {g['order']}편</span>
<div class="brand">공매24</div>
<h1>{br(c['cover'])}</h1>
<p class="sub">{e(g['easy'])}</p>
<div class="dots"></div>
<img class="char" src="{img('duo.png')}" style="right:40px;bottom:190px;width:520px">
<div class="foot"><div><b>gongmae24.com</b><span>온비드 공매 물건을 시세·낙찰 결과와 함께 보는 무료 사이트</span></div><i>카드 {n}장</i></div>
''', 'cover'))
    # 1) 핵심 3가지 + 강아지
    items = ''.join(f'<div class="it"><em>{i+1}</em><b>{e(h)}</b><span>{e(s)}</span></div>' for i, (h, s) in enumerate(zip(c['heads'], g['summary'])))
    out.append(page(f'''{top(cat, 1, n)}
<h1>{br(c['q'])}</h1>
<p class="sub">{e(g['easy'])}</p>
{items}
<div class="bub r" style="left:70px;bottom:150px">{br(c['bubble'])}</div>
<img class="char" src="{img('puppy.png')}" style="right:60px;width:330px">
'''))
    # 2) 용어 + 수달
    terms = g['terms'][:4]
    titems = ''.join(f'<div class="it"><em>{i+1}</em><b>{e(t)}</b><span>{e(d)}</span></div>' for i, (t, d) in enumerate(terms))
    out.append(page(f'''{top(cat, 2, n)}
<h1>이 말만 알면<br>술술 읽혀요</h1>
<p class="sub">이 글에 나오는 어려운 말을 쉽게 풀었어요.</p>
{titems}
<img class="char" src="{img('otter.png')}" style="left:60px;width:{250 if len(terms) > 3 else 290}px">
<div class="bub l" style="right:70px;bottom:{110 if len(terms) > 3 else 140}px">모르는 말은<br>돋보기로 콕!</div>
''', 'tight' if len(terms) > 3 else ''))
    # 3) 이 글에서 더 볼 것(목차) + 바로 가기
    heads = [re.sub(r'^\d+\.\s*', '', h) for h in g['h2'] if not re.match(r'^(참고한 자료|자주 묻는 질문|목차|먼저 이것만|순서 한눈에|한눈에)', h)][:4]
    hitems = ''.join(f'<div class="it solo"><em>{i+1}</em><b>{e(h)}</b></div>' for i, h in enumerate(heads))
    out.append(page(f'''{top(cat, 3, n)}
<h1>더 자세한 건<br>글에서 읽어요</h1>
<p class="sub">이 글에서 이런 내용을 더 풀어 놨어요.</p>
{hitems}
<div class="dark"><b>gongmae24.com/guides</b><span>공매 학교 {g['order']}편 · 전체 {total_guides}편 무료</span></div>
<p class="note">일반 정보이며 법률·세무 자문이 아니에요.<br>입찰 전 온비드 원문 공고를 꼭 확인하세요.</p>
<img class="char" src="{img('duo.png')}" style="right:50px;bottom:40px;width:330px">
'''))
    return out

def load():
    cards = json.loads((ROOT / 'content' / 'guide-cards.json').read_text('utf-8'))
    gs = []
    for f in sorted(GUIDES.glob('[0-9][0-9]-*.md')):
        meta, body = front(f.read_text('utf-8'))
        slug = meta.get('slug')
        if not slug: continue
        terms = [meta[k].split('|') for k in ('term1', 'term2', 'term3', 'term4') if meta.get(k)]
        gs.append({
            'slug': slug, 'order': int(meta.get('order') or 0), 'category': meta.get('category', ''),
            'easy': meta.get('easy', ''), 'summary': [meta.get(f'summary{i}', '') for i in (1, 2, 3)],
            'terms': [(a.strip(), b.strip()) for a, b in (t for t in terms if len(t) == 2)],
            'h2': re.findall(r'^##\s+(.+)$', body, re.M), 'card': cards.get(slug)
        })
    gs.sort(key=lambda g: g['order'])
    return gs

def main(only=None):
    from playwright.sync_api import sync_playwright
    gs = load()
    missing = [g['slug'] for g in gs if not g['card']]
    if missing: sys.exit(f'카드 문구가 없는 글: {missing}')
    OUT.mkdir(parents=True, exist_ok=True)
    tmp = Path(tempfile.mkdtemp())
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=['--allow-file-access-from-files'])
        pg = b.new_page(viewport={'width': 1080, 'height': 1350})
        for g in gs:
            if only and g['slug'] not in only: continue
            pages = []
            for i, h in enumerate(cards_for(g, g['card'], len(gs)), 1):
                f = tmp / f'{g["slug"]}-{i}.html'
                f.write_text(h, 'utf-8')
                pg.goto(f.as_uri()); pg.wait_for_timeout(60)
                png = tmp / f'{g["slug"]}-{i}.png'
                pg.screenshot(path=str(png))
                im = Image.open(png).convert('RGB')
                im.save(OUT / f'{g["slug"]}-{i}.webp', 'WEBP', quality=82, method=4)
                pages.append(im)
            # PDF: 가이드북과 같은 판형(1080x1350px, 150dpi)
            pages[0].save(OUT / f'{g["slug"]}.pdf', 'PDF', save_all=True, append_images=pages[1:], resolution=150, quality=85, title=g['card']['cover'].replace('\n', ' '), author='공매24')
            print('ok', g['slug'])
        b.close()

if __name__ == '__main__':
    main(set(sys.argv[1:]) or None)

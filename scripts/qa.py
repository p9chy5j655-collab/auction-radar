"""공매24 자체 점검: 실제 사이트 사본(snapshot 브랜치)을 휴대폰 화면(390px)으로 열어 눈에 띄는 오류를 찾아요.

쓰는 법: python3 scripts/qa.py <snapshot 폴더> [스크린샷 폴더]
찾는 것: 스크립트 오류, 가로 넘침, 깨진 사진, 사진 위에 비치는 대체 아이콘,
'undefined'·'NaN'·'null'·'- ~ -' 같은 이상한 글자, 빈 목록, 작은 터치 영역, 광고 자리 표시가 남은 흔적.
문제가 있으면 마지막 줄에 'QA 문제 n건'을 출력하고 종료 코드 1을 돌려줘요.
"""
import os, re, sys, glob, random, subprocess, time
from playwright.sync_api import sync_playwright

root = sys.argv[1] if len(sys.argv) > 1 else 'snap'
shots = sys.argv[2] if len(sys.argv) > 2 else None
PORT = 8799
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT)], cwd=root, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)

def pick(pattern, cond=None, n=1):
    fs = sorted(glob.glob(os.path.join(root, pattern)))
    random.seed(len(fs))
    random.shuffle(fs)
    out = []
    for f in fs:
        if cond is None or cond(open(f, encoding='utf8', errors='ignore').read()):
            out.append(os.path.relpath(f, root))
        if len(out) >= n:
            break
    return out

pages = ['index.html', 'realestate.html', 'report.html', 'guides/index.html', 'stats/weekly.html']
pages += pick('item/*.html', lambda h: '/t/' in h and 'noindex' not in h, 2)
pages += pick('item/*.html', lambda h: '사진을 받아 오지' in h, 1)
pages += pick('c/*.html', None, 2)
pages += pick('guides/*.html', lambda h: 'g-sum' in h, 1)

CHECK = r"""() => {
  const out = [];
  const vw = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > vw + 2) out.push('가로 넘침 ' + document.documentElement.scrollWidth + 'px');
  for (const im of document.images) {
    if (im.complete && im.naturalWidth === 0 && im.getAttribute('src') && !/^data:/.test(im.src) && /\/t\//.test(im.src)) out.push('깨진 사진 ' + im.getAttribute('src'));
  }
  for (const cv of document.querySelectorAll('.cv.art')) {
    const img = cv.querySelector(':scope > img.fgimg'); const svg = cv.querySelector(':scope > svg');
    if (img && img.naturalWidth > 0 && svg && getComputedStyle(svg).display !== 'none') { out.push('사진 위에 대체 아이콘이 보임'); break; }
  }
  const text = document.body.innerText;
  for (const bad of ['undefined', 'NaN', '[object Object]', '- ~ -', 'null원', 'Infinity']) {
    if (text.includes(bad)) out.push('이상한 글자: ' + bad);
  }
  if (document.documentElement.innerHTML.includes('<!--AD:')) out.push('광고 자리 표시가 남음');
  for (const id of ['list', 'results', 'wall']) {
    const el = document.getElementById(id);
    if (el && !el.hidden && el.offsetParent !== null && el.children.length === 0) out.push('빈 목록 #' + id);
  }
  let small = 0;
  for (const a of document.querySelectorAll('a,button')) {
    const r = a.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && r.height < 24 && r.width < 44 && getComputedStyle(a).display !== 'inline') small++;
  }
  if (small > 8) out.push('작은 터치 영역 ' + small + '개');
  return out;
}"""

problems = []
with sync_playwright() as p:
    b = p.chromium.launch()
    for i, path in enumerate(pages):
        pg = b.new_page(viewport={'width': 390, 'height': 844})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:120]))
        try:
            pg.goto(f'http://localhost:{PORT}/{path}', wait_until='load', timeout=30000)
            pg.wait_for_timeout(1500)
            found = pg.evaluate(CHECK) + ['스크립트 오류: ' + e for e in errs if 'Failed to fetch' not in e and '/api/' not in e]
        except Exception as e:  # 페이지를 못 연 것도 문제
            found = ['열기 실패: ' + str(e)[:100]]
        if shots and i < 3:
            os.makedirs(shots, exist_ok=True)
            pg.screenshot(path=os.path.join(shots, f'qa{i}.png'))
        print(('문제 ' if found else '정상 ') + path + (': ' + ' | '.join(found) if found else ''))
        problems += [(path, f) for f in found]
        pg.close()
    b.close()
srv.terminate()
print(f'QA 문제 {len(problems)}건 (페이지 {len(pages)}개 점검)')
sys.exit(1 if problems else 0)

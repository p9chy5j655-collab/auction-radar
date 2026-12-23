// 낙찰 결과 허브(/results) — 월별·지역별로 낙찰 결과 페이지(/item/아이디)를 이어 주는 목록
//
// 왜 함수인가: 낙찰 결과 1만여 쪽을 이어 주는 목록을 정적 파일로 만들면 배포 파일 수(Cloudflare 2만 개)와
// 사이트맵이 계속 불어나요. 목록 자료(data/results/*.json, 빌드가 만듦)만 두고 화면은 여기서 그려요.
// 검색로봇에는 스크립트 없이도 링크가 다 보이는 HTML(SSR)로 나가요.
//
// 주소
//  /results                        전체 허브(달·지역·최근 낙찰)
//  /results/2026-12                그달 낙찰 결과 (1쪽)
//  /results/2026-12/page/3         3쪽
//  /results/seoul                  시·도별 낙찰 결과 (1쪽)
//  /results/seoul/page/2           2쪽
const SITE = 'https://gongmae24.com';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (n) => Number(n || 0).toLocaleString('ko-KR');
const won = (n) => {
  if (!n) return '-';
  const eok = Math.floor(n / 1e8), man = Math.round((n % 1e8) / 1e4);
  if (n < 1e4) return num(n) + '원';
  return (eok ? num(eok) + '억' + (man ? ' ' : '') : '') + (man ? num(man) + '만' : '') + '원';
};
const mmdd = (d) => { const m = /^\d{4}-(\d{2})-(\d{2})/.exec(d || ''); return m ? `${+m[1]}.${m[2]}` : ''; };
const ymd = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ''); return m ? `${+m[1]}년 ${+m[2]}월 ${+m[3]}일` : ''; };
const monthLabel = (k) => { const m = /^(\d{4})-(\d{2})$/.exec(k || ''); return m ? `${+m[1]}년 ${+m[2]}월` : k; };
const dotMonth = (k) => String(k || '').replace('-', '.');

// 자료 파일은 빌드가 만들어요 (scripts/results-hub.mjs). 요청마다 다시 받지 않게 잠깐 들고 있어요.
let INDEX = null;
const shards = new Map();
async function loadJson(env, request, p) {
  try {
    const r = await env.ASSETS.fetch(new URL(p, request.url));
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; }
}
async function getIndex(env, request) {
  if (INDEX) return INDEX;
  const d = await loadJson(env, request, '/data/results/index.json');
  if (d) INDEX = d;
  return INDEX;
}
async function getShard(env, request, p) {
  if (shards.has(p)) return shards.get(p);
  const d = await loadJson(env, request, p);
  if (d) {
    if (shards.size > 12) shards.delete(shards.keys().next().value);
    shards.set(p, d);
  }
  return d;
}

const STYLE = `<style>
.hx-list{list-style:none;margin:0;padding:0}
.hx-list li{border-bottom:1px solid var(--line)}
.hx-list li:last-child{border-bottom:0}
.hx-list a{display:grid;grid-template-columns:1fr auto;gap:2px 12px;padding:11px 2px;text-decoration:none;color:inherit;align-items:center}
.hx-list b{grid-column:1;font-size:14px;font-weight:600;line-height:1.35;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.hx-meta{grid-column:1;font-size:12px;color:var(--muted);line-height:1.3}
.hx-price{grid-column:2;grid-row:1 / span 2;text-align:right;font-size:14px;font-weight:800;white-space:nowrap}
.hx-price em{display:block;font-style:normal;font-size:12px;font-weight:600;color:var(--orange)}
.hx-pager{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin:18px 0 4px}
.hx-pager a,.hx-pager span{min-width:40px;height:40px;padding:0 10px;display:inline-flex;align-items:center;justify-content:center;border:1px solid var(--line);border-radius:10px;text-decoration:none;color:inherit;font-size:14px;background:#fff}
.hx-pager .on{background:var(--ink);border-color:var(--ink);color:#fff;font-weight:700}
.hx-pager .off{opacity:.4}
.hx-pager .gap{border:0;background:transparent;min-width:16px;padding:0}
.hx-tbl{width:100%;border-collapse:collapse;font-size:14px}
.hx-tbl th,.hx-tbl td{padding:9px 6px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap}
.hx-tbl th:first-child,.hx-tbl td:first-child{text-align:left;white-space:normal}
.hx-tbl a{color:inherit;font-weight:600}
.hx-chips{display:flex;flex-wrap:wrap;gap:8px}
.hx-chips a{border:1px solid var(--line);background:#fff;border-radius:999px;padding:8px 14px;text-decoration:none;color:inherit;font-size:14px}
.hx-sum{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:4px 0 2px}
.hx-sum div{border:1px solid var(--line);background:#fff;border-radius:12px;padding:10px}
.hx-sum span{display:block;font-size:12px;color:var(--muted)}
.hx-sum b{font-size:17px;font-weight:900}
</style>`;

let CSSV = '';
function shell({ title, desc, canon, prev, next, robots = 'index,follow', body, ld }) {
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="${esc(robots)}">
<link rel="canonical" href="${esc(SITE + canon)}">
${prev ? `<link rel="prev" href="${esc(SITE + prev)}">` : ''}
${next ? `<link rel="next" href="${esc(SITE + next)}">` : ''}
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${SITE}/og.png">
<meta property="og:type" content="website">
<link rel="alternate" type="application/rss+xml" title="공매24" href="/rss.xml">
<meta name="theme-color" content="#16181D">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/style.css${CSSV ? `?v=${esc(CSSV)}` : ''}">
${STYLE}
${ld ? `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>` : ''}
</head>
<body>
<div class="app">
${body}
<p class="disclaimer">출처: 한국자산관리공사 온비드 공개 입찰결과를 공매24가 정리했어요. 낙찰가·낙찰가율은 공개 자료 그대로이고, 앞으로의 낙찰가를 보장하지 않아요. 입찰 전 반드시 온비드 원문 공고를 확인하세요.<br><a href="/">공매24 홈</a> · <a href="/report">이번 주 주목할 공매</a> · <a href="/stats/">낙찰 통계</a> · <a href="/c/">지역·종류별 모아보기</a> · <a href="/contact">문의·삭제 요청</a></p>
<p class="src-note">데이터 출처: 공공데이터포털(data.go.kr) · 한국자산관리공사(캠코) 온비드 OpenAPI · 국토교통부 실거래가 공개자료<br>물건 사진 출처: 한국자산관리공사 온비드(onbid.co.kr) 공고 원문</p>
</div>
</body>
</html>`;
}

function topbar(back, label) {
  return `<div class="topbar"><a class="icon-btn" href="${esc(back)}" aria-label="뒤로"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></a><span class="topbar-title">${esc(label)}</span><span style="width:44px"></span></div>`;
}

// 한 줄: 물건명 / 지역·개찰일 / 낙찰가·낙찰가율
function rowHtml(r, withSd) {
  const [id, t, sd, sg, price, rate, bid, date, ap] = r;
  const region = [withSd ? sd : '', sg].filter(Boolean).join(' ');
  const meta = [region, date ? `${mmdd(date)} 개찰` : '', bid > 0 ? `${bid}명 입찰` : ''].filter(Boolean).join(' · ');
  return `<li><a href="/item/${esc(id)}"><b>${esc(t)}</b><span class="hx-meta">${esc(meta)}</span><span class="hx-price">${esc(won(price))}${rate > 0 ? `<em>감정가의 ${rate}%</em>` : ''}</span></a></li>`;
}
const listHtml = (rows, withSd = true) => `<ol class="hx-list">${rows.map((r) => rowHtml(r, withSd)).join('')}</ol>`;

function pagerHTML(cur, pages, href, total, per) {
  if (pages <= 1) return '';
  const out = [];
  out.push(cur > 1 ? `<a href="${esc(href(cur - 1))}" rel="prev">이전</a>` : '<span class="off">이전</span>');
  const want = [...new Set([1, pages, cur - 2, cur - 1, cur, cur + 1, cur + 2])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  let last = 0;
  for (const n of want) {
    if (n - last > 1) out.push('<span class="gap">…</span>');
    out.push(n === cur ? `<span class="on" aria-current="page">${n}</span>` : `<a href="${esc(href(n))}">${n}</a>`);
    last = n;
  }
  out.push(cur < pages ? `<a href="${esc(href(cur + 1))}" rel="next">다음</a>` : '<span class="off">다음</span>');
  const from = (cur - 1) * per + 1, to = Math.min(cur * per, total);
  return `<nav class="hx-pager" aria-label="쪽 이동">${out.join('')}</nav><p class="muted small" style="text-align:center">${num(from)}~${num(to)}번째 · 전체 ${num(total)}건 · ${num(cur)}/${num(pages)}쪽</p>`;
}

function crumbs(items) {
  return { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.name, item: SITE + x.url })) };
}

const notFound = (what) => shell({
  title: '낙찰 결과를 찾을 수 없어요 | 공매24',
  desc: '주소가 바뀌었거나 없는 목록이에요.',
  canon: '/results', robots: 'noindex,follow',
  body: `${topbar('/results', '낙찰 결과')}
<header class="report-hero"><span>찾을 수 없음</span><h1>이 목록은 없어요</h1><p>${esc(what || '주소가 바뀌었거나 끝난 목록이에요.')}</p></header>
<section class="card-block"><h2>이쪽에서 찾아보세요</h2><div class="hx-chips"><a href="/results">낙찰 결과 전체</a><a href="/">지금 입찰할 수 있는 공매</a><a href="/report">이번 주 주목할 공매</a><a href="/stats/">낙찰 통계</a></div></section>`
});

export async function onRequest(context) {
  const { request, env, params } = context;
  const method = request.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });

  const url = new URL(request.url);
  const pathname = url.pathname;
  // 경로는 주소에서 직접 읽어요. [[path]] 매개변수는 여러 칸일 때 배열로 오기도 해서
  // (배포 뒤 /results/2026-12/page/2 가 404가 됐어요) 주소 한 곳만 기준으로 삼아요.
  const rawPath = Array.isArray(params && params.path) ? params.path.join('/') : String((params && params.path) || '');
  const raw = (decodeURIComponent(pathname.replace(/^\/results\/?/i, '')) || decodeURIComponent(rawPath))
    .replace(/\/{2,}/g, '/').replace(/^\/+/, '').replace(/\/+$/, '');
  // .html·끝 슬래시 주소는 정본(확장자·슬래시 없음) 주소로 모아요.
  if (/\.html$/i.test(pathname) || (pathname.length > 1 && pathname.endsWith('/'))) {
    const clean = pathname.replace(/\.html$/i, '').replace(/\/+$/, '');
    if (clean !== pathname) return new Response(null, { status: 308, headers: { Location: clean + url.search, 'Cache-Control': 'public, max-age=86400' } });
  }

  const html = (body, status = 200, cache = 'public, max-age=600') => new Response(method === 'HEAD' ? null : body, {
    status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': cache }
  });

  const index = await getIndex(env, request);
  if (!index) {
    return new Response('자료를 준비하고 있어요. 잠시 뒤 다시 열어 주세요.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '120', 'X-Robots-Tag': 'noindex' } });
  }
  CSSV = index.assetV || '';
  const per = index.page || 100;
  const empty = !index.total;

  // 1) 전체 허브
  if (!raw) {
    const first = index.months[index.months.length - 1], lastM = index.months[0];
    const span = first && lastM ? `${dotMonth(first.k)} ~ ${dotMonth(lastM.k)}` : '';
    const title = `공매 낙찰 결과 전체 보기 — 월별·지역별 ${num(index.total)}건 | 공매24`;
    const desc = `온비드 공매 낙찰 결과 ${num(index.total)}건을 달별·시·도별로 모았어요. 물건별 낙찰가, 감정가 대비 낙찰가율, 입찰자 수를 보고 바로 물건 페이지로 이어져요. (${span})`;
    const body = `${topbar('/', '낙찰 결과')}
<header class="report-hero"><span>온비드 공매 · ${esc(span)}</span><h1>공매 낙찰 결과<br>${num(index.total)}건</h1><p>지난 1년 동안 온비드 공매에서 팔린 물건을 달별·지역별로 모았어요. 물건을 누르면 낙찰가·경쟁률·주변 시세를 볼 수 있어요.</p></header>
<section class="card-block">
<h2>최근 낙찰</h2>
${empty ? '<p class="muted small">아직 모은 낙찰 결과가 없어요.</p>' : listHtml(index.latest)}
${lastM ? `<div class="hx-chips" style="margin-top:12px"><a href="/results/${esc(lastM.k)}">${esc(monthLabel(lastM.k))} 낙찰 결과 모두 보기 (${num(lastM.n)}건)</a></div>` : ''}
</section>
<section class="card-block"><h2>달별 낙찰 결과</h2>
<div style="overflow-x:auto"><table class="hx-tbl"><thead><tr><th>달</th><th>낙찰</th><th>낙찰가율(중간값)</th></tr></thead><tbody>
${index.months.map((m) => `<tr><td><a href="/results/${esc(m.k)}">${esc(monthLabel(m.k))}</a></td><td>${num(m.n)}건</td><td>${m.med ? `${m.med}%` : '-'}</td></tr>`).join('')}
</tbody></table></div>
<p class="muted small">낙찰가율은 감정가 대비 낙찰가의 가운데 값이에요. 달을 누르면 그달 낙찰 결과가 쪽별로 나와요.</p></section>
<section class="card-block"><h2>지역별 낙찰 결과</h2>
<div style="overflow-x:auto"><table class="hx-tbl"><thead><tr><th>지역</th><th>낙찰</th><th>낙찰가율(중간값)</th></tr></thead><tbody>
${index.sidos.map((s) => `<tr><td><a href="/results/${esc(s.slug)}">${esc(s.name)}</a></td><td>${num(s.n)}건</td><td>${s.med ? `${s.med}%` : '-'}</td></tr>`).join('')}
</tbody></table></div>
<p class="muted small">시·도를 알 수 없는 동산·차량 낙찰 ${num(Math.max(0, index.total - index.sidos.reduce((n, s) => n + s.n, 0)))}건은 달별 목록에 들어 있어요.</p></section>
${index.high.length ? `<section class="card-block"><h2>감정가보다 비싸게 팔린 낙찰</h2>${listHtml(index.high)}<p class="muted small">감정가의 100%가 넘는 값에 낙찰된 물건이에요. 경쟁이 몰리면 이렇게 팔리기도 해요.</p></section>` : ''}
${index.low.length ? `<section class="card-block"><h2>감정가 절반 아래로 팔린 낙찰</h2>${listHtml(index.low)}<p class="muted small">여러 번 유찰돼 최저가가 내려간 물건이 많아요. 싸게 산 만큼 명도·수리 비용이 들 수 있어요.</p></section>` : ''}
<section class="card-block"><h2>우리 동네 새 공매, 알림으로 받기</h2><p class="muted small">지역과 예산만 고르면 조건에 맞는 새 물건이 나올 때 알려 드려요. 무료이고 가입이 필요 없어요.</p><a class="btn-primary" href="/#alert">내 동네 알림 받기</a></section>
<section class="card-block"><h2>이 목록은 이렇게 만들었어요</h2>
<ul class="muted small" style="padding-left:18px;line-height:1.7">
<li>한국자산관리공사 온비드의 공개 입찰결과를 매시간 받아 정리해요. 낙찰된 것만 넣고, 유찰된 물건은 넣지 않아요.</li>
<li>낙찰가율은 감정가 대비 낙찰가예요. 100%를 넘으면 감정가보다 비싸게 팔린 것이에요.</li>
<li>지난 결과는 약 1년치를 모아 두고, 오래된 것부터 하나씩 정리해 빠져요.</li>
</ul>
<div class="hx-chips" style="margin-top:12px"><a href="/">지금 입찰할 수 있는 공매</a><a href="/stats/year">최근 1년 낙찰 통계</a><a href="/guide">공매 처음이라면</a><a href="/guides/">공매 가이드 전체</a></div></section>`;
    return html(shell({
      title, desc, canon: '/results', body,
      ld: [crumbs([{ name: '공매24', url: '/' }, { name: '낙찰 결과', url: '/results' }])]
    }), 200, 'public, max-age=900, s-maxage=1800');
  }

  // 2) 달별
  let m = /^(\d{4}-\d{2})$/.exec(raw);
  let s = /^([a-z][a-z-]*)$/.exec(raw);
  let page = 1;
  const pm = /^(\d{4}-\d{2})\/page\/(\d{1,4})$/.exec(raw);
  const ps = /^([a-z][a-z-]*)\/page\/(\d{1,4})$/.exec(raw);
  if (pm) { m = [pm[0], pm[1]]; page = Number(pm[2]); }
  if (ps) { s = [ps[0], ps[1]]; page = Number(ps[2]); }

  if (m) {
    const k = m[1];
    const meta = index.months.find((x) => x.k === k);
    if (!meta) return html(notFound('없는 달이에요. 낙찰 결과 전체에서 달을 골라 주세요.'), 404, 'public, max-age=300');
    if (!Number.isFinite(page) || page < 1 || page > meta.p) return html(notFound('없는 쪽이에요.'), 404, 'public, max-age=300');
    if (page === 1 && pm) return new Response(null, { status: 308, headers: { Location: `/results/${k}${url.search}`, 'Cache-Control': 'public, max-age=86400' } });
    const data = await getShard(env, request, `/data/results/m/${k}.json`);
    if (!data) return new Response('자료를 준비하고 있어요.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '120' } });
    const rows = data.rows.slice((page - 1) * per, page * per);
    const href = (n) => (n === 1 ? `/results/${k}` : `/results/${k}/page/${n}`);
    const canon = href(page);
    const label = monthLabel(k);
    const prevM = index.months[index.months.findIndex((x) => x.k === k) + 1];
    const nextM = index.months[index.months.findIndex((x) => x.k === k) - 1];
    const title = `${label} 공매 낙찰 결과 ${num(meta.n)}건 — 낙찰가·낙찰가율${page > 1 ? ` (${page}쪽)` : ''} | 공매24`;
    const desc = `${ymd(meta.first)}부터 ${ymd(meta.last)}까지 온비드 공매 낙찰 ${num(meta.n)}건${meta.med ? `, 낙찰가율 중간값 ${meta.med}%` : ''}. 물건별 낙찰가와 감정가 대비 비율, 입찰자 수를 볼 수 있어요.`;
    const body = `${topbar('/results', '낙찰 결과 · 달별')}
<header class="report-hero"><span>${esc(label)} · 낙찰 ${num(meta.n)}건</span><h1>${esc(label)}<br>공매 낙찰 결과</h1><p>${esc(`${ymd(meta.first)} ~ ${ymd(meta.last)} 개찰`)}${meta.med ? ` · 낙찰가율 중간값 ${meta.med}%` : ''}</p></header>
<section class="card-block">
<h2>${page === 1 ? '낙찰 결과' : `${page}쪽`} <span class="muted small">(전체 ${num(meta.n)}건)</span></h2>
${listHtml(rows)}
${pagerHTML(page, meta.p, href, meta.n, per)}
</section>
<section class="card-block"><h2>다른 달</h2><div class="hx-chips">
${prevM ? `<a href="/results/${esc(prevM.k)}">이전 달 ${esc(monthLabel(prevM.k))}</a>` : ''}
${nextM ? `<a href="/results/${esc(nextM.k)}">다음 달 ${esc(monthLabel(nextM.k))}</a>` : ''}
<a href="/results">달·지역 전체 보기</a>
</div></section>
<section class="card-block"><h2>지역별로 보기</h2><div class="hx-chips">${index.sidos.slice(0, 8).map((x) => `<a href="/results/${esc(x.slug)}">${esc(x.name)} ${num(x.n)}건</a>`).join('')}<a href="/guides/">공매 가이드</a></div></section>`;
    return html(shell({
      title, desc, canon, prev: page > 1 ? href(page - 1) : null, next: page < meta.p ? href(page + 1) : null, body,
      ld: [crumbs([{ name: '공매24', url: '/' }, { name: '낙찰 결과', url: '/results' }, { name: `${label} 낙찰 결과`, url: href(1) }]),
        { '@context': 'https://schema.org', '@type': 'ItemList', name: `${label} 공매 낙찰 결과`, numberOfItems: rows.length, itemListElement: rows.map((r, i) => ({ '@type': 'ListItem', position: (page - 1) * per + i + 1, url: `${SITE}/item/${r[0]}`, name: r[1] })) }]
    }));
  }

  // 3) 시·도별
  if (s) {
    const slug = s[1];
    const meta = index.sidos.find((x) => x.slug === slug);
    if (!meta) return html(notFound('없는 지역이에요. 낙찰 결과 전체에서 지역을 골라 주세요.'), 404, 'public, max-age=300');
    if (!Number.isFinite(page) || page < 1 || page > meta.p) return html(notFound('없는 쪽이에요.'), 404, 'public, max-age=300');
    if (page === 1 && ps) return new Response(null, { status: 308, headers: { Location: `/results/${slug}${url.search}`, 'Cache-Control': 'public, max-age=86400' } });
    const data = await getShard(env, request, `/data/results/r/${slug}.json`);
    if (!data) return new Response('자료를 준비하고 있어요.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '120' } });
    const rows = data.rows.slice((page - 1) * per, page * per);
    const href = (n) => (n === 1 ? `/results/${slug}` : `/results/${slug}/page/${n}`);
    const canon = href(page);
    const name = meta.name;
    const i0 = index.sidos.findIndex((x) => x.slug === slug);
    const title = `${name} 공매 낙찰 결과 ${num(meta.n)}건 — 낙찰가·낙찰가율${page > 1 ? ` (${page}쪽)` : ''} | 공매24`;
    const desc = `${name}에서 온비드 공매로 팔린 물건 ${num(meta.n)}건${meta.med ? `, 낙찰가율 중간값 ${meta.med}%` : ''}. 낙찰가와 감정가 대비 비율, 입찰자 수를 보고 물건 페이지로 이어져요.`;
    const body = `${topbar('/results', '낙찰 결과 · 지역별')}
<header class="report-hero"><span>${esc(name)} · 낙찰 ${num(meta.n)}건</span><h1>${esc(name)}<br>공매 낙찰 결과</h1><p>${meta.med ? `낙찰가율 중간값 ${meta.med}% · ` : ''}최근 개찰 ${esc(ymd(meta.last))}</p></header>
<section class="card-block">
<h2>${page === 1 ? '낙찰 결과' : `${page}쪽`} <span class="muted small">(전체 ${num(meta.n)}건)</span></h2>
${listHtml(rows, false)}
${pagerHTML(page, meta.p, href, meta.n, per)}
</section>
<section class="card-block"><h2>다른 지역</h2><div class="hx-chips">
${index.sidos.filter((_, i) => i !== i0).slice(0, 10).map((x) => `<a href="/results/${esc(x.slug)}">${esc(x.name)} ${num(x.n)}건</a>`).join('')}
<a href="/results">전체 보기</a>
</div></section>
<section class="card-block"><h2>지금 입찰할 수 있는 공매</h2><div class="hx-chips"><a href="/">부동산 전체</a><a href="/c/">지역·종류별 모아보기</a><a href="/guides/">공매 가이드</a><a href="/">첫 화면</a></div></section>`;
    return html(shell({
      title, desc, canon, prev: page > 1 ? href(page - 1) : null, next: page < meta.p ? href(page + 1) : null, body,
      ld: [crumbs([{ name: '공매24', url: '/' }, { name: '낙찰 결과', url: '/results' }, { name: `${name} 낙찰 결과`, url: href(1) }]),
        { '@context': 'https://schema.org', '@type': 'ItemList', name: `${name} 공매 낙찰 결과`, numberOfItems: rows.length, itemListElement: rows.map((r, i) => ({ '@type': 'ListItem', position: (page - 1) * per + i + 1, url: `${SITE}/item/${r[0]}`, name: r[1] })) }]
    }));
  }

  return html(notFound('주소를 다시 확인해 주세요.'), 404, 'public, max-age=300');
}

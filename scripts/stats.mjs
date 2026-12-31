// 공매 낙찰 통계 리포트 (공매24 집계)
// 낙찰 결과 보관소(.cache/archive.json → data/arc)를 기준으로
//  - /stats/weekly : 최근 7일(어제까지) 주간판, 직전 7일과 비교
//  - /stats/YYYY-MM : 지난달 월간판 (2026-12부터, 달이 끝난 다음 날 자동 생성 → 첫 월간판 2027-01-01)
//  - /stats/ : 모아보기
// 언론·블로그가 그대로 인용할 수 있게 '요약 3줄'과 출처 문구를 함께 넣어요.

const FIRST_MONTH = '2026-11'; // 12-08: 지난 낙찰 거슬러 받기로 11월 자료가 차서 11월판부터 열어요
const MIN_N = 5; // 이보다 적으면 비율을 보여 주지 않아요(표본 적음)

const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };
// 받침에 맞는 조사 고르기: josa('경기', '이', '가') → '경기가'
const hasJong = (w) => { const c = String(w).trim().slice(-1).charCodeAt(0); return c >= 0xac00 && c <= 0xd7a3 ? (c - 0xac00) % 28 !== 0 : false; };
const josa = (w, a, b) => `${w}${hasJong(w) ? a : b}`;
const ymd = (t) => new Date(t).toISOString().slice(0, 10);

function rowsOf(arc) {
  const out = [];
  for (const [id, a] of Object.entries(arc)) {
    const r = a.r; if (!r || !r[3]) continue;
    const failed = Boolean(r[4]);
    out.push({ id, t: String(a.t || '').replace(/전남광주통합\s*특별시|전남광주통합/g, '전남·광주'), price: r[0] || 0, d: String(r[3]).slice(0, 10), c: a.c || '', sd: a.sd || '', failed, bf: !!a.bf, rate: !failed && r[1] > 0 && r[1] < 1000 ? r[1] : null, bid: !failed && r[2] > 0 ? r[2] : null });
  }
  return out;
}

function summarize(rows) {
  // 거슬러 받은 지난 결과(bf)는 낙찰만 있어서 유찰률 계산에서는 빼요(건수·낙찰가율·경쟁률에는 넣어요).
  const base = rows.filter((x) => !x.bf);
  const n = rows.length;
  const sold = rows.filter((x) => !x.failed);
  const rates = sold.map((x) => x.rate).filter((v) => v != null);
  const bids = sold.map((x) => x.bid).filter((v) => v != null);
  return {
    n, sold: sold.length, failed: base.filter((x) => x.failed).length,
    rate: rates.length >= MIN_N ? median(rates) : null,
    bid: bids.length >= MIN_N ? Math.round(bids.reduce((s, v) => s + v, 0) / bids.length * 10) / 10 : null,
    // 12-11: 거슬러 받은 낙찰(bf)이 섞인 달은 남은 결과가 거의 유찰뿐이라 유찰률이 100%처럼 잘못 나와요 → 결과의 80% 이상이 실시간 자료일 때만 계산
    fail: base.length >= MIN_N && base.length >= n * 0.8 ? Math.round(base.filter((x) => x.failed).length / base.length * 1000) / 10 : null
  };
}

function groupBy(rows, key, nameOf) {
  const m = new Map();
  for (const x of rows) { const k = key(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }
  return [...m.entries()].map(([k, v]) => ({ k, name: nameOf(k), ...summarize(v) })).sort((a, b) => b.n - a.n);
}

function diff(cur, prev, unit) {
  if (cur == null || prev == null) return '';
  const d = Math.round((cur - prev) * 10) / 10;
  if (!d) return '<span class="st-eq">변화 없음</span>';
  return `<span class="${d > 0 ? 'st-up' : 'st-dn'}">${d > 0 ? '▲' : '▼'}${Math.abs(d)}${unit}</span>`;
}

export function buildStats(arc, { SITE = '', esc, CAT_NAME = {}, ASSET_V = '', SRC_KO = '', now = Date.now(), pageIds = null }) {
  const rows = rowsOf(arc);
  const kst = new Date(now + 9 * 3600e3);
  const today = kst.toISOString().slice(0, 10);
  const dayMs = 864e5;
  const t0 = Date.parse(today + 'T00:00:00Z');
  const catName = (k) => CAT_NAME[k] || '분류 정보 없음';
  // 12-13: 온비드 원자료의 '전남광주통합'은 실제 없는 이름이라 화면·인용 요약에는 '전남·광주'로 써요
  const sdName = (k) => (k === '전남광주통합' ? '전남·광주' : k) || '지역 정보 없음';

  const periods = [];
  // 주간판: 어제까지 7일 vs 그 전 7일
  const wEnd = ymd(t0 - dayMs), wStart = ymd(t0 - 7 * dayMs), pEnd = ymd(t0 - 8 * dayMs), pStart = ymd(t0 - 14 * dayMs);
  periods.push({ slug: 'weekly', kind: '주간', label: `${wStart.slice(5).replace('-', '/')}~${wEnd.slice(5).replace('-', '/')}`, title: '주간 공매 낙찰 통계', start: wStart, end: wEnd, pStart, pEnd, prevLabel: '직전 7일' });
  // 월간판: 끝난 달만
  const curMonth = today.slice(0, 7);
  // 12-11: 거슬러 받기로 지난달들이 차고 있어요 → 가장 이른 달(덜 찬 달)만 빼고 다 열어요. 그 다음 달은 전월 비교를 하지 않아요.
  const allMonths = [...new Set(rows.map((x) => x.d.slice(0, 7)))].sort();
  const partial = allMonths[0] && allMonths[0] < FIRST_MONTH ? allMonths[0] : '';
  const months = allMonths.filter((m) => m > partial && m < curMonth && (m >= FIRST_MONTH || rows.filter((x) => x.d.startsWith(m)).length >= 100));
  for (const m of months) {
    const [y, mo] = m.split('-').map(Number);
    const last = new Date(Date.UTC(y, mo, 0)).toISOString().slice(0, 10);
    const pm = new Date(Date.UTC(y, mo - 2, 1)).toISOString().slice(0, 7);
    const plast = new Date(Date.UTC(y, mo - 1, 0)).toISOString().slice(0, 10);
    const noPrev = !months.includes(pm) && pm < FIRST_MONTH; // 전월이 덜 찬 달이면 비교하지 않아요
    periods.push({ slug: m, kind: '월간', label: `${y}년 ${mo}월`, title: `${y}년 ${mo}월 공매 낙찰 통계`, start: `${m}-01`, end: last, pStart: noPrev ? '9999' : `${pm}-01`, pEnd: plast, prevLabel: '전월' });
  }
  // 12-13: 1년치 거슬러 받기가 끝나서 '최근 1년' 연간판을 열어요(언론·블로그 인용용). 월별 추이 표를 함께 넣어요.
  const yStart = ymd(t0 - 365 * dayMs);
  if (rows.filter((x) => x.d >= yStart && x.d <= wEnd).length >= 1000) periods.push({ slug: 'year', kind: '연간', label: `${yStart.slice(2).replace(/-/g, '.')}~${wEnd.slice(2).replace(/-/g, '.')}`, title: '최근 1년 공매 낙찰 통계', start: yStart, end: wEnd, pStart: '9999', pEnd: '0000', prevLabel: '직전 1년' });
  const monthP = periods.filter((P) => P.kind === '월간');

  const files = [];
  const rss = [];
  const head = (title, desc, canon) => `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)} | 공매24</title>
<meta name="description" content="${esc(desc)}">
${SITE ? `<link rel="canonical" href="${esc(SITE + canon)}">` : ''}
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${SITE ? esc(SITE) + '/og.png' : '/og.png'}">
<link rel="alternate" type="application/rss+xml" title="공매24" href="/rss.xml">
<meta name="theme-color" content="#16181D">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/style.css?v=${ASSET_V}">
<style>
.st-table{width:100%;border-collapse:collapse;font-size:14px}
.st-table th,.st-table td{padding:8px 6px;border-bottom:1px solid rgba(127,127,127,.2);text-align:right;white-space:nowrap}
.st-table th:first-child,.st-table td:first-child{text-align:left;white-space:normal}
.st-wrap{overflow-x:auto}
.st-up{color:#E5484D;font-size:12px}.st-dn{color:#555;font-size:12px}.st-eq{opacity:.6;font-size:12px}
.st-sum{margin:0;padding-left:18px;line-height:1.7}
.st-kpi{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin:12px 0}
.st-kpi div{border:1px solid rgba(127,127,127,.25);border-radius:12px;padding:10px}
.st-kpi b{display:block;font-size:20px}
.st-cite{font-size:13px;opacity:.8}
.st-cases{list-style:none;margin:0;padding:0}
.st-cases li{border-bottom:1px solid rgba(127,127,127,.2)}
.st-cases a{display:flex;justify-content:space-between;gap:8px;padding:9px 0;color:inherit;text-decoration:none;font-size:14px}
.st-cases a span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.st-cases b{white-space:nowrap;font-weight:600}
</style>
</head>
<body>
<div class="app">
<div class="topbar">
<a class="icon-btn" href="/stats/" aria-label="통계 모아보기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></a>
<span class="topbar-title">공매 낙찰 통계</span>
<span style="width:44px"></span>
</div>`;
  const foot = `<p class="disclaimer">출처: 공매24 집계(한국자산관리공사 온비드 공개 입찰결과를 공매24가 모아 계산). 공매24가 받은 결과만 모은 것이라 전체 공매와 다를 수 있는 참고 자료예요. 온비드에서 나중에 받아 온 지난 결과는 낙찰만 있어 유찰률 계산에서 뺐어요. 낙찰가율은 감정가 대비 낙찰가의 중앙값, 경쟁률은 낙찰된 물건의 평균 입찰자 수, 유찰률은 결과가 나온 회차 중 유찰 비율이에요.<br><a href="/">공매24 홈</a> · <a href="/about">사이트 소개</a> · <a href="/contact">문의·삭제 요청</a> · <a href="/terms">이용약관·면책</a> · <a href="/privacy">개인정보처리방침</a></p>
${SRC_KO}
</div>
</body>
</html>`;

  // 2027-01-01: 한쪽 기간만 유찰까지 모은 자료면(예: 26년 12월 vs 낙찰만 있는 11월) '결과 건수' 증감이 부풀어 보여서 비교하지 않아요
  let cmpN = true;
  const pct = (v) => (v == null ? '<span class="st-eq">표본 적음</span>' : `${v}%`);
  const num = (v) => (v == null ? '<span class="st-eq">-</span>' : `${v}`);
  // 12-13: 유찰 자료가 없는 기간(거슬러 받은 낙찰만 있는 달)은 '표본 적음'만 줄줄이 보이지 않게 유찰률 칸을 빼요
  const table = (title, cur, prevMap, prevLabel) => { const hasFail = cur.filter((g) => g.fail != null).length * 2 >= cur.length; return `<section class="card-block"><h2>${esc(title)}</h2><div class="st-wrap"><table class="st-table"><thead><tr><th>구분</th><th>결과 건수</th><th>낙찰가율</th><th>경쟁률</th>${hasFail ? '<th>유찰률</th>' : ''}</tr></thead><tbody>
${cur.map((g) => { const p0 = prevMap.get(g.k); const p = p0 && p0.n >= MIN_N ? p0 : {}; return `<tr><td>${esc(g.name)}</td><td>${g.n.toLocaleString('ko-KR')}건<br>${cmpN ? diff(g.n, p.n, '건') : ''}</td><td>${pct(g.rate)}<br>${diff(g.rate, p.rate, '%p')}</td><td>${g.bid == null ? num(null) : `${g.bid}명`}<br>${diff(g.bid, p.bid, '명')}</td>${hasFail ? `<td>${pct(g.fail)}<br>${diff(g.fail, p.fail, '%p')}</td>` : ''}</tr>`; }).join('\n')}
</tbody></table></div>${hasFail ? '' : '<p class="muted small">이 기간은 유찰 자료가 모자라 유찰률 칸을 뺐어요.</p>'}<p class="muted small">${prevMap.size ? `아래 작은 글씨는 ${esc(prevLabel)} 대비 변화예요.${cmpN ? '' : ` ${esc(prevLabel)}은 낙찰 결과만 모아서 결과 건수는 비교하지 않았어요.`}` : `${esc(prevLabel)} 자료가 덜 차서 비교하지 않았어요.`}</p></section>`; };

  // 이 기간 낙찰 사례: 낙찰 결과 페이지가 있는 것만 링크(최근 순 30건) — '공매 낙찰가' 검색과 결과 페이지 발견용
  const wonK = (v) => { v = Number(v) || 0; if (v >= 1e8) { const e = Math.floor(v / 1e8), m = Math.round((v % 1e8) / 1e4); return `${e}억${m ? ' ' + m.toLocaleString('ko-KR') + '만' : ''}원`; } return v >= 1e4 ? `${Math.round(v / 1e4).toLocaleString('ko-KR')}만원` : `${v.toLocaleString('ko-KR')}원`; };
  const casesHtml = (cur, lim = 30) => {
    const list = cur.filter((x) => !x.failed && x.price && x.t && (!pageIds || pageIds.has(x.id))).sort((a, b) => b.d.localeCompare(a.d) || b.price - a.price).slice(0, lim);
    if (!list.length) return '';
    return `<section class="card-block"><h2>이 기간 낙찰 사례 (최근 ${list.length}건)</h2><ul class="st-cases">${list.map((x) => `<li><a href="/item/${esc(x.id)}"><span>${esc(x.d.slice(5).replace('-', '/'))} · ${esc(x.t)}</span><b>${wonK(x.price)}${x.rate ? ` · ${x.rate}%` : ''}</b></a></li>`).join('')}</ul><p class="muted small">금액은 낙찰가, %는 감정가 대비 낙찰가율이에요. 누르면 물건별 낙찰 결과를 볼 수 있어요.</p></section>`;
  };
  // 연간판: 월별 추이(건수·낙찰가율·경쟁률)
  const trendHtml = (cur) => {
    const ms = [...new Set(cur.map((x) => x.d.slice(0, 7)))].sort();
    const tr = ms.map((m) => { const g = summarize(cur.filter((x) => x.d.startsWith(m))); const [y, mo] = m.split('-'); return `<tr><td>${monthP.some((P) => P.slug === m) ? `<a href="/stats/${m}">${y.slice(2)}년 ${+mo}월</a>` : `${y.slice(2)}년 ${+mo}월`}</td><td>${g.sold.toLocaleString('ko-KR')}건</td><td>${pct(g.rate)}</td><td>${g.bid == null ? num(null) : `${g.bid}명`}</td></tr>`; }).join('');
    return `<section class="card-block"><h2>월별 추이</h2><div class="st-wrap"><table class="st-table"><thead><tr><th>달</th><th>낙찰 건수</th><th>낙찰가율</th><th>경쟁률</th></tr></thead><tbody>${tr}</tbody></table></div><p class="muted small">처음과 마지막 달은 일부 날짜만 들어 있어요. 공매24가 모은 낙찰만 세었고, 최근 달일수록 더 많이 모였어요. 달 이름을 누르면 그달 통계를 볼 수 있어요.</p></section>`;
  };
  // 월간판: 이전 달·다음 달·연간판으로 가는 길
  const monthNav = (slug) => {
    const i = monthP.findIndex((P) => P.slug === slug); const a = monthP[i - 1], b = monthP[i + 1];
    const yr = periods.find((P) => P.kind === '연간');
    const li = [a ? `<li><a href="/stats/${a.slug}">이전 달: ${esc(a.label)}</a></li>` : '', b ? `<li><a href="/stats/${b.slug}">다음 달: ${esc(b.label)}</a></li>` : '', yr ? '<li><a href="/stats/year">최근 1년 통계 한눈에 보기</a></li>' : ''].join('');
    return li ? `<section class="card-block"><h2>다른 달 통계</h2><ul>${li}</ul></section>` : '';
  };
  for (const P of periods) {
    const cur = rows.filter((x) => x.d >= P.start && x.d <= P.end);
    const prev = rows.filter((x) => x.d >= P.pStart && x.d <= P.pEnd);
    if (prev.length < 30) prev.length = 0; // 비교 기간 자료가 너무 적으면 '변화'를 보이지 않아요
    const all = summarize(cur), pall = prev.length ? summarize(prev) : {};
    cmpN = !prev.length || (all.fail == null) === (pall.fail == null);
    const lastEmpty = (a) => [...a.filter((g) => g.k), ...a.filter((g) => !g.k)]; // 분류 정보 없는 줄은 맨 아래로
    const byCat = lastEmpty(groupBy(cur, (x) => x.c, catName)), pCat = new Map(groupBy(prev, (x) => x.c, catName).map((g) => [g.k, g]));
    const bySd = lastEmpty(groupBy(cur, (x) => x.sd, sdName).filter((g, i, arr) => !g.k || arr.filter((h) => h.k).indexOf(g) < 12)), pSd = new Map(groupBy(prev, (x) => x.sd, sdName).map((g) => [g.k, g]));
    // 인용용 요약 3줄
    const chg = (a, b, u) => (a != null && b != null && b !== 0 && prev.length >= MIN_N ? ` (${P.prevLabel} ${a - b >= 0 ? '+' : ''}${Math.round((a - b) * 10) / 10}${u})` : '');
    const topBid = byCat.filter((g) => g.bid != null && g.k).sort((a, b) => b.bid - a.bid)[0];
    const topRate = bySd.filter((g) => g.rate != null && g.k).sort((a, b) => b.rate - a.rate)[0];
    const lowRate = bySd.filter((g) => g.rate != null && g.k).sort((a, b) => a.rate - b.rate)[0];
    const rateTxt = all.rate == null ? '표본이 적어 계산하지 않았어요' : `${all.rate}%${chg(all.rate, pall.rate, '%p')}였어요`;
    const failTxt = all.fail == null ? '유찰 자료가 모자라 계산하지 않았어요' : `${all.fail}%${chg(all.fail, pall.fail, '%p')}였어요`;
    const lines = !all.n ? [`${P.label}에는 집계된 공매 결과가 아직 없어요.`, '결과가 들어오면 매시간 자동으로 다시 계산해요.', '지난 기간 통계는 통계 모아보기에서 볼 수 있어요.'] : [
      (all.fail == null ? `${P.label} 온비드 공매 낙찰 ${all.sold.toLocaleString('ko-KR')}건을 모았고(지난 결과는 낙찰된 것만 받아 와서 유찰은 빠져 있어요), 낙찰가율(감정가 대비 중앙값)은 ${rateTxt}.` : `${P.label} 공매 결과 ${all.n.toLocaleString('ko-KR')}건 중 ${all.sold.toLocaleString('ko-KR')}건이 낙찰됐고, 낙찰가율(감정가 대비 중앙값)은 ${rateTxt}.`),
      topBid ? `경쟁이 가장 치열한 종류는 ${josa(topBid.name, '으로', '로')}, 낙찰 1건에 평균 ${topBid.bid}명이 입찰했어요. 전체 유찰률은 ${failTxt}.` : `전체 유찰률은 ${failTxt}.`,
      topRate && lowRate && topRate.k !== lowRate.k ? `지역별 낙찰가율은 ${josa(topRate.name, '이', '가')} ${topRate.rate}%로 가장 높고, ${josa(lowRate.name, '이', '가')} ${lowRate.rate}%로 가장 낮았어요.` : '지역별 낙찰가율은 표본이 적은 지역이 많아 표에서 확인해 주세요.'
    ];
    const canon = `/stats/${P.slug}`;
    const title = `${P.title} (${P.label}) - 낙찰가율·경쟁률·${P.kind === '연간' ? '월별 추이' : '유찰률'}`;
    const desc = `${P.label} 온비드 공매 낙찰 결과 ${all.n.toLocaleString('ko-KR')}건을 공매24가 집계했어요. 지역·종류별 낙찰가율, 낙찰 건수, 경쟁률, 유찰률${P.kind === '연간' ? '과 월별 추이' : `과 ${P.prevLabel} 대비 변화`}.`;
    const ld = { '@context': 'https://schema.org', '@type': 'Dataset', name: `${P.title} (${P.label})`, description: desc, creator: { '@type': 'Organization', name: '공매24', url: SITE || undefined }, temporalCoverage: `${P.start}/${P.end}`, isAccessibleForFree: true, license: SITE ? SITE + '/terms' : undefined, url: SITE ? SITE + canon : undefined };
    const html = `${head(title, desc, canon)}
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
<header class="report-hero"><span>${esc(P.kind)}판 · ${esc(P.start)} ~ ${esc(P.end)}</span><h1>${esc(P.title)}<br>${esc(P.label)}</h1><p>온비드 공개 입찰결과(공매24에 올라왔던 물건과 온비드에서 받아 온 지난 낙찰 결과)를 모아 계산했어요.</p><button type="button" class="btn-outline share-btn" data-share="${esc(P.title)} ${esc(P.label)} — 공매24 집계">이 통계 공유하기</button></header>
<section class="card-block"><h2>한눈에 보기 (인용용 요약)</h2><ol class="st-sum">${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ol>
<div class="st-kpi"><div>결과 건수<b>${all.n.toLocaleString('ko-KR')}건</b>${cmpN ? diff(all.n, pall.n, '건') : ''}</div><div>낙찰가율<b>${all.rate == null ? '-' : all.rate + '%'}</b>${diff(all.rate, pall.rate, '%p')}</div><div>경쟁률<b>${all.bid == null ? '-' : all.bid + '명'}</b>${diff(all.bid, pall.bid, '명')}</div><div>유찰률<b>${all.fail == null ? '-' : all.fail + '%'}</b>${diff(all.fail, pall.fail, '%p')}</div></div>
<p class="st-cite">인용하실 때: “출처: 공매24 집계(gongmae24.com), 온비드 공개 입찰결과 기준 · ${esc(P.start)}~${esc(P.end)}”</p><button type="button" class="btn-outline share-btn" data-copy="${esc(lines.map((l, i) => `${i + 1}. ${l}`).join('\n') + `\n출처: 공매24 집계(gongmae24.com), 온비드 공개 입찰결과 기준 · ${P.start}~${P.end}`)}">요약 3줄 + 출처 복사하기</button></section>
${table('종류별', byCat, pCat, P.prevLabel)}
${table('지역별 (결과 많은 순 12곳)', bySd, pSd, P.prevLabel)}
${P.kind === '연간' ? trendHtml(cur) : ''}
${casesHtml(cur, P.kind === '주간' ? 30 : 60)}
${P.kind === '월간' ? monthNav(P.slug) : ''}
<section class="card-block"><h2>더 보기</h2><ul><li><a href="/stats/">다른 주·달 통계</a></li><li><a href="/results">낙찰 결과 전체 보기 (달별·지역별)</a></li><li><a href="/">지금 입찰할 수 있는 공매 물건</a></li><li><a href="/guide">처음이라면: 공매 가이드</a></li></ul></section>
${foot}`;
    files.push({ path: `stats/${P.slug}.html`, html });
    rss.push({ title: `[공매24 집계] ${P.title} (${P.label})`, link: canon, date: P.slug === 'weekly' || P.slug === 'year' ? today : ymd(Date.parse(P.end) + dayMs), desc: lines.join(' ') });
    P.n = all.n;
  }
  const idx = `${head('공매 낙찰 통계 리포트 - 주간·월간 낙찰가율 집계', '온비드 공매 낙찰 결과를 공매24가 매주·매월 집계한 통계예요. 지역·종류별 낙찰가율, 경쟁률, 유찰률.', '/stats/')}
<header class="report-hero"><span>공매24 집계</span><h1>공매 낙찰 통계</h1><p>매주 주간판, 매월 1일 지난달 월간판이 자동으로 올라와요.</p></header>
<section class="card-block"><h2>주간판</h2><ul><li><a href="/stats/weekly">최근 7일 (${esc(periods[0].label)}) · 결과 ${periods[0].n.toLocaleString('ko-KR')}건</a></li></ul></section>
${periods.some((P) => P.kind === '연간') ? `<section class="card-block"><h2>연간판</h2><ul><li><a href="/stats/year">${esc(periods.find((P) => P.kind === '연간').label)} · 결과 ${periods.find((P) => P.kind === '연간').n.toLocaleString('ko-KR')}건 · 월별 추이</a></li></ul></section>` : ''}
<section class="card-block"><h2>월간판</h2>${monthP.length ? `<ul>${monthP.slice().reverse().map((P) => `<li><a href="/stats/${esc(P.slug)}">${esc(P.label)} · 결과 ${P.n.toLocaleString('ko-KR')}건</a></li>`).join('')}</ul>` : '<p class="muted small">첫 월간판(2026년 12월)은 2027년 1월 1일에 올라와요.</p>'}</section>
${foot}`;
  files.push({ path: 'stats/index.html', html: idx });
  const urls = ['/stats/', ...periods.map((P) => `/stats/${P.slug}`)];
  return { files, urls, rss, months: monthP.map((P) => P.slug) };
}

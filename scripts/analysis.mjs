// 공매24 '공매 분석' 카테고리 빌드 (/analysis/)
// 글 원고: content/analysis/YYYY-MM-DD-주제.md (형식은 content/analysis/README.md)
// 글쓰기 규칙: ops/analysis-style.md
// 가이드(/guides/)와 같은 머리·꼬리·마크다운 규칙을 써요. 사진 한 줄(![대체 글](/t/사진.jpg "설명"))도 돼요.
import fs from 'node:fs/promises';
import path from 'node:path';
import { esc, parseFront, renderBody, head, topbar, jsonLd, BOTTOM_NAV } from './guides.mjs';
import { SRC_KO } from './sources.mjs';

const FILE_RE = /^(\d{4}-\d{2}-\d{2})-([a-z0-9-]+)\.md$/;
const DEFAULT_GUIDES = ['find-gongmae-items', 'max-bid-formula', 'rights-analysis-basics'];
const kday = (d) => { const [y, m, dd] = String(d).split('-').map(Number); const w = '일월화수목금토'[new Date(Date.UTC(y, m - 1, dd)).getUTCDay()]; return `${y}년 ${m}월 ${dd}일(${w})`; };
const arrow = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
const FOOT = `<a href="/">공매24 홈</a> · <a href="/about">사이트 소개</a> · <a href="/contact">문의·삭제 요청</a> · <a href="/terms">이용약관·면책</a> · <a href="/privacy">개인정보처리방침</a>`;
const EMPTY = `<p class="an-empty"><b>매일 아침 새 분석 글이 올라와요</b>온비드 공매 자료를 바탕으로 주목할 물건과 낙찰 결과를 정리해 드려요.</p>`;

const card = (a) => `<a class="gcard" href="/analysis/${a.slug}">
<span class="gcard-body">
<span class="gcard-cat">${esc(a.topic || '공매 분석')}</span>
<b class="gcard-title">${esc(a.title)}</b>
<span class="gcard-desc">${esc(a.summary[0] || a.description)}</span>
<span class="gcard-meta">${esc(kday(a.date))} · 약 ${a.readMin}분</span>
</span>
</a>`;

function detailPage(a, all, guideMap, { SITE, ASSET_V }) {
  const canonical = `${SITE}/analysis/${a.slug}`;
  const blocks = renderBody(a.body);
  const intro = blocks.filter((b) => b.hat === 'pre');
  const sections = blocks.filter((b) => b.hat === 'h2');
  const idx = all.findIndex((x) => x.slug === a.slug);
  const newer = idx > 0 ? all[idx - 1] : null;
  const older = idx < all.length - 1 ? all[idx + 1] : null;
  const firstImg = (/!\[[^\]]*\]\((\/[^)\s]+)/.exec(a.body) || [])[1];
  const crumbs = {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: '홈', item: `${SITE}/` },
      { '@type': 'ListItem', position: 2, name: '공매 분석', item: `${SITE}/analysis/` },
      { '@type': 'ListItem', position: 3, name: a.title, item: canonical }
    ]
  };
  const article = {
    '@context': 'https://schema.org', '@type': 'Article',
    headline: a.title, description: a.description, inLanguage: 'ko',
    datePublished: `${a.date}T06:00:00+09:00`, dateModified: `${a.updated || a.date}T06:00:00+09:00`,
    mainEntityOfPage: canonical, ...(firstImg ? { image: `${SITE}${firstImg}` } : {}),
    author: { '@type': 'Organization', name: '공매24' }, publisher: { '@type': 'Organization', name: '공매24' }
  };
  const sumHtml = a.summary.length ? `<section class="g-sum" aria-label="3줄 요약"><b>3줄 요약</b><ol>${a.summary.map((x) => `<li>${esc(x)}</li>`).join('')}</ol></section>` : '';
  const toc = sections.filter((s) => !/^(참고한 자료|자료 출처)$/.test(s.heading));
  const tocHtml = toc.length > 2 ? `<details class="toc-fold"><summary>목차 ${toc.length}개</summary><nav class="toc" aria-label="목차">${toc.map((s) => `<a href="#${s.id}">${esc(s.heading)}</a>`).join('')}</nav></details>` : '';
  const body = [
    ...intro.map((b, i) => `<article class="article"${i === 0 ? ' id="intro"' : ''}>\n${b.html}\n</article>`),
    ...sections.map((s) => `<article class="article">\n<h2 id="${s.id}">${esc(s.heading)}</h2>\n${s.html}\n</article>`)
  ].join('\n');
  // 다음에 읽을 글 4편: 같은 주제의 다른 분석 글 먼저(최대 2편), 나머지는 관련 가이드
  const others = all.filter((x) => x.slug !== a.slug);
  const relA = [...others.filter((x) => x.topic === a.topic), ...others.filter((x) => x.topic !== a.topic)].slice(0, 2)
    .map((x) => ({ href: `./${x.slug}`, title: x.title }));
  const relG = (a.guides.length ? a.guides : DEFAULT_GUIDES).map((s) => guideMap.get(s)).filter(Boolean)
    .map((g) => ({ href: `/guides/${g.slug}`, title: g.title }));
  const rel = [...relA, ...relG].slice(0, 4);
  const relHtml = rel.length ? `<nav class="guide-links" aria-label="다음에 읽을 글" style="margin:14px 16px 0">
<b style="display:block;margin:0 0 6px;font-size:15px">다음에 읽을 글 ${rel.length}편</b>
${rel.map((r) => `<a href="${r.href}">${esc(r.title)}${arrow}</a>`).join('\n')}
</nav>` : '';
  const tagHtml = a.tags.length ? `<p class="a-src" aria-label="태그">태그: ${a.tags.map((t) => '#' + esc(t.replace(/\s+/g, ''))).join(' ')}</p>` : '';
  const pager = (newer || older) ? `<nav class="guide-pager" aria-label="이전·다음 분석">
${older ? `<a class="prev" href="./${older.slug}"><small>← 이전 분석</small><b>${esc(older.title)}</b></a>` : '<span></span>'}
${newer ? `<a class="next" href="./${newer.slug}"><small>다음 분석 →</small><b>${esc(newer.title)}</b></a>` : ''}
</nav>` : '';

  return `${head({ title: a.title, desc: a.description, canonical, SITE, ASSET_V, extra: jsonLd(crumbs) + '\n' + jsonLd(article) + (firstImg ? `\n<meta property="og:image:alt" content="${esc(a.title)}">` : '') }).replace(`content="${SITE}/og.png"`, firstImg ? `content="${SITE}${firstImg}"` : `content="${SITE}/og.png"`)}
<body>
<div class="app">
${topbar('..', '공매 분석')}
<nav class="crumbs" aria-label="위치"><a href="/">홈</a> <span aria-hidden="true">›</span> <a href="./">공매 분석</a> <span aria-hidden="true">›</span> <span>${esc(a.topic || '분석')}</span></nav>

<header class="guide-hero">
<p class="kicker">공매 분석 · ${esc(a.topic || '공매 분석')} · ${esc(kday(a.date))} · 약 ${a.readMin}분</p>
<h1>${esc(a.title)}</h1>
${sumHtml}
${tocHtml}
</header>

${body}

${a.source ? `<p class="a-src">자료: ${esc(a.source)}</p>` : ''}
${tagHtml}
${relHtml}
${pager}
<nav class="guide-links" aria-label="더 보기" style="margin:14px 16px 0">
<a href="./">공매 분석 전체 보기${arrow}</a>
<a href="/guides/">공매 가이드 전체 보기${arrow}</a>
<a href="/">부동산 공매 물건 보기${arrow}</a>
<a href="/results">실제 낙찰 결과 보기 (달별·지역별)${arrow}</a>
</nav>

<p class="disclaimer">이 글은 온비드 공개 자료를 정리한 참고 정보이며 투자 권유나 법률·세무 자문이 아닙니다. 공고 내용은 바뀔 수 있으니 입찰 전 온비드 원문 공고와 공매재산명세서, 등기부를 꼭 확인하세요.<br>${FOOT}</p>
${SRC_KO}

${BOTTOM_NAV('..', 'analysis')}
</div>
</body>
</html>
`;
}

function listPage(all, { SITE, ASSET_V }) {
  const canonical = `${SITE}/analysis/`;
  const ld = {
    '@context': 'https://schema.org', '@type': 'CollectionPage',
    name: '공매24 공매 분석', url: canonical, inLanguage: 'ko',
    mainEntity: { '@type': 'ItemList', itemListElement: all.map((a, i) => ({ '@type': 'ListItem', position: i + 1, name: a.title, url: `${SITE}/analysis/${a.slug}` })) }
  };
  // 달마다 묶어요
  const months = [];
  for (const a of all) {
    const m = a.date.slice(0, 7);
    let g = months.find((x) => x.m === m);
    if (!g) months.push(g = { m, list: [] });
    g.list.push(a);
  }
  const listHtml = all.length
    ? months.map((g) => `<h2 class="glist-h">${Number(g.m.slice(0, 4))}년 ${Number(g.m.slice(5))}월</h2>\n${g.list.map(card).join('\n')}`).join('\n')
    : EMPTY.replace('class="an-empty"', 'class="an-empty" style="margin:4px 0 8px"');
  return `${head({
    title: '공매 분석: 이번 주 온비드 공매 주목 물건·낙찰가·시세 비교',
    desc: '온비드 공매 물건을 매일 아침 정리해요. 이번 주 주목할 아파트 공매, 유찰 물건, 실제 낙찰가와 시세 비교를 한곳에서 보세요.',
    canonical, SITE, ASSET_V, type: 'website', extra: jsonLd(ld) })}
<body>
<div class="app">
${topbar('..', '공매 분석')}
<nav class="crumbs" aria-label="위치"><a href="/">홈</a> <span aria-hidden="true">›</span> <span>공매 분석</span></nav>

<header class="guide-hero">
<p class="kicker">공매24 · 매일 아침 업데이트</p>
<h1>공매 분석</h1>
<p>온비드에 올라온 공매 물건과 낙찰 결과를 숫자로 정리해요. 주목할 물건, 시세 비교, 유찰 물건, 지난주 낙찰가를 날마다 한 편씩 올려요.</p>
<nav class="toc" aria-label="바로 가기"><a href="/guides/">공매 가이드</a><a href="/report">이번 주 주목할 공매</a><a href="/results">낙찰 결과</a><a href="/c/">지역·종류별 모아보기</a></nav>
</header>

<section class="glist">
${listHtml}
</section>

<p class="disclaimer">공매 분석은 온비드 공개 자료를 정리한 참고 정보이며 투자 권유가 아닙니다. 입찰 전 온비드 원문 공고를 꼭 확인하세요.<br>${FOOT}</p>
${SRC_KO}

${BOTTOM_NAV('..', 'analysis')}
</div>
</body>
</html>
`;
}

// ---------- 빌드 진입점 ----------
export async function buildAnalysis({ ROOT, DIST, SITE, ASSET_V, guides }) {
  const SRC = path.join(ROOT, 'content', 'analysis');
  let files = [];
  try { files = (await fs.readdir(SRC)).filter((f) => FILE_RE.test(f)); } catch {}
  const list = [];
  for (const f of files) {
    const [, date, rest] = FILE_RE.exec(f);
    const raw = await fs.readFile(path.join(SRC, f), 'utf8');
    const { meta, body } = parseFront(raw);
    if (!meta.title || String(meta.draft) === 'true') continue;
    const asList = (v) => (Array.isArray(v) ? v : String(v || '').split(',')).map((x) => String(x).trim()).filter(Boolean);
    list.push({
      slug: `${date}-${rest}`, date, updated: String(meta.updated || ''), title: String(meta.title), description: String(meta.description || ''),
      topic: String(meta.topic || ''), source: String(meta.source || ''), guides: asList(meta.guides), tags: asList(meta.tags),
      summary: [meta.summary1, meta.summary2, meta.summary3].filter(Boolean).map(String), body,
      readMin: Math.max(1, Math.round(body.replace(/!\[[^\]]*\]\([^)]*\)|\s|[#>*|`\-]/g, '').length / 500))
    });
  }
  list.sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
  const guideMap = new Map((guides && guides.list ? guides.list : []).map((g) => [g.slug, g]));
  const out = path.join(DIST, 'analysis');
  await fs.mkdir(out, { recursive: true });
  for (const a of list) await fs.writeFile(path.join(out, `${a.slug}.html`), detailPage(a, list, guideMap, { SITE, ASSET_V }));
  await fs.writeFile(path.join(out, 'index.html'), listPage(list, { SITE, ASSET_V }));
  // 첫 화면 '공매 분석' 칸: 최근 3편 (없으면 안내 문구 그대로)
  for (const f of ['index.html', 'goods.html']) try {
    const fp = path.join(DIST, f);
    let h = await fs.readFile(fp, 'utf8');
    if (list.length) h = h.replace(/<div class="an-row" id="anRow">[\s\S]*?<\/p><\/div>/, `<div class="an-row" id="anRow">${list.slice(0, 3).map(card).join('')}</div>`);
    await fs.writeFile(fp, h);
  } catch {}
  // 검색창 바로 아래 '오늘의 공매 분석' 띠: 최신 1편 (첫 화면·부동산 화면). 글이 없으면 숨긴 채 둬요.
  if (list.length) {
    const a = list[0];
    const kst = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
    const isNew = a.date >= new Date(Date.now() + 9 * 36e5 - 864e5).toISOString().slice(0, 10);
    const strip = `<a class="an-strip" id="anStrip" href="/analysis/${a.slug}">` +
      `<span class="an-strip-k">${isNew ? '<em>NEW</em>' : ''}${a.date === kst ? '오늘의 공매 분석' : '공매 분석'}</span>` +
      `<b class="an-strip-t">${esc(a.title)}</b>` +
      `<span class="an-strip-m">약 ${a.readMin}분 · 읽기 ›</span></a>`;
    for (const f of ['index.html', 'goods.html']) {
      try {
        const fp = path.join(DIST, f);
        const h = await fs.readFile(fp, 'utf8');
        await fs.writeFile(fp, h.replace('<a class="an-strip" id="anStrip" href="/analysis/" hidden></a>', strip));
      } catch {}
    }
  }
  return {
    count: list.length,
    list: list.map((a) => ({ slug: a.slug, title: a.title, description: a.description, date: a.date, topic: a.topic })),
    urls: [`${SITE}/analysis/`, ...list.map((a) => `${SITE}/analysis/${a.slug}`)]
  };
}

// ---------- 분석 글 재료(data/analysis-brief.json) ----------
// 매일 글을 쓰는 정기 작업이 이 파일의 숫자만 보고 써요(지어내지 않게).
// 사이트에 /data/analysis-brief.json 으로 올라가고, GitHub Actions 산출물(analysis-brief)로도 남겨요.
export async function writeAnalysisBrief({ DIST, items, results, updatedAt, isTrap, catName }) {
  const now = Date.now();
  const DAY = 864e5;
  const G = (it) => it.cat === 'goods' || it.cat === 'car';
  const live = items.filter((it) => it.en && new Date(it.en).getTime() > now);
  const pick = (it) => ({
    id: it.id, url: `/item/${it.id}`, title: it.t, cat: it.cat, kind: catName[it.cat] || it.cat, use: it.use || '',
    sido: it.sd || '', sigungu: it.sgg || '', dong: it.emd || '', prop: it.prop || '',
    appraisal: it.appr ?? null, minBid: it.min ?? null, minRatePct: it.rate ?? null, failCount: it.fails ?? null,
    bidStart: it.st || null, bidEnd: it.en || null, areaM2: it.area ?? null,
    photo: it.big || it.thumb || null, gallery: it.gallery || [],
    market: it.mkt ? { medianPrice: it.mkt.med, samples: it.mkt.n, minBidVsMarketPct: it.mkt.ratio, estimated: !!it.mkt.est, aptName: it.mkt.apt || null } : null,
    recentWinRate: it.rr ? { samples: it.rr.n, medianPctOfAppraisal: it.rr.med } : null,
    risky: !!(isTrap && isTrap(it))
  });
  const within = (t, a, b) => { const x = new Date(t).getTime(); return x >= a && x < b; };
  const re = live.filter((it) => !G(it));
  const closing7 = re.filter((it) => within(it.en, now, now + 7 * DAY));
  const new7 = items.filter((it) => it.st && within(it.st, now - 7 * DAY, now + 1));
  const byCat = (arr) => arr.reduce((m, it) => ((m[catName[it.cat] || it.cat] = (m[catName[it.cat] || it.cat] || 0) + 1), m), {});
  const bySido = (arr) => Object.entries(arr.reduce((m, it) => (it.sd ? ((m[it.sd] = (m[it.sd] || 0) + 1), m) : m), {})).sort((a, b) => b[1] - a[1]).slice(0, 10);
  const res7 = (results || []).filter((r) => r.dt && within(r.dt, now - 7 * DAY, now + 1));
  const resRe7 = res7.filter((r) => !G(r));
  const med = (xs) => { const s = xs.filter((x) => x != null).sort((a, b) => a - b); return s.length ? s[s.length >> 1] : null; };
  const brief = {
    note: '공매24 사이트 데이터(온비드 OpenAPI·국토교통부 실거래가)에서 뽑은 분석 글 재료예요. 금액은 원, 시각은 UTC(ISO). url·photo는 https://gongmae24.com 뒤에 붙이는 경로예요.',
    updatedAt, generatedAt: new Date(now).toISOString(),
    counts: {
      listedNow: live.length, realEstateNow: re.length, goodsCarNow: live.length - re.length,
      newLast7Days: new7.length, newLast7DaysByKind: byCat(new7),
      realEstateClosingNext7Days: closing7.length, closingNext7DaysByKind: byCat(closing7), closingNext7DaysBySido: bySido(closing7)
    },
    closingNext7Days: closing7.filter((it) => !(isTrap && isTrap(it)))
      .sort((a, b) => ((b.mkt ? 1 : 0) - (a.mkt ? 1 : 0)) || ((a.rate ?? 999) - (b.rate ?? 999)))
      .slice(0, 60).map(pick),
    belowMarket: re.filter((it) => it.mkt && it.mkt.ratio && !(isTrap && isTrap(it))).sort((a, b) => a.mkt.ratio - b.mkt.ratio).slice(0, 40).map(pick),
    failedMany: re.filter((it) => (it.fails || 0) >= 2 && !(isTrap && isTrap(it))).sort((a, b) => (b.fails || 0) - (a.fails || 0)).slice(0, 40).map(pick),
    seoulApartments: re.filter((it) => it.sd === '서울특별시' && /아파트/.test(it.use || '') && !(isTrap && isTrap(it))).slice(0, 40).map(pick),
    results7Days: {
      count: res7.length, realEstate: resRe7.length,
      realEstateMedianPctOfAppraisal: med(resRe7.map((r) => r.rate)),
      list: resRe7.sort((a, b) => String(b.dt).localeCompare(String(a.dt))).slice(0, 60).map((r) => ({
        id: r.id, title: r.t, kind: catName[r.cat] || r.cat, use: r.use || '', sido: r.sd || '', sigungu: r.sgg || '',
        appraisal: r.appr ?? null, winPrice: r.price ?? null, winPctOfAppraisal: r.rate ?? null, bidders: r.bidders ?? null,
        failCount: r.fails ?? null, decidedAt: r.dt || null, prop: r.prop || ''
      }))
    }
  };
  await fs.mkdir(path.join(DIST, 'data'), { recursive: true });
  await fs.writeFile(path.join(DIST, 'data', 'analysis-brief.json'), JSON.stringify(brief, null, 1));
  return brief.counts;
}

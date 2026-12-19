// 공매24 공매 가이드 빌드 (content/guides/*.md 수만큼)
// content/guides/*.md (front matter + 본문)을 읽어 dist/guides/index.html 과
// dist/guides/{slug}.html 을 기존 정적 페이지(/guide, /about)와 같은 머리·꼬리·스타일로 만듭니다.
import fs from 'node:fs/promises';
import path from 'node:path';
import { SRC_KO } from './sources.mjs';

const esc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ---------- front matter ----------
function parseFront(md) {
  const m = /^---\n([\s\S]*?)\n---\n?/.exec(md);
  if (!m) return { meta: {}, body: md };
  const meta = {};
  for (const raw of m[1].split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const i = line.indexOf(':');
    if (i < 0) continue;
    const k = line.slice(0, i).trim();
    let v = line.slice(i + 1).trim();
    if (/^\[.*\]$/.test(v)) v = v.slice(1, -1).split(',').map((x) => x.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
    else v = v.replace(/^["']|["']$/g, '');
    meta[k] = v;
  }
  return { meta, body: md.slice(m[0].length) };
}

// ---------- 마크다운(제목·문단·목록·표·인용) → HTML ----------
function inline(s) {
  let t = esc(s);
  t = t.replace(/`([^`]+)`/g, '<code>$1</code>');
  t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  t = t.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, (m, txt, url) => {
    const ext = !/gongmae24\.com/.test(url);
    return `<a href="${url}"${ext ? ' target="_blank" rel="noopener"' : ''}>${txt}</a>`;
  });
  // 사이트 안 링크([글](/guides/...), [모아보기](/c/)): 같은 창에서 열어요
  t = t.replace(/\[([^\]]+)\]\((\/[^)\s]*)\)/g, (m, txt, url) => `<a href="${url}">${txt}</a>`);
  return t;
}

const isBlockStart = (t) => /^(#{2,3}\s|\||>\s?|[-*]\s+|\d+\.\s+|-{3,}$|!\[|:::)/.test(t);

// 사진 한 줄: ![대체 글](/t/사진.jpg "사진 설명") — 사이트 안 사진(/...)이나 https 주소만 받아요
const IMG_LINE = /^!\[([^\]]*)\]\(((?:\/|https:\/\/)[^)\s]+)(?:\s+"([^"]*)")?\)$/;

function renderBody(body) {
  const lines = body.replace(/\r\n/g, '\n').split('\n');
  const blocks = [];         // { hat: 'pre'|'h2', heading, id, html: [] }
  let cur = { hat: 'pre', heading: '', id: '', html: [] };
  let h2n = 0;
  let skip = false;          // '목차' 절은 칩 목록으로 대신 보여 줘요
  let seenH1 = false;

  const flush = () => { if (cur.html.length) blocks.push({ ...cur, html: cur.html.join('\n') }); };
  const push = (h) => cur.html.push(h);

  let i = 0;
  while (i < lines.length) {
    const t = lines[i].trim();
    if (!t) { i++; continue; }

    // 문서 첫 제목(#)은 hero에 이미 있어요
    const h1 = /^#\s+(.*)$/.exec(t);
    if (h1 && !seenH1) { seenH1 = true; i++; continue; }

    const h = /^(#{2,3})\s+(.*)$/.exec(t);
    if (h) {
      const level = h[1].length;
      const text = h[2].trim();
      if (level === 2) {
        flush();
        if (/^목차$/.test(text)) { skip = true; cur = { hat: 'pre', heading: '', id: '', html: [] }; i++; continue; }
        skip = false;
        h2n++;
        cur = { hat: 'h2', heading: text, id: `s${h2n}`, html: [] };
      } else {
        skip = false;
        cur.html.push(`<h3>${inline(text)}</h3>`);
      }
      i++; continue;
    }
    if (skip) { i++; continue; }

    // 표
    if (t.startsWith('|')) {
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(lines[i].trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
        i++;
      }
      const sep = rows[1] && rows[1].every((c) => /^:?-{2,}:?$/.test(c) || c === '');
      const head = sep ? rows[0] : null;
      const bodyRows = sep ? rows.slice(2) : rows;
      const th = head ? `<thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead>` : '';
      const tb = `<tbody>${bodyRows.map((r) => `<tr>${r.map((c) => `<td${/^☐$/.test(c) ? ' class="num"' : ''}>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody>`;
      push(`<div class="gtable"><table>${th}${tb}</table></div>`);
      continue;
    }

    // 막대그래프 (스크립트 없이 HTML로 그려요 — 검색로봇도 숫자를 읽어요)
    // ::: 막대 제목 (단위: %)
    // 차량 | 159
    // 동산 | 98
    // :::
    // 줄 끝에 '| 강조'를 붙이면 그 막대만 진하게, 맨 위 '기준 100'처럼 쓰면 기준선을 그어요.
    const bar = /^:::\s*막대\s*(.*)$/.exec(t);
    if (bar) {
      i++;
      let title = bar[1].trim(), unit = '', ref = null;
      const um = /\(단위:\s*([^)]+)\)\s*$/.exec(title); if (um) { unit = um[1].trim(); title = title.slice(0, um.index).trim(); }
      const rows = [];
      while (i < lines.length && !/^\s*:::\s*$/.test(lines[i])) {
        const l = lines[i].trim(); i++;
        if (!l) continue;
        const rm = /^기준\s+([\d.,]+)/.exec(l); if (rm) { ref = Number(rm[1].replace(/,/g, '')); continue; }
        const p = l.split('|').map((x) => x.trim());
        const v = Number(String(p[1] || '').replace(/,/g, ''));
        if (p[0] && Number.isFinite(v)) rows.push({ k: p[0], v, hi: /강조/.test(p[2] || '') });
      }
      i++; // 닫는 :::
      if (rows.length) {
        const max = Math.max(...rows.map((r) => r.v), ref || 0) || 1;
        const fmt = (v) => v.toLocaleString('ko-KR') + unit;
        const refHtml = ref != null ? `<span class="gbar-ref" style="left:${(ref / max * 100).toFixed(1)}%"><em>${esc(fmt(ref))}</em></span>` : '';
        push(`<figure class="gbar" aria-label="${esc(title)}">${title ? `<figcaption>${inline(title)}</figcaption>` : ''}<ul>${rows.map((r) => `<li${r.hi ? ' class="hi"' : ''}><span class="gbar-k">${inline(r.k)}</span><span class="gbar-t">${refHtml}<i style="width:${Math.max(1.5, r.v / max * 100).toFixed(1)}%"></i></span><b>${esc(fmt(r.v))}</b></li>`).join('')}</ul></figure>`);
      }
      continue;
    }

    // 인용(공식 상자)
    if (/^>\s?/.test(t)) {
      const q = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) { q.push(lines[i].replace(/^\s*>\s?/, '').trim()); i++; }
      push(`<blockquote><p>${inline(q.join(' '))}</p></blockquote>`);
      continue;
    }

    // 사진
    const img = IMG_LINE.exec(t);
    if (img) {
      push(`<figure class="a-photo"><img src="${esc(img[2])}" alt="${esc(img[1])}" loading="lazy" decoding="async">${img[3] ? `<figcaption>${inline(img[3])}</figcaption>` : ''}</figure>`);
      i++; continue;
    }

    // 구분선
    if (/^-{3,}$/.test(t)) { i++; continue; }

    // 글머리 기호 목록
    if (/^[-*]\s+/.test(t)) {
      const items = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*[-*]\s+/, '').trim()); i++; }
      push(`<ul>${items.map((x) => `<li>${inline(x)}</li>`).join('')}</ul>`);
      continue;
    }

    // 번호 목록
    if (/^\d+\.\s+/.test(t)) {
      const items = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*\d+\.\s+/, '').trim()); i++; }
      push(`<ol>${items.map((x) => `<li>${inline(x)}</li>`).join('')}</ol>`);
      continue;
    }

    // 문단
    const para = [];
    while (i < lines.length) {
      const s = lines[i].trim();
      if (!s || isBlockStart(s)) break;
      para.push(s);
      i++;
    }
    push(`<p>${inline(para.join(' '))}</p>`);
  }
  flush();
  return blocks.filter((b) => b.html.trim());
}

// ---------- 머리·꼬리 (기존 정적 페이지와 같은 틀) ----------
const BOTTOM_NAV = (up = '..', on = 'guides') => `<nav class="bottom-nav five" aria-label="하단 메뉴">
<a href="/"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>홈</a>
<a href="/realestate"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>부동산</a>
<a href="/?tab=liked"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>관심</a>
<a href="/guides/"${on === 'guides' ? ' class="on"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5a2 2 0 0 1 2-2h12v18H6a2 2 0 0 1-2-2z"/><path d="M8 7h6M8 11h6"/></svg>가이드</a>
<a href="/analysis/"${on === 'analysis' ? ' class="on"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V11M10 20V5M16 20v-6M2 20h20"/></svg>분석</a>
</nav>`;

const head = ({ title, desc, canonical, SITE, ASSET_V, up = '..', type = 'article', extra = '' }) => `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)} | 공매24</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:type" content="${type}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${SITE ? SITE : ''}/og.png">
<meta property="og:site_name" content="공매24">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#F3EFE7">
<link rel="manifest" href="${up}/manifest.webmanifest">
<link rel="icon" href="${up}/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${up}/icon-192.png">
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" media="print" onload="this.onload=null;this.media='all'"><noscript><link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"></noscript>
<link rel="stylesheet" href="${up}/style.css${ASSET_V ? `?v=${ASSET_V}` : ''}">
${extra}</head>`;

const topbar = (up, label = '공매 가이드') => `<div class="topbar">
<a class="icon-btn" href="/" aria-label="홈으로"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></a>
<span class="topbar-title">${esc(label)}</span>
<span style="width:44px"></span>
</div>`;

const jsonLd = (obj) => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;

// ---------- 상세 페이지 ----------
function detailPage(g, all, { SITE, ASSET_V }) {
  const canonical = `${SITE}/guides/${g.slug}`;
  const blocks = renderBody(g.body);
  const intro = blocks.filter((b) => b.hat === 'pre');
  const sections = blocks.filter((b) => b.hat === 'h2');
  const toc = sections.filter((s) => !/^참고한 자료$/.test(s.heading));

  const idx = all.findIndex((x) => x.slug === g.slug);
  const prev = idx > 0 ? all[idx - 1] : null;
  const next = idx < all.length - 1 ? all[idx + 1] : null;

  const crumbs = {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: '홈', item: `${SITE}/` },
      { '@type': 'ListItem', position: 2, name: '공매 가이드', item: `${SITE}/guides/` },
      { '@type': 'ListItem', position: 3, name: g.title, item: canonical }
    ]
  };
  const article = {
    '@context': 'https://schema.org', '@type': 'Article',
    headline: g.title, description: g.description, inLanguage: 'ko',
    datePublished: g.updated, dateModified: g.updated,
    mainEntityOfPage: canonical,
    author: { '@type': 'Organization', name: '공매24' },
    publisher: { '@type': 'Organization', name: '공매24' }
  };

  const tocHtml = toc.length ? `<details class="toc-fold"><summary>목차 ${toc.length}개</summary><nav class="toc" aria-label="목차">${toc.map((s) => `<a href="#${s.id}">${esc(s.heading)}</a>`).join('')}</nav></details>` : '';
  const easyHtml = g.easy ? `<p class="g-easy"><b>한 줄로 말하면</b>${esc(g.easy)}</p>` : '';
  const termsHtml = g.terms.length ? `<section class="g-terms" aria-label="이 글에 나오는 말"><b>이 글에 나오는 말</b><dl>${g.terms.map(([t, d]) => `<div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl></section>` : '';
  // 본문 첫 절이 '먼저 이것만'·'순서 한눈에' 목록이면 3줄 요약은 겹치니 빼요(목록 카드에는 그대로 써요)
  const hasKeyList = sections.length && /^(먼저 이것만|순서 한눈에)/.test(sections[0].heading);
  const sumHtml = g.summary.length && !(g.easy && hasKeyList) ? `<section class="g-sum" aria-label="3줄 요약"><b>3줄 요약</b><ol>${g.summary.map((x) => `<li>${esc(x)}</li>`).join('')}</ol></section>` : '';

  // 왕초보 가이드북과 같은 양식의 그림 카드(수달·강아지). scripts/guide_cards.py 로 만들어요.
  const cardsHtml = g.cards ? `<section class="gcards" aria-label="그림 카드로 보기">
<div class="gcards-head"><b>그림 카드로 먼저 보기</b><a href="/guides/cards/${g.slug}.pdf" download="공매24-${g.slug}.pdf">PDF 받기 ↓</a></div>
<div class="gcards-row">${[1, 2, 3, 4].map((n) => `<a href="/guides/cards/${g.slug}-${n}.webp" target="_blank" rel="noopener"><img src="/guides/cards/${g.slug}-${n}.webp" alt="${esc(g.title)} 그림 카드 ${n}" width="1080" height="1350" loading="${n === 1 ? 'eager' : 'lazy'}" decoding="async"></a>`).join('')}</div>
<p class="gcards-tip">옆으로 넘겨 보세요. 누르면 크게 보여요.</p>
</section>` : '';

  const body = [
    ...intro.map((b, i) => `<article class="article"${i === 0 ? ' id="intro"' : ''}>\n${b.html}\n</article>`),
    ...sections.map((s) => `<article class="article">\n<h2 id="${s.id}">${esc(s.heading)}</h2>\n${s.html}\n</article>`)
  ].join('\n');

  const pager = (prev || next) ? `<nav class="guide-pager" aria-label="이전·다음 가이드">
${prev ? `<a class="prev" href="./${prev.slug}"><small>← 이전 가이드</small><b>${esc(prev.title)}</b></a>` : '<span></span>'}
${next ? `<a class="next" href="./${next.slug}"><small>다음 가이드 →</small><b>${esc(next.title)}</b></a>` : ''}
</nav>` : '';

  return `${head({ title: g.title, desc: g.description, canonical, SITE, ASSET_V, extra: jsonLd(crumbs) + '\n' + jsonLd(article) })}
<body>
<div class="app">
${topbar('..')}
<nav class="crumbs" aria-label="위치"><a href="/">홈</a> <span aria-hidden="true">›</span> <a href="./">공매 가이드</a> <span aria-hidden="true">›</span> <span>${esc(g.category || '가이드')}</span></nav>

<header class="guide-hero">
<p class="kicker">${g.level ? `${esc(g.level)} · ` : ''}${esc(g.category || '공매 가이드')} · 약 ${g.readMin}분${g.updated ? ` · ${esc(g.updated)} 기준` : ''}</p>
<h1>${esc(g.title)}</h1>
${easyHtml}
${sumHtml}
${termsHtml}
${tocHtml}
</header>

${cardsHtml}

${body}

${pager}
<script>try{var r=JSON.parse(localStorage.getItem('ar_gread')||'{}');r[${JSON.stringify(g.slug)}]=1;localStorage.setItem('ar_gread',JSON.stringify(r));}catch(e){}</script>
<nav class="guide-links" aria-label="공매 가이드 전체" style="margin:14px 16px 0">
<a href="./">공매 가이드 ${all.length}편 전체 보기<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></a>
<a href="/guide">초보 가이드: 공매 5단계<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></a>
<a href="/realestate">부동산 공매 물건 보기<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></a>
<a href="/results">실제 낙찰 결과 보기 (달별·지역별)<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></a>
<a href="/analysis/">매일 아침 공매 분석 글 보기<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></a>
</nav>

<p class="disclaimer">이 글은 일반 정보이며 법률·세무 자문이 아닙니다. 보증금·기한·비용은 공고마다 다를 수 있으니 입찰 전 온비드 원문 공고와 담당 기관 안내를 확인하세요.<br><a href="/">공매24 홈</a> · <a href="/about">사이트 소개</a> · <a href="/contact">문의·삭제 요청</a> · <a href="/terms">이용약관·면책</a> · <a href="/privacy">개인정보처리방침</a></p>
${SRC_KO}

${BOTTOM_NAV('..')}
</div>
</body>
</html>
`;
}

// ---------- 목록 페이지 ----------
// 왕초보 공매 가이드북(PDF) 배너. 마스코트(수달·강아지)를 카드 아래쪽에 세워 둡니다.
const PDF_CARD = `<a class="pdfcard" href="/guides/gongmae24-beginner-guide.pdf" download="공매24-왕초보-공매가이드북.pdf">
<span class="pdfcard-txt">
<span class="pdfcard-k">무료 PDF · 6쪽</span>
<b>왕초보 공매 가이드북</b>
<span class="pdfcard-s">공매가 뭔지부터 온비드 입찰 4단계, 유찰·위험 신호까지 그림으로 정리한 책자예요.</span>
<span class="pdfcard-go">가이드북 내려받기 ↓</span>
</span>
<span class="pdfcard-pics">
<picture><source srcset="/mascot/otter.webp" type="image/webp"><img src="/mascot/otter.png" alt="돋보기를 든 수달, 공매24 마스코트" width="400" height="485" loading="lazy" decoding="async"></picture>
<picture><source srcset="/mascot/puppy.webp" type="image/webp"><img src="/mascot/puppy.png" alt="법봉을 든 강아지, 공매24 마스코트" width="420" height="416" loading="lazy" decoding="async"></picture>
</span>
</a>`;

function listPage(all, { SITE, ASSET_V }) {
  const canonical = `${SITE}/guides/`;
  const itemList = {
    '@context': 'https://schema.org', '@type': 'CollectionPage',
    name: `공매24 공매 가이드 ${all.length}편`, url: canonical, inLanguage: 'ko',
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: all.map((g, i) => ({
        '@type': 'ListItem', position: i + 1, name: g.title, url: `${SITE}/guides/${g.slug}`
      }))
    }
  };
  const card = (g, i) => `<a class="gcard" href="./${g.slug}" data-gslug="${g.slug}">
<span class="gnum">${i + 1}</span>
<span class="gcard-body">
<span class="gcard-cat">${esc(g.category || '공매 가이드')}</span>
<b class="gcard-title">${esc(g.title)}</b>
<span class="gcard-desc">${esc(g.summary[0] || g.description)}</span>
<span class="gcard-meta">${g.level ? `${esc(g.level)} · ` : ''}약 ${g.readMin}분</span>
</span>
</a>`;
  // 처음 온 사람은 이 5편부터 (순서대로)
  const START = ['first-auction-steps', 'auction-vs-gongmae', 'onbid-signup-certificate', 'onbid-deposit-refund', 'small-budget-practice'];
  const start = START.map((sl) => all.find((g) => g.slug === sl)).filter(Boolean);
  const rest = all.filter((g) => !start.includes(g));
  const byLv = (lv) => rest.filter((g) => (g.level || '실전') === lv);
  const group = (h, list) => list.length ? `<h2 class="glist-h">${h}</h2>\n${list.map(card).join('\n')}` : '';
  const cards = [group('처음이라면 이 5편부터', start), group('입문', byLv('입문')), group('실전', byLv('실전')), group('심화', byLv('심화'))].join('\n');

  return `${head({
    title: `공매 가이드 ${all.length}편: 온비드 공매 입문부터 입찰가 계산까지`,
    desc: `온비드 공매를 처음 시작하는 사람을 위한 가이드 ${all.length}편을 한곳에 모았습니다. 회원가입·인증서, 입찰보증금과 환급, 압류·국유·수탁재산 차이, 권리분석, 명도 비용, 차량·귀금속 동산, 잔금과 등기, 소액 연습, 최대 입찰가 공식, 유찰·저감률, 임차인 배분요구, 공유지분, 농지 자격, 잔금 대출, 현장 답사까지 순서대로 읽어 보세요.`,
    canonical, SITE, ASSET_V, type: 'website', extra: jsonLd(itemList) })}
<body>
<div class="app">
${topbar('..')}
<nav class="crumbs" aria-label="위치"><a href="/">홈</a> <span aria-hidden="true">›</span> <span>공매 가이드</span></nav>

<header class="guide-hero">
<p class="kicker">공매24 가이드 · ${all.length}편</p>
<h1>공매 가이드 ${all.length}편</h1>
<p>처음이면 아래 5편만 순서대로 읽어도 돼요. 한 편에 2~5분이에요.</p>
<nav class="toc" aria-label="바로 가기"><a href="/guide">공매 5단계 요약</a><a href="/realestate">부동산 물건 보기</a><a href="/">오늘의 물건</a><a href="/results">낙찰 결과(달별·지역별)</a><a href="/c/">지역·종류별 모아보기</a><a href="/analysis/">공매 분석(매일 아침)</a></nav>
</header>

<section class="glist">
${PDF_CARD}
${cards}
<script>try{var r=JSON.parse(localStorage.getItem('ar_gread')||'{}');document.querySelectorAll('[data-gslug]').forEach(function(a){if(r[a.dataset.gslug])a.classList.add('done');});}catch(e){}</script>
</section>

<p class="disclaimer">이 가이드는 일반 정보이며 법률·세무 자문이 아닙니다. 보증금·기한·비용은 공고마다 다르니 입찰 전 온비드 원문 공고를 확인하세요.<br><a href="/">공매24 홈</a> · <a href="/about">사이트 소개</a> · <a href="/contact">문의·삭제 요청</a> · <a href="/terms">이용약관·면책</a> · <a href="/privacy">개인정보처리방침</a></p>
${SRC_KO}

${BOTTOM_NAV('..')}
</div>
</body>
</html>
`;
}

// ---------- 빌드 진입점 ----------
export async function buildGuides({ ROOT, DIST, SITE, ASSET_V }) {
  const SRC = path.join(ROOT, 'content', 'guides');
  let files = [];
  try { files = (await fs.readdir(SRC)).filter((f) => /^\d{2}-.+\.md$/.test(f)); } catch { return { count: 0, urls: [] }; }
  const guides = [];
  for (const f of files) {
    const raw = await fs.readFile(path.join(SRC, f), 'utf8');
    const { meta, body } = parseFront(raw);
    if (!meta.slug) continue;
    let cards = false;
    try { await fs.access(path.join(ROOT, 'static', 'guides', 'cards', `${meta.slug}-4.webp`)); cards = true; } catch {}
    guides.push({
      cards, slug: String(meta.slug), title: String(meta.title || ''), description: String(meta.description || ''),
      order: Number(meta.order) || guides.length + 1, category: String(meta.category || ''),
      updated: String(meta.updated || ''), tags: meta.tags || [], body,
      easy: String(meta.easy || ''),
      terms: [meta.term1, meta.term2, meta.term3, meta.term4].filter(Boolean).map((x) => String(x).split('|')).filter((x) => x.length === 2 && x[0].trim() && x[1].trim()).map((x) => [x[0].trim(), x[1].trim()]),
      level: String(meta.level || ''), summary: [meta.summary1, meta.summary2, meta.summary3].filter(Boolean).map(String),
      // 읽는 시간: 한국어 1분에 약 500자
      readMin: Math.max(1, Math.round(body.replace(/\s|[#>*|`\-]/g, '').length / 500))
    });
  }
  guides.sort((a, b) => a.order - b.order);
  if (!guides.length) return { count: 0, urls: [] };

  const out = path.join(DIST, 'guides');
  await fs.mkdir(out, { recursive: true });
  for (const g of guides) await fs.writeFile(path.join(out, `${g.slug}.html`), detailPage(g, guides, { SITE, ASSET_V }));
  await fs.writeFile(path.join(out, 'index.html'), listPage(guides, { SITE, ASSET_V }));

  return {
    count: guides.length,
    slugs: guides.map((g) => g.slug),
    list: guides.map((g) => ({ slug: g.slug, order: g.order, title: g.title, description: g.description, category: g.category, updated: g.updated })),
    urls: [`${SITE}/guides/`, ...guides.map((g) => `${SITE}/guides/${g.slug}`)]
  };
}

// 공매 분석(/analysis/)이 같은 틀을 써요
export { esc, parseFront, renderBody, inline, head, topbar, jsonLd, BOTTOM_NAV };

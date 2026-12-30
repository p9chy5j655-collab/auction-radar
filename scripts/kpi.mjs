// 매일 아침 '목표 대비 실적' 집계 → kpi 브랜치(kpi/actuals.json, kpi/scorecard.md)에 쌓아요.
// 목표는 ops/kpi-plan.json(2026-12-02 ~ 2027-03-01 일 단위), 실적은 공식 경로로만 모아요:
//  방문·검색 유입 = Cloudflare Web Analytics, 검색 노출 페이지 = sitemap.xml, 낙찰 결과 페이지 = data/arc,
//  빌드 성공률 = GitHub Actions, 만족도 = /api/feedback. 토큰·계정 정보는 출력하지 않아요.
import fs from 'node:fs/promises';
import path from 'node:path';
const SITE = 'https://gongmae24.com';
const OUT = process.env.KPI_DIR || 'kpi-out';
const plan = JSON.parse(await fs.readFile('ops/kpi-plan.json', 'utf8'));
const kst = (ms) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
const day = process.env.KPI_DAY || kst(Date.now() - 864e5); // 어제(한국 시간)
const s = new Date(`${day}T00:00:00+09:00`), e = new Date(s.getTime() + 864e5 - 1000);
const get = async (u, j = true) => { try { const r = await fetch(u, { headers: { 'User-Agent': 'gongmae24-kpi' } }); return r.ok ? (j ? r.json() : r.text()) : null; } catch { return null; } };

// 1) 방문·검색 유입
// 12-31: 조회 하나가 순간적으로 빈 결과를 돌려줘 방문이 0으로 적힌 일이 있어, 비어 있으면 5초 쉬고 최대 3번까지 다시 물어봐요.
async function cf(dims, limit) {
  let r = null;
  for (let i = 0; i < 3; i++) {
    if (i) await new Promise((ok) => setTimeout(ok, 5000));
    r = await cfOnce(dims, limit);
    if (r?.length) return r;
  }
  return r;
}
async function cfOnce(dims, limit) {
  const query = `query($a: String!, $s: Time, $e: Time) { viewer { accounts(filter: { accountTag: $a }) {
    rumPageloadEventsAdaptiveGroups(filter: { datetime_geq: $s, datetime_leq: $e, AND: [{ bot: 0 }, { requestHost: "gongmae24.com" }] }, limit: ${limit}, orderBy: [count_DESC]) { count sum { visits } dimensions { ${dims} } } } } }`;
  try {
    const r = await fetch('https://api.cloudflare.com/client/v4/graphql', { method: 'POST', headers: { Authorization: `Bearer ${process.env.CF_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables: { a: process.env.CF_ACCOUNT, s: s.toISOString(), e: e.toISOString() } }) });
    const j = await r.json(); return j.data?.viewer?.accounts?.[0]?.rumPageloadEventsAdaptiveGroups || null;
  } catch { return null; }
}
const SEARCH = /(^|\.)(google\.[a-z.]+|naver\.com|daum\.net|bing\.com|yahoo\.[a-z.]+|zum\.com|duckduckgo\.com)$/;
let refs = await cf('refererHost', 100);
const paths = await cf('requestPath', 1000);
// 유입만 조회하면 비어 올 때가 있어요. 국내·해외 집계와 같은 묶음으로 한 번 더 물어보고, 그래도 비면 0이 아니라 '측정 못함'이에요.
if (!refs?.length) {
  const alt = await cf('countryName deviceType userAgentBrowser refererHost requestPath', 1000);
  if (alt?.length) refs = alt; else if (paths?.length || !refs) refs = null;
}
// 12-25: 글별 조회(분석 글·가이드) → 다음 주 주제를 고르는 근거로 날마다 남겨요
const posts = paths ? Object.fromEntries(paths.filter((p) => /^\/(analysis|guides)\/[^/]+/.test(p.dimensions.requestPath)).map((p) => [p.dimensions.requestPath.replace(/\/$/, ''), p.count])) : undefined;
// 12-12: 유입 경로별 방문(검색·공유·직접·기타). 카페·블로그·밴드·카톡·SNS는 '공유'로, 우리 주소·빈 값은 '직접'으로 세요.
const SHARE = /(^|\.)((cafe|blog|m\.cafe|m\.blog)\.(naver\.com|daum\.net)|kakao\.com|kakaocdn\.net|daum\.net\.kakao|band\.us|facebook\.com|fb\.com|instagram\.com|threads\.net|t\.co|twitter\.com|x\.com|line\.me|telegram\.org|t\.me|reddit\.com|clien\.net|dcinside\.com|ppomppu\.co\.kr|fmkorea\.com|theqoo\.net|ruliweb\.com)$/;
const src = { search: 0, share: 0, direct: 0, other: 0 };
let visits = null, views = null, search = null, naver = 0, google = 0;
if (refs) {
  visits = 0; views = 0; search = 0;
  for (const r of refs) {
    visits += r.sum.visits; views += r.count;
    const h = r.dimensions.refererHost || '';
    if (SHARE.test(h)) src.share += r.sum.visits; else if (SEARCH.test(h)) src.search += r.sum.visits; else if (!h || /(^|\.)gongmae24\.com$/.test(h)) src.direct += r.sum.visits; else src.other += r.sum.visits;
    if (SEARCH.test(h)) { search += r.sum.visits; if (/naver/.test(h)) naver += r.sum.visits; if (/google/.test(h)) google += r.sum.visits; }
  }
}
// 2) 검색 노출 페이지(사이트맵), 3) 낙찰 결과 페이지
const sm = await get(`${SITE}/sitemap.xml`, false);
// sitemap.xml이 묶음(sitemapindex)이면 하위 사이트맵의 <loc>을 모두 셉니다.
const locs = (x) => [...x.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
let pages = null;
if (sm && /<sitemapindex/.test(sm)) {
  const subs = await Promise.all(locs(sm).map((u) => get(u, false)));
  // 12-11: 같은 주소가 두 파일에 겹치거나 예전 파일이 남아 있어도 한 번만 세요(주소 중복 제거)
  const seen = new Set();
  const add = (x) => { for (const u of locs(x)) seen.add(u); };
  if (subs.every((x) => x)) {
    subs.forEach(add);
    // 물건 사이트맵(sitemap-items-N)·낙찰 결과 사이트맵(sitemap-results-N, 12-10부터 구글 전용)은 인덱스에 없지만 함께 세요
    const nShard = {};
    for (const kind of ['items', 'results']) {
      for (let i = 1; i <= 60; i++) {
        const x = await get(`${SITE}/sitemap-${kind}-${i}.xml`, false);
        if (!x || !/<urlset/.test(x) || !locs(x).length) break;
        add(x); nShard[kind] = i;
      }
    }
    pages = seen.size;
    console.log(`노출 페이지: 고유 주소 ${pages}개 (물건 파일 ${nShard.items || 0}개 · 낙찰 결과 파일 ${nShard.results || 0}개)`);
  }
} else if (sm) pages = locs(sm).length;
let results = 0, okShards = 0;
await Promise.all(Array.from({ length: 64 }, async (_, i) => {
  const d = await get(`${SITE}/data/arc/${String(i).padStart(2, '0')}.json`);
  if (!d) return; okShards++;
  for (const a of Object.values(d)) if (a.r && !a.r[4] && a.r[0]) results++;
}));
if (!okShards) results = null;
// 4) 빌드 성공률(어제)
let build = null;
try {
  const r = await fetch(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}/actions/workflows/update.yml/runs?per_page=100&created=${s.toISOString().slice(0, 19)}..${e.toISOString().slice(0, 19)}`, { headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json' } });
  const runs = (await r.json()).workflow_runs || [];
  // 취소(cancelled)는 더 새 실행에 자리를 넘긴 것이라 실패로 세지 않음
  const done = runs.filter((x) => x.status === 'completed' && !['cancelled', 'skipped'].includes(x.conclusion));
  build = done.length ? Math.round((done.filter((x) => x.conclusion === 'success').length / done.length) * 100) : null;
} catch { /* 없음 */ }
// 5) 만족도(누적 👍 비율)
const fb = await get(`${SITE}/api/feedback`);
let like = null;
if (fb?.react) { const up = Object.values(fb.react).reduce((a, x) => a + x.up, 0), dn = Object.values(fb.react).reduce((a, x) => a + x.down, 0); like = up + dn ? Math.round((up / (up + dn)) * 100) : null; }
const sharesTotal = typeof fb?.shares === 'number' ? fb.shares : null;
// 6) 체류 시간(2026-12-23부터): 반응(스크롤·터치·클릭)이 있던 화면만 센 하루 합계
let dwell = null;
{
  const d = fb?.dwell?.[day];
  if (d) {
    const pv = Object.values(d.pv || {}).reduce((a, x) => a + x, 0), sec = Object.values(d.sec || {}).reduce((a, x) => a + x, 0);
    const byType = {}; for (const t of Object.keys(d.pv || {})) byType[t] = { pv: d.pv[t], avg: d.pv[t] ? Math.round((d.sec?.[t] || 0) / d.pv[t]) : null };
    dwell = { pv, sec, perPage: pv ? Math.round(sec / pv) : null, sessions: d.s1 || 0, perSession: d.s1 ? Math.round(sec / d.s1) : null, bounce: d.s1 ? Math.max(0, Math.round((1 - (d.s2 || 0) / d.s1) * 100)) : null, noAct: d.na || 0, byType };
  }
}

await fs.mkdir(OUT, { recursive: true });
const actFile = path.join(OUT, 'actuals.json');
let act = {};
try { act = JSON.parse(await fs.readFile(actFile, 'utf8')); } catch { /* 처음 */ }
const prev = act[day] || {};
// 다시 돌렸을 때 측정에 실패하면 먼저 받아 둔 정상값을 지워 버리지 않아요
let keepSrc;
if (!refs && prev.visits > 0) { ({ visits, views, search, naver, google } = prev); keepSrc = prev.src; }
const prevDay = kst(s.getTime() - 864e5 + 12 * 3600e3);
const shareClicks = sharesTotal != null && act[prevDay]?.sharesTotal != null ? Math.max(0, sharesTotal - act[prevDay].sharesTotal) : null;
act[day] = { ...prev, visits, views, search, naver, google, src: refs ? src : keepSrc, sharesTotal, shareClicks, dwell, pages, results, build, like, top: paths ? paths.slice(0, 5).map((p) => [p.dimensions.requestPath, p.count]) : undefined, posts: posts ?? prev.posts, at: new Date().toISOString() };
// 12-25: 국내·해외 방문을 나눠 세요. 해외(특히 중국) 데스크톱 자동 접속이 '일 방문'을 부풀려서예요.
// 최근 25일 중 기록이 없는 날도 하루씩 다시 채워요(하루 단위로 불러야 숫자가 뭉뚱그려지지 않아요).
{
  const cfDay = async (d, dims) => {
    const a0 = new Date(`${d}T00:00:00+09:00`), a1 = new Date(a0.getTime() + 864e5);
    const query = `query($a: String!, $s: Time, $e: Time) { viewer { accounts(filter: { accountTag: $a }) {
      rumPageloadEventsAdaptiveGroups(filter: { datetime_geq: $s, datetime_lt: $e, AND: [{ bot: 0 }] }, limit: 1000, orderBy: [count_DESC]) { count sum { visits } dimensions { ${dims} } } } } }`;
    try {
      const r = await fetch('https://api.cloudflare.com/client/v4/graphql', { method: 'POST', headers: { Authorization: `Bearer ${process.env.CF_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query, variables: { a: process.env.CF_ACCOUNT, s: a0.toISOString(), e: a1.toISOString() } }) });
      return (await r.json()).data?.viewer?.accounts?.[0]?.rumPageloadEventsAdaptiveGroups || null;
    } catch { return null; }
  };
  for (const d of Object.keys(act).filter((x) => x <= day).sort().slice(-25)) {
    if (act[d].geo && d !== day) continue;
    const rows = await cfDay(d, 'countryName deviceType userAgentBrowser refererHost requestPath');
    if (!rows) continue;
    const g = { kr: 0, krViews: 0, countries: {}, krSrc: {}, krDev: {}, krPages: {}, ovPages: 0 };
    const ov = new Set();
    for (const r of rows) {
      const x = r.dimensions, n = r.sum.visits, c = x.countryName || '?';
      g.countries[c] = (g.countries[c] || 0) + n;
      if (c !== 'KR') { ov.add(x.requestPath); continue; }
      g.kr += n; g.krViews += r.count;
      if (n) { const h = x.refererHost || '직접'; g.krSrc[h] = (g.krSrc[h] || 0) + n; const b = `${x.deviceType}/${x.userAgentBrowser}`; g.krDev[b] = (g.krDev[b] || 0) + n; }
      g.krPages[x.requestPath] = (g.krPages[x.requestPath] || 0) + r.count;
    }
    g.krPages = Object.fromEntries(Object.entries(g.krPages).sort((m, n) => n[1] - m[1]).slice(0, 15));
    g.ovPages = ov.size;
    // 되불러온 합계가 그날 기록과 크게 다르면(보관 기간이 지났거나 표본 추출) 믿을 수 없다고 표시해요
    const tot = Object.values(g.countries).reduce((m, n) => m + n, 0);
    g.total = tot; g.ok = act[d].visits != null && Math.abs(tot - act[d].visits) <= Math.max(3, act[d].visits * 0.15);
    act[d].geo = g;
  }
}
await fs.writeFile(actFile, JSON.stringify(act, null, 1));

// 점수표: 어제 실적 vs 어제 목표, 7일 평균 vs 7일 평균 목표, 빨간불 연속 일수
// 핵심 검색어 10위 안 개수: 매주 월요일 아침 작업이 ops/kw-rank.json에 {날짜: 개수}로 적어요
let KW = {}; try { KW = JSON.parse(await fs.readFile('ops/kw-rank.json', 'utf8')); } catch { /* 아직 없음 */ }
const rowOf = (d) => plan.rows.find((r) => r.date === d);
const days7 = Array.from({ length: 7 }, (_, i) => kst(s.getTime() - i * 864e5 + 12 * 3600e3));
const KEYS = [['rank', '분야 순위(추정, 낮을수록 좋음)'], ['visits', '일 방문'], ['search', '검색 유입'], ['pages', '검색 노출 페이지'], ['results', '낙찰 결과 페이지'], ['kw10', '검색어 10위 안(개)']];
const light = (p) => (p == null ? '⚪' : p >= 100 ? '🟢' : p >= 80 ? '🟡' : '🔴');
// 분야 순위(추정): 최근 30일 방문(모자라면 7일 평균×30) vs 경쟁 사이트 월 방문 추정치. 모르는 곳은 우리보다 크다고 봐요.
let comp = { sites: [] }; try { comp = JSON.parse(await fs.readFile('ops/competitors.json', 'utf8')); } catch { /* 없음 */ }
const last = Object.keys(act).filter((d) => d <= day && act[d].visits != null).sort().slice(-30);
const avg7 = (() => { const a = last.slice(-7).map((d) => act[d].visits); return a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0; })();
const month = last.length >= 30 ? last.reduce((x, d) => x + act[d].visits, 0) : Math.round(avg7 * 30);
const rank = 1 + comp.sites.filter((c) => c.monthly == null || c.monthly > month).length;
const unknown = comp.sites.filter((c) => c.monthly == null).length;
const above = comp.sites.filter((c) => c.monthly != null && c.monthly > month).sort((a, b) => a.monthly - b.monthly)[0];
act[day].rank = rank; act[day].month = month;
await fs.writeFile(actFile, JSON.stringify(act, null, 1));
const lines = [`# 공매24 목표 대비 실적 · ${day}`, '', `D-${Math.round((new Date('2027-03-01T00:00:00+09:00') - s) / 864e5)} · ${(rowOf(day) || {}).phase || '계획 기간 밖'}`, '', '| 지표 | 목표 | 실적 | 달성률 | 7일 평균 달성률 | 연속 🔴 |', '|---|---|---|---|---|---|'];
const summary = {};
for (const [k, name] of KEYS) {
  const t = rowOf(day)?.[k];
  // 검색어 순위는 매주 월요일 작업이 kw10을 직접 기록해요 → 마지막 기록을 써요
  let v = act[day]?.[k];
  if (k === 'kw10' && v == null) { const last = Object.keys(KW).sort().reverse().find((d) => d <= day); v = last ? KW[last] : null; if (v != null) act[day].kw10 = v; }
  const ratio = (a, b) => (k === 'rank' ? b / a : a / b);
  const p = t ? (v == null ? null : Math.round(ratio(v, t) * 100)) : (v == null ? null : 100);
  let a7 = 0, t7 = 0; for (const d of days7) { const r = rowOf(d); if (r && act[d]?.[k] != null) { a7 += act[d][k]; t7 += r[k]; } }
  const p7 = t7 ? Math.round(ratio(a7, t7) * 100) : null;
  let red = 0; for (const d of [...Object.keys(act)].sort().reverse()) { const r = rowOf(d); if (!r || !r[k] || act[d]?.[k] == null) break; if (ratio(act[d][k], r[k]) < 0.8) red++; else break; }
  summary[k] = { t, v, p, p7, red };
  lines.push(`| ${name} | ${t ?? '-'} | ${v ?? '측정 못함'} | ${light(p)} ${p ?? '-'}% | ${light(p7)} ${p7 ?? '-'}% | ${red || ''} |`);
}
lines.push(`| 빌드 성공률 | 100% | ${build ?? '-'}% | ${light(build)} | | |`, `| 👍 비율(누적) | 80% | ${like ?? '-'}% | ${like == null ? '⚪' : light(Math.round(like / 0.8))} | | |`, '');
lines.push(`분야 순위 계산: 월 방문 환산 ${month.toLocaleString('ko-KR')} · 경쟁 ${comp.sites.length}곳 중 추정치 없는 곳 ${unknown}곳은 우리보다 크다고 봄${above ? ` · 바로 위: ${above.name} 월 ${above.monthly.toLocaleString('ko-KR')}` : ''}`);
{
  const g = act[day].geo, w = days7.map((d) => act[d]?.geo).filter((x) => x?.ok);
  const krAvg = w.length ? w.reduce((m, x) => m + x.kr, 0) / w.length : null;
  lines.push(`국내·해외: ${g?.ok ? `한국 ${g.kr}명(화면 ${g.krViews}번) · 해외 ${g.total - g.kr}명(${Object.entries(g.countries).filter(([c, n]) => c !== 'KR' && n).sort((m, n) => n[1] - m[1]).slice(0, 3).map(([c, n]) => `${c} ${n}`).join(', ') || '없음'})` : '⚪ 측정 못함'}${krAvg != null ? ` · 한국 최근 ${w.length}일 평균 ${krAvg.toFixed(1)}명 → 월 약 ${Math.round(krAvg * 30)}명` : ''} (위 '일 방문'과 순위 계산에는 해외 자동 접속으로 보이는 방문도 섞여 있어요)`);
}
lines.push(`검색 유입 내역: 네이버 ${naver}, 구글 ${google} · 페이지뷰 ${views ?? '-'}`);
lines.push(`유입 경로별 방문: ${refs ? `검색 ${src.search} · 공유(카톡·카페·SNS) ${src.share} · 직접 ${src.direct} · 기타 ${src.other}` : '⚪ 측정 못함'} · 공유 버튼 클릭: ${shareClicks != null ? `${shareClicks}회` : sharesTotal != null ? `누적 ${sharesTotal}회(전날 값이 없어 하루 수는 내일부터)` : '⚪ 측정 못함'}`);
const mmss = (x) => (x == null ? '-' : x >= 60 ? `${Math.floor(x / 60)}분 ${x % 60}초` : `${x}초`);
const TN = { home: '첫 화면', item: '물건', analysis: '분석 글', guide: '가이드', list: '목록·통계', other: '기타' };
lines.push(`체류 시간(사람만): ${dwell ? `방문 ${dwell.sessions}번 · 방문당 ${mmss(dwell.perSession)} · 페이지당 ${mmss(dwell.perPage)} · 한 페이지만 보고 나감 ${dwell.bounce ?? '-'}% · 반응 없는 화면 ${dwell.noAct}건 제외 · ${Object.entries(dwell.byType).map(([t, x]) => `${TN[t] || t} ${mmss(x.avg)}(${x.pv})`).join(', ')}` : '⚪ 아직 기록 없음(2026-12-23부터 측정)'}`);
// 최근 28일 글별 조회 합계(12-25부터 전체 기록, 그 전 날짜는 하루 상위 5개만 남아 있어 실제보다 적어요)
{
  const sum = {};
  for (const d of Object.keys(act).filter((x) => x <= day).sort().slice(-28)) {
    const rows = act[d].posts ? Object.entries(act[d].posts) : (act[d].top || []).filter(([u]) => /^\/(analysis|guides)\/[^/]+/.test(u));
    for (const [u, n] of rows) sum[u] = (sum[u] || 0) + n;
  }
  const topPosts = Object.entries(sum).sort((a, b) => b[1] - a[1]).slice(0, 10);
  lines.push('', '### 글별 조회 (최근 28일 상위 10개)', ...(topPosts.length ? topPosts.map(([u, n]) => `- ${u} · ${n}회`) : ['- 아직 기록 없음']), '');
}
const ms = rowOf(day)?.milestone, msNext = plan.rows.find((r) => r.date > day && r.milestone);
if (ms) lines.push(`오늘 마일스톤: ${ms}`);
if (msNext) lines.push(`다음 마일스톤: ${msNext.date} ${msNext.milestone}`);
const worst = Object.entries(summary).filter(([, x]) => x.p != null && x.p < 100).sort((a, b) => a[1].p - b[1].p).map(([k]) => KEYS.find((x) => x[0] === k)[1]);
lines.push('', `가장 뒤처진 지표: ${worst.slice(0, 2).join(', ') || '없음'}`);
await fs.writeFile(path.join(OUT, 'scorecard.md'), lines.join('\n') + '\n');
await fs.writeFile(path.join(OUT, 'summary.json'), JSON.stringify({ day, ...summary, build, like, src: refs ? src : null, shareClicks, sharesTotal, dwell }, null, 1));
console.log(lines.join('\n'));

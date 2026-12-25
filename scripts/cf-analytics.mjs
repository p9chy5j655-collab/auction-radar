// Cloudflare Web Analytics(방문자) 집계 조회 — 결과 숫자만 출력해요 (토큰·계정 정보는 출력하지 않아요)
const token = process.env.CF_TOKEN, account = process.env.CF_ACCOUNT;
const days = Number(process.env.DAYS || 14);
const end = new Date(), start = new Date(Date.now() - days * 864e5);
async function q(query, variables) {
  const r = await fetch('https://api.cloudflare.com/client/v4/graphql', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query, variables }) });
  const j = await r.json();
  if (j.errors) { console.log('ERR', JSON.stringify(j.errors).slice(0, 400)); return null; }
  return j.data;
}
const F = `filter: { datetime_geq: $s, datetime_leq: $e, AND: [{ bot: 0 }] }`;
const base = (dims, order, limit = 50) => `query($a: String!, $s: Time, $e: Time) { viewer { accounts(filter: { accountTag: $a }) {
  rumPageloadEventsAdaptiveGroups(${F}, limit: ${limit}, orderBy: [${order}]) { count sum { visits } dimensions { ${dims} } } } } }`;
const v = { a: account, s: start.toISOString(), e: end.toISOString() };
const show = (title, d) => { const rows = d?.viewer?.accounts?.[0]?.rumPageloadEventsAdaptiveGroups; console.log(`\n## ${title}`); if (!rows) return; for (const r of rows) console.log(JSON.stringify({ ...r.dimensions, views: r.count, visits: r.sum.visits })); };
show('일별', await q(base('date', 'date_ASC', 60), v));
show('호스트', await q(base('requestHost', 'count_DESC', 10), v));
show('페이지 TOP', await q(base('requestPath', 'count_DESC', 40), v));
show('유입(리퍼러)', await q(base('refererHost', 'count_DESC', 25), v));
show('국가', await q(base('countryName', 'count_DESC', 15), v));
show('기기', await q(base('deviceType', 'count_DESC', 5), v));
show('브라우저', await q(base('userAgentBrowser', 'count_DESC', 8), v));
// 12-25: 급증한 날이 사람인지 자동 접속인지 가르기 — 날짜×국가×브라우저×기기, 날짜×유입
show('날짜별 국가·브라우저·기기', await q(base('date countryName userAgentBrowser deviceType', 'date_ASC', 400), v));
show('날짜별 유입', await q(base('date refererHost', 'date_ASC', 200), v));
show('시간대(UTC)', await q(base('datetimeHour', 'datetimeHour_ASC', 400), v));

// 검색로봇이 실제로 사이트를 받아 가는지(차단·확인 화면에 걸리는지) — 숫자만 출력해요
{
  const zr = await fetch('https://api.cloudflare.com/client/v4/zones?name=gongmae24.com', { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json()).catch(() => null);
  const zone = zr?.result?.[0]?.id;
  console.log(`\n## 검색로봇 점검 (zone ${zone ? '확인' : '못 찾음: ' + JSON.stringify(zr?.errors || '').slice(0, 200)})`);
  if (zone) {
    const s7 = new Date(Date.now() - Math.min(days, 7) * 864e5).toISOString();
    for (const [name, like] of [['네이버(Yeti)', '%Yeti%'], ['구글(Googlebot)', '%Googlebot%'], ['빙(bingbot)', '%bingbot%'], ['다음(Daumoa)', '%Daum%']]) {
      const qq = `query($z: String!, $s: Time, $e: Time, $u: String) { viewer { zones(filter: { zoneTag: $z }) {
        a: httpRequestsAdaptiveGroups(filter: { datetime_geq: $s, datetime_leq: $e, userAgent_like: $u }, limit: 20, orderBy: [count_DESC]) { count dimensions { edgeResponseStatus } }
        f: firewallEventsAdaptiveGroups(filter: { datetime_geq: $s, datetime_leq: $e, userAgent_like: $u }, limit: 20, orderBy: [count_DESC]) { count dimensions { action source } } } } }`;
      const d = await q(qq, { z: zone, s: s7, e: end.toISOString(), u: like });
      const z = d?.viewer?.zones?.[0];
      console.log(`${name} 응답코드: ${z ? JSON.stringify((z.a || []).map((r) => [r.dimensions.edgeResponseStatus, r.count])) : '조회 실패'}`);
      console.log(`${name} 보안 처리: ${z ? JSON.stringify((z.f || []).map((r) => [r.dimensions.action, r.dimensions.source, r.count])) : '조회 실패'}`);
    }
  }
}

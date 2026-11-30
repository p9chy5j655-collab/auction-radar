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
show('시간대(UTC)', await q(base('datetimeHour', 'datetimeHour_ASC', 400), v));

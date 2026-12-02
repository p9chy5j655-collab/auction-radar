// 건축물대장(국토교통부 건축HUB) 표제부 조회 → 부동산 물건에
// 주용도·구조·사용승인일·연면적/대지면적·층수·세대수를 붙입니다.
//
// 호출 예산(개발계정 하루 10,000건)을 지키려고 두 겹으로 막습니다.
//  1) 같은 지번(시군구+법정동+대지구분+번+지)은 .cache/bldrgst.json 에 결과를 남겨 다시 부르지 않아요.
//  2) 하루 호출 수를 스스로 세어 BLD_MAX_DAY(기본 6,000)를 넘으면 그날은 더 부르지 않아요.
// 한 번 빌드에서 부르는 수는 BLD_MAX_CALLS(기본 700)까지만.
// 같은 지번을 매시간 다시 부르지 않으므로 Cloudflare KV 쓰기와도 무관해요(정적 캐시만 씀).
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE_DIR = path.join(ROOT, '.cache');
const CACHE_FILE = path.join(CACHE_DIR, 'bldrgst.json');

const TITLE_URL = (process.env.BLD_HUB_URL || 'https://apis.data.go.kr/1613000/BldRgstHubService/getBrTitleInfo').trim();
const RECAP_URL = (process.env.BLD_HUB_RECAP_URL || 'https://apis.data.go.kr/1613000/BldRgstHubService/getBrRecapTitleInfo').trim();

const HIT_TTL = 120 * 864e5;   // 대장 정보는 거의 안 바뀌어요 (월간 갱신)
const MISS_TTL = 30 * 864e5;   // 대장이 없는 지번도 한 달 뒤엔 다시 확인해요

const n = (v) => {
  const x = Number(String(v ?? '').replace(/,/g, '').trim());
  return Number.isFinite(x) && x !== 0 ? x : null;
};
const area = (v) => { const x = n(v); return x == null ? null : Math.round(x * 10) / 10; };
const ymd = (v) => { const s = String(v ?? '').replace(/\D/g, ''); return /^(19|20)\d{6}$/.test(s) ? s : ''; };

function kstDay() { return new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, ''); }

// 19자리 PNU: 시군구(5)+법정동(5)+대지구분(1)+본번(4)+부번(4)
export function pnuParts(pnu) {
  const s = String(pnu || '').replace(/\D/g, '');
  if (s.length !== 19) return null;
  const p = {
    sigunguCd: s.slice(0, 5),
    bjdongCd: s.slice(5, 10),
    platGbCd: s[10] === '2' ? '1' : '0', // 1:산, 0:대지 (2:블록은 PNU에 없음)
    bun: s.slice(11, 15).padStart(4, '0'),
    ji: s.slice(15, 19).padStart(4, '0')
  };
  if (!/^\d{5}$/.test(p.sigunguCd) || !/^\d{5}$/.test(p.bjdongCd) || p.sigunguCd === '00000') return null;
  return p;
}

const cacheKey = (p) => `${p.sigunguCd}${p.bjdongCd}${p.platGbCd}${p.bun}${p.ji}`;

// 표제부 응답에서 이 물건에 맞는 한 줄 고르기: 주소의 동 → 주건축물 → 연면적 큰 것
function pickTitleRow(rows, it) {
  const list = (rows || []).filter((r) => r && (r.mainPurpsCdNm || r.totArea || r.useAprDay));
  if (!list.length) return null;
  const dong = (String(it.addr || '').match(/(\d{1,4})\s*동(?!\s*(?:호|층))/) || [])[1];
  const score = (r) => {
    let s = 0;
    if (dong && String(r.dongNm || '').replace(/\D/g, '') === dong) s += 6;
    if (/주/.test(String(r.mainAtchGbCdNm || ''))) s += 3;
    if (/집합/.test(String(r.regstrKindCdNm || ''))) s += 1;
    s += Math.min(3, (n(r.totArea) || 0) / 20000);
    return s;
  };
  return list.slice().sort((a, b) => score(b) - score(a))[0];
}

function compact(r, extra = {}) {
  return {
    p: r.mainPurpsCdNm || '',                      // 주용도
    s: r.strctCdNm || r.etcStrct || '',            // 구조
    a: ymd(r.useAprDay),                           // 사용승인일
    ta: area(r.totArea),                           // 연면적
    pa: area(r.platArea),                          // 대지면적
    aa: area(r.archArea),                          // 건축면적
    gf: n(r.grndFlrCnt),                           // 지상층수
    uf: n(r.ugrndFlrCnt),                          // 지하층수
    hh: n(r.hhldCnt),                              // 세대수
    ho: n(r.hoCnt),                                // 호수
    dn: r.dongNm || '',                            // 동명
    bn: r.bldNm || '',                             // 건물명
    bc: n(r.bcRat),                                // 건폐율
    vr: n(r.vlRat),                                // 용적률
    ...extra
  };
}

// 인증키 미등록·활용신청 전에는 {OpenAPI_ServiceResponse:{cmmMsgHeader:{...}}} 형태로 오기도 해요
function headerOf(j) {
  const h = j.response?.header || j.header || j.cmmMsgHeader || j.OpenAPI_ServiceResponse?.cmmMsgHeader || {};
  return {
    code: String(h.resultCode ?? h.returnReasonCode ?? ''),
    msg: String(h.resultMsg ?? h.returnAuthMsg ?? h.errMsg ?? '')
  };
}

async function getJson(url, params) {
  const u = new URL(url);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, String(v));
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(u, { signal: AbortSignal.timeout(25000) });
      const text = await res.text();
      const brief = text.replace(/\s+/g, ' ').slice(0, 220);
      if (/^\s*\{/.test(text)) {
        const j = JSON.parse(text);
        const { code, msg } = headerOf(j);
        if (code === '03' || /NODATA/i.test(msg)) return { items: [], total: 0, code, msg, brief };
        if (code && !['00', '0', '000'].includes(code)) {
          const err = new Error(`API ${code} ${msg}`.slice(0, 160));
          // 서비스키 미등록·기한만료는 다시 불러도 같아요 (재시도로 호출 수를 낭비하지 않게)
          if (/^\d*[1-3]?\d?$/.test(code) && /SERVICE_KEY|등록되지 않은|기한|30\b/.test(msg)) err.fatal = true;
          throw err;
        }
        const body = j.response?.body || j.body || {};
        let it = body.items?.item ?? body.items ?? [];
        if (!Array.isArray(it)) it = it && typeof it === 'object' ? [it] : [];
        return { items: it, total: Number(body.totalCount || it.length), code, msg, brief };
      }
      // XML로 온 경우 (오류도 200으로 오므로 resultCode를 반드시 확인해요)
      const code = (text.match(/<resultCode>([^<]*)</) || [])[1] || '';
      const msg = (text.match(/<resultMsg>([^<]*)</) || [])[1] || '';
      if (code === '03' || /NODATA/i.test(msg)) return { items: [], total: 0, code, msg, brief };
      if (code && !['00', '0', '000'].includes(code)) throw new Error(`API ${code} ${msg}`.slice(0, 160));
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const out = [];
      const re = /<item>([\s\S]*?)<\/item>/g;
      let m;
      while ((m = re.exec(text))) {
        const o = {};
        const fr = /<([A-Za-z0-9_]+)>([^<]*)<\/\1>/g;
        let f;
        while ((f = fr.exec(m[1]))) o[f[1]] = f[2].trim();
        out.push(o);
      }
      return { items: out, total: out.length, code, msg, brief };
    } catch (e) {
      if (e.fatal || i === 2) throw e;
      await new Promise((r) => setTimeout(r, 800 * (i + 1)));
    }
  }
  return { items: [], total: 0 };
}

// 캐시에 남은 결과를 물건에 붙이기 (호출 없이)
export function applyCachedBld(items, store) {
  let hit = 0;
  for (const it of items) {
    if (it.cat === 'goods' || it.cat === 'car') continue;
    const p = pnuParts(it.pnu);
    if (!p) continue;
    const e = store?.[cacheKey(p)];
    if (e && e.r) { it.bl = e.r; hit++; }
  }
  return hit;
}

export async function attachBldRgst(items, key, log = console.log) {
  const raw = String(key || '').trim();
  let key0 = raw;
  try { key0 = decodeURIComponent(raw); } catch { /* 그대로 */ }
  if (!key0) { log('건축물대장: 인증키가 없어 건너뜀'); return { calls: 0, hits: 0, newFetch: 0, day: 0, limited: false }; }

  let store = {};
  let meta = { day: kstDay(), calls: 0, limited: false };
  const CACHE_V = 3; // 캐시 형식이 바뀌면 올려요 (예전 결과로 다시 채워지는 걸 막음)
  try {
    const j = JSON.parse(await fs.readFile(CACHE_FILE, 'utf8'));
    if (j && j.v === CACHE_V) { store = j.d || {}; meta = { ...meta, ...(j.m || {}) }; }
  } catch { /* 처음 */ }
  if (meta.day !== kstDay()) meta = { day: kstDay(), calls: 0, limited: false };

  const MAX_DAY = Number(process.env.BLD_MAX_DAY || 6000);
  const MAX_CALLS = Number(process.env.BLD_MAX_CALLS || 700);
  const now = Date.now();

  // 대상: 부동산 + 19자리 PNU. 아직 캐시에 없거나 오래된 것만, 화면에 먼저 보일 만한 것부터
  const cands = [];
  const seen = new Set();
  let hits = 0;
  for (const it of items) {
    if (it.cat === 'goods' || it.cat === 'car') continue;
    const p = pnuParts(it.pnu);
    if (!p) continue;
    const k = cacheKey(p);
    if (seen.has(k)) continue;
    seen.add(k);
    const e = store[k];
    const ttl = e && e.r ? HIT_TTL : MISS_TTL;
    if (e && now - (e.t || 0) < ttl) { if (e.r) { it.bl = e.r; hits++; } continue; }
    cands.push({ k, p, it });
  }
  // 주거·상가 먼저, 감정가 대비 낮은 값·수도권 먼저 (사람이 먼저 볼 물건부터 정보가 붙게)
  const prio = (c) => (c.it.cat === 'home' ? 3 : c.it.cat === 'shop' ? 2 : 1) + (/서울|경기|인천/.test(c.it.sd || '') ? 1 : 0)
    + (c.it.rate != null ? (100 - c.it.rate) / 100 : 0);
  cands.sort((a, b) => prio(b) - prio(a));

  const budget = Math.max(0, Math.min(MAX_CALLS, MAX_DAY - (meta.calls || 0)));
  let calls = 0, newFetch = 0, fails = 0, authFail = 0, limited = !!meta.limited;
  let sampleBrief = '';
  let stopped = '';

  if (limited) stopped = '오늘 호출 한도에 걸린 기록이 있어 건너뜀';
  else if (!cands.length) stopped = '새로 부를 지번 없음';
  else if (budget <= 0) stopped = `오늘 호출 예산(${MAX_DAY})을 다 씀`;

  async function one(c) {
    if (calls >= budget || limited) return;
    const { p, k, it } = c;
    const params = { serviceKey: key0, sigunguCd: p.sigunguCd, bjdongCd: p.bjdongCd, platGbCd: p.platGbCd, bun: p.bun, ji: p.ji, startDate: '19000101', endDate: kstDay(), numOfRows: 50, pageNo: 1, _type: 'json' };
    calls++;
    try {
      let { items: rows, brief } = await getJson(TITLE_URL, params);
      if (!sampleBrief && brief) sampleBrief = `표제부 ${k}: ${brief}`;
      let row = pickTitleRow(rows, it);
      let rec = row ? compact(row) : null;
      // 표제부가 없으면 총괄표제부로 한 번 더 (아파트 단지처럼 동별 표제부가 없는 경우)
      // 토지 물건은 건물이 없어 총괄표제부까지 부를 필요가 없어요 (호출 수 절약)
      if (!rec && RECAP_URL && it.cat !== 'land' && !/^토지/.test(String(it.use || ''))) {
        calls++;
        const r2 = await getJson(RECAP_URL, params);
        row = pickTitleRow(r2.items, it);
        if (row) rec = compact(row, { recap: 1 });
      }
      store[k] = { t: Date.now(), r: rec || null };
      newFetch++;
    } catch (e) {
      const msg = String(e.message || e);
      fails++;
      // 인증키가 이 API에 등록되지 않은 경우(활용신청 전)에는 이번 빌드만 멈춰요.
      // 하루 전체를 막지 않으므로, 승인되면 다음 빌드부터 바로 정보가 붙어요.
      if (/SERVICE_KEY|등록되지 않은|403|401|30\s/.test(msg)) authFail++;
      if (/429|LIMITED|한도/.test(msg) || /LIMITED_NUMBER/.test(msg)) { limited = true; stopped = 'API가 오늘 호출 한도를 알려옴'; }
      if (fails <= 3) log('건축물대장 실패', k, msg.slice(0, 120));
      if (authFail >= 3) stopped = '인증키가 이 서비스에 등록되지 않은 것으로 보임(활용신청 전이면 이 단계만 건너뜀)';
    }
    await new Promise((r) => setTimeout(r, 90));
  }

  let i = 0;
  async function worker() { while (!limited && i < cands.length && calls < budget && authFail < 3) await one(cands[i++]); }
  await Promise.all([worker(), worker(), worker()]);

  // 받은 결과를 이번 목록에 바로 반영
  for (const it of items) {
    if (it.bl || it.cat === 'goods' || it.cat === 'car') continue;
    const p = pnuParts(it.pnu);
    if (!p) continue;
    const e = store[cacheKey(p)];
    if (e && e.r) { it.bl = e.r; hits++; }
  }

  meta.calls = (meta.calls || 0) + calls;
  if (limited) meta.limited = true;
  await fs.mkdir(CACHE_DIR, { recursive: true });
  await fs.writeFile(CACHE_FILE, JSON.stringify({ v: CACHE_V, m: meta, d: store }));
  log(`건축물대장: 호출 ${calls}건 · 새로 받음 ${newFetch}건 · 정보 붙은 물건 ${hits}건 · 오늘 누적 ${meta.calls}건${limited ? ' (한도/오류로 중단)' : ''}${stopped ? ` — ${stopped}` : ''}`);
  if (!hits && sampleBrief) log(`건축물대장 응답 예시 — ${sampleBrief}`);
  return { calls, hits, newFetch, day: meta.calls, limited };
}

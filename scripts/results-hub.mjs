// 낙찰 결과 허브(/results) — 월별·지역별로 낙찰 결과 페이지(/item/아이디)를 이어 주는 목록
//
// 왜 만드나: 낙찰 결과 1만여 쪽은 사이트맵에만 있고 사이트 안에서 가는 길이 없어서
// 검색로봇이 '고아 페이지'로 보고 색인을 미뤘어요. 허브는 그 쪽들로 가는 실제 링크를 만들어요.
//
// 어떻게 만드나:
//  - 허브 화면은 Cloudflare Pages 함수(functions/results/[[path]].js)가 그려요(정적 파일 수 2만 개 한도 보호).
//  - 이 스크립트는 함수가 읽을 목록(data/results/*.json)만 만들어요. 낙찰 결과가 늘어도 파일 몇 개만 바뀌어요.
//  - 목록에 넣는 물건은 사이트맵(sitemap-results-*.xml)과 똑같이 ARC_SOLD(진행 중이 아닌 낙찰)만 써요.
//    그래야 '허브로 갈 수 있는 쪽 = 사이트맵에 있는 쪽'이 정확히 맞아요.
import fs from 'node:fs/promises';
import path from 'node:path';

// 한 쪽에 넣는 물건 수. 100건이면 1만여 건이 100쪽 남짓이 되고, 한 쪽 링크가 100개를 넘지 않아요.
export const PAGE_SIZE = 100;

// 시·도(온비드 원자료 표기 → 주소 조각 → 보여 줄 이름 → 주소 조각)
const SIDO = ['서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주'];
const SD_SLUG = { 서울: 'seoul', 부산: 'busan', 대구: 'daegu', 인천: 'incheon', 광주: 'gwangju', 대전: 'daejeon', 울산: 'ulsan', 세종: 'sejong', 경기: 'gyeonggi', 강원: 'gangwon', 충북: 'chungbuk', 충남: 'chungnam', 전북: 'jeonbuk', 전남: 'jeonnam', 경북: 'gyeongbuk', 경남: 'gyeongnam', 제주: 'jeju' };
// 온비드에 실제로 없는 이름('전남광주통합특별시')은 화면에서만 '전남·광주'로 읽어요(모아보기와 같은 규칙)
const SD_EXTRA = { 전남광주통합: { slug: 'jeonnam-gwangju', label: '전남·광주' } };
const SD_LABEL = { 전남광주통합: '전남·광주' };
const sdDisplay = (sd) => SD_LABEL[sd] || sd || '';
// 물건 이름에 남아 있는 '전남광주통합특별시'도 화면에서는 '전남·광주'로 읽어요(통계·모아보기와 같은 규칙).
const tidyName = (t) => String(t || '').replace(/전남광주통합\s*특별시|전남광주통합/g, '전남·광주').replace(/\s+/g, ' ').trim();

const CAT_NAME = { home: '아파트·주택', shop: '상가·업무', land: '토지', etc: '부동산', goods: '동산', car: '차량' };
const SUB_NAME = { gold: '금·귀금속', luxury: '명품·시계', elec: '전자기기', machine: '기계·장비', living: '생활·가구', goods_etc: '동산', car: '자동차', bike: '오토바이', heavy: '중장비·선박' };

// functions/item/[id].js의 readableName과 같은 규칙이에요(허브 링크 글자와 물건 페이지 제목이 같아야 해요).
// 온비드가 개인정보로 이름을 가린 물건(****)은 지역·종류·면적으로 다시 만들어요.
function readableName(a, what) {
  const raw = String(a.t ?? '').replace(/\s+/g, ' ').trim();
  const masked = /\*{2,}/.test(raw);
  const cleaned = raw.replace(/\*{2,}/g, ' ').replace(/(^|\s)(미상|불상)(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
  const broken = !cleaned || /^(undefined|null)$/i.test(cleaned);
  if (!masked && !broken && cleaned.length >= 2) return cleaned;
  const kind = String(a.u || what || '물건').replace(/\s+/g, ' ').trim();
  const area = a.ar ? ` ${Number(a.ar).toLocaleString('ko-KR')}㎡` : '';
  const where = [a.sd, a.sg].filter(Boolean).join(' ');
  const head = broken ? where : cleaned;
  const tail = kind && !head.includes(kind) ? ` ${kind}${area}` : area;
  const out = `${head}${tail}`.replace(/\s+/g, ' ').trim() || `${where} ${kind}`.trim();
  return out && out !== '물건' ? out : '공매 물건';
}

const shortSido = (s) => String(s || '').replace(/특별자치시|특별자치도|특별시|광역시/g, '')
  .replace(/^충청북도$/, '충북').replace(/^충청남도$/, '충남').replace(/^전라북도$|^전북$/, '전북').replace(/^전라남도$/, '전남')
  .replace(/^경상북도$/, '경북').replace(/^경상남도$/, '경남').replace(/도$/, '');

// 시·도 이름 하나를 정본 이름으로. 원자료에 시·군 이름이 시·도 자리에 들어오는 경우가 있어
// (예: '제천시', '공주시') 주소·물건명 첫머리에서 다시 찾아요.
function sidoOf(a) {
  const tidy = (v) => String(v || '').replace(/\*/g, ' ').replace(/\s+/g, ' ').trim();
  const fromToken = (tok) => {
    const t = tidy(tok);
    if (!t) return '';
    const s = shortSido(t);
    if (SIDO.includes(s)) return s;
    if (SD_EXTRA[s]) return s;
    if (/시$/.test(t) && SIDO.includes(t.slice(0, -1))) return t.slice(0, -1); // '서울시'·'인천시'
    return '';
  };
  const own = fromToken(a.sd);
  if (own) return own;
  for (const src of [a.ad, a.t]) {
    const tok = tidy(src).split(' ')[0];
    const s = fromToken(tok);
    if (s) return s;
  }
  return '';
}

const median = (a) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};

const pagesOf = (n) => Math.max(1, Math.ceil(n / PAGE_SIZE));

export async function buildResultsHub(DIST, { arc = {}, sold = [], site = 'https://gongmae24.com', updatedAt = '', assetV = '', log = () => {} } = {}) {
  const rows = [];
  let noRegion = 0;
  for (const x of sold) {
    const a = arc[x.id];
    if (!a) continue;
    const r = a.r;
    if (!r || r[4] || !r[0]) continue; // 낙찰된 것만
    const sd = sidoOf(a);
    if (!sd) noRegion++;
    const what = SUB_NAME[a.s] || CAT_NAME[a.c] || '물건';
    rows.push({
      id: x.id,
      t: tidyName(readableName(a, what)).slice(0, 70),
      sd,
      sg: String(a.sg || '').replace(/\*/g, '').trim().slice(0, 12),
      price: r[0] || 0,
      rate: r[1] > 0 && r[1] < 1000 ? r[1] : 0,
      bid: r[2] > 0 ? r[2] : 0,
      date: String(r[3] || '').slice(0, 10),
      ap: a.ap || 0,
      fl: a.fl || 0
    });
  }
  rows.sort((x, y) => String(y.date).localeCompare(String(x.date)) || y.price - x.price);

  const dir = path.join(DIST, 'data', 'results');
  await fs.mkdir(path.join(dir, 'm'), { recursive: true });
  await fs.mkdir(path.join(dir, 'r'), { recursive: true });

  // 파일 안에서는 배열로 짧게 써요 (용량·전송 시간을 줄이려고): [아이디, 이름, 시·도, 시·군·구, 낙찰가, 낙찰가율, 입찰자, 개찰일, 감정가, 유찰]
  const pack = (r) => [r.id, r.t, sdDisplay(r.sd), r.sg, r.price, r.rate, r.bid, r.date, r.ap, r.fl];

  // 달별
  const monthMap = new Map();
  for (const r of rows) {
    const k = r.date.slice(0, 7);
    if (!k) continue;
    if (!monthMap.has(k)) monthMap.set(k, []);
    monthMap.get(k).push(r);
  }
  const months = [...monthMap.keys()].sort().reverse().map((k) => {
    const list = monthMap.get(k);
    const rates = list.map((r) => r.rate).filter((v) => v);
    return { k, n: list.length, p: pagesOf(list.length), med: median(rates), first: list.map((r) => r.date).sort()[0], last: list.map((r) => r.date).sort().pop() };
  });
  for (const m of months) {
    await fs.writeFile(path.join(dir, 'm', `${m.k}.json`), JSON.stringify({ k: m.k, n: m.n, rows: monthMap.get(m.k).map(pack) }));
  }

  // 시·도별
  const sidoMap = new Map();
  for (const r of rows) {
    if (!r.sd) continue;
    if (!sidoMap.has(r.sd)) sidoMap.set(r.sd, []);
    sidoMap.get(r.sd).push(r);
  }
  const sidos = [...sidoMap.entries()].map(([sd, list]) => {
    const slug = SD_SLUG[sd] || (SD_EXTRA[sd] && SD_EXTRA[sd].slug) || '';
    const rates = list.map((r) => r.rate).filter((v) => v);
    return { sd, slug, name: SD_LABEL[sd] || sd, n: list.length, p: pagesOf(list.length), med: median(rates), last: list.map((r) => r.date).sort().pop() };
  }).filter((x) => x.slug && x.n).sort((a, b) => b.n - a.n);
  for (const s of sidos) {
    await fs.writeFile(path.join(dir, 'r', `${s.slug}.json`), JSON.stringify({ slug: s.slug, name: s.name, n: s.n, rows: sidoMap.get(s.sd).map(pack) }));
  }

  // 첫 화면에 보여 줄 것: 최근 낙찰 60건, 감정가보다 비싸게 팔린 10건, 감정가 절반 아래로 팔린 10건
  const rates = rows.map((r) => r.rate).filter((v) => v);
  const latest = rows.slice(0, 60).map(pack);
  const high = rows.filter((r) => r.rate >= 100).sort((a, b) => b.rate - a.rate || b.price - a.price).slice(0, 10).map(pack);
  const low = rows.filter((r) => r.rate > 0 && r.rate <= 50).sort((a, b) => a.rate - b.rate || b.price - a.price).slice(0, 10).map(pack);

  const index = {
    v: 1,
    assetV,
    updated: updatedAt,
    total: rows.length,
    page: PAGE_SIZE,
    med: median(rates),
    months,
    sidos,
    latest,
    high,
    low
  };
  await fs.writeFile(path.join(dir, 'index.json'), JSON.stringify(index));

  // 사이트맵에 넣을 주소들
  const urls = ['/results'];
  for (const m of months) for (let p = 1; p <= m.p; p++) urls.push(p === 1 ? `/results/${m.k}` : `/results/${m.k}/page/${p}`);
  for (const s of sidos) for (let p = 1; p <= s.p; p++) urls.push(p === 1 ? `/results/${s.slug}` : `/results/${s.slug}/page/${p}`);

  const bytes = Buffer.byteLength(JSON.stringify(index)) + months.reduce((n, m) => n + monthMap.get(m.k).length * 110, 0);
  log(`낙찰 결과 허브: ${rows.length.toLocaleString('ko-KR')}건 → 달 ${months.length}개(쪽 ${months.reduce((n, m) => n + m.p, 0)})·지역 ${sidos.length}곳(쪽 ${sidos.reduce((n, s) => n + s.p, 0)}) = 주소 ${urls.length}개 (약 ${Math.round(bytes / 1024).toLocaleString('ko-KR')}KB)${noRegion ? `, 지역 모르는 물건 ${noRegion.toLocaleString('ko-KR')}건은 달 목록에만` : ''}`);
  return { urls, total: rows.length, months: months.length, sidos: sidos.length };
}

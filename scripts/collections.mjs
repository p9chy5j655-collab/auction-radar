// 지역·종류별 모아보기 페이지 (/c/*.html)
// 검색엔진에서 "서울 아파트 공매", "공매 골드바" 같은 말로 찾아 들어오는 입구이자, 사람이 종류별로 훑어보는 목록이에요.
// 모든 문장은 실제 데이터에서 센 숫자로만 만들어요(지어낸 설명 없음).
import fs from 'node:fs/promises';
import path from 'node:path';
import { SRC_KO } from './sources.mjs';

// 받침에 맞게 '을/를' 붙이기(한글로 끝나지 않으면 '을(를)' 그대로)
const eulReul = (w) => { const c = String(w).trim().slice(-1).charCodeAt(0); if (!(c >= 0xac00 && c <= 0xd7a3)) return `${w}을(를)`; return `${w}${(c - 0xac00) % 28 ? '을' : '를'}`; };
const SD_SLUG = {
  서울: 'seoul', 경기: 'gyeonggi', 인천: 'incheon', 부산: 'busan', 대구: 'daegu', 광주: 'gwangju', 대전: 'daejeon', 울산: 'ulsan', 세종: 'sejong',
  강원: 'gangwon', 충북: 'chungbuk', 충남: 'chungnam', 전북: 'jeonbuk', 전남: 'jeonnam', 전남광주통합: 'jeonnam-gwangju', 경북: 'gyeongbuk', 경남: 'gyeongnam', 제주: 'jeju'
};
const SD_ORDER = Object.keys(SD_SLUG);
const SD_LABEL = { 전남광주통합: '전남·광주' };

// 부동산 종류: 아파트 / 주택·빌라 / 상가·업무 / 토지
const RE_TYPES = [
  { key: 'apt', name: '아파트', test: (it) => it.cat === 'home' && /아파트/.test(it.use || '') && !/상가|근린|오피스텔|점포/.test(it.t || ''), appCat: 'home',
    tip: '아파트는 국토교통부 실거래가와 비교할 수 있는 경우가 많아요. 물건 화면에서 같은 단지 최근 거래가를 함께 보세요. 공매 아파트는 대부분 낙찰자가 직접 명도(사는 사람 내보내기)를 해야 하니 점유 상태를 공고문에서 확인하세요.' },
  { key: 'house', name: '주택·빌라', test: (it) => it.cat === 'home' && !/아파트/.test(it.use || ''), appCat: 'home',
    tip: '다세대·단독주택은 시세 자료가 적어 감정가만 보고 판단하기 쉬워요. 대항력 있는 임차인이 있으면 보증금을 낙찰자가 떠안을 수 있으니, 공고문 유의사항과 전입 여부를 꼭 확인하세요.' },
  { key: 'shop', name: '상가·업무시설', test: (it) => it.cat === 'shop', appCat: 'shop',
    tip: '상가는 임차인, 밀린 관리비, 업종 제한이 수익을 크게 좌우해요. 감정가보다 현재 임대료와 공실 여부를 먼저 따져 보세요.' },
  { key: 'land', name: '토지', test: (it) => it.cat === 'land', appCat: 'land',
    tip: '토지는 도로에 닿아 있는지, 용도지역이 무엇인지에 따라 쓸모가 완전히 달라요. 토지이음(eum.go.kr)에서 지번으로 용도지역과 규제를 먼저 확인하세요. 지분만 파는 물건도 많아요.' }
];
// 동산·차량 종류
const G_TYPES = [
  { key: 'gold', name: '금·귀금속', h: '금·귀금속·골드바', tip: '귀금속은 무게와 순도로 값이 정해져요. 오늘 금 시세 × 무게보다 높게 쓰면 손해예요. 장신구의 세공비는 되팔 때 거의 쳐 주지 않아요.' },
  { key: 'luxury', name: '명품·시계', h: '명품·시계', tip: '감정가가 정품을 보장하지 않고 반품도 안 돼요. 새 제품 가격과 중고 시세를 함께 보고 보수적으로 쓰세요.' },
  { key: 'car', name: '중고차', h: '중고차', tip: '낙찰가 말고도 이전등록비(차량가의 약 7%)와 탁송비가 들어요. 성능점검기록이 없는 경우가 많아 보관 장소에서 직접 확인하는 게 좋아요.' },
  { key: 'bike', name: '오토바이', h: '오토바이', tip: '이륜차는 사용신고(번호판) 이전 절차가 따로 있어요. 보관 상태와 서류를 공고문에서 확인하세요.' },
  { key: 'elec', name: '전자기기', h: '전자기기·노트북·카메라', tip: '작동 여부와 구성품이 확인되지 않는 경우가 많아요. 출시 연도가 오래될수록 중고 값이 빨리 내려가요.' },
  { key: 'living', name: '생활·가구', h: '생활용품·가구', tip: '중고 가구·생활용품은 되팔 때 값이 낮고 운반비가 들어요. 직접 쓸 물건만 최저가 근처에서 노려 보세요.' },
  { key: 'machine', name: '기계·장비', h: '기계·장비', tip: '해체·운반·설치 비용은 낙찰자가 내는 경우가 대부분이에요. 견적을 먼저 받아 보고 그만큼 낮춰 쓰세요.' },
  { key: 'heavy', name: '중장비·선박', h: '중장비·선박', tip: '트레일러·크레인 운반비와 등록 비용이 커요. 면허·자격이 필요한 장비인지도 확인하세요.' }
];

export async function buildCollections({ DIST, SITE, ASSET_V, items, results, updatedAt, esc, won, kdate, SD_SHORT, arcCars = [], arcGoods = [], arcAll = [] }) {
  const now = Date.now();
  const dir = path.join(DIST, 'c');
  await fs.mkdir(dir, { recursive: true });
  const sdOf = (it) => SD_SHORT(it.sd);
  const ok = (it) => !it.trap && it.min && !(it.rate != null && it.rate < 30);
  const pages = []; // { slug, name, list, res, tip, kind, sd, typeKey, appHref }
  const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };
  // 2026-12-14 (90일 계획 2·3장): 결과 보관소의 최근 1년 결과를 물건과 같은 모양으로 바꿔 두고,
  // 모아보기마다 '이 페이지에서만 나오는 숫자'(낙찰가율 중간값·평균 입찰자·표본 수와 기간)를 붙여요.
  const yearAgo = new Date(now - 365 * 864e5).toISOString().slice(0, 10);
  const ARC = arcAll.filter((a) => a && a.r && a.r[3] && a.r[3] >= yearAgo).map((a) => ({
    cat: a.c, sub: a.s, use: a.u || '', t: a.t || '', sd: a.sd, sgg: a.sg, min: a.mn, appr: a.ap, fails: a.fl || 0,
    price: a.r[0], rate: a.r[1], bidders: a.r[2] || 0, d: a.r[3], fail: !!a.r[4] }));
  const isRe = (x) => !(x.cat === 'goods' || x.cat === 'car');

  // 부동산: 시도 × 종류, 그리고 전국 종류
  for (const T of RE_TYPES) {
    const all = items.filter((it) => !(it.cat === 'goods' || it.cat === 'car') && T.test(it));
    const allRes = results.filter((r) => !(r.cat === 'goods' || r.cat === 'car') && (T.key === 'apt' ? r.cat === 'home' && /아파트/.test(r.use || '') : T.key === 'house' ? r.cat === 'home' && !/아파트/.test(r.use || '') : r.cat === T.appCat));
    const allMatch = (x) => isRe(x) && T.test(x);
    if (all.filter(ok).length >= 5) pages.push({ match: allMatch, statIdx: true, slug: `all-${T.key}`, name: `전국 ${T.name}`, h1: `전국 ${T.name} 공매`, list: all, res: allRes, cond: { types: [T.key] }, condLabel: `전국 ${T.name}`, tip: T.tip, kind: 're', typeKey: T.key, appHref: `/realestate?cat=${T.appCat}` });
    for (const sd of SD_ORDER) {
      const list = all.filter((it) => sdOf(it) === sd);
      // 지역×종류는 기본 검색 의도라, 진행 물건이 적어도 지난 1년 결과가 10건 이상이면 통계 중심 페이지로 남겨요
      const match = (x) => allMatch(x) && sdOf(x) === sd;
      const arcN = ARC.filter(match).length;
      if (list.filter(ok).length < 3 && arcN < 10) continue;
      const label = SD_LABEL[sd] || sd;
      pages.push({ match, statIdx: true, slug: `${SD_SLUG[sd]}-${T.key}`, cond: { sidos: [sd], types: [T.key] }, condLabel: `${label} ${T.name} 새 공매`, name: `${label} ${T.name}`, h1: `${label} ${T.name} 공매`, list, res: allRes.filter((r) => SD_SHORT(r.sd) === sd), tip: T.tip, kind: 're', sd, typeKey: T.key,
        // 12-13: '국유지 공매 서울'처럼 찾는 사람용 — 시·도 토지 페이지 제목에 국유지를 함께 써요(공매만 다룸)
        ...(T.key === 'land' ? { h1: `${label} 토지·국유지 공매`, titleKw: "주변 시세·낙찰가 비교", guide: 'state-land-auction' } : {}),
        appHref: `/realestate?cat=${T.appCat}&q=${encodeURIComponent(label.replace('·', ' '))}` });
    }
  }
  // 동산·차량
  for (const T of G_TYPES) {
    const list = items.filter((it) => (it.cat === 'goods' || it.cat === 'car') && it.sub === T.key);
    if (list.filter(ok).length < 3) continue;
    pages.push({ match: (x) => !isRe(x) && x.sub === T.key, statIdx: true, slug: `goods-${T.key}`, cond: ['gold', 'luxury', 'elec', 'car'].includes(T.key) ? { types: [T.key] } : null, condLabel: `${T.name} 새 공매`, name: T.name, h1: `${T.h} 공매`, ...(T.key === 'car' ? { titleKw: '압류 차량 공매 감정가·실제 낙찰가 비교' } : {}), list, res: results.filter((r) => r.sub === T.key), tip: T.tip, kind: 'goods', typeKey: T.key,
      appHref: `/?cat=${T.key === 'bike' ? 'car' : T.key}` });
  }
  // 특별 모음
  const cheapGoods = items.filter((it) => (it.cat === 'goods' || it.cat === 'car') && !['right', 'stock'].includes(it.sub) && it.min && it.min <= 1e6);
  if (cheapGoods.filter(ok).length >= 5) pages.push({ match: (x) => !isRe(x) && !['right', 'stock'].includes(x.sub) && x.min && x.min <= 1e6, slug: 'goods-under-1m', name: '100만원 이하 물건', h1: '100만원 이하 소액 공매 물건', titleKw: '금·전자기기·생활용품 소액 공매', list: cheapGoods, res: [], cond: { max: 1000000 }, condLabel: '100만원 이하', tip: '소액 물건은 공매를 처음 연습하기 좋아요. 다만 운반비·택배비가 물건값보다 클 수 있으니 보관 장소부터 확인하고, 입찰보증금(보통 10%)도 미리 준비하세요.', kind: 'goods', typeKey: 'cheap', appHref: '/' });
  const cheapHome = items.filter((it) => it.cat === 'home' && it.min && it.min <= 1e8);
  if (cheapHome.filter(ok).length >= 5) pages.push({ match: (x) => x.cat === 'home' && x.min && x.min <= 1e8, slug: 'home-under-100m', name: '1억 이하 집', h1: '1억 이하 아파트·주택 공매', titleKw: '소액 내 집 마련 온비드 물건', list: cheapHome, res: [], cond: { max: 100000000, types: ['apt', 'house'] }, condLabel: '1억 이하 집', tip: RE_TYPES[1].tip, kind: 're', typeKey: 'cheap', appHref: '/realestate?f=u1e' });
  const half = items.filter((it) => !(it.cat === 'goods' || it.cat === 'car') && it.rate != null && it.rate <= 50 && it.rate >= 30);
  if (half.filter(ok).length >= 5) pages.push({ match: (x) => isRe(x) && x.appr && x.min && x.min / x.appr <= 0.5 && x.min / x.appr >= 0.3, slug: 're-half', name: '반값 부동산', h1: '온비드 반값 아파트·부동산 공매', titleKw: '감정가 50% 이하 아파트·토지·상가', list: half, res: [], extra: ' 감정가의 30% 아래로 내려간 물건은 유찰 사유가 뚜렷한 경우가 많아 목록에서 뺐어요.', tip: '여러 번 유찰돼 값이 내려간 물건이에요. 온비드는 유찰될 때마다 보통 감정가의 10%씩 내려가고, 최저 입찰가가 감정가의 20% 밑으로는 내려가지 않아요. 싸진 데는 이유가 있으니 유찰 횟수와 공고문 유의사항(임차인, 지분, 건물만·토지만 매각, 농지 취득자격)을 먼저 보세요.', kind: 're', typeKey: 'half', appHref: '/realestate?f=half' });
  // 유찰 3회 이상: '유찰 3회 공매', '여러 번 유찰된 급매'로 찾는 사람을 위한 입구 (값이 내려간 만큼 사유가 있는 물건이에요)
  const fail3 = items.filter((it) => !(it.cat === 'goods' || it.cat === 'car') && (it.fails || 0) >= 3);
  if (fail3.filter(ok).length >= 5) pages.push({ match: (x) => isRe(x) && x.fails >= 3, slug: 're-fail3', name: '유찰 3회 이상 급매', h1: '유찰 3회 이상 부동산 공매', titleKw: '여러 번 유찰돼 최저가가 내려간 급매 아파트·토지·상가', list: fail3, res: [], cond: { fails: 3 }, condLabel: '유찰 3회 이상', tip: '세 번 이상 팔리지 않아 값을 낮춰 다시 내놓은 물건이에요. 온비드는 유찰될 때마다 보통 감정가의 10%씩(최저 20%까지) 내려가요. 값이 내려간 데는 이유가 있으니 임차인(대항력·배당요구), 지분 매각, 건물만·토지만 매각, 농지 취득자격 같은 조건을 공고문에서 먼저 확인하고, 현장 상태가 사진과 다를 수 있다는 점도 감안하세요.', kind: 're', typeKey: 'fail3', appHref: '/realestate?f=f3' });
  // 새로 나온 물건: '새로 나온 공매', '신규 공매 물건'으로 찾는 사람을 위한 입구
  const fresh = items.filter((it) => !(it.cat === 'goods' || it.cat === 'car') && it.isNew);
  if (fresh.filter(ok).length >= 5) pages.push({ slug: 're-new', name: '새로 나온 부동산', h1: '새로 나온 부동산 공매', titleKw: '최근 공고된 신규 아파트·토지·상가', list: fresh, res: [], tip: '새로 공고돼 처음 입찰에 나온 물건이에요. 첫 회차는 감정가 그대로(100%) 시작하는 경우가 많아 반값 물건보다 비싸지만, 유찰을 거치지 않아 권리관계가 단순한 편이에요. 입찰 시작일과 마감일, 입찰보증금(최저가의 10%) 납부 기한을 먼저 확인하세요.', kind: 're', typeKey: 'new', appHref: '/realestate?f=new' });

  // 지역별 반값 부동산: '서울 반값 부동산 공매', '경기 반값 아파트 공매'처럼 실제로 찾는 말
  for (const sd of SD_ORDER) {
    const label = SD_LABEL[sd] || sd;
    const hl = half.filter((it) => sdOf(it) === sd);
    if (hl.filter(ok).length < 3) continue;
    const apt = hl.filter((it) => RE_TYPES[0].test(it));
    const aptN = apt.filter(ok).length;
    pages.push({ match: (x) => isRe(x) && sdOf(x) === sd && x.appr && x.min && x.min / x.appr <= 0.5 && x.min / x.appr >= 0.3, slug: `${SD_SLUG[sd]}-half`, name: `${label} 반값 부동산`, h1: `${label} 반값 아파트·부동산 공매`, titleKw: `${aptN >= 1 ? '반값 아파트·' : ''}감정가 50% 이하 집·땅·상가`,
      list: hl, res: [], tip: '여러 번 유찰돼 값이 내려간 물건이에요. 싸진 데는 이유가 있을 수 있으니 유찰 횟수와 공고문 유의사항(임차인, 지분, 건물만·토지만 매각)을 먼저 보세요.', kind: 're', sd, typeKey: 'half',
      appHref: `/realestate?tab=halfre&q=${encodeURIComponent(label.replace('·', ' '))}` });
  }
  // 이번 주 마감: '이번 주 마감 공매', '마감 임박 공매'로 찾는 사람용. 긴급성이 있어 알림·재방문으로 이어지기 쉬워요(90일 계획 조건 페이지 3번)
  {
    const wk = items.filter((it) => { const h = it.en ? (new Date(it.en).getTime() - now) / 3600e3 : -1; return h > 0 && h <= 7 * 24 && !['right', 'stock'].includes(it.sub) && !it.lowValue && (it.min || 0) >= 1e4; });
    if (wk.filter(ok).length >= 5) pages.push({ slug: 'closing-week', name: '이번 주 마감', h1: '이번 주 마감 공매 물건', titleKw: '7일 안에 입찰이 끝나는 부동산·차량·명품', list: wk, res: [], sortSoon: true,
      tip: '7일 안에 입찰이 끝나는 물건이에요. 온비드 입찰은 마감 시각까지 입찰서 제출과 입찰보증금(보통 최저가의 10%) 입금을 모두 끝내야 해요. 보증금은 가상계좌로 내는데 은행 이체 한도에 걸리는 경우가 많으니, 마감 전날까지 이체 한도와 공동·금융인증서를 미리 확인하세요. 마감이 가까운 물건이라고 서둘러 높게 쓰지 말고, 최대 입찰가를 먼저 정해 두세요.',
      kind: 're', typeKey: 'week', guide: 'onbid-deposit-refund', appHref: '/?tab=soon' });
  }
  // 12-15: 캠코 압류재산 공매 — 매주 '캠코 압류재산 공매 N건' 기사가 나와 그 말로 찾는 사람이 들어올 입구예요.
  // 지금 입찰 중이거나 7일 안에 입찰이 시작되는 압류재산만 모아요. 제목에는 실제로 센 건수와 가장 많은 입찰 기간을 써요.
  {
    const wk7 = now + 7 * 24 * 3600e3;
    const kam = items.filter((it) => /압류재산/.test(it.prop || '') && it.en && new Date(it.en).getTime() > now && (!it.st || new Date(it.st).getTime() <= wk7) && !['right', 'stock'].includes(it.sub) && !it.lowValue && (it.min || 0) >= 1e4);
    if (kam.filter(ok).length >= 5) {
      const md = (d) => { const x = new Date(new Date(d).getTime() + 9 * 3600e3); return `${x.getUTCMonth() + 1}/${x.getUTCDate()}`; };
      const per = new Map();
      for (const it of kam) { if (!it.st) continue; const k = `${md(it.st)}~${md(it.en)}`; per.set(k, (per.get(k) || 0) + 1); }
      const topPer = [...per.entries()].sort((a, b) => b[1] - a[1])[0];
      const n70 = kam.filter((it) => ok(it) && it.rate != null && it.rate <= 70).length;
      pages.push({ slug: 'kamco-seized', name: '캠코 압류재산', h1: '캠코 압류재산 공매',
        titleKw: [topPer ? `${topPer[0]} 입찰` : '', n70 ? `감정가 70% 이하 ${n70.toLocaleString('ko-KR')}건` : ''].filter(Boolean).join(' · ') || '온비드 압류재산 시세 비교',
        list: kam, res: [], sortSoon: true,
        extra: ' 한국자산관리공사(캠코)가 세금 체납으로 압류한 재산을 온비드에서 파는 물건만 모았어요.',
        tip: '압류재산 공매는 캠코가 체납 세금을 받으려고 파는 물건이에요. 유찰되면 다음 주에 최초 매각예정가의 10%씩 내려가 최대 50%까지 낮아져요. 낙찰받아도 점유자를 내보내는 일(명도)은 낙찰자가 직접 해야 하고, 잔금 전에 체납자가 세금을 내면 매각이 취소될 수 있어요. 입찰보증금은 보통 최저 입찰가의 10%예요.',
        kind: 're', typeKey: 'kamco', appHref: '/?tab=soon' });
    }
  }
  // 12-15: 사람들이 실제로 찾는 말에 맞춘 입구를 더 열어요. 진행 중 물건이 5건 이상일 때만 만들어서 얇은 페이지는 생기지 않아요.
  {
    const useOf = (x) => `${x.use || ''} ${x.t || ''}`;
    const FARM = /(^|[\s·/(])(전|답|과수원|농지)([\s·/)]|$)/;
    const EXTRA = [
      { slug: 'officetel', name: '오피스텔', h1: '오피스텔 공매', titleKw: '온비드 오피스텔 감정가·실거래가 비교',
        match: (x) => isRe(x) && (/오피스텔/.test(x.use || '') || (/오피스텔/.test(x.t || '') && !/근린|상가|점포|판매|사무소/.test(useOf(x)))),
        tip: '오피스텔은 주거용인지 업무용인지에 따라 세금과 대출이 달라져요. 관리비 체납이 있으면 낙찰자가 공용부분 관리비를 떠안을 수 있으니 관리사무소에 미리 물어보고, 같은 건물 최근 실거래가와 비교해 보세요.' },
      { slug: 'farmland', name: '농지(전·답)', h1: '농지 공매 (전·답·과수원)', titleKw: '온비드 전·답 땅 감정가·주변 시세',
        match: (x) => x.cat === 'land' && FARM.test(x.use || ''),
        tip: '농지(전·답·과수원)는 낙찰 뒤 농지취득자격증명(농취증)을 받아야 소유권을 넘겨받을 수 있어요. 농취증을 못 받으면 보증금을 잃을 수 있으니 입찰 전에 시·군·구청에 발급 가능한지 먼저 물어보세요.' },
      { slug: 'forest', name: '임야', h1: '임야 공매', titleKw: '온비드 산·임야 감정가·주변 시세',
        match: (x) => x.cat === 'land' && /임야/.test(x.use || ''),
        tip: '임야는 값이 싸 보여도 도로가 없거나 개발이 막힌 땅(보전산지)이 많아요. 토지이음(eum.go.kr)에서 지번으로 용도지역과 산지 구분을 먼저 보고, 지분 매각인지도 공고문에서 확인하세요.' },
      { slug: 'factory', name: '공장·창고', h1: '공장·창고 공매', titleKw: '온비드 공장·창고 감정가·주변 시세',
        match: (x) => isRe(x) && /공장|창고/.test(useOf(x)),
        tip: '공장과 창고는 기계·설비가 함께 팔리는지, 따로 남아 있는지부터 공고문에서 확인하세요. 진입도로 폭, 전기 용량, 업종 제한이 쓸모를 크게 좌우해요.' },
      { slug: 'apt-under-300m', name: '3억 이하 아파트', h1: '3억 이하 아파트 공매', titleKw: '소액 아파트 온비드 실거래가 비교',
        match: (x) => RE_TYPES[0].test(x) && x.min && x.min <= 3e8,
        tip: RE_TYPES[0].tip },
      { slug: 'state-property', name: '국유재산', h1: '국유재산 공매 (나라 땅·건물)', titleKw: '온비드 국유지·국유 건물 매각 정리', prop: /국유/,
        tip: '국유재산은 나라가 갖고 있지만 쓰지 않는 땅과 건물을 파는 거예요. 압류재산과 달리 체납자가 없어 매각이 취소되는 일이 드물어요. 입찰보증금은 보통 최저 입찰가의 5%이고, 매각 대금을 나눠 낼 수 있는 경우도 있으니 공고문을 확인하세요.' },
      { slug: 'public-property', name: '지자체 공유재산', h1: '공유재산 공매 (시·군·구 땅·건물)', titleKw: '지자체가 파는 땅·건물 온비드 매각', prop: /공유/,
        tip: '공유재산은 시·군·구 같은 지방자치단체가 쓰지 않는 땅과 건물을 파는 거예요. 지자체마다 보증금 비율과 대금 납부 기한이 다르니 공고문에서 먼저 확인하세요.' }
    ];
    for (const E of EXTRA) {
      const m = E.prop ? (x) => E.prop.test(x.prop || '') && !['right', 'stock'].includes(x.sub) && !x.lowValue : E.match;
      const list = items.filter(m);
      if (list.filter(ok).length < 5) continue;
      pages.push({ match: E.prop ? undefined : E.match, statIdx: !E.prop, slug: E.slug, name: E.name, h1: E.h1, titleKw: E.titleKw, list, res: [], tip: E.tip, kind: 're', typeKey: E.slug, hubSpecial: true, appHref: '/realestate' });
    }
  }
  // '경매'로 찾는 사람을 위한 제목 (실제 물건은 온비드 공매라고 분명히 밝혀요. 법원경매는 공식 API가 없어 다루지 않아요)
  const AUCTION_KW = {
    'goods-car': { h1: '자동차 공매·압류차 경매', titleKw: '중고차 경매 감정가·실제 낙찰가 비교', guide: 'seized-car-auction' },
    'goods-luxury': { h1: '명품·시계 경매(공매)', titleKw: '명품 경매·압수품 공매 감정가·낙찰가' },
    'goods-gold': { h1: '금·귀금속 경매(공매)', titleKw: '금 경매·골드바 공매 감정가·낙찰가' },
    'all-apt': { h1: '아파트 경매·공매 (전국 온비드)', titleKw: '아파트 공매 시세 비교·반값 물건' },
    'all-house': { h1: '빌라·주택 경매·공매 (전국 온비드)', titleKw: '빌라·단독주택 공매 주변 시세 비교' },
    'all-land': { h1: '토지·국유지 경매(공매)', titleKw: '국유지·토지 공매 주변 시세·낙찰가', guide: 'state-land-auction' },
    'all-shop': { h1: '상가 경매·공매 (전국 온비드)', titleKw: '상가·사무실 공매 주변 시세 비교' }
  };
  // 시·군·구 페이지: '송파구 공매', '당진시 공매'처럼 동네 이름으로 찾는 사람을 위한 입구 (부동산·동산 모두)
  const areaSlug = {};
  {
    const groups = new Map();
    for (const it of items) {
      const sd = sdOf(it); if (!sd || !SD_SLUG[sd] || !it.sgg) continue;
      const k = `${sd}|${it.sgg}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(it);
    }
    const hash = (str) => { let h = 5381; for (const ch of str) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0; return h.toString(36); };
    for (const [k, list] of groups) {
      const [sd, sgg] = k.split('|');
      // 시·군·구 × 공매: 진행 3건 이상 또는 지난 1년 결과 10건 이상일 때만 만들고 색인해요(90일 계획 3장 색인 규칙)
      const match = (x) => sdOf(x) === sd && x.sgg === sgg;
      if (list.filter(ok).length < 3 && ARC.filter(match).length < 10) continue;
      const codes = {}; for (const it of list) if (it.pnu && it.pnu.length >= 5) codes[it.pnu.slice(0, 5)] = (codes[it.pnu.slice(0, 5)] || 0) + 1;
      const code = Object.entries(codes).sort((a, b) => b[1] - a[1])[0]?.[0] || hash(k);
      const label = `${SD_LABEL[sd] || sd} ${sgg}`;
      const re = list.filter((it) => !(it.cat === 'goods' || it.cat === 'car'));
      const mk = re.filter((it) => it.mkt && it.mkt.ratio && !it.trap);
      const mkMed = median(mk.map((it) => it.mkt.ratio));
      const extra = (re.length ? ` 그중 집·땅·상가가 ${re.length}건, 동산·차량이 ${list.length - re.length}건이에요.` : '')
        + (mk.length >= 2 ? ` 주변 실거래가와 비교할 수 있는 부동산 ${mk.length}건은 최저 입찰가가 시세의 중간 ${mkMed}% 수준이에요.` : '');
      const slug = `${SD_SLUG[sd]}-${code}`;
      areaSlug[k] = slug;
      pages.push({ match: (x) => sdOf(x) === sd && x.sgg === sgg, statIdx: true, slug, name: `${label}`, h1: `${label} 공매 물건`, titleKw: '온비드 아파트·토지·상가·차량 감정가·시세 비교', list,
        res: results.filter((r) => SD_SHORT(r.sd) === sd && r.sgg === sgg), extra,
        tip: `${label} 공매 물건은 보관 장소나 소재지가 이 지역인 물건이에요. 부동산은 같은 동 실거래가와 최근 낙찰가를 함께 보고, 동산은 직접 가져와야 하는지(인수 장소) 공고문에서 먼저 확인하세요.`,
        cond: { sggs: [`${sd}|${sgg}`] }, condLabel: `${label} 새 공매`, kind: 'area', sd, typeKey: 'area', appHref: `/realestate?q=${encodeURIComponent(sgg)}` });
    }
  }
  for (const p of pages) { const k = AUCTION_KW[p.slug]; if (k) Object.assign(p, k, { auctionNote: true }); }
  const bySlug = new Map(pages.map((p) => [p.slug, p]));
  // 12-12: 시·도별 압류차 공매('서울 압류차 공매' 같은 검색어 입구). 진행 3건↑만 만들고, 5건 미만이면 noindex(빈약 콘텐츠 방지)
  {
    const carT = G_TYPES.find((T) => T.key === 'car');
    const cars = items.filter((it) => it.cat === 'car' && it.sub === 'car');
    for (const sd of SD_ORDER) {
      const list = cars.filter((it) => sdOf(it) === sd);
      if (list.filter(ok).length < 3) continue;
      const label = SD_LABEL[sd] || sd;
      pages.push({ match: (x) => x.cat === 'car' && x.sub === 'car' && sdOf(x) === sd, statIdx: true, slug: `${SD_SLUG[sd]}-car`, name: `${label} 압류차`, h1: `${label} 압류차·중고차 공매`, titleKw: '온비드 압류 차량 감정가·실제 낙찰가 비교', list,
        res: results.filter((r) => r.sub === 'car' && SD_SHORT(r.sd) === sd), cond: { sidos: [sd], types: ['car'] }, condLabel: `${label} 압류차 새 공매`,
        tip: `${label}에 보관 중인 차량이에요. ${carT.tip} 보관 장소가 ${label} 안이라 직접 가서 차 상태를 보기 쉬워요.`, kind: 'goods', sd, typeKey: 'car', auctionNote: true, guide: 'car-auction-cost',
        appHref: `/?cat=car&q=${encodeURIComponent(label.replace('·', ' '))}` });
    }
  }
  const hoursLeft = (it) => (it.en ? (new Date(it.en).getTime() - now) / 3600e3 : 1e9);
  const dday = (it) => { const h = hoursLeft(it); if (h <= 0) return '마감'; if (h < 24) return '오늘·내일 마감'; return `D-${Math.ceil(h / 24)}`; };

  // 색인 규칙(90일 계획 3장): 지역×종류·시·군·구·종류 페이지는 '진행 3건 이상 또는 지난 1년 결과 10건 이상'이면 색인,
  // 조건 페이지(반값·유찰·소액·이번 주 마감)와 그 밖의 페이지는 지금처럼 진행 5건 이상일 때만 색인해요.
  const arcOf = (p) => { if (p._arc) return p._arc; p._arc = p.match ? ARC.filter(p.match) : []; return p._arc; };
  const indexable = (p) => { const okN = p.list.filter(ok).length; return p.statIdx ? (okN >= 3 || arcOf(p).length >= 10) : okN >= 5; };
  const head = (p, desc) => `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(p.title)} | 공매24</title>
<meta name="description" content="${esc(desc)}">
${p.list && (p.match ? !indexable(p) : p.list.filter(ok).length < 5) ? '<meta name="robots" content="noindex,follow">' : ''}
${SITE ? `<link rel="canonical" href="${esc(SITE)}/c/${p.slug === 'index' ? '' : esc(p.slug)}">` : ''}
<meta property="og:title" content="${esc(p.title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${SITE ? esc(SITE) + '/og.png' : '../og.png'}">
<meta name="theme-color" content="#F3EFE7">
<link rel="manifest" href="../manifest.webmanifest">
<link rel="icon" href="../icon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" media="print" onload="this.onload=null;this.media='all'"><noscript><link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"></noscript>
<link rel="stylesheet" href="../style.css?v=${ASSET_V}">
</head>
<body>
<div class="app">
<div class="topbar">
<a class="icon-btn" href="/c/" aria-label="모아보기 목록"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></a>
<span class="topbar-title">${esc(p.bar || '모아보기')}</span>
<a class="icon-btn" href="/" aria-label="홈으로"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg></a>
</div>`;
  const foot = `<p class="disclaimer">출처: 한국자산관리공사 온비드(공공데이터포털). 데이터 기준 ${esc(kdate(updatedAt))}, 매시간 업데이트. 숫자는 공개 데이터로 자동 계산한 참고 정보이며 투자 권유가 아니에요. 입찰 전 반드시 온비드 원문 공고를 확인하세요.<br><a href="/about">사이트 소개·문의</a> · <a href="/terms">이용약관·면책</a> · <a href="/privacy">개인정보처리방침</a></p>
${SRC_KO}
<nav class="bottom-nav six" aria-label="하단 메뉴">
<a href="/"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>홈</a>
<a href="/realestate"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>부동산</a>
<a href="/?tab=liked"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>관심</a>
<a href="/c/" aria-current="page"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>모아보기</a>
<a href="/guides/"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5a2 2 0 0 1 2-2h12v18H6a2 2 0 0 1-2-2z"/><path d="M8 7h6M8 11h6"/></svg>가이드</a>
<a href="/analysis/"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V11M10 20V5M16 20v-6M2 20h20"/></svg>분석</a>
</nav>
</div>
</body>
</html>`;

  const card = (it) => `<li><a class="cl-item" href="/item/${esc(it.id)}">${it.thumb ? `<span class="cl-img"><img src="${esc(it.thumb)}" alt="${esc(it.t)}" loading="lazy" onerror="this.parentNode.classList.add('cl-noimg');this.remove()"></span>` : `<span class="cl-img cl-noimg" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg></span>`}<span class="cl-body"><b>${esc(it.t)}</b><span class="cl-meta">${esc([SD_SHORT(it.sd), it.sgg].filter(Boolean).join(' '))}${it.fails ? ` · 유찰 ${it.fails}회` : ''} · ${esc(dday(it))}</span><span class="cl-price">${won(it.min)}${it.rate && it.rate < 100 ? ` <em>감정가의 ${it.rate}%</em>` : ''}</span></span></a></li>`;

  const famKey = (it) => [it.sd, it.sgg, String(it.t || '').replace(/\s*(제?\s*[\dA-Za-z가-힣-]+동\s*)?(제?\s*[\d,~-]+층\s*)?제?\s*[\dA-Za-z-]+호.*$/, '').trim()].join('|');
  const famCard = (g) => {
    if (g.length < 2) return card(g[0]);
    const mins = g.map((x) => x.min).filter((v) => v > 0); const lo = Math.min(...mins), hi = Math.max(...mins);
    const sub = g.slice(1).map((it) => `<li><a href="/item/${esc(it.id)}">${esc(String(it.t || '').slice(String(famKey(it).split('|')[2]).length).trim() || String(it.t || '').slice(-20))}<b>${won(it.min)}</b></a></li>`).join('');
    return card(g[0]).replace(/<\/li>$/, `<details class="cl-fam"><summary>같은 곳 ${g.length - 1}건 더 · ${lo === hi ? won(lo) : `${won(lo)}~${won(hi)}`}</summary><ul>${sub}</ul></details></li>`);
  };
  let written = 0;
  for (const p of pages) {
    const live = p.list.filter((it) => hoursLeft(it) > 0);
    const good = live.filter(ok);
    const rates = good.map((it) => it.rate).filter((r) => r != null && r > 0 && r <= 100);
    const med = median(rates);
    const halfN = good.filter((it) => it.rate != null && it.rate <= 50).length;
    const soonN = good.filter((it) => hoursLeft(it) <= 48).length;
    // 2026-12-11: 페이지 위 요약을 더 두껍게 — 새로 올라온 건수·최저가 중간값·유찰 누적 건수를 실제 데이터로만 세어요
    const newN = live.filter((it) => it.isNew).length;
    const failN = good.filter((it) => (it.fails || 0) >= 3).length;
    const maxFail = good.reduce((m, it) => Math.max(m, it.fails || 0), 0);
    const cutN = live.filter((it) => it.trap || (it.rate != null && it.rate < 30)).length;
    const medMin = median(good.map((it) => it.min).filter((v) => v > 0));
    const minIt = good.reduce((a, b) => (!a || b.min < a.min ? b : a), null);
    const n = live.length;
    const sorted = p.sortSoon ? [...good].sort((a, b) => hoursLeft(a) - hoursLeft(b)) : [...good].sort((a, b) => (b.thumb ? 1 : 0) - (a.thumb ? 1 : 0) || (a.rate ?? 100) - (b.rate ?? 100) || hoursLeft(a) - hoursLeft(b));
    // 같은 단지·건물의 여러 호실은 한 줄로 묶어요 (같은 사진이 줄줄이 반복되지 않게)
    const famKey0 = (it) => [it.sd, it.sgg, String(it.t || '').replace(/\s*(제?\s*[\dA-Za-z가-힣-]+동\s*)?(제?\s*[\d,~-]+층\s*)?제?\s*[\dA-Za-z-]+호.*$/, '').trim()].join('|');
    const fams = new Map();
    for (const it of sorted) { const k = famKey0(it); if (!fams.has(k)) fams.set(k, []); fams.get(k).push(it); }
    const shownFam = [...fams.values()].slice(0, 60);
    const shown = shownFam.flat();
    const rr = p.res.filter((r) => r.rate >= 20 && r.rate <= 300);
    const rMed = median(rr.map((r) => r.rate));
    // 제목은 실제 검색어 순서로: '서울 아파트 공매 18건 - 온비드 반값·마감 임박 정리'
    const kw = p.titleKw || (p.kind === 'goods' ? '온비드 감정가·실제 낙찰가 비교' : '온비드 반값·마감 임박 물건 정리');
    // 12-12: 검색 결과에서 숫자가 먼저 보이게 — 건수 + 가장 낮은 최저가(반값·유찰 페이지는 감정가 대비 %)
    const lowRate = good.reduce((m, it) => (it.rate != null && it.rate > 0 && it.rate < m ? it.rate : m), 101);
    const num = ['half', 'fail3'].includes(p.typeKey) && lowRate <= 100 ? `감정가 ${lowRate}%부터` : minIt ? `최저 ${won(minIt.min)}부터` : '';
    // 최근 1년 낙찰 통계 (이 페이지 조건과 같은 물건만)
    const A = arcOf(p);
    const aSold = A.filter((x) => !x.fail && x.price > 0);
    const aRates = aSold.map((x) => x.rate).filter((r) => r >= 10 && r <= 300);
    const aMed = median(aRates);
    const aBid = aSold.filter((x) => x.bidders > 0);
    const aBidAvg = aBid.length ? Math.round((aBid.reduce((t, x) => t + x.bidders, 0) / aBid.length) * 10) / 10 : null;
    const aFailPct = A.length ? Math.round((A.filter((x) => x.fail).length / A.length) * 100) : null;
    const aDates = A.map((x) => x.d).sort();
    const ym = (d) => `${String(d).slice(0, 4)}.${String(d).slice(5, 7)}`;
    const aPeriod = aDates.length ? (ym(aDates[0]) === ym(aDates[aDates.length - 1]) ? ym(aDates[0]) : `${ym(aDates[0])}~${ym(aDates[aDates.length - 1])}`) : '';
    // 최저가 구간 분포: 진행 중 물건 기준(없으면 지난 1년 낙찰가 기준)
    const bandSrc = good.length ? good.map((x) => x.min) : aSold.map((x) => x.price);
    const BANDS = p.kind === 'goods' ? [[0, 1e6, '100만원 이하'], [1e6, 5e6, '100만~500만원'], [5e6, 2e7, '500만~2천만원'], [2e7, Infinity, '2천만원 넘음']]
      : [[0, 1e8, '1억 이하'], [1e8, 3e8, '1억~3억'], [3e8, 6e8, '3억~6억'], [6e8, Infinity, '6억 넘음']];
    const bands = BANDS.map(([lo, hi, nm]) => [nm, bandSrc.filter((v) => v > lo && v <= hi).length]);
    const bandMax = Math.max(1, ...bands.map((b) => b[1]));
    const statHtml = A.length >= 3 ? `<section class="card-block coll-yr"><h2>최근 1년 ${esc(p.name)} 낙찰 통계</h2>
<div class="coll-stats">
${aMed != null ? `<div><b>${aMed}<small>%</small></b><span>낙찰가율 중간값</span></div>` : ''}
${aBidAvg != null ? `<div><b>${aBidAvg}<small>명</small></b><span>평균 입찰자</span></div>` : ''}
${aFailPct != null ? `<div><b>${aFailPct}<small>%</small></b><span>유찰 비율</span></div>` : ''}
</div>
<p>${aMed != null ? `지난 1년 이 조건에서 낙찰된 ${aSold.length.toLocaleString('ko-KR')}건은 감정가의 중간 <b>${aMed}%</b>에 팔렸어요. ` : ''}${aBidAvg != null ? `낙찰된 물건에는 평균 ${aBidAvg}명이 입찰했어요. ` : ''}${aMed != null && med != null && med < 100 ? (med < aMed ? `지금 진행 중인 물건의 최저가는 감정가의 중간 ${med}%라, 지난 1년 낙찰가(중간 ${aMed}%)보다 ${aMed - med}%p 낮아요. 실제 낙찰은 최저가보다 높은 값에서 이뤄진 경우가 많았다는 뜻이에요.` : `지금 진행 중인 물건의 최저가는 감정가의 중간 ${med}%로, 지난 1년 낙찰가(중간 ${aMed}%)와 같거나 높은 수준이에요.`) : ''}</p>
${bandSrc.length ? `<h3 class="coll-sub">${good.length ? '지금 진행 중인 물건의 최저가 분포' : '지난 1년 낙찰가 분포'}</h3><div class="coll-bands">${bands.map(([nm, c]) => `<div><span>${esc(nm)}</span><i style="width:${c ? Math.max(3, Math.round((c / bandMax) * 100)) : 0}%"></i><b>${c}건</b></div>`).join('')}</div>` : ''}
<p class="muted small">표본 ${A.length.toLocaleString('ko-KR')}건(낙찰 ${aSold.length.toLocaleString('ko-KR')}·유찰 ${(A.length - aSold.length).toLocaleString('ko-KR')}) · 기간 ${esc(aPeriod)} · 공매24가 모은 온비드 입찰 결과 기준${A.length < 30 ? '. 표본이 적어 참고용으로만 보세요' : ''}.</p>
</section>` : '';
    p.title = n ? `${p.h1} ${n.toLocaleString('ko-KR')}건${num ? `·${num}` : ''} - ${kw}`
      : `${p.h1} 낙찰 통계 - 최근 1년 ${A.length.toLocaleString('ko-KR')}건${aMed != null ? `·낙찰가율 중간 ${aMed}%` : ''}`;
    p.bar = p.name;
    const lede = (n ? `지금 온비드에서 입찰 중이거나 곧 시작하는 ${p.name} 공매 물건이 ${n.toLocaleString('ko-KR')}건 있어요.`
      : `지금은 입찰 중인 ${p.name} 공매 물건이 없어요. 대신 지난 1년 이 조건의 실제 낙찰 결과 ${A.length.toLocaleString('ko-KR')}건을 정리해 두었어요. 새 물건이 나오면 이 페이지에 자동으로 올라와요.`)
      + (med != null ? ` 최저 입찰가는 보통 감정가의 ${med}% 수준이에요(물건들의 중간값).` : '')
      + (medMin ? ` 최저 입찰가 중간값은 ${won(medMin)}이에요.` : '')
      + (newN ? ` 최근 이틀 안에 새로 올라온 물건이 ${newN}건 있어요.` : '')
      + (halfN ? ` 감정가 반값 이하로 내려온 물건은 ${halfN}건이에요.` : '')
      + (soonN ? ` 48시간 안에 마감하는 물건은 ${soonN}건이에요.` : '') + (p.extra || '');
    // 해당 유형에만 해당하는 주의점(사실만 세어 켜요) — 얇은 페이지로 보이지 않게 2~3줄을 더해요
    const caution = (p.typeKey === 'fail3'
        ? (maxFail ? `이 중 가장 많이 유찰된 물건은 ${maxFail}회예요. ` : '') + '온비드는 유찰될 때마다 최저가가 보통 10%씩 내려가고, 감정가의 20% 아래로는 내려가지 않아요. '
        : (failN ? `이 중 ${failN}건은 세 번 이상 유찰된 물건이에요. 값이 내려간 데는 이유가 있으니 ${p.kind === 'goods' ? '사진에 안 보이는 고장·부품 누락, 보관 장소와 인도 조건' : '임차인(대항력)·지분 매각·건물만 매각 같은 조건'}을 공고문에서 먼저 확인하세요. ` : ''))
      + (cutN ? `지분 매각·권리만 파는 물건이나 감정가의 30% 아래로 내려간 물건 ${cutN}건은 목록에서 뺐어요. ` : '')
      + `입찰 전 온비드 원문 공고와 등기부등본으로 ${p.kind === 'goods' ? '물건 상태와 인도 조건' : '권리관계와 점유 상태'}를 확인하세요.`;
    const desc = !n ? `${p.h1} 최근 1년 낙찰 결과 ${A.length}건${aMed != null ? `, 낙찰가율 중간 ${aMed}%` : ''}${aBidAvg != null ? `, 평균 입찰자 ${aBidAvg}명` : ''}. 새 물건이 나오면 자동으로 올라오는 온비드 공매 정보.` : `${p.h1}${/물건$/.test(p.h1) ? '' : ' 물건'} ${n}건을 ${p.sortSoon ? '마감이 가까운' : '감정가 대비 싼'} 순서로 모았어요.${med != null ? ` 최저 입찰가는 보통 감정가의 ${med}% 수준.` : ''}${minIt ? ` 가장 낮은 최저가 ${won(minIt.min)}.` : ''} 매시간 업데이트되는 온비드 공매 정보.`;
    // 같은 지역 다른 종류, 같은 종류 다른 지역
    const rel1 = p.sd ? [...RE_TYPES.filter((T) => T.key !== p.typeKey).map((T) => bySlug.get(`${SD_SLUG[p.sd]}-${T.key}`)), p.typeKey !== 'half' ? bySlug.get(`${SD_SLUG[p.sd]}-half`) : null].filter(Boolean) : [];
    const carSd = p.typeKey === 'car' ? pages.filter((q) => q.typeKey === 'car' && q.sd && q.slug !== p.slug && q.list.filter(ok).length >= 3) : [];
    const rel2 = p.typeKey === 'car' && carSd.length ? carSd : p.kind === 'area' ? pages.filter((q) => q.kind === 'area' && q.sd === p.sd && q.slug !== p.slug).slice(0, 24) : p.typeKey === 'half' ? SD_ORDER.filter((sd) => sd !== p.sd).map((sd) => bySlug.get(`${SD_SLUG[sd]}-half`)).filter(Boolean)
      : p.kind === 're' && RE_TYPES.some((T) => T.key === p.typeKey)
      ? SD_ORDER.filter((sd) => sd !== p.sd).map((sd) => bySlug.get(`${SD_SLUG[sd]}-${p.typeKey}`)).filter(Boolean).slice(0, 18)
      : pages.filter((q) => q.kind === p.kind && q.slug !== p.slug && !q.sd && (!p.sd || q.typeKey === p.typeKey || q.hubSpecial || ['re-half', 're-fail3', 're-new', 'home-under-100m', 'closing-week', 'kamco-seized'].includes(q.slug))).slice(0, 16);
    const relHtml = (arr) => arr.map((q) => `<a class="chip" href="/c/${esc(q.slug)}">${esc(q.name)}</a>`).join('');
    // 시군구 분포 (부동산 지역 페이지)
    const sggCount = {};
    if (p.sd) for (const it of live) if (it.sgg) sggCount[it.sgg] = (sggCount[it.sgg] || 0) + 1;
    const sggTop = Object.entries(sggCount).sort((a, b) => b[1] - a[1]).slice(0, 12);
    const crumbs = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: '공매24', item: SITE ? `${SITE}/` : undefined },
      { '@type': 'ListItem', position: 2, name: '모아보기', item: SITE ? `${SITE}/c/` : undefined },
      { '@type': 'ListItem', position: 3, name: p.h1 }] };
    // 목록 구조화 데이터: 화면에 보이는 물건 20건을 ItemList로 알려 줘요(검색엔진이 '목록 페이지'로 읽게).
    const itemList = (SITE && shown.length >= 5) ? { '@context': 'https://schema.org', '@type': 'ItemList', name: p.h1, numberOfItems: shown.length,
      itemListElement: shown.slice(0, 20).map((it, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE}/item/${it.id}`, name: it.t })) } : null;
    const html = `${head(p, desc)}
<header class="coll-hero">
<span class="coll-kicker">${esc(kdate(updatedAt))} 기준 · 매시간 업데이트</span>
<h1>${esc(p.h1)}</h1>
<p>${esc(lede)}</p>
<p class="coll-caution">${esc(caution)}</p>
<div class="coll-stats">
<div><b>${n.toLocaleString('ko-KR')}<small>건</small></b><span>진행 중</span></div>
${med != null && med < 100 ? `<div><b>${med}<small>%</small></b><span>감정가 대비</span></div>` : ''}
${halfN ? `<div><b>${halfN}<small>건</small></b><span>반값 이하</span></div>` : ''}
${soonN ? `<div><b>${soonN}<small>건</small></b><span>곧 마감</span></div>` : ''}
</div>
<a class="coll-app2" href="${esc(p.appHref)}">조건 바꿔 검색하기 <span aria-hidden="true">→</span></a>
<button type="button" class="btn-outline share-btn" data-share="${esc(p.h1)} ${n.toLocaleString('ko-KR')}건${num ? ` · ${esc(num)}` : ''}">이 목록 공유하기</button>
${p.cond ? `<button type="button" class="btn-outline cond-alert" data-cond='${esc(JSON.stringify(p.cond))}' data-label="${esc(p.condLabel || p.h1)}">이 조건 새 물건 알림 받기</button><p class="cond-msg" role="status" hidden></p>` : ''}
</header>
${shown.length ? `<section class="card-block"><h2>${p.sortSoon ? '마감이 가까운 순서' : '감정가 대비 싼 순서'} ${shown.length < good.length ? `(상위 ${shownFam.length}곳)` : ''}</h2><p class="muted small">${p.sortSoon ? '입찰이 먼저 끝나는 물건부터 보여드려요. 감정가 대비 비율을 함께 보고 싼 이유를 따져 보세요.' : '사진 있는 물건을 먼저, 그다음 감정가 대비 최저가가 낮은 순서예요.'} 너무 싸서 숨은 조건이 의심되는 물건(감정가 30% 미만 등)은 뺐어요.</p><ol class="cl-list">${shownFam.map(famCard).join('')}</ol></section>` : ''}
${statHtml}
${rr.length >= 3 ? `<section class="card-block"><h2>최근 2주 실제 낙찰 결과</h2><p>같은 종류${p.sd ? `·같은 지역` : ''} 물건이 최근 2주 동안 ${rr.length}건 낙찰됐고, 낙찰가는 감정가의 중간값 <b>${rMed}%</b>였어요.</p>${rr.slice(0, 5).map((r) => `<div class="result-row"><b>${esc(r.t)}</b><span>감정 ${won(r.appr)} → <strong>${won(r.price)}</strong> · ${r.rate}%${r.bidders ? ` · ${r.bidders}명 경쟁` : ''}</span></div>`).join('')}<p class="muted small"><a href="/results">지난 1년 낙찰 결과 전체 보기 (달별·지역별)</a></p></section>` : ''}
${sggTop.length > 1 ? `<section class="card-block"><h2>${esc(SD_LABEL[p.sd] || p.sd)} 어디에 많을까</h2><div class="chips">${sggTop.map(([g, c]) => areaSlug[`${p.sd}|${g}`] ? `<a class="chip" href="/c/${esc(areaSlug[`${p.sd}|${g}`])}">${esc(g)} ${c}건</a>` : `<span class="chip chip-static">${esc(g)} ${c}건</span>`).join('')}</div></section>` : ''}
${p.auctionNote ? `<section class="card-block auction-note"><p><b>이 페이지는 법원 경매가 아니라 캠코 온비드 공매 물건이에요.</b> 사람들이 흔히 '경매'라고 부르지만 공매는 인터넷으로 입찰하고, 유찰되면 값이 10%씩 내려가며, 명도·잔금 규칙이 경매와 달라요. <a href="/guides/auction-vs-gongmae">경매와 공매 차이 보기</a>. 법원 경매 물건은 <a href="https://www.courtauction.go.kr" rel="noopener">법원경매정보</a>에서 볼 수 있어요.</p></section>` : ''}
<section class="card-block"><h2>${esc(p.name)} 공매, 이것부터 확인하세요</h2><p>${esc(p.tip)}</p>${(() => { const sl = p.guide || ({ car: 'car-auction-cost', bike: 'car-auction-cost', gold: 'luxury-goods-receipt', luxury: 'luxury-goods-receipt', cheap: p.kind === 'goods' ? 'small-budget-practice' : 'max-bid-formula', apt: 'rights-analysis-basics', house: 'rights-analysis-basics', shop: 'eviction-and-court-order', land: 'max-bid-formula', half: 'rights-analysis-basics', fail3: 'onbid-fail-discount-timing', new: 'first-auction-steps', week: 'onbid-deposit-refund' }[p.typeKey]) || 'onbid-deposit-refund'; return `<a class="btn-outline coll-guide" href="/guides/${sl}">공매 학교에서 자세히 읽기 →</a>`; })()}<p class="muted small">처음이라면 <a href="/guide">공매 초보 가이드</a>에서 가입부터 낙찰 후까지 5단계를 먼저 보세요. 지역·종류별 낙찰가율은 <a href="/stats/year">최근 1년 공매 낙찰 통계</a>에서, 지난 1년 실제 낙찰 결과는 <a href="/results">낙찰 결과 전체 보기(달별·지역별)</a>에서 볼 수 있어요.</p></section>
${rel1.length ? `<section class="card-block"><h2>${esc(SD_LABEL[p.sd] || p.sd)}의 다른 공매</h2><div class="chips">${relHtml(rel1)}</div></section>` : ''}
${rel2.length ? `<section class="card-block"><h2>${p.typeKey === 'car' && carSd.length ? '지역별 압류차 공매' : p.kind === 'area' ? esc(SD_LABEL[p.sd] || p.sd) + '의 다른 시·군·구' : p.typeKey === 'half' ? '다른 지역 반값 부동산' : p.sd ? '다른 지역 ' + esc(RE_TYPES.find((T) => T.key === p.typeKey).name) : p.kind === 're' ? '함께 보면 좋은 모아보기' : '다른 종류도 보기'}</h2><div class="chips">${relHtml(rel2)}</div></section>` : ''}
<script type="application/ld+json">${JSON.stringify(crumbs).replace(/</g, '\\u003c')}</script>
${itemList ? `<script type="application/ld+json">${JSON.stringify(itemList).replace(/</g, '\\u003c')}</script>` : ''}
${foot}`;
    await fs.writeFile(path.join(dir, `${p.slug}.html`), html);
    p.n = n;
    written++;
  }


  // ---------- 차종별 압류차 낙찰가 페이지: '쏘렌토 공매 낙찰가', '그랜저 압류차 시세'처럼 찾는 사람용 ----------
  // 진행 중 물건 + 지금까지 쌓인 낙찰·유찰 결과(보관소 + 최근 2주 결과)를 차종별로 모아요. 매 빌드 자동 갱신.
  // 12-14: 검색 결과 제목에 숫자가 먼저 보이게 — '낙찰 12건 340만~1,200만원·진행 3건' (0건 항목은 빼요)
  const TITLES = {};
  const tnum = (sold, live) => { const pr = sold.map((d) => d.price).filter((x) => x > 0); const a = [];
    if (sold.length) a.push(`낙찰 ${sold.length}건${pr.length >= 2 && Math.min(...pr) !== Math.max(...pr) ? ` ${won(Math.min(...pr)).replace(/원$/, '')}~${won(Math.max(...pr))}` : ''}`);
    if (live.length) a.push(`진행 ${live.length}건`); return a.join('·') || '낙찰 결과 모음'; };
  const CAR_MODELS = [
    ['grandeur', '그랜저', /그랜저|그랜져/], ['sonata', '쏘나타', /쏘나타|소나타/], ['avante', '아반떼', /아반떼/], ['santafe', '싼타페', /싼타페|산타페/],
    ['tucson', '투싼', /투싼|투산/], ['palisade', '팰리세이드', /팰리세이드/], ['starex', '스타렉스', /스타렉스/], ['staria', '스타리아', /스타리아/],
    ['porter', '포터', /포터/], ['mighty', '마이티', /마이티/], ['county', '카운티', /카운티/], ['genesis', '제네시스', /제네시스|G80|G90|GV80|GV70|EQ900/i],
    ['sorento', '쏘렌토', /쏘렌토|소렌토/], ['carnival', '카니발', /카니발/], ['sportage', '스포티지', /스포티지/], ['morning', '모닝', /모닝/],
    ['ray', '레이', /기아\s*레이|^레이|\s레이\s/], ['bongo', '봉고', /봉고/], ['k5', 'K5', /\bK5\b/i], ['k7', 'K7·K8', /\bK[78]\b/i], ['k3', 'K3', /\bK3\b/i],
    ['spark', '스파크', /스파크/], ['matiz', '마티즈', /마티즈/], ['malibu', '말리부', /말리부/], ['trax', '트랙스', /트랙스/], ['qm6', 'QM6', /QM6/i],
    ['sm6', 'SM6', /SM6/i], ['tivoli', '티볼리', /티볼리/], ['rexton', '렉스턴', /렉스턴/], ['benz', '벤츠', /벤츠|BENZ|메르세데스/i], ['bmw', 'BMW', /BMW|비엠더블유/i],
    ['audi', '아우디', /아우디|AUDI/i], ['ioniq', '아이오닉', /아이오닉/], ['casper', '캐스퍼', /캐스퍼/]
  ];
  const yearOf = (t) => { const m = String(t || '').match(/((?:19|20)\d{2})년식/); return m ? +m[1] : null; };
  const modelOf = (t) => { const v = String(t || '').replace(/\s+/g, ' '); const m = CAR_MODELS.find(([, , re]) => re.test(v)); return m ? m[0] : null; };
  const carRec = new Map(); // model -> { live: [], deals: [] }
  const got = (k) => { if (!carRec.has(k)) carRec.set(k, { live: [], deals: [] }); return carRec.get(k); };
  for (const it of items) if (it.cat === 'car' && it.sub !== 'heavy') { const k = modelOf(it.t); if (k) got(k).live.push(it); }
  const dKey = new Set();
  const pushDeal = (d) => { const k = modelOf(d.t); if (!k) return; const key = `${d.t}|${d.d}|${d.price}|${d.fail}`; if (dKey.has(key)) return; dKey.add(key); got(k).deals.push(d); };
  for (const a of arcCars) pushDeal(a);
  for (const r of results) if (r.cat === 'car' && r.price > 0) pushDeal({ t: r.t, price: r.price, rate: r.rate, bidders: r.bidders || 0, d: String(r.dt || '').slice(0, 10), fail: 0, appr: r.appr });
  const modelPages = [];
  for (const [slug, name] of CAR_MODELS) {
    const rec = carRec.get(slug); if (!rec) continue;
    const sold = rec.deals.filter((d) => !d.fail && d.price > 0).sort((a, b) => String(b.d).localeCompare(String(a.d)));
    const failN = rec.deals.filter((d) => d.fail).length;
    const live = rec.live.filter((it) => hoursLeft(it) > 0);
    if (live.length + sold.length < 3) continue;
    modelPages.push({ slug: `car-${slug}`, name, live, sold, failN });
  }
  for (const m of modelPages) {
    const rates = m.sold.map((d) => d.rate).filter((r) => r > 0 && r < 1000);
    const med = median(rates);
    const prices = m.sold.map((d) => d.price);
    const yrs = [...m.sold, ...m.live].map((x) => yearOf(x.t)).filter(Boolean);
    const p = { slug: m.slug, list: m.sold.length + m.live.length < 5 ? [] : undefined, title: `${m.name} 압류차 공매 낙찰가 — ${tnum(m.sold, m.live)} (연식별)`, bar: `${m.name} 공매` };
    TITLES[m.slug] = p.title;
    const desc = `${m.name} 압류차·공매 차량의 실제 낙찰가를 모았어요. 최근 낙찰 ${m.sold.length}건${med != null ? `, 감정가 대비 중간 ${med}%` : ''}${prices.length ? `, 낙찰가 ${won(Math.min(...prices))}~${won(Math.max(...prices))}` : ''}. ${m.live.length ? `지금 입찰 중인 ${m.name} ${m.live.length}건도 함께 보여드려요.` : '새로 나오면 이 페이지에 자동으로 더해져요.'}`;
    const lede = `온비드 공매에 나온 ${m.name}의 실제 낙찰 결과와 지금 입찰 중인 물건을 모았어요.`
      + (m.sold.length ? ` 공매24가 모은 낙찰 ${m.sold.length}건은 ${won(Math.min(...prices))}~${won(Math.max(...prices))}에 팔렸고${med != null ? `, 감정가 대비 중간값은 ${med}%예요` : '어요'}.` : ' 아직 쌓인 낙찰 결과는 없어요.')
      + (m.failN ? ` 지금까지 ${m.failN}건은 유찰됐어요.` : '')
      + (yrs.length ? ` 연식은 ${Math.min(...yrs)}~${Math.max(...yrs)}년식이에요.` : '');
    const rows = m.sold.slice(0, 30).map((d) => `<tr><td>${esc(String(d.d || '').slice(2).replace(/-/g, '.'))}</td><td>${yearOf(d.t) ? `${yearOf(d.t)}년식` : '-'}<small>${esc(String(d.t || '').replace(/\s*(?:19|20)\d{2}년식.*$/, '').replace(/(^|\s)(미상|불상)(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 20))}${d.bidders ? ` · ${d.bidders}명 입찰` : ''}</small></td><td class="r"><b>${won(d.price)}</b>${d.rate ? `<small class="${d.rate > 100 ? 'up' : ''}">감정가의 ${d.rate}%</small>` : ''}</td></tr>`).join('');
    const crumbs = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: '공매24', item: SITE ? `${SITE}/` : undefined },
      { '@type': 'ListItem', position: 2, name: '압류차 공매', item: SITE ? `${SITE}/c/goods-car` : undefined },
      { '@type': 'ListItem', position: 3, name: `${m.name} 공매 낙찰가` }] };
    const others = modelPages.filter((q) => q !== m).map((q) => `<a class="chip" href="/c/${esc(q.slug)}">${esc(q.name)}</a>`).join('');
    const html = `${head(p, desc)}
<header class="coll-hero">
<span class="coll-kicker">${esc(kdate(updatedAt))} 기준 · 매시간 업데이트</span>
<h1>${esc(m.name)} 공매 낙찰가 · 압류차 시세</h1>
<p>${esc(lede)}</p>
<div class="coll-stats">
<div><b>${m.sold.length}<small>건</small></b><span>낙찰 결과</span></div>
${med != null ? `<div><b>${med}<small>%</small></b><span>감정가 대비</span></div>` : ''}
<div><b>${m.live.length}<small>건</small></b><span>지금 입찰 중</span></div>
</div>
<button type="button" class="btn-outline cond-alert" data-cond='${esc(JSON.stringify({ types: ['car'], kw: m.name.split('·')[0] }))}' data-label="${esc(m.name)} 새 공매">${esc(m.name)} 새로 나오면 알림 받기</button><p class="cond-msg" role="status" hidden></p>
</header>
${m.live.length ? `<section class="card-block"><h2>지금 입찰 중인 ${esc(m.name)}</h2><ol class="cl-list">${m.live.slice(0, 30).map(card).join('')}</ol></section>` : ''}
${rows ? `<section class="card-block"><h2>${esc(m.name)} 실제 낙찰가</h2><p class="muted small">온비드 공매 결과를 공매24가 모은 기록이에요. 차 상태·주행거리·옵션에 따라 값이 크게 달라요.</p><div class="tbl-wrap"><table class="trades deals-t"><thead><tr><th>낙찰일</th><th>연식</th><th class="r">낙찰가</th></tr></thead><tbody>${rows}</tbody></table></div></section>` : ''}
<section class="card-block"><h2>낙찰가 말고 더 드는 돈</h2><p>압류차는 낙찰가 외에 취득세(비영업용 승용차 7%), 공채 매입, 번호판·이전등록 비용, 보관 장소에서 가져오는 탁송비가 들어요. 열쇠·서류가 없거나 시동이 안 걸리는 차도 있어서, 공고문의 차량 상태와 인도 조건을 먼저 보세요.</p><div class="chips"><a class="chip" href="/guides/seized-car-auction">압류차 사는 법 5단계</a><a class="chip" href="/guides/car-auction-cost">이전등록 비용 계산</a><a class="chip" href="/guides/auction-tax">낙찰 후 세금</a></div></section>
${others ? `<section class="card-block"><h2>다른 차종 낙찰가</h2><div class="chips">${others}</div></section>` : ''}
<script type="application/ld+json">${JSON.stringify(crumbs).replace(/</g, '\\u003c')}</script>
${foot}`;
    await fs.writeFile(path.join(dir, `${m.slug}.html`), html);
    written++;
  }
  console.log(`[build] 차종별 낙찰가 페이지 ${modelPages.length}개: ${modelPages.map((m) => `${m.name}(${m.sold.length}/${m.live.length})`).join(', ')}`);

  // ---------- 명품 브랜드별 · 귀금속 종류별 낙찰가 페이지 ('롤렉스 공매', '금반지 공매 낙찰가') ----------
  // 차종별 페이지와 같은 방식: 진행 중 + 쌓이는 결과. 3건부터 페이지, 5건부터 검색 노출.
  const GOODS_GROUPS = [
    // [slug, 이름, 제목 꼬리, 정규식, 'luxury'|'gold'|null(동산 전체)]
    ['brand-rolex', '롤렉스', '롤렉스 시계 공매 낙찰가', /롤렉스|ROLEX/i], ['brand-omega', '오메가', '오메가 시계 공매 낙찰가', /오메가|OMEGA/i],
    ['brand-cartier', '까르띠에', '까르띠에 공매 낙찰가', /까르띠에|까르티에|CARTIER/i], ['brand-montblanc', '몽블랑', '몽블랑 공매 낙찰가', /몽블랑|MONTBLANC|MONT BLANC/i],
    ['brand-chanel', '샤넬', '샤넬 가방 공매 낙찰가', /샤넬|CHANEL/i], ['brand-lv', '루이비통', '루이비통 가방 공매 낙찰가', /루이비통|루이뷔통|LOUIS\s*VUITTON/i],
    ['brand-hermes', '에르메스', '에르메스 공매 낙찰가', /에르메스|HERMES/i], ['brand-gucci', '구찌', '구찌 가방 공매 낙찰가', /구찌|GUCCI/i],
    ['brand-prada', '프라다', '프라다 가방 공매 낙찰가', /프라다|PRADA/i], ['brand-dior', '디올', '디올 공매 낙찰가', /디올|DIOR/i],
    ['brand-burberry', '버버리', '버버리 공매 낙찰가', /버버리|BURBERRY/i], ['brand-ferragamo', '페라가모', '페라가모 공매 낙찰가', /페라가모|FERRAGAMO/i],
    ['brand-tiffany', '티파니', '티파니 공매 낙찰가', /티파니|TIFFANY/i], ['brand-bulgari', '불가리', '불가리 공매 낙찰가', /불가리|BVLGARI|BULGARI/i],
    ['brand-tagheuer', '태그호이어', '태그호이어 시계 공매', /태그호이어|TAG\s*HEUER/i], ['brand-ysl', '생로랑', '생로랑 공매 낙찰가', /생로랑|입생로랑|SAINT\s*LAURENT|YSL/i],
    ['gold-bar', '골드바', '골드바 공매 낙찰가', /골드바|금괴|순금\s*바/, 'gold'], ['gold-ring', '반지', '금반지·귀금속 반지 공매 낙찰가', /반지(?!갑)/, 'gold'],
    ['gold-necklace', '목걸이', '금목걸이·귀금속 목걸이 공매 낙찰가', /목걸이/, 'gold'], ['gold-bracelet', '팔찌', '금팔찌·귀금속 팔찌 공매 낙찰가', /팔찌/, 'gold'],
    ['gold-earring', '귀걸이', '금귀걸이·귀금속 귀걸이 공매 낙찰가', /귀걸이|귀고리/, 'gold'], ['gold-tooth', '금니', '금니 공매 낙찰가', /금니/, 'gold'],
    // 12-14: 권리(회원권·비상장주식·특허권)도 찾는 사람이 있어요('콘도 회원권 공매', '비상장주식 공매'). 제목+용도(use)로 맞춰요.
    ['right-membership', '콘도·골프 회원권', '콘도·골프 회원권 공매 낙찰가', /회원권|콘도|리조트|골프/, 'right'],
    ['right-stock', '비상장주식', '비상장주식 공매 낙찰가', /비상장|보통주|우선주|주식|주권|출자증권/, 'right'],
    ['right-ip', '특허권·상표권', '특허권·상표권 공매 낙찰가', /특허|상표권|실용신안|디자인권|저작권/, 'right']
  ];
  const RIGHT_TIP = {
    'right-membership': '회원권은 값보다 조건이 중요해요. 공고문에서 구좌(예: 1/12), 남은 이용 기간, 명의 변경(양도) 수수료와 밀린 연회비·관리비를 누가 내는지 먼저 확인하세요.',
    'right-stock': '비상장주식은 사 줄 곳이 정해져 있지 않으면 되팔기 어려워요. 회사의 재무제표·주주 구성·양도 제한을 먼저 보고, 가치를 따질 수 없다면 최저 입찰가 근처가 안전해요.',
    'right-ip': '특허권·상표권은 남은 존속 기간, 연차료 납부 여부, 실제로 쓰는 제품이 있는지에 따라 가치가 크게 달라요. 특허정보검색(KIPRIS)에서 등록번호로 상태를 먼저 확인하세요.'
  };
  const RIGHT_KW = { 'right-membership': '콘도', 'right-stock': '주식', 'right-ip': '특허' };
  const gMatch = (G, t, sub, use) => (G[4] ? sub === G[4] : (sub === 'luxury' || sub === 'gold' || sub === 'goods' || !sub)) && G[3].test(G[4] === 'right' ? `${t || ''} ${use || ''}` : String(t || ''));
  const gRec = new Map(GOODS_GROUPS.map((G) => [G[0], { live: [], deals: [] }]));
  for (const it of items) if (it.cat === 'goods') for (const G of GOODS_GROUPS) if (gMatch(G, it.t, it.sub, it.use)) gRec.get(G[0]).live.push(it);
  const gSeen = new Set();
  const gDeal = (d) => { for (const G of GOODS_GROUPS) if (gMatch(G, d.t, d.sub, d.use)) { const k = `${G[0]}|${d.t}|${d.d}|${d.price}|${d.fail}`; if (gSeen.has(k)) continue; gSeen.add(k); gRec.get(G[0]).deals.push(d); } };
  for (const a of arcGoods) gDeal(a);
  for (const r of results) if (r.cat === 'goods' && r.price > 0) gDeal({ t: r.t, sub: r.sub, price: r.price, rate: r.rate, bidders: r.bidders || 0, d: String(r.dt || '').slice(0, 10), fail: 0 });
  const groupPages = [];
  for (const G of GOODS_GROUPS) {
    const rec = gRec.get(G[0]);
    const sold = rec.deals.filter((d) => !d.fail && d.price > 0).sort((a, b) => String(b.d).localeCompare(String(a.d)));
    const live = rec.live.filter((it) => hoursLeft(it) > 0);
    if (live.length + sold.length < 3) continue;
    groupPages.push({ slug: G[0], name: G[1], tail: G[2], gold: G[4] === 'gold', right: G[4] === 'right', live, sold, failN: rec.deals.filter((d) => d.fail).length });
  }
  for (const m of groupPages) {
    const rates = m.sold.map((d) => d.rate).filter((r) => r > 0 && r < 1000), med = median(rates), prices = m.sold.map((d) => d.price);
    const total = m.sold.length + m.live.length;
    const p = { slug: m.slug, list: total < 5 ? [] : undefined, title: `${m.tail} — ${tnum(m.sold, m.live)}`, bar: `${m.name} 공매` };
    TITLES[m.slug] = p.title;
    const desc = `온비드 공매에 나온 ${m.name}의 실제 낙찰가${m.live.length ? `와 지금 입찰 중인 물건 ${m.live.length}건을` : '를'} 모았어요.${med != null ? ` 낙찰가는 감정가 대비 중간 ${med}%.` : ''} ${m.right ? '양도 조건·되팔 곳도 함께 확인하세요. 법원 경매가 아닌 온비드 공매예요.' : '정품 여부·감정서·인수 방법도 함께 확인하세요.'}`;
    const lede = (m.right ? `온비드 공매(체납 압류·파산 재산 등)에 나온 ${eulReul(m.name)} 모았어요. 법원 경매가 아닌 온비드 공매 물건이에요.` : `온비드 공매(세관 압수품·체납 압류품 등)에 나온 ${eulReul(m.name)} 모았어요.`)
      + (m.sold.length ? ` 공매24가 모은 낙찰 ${m.sold.length}건은 ${won(Math.min(...prices))}~${won(Math.max(...prices))}에 팔렸고${med != null ? `, 감정가 대비 중간값은 ${med}%예요` : '어요'}.` : ' 아직 쌓인 낙찰 결과는 없고, 결과가 나오는 대로 이 페이지에 자동으로 더해져요.')
      + (m.failN ? ` 지금까지 ${m.failN}건은 유찰됐어요.` : '');
    const rows = m.sold.slice(0, 30).map((d) => `<tr><td>${esc(String(d.d || '').slice(2).replace(/-/g, '.'))}</td><td>${esc(String(d.t || '').replace(/(^|\s)(미상|불상)(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 26))}${d.bidders ? `<small>${d.bidders}명 입찰</small>` : ''}</td><td class="r"><b>${won(d.price)}</b>${d.rate ? `<small class="${d.rate > 100 ? 'up' : ''}">감정가의 ${d.rate}%</small>` : ''}</td></tr>`).join('');
    const parent = m.right ? ['모아보기', '/c/'] : m.gold ? ['금·귀금속 공매', '/c/goods-gold'] : ['명품 공매', '/c/goods-luxury'];
    const crumbs = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: '공매24', item: SITE ? `${SITE}/` : undefined },
      { '@type': 'ListItem', position: 2, name: parent[0], item: SITE ? `${SITE}${parent[1]}` : undefined },
      { '@type': 'ListItem', position: 3, name: m.tail }] };
    const others = groupPages.filter((q) => q !== m && q.gold === m.gold && q.right === m.right).map((q) => `<a class="chip" href="/c/${esc(q.slug)}">${esc(q.name)}</a>`).join('');
    const tip = m.right ? RIGHT_TIP[m.slug] : m.gold
      ? '귀금속은 순도(24K·18K·14K)와 무게(g)가 값을 정해요. 공고문의 감정서에서 순도·중량을 확인하고, 그날 금 시세(1돈=3.75g)와 비교해 보세요. 큐빅·도금 제품이 섞여 있는 묶음 물건도 많아요.'
      : '세관·검찰 압수품 중에는 위조품(상표법 위반)이 섞여 공매되는 경우가 있어요. 공고문의 \u2018정품 여부\u2019, 감정서·보증서 유무를 먼저 보고, 인수는 직접 방문인지 택배인지 확인하세요.';
    const html = `${head(p, desc)}
<header class="coll-hero">
<span class="coll-kicker">${esc(kdate(updatedAt))} 기준 · 매시간 업데이트</span>
<h1>${esc(m.tail)}</h1>
<p>${esc(lede)}</p>
<div class="coll-stats">
<div><b>${m.sold.length}<small>건</small></b><span>낙찰 결과</span></div>
${med != null ? `<div><b>${med}<small>%</small></b><span>감정가 대비</span></div>` : ''}
<div><b>${m.live.length}<small>건</small></b><span>지금 입찰 중</span></div>
</div>
<button type="button" class="btn-outline cond-alert" data-cond='${esc(JSON.stringify(m.right ? { types: ['goods'], kw: RIGHT_KW[m.slug] } : { types: [m.gold ? 'gold' : 'luxury'], kw: m.name }))}' data-label="${esc(m.name)} 새 공매">${esc(m.name)} 새로 나오면 알림 받기</button><p class="cond-msg" role="status" hidden></p>
</header>
${m.live.length ? `<section class="card-block"><h2>지금 입찰 중인 ${esc(m.name)}</h2><ol class="cl-list">${m.live.slice(0, 30).map(card).join('')}</ol></section>` : ''}
${rows ? `<section class="card-block"><h2>${esc(m.name)} 실제 낙찰가</h2><p class="muted small">온비드 공매 결과를 공매24가 모은 기록이에요. 상태·구성품·정품 여부에 따라 값이 크게 달라요.</p><div class="tbl-wrap"><table class="trades deals-t"><thead><tr><th>낙찰일</th><th>물건</th><th class="r">낙찰가</th></tr></thead><tbody>${rows}</tbody></table></div></section>` : ''}
<section class="card-block"><h2>입찰 전에 확인하세요</h2><p>${esc(tip)}</p><div class="chips">${m.right ? '<a class="chip" href="/guides/asset-types-onbid">온비드 물건 종류 알아보기</a><a class="chip" href="/guides/onbid-deposit-refund">입찰보증금·환불</a>' : '<a class="chip" href="/guides/luxury-goods-receipt">명품·귀금속 인수 방법</a>'}<a class="chip" href="/guides/small-budget-practice">소액 공매로 연습하기</a><a class="chip" href="${parent[1]}">${esc(parent[0])} 전체</a></div></section>
${others ? `<section class="card-block"><h2>${m.right ? '다른 권리' : m.gold ? '다른 귀금속' : '다른 브랜드'} 낙찰가</h2><div class="chips">${others}</div></section>` : ''}
<script type="application/ld+json">${JSON.stringify(crumbs).replace(/</g, '\\u003c')}</script>
${foot}`;
    await fs.writeFile(path.join(dir, `${m.slug}.html`), html);
    written++;
  }
  console.log(`[build] 브랜드·귀금속 낙찰가 페이지 ${groupPages.length}개: ${groupPages.map((m) => `${m.name}(${m.sold.length}/${m.live.length})`).join(', ')}`);
  // 모아보기 첫 페이지
  const gPages = pages.filter((p) => p.kind === 'goods').sort((a, b) => (b.slug === 'goods-under-1m') - (a.slug === 'goods-under-1m'));
  const special = pages.filter((p) => p.slug.startsWith('all-') || p.hubSpecial || ['home-under-100m', 're-half', 're-fail3', 're-new', 'closing-week', 'kamco-seized'].includes(p.slug));
  // 동산 묶음에 소액 모음도 함께 보여요
  const table = SD_ORDER.filter((sd) => RE_TYPES.some((T) => bySlug.has(`${SD_SLUG[sd]}-${T.key}`))).map((sd) => `<tr><th>${esc(SD_LABEL[sd] || sd)}</th>${RE_TYPES.map((T) => { const q = bySlug.get(`${SD_SLUG[sd]}-${T.key}`); return `<td>${q ? `<a href="/c/${esc(q.slug)}">${q.n}</a>` : '-'}</td>`; }).join('')}</tr>`).join('');
  const hub = { slug: 'index', title: '무료 경매·공매 물건 모아보기 — 온비드 반값 아파트·토지·상가·압류차·명품·금', bar: '모아보기' };
  const hubDesc = `온비드 공매 물건을 지역(서울·경기·부산 등)과 종류(반값 아파트·토지·상가·중고차·명품·금)별로 모았어요. 유찰 3회 이상 급매와 새로 나온 물건, 100만원 이하 소액 공매도 따로 정리했고, 매시간 업데이트해요.`;
  await fs.writeFile(path.join(dir, 'index.html'), `${head(hub, hubDesc)}
<header class="coll-hero">
<span class="coll-kicker">${esc(kdate(updatedAt))} 기준 · 매시간 업데이트</span>
<h1>지역·종류별 모아보기</h1>
<p>보고 싶은 종류를 누르면 지금 입찰 중인 물건을 감정가 대비 싼 순서로 보여드려요.</p>
</header>
${groupPages.length ? `<section class="card-block"><h2>브랜드·귀금속·권리별 낙찰가</h2><div class="chips">${groupPages.map((m) => `<a class="chip" href="/c/${esc(m.slug)}">${esc(m.name)} ${m.sold.length + m.live.length}</a>`).join('')}</div></section>` : ''}
${modelPages.length ? `<section class="card-block"><h2>차종별 압류차 낙찰가</h2><div class="chips">${modelPages.map((m) => `<a class="chip" href="/c/${esc(m.slug)}">${esc(m.name)} ${m.sold.length + m.live.length}</a>`).join('')}</div></section>` : ''}
${gPages.length ? `<section class="card-block"><h2>동산·차량</h2><div class="chips">${gPages.map((p) => `<a class="chip" href="/c/${esc(p.slug)}">${esc(p.name)} ${p.n}</a>`).join('')}</div></section>` : ''}
${pages.some((p) => p.typeKey === 'half' && p.sd) ? `<section class="card-block"><h2>지역별 반값 부동산</h2><div class="chips">${pages.filter((p) => p.typeKey === 'half' && p.sd).map((p) => `<a class="chip" href="/c/${esc(p.slug)}">${esc(p.name)} ${p.n}</a>`).join('')}</div></section>` : ''}
${special.length ? `<section class="card-block"><h2>전국 부동산</h2><div class="chips">${special.map((p) => `<a class="chip" href="/c/${esc(p.slug)}">${esc(p.name)} ${p.n}</a>`).join('')}</div></section>` : ''}
${pages.some((p) => p.kind === 'area') ? `<section class="card-block"><h2>시·군·구별 공매</h2>${SD_ORDER.map((sd) => { const a = pages.filter((p) => p.kind === 'area' && p.sd === sd).sort((x, y) => y.n - x.n); return a.length ? `<h3 class="coll-sd">${esc(SD_LABEL[sd] || sd)}</h3><div class="chips">${a.map((p) => `<a class="chip" href="/c/${esc(p.slug)}">${esc(p.name.replace(/^\S+\s/, ''))} ${p.n}</a>`).join('')}</div>` : ''; }).join('')}</section>` : ''}
<section class="card-block"><h2>지역별 부동산</h2><p class="muted small">숫자는 진행 중인 물건 수예요. 누르면 그 지역 목록으로 가요.</p>
<div class="coll-table-wrap"><table class="coll-table"><thead><tr><th>지역</th>${RE_TYPES.map((T) => `<th>${esc(T.name)}</th>`).join('')}</tr></thead><tbody>${table}</tbody></table></div></section>
<section class="card-block"><h2>지난 1년 실제 낙찰 결과</h2><p class="muted small">지금은 끝난 물건이 얼마에 팔렸는지 달별·지역별로 모아 두었어요. 같은 종류 물건의 낙찰가율과 입찰자 수를 보고 입찰가를 정하는 데 쓰세요.</p><div class="chips"><a class="chip" href="/results">낙찰 결과 전체 보기 (달별·지역별)</a><a class="chip" href="/stats/">지역·종류별 낙찰가율 통계</a><a class="chip" href="/guides/">공매 가이드(입문~입찰가 계산)</a></div></section>
${foot}`);
  written++;

  // 물건 상세에서 모아보기로 가는 링크용
  const collOf = (it) => {
    if (it.cat === 'car' && it.sub === 'car') { const q = bySlug.get(`${SD_SLUG[SD_SHORT(it.sd)]}-car`); if (q && q.list.filter(ok).length >= 5) return { href: `/c/${q.slug}`, name: `${q.name} 공매 모아보기` }; }
    if (it.sub === 'right') { const G = GOODS_GROUPS.find((g) => g[4] === 'right' && gMatch(g, it.t, it.sub, it.use)); const m = G && groupPages.find((q) => q.slug === G[0]); return m ? { href: `/c/${m.slug}`, name: `${m.name} 공매 낙찰가 모음` } : null; }
    if (it.cat === 'goods' || it.cat === 'car') { const q = bySlug.get(`goods-${it.sub}`); return q ? { href: `/c/${q.slug}`, name: `${q.name} 공매 모아보기` } : null; }
    const T = RE_TYPES.find((x) => x.test(it));
    if (!T) return null;
    const q = bySlug.get(`${SD_SLUG[SD_SHORT(it.sd)]}-${T.key}`) || bySlug.get(`all-${T.key}`);
    return q ? { href: `/c/${q.slug}`, name: `${q.name} 공매 모아보기` } : null;
  };
  // 12-15: 물건 상세에서 그 물건이 속한 주제 모아보기(오피스텔·농지·임야·국유재산·캠코 압류재산 등)로 가는 링크
  const THEME_ORDER = ['officetel', 'farmland', 'forest', 'factory', 'apt-under-300m', 'state-property', 'public-property', 'kamco-seized'];
  const themeMap = new Map();
  for (const sl of THEME_ORDER) { const q = bySlug.get(sl); if (!q || !indexable(q)) continue; for (const it of q.list) if (it && it.id != null && !themeMap.has(it.id)) themeMap.set(it.id, q); }
  const themeOf = (it) => { const q = themeMap.get(it.id); return q ? { href: `/c/${q.slug}`, name: `${q.name} 공매 ${q.n}건 모아보기` } : null; };
  const areaOf = (it) => { const sl = areaSlug[`${SD_SHORT(it.sd)}|${it.sgg}`]; const q = sl && bySlug.get(sl); return q ? { href: `/c/${q.slug}`, name: `${q.name} 공매 ${q.n}건` } : null; };
  return { themeOf, titles: TITLES, urls: ['c/', ...pages.filter((p) => indexable(p)).map((p) => `c/${p.slug}`), ...modelPages.filter((m) => m.sold.length + m.live.length >= 5).map((m) => `c/${m.slug}`), ...groupPages.filter((m) => m.sold.length + m.live.length >= 5).map((m) => `c/${m.slug}`)], count: written, collOf, areaOf,
    // 부동산 화면(/realestate)에 미리 그려 둘 모아보기 링크 (검색로봇이 스크립트 없이도 따라가게)
    reLinks: pages.filter((p) => p.kind === 're' && indexable(p)).map((p) => ({ href: `/c/${p.slug}`, name: p.name })) };
}

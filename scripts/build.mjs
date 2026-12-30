// 공매24 빌드 스크립트
// 온비드·실거래가 공공데이터를 받아 정적 사이트(dist/)를 만듭니다.
// 인증키(DATA_GO_KR_KEY)가 없으면 예시 데이터로 만듭니다.
import { loadAds, applyAds, adsTxt } from './ads.mjs';
import fs from 'node:fs/promises';
import fssync from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sampleItems, sampleResults } from './sample.mjs';
import { buildCollections } from './collections.mjs';
import { buildGuides } from './guides.mjs';
import { buildAnalysis, writeAnalysisBrief } from './analysis.mjs';
import { SRC_KO, SRC_MARK, PHOTO_CREDIT } from './sources.mjs';
import { attachBldRgst } from './bldrgst.mjs';
import { buildStats } from './stats.mjs';
import { buildResultsHub } from './results-hub.mjs';
// 공고 원문·물건 이름에 나오는 개인 이름(채무자·소유자·공유자·임차인 등)을 가려요. 예: '채무자 김도연' → '채무자 김○○' (2026-12-28 사용자 요청)
// 회사 이름(성씨로 시작하지 않거나 뒤에 경계가 없는 이름)과 '임차인 안내'처럼 이름이 아닌 말은 그대로 둬요.
const SURNAMES = '김이박최정강조윤장임한오서신권황안송전홍유고문양손배백허남심노하곽성차주우구민류나진지엄채원천방공현함변염여추도소석선설마길연위표명기반라왕금옥육인맹제모탁국어은편용예경봉사부';
const NAME_STOP = ['안내', '현황', '신고', '유무', '명도', '명의', '사무실', '성명', '주식', '연락', '전원', '모두', '본인', '가족', '대표', '공동', '공유', '지분', '변경', '확인', '정보', '조사', '부담', '책임', '요청', '문의', '동의', '거주', '점유', '우선', '배당', '배분', '보증', '전입', '이외', '이전', '일부', '전부', '현재', '각자', '상호', '관련', '소재', '사용', '임대', '변제', '부인', '형제', '자매', '배우', '상속', '사망', '사업', '법인', '회사', '조합', '재단', '미상', '불명', '외에', '등의', '등이', '등은', '측의', '측과', '인도', '이사', '연체', '체납', '주소', '주민', '신원', '성함', '기재', '표시', '명칭', '고지', '권리', '경매', '공매', '매각', '매수', '전세', '월세', '계약', '해지', '반환', '청구', '소송', '판결', '결정', '신청', '제출', '등기', '구분', '전용', '공용', '지상', '부속', '건물', '토지', '주택', '가옥', '해당', '당해', '모든', '각각', '다수', '일체', '정보', '부재', '사정', '본건', '이름', '이상', '이하', '이후', '유치', '존재', '여부', '주장', '소유', '명단', '인적', '정리', '조정', '한정', '외부', '이해', '임의', '전체', '모름', '미정', '없음', '있음', '성별', '주거', '거소', '인수', '부동', '포함', '제외', '유의', '고려', '참고', '등록', '확정', '우편', '방문', '면담', '상태', '수', '중', '측', '등'];
const NAME_RE = new RegExp(`((?:파산)?채무자|파산자|소유자|피상속인|임차인|점유자|채권자|매도인|공유자)((?:\\s|:|：)+)((?:황보|남궁|제갈|선우|독고|사공)[가-힣]{1,2}|[${SURNAMES}][가-힣]{1,2})(?=(?:의|이|가|은|는|을|를|에|와|과|로|도|만|님|씨)(?:[\\s(),.·/:<&]|$)|\\s|[(),.·/:<&]|단독|외|$)`, 'g');
function maskNames(s) {
  if (s == null) return s;
  return String(s).replace(NAME_RE, (m, role, sep, name) => (NAME_STOP.some((w) => name.startsWith(w)) ? m : role + sep + name[0] + '○'.repeat(name.length - 1)));
}
function maskDtl(d) {
  if (!d) return d;
  const o = { ...d };
  for (const k of ['note', 'loc', 'use', 'etc', 'qual', 'cond', 'place', 'rent']) if (o[k]) o[k] = maskNames(o[k]);
  return o;
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const CACHE = path.join(ROOT, '.cache');

const KEY = (process.env.DATA_GO_KR_KEY || '').trim();
// 사이트 주소(정본 URL). 커스텀 도메인(gongmae24.com)을 쓰고, 배포 전 임시 주소(*.pages.dev)는 정본으로 쓰지 않아요.
// SITE_URL 환경변수가 다른 도메인이면 그 값을 그대로 씁니다.
const RAW_SITE = (process.env.SITE_URL || '').trim().replace(/\/$/, '');
const SITE = RAW_SITE && !RAW_SITE.includes('.pages.dev') ? RAW_SITE : 'https://gongmae24.com';
// 공공데이터포털 '활용명세'에서 확인한 요청주소예요. 바뀌면 GitHub Variables로 덮어쓸 수 있어요.
// 해당 API를 활용신청하지 않았으면 그 부분만 건너뛰고 나머지는 정상으로 만들어져요.
const B = 'https://apis.data.go.kr/B010003';
const GOODS_URL = (process.env.ONBID_GOODS_URL || `${B}/OnbidMvastListSrvc2/getMvastCltrList2`).trim(); // 동산 물건목록
const CAR_URL = (process.env.ONBID_CAR_URL || `${B}/OnbidCarListSrvc2/getCarCltrList2`).trim();         // 차량 물건목록
const RANK_URL = (process.env.ONBID_RANK_URL || `${B}/OnbidItrsCltrRnkClgSrvc/getItrsCltrRnkClg`).trim();      // 관심물건순위
const RESULT_URL = (process.env.ONBID_RESULT_URL || `${B}/OnbidCltrBidRsltListSrvc2/getCltrBidRsltList2`).trim(); // 입찰결과목록
const NAVER_ID = (process.env.NAVER_CLIENT_ID || '').trim();     // (선택) 네이버 검색 API - 새 제품 최저가
const NAVER_SECRET = (process.env.NAVER_CLIENT_SECRET || '').trim();
const RESULT_TYPES = (process.env.ONBID_RESULT_CLTR_TYPES || '0001,0002,0003').split(',').map((s) => s.trim()).filter(Boolean);
// 입찰결과 API의 물건 유형 코드 → 사이트 분류. 실제 응답으로 확인한 값(2026-11-26): 0001 부동산, 0002 자동차·운송장비, 0003 동산.
// 예전 코드는 0003을 모두 차량으로 묶어 비차량 물건이 자동차로 보였어요 → 유형표를 한 곳에 고정하고, 빌드마다 어긋난 건수를 로그로 남겨요.
const TYPE_CAT = { '0001': 're', '0002': 'car', '0003': 'goods' };
const typeCat = (type) => TYPE_CAT[type] || 'goods';

const RLST_URL = 'https://apis.data.go.kr/B010003/OnbidRlstListSrvc2/getRlstCltrList2';
// 물건상세 조회서비스(사진목록 포함). 공공데이터포털에서 각각 활용신청이 필요해요. 주소가 다르면 변수로 바꿔요.
const DTL_URL = {
  re: (process.env.ONBID_RLST_DTL_URL || `${B}/OnbidRlstDtlSrvc2/getRlstDtlInf2`).trim(),
  goods: (process.env.ONBID_GOODS_DTL_URL || `${B}/OnbidMvastDtlSrvc2/getMvastDtlInf2`).trim(),
  car: (process.env.ONBID_CAR_DTL_URL || `${B}/OnbidCarDtlSrvc2/getCarDtlInf2`).trim()
};
const TRADE_URL = 'https://apis.data.go.kr/1613000/RTMSDataSvcAptTrade/getRTMSDataSvcAptTrade';
// 아파트 말고도 주변 시세를 보여 주려고 종류별 매매 실거래가를 받아요 (각각 data.go.kr 활용신청 필요)
const TRADE_KINDS = {
  // 연립다세대는 포털의 현재 주소가 ...RHTrade2 예요 (2 없는 예전 주소는 이 키로 403 '등록되지 않은 서비스키')
  rh: { name: '연립·다세대', url: (process.env.RTMS_RH_URL || 'https://apis.data.go.kr/1613000/RTMSDataSvcRHTrade2/getRTMSDataSvcRHTrade2').trim() },
  sh: { name: '단독·다가구', url: (process.env.RTMS_SH_URL || 'https://apis.data.go.kr/1613000/RTMSDataSvcSHTrade/getRTMSDataSvcSHTrade').trim() },
  offi: { name: '오피스텔', url: (process.env.RTMS_OFFI_URL || 'https://apis.data.go.kr/1613000/RTMSDataSvcOffiTrade/getRTMSDataSvcOffiTrade').trim() },
  nrg: { name: '상업·업무용', url: (process.env.RTMS_NRG_URL || 'https://apis.data.go.kr/1613000/RTMSDataSvcNrgTrade/getRTMSDataSvcNrgTrade').trim() },
  land: { name: '토지', url: (process.env.RTMS_LAND_URL || 'https://apis.data.go.kr/1613000/RTMSDataSvcLandTrade/getRTMSDataSvcLandTrade').trim() }
};
// 물건 → 비교할 실거래 종류
function tradeKind(it) {
  const u = `${it.use || ''} ${it.t || ''}`;
  if (it.cat === 'land') return 'land';
  if (/오피스텔/.test(u)) return 'offi';
  if (it.cat === 'shop') return 'nrg';
  if (it.cat !== 'home') return '';
  if (/아파트|주상복합/.test(u)) return 'apt';
  if (/다세대|연립|빌라|도시형/.test(u)) return 'rh';
  if (/단독|다가구|상가주택/.test(u)) return 'sh';
  return 'rh';
}
// 건축물대장(건축HUB) 표제부 — 활용신청이 안 돼 있으면 이 단계만 건너뛰고 나머지는 그대로 만들어져요
const BLD_HUB_ON = (process.env.BLD_HUB || '1') !== '0';
// 점검용: 낙찰 결과 API를 부르지 않고(보관소만으로) 빌드할 때 SKIP_RESULTS=1
const SKIP_RESULTS = process.env.SKIP_RESULTS === '1';
const PROP_CODES = '0007,0010,0005,0002,0008,0003,0006,0011,0013';

// ---------- 공통 ----------
const log = (...a) => console.log('[build]', ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function serviceKey() {
  // 포털의 Encoding 키·Decoding 키 어느 쪽을 넣어도 되게 한 번 풀어 둡니다.
  try { return decodeURIComponent(KEY); } catch { return KEY; }
}

function xmlItems(text) {
  const out = [];
  const re = /<item>([\s\S]*?)<\/item>/g;
  let m;
  while ((m = re.exec(text))) {
    const obj = {};
    const fr = /<([A-Za-z0-9_가-힣]+)>([^<]*)<\/\1>/g;
    let f;
    while ((f = fr.exec(m[1]))) obj[f[1]] = f[2].trim();
    out.push(obj);
  }
  return out;
}

function pickHeader(text, json) {
  if (json) {
    const h = json.response?.header || json.header || json.cmmMsgHeader || {};
    return { code: String(h.resultCode ?? h.returnReasonCode ?? ''), msg: String(h.resultMsg ?? h.returnAuthMsg ?? h.errMsg ?? '') };
  }
  const code = (text.match(/<(?:resultCode|returnReasonCode)>([^<]*)</) || [])[1] || '';
  const msg = (text.match(/<(?:resultMsg|returnAuthMsg|errMsg)>([^<]*)</) || [])[1] || '';
  return { code, msg };
}

// 온비드가 느리거나 잠깐 막힐 때를 대비해 4번까지 다시 시도해요 (2초→5초→12초, 약간씩 흔들어서).
async function callApi(base, params, { tries = 4, raw = false } = {}) {
  const url = new URL(base);
  url.searchParams.set('serviceKey', serviceKey());
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(i ? 60000 : 45000) });
      const text = await res.text();
      let json = null;
      if (/^\s*[{[]/.test(text)) { try { json = JSON.parse(text); } catch { /* XML로 처리 */ } }
      const { code, msg } = pickHeader(text, json);
      if (code === '03' || /NODATA/i.test(msg)) return { items: [], total: 0 };
      if (!res.ok || (code && !['00', '0', '000', 'INFO-000'].includes(code))) {
        throw new Error(`API 오류 ${res.status} ${code} ${msg || text.slice(0, 160)}`);
      }
      if (raw) return { json, text };
      let items;
      let total = 0;
      if (json) {
        const body = json.response?.body || json.body || {};
        let it = body.items?.item ?? body.items ?? [];
        if (!Array.isArray(it)) it = it && typeof it === 'object' ? [it] : [];
        items = it;
        total = Number(body.totalCount || items.length);
      } else {
        items = xmlItems(text);
        total = Number((text.match(/<totalCount>(\d+)</) || [])[1] || items.length);
      }
      return { items, total };
    } catch (e) {
      lastErr = e;
      if (i < tries - 1) {
        const wait = [2000, 5000, 12000][i] ?? 12000;
        log(`API 다시 시도 ${i + 1}/${tries - 1} (${wait / 1000}초 뒤): ${String(e.message || e).slice(0, 120)}`);
        await sleep(wait + Math.floor(Math.random() * 1000));
      }
    }
  }
  throw lastErr;
}

// ---------- 날짜 ----------
function kstNow() { return new Date(Date.now() + 9 * 3600e3); }
function parseKst(s) {
  if (!s) return null;
  const d = String(s).replace(/\D/g, '');
  if (d.length < 8 || d.startsWith('2999')) return null;
  const iso = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T${d.slice(8, 10) || '00'}:${d.slice(10, 12) || '00'}:00+09:00`;
  const t = new Date(iso);
  return isNaN(t) ? null : t.toISOString();
}
function num(v) {
  if (v === undefined || v === null) return null;
  const n = Number(String(v).replace(/[^\d.]/g, ''));
  return Number.isFinite(n) && String(v).replace(/[^\d]/g, '') !== '' ? n : null;
}

// 빈 값·'-'·'없음'은 빼요
function clean(o) {
  const out = {};
  for (const [k, v] of Object.entries(o)) {
    if (v == null) continue;
    const t = typeof v === 'number' ? v : String(v).trim();
    if (t === '' || t === 0 || /^(-|없음|미상|불상|해당없음|사진\s*참고|N\/A|null)$/i.test(String(t))) continue;
    out[k] = t;
  }
  return Object.keys(out).length ? out : undefined;
}

// ---------- 온비드 정규화 ----------
function categoryOf(r, kind) {
  if (kind === 'goods') return 'goods';
  if (kind === 'car') return 'car';
  const mid = String(r.cltrUsgMclsCtgrId || '');
  if (mid === '10200') return 'home';
  if (mid === '10300') return 'shop';
  if (mid === '10100') return 'land';
  return 'etc';
}

// 사건·증거 번호(예: 2024압제409호, 증제10호, 2023고단123)를 지워요
const CASE_NO = /(^|\s)(\d{2,4}\s*[가-힣]{1,3}\s*제?\s*\d+\s*호?|[가-힣]{0,2}증\s*제?\s*\d+\s*호?|제\s*\d+\s*호)(?=\s|$|[,.)\]])/g;
const stripCaseNo = (t) => String(t || '').replace(CASE_NO, ' ').replace(/\s+/g, ' ').trim();
const SD_SHORT = (sd) => String(sd || '').replace(/특별자치시|특별자치도|특별시|광역시/g, '')
  .replace(/^충청북도$/, '충북').replace(/^충청남도$/, '충남').replace(/^전라북도$|^전북$/, '전북').replace(/^전라남도$/, '전남')
  .replace(/^경상북도$/, '경북').replace(/^경상남도$/, '경남').replace(/도$/, '');
// 2026-12-11: 온비드가 주는 시·도 이름에는 '전남광주통합특별시'처럼 실제로 없는 이름이 섞여 있어요.
// 저장·비교에는 SD_SHORT 값을 그대로 쓰고(모아보기 주소와 짝이 맞음), 화면에 보일 때만 아래 이름으로 바꿔 읽어요.
const SD_DISPLAY = { 전남광주통합: '전남·광주' };
const sdName = (sd) => SD_DISPLAY[SD_SHORT(sd)] || SD_SHORT(sd);
// 지역 이름이 겹쳐 적힌 제목 정리: '전남광주통합특별시 …' → '전남·광주 …', '서울 서울특별시 …' → '서울 …'
const PROV = '서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주';
const FULLSD = '(?:특별시|광역시|특별자치시|특별자치도|북도|남도|도)'; //
function normTitle(t) {
  let s = String(t || '')
    .replace(/전남광주통합\s*특별시|전남광주통합/g, '전남·광주')
    .replace(new RegExp(`(${PROV})\\s*${FULLSD}?\\s+\\1${FULLSD}?(?=\\s|,|$)`, 'g'), '$1')
    .replace(/\s+/g, ' ')
    .trim();
  return s;
}
// 주소만 있는 물건명을 '부산 서구 아미동2가 대지 281㎡'처럼 읽기 쉬운 이름으로
// 차 이름 다듬기: 제조사 표기 통일, '기타 국내제조사' 같은 말·영문 중복·형식번호 빼기
const MAKER = { 현대자동차: '현대', '현대자동차(주)': '현대', 기아자동차: '기아', 기아: '기아', 한국지엠: '쉐보레', 'GM대우': '쉐보레', 쉐보레GM: '쉐보레', 르노삼성: '르노', 르노코리아: '르노', 쌍용자동차: 'KG모빌리티', 쌍용: 'KG모빌리티', 'Mercedes-Benz': '벤츠', 메르세데스벤츠: '벤츠', 'BMW': 'BMW' };
const UNKNOWN = /^(기타|없음|미상|불상|기타\s*(국내|해외)?\s*제조사|모델명?\s*불상|사진\s*참고)$/;
function carName(makerRaw, modelRaw, yearRaw, useRaw) {
  let mk = String(makerRaw || '').trim();
  mk = MAKER[mk] || mk.replace(/자동차$|\(주\)|㈜/g, '').trim();
  if (UNKNOWN.test(mk)) mk = '';
  let md = String(modelRaw || '').replace(/\s+/g, ' ').trim();
  md = md.replace(/Mercedes-Benz|메르세데스[-\s]?벤츠/gi, '').replace(/\(([A-Za-z\s\-]+)\)/g, (m, x) => (/[가-힣]/.test(md.replace(m, '')) ? '' : ` ${x}`))
    .replace(/\([^)]*\d[^)]*-[^)]*\)/g, '').replace(/^(기타\s*(국내|해외)?\s*제조사)\s*/, '').replace(/\s+/g, ' ').trim();
  if (UNKNOWN.test(md) || /불상|미상/.test(md)) md = '';
  if (mk && md.toLowerCase().includes(mk.toLowerCase())) mk = '';
  if (mk === '벤츠' && /벤츠/.test(md)) mk = '';
  const y = (String(yearRaw || '').match(/(19|20)\d{2}/) || [])[0];
  const kind = String(useRaw || '').split(/[·\/,\s]/).filter(Boolean).pop() || '';
  if (!md) return { name: `${kind || '차종'} (모델은 원문 확인)`, model: '', year: y || '', unknown: true };
  return { name: [mk, md, y ? `${y}년식` : ''].filter(Boolean).join(' '), model: [mk, md].filter(Boolean).join(' '), year: y || '', unknown: false };
}
// '라임오피스텔 오피스텔'처럼 같은 말이 겹치면 한 번만
function friendlyTitle(r, cat, land, bld) {
  let t = friendlyTitle0(r, cat, land, bld);
  // 동산 제목 앞의 '대전지방국세청 보관' 같은 보관 기관은 빼요 (보관 장소는 상세에 따로 나와요)
  if (cat === 'goods') { const t2 = String(t).replace(/^\S*(국세청|세무서|경찰서|검찰청|세관|구청|시청|군청|도청)\s*보관\s*/, '').trim(); if (t2.length >= 2) t = t2; }
  // 온비드가 제조사·모델 칸에 '미상'을 넣으면 '미상 반지 미상'처럼 제목 앞뒤에 붙어 나왔어요(첫 화면·모아보기·상세 제목, 12-15 점검) → 따로 떨어진 '미상·불상'은 빼요
  if (cat === 'goods' || cat === 'car') { const t3 = String(t).replace(/(^|\s)(미상|불상)(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim(); if (t3.length >= 2) t = t3; }
  const w = String(t).split(' ');
  return normTitle(w.filter((x, i) => !(i > 0 && x.length >= 2 && (w[i - 1] === x || (w[i - 1].endsWith(x) && w[i - 1].length > x.length && /[가-힣]$/.test(x))))).join(' '));
}
function friendlyTitle0(r, cat, land, bld) {
  const orig = (r.onbidCltrNm || '').replace(/\s+/g, ' ').trim();
  if (cat === 'goods') {
    // 앞에 붙은 보관 장소 주소(예: '경기도 김포시 사우동 941 ')는 빼요
    const t0 = stripCaseNo(orig).replace(/^.*?\d+\s*층\s*\d+\s*호[,\/]?\s*/, '').replace(/\[\s*[^\]\d가-힣A-Za-z]*\]|\[[^\]]*:\s*\]/g, ' ')
      .replace(/(\(주\)|㈜|주식회사)\s*/g, ' ').replace(/\s+/g, ' ').trim();
    const t = t0.replace(/^(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충청|충북|충남|전라|전북|전남|경상|경북|경남|제주)\S*(\s+\S+?(시|군|구|읍|면|동|리|가|로|길))*\s+(산\s*)?\d+(-\d+)?(번지)?\s+/, '').trim();
    // '시계 압수물'처럼 남으면 '압수물 · 시계' 순서로 보기 좋게
    const m = t.match(/^(.*?)\s*(압수물|몰수품|압류물)$/);
    const out = m && m[1] ? `${m[1]} (${m[2]})` : t;
    return out.length >= 2 ? out : orig;
  }
  if (cat === 'car' && (r.carMdlNm || r.carVhknNm)) {
    // 공고의 차종·모델·연식 칸으로 (가장 정확)
    return carName(r.cltrMkrNm, r.carMdlNm || r.carVhknNm, r.yrmdl, r.cltrUsgSclsCtgrNm).name;
  }
  if (cat === 'car') {
    // 보관 장소 주소, 차량번호, 차대번호는 빼고 차종·연식만 남겨요
    let t = orig.replace(/^.*?보관(소|서|장)?\s*(보관)?/, '').replace(/\[([^\]]*)\]?/g, ' $1 ').replace(/…|\.\.\./g, ' ')
      .replace(/\b\d{2,3}\s?[가-힣]\s?\d{4}\b/g, ' ').replace(/\b[A-HJ-NPR-Z0-9]{17}\b/g, ' ').replace(/\b(KM|KN|KP|KL)[A-Z0-9]{2,15}\b/g, ' ')
      .replace(/(최초)?\s*등록일\s*[\d.\-]+|차대번호|차량운반구|차량번호|[가-힣A-Za-z]+\s*(\(주\)|㈜)|(\(주\)|㈜|주식회사)\s*[가-힣A-Za-z]*/g, ' ')
      .replace(/[()\/:,]/g, ' ').replace(/연식\s*/g, '').replace(/\b\d{3,4}\s*(배기량|cc|CC)/g, ' ').replace(/(^|\s)주(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
    // 같은 단어 반복 제거 (BMW BMW X6 → BMW X6)
    const seenW = new Set();
    t = t.split(' ').filter((w) => { const k = w.toLowerCase(); if (seenW.has(k)) return false; seenW.add(k); return true; }).join(' ');
    // 주소만 남으면 차종을 알 수 없다고 표시
    if (/^(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충청|충북|충남|전라|전북|전남|경상|경북|경남|제주)/.test(t) || !/[A-Za-z가-힣]{2,}/.test(t.replace(/(19|20)\d{2}년식/, ''))) {
      const kind = String(r.cltrUsgSclsCtgrNm || '').split(/[·\/,\s]/).filter(Boolean).pop();
      return `${kind || '차종'} (모델은 원문 확인)`;
    }
    const y = (t.match(/(19|20)\d{2}\s*(년식|년)?/) || [])[0];
    if (y) t = `${t.replace(y, ' ').replace(/\s+/g, ' ').trim()} ${y.replace(/\s*(년식|년)$/, '')}년식`;
    return t.length >= 2 ? t : orig;
  }
  const region = [sdName(r.lctnSdnm), r.lctnSggnm, r.lctnEmdNm].filter(Boolean).join(' ');
  const KIND = { 전: '밭', 답: '논', 대: '대지', 과: '과수원', 목: '목장용지', 잡: '잡종지' };
  const kind0 = r.cltrUsgSclsCtgrNm || r.cltrUsgMclsCtgrNm || '';
  const kind = KIND[kind0] || kind0;
  const area = bld ? bld : land;
  // 원래 이름에 단지명·건물명 같은 고유 이름이 있으면 살려요
  const rest = orig.replace(String(r.lctnSdnm || ''), '').replace(String(r.lctnSggnm || ''), '').replace(String(r.lctnEmdNm || ''), '')
    .replace(/[가-힣]+\d+(동|가)(?=[\s,]|$)/g, ' ').replace(/\S*\d+번?길(\s*\d+(-\d+)?)?/g, ' ').replace(/\S+(로|길)\s+\d+(-\d+)?/g, ' ')
    .replace(/제?\s*(지하|B|비)?\s*[\d\-]*\s*(층|호실|호|동|번지|필지)\]?/g, ' ').replace(/\d+\s*(차|단지|블럭|블록)/g, ' ')
    .replace(/[\d\-,~()\[\]]+/g, ' ').replace(/\s+/g, ' ').trim();
  const SIDO_W = /^(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주|충청|전라|경상)(특별시|광역시|특별자치시|특별자치도|도|북도|남도)?$/;
  const named = /[가-힣A-Za-z]{2,}/.test(rest) && !/^(대|전|답|임야|도로|잡종지|구거)$/.test(rest) ? rest.split(' ').filter((w) => /[가-힣A-Za-z]{2,}/.test(w) && !/^[가-힣]{1,3}(리|읍|면|동)$/.test(w) && !/^(외|지상|지하|토지|건물|제|제지|제비|제씨|지층|매각|일괄|토지및건물|개호실|호실|단지|차|동비)$/.test(w) && !/(특별시|광역시|특별자치|도|시|군|구)$/.test(w) && !SIDO_W.test(w) && !/^제[가-힣A-Za-z]{1,2}$/.test(w) && !/^(일원|내|번길|공개매각|업무용부|내제조표)$/.test(w) && !/^[가-힣]{2,}(대로|로|길)$/.test(w) && w.length >= 2)
    .filter((w, i, arr) => arr.indexOf(w) === i).slice(0, 2).join(' ') : '';
  // 같은 건물의 다른 호수를 구별할 수 있게 동·호를 뒤에 붙여요
  const unit = (orig.match(/(\d+)\s*동\s*(?:제?\s*(?:지하)?\s*\d+\s*층\s*)?제?\s*(?:비|B)?\s*(\d+)\s*호(?!실)/) || []);
  const ho = unit[2] ? `${unit[1]}동 ${unit[2]}호` : ((orig.match(/제?\s*(?:비|B)?\s*(\d{2,5})\s*호(?!실)/) || [])[1] ? `${orig.match(/제?\s*(?:비|B)?\s*(\d{2,5})\s*호(?!실)/)[1]}호` : '');
  let nm = named || kind;
  if (nm && kind && nm !== kind && nm.endsWith(kind)) nm = nm; // 예: '○○아파트'
  nm = nm.replace(/(아파트)\s+아파트$/, '$1');
  const parts = [region, nm, ho, area ? `${Math.round(area * 10) / 10}㎡` : ''].filter(Boolean);
  return parts.length >= 2 ? parts.join(' ') : orig;
}

// 동산·차량 세부 분류 (용도 이름 + 물건명 키워드로 판정, 위에서부터 먼저 맞는 것)
function subOf(r, cat) {
  if (cat !== 'goods' && cat !== 'car') return '';
  const use = [r.cltrUsgMclsCtgrNm, r.cltrUsgSclsCtgrNm].filter(Boolean).join(' ');
  // '주식회사', '(주)' 같은 회사 표기는 판정 전에 지워요 (주식으로 잘못 잡히지 않게)
  const name = String(r.onbidCltrNm || '').replace(/\(주\)|㈜|주식회사|유한회사|농업회사법인|농협|수협|축협/g, ' ');
  const m = `${use} ${name}`;
  const HEAVY = /굴삭기|굴착기|포크레인|크레인|지게차|선박|보트|요트|트랙터|콤바인|이앙기|구보타|덤프|로더|불도저/;
  if (cat === 'car') return /^(중기|선박|항공)/.test(use) || HEAVY.test(m) ? 'heavy' : /이륜|오토바이|스쿠터/.test(m) ? 'bike' : 'car';
  if (/^(유가증권|NPL|무형자산|회원권)/.test(use) || /비상장|주권|보통주|우선주|출자증권|출자금|주식\s*[\d,]+\s*주|[\d,]+\s*주\b|채권|NPL|특허|상표권|저작권|디자인권|회원권|지분/.test(m)) return 'right';
  if (/골드바|순금|금괴|은괴|백금|금(열쇠|반지|목걸이|팔찌|거북|두꺼비|장)/.test(name)) return 'gold';
  if (/소프트웨어|소스코드|프로그램\s*저작|솔루션\s*소스/.test(name)) return 'right';
  if (/유실물|습득물/.test(name)) return 'goods_etc';
  if (/재고|원자재|원단|자재|농산물|수산물|축산물|주류|폐기물|고철|잡철|비철|재활용|플라스틱|파지|캔류|PET|EPS|파병|입목|임산물|벌채|생산물|부산물|맥류|암매각/.test(m)) return 'stock';
  // ① 물건 이름으로 먼저 판단 (용도 칸은 '시계/귀금속'처럼 넓게 묶여 있어 마지막에 봐요)
  const ELEC = /노트북|휴대폰|핸드폰|아이폰|갤럭시|아이패드|맥북|iMac|MacBook|태블릿|모니터|컴퓨터|PC|TV|카메라|냉장고|세탁기|에어컨|음수기|정수기|청소기|에어팟|스피커/i;
  if (/귀걸이|목걸이|팔찌|반지|펜던트|진주|브로치|골드바|순금|금괴|은괴|백금|\d+\s*[kK]\b|\d+\s*돈(?=\s|$|[^가-힣])/.test(name) && !/시계/.test(name)) return 'gold';
  if (/시계|롤렉스|까르띠에|에르메스|샤넬|루이비통|구찌|프라다|오메가|명품|핸드백|가방|지갑|위블로|불가리|티파니|버버리|페라가모|디올|발렌시아가|보테가/i.test(name)) return 'luxury';
  if (HEAVY.test(name)) return 'heavy';
  if (/머시닝|선반기|밀링|프레스|사출기|CNC|공작기계|컴프레서|발전기|보일러|컨베이어|포장기|성형기|멸균기|분석기|측정기|의료기기|장비|기계/.test(name)) return 'machine';
  if (/집기|사무용품|책상|의자|파티션|캐비닛|소파|침대|가구|진열대|테이블|스툴|조명|식기|주방|의류|잡화|악기|자판기/.test(name) && !/노트북|맥북|아이패드|휴대폰|아이폰|갤럭시/.test(name)) return 'living';
  if (ELEC.test(name)) return 'elec';
  if (/보석|다이아(?!몬드\s*테크)/.test(name)) return 'luxury';
  // ② 이름으로 모르면 용도 칸으로
  if (/^(중기|선박|항공)/.test(use)) return 'heavy';
  if (/귀금속/.test(use)) return 'gold';
  if (/시계|보석|명품/.test(use)) return 'luxury';
  if (/^(컴퓨터|전기|통신|가전)/.test(use)) return 'elec';
  if (/^(기계|측정|실험|의료|산업|공구)/.test(use) || /설비|공구/.test(m)) return 'machine';
  if (/가구|생활|사무|집기|비품|의류|잡화|주방|악기/.test(m)) return 'living';
  return 'goods_etc';
}

function normalize(r, kind) {
  const appr = num(r.apslEvlAmt) > 0 ? num(r.apslEvlAmt) : null;
  const min = num(r.lowstBidPrcIndctCont);
  const id = `${r.cltrMngNo}_${r.pbctCdtnNo ?? 0}`.replace(/[^A-Za-z0-9_-]/g, '-');
  const q = new URLSearchParams({
    onbidCltrno: r.onbidCltrno ?? '', onbidPbancNo: r.onbidPbancNo ?? '', pbctNo: r.pbctNo ?? '', pbctCdtnNo: r.pbctCdtnNo ?? ''
  });
  const cat0 = categoryOf(r, kind);
  const sub0 = subOf(r, cat0);
  const land0 = num(r.landSqms), bld0 = num(r.bldSqms);
  return {
    id, key: String(r.cltrMngNo || ''), sub: sub0 || undefined,
    t: maskNames(friendlyTitle(r, cat0, land0, bld0)) || '이름 없는 물건',
    addr: normTitle((r.onbidCltrNm || '').replace(/\(\s*\(/g, '(').replace(/\)\s*\)/g, ')').replace(/\s+\)/g, ')').replace(/\s{2,}/g, ' ').trim()),
    plate: kind === 'car' ? findPlate(r.onbidCltrNm, r.cltrNm, ...Object.values(r).filter((v) => typeof v === 'string' && v.length < 400)) : undefined,
    sd: r.lctnSdnm || '', sgg: r.lctnSggnm || '', emd: r.lctnEmdNm || '',
    cat: categoryOf(r, kind),
    use: [r.cltrUsgMclsCtgrNm, r.cltrUsgSclsCtgrNm].filter(Boolean).join(' · '),
    appr, min,
    rate: appr && min ? Math.round((min / appr) * 100) : null,
    fails: num(r.usbdNft) || 0,
    st: parseKst(r.cltrBidBgngDt), en: parseKst(r.cltrBidEndDt),
    stat: r.pbctStatNm || '',
    // 온비드 사진은 직접 띄우면 막혀서, 사이트의 /img 통로(functions/img.js)를 거쳐 보여줘요
    // 사진 원본 주소. 빌드 때 받아 사이트에 함께 올리고(downloadThumbs), 받은 것만 thumb로 보여줘요
    src: /^https?:\/\//.test(r.thnlImgUrlAdr || '') ? r.thnlImgUrlAdr : '',
    thumb: '',
    land: num(r.landSqms), bld: num(r.bldSqms),
    prop: r.prptDivNm || '', org: r.orgNm || '', req: r.rqstOrgNm || '',
    evc: r.evcRsbyTrgtCont || '', how: [r.cptnMthodNm, r.bidMthodNm].filter(Boolean).join(' · '),
    pv: r.pvctTrgtYn === 'Y',
    alc: r.alcYn === 'Y',
    mod: parseKst(r.mdfcnDt),
    pnu: String(r.ltnoPnu || r.rdnmPnu || ''),
    url: `https://www.onbid.co.kr/op/cltrpbancinf/cltrdtl/CltrDtlController/mvmnCltrDtl.do?${q}`,
    // 동산·차량 목록에 함께 오는 제품 정보 (없으면 빈 값). 차량번호는 개인정보 보호를 위해 쓰지 않아요.
    spec: kind === 're' ? undefined : clean({
      maker: r.cltrMkrNm, model: kind === 'car' ? (r.carMdlNm || r.carVhknNm) : r.mdlNm, kind: r.carVhknNm, year: kind === 'car' ? r.yrmdl : r.mnftYr,
      km: num(r.drvDstc), cc: num(r.dsvlm), fuel: r.fuelCont, color: r.carColrNm, qty: r.qntyCont, size: r.mvastSizeCont, weight: r.cltrWt,
      place: r.cltrCstdPlcNm, author: r.autrNm, product: r.cltrPrdctNm || r.mvastCmdtyNm, origin: r.prdlcPlorCont
    })
  };
}

// 목록 받기에 실패하면 직전에 성공한 목록(.cache/list-종류.json, 3일 이내)을 그대로 써서 사이트가 멈추지 않게 해요.
// 마감 지난 물건은 아래에서 어차피 빠지므로, 잠깐 옛 목록을 써도 틀린 물건이 남지 않아요.
async function fetchListSafe(base, kind) {
  const file = path.join(CACHE, `list-${kind}.json`);
  try {
    const out = await fetchList(base, kind);
    if (out.length) await fs.mkdir(CACHE, { recursive: true }).then(() => fs.writeFile(file, JSON.stringify(out))).catch(() => {});
    return out;
  } catch (e) {
    const st = await fs.stat(file).catch(() => null);
    if (st && Date.now() - st.mtimeMs < 3 * 864e5) {
      const old = JSON.parse(await fs.readFile(file, 'utf8'));
      log(`${kind} 목록 받기 실패 → 직전 목록 ${old.length}건(${new Date(st.mtimeMs).toISOString()}) 유지:`, String(e.message || e).slice(0, 160));
      FALLBACK_KINDS.push(kind);
      return old;
    }
    throw e;
  }
}
const FALLBACK_KINDS = [];

async function fetchList(base, kind) {
  const out = [];
  // 한 번에 읽는 쪽 수 상한(기본 12). 점검용으로만 줄여 쓸 수 있게 환경변수로 열어 두었어요.
  const PAGES = Math.max(1, Number(process.env.LIST_PAGE_MAX || 12));
  for (const pv of ['N', 'Y']) {
    for (let page = 1; page <= PAGES; page++) {
      const { items, total } = await callApi(base, {
        pageNo: page, numOfRows: 5000, resultType: 'json', prptDivCd: PROP_CODES, pvctTrgtYn: pv, dspsMthodCd: '0001'
      });
      if (page === 1 && pv === 'N' && items[0] && kind !== 're') log(`${kind} 필드: ${Object.keys(items[0]).join(',')}`);
      out.push(...items.map((r) => normalize(r, kind)));
      log(kind, `수의계약=${pv}`, `페이지 ${page}`, `${items.length}건 / 전체 ${total}`);
      if (!items.length || page * 5000 >= total) break;
      await sleep(150);
    }
  }
  return out;
}

// ---------- 실거래가 ----------
function recentMonths(n) {
  const d = kstNow();
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1));
    out.push(`${t.getUTCFullYear()}${String(t.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  return out;
}

function normTrade(r) {
  const price = num(r.dealAmount ?? r['거래금액']);
  return {
    apt: String(r.aptNm ?? r.mhouseNm ?? r.offiNm ?? r['아파트'] ?? '').trim(),
    emd: String(r.umdNm ?? r['법정동'] ?? '').trim(),
    area: num(r.excluUseAr ?? r.buildingAr ?? r.totalFloorAr ?? r.dealArea ?? r['전용면적']),
    use: String(r.buildingUse ?? r.jimok ?? r.landUse ?? r.houseType ?? '').trim(),
    floor: num(r.floor ?? r['층']),
    ymd: `${r.dealYear ?? r['년']}-${String(r.dealMonth ?? r['월']).padStart(2, '0')}-${String(r.dealDay ?? r['일']).padStart(2, '0')}`,
    price: price ? price * 10000 : null,
    // 해제된 거래와 지분 거래는 값 비교에 쓰지 않아요 (지분은 전체 값과 크게 달라요)
    cancel: Boolean((r.cdealType ?? r['해제여부'] ?? '').trim()) || /지분/.test(String(r.shareDealingType ?? ''))
  };
}

// 실거래가: 지역·월별로 받아 오래 쓰는 캐시 (trades.json)
// 이번 달은 하루, 지난달들은 7일마다 새로 받아요. 받기에 실패하거나 하루 호출 한도(429)에 걸리면
// 예전 자료를 그대로 써서 '시세 비교'가 통째로 사라지지 않게 해요.
async function loadTrades(lawdCodes, kind = 'apt') {
  const URL_ = kind === 'apt' ? TRADE_URL : TRADE_KINDS[kind].url;
  const KP = kind === 'apt' ? '' : `${kind}:`;
  const file = path.join(CACHE, kind === 'apt' ? 'trades.json' : `trades-${kind}.json`);
  let store = {};
  try { store = JSON.parse(await fs.readFile(file, 'utf8')); } catch {
    // 예전 방식(날짜별 파일)이 남아 있으면 가장 최근 것을 씨앗으로 써요
    const olds = (await fs.readdir(CACHE).catch(() => [])).filter((f) => /^trades-\d{8}\.json$/.test(f)).sort();
    if (olds.length) { try { const o = JSON.parse(await fs.readFile(path.join(CACHE, olds.at(-1)), 'utf8')); for (const [k, d] of Object.entries(o)) store[k] = { t: 0, d }; } catch { /* 무시 */ } }
  }
  // 아파트 말고는 거래가 드물어서 6개월치를 받아 둬요(3개월로 부족할 때만 넓혀 씀). 지난 달 자료는 7일에 한 번만 다시 받아요.
  const months = recentMonths(kind === 'apt' ? 3 : 6);
  const now = Date.now();
  const ttl = (ym) => (ym === months[0] ? 864e5 : 7 * 864e5);
  const jobs = [];
  for (const code of lawdCodes) for (const ym of months) { const e = store[`${KP}${code}:${ym}`]; if (!e || now - e.t > ttl(ym)) jobs.push([code, ym, !!e]); }
  // 자료가 아예 없는 것부터 받아요
  jobs.sort((a, b) => a[2] - b[2]);
  const KN = kind === 'apt' ? '아파트' : TRADE_KINDS[kind].name;
  log(`실거래가(${KN}): 새로 받을 것 ${jobs.length}건 (보관 중 ${Object.keys(store).length}건)`);
  const MAX_CALLS = Number(process.env.TRADE_MAX_CALLS || (kind === 'apt' ? 400 : 200));
  // 토지는 개발계정 일일 트래픽이 1,000건이에요. 매시간 빌드가 돌아도 하루 상한을 넘지 않게 따로 세요.
  // 다른 종류도 개발계정 일일 한도(1,000건)를 넘지 않게 하루 900건까지만 불러요.
  const DAY_CAP = { land: Number(process.env.TRADE_LAND_DAY || 700), rh: 900, sh: 900, offi: 900, nrg: 900 };
  const dayFile = path.join(CACHE, 'trade-day.json');
  let dayRec = { day: '', calls: {} };
  try { const j = JSON.parse(await fs.readFile(dayFile, 'utf8')); if (j && j.day) dayRec = j; } catch { /* 처음 */ }
  const today = kstNow().toISOString().slice(0, 10).replace(/-/g, '');
  if (dayRec.day !== today) dayRec = { day: today, calls: {} };
  dayRec.calls = dayRec.calls || {};
  const dayCap = DAY_CAP[kind];
  const budget = dayCap ? Math.max(0, Math.min(MAX_CALLS, dayCap - (dayRec.calls[kind] || 0))) : MAX_CALLS;
  if (dayCap) log(`실거래가(${KN}): 오늘 ${dayRec.calls[kind] || 0}건 부름 · 이번 빌드 한도 ${budget}건 (하루 상한 ${dayCap})`);
  let i = 0, tried = 0, ok = 0, fail = 0, limited = false;
  // 국토부 API가 응답 없이 끊길 때(12-21·12-22 실제로 발생) 한 종류에 17분씩 쓰다 빌드가 30분 제한에 걸렸어요.
  // 연달아 12번 실패하거나 3분이 지나면 이번 빌드는 보관 자료로 넘어가요.
  const T0 = Date.now(), T_BUDGET = Number(process.env.TRADE_BUDGET_MS || 180000);
  let streak = 0;
  async function worker() {
    while (!limited && i < Math.min(jobs.length, budget)) {
      if (Date.now() - T0 > T_BUDGET) { limited = true; log(`실거래가(${KN}): 시간 한도(${Math.round(T_BUDGET / 1000)}초)로 남은 호출은 다음 빌드로 미뤄요`); break; }
      const [code, ym] = jobs[i++];
      tried++;
      try {
        const all = [];
        for (let page = 1; page <= 5; page++) {
          const { items, total } = await callApi(URL_, { LAWD_CD: code, DEAL_YMD: ym, pageNo: page, numOfRows: 1000 }, { tries: 1 });
          all.push(...items.map(normTrade));
          if (page * 1000 >= total) break;
        }
        store[`${KP}${code}:${ym}`] = { t: Date.now(), d: all.filter((t) => t.price && !t.cancel) };
        ok++; streak = 0;
      } catch (e) {
        fail++;
        if (++streak >= 12 && !limited) { limited = true; log(`실거래가(${KN}): 연달아 ${streak}번 실패해서 이번 빌드는 보관 자료를 써요 (${e.message.slice(0, 60)})`); }
        if (/429|LIMITED_NUMBER|22\s/.test(e.message)) { limited = true; log(`실거래가(${KN}): 오늘 호출 한도에 걸려 남은 호출을 멈추고 보관 자료를 써요`); }
        else if (/SERVICE_KEY_IS_NOT_REGISTERED|SERVICE ACCESS DENIED|30\s|20\s|403/.test(e.message)) { limited = true; log(`실거래가(${KN}): 활용신청이 안 된 서비스예요 — data.go.kr에서 '국토교통부_${KN} 매매 실거래가' 활용신청 필요`); }
        else if (fail <= 3) log(`실거래가(${KN}) 실패`, code, ym, e.message.slice(0, 100));
      }
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()]);
  if (dayCap) {
    dayRec.calls[kind] = (dayRec.calls[kind] || 0) + tried;
    await fs.mkdir(CACHE, { recursive: true });
    await fs.writeFile(dayFile, JSON.stringify(dayRec));
  }
  // 6개월 넘게 안 쓰인 지역·월은 정리
  for (const [k, e] of Object.entries(store)) if (now - e.t > 180 * 864e5 && e.t) delete store[k];
  await fs.mkdir(CACHE, { recursive: true });
  await fs.writeFile(file, JSON.stringify(store));
  for (const f of await fs.readdir(CACHE).catch(() => [])) if (/^trades-\d{8}\.json$/.test(f)) await fs.rm(path.join(CACHE, f), { force: true });
  log(`실거래가(${KN}): 받음 ${ok}건, 실패 ${fail}건${limited ? ' (멈춤)' : ''}`);
  const cache = {};
  for (const [k, e] of Object.entries(store)) cache[KP ? k.slice(KP.length) : k] = e.d;
  return { cache, months };
}

function median(a) {
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

// 숨은 조건 가능성이 큰 물건(아주 싼 값·지분·토지만·건물만)은 시세 비교·낙찰 예측을 하지 않아요
export function isTrap(it) {
  return (it.rate != null && it.rate < 30) || it.alc || /지분|토지만|건물만|제시외/.test(`${it.t} ${it.addr || ''}`);
}
const aptKey = (s) => String(s || '').replace(/\s|아파트|APT|apt|\d+\s*차|\d+\s*단지|[()\[\]\-.,]/g, '').toLowerCase();
function attachMarket(items, trades, months) {
  const detail = {};
  for (const it of items) {
    // 아파트만, 같은 단지 이름이 확인될 때만 비교해요
    if (it.cat !== 'home' || !/아파트/.test(it.use) || !it.bld || !it.min || !it.sgc || isTrap(it)) continue;
    const code = it.sgc;
    const pool = months.flatMap((ym) => trades[`${code}:${ym}`] || []);
    const tol = Math.max(3, it.bld * 0.07);
    // 주소의 시·구·동 이름은 빼고 단지 이름끼리만 비교해요 (예: '태평동'이 '태평' 단지와 섞이지 않게)
    const stem = (w) => String(w || '').replace(/(특별시|광역시|특별자치시|특별자치도|도|시|군|구|읍|면|동|가|리)$/, '');
    let addrN = String(it.addr || '');
    for (const w of [it.sd, it.sgg, it.emd, stem(it.emd), stem(it.sgg)]) if (w) addrN = addrN.split(w).join(' ');
    const nameKey = aptKey(addrN);
    // 읍·면은 실거래 자료의 지역 이름에 '리'까지 붙어 있어요('공도읍 진사리'). 앞 이름이 같고 물건 주소에 그 '리'가 있을 때만 같은 곳으로 봐요. (2026-12-29)
    const samePlace = (e) => e === it.emd || (/[읍면]$/.test(it.emd || '') && String(e || '').startsWith(`${it.emd} `) && String(it.addr || '').includes(e.slice(it.emd.length + 1)));
    const near = pool.filter((t) => {
      const k = aptKey(t.apt);
      return samePlace(t.emd) && k !== aptKey(stem(String(t.emd || '').split(' ').pop())) && t.area && Math.abs(t.area - it.bld) <= tol && k.length >= 2 && k !== aptKey(stem(it.emd)) && nameKey.includes(k);
    });
    if (near.length < 2) continue;
    const med = median(near.map((t) => t.price));
    const ratio = Math.round((it.min / med) * 100);
    if (ratio < 40 || ratio > 150) continue;
    it.mkt = { med, n: near.length, ratio, apt: near[0].apt };
    detail[it.id] = near.sort((a, b) => b.ymd.localeCompare(a.ymd)).slice(0, 6);
  }
  return detail;
}

// 상업업무용은 건물 주용도가 비슷한 것끼리만 견줘요 (근린생활 vs 숙박 vs 업무는 ㎡당 값이 크게 달라요)
function nrgGrp(s) {
  const u = String(s || '');
  if (/근린생활/.test(u)) return '근린';
  if (/판매/.test(u)) return '판매';
  if (/업무|사무/.test(u)) return '업무';
  if (/숙박|호텔|콘도/.test(u)) return '숙박';
  if (/의료/.test(u)) return '의료';
  if (/교육|문화|집회|위락/.test(u)) return '교육문화';
  if (/공장|창고/.test(u)) return '공장창고';
  return '';
}

// 같은 단지 비교가 없는 물건: 같은 법정동·같은 종류의 최근 3개월 실거래 ㎡당 중간값 × 이 물건 면적으로 '주변 시세(추정)'
function attachNearMarket(items, byKind, months) {
  const detail = {};
  // 시세 비교가 안 붙는 이유를 종류별로 세어 로그에 남겨요 (다음 개선 대상 고르기용)
  const m6 = recentMonths(6);
  let nWide = 0, nAny = 0;
  const why = {}; const no = (k, r) => { const o = (why[k || '없음'] ||= {}); o[r] = (o[r] || 0) + 1; };
  for (const it of items) {
    if (it.mkt || isTrap(it) || it.cat === 'goods' || it.cat === 'car') continue;
    if (!it.min) { no(tradeKind(it), '최저가 없음'); continue; }
    if (!it.sgc) { no(tradeKind(it), '시군구 코드 없음'); continue; }
    const kind = tradeKind(it); const trades = byKind[kind]; if (!trades) { no(kind, '거래 자료 없음'); continue; }
    const area = kind === 'land' ? (it.land || 0) : (it.bld || 0);
    if (!area || area < 5) { no(kind, '면적 없음'); continue; }
    const code = it.sgc;
    const grp = kind === 'nrg' ? nrgGrp(it.use) : '';
    const okTrade = (t) => t.area > 0 && t.price
      // 면적이 너무 다른 거래는 빼요 (㎡당 값이 크게 달라져요)
      && t.area >= area * 0.4 && t.area <= area * 2.5
      && (!grp || !nrgGrp(t.use) || nrgGrp(t.use) === grp);
    const all = months.flatMap((ym) => trades[`${code}:${ym}`] || []).filter(okTrade);
    // 같은 동 거래가 적으면 시·군·구 전체로 넓혀서 봐요 (읍·면은 한 달 거래가 몇 건뿐이에요)
    let pool = all.filter((t) => t.emd === it.emd);
    let scope = 'dong';
    if (pool.length < 3) {
      pool = all;
      scope = 'sigungu';
      if (pool.length < 5) {
        // 3개월 거래가 적으면 같은 시·군·구 6개월로 넓혀요 (상가·토지는 거래가 드물어요)
        pool = m6.flatMap((ym) => trades[`${code}:${ym}`] || []).filter(okTrade);
        scope = 'sigungu6';
        if (pool.length < 5) {
          // 12-11: 상가·업무용이 이 단계에서 가장 많이 빠져요(481건) → 면적 폭을 0.25~4배로 넓혀 한 번 더 봐요.
          // 주용도 묶음(근린·숙박 등)은 그대로 지키고, 아래 30~200% 상식 범위 검사도 그대로 받아요.
          const okWide = (t) => t.area > 0 && t.price && t.area >= area * 0.25 && t.area <= area * 4 && (!grp || !nrgGrp(t.use) || nrgGrp(t.use) === grp);
          pool = m6.flatMap((ym) => trades[`${code}:${ym}`] || []).filter(okWide);
          scope = 'sigungu6w';
          if (pool.length < 5 && grp) {
            // 12-12: 그래도 모자란 상가·업무용(437건)은 같은 시·군·구 상업·업무용 전체(주용도 무관)가 8건 이상일 때만 써요. 30~200% 검사는 그대로.
            const any = m6.flatMap((ym) => trades[`${code}:${ym}`] || []).filter((t) => t.area > 0 && t.price && t.area >= area * 0.25 && t.area <= area * 4);
            if (any.length >= 8) { pool = any; scope = 'sigungu6a'; nAny++; }
          }
          if (pool.length < 5) { no(kind, '6개월 거래 5건 미만'); continue; }
          nWide++;
        }
      }
    }
    const ppm = median(pool.map((t) => t.price / t.area));
    const est = Math.round((ppm * area) / 1e4) * 1e4;
    const ratio = Math.round((it.min / est) * 100);
    // 추정값이 실거래와 너무 동떨어지면(면적 기준·권리관계 차이 등) 비교를 달지 않아요
    if (!est || ratio < 30 || ratio > 200) { no(kind, ratio < 30 ? '최저가가 추정의 30% 미만' : '최저가가 추정의 2배 초과'); continue; }
    it.mkt = { med: est, n: pool.length, ratio, est: 1, ppm: Math.round(ppm), kind, area: Math.round(area * 10) / 10, scope };
    detail[it.id] = pool.sort((a, b) => b.ymd.localeCompare(a.ymd)).slice(0, 6);
  }
  log(`시세 비교: 면적 폭을 넓혀 새로 붙인 물건 ${nWide}건 (그중 주용도 무관 상업·업무용 ${nAny}건 후보)`);
  log('시세 비교 못 붙인 이유:', Object.entries(why).map(([k, o]) => `${(TRADE_KINDS[k] && TRADE_KINDS[k].name) || k} ` + Object.entries(o).map(([r, n]) => `${r} ${n}`).join('·')).join(' / '));
  return detail;
}

// 2026-12-11: 낙찰 결과 보관소(이미 판 물건)에도 '주변 실거래 대비'를 붙이기 위해 이번 빌드의 실거래 자료를 밖에 둡니다.
// 진행 중일 때 시세를 저장해 둔 물건은 그 값을 쓰고, 예전에 끝난 물건은 같은 시·군·구 ㎡당 중간값 × 면적으로 추정해요(화면에 '추정'으로 표기).
let TRADE_CACHE = null, TRADE_MONTHS = [];
const SGG_CODE = new Map(); // '시도|시군구' → 5자리 코드 (진행 중 물건의 지번 코드에서 배워요)
const ARC_POOL = new Map(); // '종류|코드|기간' → 실거래 배열 (보관소 물건 수천 건이 같은 배열을 다시 쓰게)
function poolOf(kind, code, trades, long) {
  const k = `${kind}|${code}|${long ? 6 : 3}`;
  const hit = ARC_POOL.get(k); if (hit) return hit;
  const months = long ? recentMonths(6) : TRADE_MONTHS;
  const arr = months.flatMap((ym) => trades[`${code}:${ym}`] || []);
  ARC_POOL.set(k, arr);
  return arr;
}
function estArcMarket(a) {
  if (!a || !a.r || a.r[4] || !(a.mn > 0)) return null;
  if (!['home', 'shop', 'land', 'etc'].includes(a.c)) return null;
  const area = Number(a.ar) || 0;
  if (area < 5) return null;
  const kind = tradeKind({ cat: a.c, use: a.u || '', t: a.t || '', sub: a.s || '' });
  const trades = TRADE_CACHE && TRADE_CACHE[kind];
  if (!trades) return null;
  const code = SGG_CODE.get(`${SD_SHORT(a.sd)}|${a.sg || ''}`);
  if (!code) return null;
  const grp = kind === 'nrg' ? nrgGrp(a.u) : '';
  const okT = (t, lo, hi) => t.area > 0 && t.price && t.area >= area * lo && t.area <= area * hi && (!grp || !nrgGrp(t.use) || nrgGrp(t.use) === grp);
  let pool = poolOf(kind, code, trades, false).filter((t) => okT(t, 0.4, 2.5));
  if (pool.length < 5) pool = poolOf(kind, code, trades, true).filter((t) => okT(t, 0.25, 4));
  if (pool.length < 5) return null;
  const ppm = median(pool.map((t) => t.price / t.area));
  const est = Math.round((ppm * area) / 1e4) * 1e4;
  if (!est) return null;
  const ratio = Math.round((a.mn / est) * 100);
  if (ratio < 30 || ratio > 200) return null; // 너무 동떨어진 추정값은 붙이지 않아요 (면적 기준·권리관계 차이)
  return [est, pool.length, 1, ratio];
}

// ---------- 관심물건 순위 (온비드에서 일주일간 관심 저장이 많은 물건) ----------
async function fetchRanks() {
  const out = [];
  for (const div of ['부동산', '동산', '자동차']) {
    try {
      const { items } = await callApi(RANK_URL, { pageNo: 1, numOfRows: 20, resultType: 'json', cltrDivNm: div });
      items.forEach((r, i) => {
        const rank = num(r.rnk ?? r.rank ?? r.rnkNo ?? r.cltrRnk) || i + 1;
        if (r.cltrMngNo) out.push({ key: String(r.cltrMngNo), cond: r.pbctCdtnNo, rank, div, raw: r });
      });
      log(`관심순위 ${div}: ${items.length}건`, items[0] ? `필드: ${Object.keys(items[0]).join(',')}` : '');
    } catch (e) { log('관심순위 실패', div, e.message); }
  }
  return out;
}

// ---------- 입찰결과 (최근 낙찰 사례) ----------
function pickPrice(r) {
  // 실제 응답에서 확인한 낙찰가 필드(scfbAmt)를 대소문자 상관없이 먼저 찾아요
  for (const [k, v] of Object.entries(r)) if (k.toLowerCase() === 'scfbamt' && num(v)) return num(v);
  const prefer = ['sbidAmt', 'scsbdAmt', 'scsbidAmt', 'sccsBidAmt', 'sbidPrc', 'scsbdPrc', 'bidAmt', 'sbidBidAmt'];
  for (const k of prefer) if (num(r[k])) return num(r[k]);
  const forced = process.env.ONBID_RESULT_PRICE_FIELD;
  if (forced && num(r[forced])) return num(r[forced]);
  for (const [k, v] of Object.entries(r)) {
    if (/lowst|apsl|frst|rto|rate|ymd|dt$|no$|cd$/i.test(k)) continue;
    if (/(sbid|scsbd|succ|sccs).*(amt|prc)/i.test(k) && num(v)) return num(v);
  }
  return null;
}
function pickBidders(r) {
  // 온비드 입찰결과목록의 유효입찰자수(vldBddrNope). 0명도 유효한 값이라 null로만 걸러요.
  const vld = num(r.vldBddrNope);
  if (vld !== null) return vld;
  for (const [k, v] of Object.entries(r)) if (/(pcpn|prtc|bidr|nmpr|bidPsn|tndr).*(cnt|nft|num)/i.test(k) && num(v) !== null) return num(v);
  return null;
}
// 입찰결과에는 지역 코드가 비어 있어서(lctnSdnm 등 공백) 물건명 앞 주소에서 시도·시군구를 뽑아요.
function regionFromName(name) {
  const parts = String(name || '').trim().split(/\s+/);
  const first = parts[0] || '';
  const shortSido = /^(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)$/.test(first);
  if (!shortSido && !/(시|도)$/.test(first)) return { sd: '', sgg: '' };
  return { sd: SD_SHORT(first), sgg: /(시|군|구)$/.test(parts[1] || '') ? parts[1] : '' };
}
function ymdKst(offsetDays) {
  const d = new Date(Date.now() + 9 * 3600e3 + offsetDays * 864e5);
  return d.toISOString().slice(0, 10).replace(/-/g, '');
}
const SOLD_RAW = new Map();
function isAwaiting(price, bidders, opened, stat) {
  if (price || !(bidders > 0) || !opened || /취소/.test(stat)) return false;
  return new Date(new Date(opened).getTime() + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, '') >= ymdKst(0);
}
let ARC_SOLD = [], ARC_CARS = [], ARC_GOODS = [], ARC_IDSET = new Set(), ARC_ALL = [];
let STATS = { urls: [], rss: [] }; // 공매 낙찰 통계 리포트(/stats)
let RHUB = { urls: [] }; // 낙찰 결과 허브(/results) 주소 목록 — 화면은 functions/results가 그려요
// 결과 보관소 조각 번호 (functions/item/[id].js와 같은 계산)
function arcShard(id) { let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % 64; }
async function fetchResults() {
  const out = [];
  const seenPb = new Set();
  for (const type of RESULT_TYPES) {
    try {
      // 입찰결과목록은 최신순이라 3쪽(3,000건)은 하루치뿐이에요. 화면의 "최근 2주" 기준에 맞게 전 페이지를 읽어요(최대 25쪽).
      for (let page = 1; page <= 25; page++) {
        const { items, total } = await callApi(RESULT_URL, {
          pageNo: page, numOfRows: 1000, resultType: 'json', cltrTypeCd: type, prptDivCd: PROP_CODES,
          opbdDtStart: ymdKst(-14), opbdDtEnd: ymdKst(0)
        });
        if (page === 1 && items[0]) log(`입찰결과 필드: ${Object.keys(items[0]).join(',')}`);
        for (const r of items) {
          // 임대(0002) 결과의 scfbAmt는 매각 낙찰가가 아니라 임대료·보증금이라 낙찰 사례로 쓰지 않아요.
          if (String(r.dspsMthodCd || '') === '0002') continue;
          const price = pickPrice(r);
          const appr = num(r.apslEvlAmt);
          const stat = `${r.pbctStatNm || ''}${r.bidRsltNm || ''}${r.pbctStatCd || ''}`;
          // 관심·예측 물건 결과 알림용: 물건마다 낙찰/유찰을 따로 기억해요 (아래 공고 단위 중복 제거와 상관없이)
          // 개찰 대기(2026-12-31): 입찰자가 있는데 낙찰가가 아직 없고 개찰일이 오늘 이후면 '유찰'이 아니라 결과를 기다리는 물건이에요(새벽 자료에 이렇게 와요).
          if (r.cltrMngNo && r.pbctCdtnNo != null) SOLD_RAW.set(`${r.cltrMngNo}_${r.pbctCdtnNo}`, { p: price || 0, a: appr || 0, b: pickBidders(r) || 0, d: parseKst(r.opbdDt || r.opbdDtm || r.cltrOpbdDt || ''), f: !price || /유찰|취소|0011|0012/.test(stat), w: isAwaiting(price, pickBidders(r), parseKst(r.opbdDt || r.opbdDtm || r.cltrOpbdDt || ''), stat) });
          if (!price || !appr || /유찰|취소|0011|0012/.test(stat)) continue;
          const rate0 = Math.round((price / appr) * 100);
          if (rate0 < 20 || rate0 > 300) continue;
          const pb = String(r.onbidPbancNo || r.pbancNo || '');
          if (pb && seenPb.has(pb)) continue;
          if (pb) seenPb.add(pb);
          // 실제 응답 확인(2026-11-26): 0002 = 자동차·운송장비, 0003 = 동산
          const kind0 = typeCat(type);
          const cat0 = categoryOf({ ...r, onbidCltrNm: r.onbidCltrNm || r.cltrNm }, kind0);
          const reg = regionFromName(r.onbidCltrNm || r.cltrNm);
          out.push({
            id: r.cltrMngNo && r.pbctCdtnNo != null ? `${r.cltrMngNo}_${r.pbctCdtnNo}`.replace(/[^A-Za-z0-9_-]/g, '-') : undefined,
            t: maskNames(friendlyTitle({ ...r, onbidCltrNm: r.onbidCltrNm || r.cltrNm || '' }, cat0, num(r.landSqms), num(r.bldSqms))), sd: SD_SHORT(r.lctnSdnm) || reg.sd, sgg: r.lctnSggnm || reg.sgg,
            cat: cat0, appr, price,
            sub: (cat0 === 'goods' || cat0 === 'car') ? subOf({ ...r, onbidCltrNm: r.onbidCltrNm || r.cltrNm || '' }, cat0) : undefined,
            rate: Math.round((price / appr) * 100), bidders: pickBidders(r), dt: parseKst(r.opbdDt || r.opbdDtm || r.cltrOpbdDt || ''),
            // 퀴즈 힌트용: 용도, 면적, 유찰 횟수, 그 회차 최저 입찰가 (없으면 비워 둬요)
            use: r.cltrUsgSclsCtgrNm || r.cltrUsgMclsCtgrNm || '',
            area: num(r.bldSqms) || num(r.landSqms) || null,
            fails: num(r.usbdNft),
            min: num(r.lowstBidPrc) || num(r.lowstBidPrcIndctCont) || num(r.lwstBidPrc) || num(r.minBidPrc) || null,
            prop: r.prptDivNm || ''
          });
        }
        log(`입찰결과 유형${type} 페이지 ${page}: ${items.length}건 / 전체 ${total}`);
        if (!items.length || page * 1000 >= total) break;
      }
    } catch (e) { log('입찰결과 실패', type, e.message); }
  }
  if (RESULT_URL && !out.length) log('입찰결과에서 낙찰가를 찾지 못했어요. 위 필드 목록을 보고 ONBID_RESULT_PRICE_FIELD 변수를 정해 주세요.');
  else log(`입찰결과 낙찰 사례 ${out.length}건 집계 (최근 2주·매각 기준)`);
  return out;
}
// ---------- 지난 낙찰 결과 거슬러 받기 (입찰결과목록 API, 날짜 범위) ----------
// 매 빌드 몇 번만(BF_PER_BUILD) 하루치씩 과거로 내려가며 '낙찰'된 것만 결과 보관소에 넣어요.
// 하루 호출 상한(BF_PER_DAY)을 따로 세고, 과거 범위가 비어 있으면(API가 지원 안 함) 멈추고 이유를 남겨요.
const BF_PER_BUILD = Number(process.env.BF_PER_BUILD || 34), BF_PER_DAY = Number(process.env.BF_PER_DAY || 400), BF_FLOOR_DAYS = 365, BF_EMPTY_STOP = 10;
const BACKFILL = [];
const nextYmd = (d) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8) + 1)).toISOString().slice(0, 10).replace(/-/g, '');
async function fetchBackfill() {
  const f = path.join(CACHE, 'backfill.json');
  let st = {};
  try { st = JSON.parse(await fs.readFile(f, 'utf8')); } catch { /* 처음 */ }
  const todayK = ymdKst(0);
  if (!st.d || st.v !== 2) Object.assign(st, { v: 2, d: ymdKst(-15), t: 0, p: 1, empty: 0, got: 0, done: false, note: '' }); // v2: 끝 날짜를 다음 날로(하루 범위 정확히)
  if (st.day !== todayK) Object.assign(st, { day: todayK, calls: 0 });
  if (st.done && /사흘 연속/.test(st.note || '')) Object.assign(st, { done: false, note: '', empty: 0 }); // 12-09: 연휴로 잘못 멈춘 것 다시 시작
  const floor = ymdKst(-BF_FLOOR_DAYS);
  let calls = 0, got = 0, dayTotal = st.dayTotal || 0;
  while (!st.done && calls < BF_PER_BUILD && st.calls < BF_PER_DAY) {
    if (st.d < floor) { st.done = true; st.note = `1년 전(${floor})까지 다 받음`; break; }
    const type = RESULT_TYPES[st.t];
    let items = [], total = 0;
    try {
      ({ items, total } = await callApi(RESULT_URL, { pageNo: st.p, numOfRows: 1000, resultType: 'json', cltrTypeCd: type, prptDivCd: PROP_CODES, opbdDtStart: st.d, opbdDtEnd: nextYmd(st.d) }, { tries: 2 }));
    } catch (e) {
      st.err = (st.err || 0) + 1; st.calls++;
      if (st.err >= 8) { st.done = true; st.note = `과거 날짜 조회가 8번 연속 오류: ${String(e.message).slice(0, 80)}`; }
      log('지난 결과 받기 실패(다음 빌드에 이어서)', st.d, type, e.message); break;
    }
    st.err = 0; calls++; st.calls++;
    dayTotal += total || 0;
    const got0 = got;
    for (const r of items) {
      if (String(r.dspsMthodCd || '') === '0002') continue; // 임대 제외
      const price = pickPrice(r), appr = num(r.apslEvlAmt);
      const stat = `${r.pbctStatNm || ''}${r.bidRsltNm || ''}${r.pbctStatCd || ''}`;
      if (!price || !appr || /유찰|취소|0011|0012/.test(stat) || !r.cltrMngNo || r.pbctCdtnNo == null) continue;
      const rate = Math.round(price / appr * 100);
      if (rate < 20 || rate > 300) continue;
      const kind0 = typeCat(type);
      const rr = { ...r, onbidCltrNm: r.onbidCltrNm || r.cltrNm || '' };
      const cat = categoryOf(rr, kind0), reg = regionFromName(rr.onbidCltrNm);
      const dt = parseKst(r.cltrOpbdDt || r.opbdDt || '') || `${st.d.slice(0, 4)}-${st.d.slice(4, 6)}-${st.d.slice(6, 8)}`;
      BACKFILL.push({
        id: `${r.cltrMngNo}_${r.pbctCdtnNo}`.replace(/[^A-Za-z0-9_-]/g, '-'),
        a: { t: String(maskNames(friendlyTitle(rr, cat, num(r.landSqms), num(r.bldSqms)))).slice(0, 40), c: cat, s: (cat === 'goods' || cat === 'car') ? subOf(rr, cat) : undefined,
          sd: SD_SHORT(r.lctnSdnm) || reg.sd || undefined, sg: r.lctnSggnm || reg.sgg || undefined, ap: appr, mn: num(r.lowstBidPrcIndctCont) || undefined,
          u: r.cltrUsgSclsCtgrNm || r.cltrUsgMclsCtgrNm || undefined, ar: num(r.bldSqms) || num(r.landSqms) || undefined, fl: num(r.usbdNft) || undefined,
          r: [price, rate, pickBidders(r) || 0, String(dt).slice(0, 10), 0], bf: 1 }
      });
      got++;
    }
    log(`  지난 결과 ${st.d} 유형${type} ${st.p}쪽: ${items.length}건/전체 ${total} → 낙찰 ${got - got0}건`);
    if (items.length && st.p * 1000 < total) { st.p++; continue; }
    st.p = 1; st.t++;
    if (st.t >= RESULT_TYPES.length) {
      // 하루치를 다 받았어요 → 하루 전으로. 사흘 연속 0건이면 과거 범위를 지원하지 않는 것으로 보고 멈춰요.
      // 12-09: 추석(9/24~26)처럼 연휴엔 며칠씩 0건이라 사흘 기준으로 잘못 멈췄어요 → 열흘 연속 0건일 때만 멈춰요
      st.empty = dayTotal ? 0 : (st.empty || 0) + 1;
      if (st.empty >= BF_EMPTY_STOP) { st.done = true; st.note = `과거 날짜(${st.d} 전후) 조회 결과가 ${BF_EMPTY_STOP}일 연속 0건 — API가 이 범위를 주지 않음`; }
      const d = new Date(`${st.d.slice(0, 4)}-${st.d.slice(4, 6)}-${st.d.slice(6, 8)}T00:00:00Z`);
      st.d = new Date(d.getTime() - 864e5).toISOString().slice(0, 10).replace(/-/g, '');
      st.t = 0; dayTotal = 0;
    }
  }
  st.dayTotal = dayTotal; st.got = (st.got || 0) + got;
  await fs.mkdir(CACHE, { recursive: true });
  await fs.writeFile(f, JSON.stringify(st));
  log(`지난 낙찰 결과 거슬러 받기: 이번 호출 ${calls}회 · 새 낙찰 ${got}건 · 지금 위치 ${st.d} · 오늘 호출 ${st.calls}/${BF_PER_DAY} · 누적 ${st.got}건${st.done ? ` · 멈춤: ${st.note}` : ''}`);
}
// 동산·차량: 같은 종류(명품·금·전자·차량 등) 최근 낙찰가율 분포 (중간값과 가운데 50% 범위)
function goodsRates(results) {
  const g = {};
  const q = (arr, p) => { const a = [...arr].sort((x, y) => x - y); const i = (a.length - 1) * p; const lo = Math.floor(i); return Math.round(a[lo] + (a[Math.ceil(i)] - a[lo]) * (i - lo)); };
  for (const r of results) {
    if (!(r.cat === 'goods' || r.cat === 'car') || r.rate < 20 || r.rate > 300) continue;
    for (const k of [`${r.cat}|${r.sub || ''}`, r.cat]) (g[k] = g[k] || []).push(r.rate);
  }
  const out = {};
  for (const [k, arr] of Object.entries(g)) if (arr.length >= 3) out[k] = { med: q(arr, 0.5), lo: q(arr, 0.25), hi: q(arr, 0.75), n: arr.length };
  return out;
}
function regionRates(results) {
  const g = {};
  for (const r of results) {
    if (!r.sd || r.rate > 300) continue;
    const k = `${r.sd}|${r.cat}`;
    (g[k] = g[k] || []).push(r.rate);
  }
  const out = {};
  for (const [k, arr] of Object.entries(g)) if (arr.length >= 3) out[k] = { med: median(arr), n: arr.length };
  return out;
}

// ---------- 이색 물건: 검색어 · 새 제품 최저가(네이버 쇼핑 API) ----------
// 물건 이름에서 주소·회사명·관리용 단어를 빼고 '브랜드·모델·연식'만 뽑아 검색어를 만들어요
const GENERIC = /^(노트북|컴퓨터|모니터|휴대폰|핸드폰|시계|가방|의류|신발|가구|기계|기계류|설비|공구|사무용품|사무기기|집기|비품|물품|재고|재고품|귀금속|주류|원단|자재|부품|전자제품|가전|가전제품|기타)$/;
function keywordOf(it) {
  let t = it.t;
  const sp = it.spec || {};
  if (it.cat === 'car' && sp.model) {
    const c = carName(sp.maker, sp.model, sp.year, it.use);
    return { kw: [c.model, c.year].filter(Boolean).join(' ').slice(0, 30), model: c.model, year: c.year, generic: c.unknown || c.model.length < 2 };
  }
  if (it.cat === 'car' && /원문 확인|미상|불상/.test(t)) return { kw: '', model: '', year: '', generic: true };
  // 공고에 모델명이 따로 있으면 그게 가장 정확해요
  const mdl = String(sp.model || '').trim();
  if (it.cat === 'goods' && mdl && /[A-Za-z0-9]{3,}/.test(mdl) && !/^(없음|미상|기타)$/.test(mdl)) {
    const code = (mdl.match(/[A-Za-z0-9][A-Za-z0-9\-]{3,}/) || [mdl])[0];
    return { kw: [sp.maker, code].filter(Boolean).join(' ').slice(0, 30), model: [sp.maker, mdl].filter(Boolean).join(' '), code, year: String(sp.year || ''), generic: false, fromSpec: true };
  }
  if (it.cat === 'car') {
    const y = (t.match(/(19|20)\d{2}(?=년식)/) || [])[0] || '';
    const model = t.replace(/(19|20)\d{2}년식/, ' ').replace(/승용|승합|화물|대형차|중형차|소형차|경차|자동차/g, ' ').replace(/\s+/g, ' ').trim();
    return { kw: [model, y].filter(Boolean).join(' ').slice(0, 30), model, year: y, generic: model.length < 2 };
  }
  t = stripCaseNo(t).replace(/^.*?보관(소|서|장)?\s*(보관)?/, ' ')
    .replace(/\(주\)\s*\S+|주식회사\s*\S+|㈜\s*\S+/g, ' ')
    .replace(/\(([^)]*)\)/g, ' $1 ').replace(/\[([^\]]*)\]/g, ' $1 ')
    .replace(/외\s*\d+\s*(점|건|개|종|대)/g, ' ').replace(/[\/:,·]/g, ' ').replace(/(^|\s)-+|-+(\s|$)/g, ' ');
  // 검색에 방해되는 관리용 단어(압수물·몰수품·체납·세관 등), 번호, 수량은 낱말 단위로 빼요
  const STOP = /^(압류|공매|일괄|매각|동산|비품|물품|일체|등|압수물품?|압수|몰수품?|체납|체납처분|세관|유실물|보관품?|각종|기타|중고품?|사용품|수량|품목|물건|상품|제품|외)$/;
  t = t.split(/\s+/).map((w) => w.replace(/^[.)\]]+|[.(\[]+$/g, ''))
    .filter((w) => w && !STOP.test(w) && !/^\d+([.)]|(점|개|식|대|건|종|호|번|EA|ea))?$/.test(w) && !/^제?\d+(호|번)$/.test(w))
    .join(' ').trim();
  const words = t.split(' ').filter(Boolean);
  // 제품번호(모델명)가 있으면 그걸 중심으로 검색해요. 예: SM-S928N, 126610LN, A2338
  const code = words.find((w) => /^[A-Za-z0-9][A-Za-z0-9\-]{3,}$/.test(w) && /\d/.test(w) && /[A-Za-z]/.test(w) && !/^\d+(kg|g|cm|mm|ml|cc)$/i.test(w))
    || words.find((w) => /^\d{5,}[A-Za-z]{0,4}$/.test(w));
  const BRAND = /^(롤렉스|오메가|까르띠에|태그호이어|에르메스|샤넬|루이비통|구찌|프라다|디올|삼성|갤럭시|애플|아이폰|맥북|아이패드|LG|엘지|소니|캐논|니콘|다이슨|발뮤다|Rolex|Omega|Cartier|Hermes|Chanel|Apple|Samsung|Sony|Canon|Nikon|Dyson)$/i;
  const brand = words.find((w) => BRAND.test(w)) || '';
  const generic = !code && (!words.length || words.every((w) => GENERIC.test(w)));
  const kw = code ? [brand, code].filter(Boolean).join(' ') : t;
  return { kw: kw.slice(0, 30), model: t, code: code || '', year: '', generic };
}
async function attachNewPrices(items) {
  const targets = items.filter((it) => it.cat === 'goods' || it.cat === 'car');
  if (!NAVER_ID || !NAVER_SECRET || !targets.length) return;
  const today = kstNow().toISOString().slice(0, 10).replace(/-/g, '');
  const file = path.join(CACHE, `naver-${today}.json`);
  let cache = {};
  try { cache = JSON.parse(await fs.readFile(file, 'utf8')); } catch { /* 새로 받음 */ }
  let calls = 0;
  for (const it of targets) {
    const k = keywordOf(it);
    // 제품번호가 공고에 있는 물건만 새 제품 가격을 찾아요 (금은 무게로 비교 가능해서 예외)
    if (it.cat !== 'goods' || !['gold', 'luxury', 'elec', 'living'].includes(it.sub) || (!k.code && it.sub !== 'gold') || k.generic) continue;
    const kw = k.kw;
    if (!(kw in cache) && calls < 300) {
      calls++;
      try {
        const u = `https://openapi.naver.com/v1/search/shop.json?display=20&sort=sim&query=${encodeURIComponent(kw)}`;
        const res = await fetch(u, { headers: { 'X-Naver-Client-Id': NAVER_ID, 'X-Naver-Client-Secret': NAVER_SECRET }, signal: AbortSignal.timeout(15000) });
        const j = await res.json();
        // productType 1~3: 일반 상품(새 제품). 중고·단종·판매예정은 뺍니다.
        const prices = (j.items || []).filter((x) => [1, 2, 3].includes(Number(x.productType))).map((x) => num(x.lprice)).filter(Boolean);
        cache[kw] = prices.length >= 3 ? median(prices.sort((a, b) => a - b).slice(0, 5)) : null;
        await sleep(120);
      } catch (e) { log('네이버 쇼핑 실패', kw, e.message); }
    }
    if (cache[kw]) it.newp = cache[kw];
  }
  await fs.mkdir(CACHE, { recursive: true });
  await fs.writeFile(file, JSON.stringify(cache));
  log(`네이버 쇼핑 새 제품가: 호출 ${calls}건`);
}

// ---------- 사진: 온비드는 다른 사이트에서 사진을 직접 띄우거나 Cloudflare를 거쳐 받는 걸 막아서,
// 빌드할 때 한 번 받아 사이트에 함께 올려요. 받은 사진은 캐시에 두고 새 물건 사진만 새로 받아요.
// JPEG·PNG 크기 읽기 (로그용)
function imgDims(b) {
  if (b[0] === 0x89 && b[1] === 0x50) return { w: (b[16] << 24) | (b[17] << 16) | (b[18] << 8) | b[19], h: (b[20] << 24) | (b[21] << 16) | (b[22] << 8) | b[23] };
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i < b.length - 9) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1], len = (b[i + 2] << 8) | b[i + 3];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: (b[i + 5] << 8) | b[i + 6], w: (b[i + 7] << 8) | b[i + 8] };
      i += 2 + len;
    }
  }
  return null;
}
function sniffImg(b) {
  if (b[0] === 0xff && b[1] === 0xd8) return 'jpg';
  if (b[0] === 0x89 && b[1] === 0x50) return 'png';
  if (b[0] === 0x47 && b[1] === 0x49) return 'gif';
  if (b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57) return 'webp';
  // BMP·TIFF는 브라우저용이 아니라서 Pillow로 JPG로 바꿔요
  if (b[0] === 0x42 && b[1] === 0x4d) return 'bmp';
  if ((b[0] === 0x49 && b[1] === 0x49 && b[2] === 0x2a) || (b[0] === 0x4d && b[1] === 0x4d && b[3] === 0x2a)) return 'tif';
  return null;
}
// ---------- 큰 사진: 물건상세 API의 사진목록 ----------
// 목록 API의 사진은 작은 썸네일이라, 상세 API에서 원본 사진 주소를 받아 씁니다.
// 응답 구조가 문서마다 달라서, 응답 안의 모든 문자열에서 이미지 주소를 찾아요. 물건당 한 번만 부르고 결과는 캐시해요.
function imageUrlsIn(obj, out = []) {
  if (obj == null) return out;
  if (typeof obj === 'string') {
    const m = obj.match(/https?:\/\/[^\s"'<>]+/g) || [];
    for (const u of m) if (/onbid\.co\.kr|\.(jpe?g|png|gif|webp)(\?|$)/i.test(u) && !/\.(pdf|hwp|docx?|xlsx?|zip)(\?|$)/i.test(u)) out.push(u.replace(/&amp;/g, '&'));
    return out;
  }
  if (Array.isArray(obj)) { for (const v of obj) imageUrlsIn(v, out); return out; }
  if (typeof obj === 'object') for (const v of Object.values(obj)) imageUrlsIn(v, out);
  return out;
}
// 상세 API의 사진목록(potoUrlList)만 써요. 감정평가서 같은 첨부파일 주소가 섞이지 않게 해요.
// 주소 끝의 downloadImageKind=THNL_NM(178×134 썸네일)을 빼면 원본(보통 2400×1800)이 와요.
function photoUrlsIn(json, text) {
  const out = [];
  const walk = (o) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) { o.forEach(walk); return; }
    for (const [k, v] of Object.entries(o)) {
      if (k === 'potoUrlList' && Array.isArray(v)) { for (const p of v) if (p && p.urlAdr) out.push(String(p.urlAdr)); }
      else walk(v);
    }
  };
  if (json) walk(json);
  else for (const m of String(text || '').matchAll(/<potoUrlList>[\s\S]*?<urlAdr>([^<]+)<\/urlAdr>/g)) out.push(m[1]);
  return out.map((u) => u.replace(/&amp;/g, '&').replace(/[?&]downloadImageKind=[A-Z_]+/, '')).filter((u) => /^https?:\/\//.test(u));
}
// 상세 API의 공고 내용 중 이용자에게 도움이 되는 것만 골라 둬요 (온비드 원문 그대로, 길면 잘라요)
function pickDetail(json) {
  const it = json?.response?.body?.items?.item ?? json?.body?.items?.item;
  const x = Array.isArray(it) ? it[0] : it;
  if (!x || typeof x !== 'object') return null;
  const t = (v, n = 1500) => { const s0 = String(v ?? '').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(); return !s0 || /^[-.\s]*$/.test(s0) ? undefined : s0.length > n ? s0.slice(0, n) + '…' : s0; };
  const apsl = (Array.isArray(x.apslEvlClgList) ? x.apslEvlClgList : []).filter((a, i, arr) => a && (a.urlAdr || a.apslEvlOrgNm) && arr.findIndex((b) => b && (b.urlAdr || '') === (a.urlAdr || '') && b.apslEvlOrgNm === a.apslEvlOrgNm && b.apslEvlYmd === a.apslEvlYmd) === i).slice(0, 3)
    .map((a) => ({ org: t(a.apslEvlOrgNm, 60), ymd: t(a.apslEvlYmd, 10), amt: num(a.apslEvlAmt), url: /^https:\/\/www\.onbid\.co\.kr\//.test(a.urlAdr || '') ? a.urlAdr : undefined }));
  const d = {
    note: t(x.pytnMtrsCont), loc: t(x.locVntyPscdCont, 600), use: t(x.utlzPscdCont, 600), etc: t(x.cltrEtcCont, 1200),
    qual: t(x.purrQlfcCont, 600), cond: t(x.icdlCdtnCont, 2500), place: t(x.dlvrPlcNm || x.cstdPlcNm || x.cltrCstdPlcNm, 120),
    rent: t([x.rentMthodNm, x.rentPerdCont].filter((v) => v && v !== '-').join(' · '), 120), apsl: apsl.length ? apsl : undefined
  };
  for (const k of Object.keys(d)) if (d[k] === undefined) delete d[k];
  return Object.keys(d).length ? d : null;
}
async function attachPhotos(list, { max = null, dtlOnly = false } = {}) {
  const dir = path.join(CACHE, 'detail');
  await fs.mkdir(dir, { recursive: true });
  const file = path.join(dir, 'photos.json');
  let cache = {};
  try { cache = JSON.parse(await fs.readFile(file, 'utf8')); } catch { /* 처음 */ }
  const MAX = max ?? Number(process.env.DETAIL_MAX_CALLS || 450); // 한 번 빌드에 부르는 최대 횟수
  const DAY_MAX = Number(process.env.DETAIL_DAY_MAX || 900); // 종류별 하루 최대 (개발계정 하루 1,000건 한도 안에서)
  const today = kstNow().toISOString().slice(0, 10);
  const day = cache.__day && cache.__day.d === today ? cache.__day : { d: today, n: {} };
  delete cache.__day;
  const dead = {};
  let calls = 0, found = 0, firstErr = '';
  // 온비드가 응답 없이 오래 끌면 빌드 전체(30분 제한)가 취소돼요(12-21 실제로 발생). 이 단계는 시간 한도를 두고, 시간 초과가 3번 연달아 나면 이번 빌드에선 그만 불러요.
  const BUDGET = Number(process.env.DETAIL_BUDGET_MS || 240000);
  const t0 = Date.now();
  let slowStreak = 0, outOfTime = false;
  const kindOf = (it) => (it.cat === 'goods' ? 'goods' : it.cat === 'car' ? 'car' : 're');
  // 사진은 한 번 찾으면 계속 쓰고, 공고 내용(유의사항·감정평가서)은 7일마다 다시 받아요.
  // 아직 공고 내용이 없는 물건을 먼저 부르고, 오래된 것은 남은 호출로 새로 받아요.
  const order = [...list].sort((a, b) => (cache[a.id] && cache[a.id].d ? 1 : 0) - (cache[b.id] && cache[b.id].d ? 1 : 0));
  for (const it of order) {
    const c = cache[it.id] && cache[it.id].v >= 2 ? cache[it.id] : null;
    if (c) { if (c.p.length && !dtlOnly) it.photos = c.p; if (c.d) it.dtl = maskDtl(c.d); }
    if (c && c.v === 3 && Date.now() - c.t < 7 * 864e5) continue;
    const k = kindOf(it);
    if (dead[k] || calls >= MAX || !DTL_URL[k] || (day.n[k] || 0) >= DAY_MAX) continue;
    if (outOfTime || Date.now() - t0 > BUDGET) { outOfTime = true; continue; }
    const [mng, cdtn] = it.id.split('_');
    try {
      calls++; day.n[k] = (day.n[k] || 0) + 1;
      const { json, text } = await callApi(DTL_URL[k], { cltrMngNo: it.key || mng, pbctCdtnNo: cdtn, resultType: 'json', pageNo: 1, numOfRows: 10 }, { tries: 1, raw: true });
      const urls = [...new Set(photoUrlsIn(json, text))].slice(0, k === 're' ? 3 : 4);
      const d = pickDetail(json);
      cache[it.id] = { v: 3, t: Date.now(), p: urls, d };
      if (urls.length && !dtlOnly) { it.photos = urls; found++; }
      if (d) it.dtl = maskDtl(d);
      slowStreak = 0;
    } catch (e) {
      if (!firstErr) firstErr = `${k}: ${e.message}`;
      if (/TimeoutError|aborted|timeout/i.test(`${e.name} ${e.message}`) && ++slowStreak >= 3) outOfTime = true;
      if (/API 오류 4\d\d|SERVICE_KEY|SERVICE ACCESS|등록되지 않은|not found|\s(20|22|30|31|32|33)\s/i.test(e.message)) dead[k] = true;
    }
    await sleep(60);
  }
  // 60일 지난 기록은 정리
  for (const [id, c] of Object.entries(cache)) if (Date.now() - c.t > 60 * 864e5) delete cache[id];
  cache.__day = day;
  await fs.writeFile(file, JSON.stringify(cache));
  log(`${dtlOnly ? '목록 밖 공고 내용' : '큰 사진'}: 상세 조회 ${calls}건, 공고 내용 있음 ${list.filter((x) => x.dtl).length}/${list.length}건, 사진 찾음 ${found}건${outOfTime ? ', 시간 한도로 남은 조회는 다음 빌드로' : ''}${Object.keys(dead).length ? `, 사용 안 됨: ${Object.keys(dead).join(',')}` : ''}${firstErr ? ` (첫 오류: ${firstErr.slice(0, 160)})` : ''}`);
  if (Object.keys(dead).length) log('  → 공공데이터포털에서 "차세대 온비드 부동산/동산/차량 물건상세 조회서비스"를 활용신청하고, 주소가 다르면 ONBID_RLST_DTL_URL 등 변수로 알려 주세요.');
}

// 12-18 사진을 WebP로: 캐시에 같은 이름 .webp를 만들어 두고(한 번만), 배포에는 WebP를 올려요. 공유 카드(og.py)는 원래 jpg를 그대로 써요.
const WEBP_MAX = Number(process.env.WEBP_MAX_NEW || 6000);
let webpDone = 0;
async function makeWebp(files) {
  const dir = path.join(CACHE, 'thumbs');
  try { execFileSync('python3', ['-c', 'from PIL import Image, features; assert features.check("webp")'], { stdio: 'ignore' }); } catch { return; }
  const todo = [...new Set(files.filter((f) => f && /\.(jpe?g|png)$/i.test(f)))]
    .filter((f) => { const w = f.replace(/\.[^.]+$/, '.webp'); return !fssync.existsSync(path.join(dir, w)) && !fssync.existsSync(path.join(dir, w + '.skip')); })
    .slice(0, Math.max(0, WEBP_MAX - webpDone));
  for (let i = 0; i < todo.length; i += 300) {
    try { execFileSync('python3', [path.join(ROOT, 'scripts', 'webp.py'), dir, ...todo.slice(i, i + 300)], { stdio: 'inherit' }); } catch (e) { log('WebP 만들기 실패', e.message); break; }
  }
  webpDone += todo.length;
}
function webpOf(f) {
  if (!f || !/\.(jpe?g|png)$/i.test(f)) return f;
  const w = f.replace(/\.[^.]+$/, '.webp');
  return fssync.existsSync(path.join(CACHE, 'thumbs', w)) ? w : f;
}

async function downloadThumbs(list, { clean = true } = {}) {
  const dir = path.join(CACHE, 'thumbs');
  await fs.mkdir(dir, { recursive: true });
  const { createHash } = await import('node:crypto');
  const have = new Set(await fs.readdir(dir).catch(() => []));
  const MAX_NEW = Number(process.env.THUMB_MAX_NEW || 900);
  let canResize = false;
  try { execFileSync('python3', ['-c', 'import PIL'], { stdio: 'ignore' }); canResize = true; } catch { log('Pillow가 없어 큰 사진을 줄이지 못해요. 큰 사진은 건너뛰어요.'); }
  const jobs = [];
  // 큰 사진이 있으면 그걸 대표 사진으로, 나머지는 상세 화면 갤러리용(최대 4장)
  const expanded = [];
  for (const it of list) {
    if (it.photos && it.photos.length) {
      it.src = it.photos[0];
      for (const u of it.photos.slice(1, 4)) expanded.push({ src: u, _owner: it });
    }
    expanded.push(it);
  }
  for (const it of expanded) {
    if (!it.src) continue;
    const h = createHash('sha1').update(it.src).digest('hex').slice(0, 16);
    if (have.has(`${h}_s.jpg`) && have.has(`${h}.jpg`)) { setFile(it, `${h}.jpg`, `${h}_s.jpg`); continue; }
    const hit = [...['jpg', 'png', 'gif', 'webp']].map((e) => `${h}.${e}`).find((f) => have.has(f));
    if (hit) { setFile(it, hit); continue; }
    // 실패 기록은 7일이 지나면 다시 시도해요
    if (have.has(`${h}.none`)) {
      const st = await fs.stat(path.join(dir, `${h}.none`)).catch(() => null);
      if (st && Date.now() - st.mtimeMs < 7 * 864e5) continue;
    }
    jobs.push([it, h]);
  }
  let ok = 0, fail = 0, firstFail = '', sizeNote = '';
  const bigJobs = []; // 줄일 원본 [it, h]
  // 큰 사진은 목록 카드용 작은 사진(_s)과 상세 화면용 큰 사진을 따로 써요
  function setFile(x, f, small) {
    if (x._owner) (x._owner._gallery = x._owner._gallery || []).push(f);
    else { x._thumbFile = small || f; x._bigFile = small ? f : undefined; }
  }
  let i = 0;
  async function worker() {
    while (i < Math.min(jobs.length, MAX_NEW)) {
      const [it, h] = jobs[i++];
      try {
        const res = await fetch(it.src, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36', Accept: 'image/*,*/*' }, signal: AbortSignal.timeout(15000) });
        const buf = new Uint8Array(await res.arrayBuffer());
        const ext = res.ok && buf.length > 200 ? sniffImg(buf) : null;
        if (!ext || buf.length > 15_000_000) {
          fail++;
          if (!firstFail) firstFail = `상태 ${res.status}, 형식 ${res.headers.get('content-type')}, ${buf.length}바이트`;
          if (res.ok) await fs.writeFile(path.join(dir, `${h}.none`), '');
          continue;
        }
        const d = imgDims(buf);
        if (!sizeNote && d) sizeNote = `${d.w}×${d.h}`;
        ok++;
        if (canResize && (!d || d.w > 600 || d.h > 600 || ext === 'bmp' || ext === 'tif')) { await fs.writeFile(path.join(dir, `${h}.src`), buf); bigJobs.push([it, h]); continue; }
        if (buf.length > 2_000_000 || ext === 'bmp' || ext === 'tif') { fail++; ok--; continue; }
        await fs.writeFile(path.join(dir, `${h}.${ext}`), buf);
        setFile(it, `${h}.${ext}`);
      } catch (e) { fail++; if (!firstFail) firstFail = e.message; }
    }
  }
  await Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);
  // 큰 원본은 Pillow로 줄여요 (상세용 긴 변 1080px, 목록용 480px)
  for (let b = 0; b < bigJobs.length; b += 200) {
    const part = bigJobs.slice(b, b + 200);
    try { execFileSync('python3', [path.join(ROOT, 'scripts', 'resize.py'), dir, ...part.map(([, h]) => h)], { stdio: 'inherit' }); } catch (e) { log('사진 줄이기 실패', e.message); }
    for (const [it, h] of part) {
      if (fssync.existsSync(path.join(dir, `${h}.jpg`)) && fssync.existsSync(path.join(dir, `${h}_s.jpg`))) setFile(it, `${h}.jpg`, `${h}_s.jpg`);
      else fail++;
    }
  }
  log(`사진: 새로 받음 ${ok}장${sizeNote ? ` (예: ${sizeNote})` : ''}, 실패 ${fail}장, 남은 대기 ${Math.max(0, jobs.length - MAX_NEW)}장${firstFail ? ` (첫 실패: ${firstFail})` : ''}`);
  if (!clean) return;
  // 60일 넘게 안 쓰인 사진 캐시는 정리
  const used = new Set(list.flatMap((it) => [it._thumbFile, it._bigFile, ...(it._gallery || [])]).filter(Boolean).flatMap((f) => [f, f.replace(/\.(jpe?g|png)$/i, '.webp'), f.replace(/\.(jpe?g|png)$/i, '.webp.skip')]));
  for (const f of await fs.readdir(dir)) {
    if (used.has(f)) continue;
    const st = await fs.stat(path.join(dir, f));
    if (Date.now() - st.mtimeMs > 60 * 864e5) await fs.rm(path.join(dir, f), { force: true });
  }
}

// ---------- HTML ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function won(v) {
  if (v > 0 && v < 10000) return `${Math.round(v).toLocaleString('ko-KR')}원`;
  if (v === null || v === undefined) return '비공개';
  const man = Math.round(v / 10000);
  if (man >= 10000) {
    const eok = Math.floor(man / 10000);
    const rest = man % 10000;
    return `${eok}억${rest ? ' ' + rest.toLocaleString('ko-KR') + '만' : ''}원`;
  }
  return `${man.toLocaleString('ko-KR')}만원`;
}
const CAT_NAME = { home: '아파트·주택', shop: '상가·업무', land: '토지', etc: '기타 부동산', goods: '동산', car: '차량' };
const KIND_NAME = { apt: '아파트', rh: '연립·다세대', sh: '단독·다가구', offi: '오피스텔', nrg: '상업·업무용', land: '토지' };
const SUB_NAME = { right: '주식·채권·권리', gold: '금·귀금속', luxury: '명품·시계', elec: '전자기기', machine: '기계·장비', living: '생활·가구', stock: '재고·원자재', goods_etc: '기타 동산', car: '자동차', bike: '오토바이', heavy: '중장비·선박' };
const catName = (it) => SUB_NAME[it.sub] || CAT_NAME[it.cat];
const kdate = (iso) => {
  if (!iso) return '-';
  const d = new Date(new Date(iso).getTime() + 9 * 3600e3);
  return `${d.getUTCMonth() + 1}.${d.getUTCDate()} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
};

// '왜 공매에 나왔을까' — 재산 종류별 일반적인 설명 (개별 사연을 지어내지 않아요)
const WHY = [
  [/압류/, '세금을 못 낸 재산', '국세나 지방세를 내지 않아 세무서·지자체가 압류한 재산이에요. 밀린 세금을 받으려고 한국자산관리공사(캠코)가 대신 팔아요.'],
  [/국유/, '나라가 갖고 있던 재산', '정부가 갖고 있지만 쓰지 않는 재산을 파는 거예요. 국가 재산이라 권리관계가 비교적 단순한 편이에요.'],
  [/공유/, '지자체가 갖고 있던 재산', '시·군·구 같은 지방자치단체가 쓰지 않는 재산을 파는 거예요.'],
  [/수탁/, '다른 기관이 판매를 맡긴 재산', '금융회사나 공공기관이 캠코에 판매를 맡긴 재산이에요. 맡긴 기관의 조건이 공고문에 따로 있을 수 있어요.'],
  [/금융|담보/, '대출 담보였던 재산', '대출을 갚지 못해 금융회사가 담보로 잡았던 재산을 파는 거예요.'],
  [/파산/, '파산한 회사·사람의 재산', '파산 절차에서 빚을 나눠 갚으려고 파는 재산이에요.'],
  [/유입|공공개발/, '공공기관이 정리하는 재산', '공공기관이 사들였거나 넘겨받은 재산을 다시 파는 거예요.'],
  [/기타|일반/, '공공기관이 파는 재산', '공공기관이 온비드를 통해 직접 파는 재산이에요. 기관마다 조건이 달라 공고문을 꼭 봐야 해요.']
];
// 건축물대장 정보 카드 (주용도·구조·사용승인일·면적·층수) — 공매 공고에는 없는 내용이라 별도로 보여줘요
function bldAge(it) {
  const a = it && it.bl && it.bl.a;
  if (!a || a.length !== 8) return null;
  const d = kstNow();
  let age = d.getUTCFullYear() - Number(a.slice(0, 4));
  if (d.getUTCMonth() + 1 < Number(a.slice(4, 6))) age--;
  return age >= 0 && age < 200 ? age : null;
}
function bldCard(it) {
  if (!it.bl) return '';
  const b = it.bl;
  const age = bldAge(it);
  const rows = [
    ['주용도', b.p],
    ['구조', b.s],
    ['사용승인일', b.a ? `${b.a.slice(0, 4)}.${b.a.slice(4, 6)}.${b.a.slice(6, 8)}${age != null ? ` (${age}년 전)` : ''}` : ''],
    ['연면적(건물 전체)', b.ta ? `${b.ta.toLocaleString('ko-KR')}㎡ (약 ${Math.round(b.ta / 3.3058)}평)` : ''],
    ['건축면적', b.aa ? `${b.aa.toLocaleString('ko-KR')}㎡` : ''],
    ['대지면적', b.pa ? `${b.pa.toLocaleString('ko-KR')}㎡` : ''],
    ['층수', [b.gf ? `지상 ${b.gf}층` : '', b.uf ? `지하 ${b.uf}층` : ''].filter(Boolean).join(' · ')],
    ['건폐율·용적률', [b.bc != null ? `건폐율 ${b.bc}%` : '', b.vr != null ? `용적률 ${b.vr}%` : ''].filter(Boolean).join(' · ')],
    ['세대·호수', [b.hh ? `${b.hh.toLocaleString('ko-KR')}세대` : '', b.ho ? `${b.ho.toLocaleString('ko-KR')}호` : ''].filter(Boolean).join(' · ')],
    ['건물명', [b.bn, b.dn].map((x) => String(x || '').trim()).filter(Boolean).join(' ')]
  ].filter((r) => String(r[1] || '').trim());
  if (!rows.length) return '';
  return `<section class="card-block" id="bldSec">
<h2>건축물대장 정보</h2>
<p class="muted small">국토교통부 건축물대장(${b.recap ? '총괄표제부' : '표제부'})</p>
<table class="trades bld-tbl"><tbody>${rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(String(v))}</td></tr>`).join('')}</tbody></table>
<p class="note">건물 전체 기준이에요. 호실별 내용은 <a href="https://www.gov.kr" target="_blank" rel="noopener">정부24</a>에서 건축물대장을 발급받아 확인하세요.</p>
</section>`;
}

function whyCard(it) {
  const hit = WHY.find(([re]) => re.test(it.prop || ''));
  if (!hit) return '';
  return `<div class="why"><span class="why-label">왜 공매에 나왔을까?</span><b>${esc(hit[1])}</b><p>${esc(hit[2])}</p></div>`;
}

// 동산·차량 이름 앞에 붙은 보관 장소 주소만 뽑아요 (예: '경기도 화성시 남양읍 남양리 1077')
function placeOf(it) {
  if (!['goods', 'car'].includes(it.cat)) return '';
  const m = String(it.addr || '').match(/^((서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충청|충북|충남|전라|전북|전남|경상|경북|경남|제주)\S*(\s+\S+?(시|군|구|읍|면|동|리|가|로|길))+\s+(산\s*)?\d+(-\d+)?)/);
  return m ? m[1] : '';
}

// 물건마다 달라지는 해설 3줄: 값, 다음 회차·시세, 같은 종류 낙찰 수준·주의점 (사실만, 단정하지 않게)
let RES_BENCH = new Map(), RES_LIST = new Map();
// 12-08: 결과 보관소(거슬러 받은 지난 낙찰 포함)로 최근 3개월 낙찰가율을 모아 두면 그걸 먼저 써요(표본이 커져 범위가 덜 흔들려요)
let ARC_RATES = null, ARC_MIN = null, BENCH_LABEL = '최근 2주';
function setArcBench(arc, days = 90) {
  const m = new Map(); const from = new Date(Date.now() + 9 * 3600e3 - days * 864e5).toISOString().slice(0, 10);
  const add = (k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
  for (const a of Object.values(arc)) {
    const r = a.r; if (!r || r[4] || !(r[1] >= 20 && r[1] <= 300) || !a.c || String(r[3] || '') < from) continue;
    if (a.c === 'goods' || a.c === 'car') { add(`g:${a.s || a.c}`, r[1]); continue; }
    add(`re:${a.c}:${SD_SHORT(a.sd)}`, r[1]); add(`re:${a.c}`, r[1]);
  }
  ARC_RATES = m;
  // 12-10: 낙찰가를 '그 회차 최저가'로 나눈 비율도 모아요. 유찰 횟수에 따라 감정가 대비 값은 크게 흔들리지만(가운데 절반 폭 16~54%p),
  // 최저가 대비 값은 좁게 모여요(대부분 5~16%p) → 보통 낙찰 띠를 더 많은 물건에, 더 좁고 정확하게 그릴 수 있어요
  const from6 = new Date(Date.now() + 9 * 3600e3 - 180 * 864e5).toISOString().slice(0, 10);
  const mm = new Map(); const addm = (k, v) => { if (!mm.has(k)) mm.set(k, []); mm.get(k).push(v); };
  for (const a of Object.values(arc)) {
    const r = a.r; if (!r || r[4] || !(r[0] > 0) || !(a.mn > 0) || !a.c || String(r[3] || '') < from6) continue;
    const v = Math.round(r[0] / a.mn * 100); if (!(v >= 100 && v <= 400)) continue;
    // 12-12: 같은 시·도 3개월 자료가 5건 미만이면(띠 뺌 704건의 원인) 같은 시·도 6개월 자료로 한 번 더 봐요(전국 기준에는 기대지 않음)
    if (!(a.c === 'goods' || a.c === 'car')) addm(`re6:${a.c}:${SD_SHORT(a.sd)}`, v);
    if (String(r[3] || '') < from) continue;
    if (a.c === 'goods' || a.c === 'car') { addm(`g:${a.s || a.c}`, v); continue; }
    addm(`re:${a.c}:${SD_SHORT(a.sd)}`, v); addm(`re:${a.c}`, v);
  }
  ARC_MIN = mm;
  return [...m.values()].reduce((s, v) => s + v.length, 0) / 2;
}
function setResBench(results) {
  RES_BENCH = new Map(); RES_LIST = new Map();
  const add = (k, r) => { if (!RES_BENCH.has(k)) { RES_BENCH.set(k, []); RES_LIST.set(k, []); } RES_BENCH.get(k).push(r.rate); RES_LIST.get(k).push(r); };
  if (ARC_RATES && ARC_RATES.size) { for (const r of results || []) { if (!r.rate || !r.cat) continue; const k = (r.cat === 'goods' || r.cat === 'car') ? `g:${r.sub || r.cat}` : `re:${r.cat}:${SD_SHORT(r.sd)}`; if (!RES_LIST.has(k)) RES_LIST.set(k, []); RES_LIST.get(k).push(r); if (!(r.cat === 'goods' || r.cat === 'car')) { if (!RES_LIST.has(`re:${r.cat}`)) RES_LIST.set(`re:${r.cat}`, []); RES_LIST.get(`re:${r.cat}`).push(r); } }
    RES_BENCH = ARC_RATES; BENCH_LABEL = '최근 3개월'; return; }
  for (const r of results || []) {
    if (!r.rate || !r.cat) continue;
    if (r.cat === 'goods' || r.cat === 'car') { add(`g:${r.sub || r.cat}`, r); continue; }
    add(`re:${r.cat}:${SD_SHORT(r.sd)}`, r); add(`re:${r.cat}`, r);
  }
}
function benchOf(it) {
  const keys = (it.cat === 'goods' || it.cat === 'car') ? [`g:${it.sub || it.cat}`] : [`re:${it.cat}:${SD_SHORT(it.sd)}`, `re:${it.cat}`];
  for (const k of keys) { const a = RES_BENCH.get(k); if (a && a.length >= 5) { const x = [...a].sort((p, q) => p - q); return { n: x.length, med: x[x.length >> 1], q1: x[Math.floor((x.length - 1) * 0.25)], q3: x[Math.ceil((x.length - 1) * 0.75)], local: k.split(':').length === 3 }; } }
  return null;
}
// 최저가 대비 낙찰 비율(%)의 가운데 절반 — 같은 종류(부동산은 같은 시·도 먼저)
function minBenchOf(it) {
  if (!ARC_MIN || !ARC_MIN.size) return null;
  const keys = (it.cat === 'goods' || it.cat === 'car') ? [`g:${it.sub || it.cat}`] : [`re:${it.cat}:${SD_SHORT(it.sd)}`, `re6:${it.cat}:${SD_SHORT(it.sd)}`, `re:${it.cat}`];
  for (const k of keys) { const a = ARC_MIN.get(k); if (a && a.length >= 5) { const x = [...a].sort((p, q) => p - q); return { n: x.length, med: x[x.length >> 1], q1: x[Math.floor((x.length - 1) * 0.25)], q3: x[Math.ceil((x.length - 1) * 0.75)], local: k.split(':').length === 3, base: 'min', ...(k.startsWith('re6:') ? { lbl: '최근 6개월' } : {}) }; } }
  return null;
}
// 보통 낙찰 띠를 그려도 되는지: 근거 5건↑, 가운데 절반 폭 30%p 이하, 부동산은 같은 시·도 자료만(전국 기준에 기대지 않음)
// 12-10: 최저가 대비 기준을 먼저 보고(더 좁고 정확), 그 자료가 없을 때만 감정가 대비 기준을 써요
const BAND_MAX_W = 30;
function bandOf(it) {
  const m = bandCheck(it, minBenchOf(it));
  // 12-10: 최저가 대비 값은 '팔린 물건' 기준이라, 주변 시세가 띠보다 훨씬 낮은 물건에는 맞지 않아요 → 띠 빼고 시세만(유찰 3회↑는 띠를 두되 '팔린다면'으로 알려요)
  if (m.b && it.mkt && it.mkt.med > 0 && it.mkt.med < (it.min * m.b.q1 / 100) * 0.7) return { b: null, why: 'mkt' };
  if (m.b) return m;
  const a = bandCheck(it, benchOf(it));
  return a.b ? a : (m.why !== 'none' ? m : a);
}
function bandCheck(it, b0) {
  if (!b0 || !(b0.n >= 5) || !b0.q1 || !b0.q3) return { b: null, why: 'none' };
  if (it.cat !== 'goods' && it.cat !== 'car' && (!b0.local || !SD_SHORT(it.sd))) return { b: null, why: 'national' }; // 시·도 모르는 물건끼리 묶인 값도 전국 취급
  if (b0.q3 - b0.q1 > BAND_MAX_W) return { b: null, why: 'wide' };
  return { b: b0, why: 'ok' };
}
// 12-10: 검색 결과 설명문에도 '보통 낙찰 수준' 한 줄(물건마다 다른 사실 → 설명 중복·빈약 완화, 참고용)
function descBand(it) {
  try { if (!it.appr || !it.min || isTrap(it)) return ''; const b = bandOf(it).b; if (!b) return '';
    return ` ${b.lbl || BENCH_LABEL} 같은 ${b.local ? '지역 ' : ''}종류 팔린 ${b.n}건은 보통 ${b.base === 'min' ? '최저가' : '감정가'}의 ${b.q1}~${b.q3}%에 낙찰(참고용).`; } catch { return ''; }
}
// 입찰가 참고 범위: 같은 종류(부동산은 같은 시도 먼저) 최근 낙찰가율의 가운데 절반(25~75%) 구간
function bidRange(it) {
  // 12-08: 가격 막대 — '지금 최저가 · 보통 낙찰되는 가격대 · 주변 시세 · 감정가'를 한 줄에 찍어 한눈에 보여 줘요 (참고용, 단정 안 함)
  if (!it.appr || !it.min || isTrap(it)) return '';
  const b = bandOf(it).b; // 12-09: 범위가 넓거나(30%p 초과) 같은 시·도 자료가 모자라면 띠를 빼고 시세만 보여 줘요
  const mk = it.mkt && it.mkt.med > 0 ? it.mkt : null;
  if (!b && !mk) return '';
  const what = SUB_NAME[it.sub] || CAT_NAME[it.cat] || '물건';
  const area = b && b.local && it.sd ? `${sdName(it.sd)} ` : '';
  const r10k = (v) => Math.round(v / 1e4) * 1e4;
  const baseV = b && b.base === 'min' ? it.min : it.appr, baseN = b && b.base === 'min' ? '최저가' : '감정가';
  const lo = b ? r10k((baseV * b.q1) / 100) : 0, hi = b ? r10k((baseV * b.q3) / 100) : 0;
  const vals = [it.min, it.appr, lo, hi, mk ? mk.med : 0].filter((v) => v > 0);
  const vmin = Math.min(...vals) * 0.9, vmax = Math.max(...vals) * 1.06;
  const pos = (v) => Math.max(1, Math.min(99, ((v - vmin) / (vmax - vmin)) * 100)).toFixed(1);
  // 한 줄 결론(사실만): 최저가가 보통 낙찰 범위·주변 시세와 비교해 어디쯤인지
  let head;
  if (b && b.base === 'min' && (it.fails || 0) >= 3) head = `${it.fails}번 안 팔린 물건이에요. 팔린다면 보통 이 가격대예요`;
  else if (b) head = it.min > hi ? `지금 최저가가 보통 낙찰되는 값보다 높아요` : it.min >= lo ? `지금 최저가가 보통 낙찰 범위 안이에요` : `보통은 최저가보다 높게 낙찰돼요`;
  else head = `주변 시세의 ${mk.ratio}%에서 시작해요`;
  const big = b ? (hi > it.min ? `${won(Math.max(lo, it.min))} ~ ${won(hi)}` : won(hi)) : won(mk.med);
  const bigLabel = b ? '보통 낙찰되는 가격대' : (mk.est ? '주변 시세(추정)' : '같은 단지 실거래 중간값');
  const leg = [];
  leg.push(`<li><i class="pg-k pg-min"></i><span>지금 최저가</span><b>${won(it.min)}</b></li>`);
  if (b) leg.push(`<li><i class="pg-k pg-band"></i><span>보통 낙찰<small>${esc(b.lbl || BENCH_LABEL)} ${esc(area + what)} 팔린 ${b.n}건 기준${b.n < 10 ? ' · 자료가 적어 오차가 클 수 있어요' : ''}</small></span><b>${baseN}의 ${b.q1}~${b.q3}%</b></li>`);
  if (mk) leg.push(`<li><i class="pg-k pg-mkt"></i><span>${mk.est ? '주변 시세(추정)' : '같은 단지 실거래'}<small>${mk.est ? `${String(mk.scope || '').startsWith('sigungu') ? '같은 시·군·구' : '같은 동'} 최근 실거래 ${mk.n}건 기준` : `비슷한 면적 ${mk.n}건 중간값`}</small></span><b>${won(mk.med)}</b></li>`);
  leg.push(`<li><i class="pg-k pg-appr"></i><span>감정가</span><b>${won(it.appr)}</b></li>`);
  return `<div class="bidrange pg"><b class="rounds-h">얼마 쓰면 낙찰될까</b>
<p class="pg-head">${esc(head)}</p><div class="pg-big"><small>${esc(bigLabel)}</small><strong>${big}</strong></div>
<div class="pg-bar" role="img" aria-label="최저가 ${won(it.min)}${b ? `, 보통 낙찰 ${won(lo)}~${won(hi)}` : ''}${mk ? `, 주변 시세 ${won(mk.med)}` : ''}, 감정가 ${won(it.appr)}"><span class="pg-track"></span>${b ? `<span class="pg-bandbar" style="left:${pos(lo)}%;width:${(pos(hi) - pos(lo)).toFixed(1)}%"></span>` : ''}${mk ? `<span class="pg-tick pg-mkt" style="left:${pos(mk.med)}%"></span>` : ''}<span class="pg-tick pg-appr" style="left:${pos(it.appr)}%"></span><span class="pg-dot" style="left:${pos(it.min)}%"></span></div>
<div class="pg-scale"><span>싸다</span><span>비싸다</span></div>
<ul class="pg-leg">${leg.join('')}</ul>
<small>권리 관계·점유·물건 상태는 반영되지 않은 참고용이에요. 실제 입찰가는 직접 확인하고 정하세요.</small></div>`;
}
// 비슷한 물건 최근 낙찰 (크림 '체결 거래'처럼): 같은 종류(부동산은 같은 시도 먼저) 최근 5건
function recentDeals(it) {
  const keys = (it.cat === 'goods' || it.cat === 'car') ? [`g:${it.sub || it.cat}`] : [`re:${it.cat}:${SD_SHORT(it.sd)}`, `re:${it.cat}`];
  let k = keys.find((x) => (RES_LIST.get(x) || []).length >= 3); if (!k) return '';
  const list = [...RES_LIST.get(k)].filter((r) => r.price > 0).sort((a, b) => String(b.dt || '').localeCompare(String(a.dt || ''))).slice(0, 5);
  if (list.length < 3) return '';
  const what = SUB_NAME[it.sub] || CAT_NAME[it.cat] || '물건';
  const area = k.split(':').length === 3 && it.sd ? `${sdName(it.sd)} ` : '';
  const d = (t) => { if (!t) return '-'; const x = new Date(new Date(t).getTime() + 9 * 3600e3); return `${String(x.getUTCFullYear()).slice(2)}.${String(x.getUTCMonth() + 1).padStart(2, '0')}.${String(x.getUTCDate()).padStart(2, '0')}`; };
  const short = (t) => { const v = String(t || '').replace(/\s*\(.*$/, ''); return v.length > 18 ? v.slice(0, 17) + '…' : v; };
  return `<div class="deals"><b class="rounds-h">최근 낙찰 · ${esc(area + what)}</b><table class="trades deals-t"><thead><tr><th>날짜</th><th>물건</th><th class="r">낙찰가</th></tr></thead><tbody>${list.map((r) => `<tr><td>${d(r.dt)}</td><td>${r.id && ARC_IDSET.has(r.id) ? `<a href="/item/${esc(r.id)}">${esc(short(r.t))}</a>` : esc(short(r.t))}${r.bidders ? `<small>${r.bidders}명 입찰</small>` : ''}</td><td class="r"><b>${won(r.price)}</b>${r.rate ? `<small class="${r.rate > 100 ? 'up' : ''}">감정가의 ${r.rate}%</small>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
}
// 회차별 최저가 선 그래프 (크림 시세 그래프처럼): 감정가 → 지금 → 유찰 시. 지난 값은 실선, 앞으로는 점선
function roundsChart(it) {
  const pts = [];
  if (it.appr) pts.push({ v: it.appr, k: 'past' });
  pts.push({ v: it.min, k: 'now' });
  (it.next || []).slice(0, 2).forEach((n) => pts.push({ v: n.min, k: 'next' }));
  if (pts.length < 2 || pts.some((p) => !(p.v > 0))) return '';
  const W = 320, H = 96, top = 14, bot = 14;
  const vs = pts.map((p) => p.v), hi = Math.max(...vs), lo = Math.min(...vs), span = hi - lo || hi * 0.1;
  const x = (i) => ((i + 0.5) * W) / pts.length; // 아래 회차 칸 가운데에 점이 오게
  const y = (v) => top + ((hi - v) / span) * (H - top - bot);
  const ni = pts.findIndex((p) => p.k === 'now');
  const seg = (a, b) => pts.slice(a, b + 1).map((p, j) => `${x(a + j).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  return `<svg class="rd-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="회차별 최저가 변화 그래프">`
    + `<line x1="0" x2="${W}" y1="${H - bot}" y2="${H - bot}" stroke="#E6E6E6"/>`
    + (ni > 0 ? `<polyline points="${seg(0, ni)}" fill="none" stroke="#111" stroke-width="2" stroke-linejoin="round"/>` : '')
    + (ni < pts.length - 1 ? `<polyline points="${seg(ni, pts.length - 1)}" fill="none" stroke="#999" stroke-width="2" stroke-dasharray="4 4"/>` : '')
    + pts.map((p, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="${p.k === 'now' ? 5 : 3.5}" fill="${p.k === 'now' ? '#E5484D' : p.k === 'past' ? '#111' : '#fff'}" stroke="${p.k === 'next' ? '#999' : 'none'}" stroke-width="2"/>`).join('')
    + `</svg>`;
}
// 최저가와 감정가 비교: 0.5% 안쪽 차이(반올림·몇백 원)는 '같음'으로 봐요
function apprCmp(it) { if (!it.appr || !it.min) return null; const d = it.min - it.appr; return Math.abs(d) <= it.appr * 0.005 ? 0 : d < 0 ? -1 : 1; }
function insightLines(it) {
  const L = [];
  const what = SUB_NAME[it.sub] || CAT_NAME[it.cat] || '물건';
  if (it.appr && it.min) {
    const ac = apprCmp(it);
    if (ac < 0) L.push(`감정가 ${won(it.appr)}짜리가 ${won(it.min)}(감정가의 ${it.rate}%)부터 시작해요${it.fails ? `. 지금까지 ${it.fails}번 팔리지 않아 값이 내려왔어요` : ''}.`);
    else if (ac === 0) L.push(`감정가 ${won(it.appr)} 그대로 시작하는 ${it.fails ? `${it.fails + 1}번째 회차` : '첫 회차'} 물건이에요.${it.fails ? ' 유찰돼도 값을 내리지 않고 다시 내놓은 물건이에요.' : ''}`);
    else L.push(`감정가 ${won(it.appr)}보다 ${won(it.min - it.appr)} 높은 ${won(it.min)}(감정가의 ${Math.round(it.min / it.appr * 100)}%)부터 시작해요. 부가세 포함 등 파는 기관이 정한 값일 수 있으니 공고문에서 확인하세요.`);
  }
  if (it.mkt && !isTrap(it)) L.push(it.mkt.est ? `${String(it.mkt.scope).startsWith('sigungu') ? '같은 시·군·구' : '같은 동'} 최근 실거래의 ㎡당 값으로 낸 주변 시세(추정)의 ${it.mkt.ratio}% 수준에서 시작해요.` : `같은 단지 비슷한 면적 실거래 중간값의 ${it.mkt.ratio}% 수준에서 시작해요.`);
  else if (it.next && it.next.length) {
    const n = it.next.find((x) => x.min && it.min && x.min < it.min) || it.next[0];
    L.push(n.min && it.min && n.min < it.min ? `이번에 팔리지 않으면 ${kdate(n.en)} 마감 회차에 최저 ${won(n.min)}${n.rate ? `(${n.rate}%)` : ''}로 내려가 다시 나올 예정이에요.` : `이번에 팔리지 않아도 다음 회차(${kdate(n.en)} 마감)는 같은 가격으로 다시 나올 예정이에요.`);
  }
  const b = benchOf(it);
  if (b && it.rate) {
    const area = b.local && it.sd ? `${sdName(it.sd)} ` : '';
    L.push(`${BENCH_LABEL} ${area}${what} ${b.n}건은 감정가의 중간 ${b.med}%에 낙찰됐어요${b.med > it.rate + 5 ? `. 지금 최저가(${it.rate}%)보다 높아서, 최저가로 쓰면 낙찰이 어려울 수 있어요` : b.med < it.rate - 15 ? `. 지금 최저가(${it.rate}%)보다 한참 낮아서, 유찰로 값이 더 내려간 뒤 팔리는 경우가 많았어요` : `. 지금 최저가(${it.rate}%)와 비슷한 수준이에요`}.`);
  } else {
    const rk = risksOf(it).filter(([h]) => !/시세 비교 없음|명도/.test(h))[0]; // 모든 물건에 붙는 일반 안내는 빼고 이 물건만의 주의점
    if (rk) L.push(`주의할 점: ${rk[0]}. ${rk[1]}`);
  }
  return L.slice(0, 3);
}

function plainSummary(it) {
  const parts = [];
  const ac = apprCmp(it);
  if (ac < 0) parts.push(`감정가보다 ${won(it.appr - it.min)} 싸게 시작해요`);
  else if (ac === 0) parts.push('감정가 그대로 시작해요');
  else if (ac > 0) parts.push(`감정가보다 ${won(it.min - it.appr)} 높게 시작해요`);
  if (it.fails) parts.push(`지금까지 ${it.fails}번 팔리지 않았어요`);
  if (it.mkt && !isTrap(it)) parts.push(it.mkt.est ? `주변 시세(추정)의 ${it.mkt.ratio}% 수준이에요` : `같은 단지 실거래 중간값의 ${it.mkt.ratio}% 수준이에요`);
  return parts.length ? `한 줄 요약: ${parts.join(', ')}.` : '';
}

function reportPage(items, results, demo, updatedAt) {
  const d = new Date(Date.now() + 9 * 3600e3);
  const week = `${d.getUTCMonth() + 1}월 ${Math.ceil(d.getUTCDate() / 7)}주차`;
  const now = Date.now();
  const alive = (it) => !it.en || new Date(it.en).getTime() > now;
  const clean = items.filter((it) => it.min && it.rate && alive(it) && !isTrap(it) && !risksOf(it).some(([h]) => /공유지분|비공개|주의 단어|비정상/.test(h)));
  // '이번 주' = 앞으로 7일 안에 입찰이 마감하는 물건을 먼저 골라요(3건이 안 되면 전체에서 채움)
  const wk = (list, n, sort) => { const a = list.filter((it) => it.en && new Date(it.en).getTime() - now <= 7 * 864e5).sort(sort); const b = list.filter((it) => !a.includes(it)).sort(sort); return (a.length >= 3 ? a : [...a, ...b]).slice(0, n); };
  const half = wk(clean.filter((it) => ['home', 'shop', 'land'].includes(it.cat) && it.rate >= 30), 5, (a, b) => a.rate - b.rate);
  // '시세보다 싼 아파트·주택'에는 집만 넣어요. 동네 평균으로 어림한 추정(est)은 다른 단지와 견주는 값이라 빼고 같은 단지 실거래만 써요. 시세의 40% 미만은 비교가 틀렸을 가능성이 커서 빼요 (2026-12-23 논·밭이 섞이던 문제)
  const cheap = wk(clean.filter((it) => it.cat === 'home' && it.mkt && it.mkt.ratio >= 40 && it.mkt.ratio <= 85 && !it.mkt.est), 3, (a, b) => a.mkt.ratio - b.mkt.ratio);
  const mktLabel = (it) => `같은 단지 실거래의 ${it.mkt.ratio}%`;
  const ODD_SUBS = ['luxury', 'gold', 'elec', 'living', 'car', 'heavy'];
  const odd = wk(clean.filter((it) => ODD_SUBS.includes(it.sub) && it.rate >= 30), 5, (a, b) => (b.thumb ? 1 : 0) - (a.thumb ? 1 : 0) || a.rate - b.rate);
  const fresh = clean.filter((it) => it.st && now - new Date(it.st).getTime() <= 7 * 864e5 && it.thumb && !half.includes(it) && !odd.includes(it)).sort((a, b) => String(b.st).localeCompare(String(a.st))).slice(0, 5);
  // 블로그에 붙여넣으면 물건마다 링크가 살아 있게 주소를 한 줄씩 붙여요(외부 링크·유입 경로)
  const line = (it, i) => `${i + 1}. ${it.t} — 최저 ${won(it.min)} (감정가의 ${it.rate}%, ${it.fails ? `유찰 ${it.fails}회, ` : ''}마감 ${kdate(it.en)})${SITE ? `\n   ${SITE}/item/${encodeURI(it.id)}` : ''}`;
  const block = (title, list, extra) => list.length ? `<section class="card-block"><h2>${esc(title)}</h2><ol class="rank-list">${list.map((it) => `<li><a href="/item/${esc(it.id)}"><b>${esc(it.t)}</b><span>${esc([it.sd, it.sgg].filter(Boolean).join(' '))}${it.fails ? ` · 유찰 ${it.fails}회` : ''} · 마감 ${esc(kdate(it.en))}</span><span class="rl-price">최저 ${won(it.min)} <em>${extra(it)}</em></span></a></li>`).join('')}</ol></section>` : '';
  const text = [
    `[공매24] 이번 주 주목할 공매 (${week})`,
    ...(odd.length ? ['', '■ 이번 주 가장 신기한 공매 물건', ...odd.map(line)] : []),
    '', '■ 감정가 대비 가장 싼 부동산 TOP 5', ...half.map(line),
    ...(cheap.length ? ['', '■ 같은 단지 실거래보다 싼 아파트', ...cheap.map((it, i) => line({ ...it, t: `${it.t} · ${mktLabel(it)}` }, i))] : []),
    '', `데이터: 한국자산관리공사 온비드(${kdate(updatedAt)} 기준). 입찰 전 온비드 원문 공고를 꼭 확인하세요.`,
    SITE ? `자세히 보기: ${SITE}/report` : '',
    (() => { const ks = Object.keys(GUIDES); const k = ks[Math.floor(Date.now() / (7 * 864e5)) % ks.length]; return SITE ? `\n■ 이번 주 공매 학교: ${GUIDES[k]}\n${SITE}/guides/${k}` : ''; })()
  ].join('\n');
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>이번 주 주목할 공매 (${esc(week)}) - 반값 아파트·시세보다 싼 집·명품·압류차 | 공매24</title>
<meta name="description" content="${esc(`${week} 온비드 공매 중 반값 아파트 등 감정가 대비 가장 싼 부동산 TOP 5와 시세보다 싼 아파트, 명품·금·중고차 같은 이색 공매 물건을 정리했어요.`)}">
${SITE ? `<link rel="canonical" href="${esc(SITE)}/report">` : ''}
<meta property="og:title" content="${esc(week)} 온비드 반값·이색 공매 리포트">
<meta property="og:description" content="7일 안에 마감하는 온비드 공매 중 감정가 대비 싼 부동산, 시세보다 싼 집, 명품·압류차 같은 이색 물건을 매주 골라요.">
${SITE ? `<meta property="og:url" content="${esc(SITE)}/report">` : ''}
<meta property="og:site_name" content="공매24">
<meta property="og:type" content="article">
<meta property="og:image" content="${SITE ? esc(SITE) + '/og.png' : 'og.png'}">
<meta name="theme-color" content="#16181D">
<link rel="icon" href="icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="style.css?v=${ASSET_V}">
</head>
<body>
<div class="app">
<div class="topbar">
<a class="icon-btn" href="/" aria-label="홈으로"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></a>
<span class="topbar-title">주간 리포트</span>
<span style="width:44px"></span>
</div>
${demo ? '<div class="demo-bar">예시 데이터로 만든 리포트예요.</div>' : ''}
<header class="report-hero"><span>${esc(week)} · ${esc(kdate(updatedAt))} 기준</span><h1>이번 주<br>주목할 공매</h1><p>온비드에 올라온 공매 물건 ${items.length.toLocaleString('ko-KR')}건 중 앞으로 7일 안에 마감하는 물건을 먼저, 감정가 대비 싼 순서로 자동으로 골랐어요. 매주 바뀌어요. 공유지분·최저가 비공개·감정가 30% 미만 물건은 뺐어요.</p><button type="button" class="btn-outline share-btn" data-share="이번 주 주목할 공매 — 7일 안 마감·감정가 대비 싼 물건">이번 주 목록 공유하기</button></header>
${block('이번 주 가장 신기한 공매 물건', odd, (it) => `감정가의 ${it.rate}%`)}
${block('감정가 대비 가장 싼 부동산 TOP 5', half, (it) => `감정가의 ${it.rate}%`)}
${block('같은 단지 실거래보다 싼 아파트', cheap, mktLabel)}
<section class="card-block"><h2>우리 동네 새 공매, 알림으로 받기</h2><p class="muted small">지역과 예산만 고르면 조건에 맞는 새 물건이 나올 때 알려 드려요. 무료이고 가입이 필요 없어요.</p><a class="btn-primary" href="/#alert">내 동네 알림 받기</a></section>
${block('이번 주 새로 올라온 물건', fresh, (it) => `감정가의 ${it.rate}%`)}
${results.length ? `<section class="card-block"><h2>최근 이렇게 낙찰됐어요</h2>${results.slice(0, 5).map((r) => `<div class="result-row"><b>${esc(r.t)}</b><span>감정 ${won(r.appr)} → <strong>${won(r.price)}</strong> · ${r.rate}%${r.bidders ? ` · ${r.bidders}명 경쟁` : ''}</span></div>`).join('')}<p class="muted small"><a href="/results">낙찰 결과 전체 보기 (달별·지역별, 실제 낙찰가)</a></p></section>` : ''}
<section class="card-block"><h2>공매 낙찰 통계</h2><p class="muted small">지역·종류별 낙찰가율·경쟁률·유찰률을 공매24가 매주 집계해요.</p><a class="btn-primary" href="/stats/weekly">이번 주 낙찰 통계 보기</a><p class="muted small"><a href="/stats/year">최근 1년 낙찰가율·월별 추이 보기</a> · <a href="/results">낙찰 결과 전체 보기 (달별·지역별)</a></p></section>
<section class="card-block">
<h2>블로그·카톡에 공유하기</h2>
<p class="muted small">아래 내용을 그대로 복사해 붙여넣을 수 있어요.</p>
<textarea id="copyText" class="copy-box" readonly>${esc(text)}</textarea>
<button class="btn-primary" id="copyBtn" type="button">내용 복사하기</button>
</section>
<p class="disclaimer">출처: 한국자산관리공사 온비드(공공데이터포털). 순위는 공개 데이터로 자동 계산한 참고 정보이며 투자 권유가 아니에요. 입찰 전 반드시 온비드 원문 공고를 확인하세요.<br><a href="/c/">지역·종류별 모아보기</a> · <a href="/about">사이트 소개·문의</a> · <a href="/terms">이용약관·면책</a></p>
${SRC_KO}
</div>
<div class="toast" id="toast" role="status" aria-live="polite"></div>
<script>
{
  const b = document.getElementById('copyBtn'), t = document.getElementById('copyText'), toast = document.getElementById('toast');
  b.addEventListener('click', () => {
    const done = () => { toast.textContent = '복사했어요. 블로그나 카톡에 붙여넣어 보세요.'; toast.classList.add('show'); setTimeout(() => toast.classList.remove('show'), 2200); };
    if (navigator.clipboard) navigator.clipboard.writeText(t.value).then(done, () => { t.select(); });
    else { t.select(); }
  });
}
</script>
</body>
</html>`;
}

export function risksOf(it) {
  const r = [];
  // 건축물대장에서 받은 사실로 찾은 신호 (사용승인 연식·주용도 차이)
  const bAge = bldAge(it);
  if (it.bl) {
    if (bAge != null && bAge >= 35) r.push(['사용승인이 ' + bAge + '년 지난 건물', '배관·전기·소방 설비가 노후해 수리비가 들 수 있어요. 리모델링 비용과 실제 방문 점검을 계산에 넣으세요.']);
    const p = String(it.bl.p || '');
    const use = String(it.use || '');
    if (p && use) {
      const 주택 = /아파트|다세대|다가구|연립|단독|공동주택|오피스텔/.test(p);
      const 상업 = /근린생활|판매|업무|숙박|위락|문화|운수/.test(p);
      const 공업 = /공장|창고|위험물/.test(p);
      const 온비드주택 = /주거/.test(use);
      // 오피스텔은 건축물대장에 업무시설로 등록되는 경우가 많아 불일치로 보지 않아요
      const officeOk = /오피스텔/.test(use) && /업무시설/.test(p);
      if (!officeOk && ((온비드주택 && (상업 || 공업)) || (!온비드주택 && 주택))) r.push(['건축물대장 주용도가 공매 용도와 달라요', `공매 공고는 '${use}'인데 건축물대장 주용도는 '${p}'예요. 실제 사용 상태가 대장과 다르면 위반건축물·용도변경 문제가 있을 수 있어요. 대장 확인과 함께 이행강제금 여부를 확인하세요.`]);
    }
  }
  if (it.sub === 'right') {
    const npl = /NPL|채권|대출/.test(it.t + it.use);
    r.push(['현금으로 바꾸기 어려운 권리 물건', npl
      ? '물건을 직접 갖는 게 아니라 돈을 받을 권리(채권)를 사는 거예요. 실제로 얼마를 회수할 수 있는지 따져야 해서 초보자에게는 권하지 않아요.'
      : '비상장주식·특허·회원권 같은 권리는 사고팔 곳이 거의 없어 현금으로 바꾸기 어렵고, 가치를 직접 따져야 해요. 초보자에게는 권하지 않아요.']);
  }
  if (it.sub === 'machine' || it.sub === 'heavy') r.push(['운반·설치 비용이 따로 들어요', '기계·장비는 옮기고 설치하는 비용, 면허나 등록이 필요할 수 있어요. 공고문의 보관 장소와 인도 조건을 확인하세요.']);
  if (it.sub === 'stock') r.push(['수량이 많은 재고·원자재예요', '한꺼번에 파는 경우가 많아 개인이 쓰기 어렵고, 보관·운반 비용이 들어요.']);
  if (it.alc) r.push(['공유지분 물건', '전체가 아니라 일부 지분만 팔아요. 다른 공유자가 있어 사용·처분이 어려울 수 있어요.']);
  if (/매수인|낙찰자|매수자/.test(it.evc || '') && ['home', 'shop', 'etc'].includes(it.cat)) r.push(['명도 책임이 낙찰자에게 있어요', '공매 물건은 대부분 그래요. 살고 있는 사람이 있으면 내보내는 일(명도)을 직접 해야 하니 비용과 시간을 계산에 넣으세요.']);
  if (it.fails >= 4) r.push([`유찰 ${it.fails}회`, '여러 번 팔리지 않은 이유가 있을 수 있어요. 권리관계·현장 상태를 꼭 확인하세요.']);
  if (/지분|토지만|건물만|제시외/.test(it.t)) r.push(['물건명에 주의 단어', '지분·토지만·건물만·제시외 같은 표현이 있어요. 공고문에서 범위를 확인하세요.']);
  if (it.rate != null && it.rate < 30) r.push(['가격이 비정상적으로 낮아요', `감정가의 ${it.rate}%예요. 이렇게 싼 물건은 낙찰자가 떠안는 임차인 보증금, 일부 지분만 파는 경우, 건물만 또는 토지만 파는 경우처럼 숨은 조건이 있는 경우가 많아요. 공고문 유의사항을 꼭 확인하세요.`]);
  if (it.min === null) r.push(['최저가 비공개', '최저 입찰가가 공개되지 않은 물건이에요.']);
  // 온비드 공고의 유의사항·조건에 적힌 말로 찾은 신호 (공고 원문 기준)
  if (it.dtl) {
    const tx = [it.dtl.note, it.dtl.cond, it.dtl.etc, it.dtl.qual].filter(Boolean).join('\n');
    const NOTE_RISK = [
      [/대항력|선순위\s*(임차|전세)/, '공고: 대항력 있는 임차인 안내', '공고에 대항력 있는 임차인이 있을 수 있다는 안내가 있어요. 그렇다면 낙찰자가 임차인의 보증금을 떠안을 수 있어요. 전입세대 열람과 임대차 관계를 꼭 확인하세요.'],
      [/유치권/, '공고: 유치권 언급', '공사대금 등을 이유로 물건을 점유하는 사람이 있을 수 있어요. 넘겨받기 어렵거나 돈을 따로 물어줘야 할 수 있어요.'],
      [/법정지상권/, '공고: 법정지상권 언급', '토지와 건물 주인이 달라질 수 있는 물건이에요. 땅을 사도 마음대로 쓰지 못할 수 있어요.'],
      [/관리비[^\n]{0,10}(체납|미납|연체)|(체납|미납|연체)[^\n]{0,10}관리비/, '공고: 밀린 관리비 안내', '밀린 관리비 중 일부(공용부분)는 낙찰자가 내야 할 수 있어요. 관리사무소에 금액을 먼저 확인하세요.'],
      [/분묘/, '공고: 분묘(무덤) 언급', '땅에 무덤이 있으면 함부로 옮길 수 없어 쓸 수 있는 면적이 줄어요.'],
      [/맹지|진입\s*도로[^\n]{0,6}없|도로에\s*접하지/, '공고: 도로 없는 땅(맹지) 가능성', '도로에 닿지 않은 땅은 건물을 짓기 어렵고 되팔기도 어려워요.'],
      [/농지취득자격|농취증/, '공고: 농지취득자격증명 필요', '농지는 낙찰 뒤 정해진 기간 안에 농지취득자격증명을 내야 해요. 못 내면 보증금을 잃을 수 있어요.'],
      // '법원 매각이라 허가가 필요 없음'처럼 공고가 직접 아니라고 적은 경우는 빼요 (2026-12-28)
      [/^(?![\s\S]*토지거래[^\n]{0,40}허가[가는]?\s*(?:필요\s*없|필요하지\s*않))[\s\S]*토지거래\s*허가/, '공고: 토지거래허가 필요', '허가구역이라 허가를 받아야 살 수 있어요. 허가가 나지 않을 수 있으니 미리 확인하세요.'],
      [/위반\s*건축물|불법\s*(건축|증축|용도)/, '공고: 위반 건축물 언급', '불법 증축 등으로 이행강제금이 나올 수 있어요. 건축물대장을 확인하세요.']
    ];
    for (const [re, h, d] of NOTE_RISK) if (re.test(tx)) r.push([h, d]);
  }
  if ((it.cat === 'home') && !it.mkt) r.push(['시세 비교 없음', '주변 실거래 자료를 찾지 못했어요. 시세를 직접 확인하세요.']);
  return r;
}

// 동산·차량 입찰가 가이드: 이용자가 숫자를 넣지 않아도 물건 특성과 실제 낙찰 데이터로 범위를 보여줘요
const GUIDE_NOTE = {
  luxury: ['정품 보증이 없어요', '감정가는 정품을 보장하지 않고 반품도 안 돼요. 그래서 새 제품 가격의 80%를 넘기지 않는 걸 기준선으로 잡았어요.', 0.8],
  gold: ['금값을 기준으로 따져요', '귀금속은 무게·순도로 값이 정해져요. 오늘 금 시세 × 무게보다 높게 쓰면 손해예요. 장신구 세공비는 되팔 때 쳐 주지 않아요.', 0.95],
  elec: ['작동 여부를 모를 수 있어요', '전자기기는 작동 확인·구성품이 없으면 값이 크게 떨어지고, 출시가 오래될수록 빨리 내려가요. 새 제품 가격의 60%를 기준선으로 잡았어요.', 0.6],
  car: ['이전등록비가 더 들어요', '낙찰가 외에 취득세 등 이전등록비(차량가의 약 7%)와 탁송·수리비가 들어요. 실제 드는 돈으로 중고차 시세와 비교하세요.', 1],
  heavy: ['운반·등록 비용이 커요', '중장비·선박은 운반(트레일러·크레인)과 등록 비용이 따로 들어요. 견적을 먼저 받아 보고 그만큼 낮춰 쓰세요.', 1],
  machine: ['쓸 곳이 정해져 있어야 해요', '기계·장비는 사 줄 사람을 찾기 어렵고 운반·설치비가 들어요. 직접 쓸 계획이 없다면 최저가 근처가 무난해요.', 1],
  living: ['운반비와 상태를 감안해요', '가구·생활용품은 중고 값이 낮고 운반비가 들어요. 최저가 근처에서 시작하는 게 무난해요.', 1]
};
// 차량(자동차·오토바이)과 중장비·선박을 구분해요
const isCarIt = (it) => it.cat === 'car' && it.sub !== 'heavy';
function goodsGuide(it, kw) {
  if (!it.min) return null;
  if (isTrap(it) || it.sub === 'right') {
    const why = it.sub === 'right' ? ['현금으로 바꾸기 어려워요', '주식·채권·지분 같은 권리는 사 줄 곳이 정해져 있지 않으면 되팔기 어려워요. 가치를 직접 따질 수 없다면 최저 입찰가 근처가 안전해요.', 1]
      : ['값이 내려온 이유부터 확인하세요', '감정가보다 지나치게 싸게 나온 물건은 상태·지분·사용 제한 같은 조건이 붙어 있는 경우가 많아요. 이유를 확인하기 전에는 최저 입찰가 근처에서만 생각하세요.', 1];
    const lines = [{ k: 'min', label: '최저 입찰가', v: it.min, sub: '이보다 낮게는 입찰할 수 없어요' }];
    if (it.appr) lines.push({ k: 'appr', label: '감정가', v: it.appr, sub: '감정가는 이 물건의 실제 가치를 보장하지 않아요' });
    return { lines, lo: it.min, hi: it.min, note: why, hot: false, carFee: false, capUsed: false };
  }
  const note = GUIDE_NOTE[isCarIt(it) ? 'car' : it.sub] || ['상태를 사진으로만 봐요', '동산은 미리 실물을 보기 어렵고 반품이 안 돼요. 그만큼 낮춰 쓰는 게 안전해요.', 1];
  const lines = [];
  lines.push({ k: 'min', label: '최저 입찰가', v: it.min, sub: '이보다 낮게는 입찰할 수 없어요' });
  let mid = null;
  if (it.gr && it.appr) {
    mid = Math.round(it.appr * it.gr.med / 100 / 1e4) * 1e4;
    lines.push({ k: 'gr', label: '비슷한 물건 실제 낙찰 수준', v: mid, sub: `최근 2주 ${it.gr.same ? `같은 종류(${SUB_NAME[it.sub] || CAT_NAME[it.cat]})` : (isCarIt(it) ? '차량' : '동산')} 낙찰 ${it.gr.n}건은 감정가의 ${it.gr.lo}~${it.gr.hi}%(중간 ${it.gr.med}%)에 팔렸어요` });
  }
  const conf = it.cat === 'car' ? false : (!!kw?.code || it.sub === 'gold');
  if (it.newp && conf) lines.push({ k: 'new', label: '새 제품 가격', v: it.newp, sub: '네이버 쇼핑 같은 제품번호 최저가 기준' });
  if (it.appr) lines.push({ k: 'appr', label: '감정가', v: it.appr, sub: '이 선을 넘기면 공매로 살 이유가 줄어요' });
  // 상한: 감정가, (새 제품 가격 × 기준 비율), 차량은 이전등록비 7%를 뺀 값
  let cap = it.appr || null;
  if (it.newp && conf && note[2] < 1) cap = Math.min(cap || Infinity, it.newp * note[2]);
  if (isCarIt(it) && cap) cap = cap / 1.07;
  let lo = it.min, hi = cap ? Math.max(it.min, cap) : null, hot = false;
  if (mid) {
    const gLo = Math.round(it.appr * it.gr.lo / 100), gHi = Math.round(it.appr * it.gr.hi / 100);
    // 비슷한 물건이 감정가(상한)보다 비싸게 팔렸어도 상한을 넘겨 권하지 않아요
    if (cap && gLo > cap) { hot = true; lo = it.min; hi = Math.max(it.min, cap); }
    else { lo = Math.max(it.min, gLo); hi = hi ? Math.min(hi, Math.max(lo, gHi)) : gHi; }
    if (cap && lo > cap) lo = Math.max(it.min, cap);
  }
  if (!hi) hi = lo;
  if (hi && hi < lo) hi = lo;
  // 만원 단위로 맞추되, 최저 입찰가보다 낮아지지 않게 (1만원 미만 물건은 그대로)
  const r10 = (v) => (v == null ? null : it.min < 1e4 ? Math.max(it.min, Math.round(v)) : Math.max(Math.ceil(it.min / 1e4) * 1e4, Math.round(v / 1e4) * 1e4));
  return { lines, lo: r10(lo), hi: r10(hi), note, hot, carFee: isCarIt(it), capUsed: !!(it.newp && conf && note[2] < 1) };
}

// 차량번호 찾기: 공고 글·상세 설명에서 '12가3456', '123가4567', '서울12가3456' 꼴만 뽑아요 (카히스토리 조회용)
const PLATE_RX = /(?<![0-9가-힣])((?:서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)\s?)?(\d{2,3})\s?([가나다라마거너더러머버서어저고노도로모보소오조구누두루무부수우주아바사자배하허호육공해국합])\s?(\d{4})(?!\d)/;
function findPlate(...vals) {
  for (const v of vals) {
    if (typeof v !== 'string' || !v) continue;
    const m = v.match(PLATE_RX);
    if (m) return `${m[1] ? m[1].trim() : ''}${m[2]}${m[3]}${m[4]}`;
  }
  return undefined;
}
const plateOf = (it) => it.plate || (it.dtl ? findPlate(it.dtl.etc, it.dtl.cond, it.dtl.note, it.dtl.use, it.dtl.loc) : undefined);
function carHistSection(it) {
  const plate = plateOf(it);
  return `<section class="card-block hist" id="carHist">
<h2>침수·사고 이력 확인</h2>
${plate ? `<div class="hist-plate"><span>차량번호</span><b>${esc(plate)}</b><button type="button" class="btn-outline" id="plateCopy" data-plate="${esc(plate)}">번호 복사</button></div>
<p class="muted small">공고에 적힌 번호예요. 혹시 다르면 온비드 원문 사진의 번호판을 확인하세요.</p>` : `<p class="muted small">이 공고 글에는 차량번호가 적혀 있지 않아요. 온비드 원문 사진의 번호판이나 공고문에서 번호를 확인하세요.</p>`}
<a class="btn-primary hist-go" id="histGo" href="https://www.carhistory.or.kr/" target="_blank" rel="noopener"${plate ? ` data-plate="${esc(plate)}"` : ''}>${plate ? '번호 복사하고 카히스토리 열기' : '카히스토리 열기'}</a>
<p class="note">카히스토리(보험개발원) 첫 화면의 '무료 침수차량 조회' 칸에 ${plate ? '붙여넣고' : '번호를 넣고'} 조회하세요. 침수 조회는 무료이고, 자세한 사고 이력은 유료예요. 보험으로 처리하지 않은 사고·침수는 나오지 않을 수 있으니 참고용으로만 보세요.</p>
</section>`;
}

// 12-18 상세 첫 화면 핵심 정보 4칸 (공고·건축물대장에 있는 값만, 없으면 다음 후보로)
function keySpecs(it, place) {
  const sp = it.spec || {}, t = String(it.t || ''), n = (v) => Number(v).toLocaleString('ko-KR');
  const G = ['goods', 'car'].includes(it.cat), c = [];
  const push = (k, v) => { if (v != null && String(v).trim() && !c.some((x) => x[0] === k)) c.push([k, String(v).trim()]); };
  if (it.cat === 'car' || it.sub === 'car' || it.sub === 'bike') {
    const y = String(sp.year || '').match(/(?:19|20)\d{2}/) || t.match(/(?:19|20)\d{2}(?=\s*년식)/);
    push('연식', y ? `${y[0]}년식` : '');
    push('주행거리', sp.km > 0 ? `${n(sp.km)}km` : '');
    push('연료', sp.fuel); push('배기량', sp.cc > 0 ? `${n(sp.cc)}cc` : ''); push('색상', sp.color);
  } else if (it.sub === 'gold') {
    push('중량', sp.weight || (t.match(/\d+(?:\.\d+)?\s*(?:kg|g|돈|온스)(?![a-z])/i) || [])[0]);
    const k = (t + ' ' + (sp.product || '')).match(/(24|22|18|14)\s*[kK](?![a-z])/), pu = t.match(/99\.9+\s*%?/);
    push('순도', k ? `${k[1]}K` : pu ? pu[0].replace(/\s/g, '') : /순금/.test(t) ? '순금' : '');
    push('수량', sp.qty); push('제조사', sp.maker);
  } else if (G) {
    push('제조사', sp.maker); push('모델', sp.model); push('수량', sp.qty); push('크기', sp.size); push('무게', sp.weight); push('제조 연도', sp.year);
  } else {
    if (it.bld) push('건물 면적', `${n(Math.round(it.bld * 10) / 10)}㎡ (${Math.round(it.bld / 3.3058)}평)`);
    if (it.land) push('토지 면적', `${n(Math.round(it.land * 10) / 10)}㎡ (${Math.round(it.land / 3.3058)}평)`);
    const fl = t.match(/제?\s*(\d+)\s*층/); push('층', fl ? `${fl[1]}층` : '');
    const b = it.bl || {};
    push('용도', b.p || String(it.use || '').split('·').pop());
    push('사용승인', b.a ? `${b.a.slice(0, 4)}년` : '');
    push('건물 층수', b.gf ? `지상 ${b.gf}층` : '');
  }
  push('유찰', it.fails ? `${it.fails}회` : it.appr && it.min < it.appr ? '횟수 자료 없음' : '처음 나옴');
  if (G) push('보관 장소', sp.place || place || [SD_SHORT(it.sd), it.sgg].filter(Boolean).join(' '));
  else push('지역', [SD_SHORT(it.sd), it.sgg].filter(Boolean).join(' '));
  return c.slice(0, 4);
}

// 12-18 목록 카드 스펙 한 줄: 차는 연식·주행거리, 집·상가는 면적·층, 금은 중량·순도 (공고에 있는 값만)
function specLineOf(it) {
  const sp = it.spec || {}, t = String(it.t || ''), out = [];
  const n = (v) => Number(v).toLocaleString('ko-KR');
  if (it.cat === 'car' || it.sub === 'car' || it.sub === 'bike') {
    const y = String(sp.year || '').match(/(19|20)\d{2}/) || t.match(/((?:19|20)\d{2})\s*년식/);
    if (y) out.push(`${y[1] && y[1].length === 4 ? y[1] : y[0]}년식`);
    if (sp.km > 0) out.push(sp.km >= 10000 ? `${(Math.round(sp.km / 1000) / 10).toLocaleString('ko-KR')}만km` : `${n(sp.km)}km`);
  } else if (it.sub === 'gold') {
    const w = String(sp.weight || '').trim() || (t.match(/(\d+(?:\.\d+)?)\s*(kg|g|돈|온스)(?![a-z])/i) || [])[0];
    if (w) out.push(String(w).replace(/\s+/g, ''));
    const k = (t + ' ' + (sp.product || '')).match(/(24|22|18|14)\s*[kK](?![a-z])/);
    const pu = (t + ' ' + (sp.product || '')).match(/99\.9+\s*%?/);
    if (k) out.push(`${k[1]}K`); else if (pu) out.push(`순도 ${pu[0].replace(/\s|%/g, '')}%`); else if (/순금/.test(t)) out.push('순금');
  } else if (it.cat !== 'goods') {
    const ar = it.bld || it.land;
    if (ar) out.push(`${n(Math.round(ar * 10) / 10)}㎡(${Math.round(ar / 3.3058)}평)`);
    const fl = t.match(/제?\s*(\d+)\s*층/);
    if (fl) out.push(`${fl[1]}층`);
    else if (it.bl && it.bl.a) out.push(`${it.bl.a.slice(0, 4)}년 승인`);
  }
  return out.slice(0, 2).join(' · ');
}

// 동산·차량 전용 카드: 물건 카드, 받아 오는 방법, 꼭 확인할 것
function goodsCards(it, kw, place) {
  const isCar = isCarIt(it);
  const heavy = it.sub === 'heavy';
  const sp = it.spec || {};
  const n = (v) => Number(v).toLocaleString('ko-KR');
  const facts = (isCar
    ? [['차종', kw.model], ['연식', kw.year ? `${kw.year}년식` : '공고문 확인'], ['주행거리', sp.km ? `${n(sp.km)}km` : ''], ['연료', sp.fuel], ['배기량', sp.cc ? `${n(sp.cc)}cc` : ''], ['색상', sp.color], ['보관 장소', sp.place || place || [it.sd, it.sgg, it.emd].filter(Boolean).join(' ') || '공고문 확인']]
    : [['종류', catName(it)], ['제조사', sp.maker], ['브랜드', sp.model && !/[A-Za-z0-9]{3,}/.test(sp.model) && !kw.code ? sp.model : ''], ['모델명·제품번호', kw.code || (sp.model && /[A-Za-z0-9]{3,}/.test(sp.model) ? sp.model : '') || '공고에 없음 (원문 사진에서 확인)'], ['제조 연도', sp.year], ['수량', sp.qty], ['크기', sp.size], ['무게', sp.weight], ['작가', sp.author], ['원산지', sp.origin], ['보관 장소', sp.place || place || [it.sd, it.sgg, it.emd].filter(Boolean).join(' ') || '공고문 확인']])
    .filter((f) => f[1]);
  const auth = { luxury: '명품', gold: '귀금속', elec: '전자제품' }[it.sub];
  if (it.sub === 'right') {
    return `<section class="card-block">
<h2>권리 카드</h2>
<dl class="info">${[['종류', '주식·채권·권리'], ['내용', it.t], ['수량', sp.qty]].filter((f) => f[1]).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
</section>
<section class="card-block">
<h2>어떻게 넘겨받아요?</h2>
<ul class="facts">${[
      ['물건이 아니라 권리예요', '주식·출자증권·채권·특허처럼 서류상 권리를 사는 거예요. 받아 올 물건은 없어요.'],
      ['명의 이전 절차', '낙찰 뒤 잔금을 내면 발행 회사나 관리 기관에 명의 변경(명의개서·양도 통지)을 해야 해요. 방법은 공고문에서 확인하세요.'],
      ['팔 곳을 먼저 생각하세요', '비상장주식·채권은 사 줄 사람을 직접 찾아야 해요. 현금으로 바꿀 방법이 없다면 입찰을 다시 생각해 보세요.']
    ].map(([h, d]) => `<li><b>${esc(h)}</b><span>${esc(d)}</span></li>`).join('')}</ul>
</section>`;
  }
  return `<section class="card-block">
<h2>${isCar ? '차량 카드' : heavy ? '장비 카드' : '물건 카드'}</h2>
<dl class="info">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
<p class="note">${Object.keys(sp).length ? '온비드 공고에 적힌 정보예요.' : '공고 제목에서 뽑은 정보예요.'} 상태·구성품·${isCar ? '주행거리' : '보증서'}는 온비드 원문의 사진과 상세 설명에서 확인하세요.</p>
</section>
${isCar ? carHistSection(it) : ''}
<section class="card-block">
<h2>${isCar ? '사기 전에 꼭 확인' : '어떻게 받아 와요?'}</h2>
<ul class="facts">${(isCar ? [
        ['압류·저당', '공매로 팔린 차는 보통 압류·저당이 말소되지만, 공고문의 말소 조건을 꼭 확인하세요.'],
    ['이전등록', '낙찰 후 직접 이전등록을 해야 하고 취득세 등(차량가의 약 7%)이 들어요. 가이드 입찰가와 돈 계획에 반영해 두었어요.'],
    ['차 상태', '시동·열쇠·서류 유무는 공고마다 달라요. 보관소에 미리 문의할 수 있는지 공고문을 보세요.']
  ] : [
    ['직접 받아 오기', `대부분 낙찰자가 보관 장소${place ? `(${place})` : ''}에서 직접 받아 와요. 택배로 보내 주지 않는 경우가 많아요.`],
    ['대금 납부', '낙찰 후 정해진 기한 안에 잔금을 내야 물건을 받을 수 있어요. 기한은 공고문에 있어요.'],
    ['상태 그대로', '사진과 설명만 보고 사는 거라 반품·교환이 어려워요. 하자가 있어도 낙찰자 책임인 경우가 많아요.'],
    ...(auth ? [['정품 여부', `${auth}은 감정서·보증서가 함께 오는지 공고문에서 확인하세요. 감정가는 정품을 보장하지 않아요.`]] : [])
  ]).map(([h, d]) => `<li><b>${esc(h)}</b><span>${esc(d)}</span></li>`).join('')}</ul>
</section>`;
}

let ASSET_V = '';
// 공매 학교 가이드 10편 (content/guides). 물건 화면에서 필요한 순간에 연결해요.
const GUIDES = {
  'onbid-signup-certificate': '온비드 가입·인증서 준비', 'onbid-deposit-refund': '보증금 10%와 돌려받기', 'asset-types-onbid': '압류·수탁·국유재산 차이',
  'rights-analysis-basics': '권리분석: 지워지는 권리·남는 권리', 'eviction-and-court-order': '명도 비용과 기간', 'car-auction-cost': '자동차 공매 이전등록 비용',
  'luxury-goods-receipt': '금·명품·시계 공매 주의점', 'balance-payment-registration': '잔금과 등기 셀프 처리', 'small-budget-practice': '100만 원 이하로 연습하기',
  'max-bid-formula': '최대 입찰가 계산 공식', 'auction-sites-kamco-onbid': '경매·공매 사이트 차이',
  'onbid-fail-discount-timing': '유찰과 가격이 내려가는 규칙', 'tenant-opposing-power-dividend': '대항력 임차인과 배분요구',
  'shared-ownership-bid': '공유지분 공매와 우선매수', 'onbid-cancel-suspend': '공매 취소·정지',
  'farmland-forest-bid': '농지·임야 취득 자격', 'auction-balance-loan': '잔금 대출과 기한', 'site-visit-documents': '현장 답사와 서류 확인'
};
// 위험 신호 제목 → 설명해 주는 가이드
const RISK_GUIDE = [
  [/배분요구|대항력|임차인|임차/, 'tenant-opposing-power-dividend'],
  [/공유지분/, 'shared-ownership-bid'], [/유찰/, 'onbid-fail-discount-timing'],
  [/유치권|법정지상권|주의 단어|비정상적으로 낮|분묘|맹지|위반 건축물/, 'rights-analysis-basics'],
  [/명도|관리비/, 'eviction-and-court-order'], [/권리 물건/, 'asset-types-onbid'],
  [/농지취득|토지거래허가/, 'farmland-forest-bid']
];
const riskGuide = (h) => { const m = RISK_GUIDE.find(([re]) => re.test(h)); return m ? m[1] : null; };
// 홈·부동산 화면의 '공매 학교' 카드: content/guides의 순서·제목을 그대로 따라가요.
const SCHOOL_SHORT = {
  'onbid-signup-certificate': '온비드 가입·인증서 준비', 'onbid-deposit-refund': '보증금 10%와 돌려받기', 'asset-types-onbid': '압류·수탁·국유재산 차이',
  'rights-analysis-basics': '권리분석: 지워지는 권리·남는 권리', 'eviction-and-court-order': '명도 비용과 기간', 'car-auction-cost': '자동차 공매 이전등록 비용',
  'luxury-goods-receipt': '금·명품·시계 공매 주의점', 'balance-payment-registration': '잔금과 등기 셀프 처리', 'small-budget-practice': '100만 원 이하로 연습하기',
  'max-bid-formula': '최대 입찰가 계산 공식', 'auction-sites-kamco-onbid': '경매·공매 사이트 차이',
  'onbid-fail-discount-timing': '유찰과 가격이 내려가는 규칙', 'tenant-opposing-power-dividend': '대항력 임차인과 배분요구',
  'shared-ownership-bid': '공유지분 공매와 우선매수', 'onbid-cancel-suspend': '공매 취소·정지',
  'farmland-forest-bid': '농지·임야 취득 자격', 'auction-balance-loan': '잔금 대출과 기한', 'site-visit-documents': '현장 답사와 서류 확인'
};
const RE_SCHOOL = ['onbid-deposit-refund', 'asset-types-onbid', 'rights-analysis-basics', 'tenant-opposing-power-dividend', 'shared-ownership-bid',
  'eviction-and-court-order', 'balance-payment-registration', 'max-bid-formula', 'auction-balance-loan', 'site-visit-documents'];
function schoolCards(list, slugs) {
  const by = new Map(list.map((g) => [g.slug, g]));
  return slugs.filter((s) => by.has(s)).map((s) => by.get(s)).sort((a, b) => a.order - b.order).map((g) => {
    return `<a class="school-card" href="/guides/${g.slug}" data-gslug="${g.slug}"><span class="sc-num">${g.order}</span><b>${esc(SCHOOL_SHORT[g.slug] || g.title)}</b><span class="sc-done" aria-hidden="true">읽음</span></a>`;
  }).join('');
}
async function applySchoolCards(guides) {
  if (!guides.list || !guides.list.length) return;
  const n = guides.list.length;
  const jobs = [['goods.html', guides.list.map((g) => g.slug), `공매 학교 ${n}편`, `가이드 ${n}편 전체 보기 →`], ['index.html', RE_SCHOOL, null, `공매 가이드 ${n}편 전체 보기 →`]];
  for (const [f, slugs, h2, link] of jobs) {
    const fp = path.join(DIST, f);
    let h;
    try { h = await fs.readFile(fp, 'utf8'); } catch { continue; }
    h = h.replace(/<div class="scroller school-row">[\s\S]*?<\/div>/, `<div class="scroller school-row">${schoolCards(guides.list, slugs)}</div>`);
    if (h2) h = h.replace(/<h2>공매 학교 10단계<\/h2>/, `<h2>${h2}</h2>`);
    h = h.replace(/<a class="link-btn school-all" href="\/guides\/">[^<]*<\/a>/, `<a class="link-btn school-all" href="/guides/">${link}</a>`);
    await fs.writeFile(fp, h);
  }
}
// 이 물건에 맞는 가이드 3편
function guidesFor(it) {
  const G = it.cat === 'goods' || it.cat === 'car';
  let list;
  if (it.cat === 'car' && it.sub !== 'heavy') list = ['car-auction-cost', 'onbid-deposit-refund', 'max-bid-formula'];
  else if (['gold', 'luxury'].includes(it.sub)) list = ['luxury-goods-receipt', 'onbid-deposit-refund', 'small-budget-practice'];
  else if (it.sub === 'right') list = ['asset-types-onbid', 'onbid-deposit-refund', 'onbid-signup-certificate'];
  else if (G) list = [it.min && it.min <= 1e6 ? 'small-budget-practice' : 'onbid-deposit-refund', 'onbid-signup-certificate', 'max-bid-formula'];
  else list = ['rights-analysis-basics', it.cat === 'land' ? 'max-bid-formula' : 'eviction-and-court-order', 'balance-payment-registration'];
  return list.filter((x) => GUIDES[x]);
}
function guideSection(it) {
  const list = guidesFor(it);
  return `<section class="card-block rel-guides"><h2>이 물건, 이것부터 알고 보세요</h2><div class="guide-links">${list.map((sl) => `<a href="/guides/${sl}">${esc(GUIDES[sl])}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></a>`).join('')}</div><a class="link-btn" href="/guides/">공매 학교 가이드 전체 →</a></section>`;
}

// 온비드 공고에 적힌 내용 (상세 API 원문). 지어낸 말 없이 원문을 그대로 보여줘요.
function noticeSection(it) {
  const d = it.dtl;
  if (!d) return '';
  const br = (s) => esc(s).replace(/\n/g, '<br>');
  const G = it.cat === 'goods' || it.cat === 'car';
  const rows = [
    ['유의사항', d.note, true], ['위치·주변', d.loc], ['이용 상태', d.use], [G ? '물건 설명' : '기타 사항', d.etc],
    ['매수 자격', d.qual], [G ? '보관·인도 장소' : '인도 장소', d.place], ['임대 조건', d.rent]
  ].filter(([, v]) => v);
  const ap = (d.apsl || []).filter((a, i, arr) => arr.findIndex((b) => (b.url || '') === (a.url || '') && b.org === a.org && b.ymd === a.ymd) === i).map((a) => `<li><span><b>${esc(a.org || '감정평가기관')}</b>${a.ymd ? ` · ${esc(a.ymd.replace(/(\d{4})(\d{2})(\d{2})/, '$1.$2.$3'))}` : ''}${a.amt ? ` · ${won(a.amt)}` : ''}</span>${a.url ? `<a class="btn-outline sm" href="${esc(a.url)}" target="_blank" rel="noopener">감정평가서 열기</a>` : ''}</li>`).join('');
  if (!rows.length && !ap && !d.cond) return '';
  return `<section class="card-block notice-sec">
<h2>온비드 공고에 적힌 내용</h2>
<p class="muted small">온비드 공고 원문을 그대로 옮겼어요. 일부가 잘렸을 수 있고, 원문이 우선이에요.</p>
<div class="ns-body" id="nsBody">
${rows.map(([k, v, hl]) => `<div class="nt-row${hl ? ' hl' : ''}"><b>${esc(k)}</b><p>${br(v)}</p></div>`).join('')}
${ap ? `<div class="nt-row"><b>감정평가서</b><ul class="apsl">${ap}</ul><p class="muted small">감정평가서에는 사진, 내부 구조, 평가 근거가 자세히 있어요. 온비드 파일이 바로 내려받아져요.</p></div>` : ''}
${d.cond ? `<details class="nt-more"><summary>입찰 조건 전체 보기</summary><p>${br(d.cond)}</p></details>` : ''}
</div>
<button class="ns-more" type="button" id="nsMore" aria-expanded="false" aria-controls="nsBody" hidden><span>공고 내용 펼쳐보기</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>
</section>`;
}
// 상세 페이지 제목·설명. 검색 결과에 그대로 나가요.
// 검색어 순서: '현대 스타렉스 2007년식 중고차 공매 - 최저 100만원 (감정가의 70%)'
// 차량은 '중고차 공매', 나머지는 '공매'로 검색 수요에 맞춰요.
function itemTitle(it) {
  const isCar = isCarIt(it);
  const kwT = /공매/.test(it.t) ? it.t : (isCar ? `${it.t} 중고차 공매` : `${it.t} 공매`);
  return it.min ? `${kwT} - 최저 ${won(it.min)}${it.rate && it.rate < 100 ? ` (감정가의 ${it.rate}%${it.rate <= 50 ? ', 반값' : ''})` : ''}` : `${kwT} (최저가 비공개)`;
}
function itemDesc(it) {
  const isCar = isCarIt(it);
  const region = [it.sd, it.sgg, it.emd].filter(Boolean).join(' ');
  return `온비드 ${region} ${isCar ? '중고차' : CAT_NAME[it.cat]} 공매 물건. 감정가 ${won(it.appr)}, 최저입찰가 ${won(it.min)}${it.fails ? `, 유찰 ${it.fails}회` : ''}, 입찰 마감 ${kdate(it.en)}.${descBand(it)}`;
}
const mngNo = (it) => String(it.id || '').split('_')[0];
// 검색에 여는 물건끼리 제목·설명이 똑같으면 구글이 '중복 페이지'로 묶어 버려요(12-15 점검: 제목 15묶음·설명 200묶음).
// 겹치는 것만 골라 표시해 두면 itemPage가 물건관리번호를 붙여요.
function dupMark(items) {
  const open = items.filter((it) => !it.lowValue);
  const byT = new Map(); const byD = new Map();
  for (const it of open) {
    const t = itemTitle(it); byT.set(t, (byT.get(t) || 0) + 1);
    const d = itemDesc(it); byD.set(d, (byD.get(d) || 0) + 1);
  }
  let nt = 0, nd = 0;
  for (const it of open) {
    if (byT.get(itemTitle(it)) > 1) { it._dupT = true; nt++; }
    if (byD.get(itemDesc(it)) > 1) { it._dupD = true; nd++; }
  }
  return { nt, nd };
}
function itemPage(it, trades, similar, demo, updatedAt) {
  const risks = risksOf(it);
  const G = it.cat === 'goods' || it.cat === 'car';
  const isCar = isCarIt(it);
  const kw = G ? keywordOf(it) : null;
  const place = G ? placeOf(it) : '';
  const region = [it.sd, it.sgg, it.emd].filter(Boolean).join(' ');
  // 검색어 순서: '현대 스타렉스 2007년식 중고차 공매 - 최저 100만원 (감정가의 70%)'
  // 차량은 '중고차 공매', 나머지는 '공매'로 검색 수요에 맞춰요.
  // 같은 제목·설명이 여러 물건에 겹치면(같은 단지의 다른 필지·호실 등) 물건관리번호를 붙여 구별해요 (아래 dupMark 참고)
  const title = itemTitle(it) + (it._dupT ? ` (물건 ${mngNo(it)})` : '');
  const desc = itemDesc(it) + (it._dupD ? ` 물건관리번호 ${mngNo(it)}.` : '');
  // 정본 URL은 확장자 없는 주소예요 (Cloudflare Pages가 .html → 확장자 없음으로 308 이동)
  const canonical = SITE ? `${SITE}/item/${it.id}` : '';
  // 물건 사진(대표 1장 + 갤러리). 사진이 없으면 대체 화면만 보여주고 사진 출처 캡션은 넣지 않아요.
  const pics = [it.big || it.thumb, ...(it.gallery || [])].filter(Boolean);
  const rows = [
    ['재산 종류', it.prop], ['용도', it.use], [G ? '보관 지역' : '소재지', G ? (place || region) : region],
    ['토지 면적', it.land ? `${it.land.toLocaleString('ko-KR')}㎡ (약 ${Math.round(it.land / 3.3058)}평)` : ''],
    ['건물 면적', it.bld ? `${it.bld.toLocaleString('ko-KR')}㎡ (약 ${Math.round(it.bld / 3.3058)}평)` : ''],
    ['입찰 방식', it.how], ['집행기관', it.org], ['명도 책임', G ? '' : it.evc], ['진행 상태', it.stat]
  ].filter((r) => r[1]);
  const tradeRows = trades.map((t) => `<tr><td>${esc(t.ymd.slice(2).replace(/-/g, '.'))}</td><td>${esc(t.apt || t.use || it.emd || '-')}</td><td>${t.area}㎡ · ${t.floor ?? '-'}층</td><td class="num">${won(t.price)}</td></tr>`).join('');
  const simCards = similar.map((s) => `<a class="mini" href="/item/${esc(s.id)}" data-af="${esc(JSON.stringify({ cat: s.cat, sub: s.sub || '', sd: s.sd || '', sgg: s.sgg || '', emd: s.emd || '', use: s.use || '', min: s.min || 0, appr: s.appr || 0 }))}">${s.thumb ? `<span class="mini-img"><img src="..${esc(s.thumb.replace(/^\.?\/?/, '/'))}" alt="${esc(s.t)}" loading="lazy" onerror="this.parentNode.classList.add('mini-noimg');this.remove()"></span>` : `<span class="mini-img mini-noimg cv cv-${esc(['goods', 'car'].includes(s.cat) ? (s.cat === 'car' ? 'car' : s.sub || 'goods_etc') : s.cat)}"></span>`}<span class="mini-rate">${s.rate ? (s.rate === 100 ? '감정가 그대로' : `감정가의 ${s.rate}%`) : esc(SUB_NAME[s.sub] || CAT_NAME[s.cat])}</span><span class="mini-title">${esc(s.t)}</span><span class="mini-region">${esc([s.sgg, s.emd].join(' '))}</span><span class="mini-price">${won(s.min)}</span></a>`).join('');
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)} | 공매24</title>
<meta name="description" content="${esc(desc)}">
${canonical ? `<link rel="canonical" href="${esc(canonical)}">` : ''}
${it.lowValue ? '<meta name="robots" content="noindex,follow">' : ''}
${canonical ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
  { '@type': 'ListItem', position: 1, name: '공매24', item: SITE + '/' },
  { '@type': 'ListItem', position: 2, name: it.cat === 'goods' || it.cat === 'car' ? '동산·차량 공매' : '부동산 공매', item: SITE + (it.cat === 'goods' || it.cat === 'car' ? '/goods' : '/') },
  { '@type': 'ListItem', position: 3, name: String(title).slice(0, 110), item: canonical }] }).replace(/</g, '\\u003c')}</script>` : ''}
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(it.og ? SITE + it.og : (it.big || it.thumb) ? (SITE + (it.big || it.thumb)) : (SITE ? SITE + '/og.png' : '../og.png'))}">
${it.og ? '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">' : ''}
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#ffffff">
<link rel="manifest" href="../manifest.webmanifest">
<link rel="icon" href="../icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="../icon-192.png">
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" media="print" onload="this.onload=null;this.media='all'"><noscript><link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"></noscript>
<link rel="stylesheet" href="../style.css?v=${ASSET_V}">
</head>
<body class="item-page">
<div class="app">
<div class="topbar">
<a class="icon-btn" href="${G ? '/goods' : '/'}" aria-label="목록으로"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></a>
<span class="topbar-title">${G ? (it.sub === 'heavy' ? '중장비 공매' : isCar ? '차량 공매' : '동산 공매') : '부동산 공매'}</span>
<span class="topbar-actions">
<button class="icon-btn" id="share" aria-label="공유하기"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg></button>
<button class="icon-btn like-btn" id="like" aria-label="관심 등록" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg></button>
</span>
</div>
${demo ? '<div class="demo-bar">지금 보이는 물건은 예시 데이터예요. 인증키를 넣으면 실제 공매 물건으로 바뀌어요.</div>' : ''}
<div class="photo2 cv cv-${esc(['goods', 'car'].includes(it.cat) ? (it.cat === 'car' ? 'car' : it.sub || 'goods_etc') : it.cat)}${G ? ' big' : ''}${pics.length ? '' : ' nopic'}">
<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>
${pics.length ? '' : `<p class="nopic-sum">${esc([catName(it), it.bld ? `건물 ${Math.round(it.bld * 10) / 10}㎡` : it.land ? `${Math.round(it.land * 10) / 10}㎡` : '', G ? '' : [SD_SHORT(it.sd), it.sgg].filter(Boolean).join(' ')].filter(Boolean).join(' · '))}<br><span>이 물건은 사진을 받아 오지 못했어요</span></p>`}
<a class="photo-src" href="${esc(it.url)}" target="_blank" rel="noopener">온비드 원문에서 사진 보기</a>
${pics.length ? (() => {
  // 사진을 억지로 늘리지 않게: 흐린 같은 사진을 배경에 깔고, 원본 비율 그대로 가운데에 보여줘요
  return `<div class="gal" id="gal">${pics.map((p, i) => `<figure class="gal-item"><img class="gal-bg" src="${esc(p)}" alt="${esc(it.t)} 사진 배경" aria-hidden="true" loading="${i ? 'lazy' : 'eager'}"><img class="gal-fg" src="${esc(p)}" alt="${esc(it.t)} 사진 ${i + 1}" loading="${i ? 'lazy' : 'eager'}" onerror="this.closest('figure').remove()"></figure>`).join('')}</div>${pics.length > 1 ? `<span class="gal-count" id="galCount">1 / ${pics.length}</span>` : ''}<span class="gal-src">사진 출처: 온비드</span>`;
})() : ''}
</div>
${pics.length ? PHOTO_CREDIT : ''}

<section class="card-block item-head">
<div class="badges">
<span class="badge">${esc(catName(it))}</span>
${it.prop ? `<span class="badge">${esc(it.prop)} 공매</span>` : ''}
${it.pv ? '<span class="badge badge-blue">수의계약 가능</span>' : ''}
${it.rank ? `<span class="badge badge-hot">온비드 관심 ${it.rank}위</span>` : ''}
<span class="badge badge-red" data-dday="${esc(it.en || '')}">${it.en ? esc(kdate(it.en)) + ' 마감' : '마감일 확인'}</span>
</div>
<h1 class="item-title">${esc(it.t)}</h1>
<p class="muted">${G ? esc(place ? `보관: ${place}` : (it.sd || '')) : esc(it.addr && it.addr !== it.t ? it.addr : region)} ${it.fails ? ` · 유찰 ${it.fails}회` : it.appr && it.min < it.appr ? '' : ' · 첫 회차'}${it.st && new Date(it.st).getTime() > Date.now() ? ` · 입찰 시작 ${esc(kdate(it.st))}` : ''}</p>
<div class="price-box">
<div class="price-main">
<div><span class="muted small">최저 입찰가</span><strong class="price-big">${won(it.min)}</strong></div>
${it.rate ? `<span class="rate-pill ${it.rate <= 50 && !isTrap(it) ? 'hot' : ''}">감정가의 ${it.rate}%</span>` : ''}
</div>
<div class="grid2">
<div><span class="muted small">감정가</span><b>${it.appr ? won(it.appr) : '비공개'}</b></div>
<div><span class="muted small">감정가보다</span><b class="${apprCmp(it) != null && apprCmp(it) < 0 ? 'benefit' : ''}">${apprCmp(it) == null ? '-' : apprCmp(it) < 0 ? won(it.appr - it.min) + ' 낮음' : apprCmp(it) === 0 ? '감정가 그대로' : won(it.min - it.appr) + ' 높음'}</b></div>
<div><span class="muted small">입찰 기간</span><b>${it.st || it.en ? `<span class="nw">${kdate(it.st)}</span> ~ <span class="nw">${kdate(it.en)}</span>` : '온비드 공고 확인'}</b></div>
<div><span class="muted small">마감까지</span><b id="countdown">${it.en ? esc(kdate(it.en)) : '온비드 확인'}</b></div>
</div>
${(() => { const ks = keySpecs(it, place); return ks.length ? `<dl class="key-specs" aria-label="핵심 정보">${ks.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''; })()}
</div>
${bidRange(it)}
${recentDeals(it)}
${it.next && it.next.length ? `<div class="rounds" aria-label="회차별 최저 입찰가"><b class="rounds-h">회차별 최저 입찰가</b>${roundsChart(it)}<div class="rounds-row">${it.appr ? `<div class="rd past"><span>감정가</span><b>${won(it.appr)}</b></div>` : ''}<div class="rd now"><span>지금 · ${esc(kdate(it.en).replace(/\s.*$/, ''))}</span><b>${won(it.min)}</b>${it.rate ? `<em>${it.rate}%</em>` : ''}</div>${it.next.slice(0, 2).map((n) => `<div class="rd"><span>유찰 시 · ${esc(kdate(n.en).replace(/\s.*$/, ''))}</span><b>${won(n.min)}</b>${n.rate ? `<em>${n.rate}%</em>` : ''}</div>`).join('')}</div><small>유찰되면 이 일정·가격으로 다시 나와요.</small></div>` : ''}
${(() => { const ls = insightLines(it); return ls.length ? `<section class="insight" aria-label="이 물건 해설"><b class="insight-k">공매24 해설</b><ul>${ls.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></section>` : `<p class="plain">${esc(plainSummary(it))}</p>`; })()}
${whyCard(it)}
<details class="glossary"><summary>이 말이 무슨 뜻이에요?</summary>
<dl>
<div><dt>감정가</dt><dd>전문 감정평가사가 매긴 물건의 값이에요. 시세와 다를 수 있어요.</dd></div>
<div><dt>최저 입찰가</dt><dd>이번 회차에 입찰할 수 있는 가장 낮은 금액이에요. 이보다 낮게 쓰면 무효예요.</dd></div>
<div><dt>유찰</dt><dd>아무도 입찰하지 않아 팔리지 않은 거예요. 유찰될 때마다 최저 입찰가가 내려가요.</dd></div>
${G ? '<div><dt>인도</dt><dd>낙찰 뒤 대금을 다 내고 물건을 넘겨받는 일이에요. 보통 보관 장소에서 직접 받아 와요.</dd></div>' : '<div><dt>명도</dt><dd>낙찰 뒤 살고 있는 사람을 내보내고 집을 넘겨받는 일이에요.</dd></div>'}
<div><dt>수의계약</dt><dd>입찰 없이 정해진 가격에 바로 계약할 수 있는 상태예요.</dd></div>
</dl><p class="small"><a href="/guides/gongmae-glossary">공매 용어 40개 더 보기</a></p></details>
</section>

<section class="card-block" id="riskSec">
<h2>위험 신호</h2>
${risks.length ? `<ul class="risks">${risks.map(([h, d]) => { const gs = riskGuide(h); return `<li><b>${esc(h)}</b><span>${esc(d)}</span>${gs ? `<a class="risk-guide" href="/guides/${gs}">가이드: ${esc(GUIDES[gs])} →</a>` : ''}</li>`; }).join('')}</ul>` : `<p class="ok-line">데이터상 눈에 띄는 위험 신호는 없어요. 그래도 ${G ? '공고문의 물건 상태·인도 조건은' : '공고문과 등기부는'} 꼭 확인하세요.</p>`}
</section>
<section class="card-block push-item" id="pushItemBox">
<div class="push-head"><b>결과·가격 알림</b><span class="push-free">무료</span></div>
<p class="muted small">얼마에 팔렸는지(낙찰 결과), 값 내림, 마감 하루 전을 알려 드려요. 아이폰은 이메일로.</p>
<button type="button" class="btn-outline" id="pushItem" data-id="${esc(it.id)}" aria-pressed="false">얼마에 팔렸는지·값 내림 알려줘</button>
<span class="muted small push-msg" id="pushItemMsg" hidden></span>
</section>
${G ? '' : bldCard(it)}
${it.lowValue ? '' : '<!--AD:item_mid-->'}

${G ? goodsCards(it, kw, place) : ''}

${isTrap(it) ? (G ? `<section class="card-block trap"><b>값이 많이 내려온 이유를 먼저 확인하세요</b><p class="muted small">${it.rate != null ? `감정가의 ${it.rate}%까지 내려온 물건이에요.` : '지분이나 일부만 파는 물건이에요.'} ${it.sub === 'right' ? '권리는 실제로 얼마를 회수할 수 있는지 따져야 해요.' : '동산은'} 상태가 나쁘거나 등록·폐기·사용 제한 같은 조건이 붙어 있는 경우가 있어요. 공고문의 유의사항과 사진을 먼저 확인하세요.</p></section>` : `<section class="card-block trap"><b>숨은 조건 가능성이 큰 물건이에요</b><p class="muted small">값이 감정가보다 지나치게 낮거나 지분·토지만·건물만 파는 표현이 있어요. 이런 물건은 시세 비교와 낙찰가 예측이 맞지 않아 보여드리지 않아요. 공고문의 유의사항을 먼저 확인하세요.</p></section>`) : ''}
${!G && !isTrap(it) && it.rr && it.rr.n >= 5 && it.appr && it.min && it.appr * it.rr.med / 100 >= it.min ? `<section class="card-block">
<h2>얼마에 낙찰될까?</h2>
<p class="muted small">최근 2주 ${esc(it.sd)} ${esc(CAT_NAME[it.cat])} 공매 ${it.rr.n}건은 감정가의 <b>${it.rr.med}%</b>(중간값)에 낙찰됐어요.</p>
<div class="compare">
<div><span class="muted small">이 비율이면</span><b>${won(it.appr * it.rr.med / 100)}</b></div>
<div><span class="muted small">최저가보다</span><b class="orange">${won(it.appr * it.rr.med / 100 - it.min)} 높음</b></div>
</div>
<p class="note">같은 지역·종류의 최근 낙찰 결과 중간값이에요. 물건마다 사정이 달라 실제 낙찰가는 크게 다를 수 있어요.</p>
</section>` : ''}

${it.mkt && !isTrap(it) ? `<section class="card-block" id="mktSec">
<h2>${it.mkt.est ? '주변 시세와 비교' : '같은 단지 시세와 비교'}</h2>
<p class="muted small">${it.mkt.est ? `${String(it.mkt.scope).startsWith('sigungu') ? `같은 시·군·구(${esc(it.sgg)})` : `같은 동(${esc(it.emd)})`} ${esc(KIND_NAME[it.mkt.kind] || '')} 최근 ${String(it.mkt.scope).startsWith('sigungu6') ? 6 : 3}개월 실거래 ${it.mkt.n}건${it.mkt.scope === 'sigungu6w' ? '(면적이 꽤 다른 거래까지 포함)' : it.mkt.scope === 'sigungu6a' ? '(면적·주용도가 다른 상업·업무용 거래까지 포함, 오차가 클 수 있어요)' : ''}의 ㎡당 중간값(${won(it.mkt.ppm)}/㎡ · 평당 ${won(it.mkt.ppm * 3.3058)}) × 이 물건 ${it.mkt.area}㎡로 낸 추정값이에요.` : `같은 단지(${esc(it.mkt.apt || it.emd)}) 비슷한 면적(${Math.round(it.bld * 10) / 10}㎡ 안팎)의 최근 3개월 실거래 ${it.mkt.n}건 기준이에요.`}</p>
<div class="compare">
<div><span class="muted small">${it.mkt.est ? '주변 시세(추정)' : '실거래 중간값'}</span><b>${won(it.mkt.med)}</b></div>
<div><span class="muted small">최저 입찰가는</span><b class="${it.mkt.ratio <= 80 ? 'orange' : ''}">시세의 ${it.mkt.ratio}%</b></div>
</div>
<table class="trades"><thead><tr><th>거래일</th><th>${it.mkt.est ? '이름·용도' : '단지'}</th><th>면적·층</th><th class="num">거래가</th></tr></thead><tbody>${tradeRows}</tbody></table>
<p class="note">${it.mkt.est ? '위치·층·건물 상태에 따라 실제 값은 크게 다를 수 있어요. 참고용 추정이에요.' : '공매 물건과 같은 단지라는 보장은 없어요. 면적 기준(전용·공급)이 다를 수 있으니 참고만 하세요.'}</p>
</section>` : ''}

${(it.cat === 'goods' || it.cat === 'car') && !['right', 'stock'].includes(it.sub) ? (() => {
  const k = keywordOf(it);
  const isCar = isCarIt(it);
  const usedQ = encodeURIComponent(isCar ? `${k.model} ${k.year ? k.year + '년식 ' : ''}중고차 시세` : `${k.kw} 중고 시세`);
  const newQ = encodeURIComponent(k.kw);
  const confirmed = it.cat === 'car' ? !k.generic : (!!k.code || it.sub === 'gold');
  return `<section class="card-block" id="mktSec">
<h2>시장에선 얼마일까?</h2>
${confirmed ? `<p class="muted small">${isCar ? '공고의 차종·연식으로 찾았어요' : it.sub === 'gold' && !k.code ? '공고의 품목·중량으로 찾았어요' : '공고에 적힌 제품번호로 찾았어요'}: <b>${esc(isCar ? `${k.model}${k.year ? ' · ' + k.year + '년식' : ''}` : k.kw)}</b></p>
${it.newp && !isCar ? `<div class="compare"><div><span class="muted small">새 제품 가격(네이버 쇼핑)</span><b>${won(it.newp)}</b></div><div><span class="muted small">공매 최저가는</span><b class="orange">새 제품의 ${Math.round((it.min || 0) / it.newp * 100)}%</b></div></div>
<p class="note">같은 검색어로 찾은 새 상품 최저가 5개의 중간값이에요. 상태·구성품이 다를 수 있어요.</p>` : ''}
<div class="link-row">
<a class="btn-outline" href="https://search.naver.com/search.naver?query=${usedQ}" target="_blank" rel="noopener">${isCar ? '중고차 시세 보기' : '중고 시세 보기'}</a>
${isCar ? '' : `<a class="btn-outline" href="https://search.shopping.naver.com/search/all?query=${newQ}" target="_blank" rel="noopener">새 제품 가격 보기</a>`}
</div>` : `<p class="plain">공고에 제품번호(모델번호)가 없어서 시세를 자동으로 보여드리지 않아요. 비슷해 보이는 다른 제품 가격이 섞이면 판단을 그르칠 수 있거든요.</p>
<p class="muted small">온비드 원문의 사진·상세 설명에서 제품번호를 확인했다면 아래에 넣어 바로 찾아보세요.</p>
<label class="input-row sm" for="codeIn"><input id="codeIn" type="text" autocomplete="off" placeholder="예: 126610LN, SM-S928N"></label>
<div class="link-row" id="codeLinks" hidden>
<a class="btn-outline" id="codeUsed" href="#" target="_blank" rel="noopener">중고 시세 보기</a>
<a class="btn-outline" id="codeNew" href="#" target="_blank" rel="noopener">새 제품 가격 보기</a>
</div>
<div class="link-row"><a class="btn-outline" href="${esc(it.url)}" target="_blank" rel="noopener">온비드 원문에서 제품번호 확인</a></div>`}
<p class="note">외부 사이트로 이동해요. 공매24는 중고거래 사이트의 정보를 수집하지 않아요.</p>
</section>`;
})() : ''}


${noticeSection(it)}
${guideSection(it)}

${G ? (() => {
  const gd = goodsGuide(it, kw);
  if (!gd) return '<details class="card-block fold" id="maxbid"><summary><h2>얼마까지 쓰면 될까?</h2></summary><p class="muted small">최저 입찰가가 공개되지 않은 물건이라 가이드를 만들 수 없어요. 온비드 원문을 확인하세요.</p>';
  const max = Math.max(...gd.lines.map((l) => l.v));
  return `<details class="card-block fold" id="maxbid" open>
<summary><h2>얼마까지 쓰면 될까?</h2><span class="muted small">이 물건 기준 가이드</span></summary>
<div class="guide-range"><span>가이드 입찰가</span><b>${won(gd.lo)}${gd.hi && gd.hi > gd.lo ? ` ~ ${won(gd.hi)}` : ''}</b><small>${gd.hot ? '비슷한 물건이 최근 감정가보다 높게 팔렸지만, 감정가를 넘겨 쓰는 건 권하지 않아요' : gd.hi && gd.hi > gd.lo ? '이 범위 안에서 쓰는 걸 권해요' : gd.lo === it.min ? '최저 입찰가 근처에서 쓰는 걸 권해요' : '이 금액 근처에서 쓰는 걸 권해요'}</small></div>
<ul class="ladder2">${gd.lines.sort((a, b) => a.v - b.v).map((l) => `<li class="l-${l.k}"><div class="ld-top"><span>${esc(l.label)}</span><b>${won(l.v)}</b></div><div class="ld-bar"><i style="width:${Math.max(4, Math.round(l.v / max * 100))}%"></i></div><small>${esc(l.sub)}</small></li>`).join('')}</ul>
<div class="guide-why"><b>${esc(gd.note[0])}</b><p>${esc(gd.capUsed ? gd.note[1] : gd.note[1].replace(/\s*(그래서 )?새 제품 가격의 \d+%[^.]*\.\s*$/, ''))}</p></div>
<p class="note">가이드는 최저 입찰가, 같은 종류 물건의 최근 낙찰가율, 새 제품 가격, 감정가로 계산한 참고값이에요. 낙찰이나 수익을 보장하지 않아요.${gd.carFee ? ' 차량은 이전등록비(약 7%)를 뺀 값을 상한으로 계산했어요.' : ''}</p>
<script type="application/json" id="guide-data">${JSON.stringify({ lo: gd.lo, hi: gd.hi })}</script>`;
})() : `<details class="card-block fold" id="maxbid" open>
<summary><h2>얼마까지 써도 될까?</h2><span class="muted small">${G ? '시세만 넣으면 계산돼요' : '최대 입찰가 거꾸로 계산'}</span></summary>
<p class="muted small">${G ? '되팔거나 새로 살 때 가격에서 원하는 이익과 비용을 빼고, 손해 보지 않는 최대 입찰가를 계산해요.' : '팔 때 예상 가격에서 비용과 원하는 이익을 빼고, 손해 보지 않는 최대 입찰가를 거꾸로 계산해요.'}</p>
<div class="form-grid">
<label>${G ? (isCar ? '중고차 시세' : '중고 시세') : '예상 매도가(시세)'}<span class="input-row sm"><input id="mbSell" type="number" inputmode="numeric" min="0" step="${G ? 1 : 100}"><span>만원</span></span></label>
<label>원하는 이익<span class="input-row sm"><input id="mbProfit" type="number" inputmode="decimal" min="0" max="50" step="1"><span>%</span></span></label>
${G ? (isCar ? `<label>이전등록비(취득세 등)<span class="input-row sm"><input id="mbTax" type="number" inputmode="decimal" min="0" max="15" step="0.1"><span>%</span></span></label>
<label>수리·탁송비<span class="input-row sm"><input id="mbRepair" type="number" inputmode="numeric" min="0" step="10"><span>만원</span></span></label>` : `<label>운반·수리비<span class="input-row sm"><input id="mbRepair" type="number" inputmode="numeric" min="0" step="1"><span>만원</span></span></label>`) : `<label>취득세 등 세금<span class="input-row sm"><input id="mbTax" type="number" inputmode="decimal" min="0" max="15" step="0.1"><span>%</span></span></label>
<label>등기·법무비<span class="input-row sm"><input id="mbFee" type="number" inputmode="decimal" min="0" max="5" step="0.1"><span>%</span></span></label>
<label>수리비<span class="input-row sm"><input id="mbRepair" type="number" inputmode="numeric" min="0" step="100"><span>만원</span></span></label>
<label>명도·이사비<span class="input-row sm"><input id="mbEvict" type="number" inputmode="numeric" min="0" step="100"><span>만원</span></span></label>`}
</div>
<div class="maxbid-result" id="mbResult"></div>
<p class="note">${G ? (isCar ? '차량 취득세는 차종·용도에 따라 달라요. 기본값 7%는 대략적인 출발점이에요.' : '동산은 보통 취득세·등기비가 없지만 공고문의 부가세·수수료 조건을 꼭 확인하세요.') : '세율은 물건 종류·보유 주택 수·지역에 따라 달라져요. 기본값은 대략적인 출발점일 뿐이니 본인 상황에 맞게 바꾸세요. 세금은 세무사, 권리관계는 법무사 확인을 권해요.'}</p>
`}
<h3 class="sub-h">희망 입찰가로 계산해 보기</h3>
<p class="muted small">희망 입찰가를 넣으면 입찰 보증금(10%)·예상 취득세·시세 대비 차익을 바로 계산해요.</p>
<label class="input-row" for="bid"><input id="bid" type="number" inputmode="numeric" min="0" step="100"><span>만원</span></label>
<div class="chips" id="quick"></div>
<div class="verdict" id="verdict"></div>
<div class="grid2 stat-grid">
<div class="stat"><span class="muted small">감정가 대비</span><b id="vsAppr">-</b></div>
${it.mkt ? '<div class="stat"><span class="muted small">시세 대비</span><b id="vsMkt">-</b></div>' : ''}
<div class="stat"><span class="muted small">입찰보증금(10%)</span><b id="deposit">-</b></div>
<div class="stat"><span class="muted small">예상 취득세</span><b id="bidTax">-</b></div>
${it.mkt && !isTrap(it) ? '<div class="stat"><span class="muted small">시세 대비 예상 차익</span><b id="bidGain">-</b></div>' : ''}
</div>
<p class="note">보증금은 압류재산 공매 기준(입찰가의 10%)으로 계산했어요. 취득세는 ${G ? (isCar ? '비영업용 승용차 7%' : '동산은 보통 없어 0%(부가세는 공고 확인)') : (it.cat === 'home' ? '주택 1주택 기준 1.1~3.3%(가격 구간별)' : '상가·토지 등 4.6%')}로 잡은 간이 계산이에요. 보유 주택 수·지역·용도에 따라 달라지니 세금은 세무사, 권리관계는 법무사 확인을 권해요.</p>
</details>

${!['goods', 'car'].includes(it.cat) && (it.lat || it.addr) ? `<section class="card-block" id="locBox">
<h2>위치</h2>
<p class="muted small">${esc(it.addr || [it.sd, it.sgg, it.emd].filter(Boolean).join(' '))}</p>
${it.lat ? `<button class="mini-btn" type="button" id="locBtn" data-lat="${it.lat}" data-lng="${it.lng}">지도로 위치 보기</button>
<div id="locMap" class="loc-map" hidden></div>
<p class="muted small" id="locNote" hidden></p>` : '<p class="muted small">지도 좌표를 아직 찾지 못했어요. 아래 \'입찰 준비 도우미\'의 지도 링크로 확인하세요.</p>'}
</section>` : ''}

<section class="card-block">
<h2>물건 정보</h2>
<dl class="info">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
</section>

<details class="card-block fold">
<summary><h2>입찰 준비 도우미</h2><span class="accent small" id="checkCount">0 / 0</span></summary>
<p class="muted small">단계마다 바로 가는 버튼을 눌러 확인하고, 끝낸 단계는 체크해 두세요. 이 기기에 저장돼요.</p>
<div class="prep" id="checks"></div>
</details>

${it.lowValue ? '' : '<!--AD:item_end-->'}
${similar.length ? `<section class="card-block no-pad-x"><h2 class="pad-x">비슷한 물건</h2><div class="scroller">${simCards}</div></section>` : ''}
${it._coll ? `<a class="coll-link" href="${esc(it._coll.href)}"><span>${esc(it._coll.name)}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></a>` : ''}
${it._theme ? `<a class="coll-link" href="${esc(it._theme.href)}"><span>${esc(it._theme.name)}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></a>` : ''}
${!G && it.sd && it.sgg ? `<section class="card-block sub-area"><h2>${esc(it.sgg)} 새 공매 알림</h2><p class="muted small">이 동네에 새 물건이 올라오면 알려 드려요. 무료, 언제든 끌 수 있어요.</p><button type="button" class="btn-outline cond-alert" data-cond='${esc(JSON.stringify({ sggs: [`${SD_SHORT(it.sd)}|${it.sgg}`] }))}' data-label="${esc(it.sgg)} 새 공매">${esc(it.sgg)} 새 물건 알림 받기</button><p class="cond-msg" role="status" hidden></p></section>` : ''}
${it._area ? `<a class="coll-link" href="${esc(it._area.href)}"><span>${esc(it._area.name)} 모두 보기</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></a>` : ''}

<a class="coll-link" href="/report"><span>이번 주 주목할 공매</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></a>
<a class="coll-link" href="/stats/weekly"><span>지난주 공매 낙찰 통계</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></a><a class="coll-link" href="/stats/year"><span>최근 1년 공매 낙찰 통계·월별 추이</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></a>

<p class="disclaimer">출처: 한국자산관리공사 온비드, 국토교통부 실거래가 공개시스템(공공데이터포털). 데이터 기준 ${esc(kdate(updatedAt))}. 정보에 오류가 있을 수 있으니 입찰 전 반드시 온비드 원문 공고를 확인하세요. 계산 결과는 참고용이며 낙찰이나 수익을 보장하지 않아요.<br><a href="/c/">지역·종류별 모아보기</a> · <a href="/about">사이트 소개·문의</a> · <a href="/terms">이용약관·면책</a> · <a href="/privacy">개인정보처리방침</a></p>
${SRC_KO}

<div class="bottom-bar">
<button class="bb-share" id="share2" type="button" aria-label="공유하기"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg><span>공유</span></button>
<button class="bb-share bb-like" id="like2" type="button" aria-pressed="false" aria-label="관심 등록"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg><span>관심</span></button>
<a class="btn-primary bb-go" href="${esc(it.url)}" target="_blank" rel="noopener"><span>온비드에서 입찰하기</span>${it.min ? `<small>최저 ${won(it.min)}</small>` : ''}</a>
</div>
</div>
<div class="toast" id="toast" role="status" aria-live="polite"></div>
<script type="application/json" id="item-data">${JSON.stringify({ id: it.id, t: it.t, cat: it.cat, sub: it.sub || '', sd: it.sd || '', sgg: it.sgg || '', emd: it.emd || '', use: it.use || '', appr: it.appr, min: it.min, st: it.st, en: it.en, mkt: it.mkt || null, trap: !!isTrap(it), lat: it.lat || null, lng: it.lng || null, addr: ['goods', 'car'].includes(it.cat) ? '' : (it.addr || [it.sd, it.sgg, it.emd].filter(Boolean).join(' ')), place: placeOf(it), url: it.url }).replace(/</g, '\\u003c')}</script>
<script src="../cal.js?v=${ASSET_V}" defer></script>
<script src="../afford-calc.js?v=${ASSET_V}" defer></script>
<script src="../push.js?v=${ASSET_V}" defer></script>
<script src="../item.js?v=${ASSET_V}" defer></script>
</body>
</html>`;
}

// ---------- 지도 좌표 · 알림용 변화 기록 ----------
// 온비드 물건명(addr)은 보통 '서울특별시 종로구 효제동 264, 265-7…'처럼 지번으로 시작해요.
// 지번 부분만 잘라 카카오 주소 검색에 물어보고, 결과를 .cache/geo.json에 모아 둡니다.
// 이 표는 dist/data/geo.json으로도 사이트에 실어서, 깃헙 캐시가 비어 있는 날에도 다음 빌드가 이 표를 먼저 읽고
// 주소를 다시 묻지 않게 해요 (주소를 물을 때마다 KV에 쓰기가 생겨 하루 한도를 넘기던 문제를 막습니다).
function geoQuery(it) {
  const a = String(it.addr || '').replace(/\s+/g, ' ').trim();
  const m = a.match(/^((서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충청|충북|충남|전라|전북|전남|경상|경북|경남|제주)\S*(\s+\S+?(시|군|구|읍|면|동|리|가|로|길))+\s+(산\s*)?\d+(-\d+)?)/);
  return m ? m[1].trim() : '';
}

async function attachGeo(listed) {
  const file = path.join(CACHE, 'geo.json');
  let cache = {};
  try { cache = JSON.parse(await fs.readFile(file, 'utf8')) || {}; } catch { cache = {}; }
  // ① 지난 배포에 실린 좌표표(/data/geo.json)를 먼저 받아 옵니다 (깃헙 캐시가 비었을 때의 안전망)
  try {
    const res = await fetch(`${SITE}/data/geo.json`, { headers: { 'Cache-Control': 'no-cache' } });
    if (res.ok) {
      const live = await res.json();
      let added = 0, seen = 0;
      if (live && typeof live === 'object') for (const [k, v] of Object.entries(live)) {
        // 좌표를 못 찾았던 주소(0)는 다시 한 번 물어볼 수 있게 넘겨요
        if (Array.isArray(v)) {
          seen++;
          if (!(k in cache)) { cache[k] = v; added++; }
        }
      }
      if (added) log(`지도 좌표: 지난 배포 좌표표에서 ${added}건 채움 (합계 ${Object.keys(cache).length}개)`);
      else log(`지도 좌표: 지난 배포 좌표표 ${seen}건 확인 (새로 채울 것 없음)`);
    }
  } catch (e) { log('지도 좌표: 지난 배포 좌표표를 못 읽음', e.message); }
  const re = listed.filter((it) => it.cat !== 'goods' && it.cat !== 'car');
  const pend = [];
  for (const it of re) {
    const q = geoQuery(it);
    if (!q) continue;
    it._geoq = q;
    if (!(q in cache) && !pend.includes(q)) pend.push(q);
  }
  const MAX = Number(process.env.GEO_MAX_CALLS || 3000);
  const uniq = pend.slice(0, MAX);
  // 한 번에 많은 주소를 채워야 할 때(캐시가 빈 날)는 KV에 쓰지 않고 좌표표로만 남겨요
  const nokv = uniq.length > 60;
  if (nokv) log(`지도 좌표: 새 주소 ${uniq.length}건은 좌표표로만 채우고 KV에는 쓰지 않아요`);
  let asked = 0;
  for (let i = 0; i < uniq.length; i += 25) {
    const part = uniq.slice(i, i + 25);
    try {
      const res = await fetch(`${SITE}/api/geo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ q: part, nokv })
      });
      if (!res.ok) { log('지도 좌표: 주소 변환 통로 응답', res.status); break; }
      const j = await res.json();
      for (const q of part) { const v = j.r && j.r[q]; cache[q] = Array.isArray(v) ? v : 0; asked++; }
    } catch (e) {
      log('지도 좌표: 주소 변환 실패', e.message);
      break;
    }
  }
  let hit = 0;
  for (const it of re) {
    if (!it._geoq) continue;
    const v = cache[it._geoq];
    if (Array.isArray(v) && v.length === 2) { it.lat = Math.round(v[0] * 1e5) / 1e5; it.lng = Math.round(v[1] * 1e5) / 1e5; hit++; }
    delete it._geoq;
  }
  try { await fs.mkdir(CACHE, { recursive: true }); await fs.writeFile(file, JSON.stringify(cache)); } catch { /* 캐시를 못 써도 빌드는 계속 */ }
  // ② 좌표표를 사이트에 실어 둡니다 (다음 빌드·다른 실행이 이 파일을 먼저 읽어요)
  try {
    await fs.mkdir(path.join(DIST, 'data'), { recursive: true });
    await fs.writeFile(path.join(DIST, 'data', 'geo.json'), JSON.stringify(cache));
  } catch (e) { log('지도 좌표: 좌표표 쓰기 실패', e.message); }
  log(`지도 좌표: 부동산 ${re.length}건 중 ${hit}건 (새로 물어본 주소 ${asked}건, 캐시 ${Object.keys(cache).length}개)`);
}

// 새로 올라온 물건(지난 빌드에 없던 id)과 값이 내려간 물건(최저가 하락)을 record로 남겨요.
// 이 파일을 웹 푸시 발송기(/api/push-send)가 읽어 구독자에게 알려줍니다.
async function writeChanges(items, listed) {
  const file = path.join(CACHE, 'prev-min.json');
  let prev = null;
  try { prev = JSON.parse(await fs.readFile(file, 'utf8')); } catch { prev = null; }
  const now = { generatedAt: new Date().toISOString(), news: [], drops: [] };
  const cur = {}, curKey = {};
  const pick = (it) => ({ id: it.id, t: it.t, min: it.min, prev: undefined, rate: it.rate, cat: it.cat, sub: it.sub || '', sd: it.sd, sgg: it.sgg, emd: it.emd, en: it.en, use: it.use || '', fails: it.fails || 0 });
  for (const it of items) if (it.min != null) { cur[it.id] = it.min; if (it.key) curKey[it.id] = it.key; }
  if (prev && prev.min && (prev.v === 1 || prev.v === 2)) {
    // 지난 빌드의 같은 물건(관리번호) 목록: 유찰되면 '다음 회차'가 새 id로 올라와서, 관리번호로 이어 줘요
    const byKey = {};
    if (prev.key) for (const [id, k] of Object.entries(prev.key)) { if (typeof prev.min[id] === 'number') (byKey[k] = byKey[k] || []).push(id); }
    const seenDrop = new Set(), listedSet = new Set(listed.map((x) => x.id));
    for (const it of items) {
      if (it.min == null || ['right', 'stock'].includes(it.sub)) continue;
      const p = prev.min[it.id];
      if (typeof p === 'number') {
        if (it.min < p) { const r = pick(it); r.prev = p; now.drops.push(r); seenDrop.add(it.id); }
        continue;
      }
      // 처음 보는 id인데 같은 관리번호의 예전 회차가 더 비쌌으면: 다음 회차로 값이 내려가 다시 나온 것
      const olds = (it.key && byKey[it.key]) || [];
      const higher = olds.filter((oid) => oid !== it.id && prev.min[oid] > it.min);
      if (higher.length && !seenDrop.has(it.id)) {
        const r = pick(it); r.prev = Math.max(...higher.map((oid) => prev.min[oid])); r.from = higher.slice(0, 5); now.drops.push(r); seenDrop.add(it.id);
        continue;
      }
      // 조건 알림(동네·종류)은 목록 밖 물건도 맞춰 봐요. 위험 물건(지분·권리)은 빼요
      if (!it.trap) now.news.push(pick(it));
    }
  }
  // 마감 하루 전 알림용: 12~30시간 뒤 마감하는 물건 (발송기가 관심 물건만 골라 한 번씩 보내요)
  const tNow = Date.now();
  now.soon = items.filter((it) => { const e = it.en ? new Date(it.en).getTime() : 0; return e > tNow + 12 * 3600e3 && e < tNow + 30 * 3600e3; })
    .map((it) => ({ id: it.id, t: it.t, min: it.min, en: it.en })).slice(0, 3000);
  // 처음 켜는 날(지난 기록 없음)에는 수천 건이 한꺼번에 알림으로 가지 않게, 기준만 저장하고 넘어가요
  now.news = now.news.slice(0, 800);
  now.drops = now.drops.slice(0, 300);
  try {
    await fs.mkdir(path.join(DIST, 'data'), { recursive: true });
    await fs.writeFile(path.join(DIST, 'data', 'changes.json'), JSON.stringify(now));
    await fs.mkdir(CACHE, { recursive: true });
    await fs.writeFile(file, JSON.stringify({ v: 2, at: now.generatedAt, min: cur, key: curKey }));
  } catch (e) { log('알림용 변화 기록 실패', e.message); }
  log(`알림용 변화: 새 물건 ${now.news.length}건, 값 내려간 물건 ${now.drops.length}건`);
}

// ---------- 메인 ----------
async function copyDir(src, dst) {
  await fs.mkdir(dst, { recursive: true });
  for (const e of await fs.readdir(src, { withFileTypes: true })) {
    const s = path.join(src, e.name);
    const d = path.join(dst, e.name);
    if (e.isDirectory()) await copyDir(s, d); else await fs.copyFile(s, d);
  }
}

async function main() {
  // 날짜별 캐시 파일(네이버 새 제품가)은 사흘 지나면 지워요 (캐시를 날짜를 넘겨 이어 쓰기 때문)
  { const cut = kstNow().toISOString().slice(0, 10).replace(/-/g, '') - 3;
    for (const f of await fs.readdir(CACHE).catch(() => [])) { const m = f.match(/^naver-(\d{8})\.json$/); if (m && Number(m[1]) < cut) await fs.rm(path.join(CACHE, f), { force: true }); } }
  const demo = !KEY;
  let items;
  if (demo) {
    log('인증키가 없어 예시 데이터로 만듭니다.');
    items = sampleItems();
  } else {
    items = await fetchListSafe(RLST_URL, 're');
    if (GOODS_URL) { try { items.push(...(await fetchListSafe(GOODS_URL, 'goods'))); } catch (e) { log('동산 목록 실패', e.message); } }
    if (CAR_URL) { try { items.push(...(await fetchListSafe(CAR_URL, 'car'))); } catch (e) { log('차량 목록 실패', e.message); } }
  }

  // 지금 입찰 가능한 물건만 (마감 지난 것 제외)
  const now = Date.now();
  const seen = new Set();
  items = items.filter((it) => {
    if (seen.has(it.id)) return false;
    seen.add(it.id);
    if (it.en && new Date(it.en).getTime() < now) return false;
    return !/마감|낙찰|유찰|취소/.test(it.stat) || it.pv;
  });
  // 값이 말이 안 되는 물건(최저가가 감정가의 1.5배 초과)은 빼요
  items = items.filter((it) => !(it.appr && it.min && it.min > it.appr * 1.5));
  // 같은 물건의 여러 회차는 가장 먼저 마감하는 회차 하나만 남기고, 나머지는 '다음 회차'로 붙여요
  {
    const byKey = new Map();
    for (const it of items) { const k = it.key || it.id; if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push(it); }
    items = [];
    for (const arr of byKey.values()) {
      arr.sort((a, b) => (a.en || '9').localeCompare(b.en || '9'));
      const head = arr[0];
      // 다음 회차는 '날짜가 있고, 지금보다 뒤에 마감하고, 값이 더 낮은 것'만 (유찰되면 값이 내려가야 맞아요. 날짜 없는·더 비싼 항목은 다른 물건이거나 지난 정보)
      const nx = arr.slice(1).filter((x) => x.en && head.en && x.en > head.en && x.min > 0 && head.min > 0 && x.min < head.min);
      if (nx.length) head.next = nx.slice(0, 3).map((x) => ({ en: x.en, min: x.min, rate: x.rate }));
      items.push(head);
    }
  }
  if (!demo && items.length === 0) throw new Error('API에서 받은 물건이 0건이에요. 이전 배포를 유지하기 위해 중단합니다.');
  if (process.env.SHOW_PHOTOS === '0') for (const it of items) it.src = '';
  const recent = (iso) => iso && now - new Date(iso).getTime() < 48 * 3600e3 && new Date(iso).getTime() <= now;
  for (const it of items) if (it.isNew === undefined) it.isNew = Boolean(recent(it.st) || recent(it.mod));
  // 입찰 마감이 가까운 물건만 (기본 45일). 너무 먼 물건과 파일 수 한도(Cloudflare 2만 개)를 함께 관리해요.
  const WINDOW = Number(process.env.WINDOW_DAYS || 45) * 864e5;
  const PAGE_MAX = Number(process.env.PAGE_MAX || 15000);
  if (!demo) {
    // 동산·차량은 사이트의 주인공이라 기간 제한 없이 모두 남기고, 부동산만 마감 45일 이내·개수 제한을 둬요
    const isG = (it) => it.cat === 'goods' || it.cat === 'car';
    const goodsAll = items.filter(isG);
    let reAll = items.filter((it) => !isG(it) && (it.pv || !it.en || new Date(it.en).getTime() - now <= WINDOW));
    const roomRe = Math.max(0, PAGE_MAX - goodsAll.length);
    if (reAll.length > roomRe) reAll = reAll.sort((a, b) => (a.en || '9').localeCompare(b.en || '9')).slice(0, roomRe);
    items = [...goodsAll, ...reAll];
    log(`동산·차량 ${goodsAll.length}건, 부동산 ${reAll.length}건`);
  }
  log(`정리된 물건 ${items.length}건`);
  // 유찰 횟수 보정(2026-12-30): 온비드 자료에 유찰 횟수가 비어 있거나 적게 오는 물건이 있어요(감정가 30%인데 '첫 회차'로 보임).
  // 결과 보관소에 남은 같은 물건(관리번호와 감정가가 같음)의 유찰 회차 수가 더 많으면 그 수를 써요. 새 데이터 호출 없음.
  if (!demo) try {
    const old = JSON.parse(await fs.readFile(path.join(CACHE, 'archive.json'), 'utf8'));
    const cnt = new Map();
    for (const [id, a] of Object.entries(old)) {
      if (!a.r || !a.r[4] || !a.ap) continue;
      const k = `${id.split('_')[0]}|${a.ap}`; if (!cnt.has(k)) cnt.set(k, new Set()); cnt.get(k).add(id);
    }
    let nF = 0;
    for (const it of items) {
      const c = it.appr && cnt.get(`${it.id.split('_')[0]}|${it.appr}`); if (!c) continue;
      const n = c.size - (c.has(it.id) ? 1 : 0);
      if (n > (it.fails || 0)) { it.fails = n; nF++; }
    }
    log(`유찰 횟수 보정: ${nF}건 (결과 보관소 기록 기준)`);
  } catch (e) { log('유찰 횟수 보정 건너뜀', e.message); }
  // 분류 점검(2026-12-11): 유형 코드를 분류로 바꿀 때 생기는 오분류를 빌드마다 세어 기록해요.
  { const VEH = /년식|승용|승합|화물|버스|이륜|오토바이|자동차|세단|경차|SUV|트럭/i;
    let misCar = 0, misGoods = 0;
    for (const it of items) {
      const veh = VEH.test(`${it.t || ''} ${it.use || ''}`);
      if (it.cat === 'car' && !veh) misCar++;
      if (it.cat === 'goods' && veh && !['machine', 'heavy'].includes(it.sub)) misGoods++;
    }
    log(`분류 점검: 차량인데 품목명에 차량 표시 없음 ${misCar}건 · 동산인데 차량 같은 이름 ${misGoods}건`);
  }

  // 건축물대장(건축HUB 표제부)으로 주용도·구조·사용승인일·면적·층수를 보강해요.
  // 같은 지번은 .cache/bldrgst.json 에 남겨 매시간 다시 부르지 않고, 하루 호출 상한도 스스로 지켜요.
  if (!demo && process.env.SKIP_BLD !== '1' && BLD_HUB_ON) {
    try { await attachBldRgst(items, KEY, log); } catch (e) { log('건축물대장 단계 건너뜀', e.message); }
  }

  if (!demo) await attachNewPrices(items);
  else for (const it of items) if (it.t.includes('롤렉스')) it.newp = 15900000;
  // 시·군·구 코드(실거래가 조회용 5자리): 온비드가 지번 코드(PNU)를 안 준 물건이 많아요(상가 1천여 건).
  // 지번 코드가 있는 다른 물건에서 '시·도+시·군·구 이름 → 코드'를 배워서 채워요. (새 데이터 호출 없음)
  {
    const nm = (it) => `${it.sd || ''}|${it.sgg || ''}`;
    const learn = new Map();
    for (const it of items) if (it.pnu && /^\d{5}/.test(it.pnu) && it.sgg) {
      const k = nm(it), c = it.pnu.slice(0, 5); const o = learn.get(k) || {}; o[c] = (o[c] || 0) + 1; learn.set(k, o);
    }
    let filled = 0;
    for (const it of items) {
      if (it.pnu && /^\d{5}/.test(it.pnu)) { it.sgc = it.pnu.slice(0, 5); continue; }
      const o = it.sgg && learn.get(nm(it));
      if (o) { it.sgc = Object.entries(o).sort((a, b) => b[1] - a[1])[0][0]; filled++; }
    }
    log(`시·군·구 코드: 지번 코드 없는 물건 중 ${filled}건을 주소 이름으로 채움`);
  }
  let tradeDetail = {};
  if (!demo && process.env.SKIP_TRADES !== '1') {
    const codes = [...new Set(items.filter((it) => it.cat === 'home' && it.sgc).map((it) => it.sgc))];
    let months = recentMonths(3); const byKind = {};
    try {
      const r = await loadTrades(codes); months = r.months; byKind.apt = r.cache;
      tradeDetail = attachMarket(items, r.cache, r.months);
    } catch (e) { log('실거래가 단계 건너뜀', e.message); }
    // 다른 종류(빌라·단독·오피스텔·상가·토지): 물건이 있는 지역만 받아요
    if (process.env.SKIP_TRADES_MORE !== '1') {
      for (const kind of Object.keys(TRADE_KINDS)) {
        const kc = [...new Set(items.filter((it) => tradeKind(it) === kind && it.sgc && !isTrap(it)).map((it) => it.sgc))];
        if (!kc.length) continue;
        try { byKind[kind] = (await loadTrades(kc, kind)).cache; } catch (e) { log(`실거래가(${TRADE_KINDS[kind].name}) 건너뜀`, e.message); }
      }
    }
    const nearDetail = attachNearMarket(items, byKind, months);
    Object.assign(tradeDetail, nearDetail);
    // 낙찰 결과 보관소의 지난 낙찰에도 시세 비교를 붙일 수 있게 자료·기간을 밖에 둬요
    TRADE_CACHE = byKind; TRADE_MONTHS = months;
    for (const it of items) if (it.sgg && it.sgc) { const k = `${SD_SHORT(it.sd)}|${it.sgg}`; if (!SGG_CODE.has(k)) SGG_CODE.set(k, it.sgc); }
    { const re = items.filter((it) => ['home', 'shop', 'land'].includes(it.cat)); log(`주변 시세 비교: 부동산 ${re.length}건 중 ${re.filter((it) => it.mkt).length}건 (같은 단지 ${re.filter((it) => it.mkt && !it.mkt.est).length} · 같은 동 추정 ${re.filter((it) => it.mkt && it.mkt.est).length})`); }
  } else if (demo) {
    for (const it of items) if (it.demoTrades) { tradeDetail[it.id] = it.demoTrades; delete it.demoTrades; }
  }

  // 온비드 관심순위·최근 낙찰 결과
  let results = [];
  if (demo) {
    [[0, 1], [3, 2], [10, 3], [14, 4], [7, 5]].forEach(([i, r]) => { if (items[i]) items[i].rank = r; });
    results = sampleResults();
  } else {
    if (RANK_URL) {
      const ranks = await fetchRanks();
      for (const rk of ranks) {
        const hit = items.find((it) => it.key === rk.key && (rk.cond == null || it.id.endsWith(`_${rk.cond}`))) || items.find((it) => it.key === rk.key);
        if (hit && (!hit.rank || rk.rank < hit.rank)) hit.rank = rk.rank;
      }
    }
    if (RESULT_URL && !SKIP_RESULTS) { try { results = await fetchResults(); } catch (e) { log('낙찰 결과 받기 실패(이번 빌드는 결과 없이 진행)', e.message); } }
    if (RESULT_URL && !SKIP_RESULTS) { try { await fetchBackfill(); } catch (e) { log('지난 낙찰 결과 거슬러 받기 건너뜀', e.message); } }
  }
  const rates = regionRates(results);
  const gRates = goodsRates(results);
  for (const it of items) {
    const rr = rates[`${SD_SHORT(it.sd)}|${it.cat}`];
    if (rr) it.rr = rr;
    if (it.cat === 'goods' || it.cat === 'car') {
      const same = gRates[`${it.cat}|${it.sub || ''}`];
      const g = same || gRates[it.cat];
      if (g) it.gr = { ...g, same: !!same };
    }
  }
  results.sort((a, b) => (b.dt || '').localeCompare(a.dt || '') || b.price - a.price);

  const updatedAt = new Date().toISOString();
  await fs.rm(DIST, { recursive: true, force: true });
  await copyDir(path.join(ROOT, 'static'), DIST);
  // 고친 화면이 바로 보이도록: 스타일·스크립트 주소에 빌드 번호를 붙여 브라우저가 옛 파일을 쓰지 않게 해요
  const V = Date.now().toString(36);
  const bust = (h) => h.replace(/(href|src)="(\.\.\/)?(style\.css|app\.js|item\.js|push\.js|map\.js|cal\.js|afford-calc\.js|condbar\.js)"/g, `$1="$2$3?v=${V}"`);
  for (const f of await fs.readdir(DIST)) if (f.endsWith('.html')) { const fp = path.join(DIST, f); await fs.writeFile(fp, bust(await fs.readFile(fp, 'utf8'))); }
  ASSET_V = V;
  // 카톡 미리보기 이미지는 절대 주소여야 잘 떠요
  // 정본 주소(canonical)도 여기서 넣어요. Cloudflare Pages는 .html을 확장자 없는 주소로 308 이동하니
  // sitemap·canonical 모두 확장자 없는 주소를 씁니다.
  if (SITE) {
    const CANON = {
      'index.html': '/', 'goods.html': '/goods', 'guide.html': '/guide', 'report.html': '/report',
      'about.html': '/about', 'contact.html': '/contact', 'terms.html': '/terms', 'privacy.html': '/privacy'
    };
    for (const [f, pathname] of Object.entries(CANON)) {
      const fp = path.join(DIST, f);
      try {
        let h = await fs.readFile(fp, 'utf8');
        h = h.replace('content="og.png"', `content="${SITE}/og.png"`);
        // 블로그·카톡에 링크를 붙였을 때 미리보기 카드가 정본 주소·사이트 이름을 쓰게 해요
        if (!/property="og:url"/.test(h)) h = h.replace(/(<meta property="og:image"[^>]*>)/i, `$1\n<meta property="og:url" content="${SITE}${pathname}">`);
        if (!/property="og:site_name"/.test(h)) h = h.replace(/(<meta property="og:image"[^>]*>)/i, `$1\n<meta property="og:site_name" content="공매24">`);
        if (!/rel="canonical"/.test(h)) h = h.replace(/<title>/i, `<link rel="canonical" href="${SITE}${pathname}">\n<title>`);
        await fs.writeFile(fp, h);
      } catch (e) { /* 없는 파일 */ }
    }
  }
  await fs.mkdir(path.join(DIST, 'data'), { recursive: true });
  await fs.mkdir(path.join(DIST, 'item'), { recursive: true });

  const LIST_MAX = Number(process.env.LIST_MAX || 2500);
  for (const it of items) it.trap = isTrap(it) || undefined;
  const prio = (it) => (it.trap ? -5 : 0) + (it.cat === 'home' ? 3 : it.cat === 'shop' ? 1.5 : it.cat === 'goods' || it.cat === 'car' ? 2 : 0)
    + (it.bl ? 1 : 0)
    + (it.rate != null && it.rate >= 30 ? (100 - it.rate) / 12 : 0) + (it.mkt && it.mkt.ratio >= 40 ? 3 : 0) + (it.rank && !it.trap ? 10 : 0) + (it.isNew ? 1 : 0)
    + (it.en && new Date(it.en).getTime() - now < 3 * 864e5 ? 2 : 0) + (/서울|경기/.test(it.sd) ? 1.5 : 0);
  // 목록 파일: 동산·차량은 전부, 부동산은 남은 자리만큼 우선순위 높은 순
  const gList = items.filter((it) => it.cat === 'goods' || it.cat === 'car');
  const rList = items.filter((it) => !(it.cat === 'goods' || it.cat === 'car')).sort((a, b) => prio(b) - prio(a)).slice(0, Math.max(0, LIST_MAX - gList.length));
  const listed = [...gList, ...rList];
  // 지도에 찍을 부동산 좌표(주소 → 위경도)를 미리 계산해 두고,
  // 지난 빌드와 비교해 '새 물건'·'값이 내려간 물건'을 data/changes.json에 남겨요 (웹 푸시 알림용)
  if (!demo) {
    await attachGeo(items); // 목록 밖 물건도 상세 페이지 위치 지도에 쓰려고 전체 부동산을 좌표로 바꿔요
    await writeChanges(items, listed);
  }
  // 관심·예측 물건 결과 알림: 최근 40일 안에 사이트에 올라왔던 물건의 낙찰/유찰 결과만 data/sold.json에 모아요
  if (!demo) {
    const seenFile = path.join(CACHE, 'seen-ids.json');
    let seen = {};
    try { seen = JSON.parse(await fs.readFile(seenFile, 'utf8')); } catch { /* 처음 */ }
    const today = Math.floor(Date.now() / 864e5);
    // [이름, 마지막으로 본 날, 종류, 세부종류, 시도, 감정가, 최저가, 마감일, 시군구] — 마감 물건 안내 페이지(functions/item)에도 써요
    for (const it of items) seen[it.id] = [String(it.t).slice(0, 40), today, it.cat, it.sub || '', SD_SHORT(it.sd) || '', it.appr || 0, it.min || 0, it.en ? String(it.en).slice(0, 10) : '', it.sgg || ''];
    for (const [k, v] of Object.entries(seen)) if (today - v[1] > 40) delete seen[k];
    await fs.mkdir(CACHE, { recursive: true });
    await fs.writeFile(seenFile, JSON.stringify(seen));
    const sold = {};
    for (const [id, r] of SOLD_RAW) {
      if (!seen[id] || r.w) continue;
      sold[id] = r.f ? [0, r.a, 0, 0, r.d ? r.d.slice(0, 10) : '', seen[id][0], 1] : [r.p, r.a, r.a ? Math.round(r.p / r.a * 100) : 0, r.b, r.d ? r.d.slice(0, 10) : '', seen[id][0]];
    }
    await fs.mkdir(path.join(DIST, 'data'), { recursive: true });
    await fs.writeFile(path.join(DIST, 'data', 'sold.json'), JSON.stringify(sold));
    // 지금 목록에 없는(마감·취소된) 물건만 따로: 예전 링크로 들어오면 '마감됐어요' 안내에 써요
    const live = new Set(items.map((it) => it.id));
    const closed = {};
    for (const [id, v] of Object.entries(seen)) if (!live.has(id)) closed[id] = v;
    await fs.writeFile(path.join(DIST, 'data', 'closed.json'), JSON.stringify(closed));
    log(`낙찰 결과 알림용: 본 적 있는 물건 ${Object.keys(seen).length}건 중 결과 ${Object.keys(sold).length}건`);
    // 낙찰 결과 보관소: 사이트에 올라왔던 물건이 끝나면 결과(낙찰가·경쟁·유찰)를 1년 동안 남겨요.
    // 물건 주소(/item/아이디)는 마감 뒤에도 '낙찰 결과' 페이지로 계속 열려요 (functions/item/[id].js).
    // 파일 하나가 커지지 않게 64조각(data/arc/00~63.json)으로 나눠요. 조각 번호는 arcShard()로 같게 계산해요.
    const arcFile = path.join(CACHE, 'archive.json');
    let arc = {};
    try { arc = JSON.parse(await fs.readFile(arcFile, 'utf8')); } catch { /* 처음 */ }
    for (const [id, v] of Object.entries(seen)) {
      const a = arc[id] || {};
      // 진행 중일 때 본 정보는 계속 최신으로 덮어써요
      if (v.length >= 9) Object.assign(a, { t: v[0], c: v[2], s: v[3] || undefined, sd: v[4] || undefined, ap: v[5] || undefined, mn: v[6] || undefined, en: v[7] || undefined, sg: v[8] || undefined });
      a.ls = Math.max(a.ls || 0, v[1]);
      if (!a.fs) a.fs = v[1];
      arc[id] = a;
    }
    for (const it of items) { const a = arc[it.id]; if (a) { a.fl = it.fails || undefined; a.ar = it.area || it.bld || it.land || undefined; a.u = it.use || it.sub && SUB_NAME[it.sub] || undefined; a.ad = it.addr ? String(it.addr).slice(0, 60) : undefined; if (it.mkt) a.mk = [it.mkt.med, it.mkt.n, it.mkt.est ? 1 : 0, it.mkt.ratio || 0]; } }
    // 거슬러 받은 지난 낙찰 결과: 보관소에 없는 것만 넣어요 (ls·fs = 결과 날짜, 1년 보관 규칙 그대로)
    let nBf = 0;
    for (const { id, a } of BACKFILL) {
      if (arc[id]) continue;
      const dd = Math.floor(new Date(`${a.r[3]}T00:00:00+09:00`).getTime() / 864e5) || today;
      arc[id] = { ...a, ls: dd, fs: dd }; nBf++;
    }
    if (BACKFILL.length) log(`지난 낙찰 결과 보관소 반영: ${nBf}건 새로 (받은 ${BACKFILL.length}건)`);
    let nRes = 0;
    for (const [id, r] of SOLD_RAW) {
      const a = arc[id]; if (!a) continue;
      if (r.w) { if (a.r && a.r[4]) delete a.r; continue; } // 개찰 대기: '결과를 기다리고 있어요'로 보여요
      if (!a.r || a.r[3] !== (r.d ? r.d.slice(0, 10) : '')) nRes++;
      a.r = r.f ? [0, 0, r.b || 0, r.d ? r.d.slice(0, 10) : '', 1] : [r.p, (r.a || a.ap) ? Math.round(r.p / (r.a || a.ap) * 100) : 0, r.b || 0, r.d ? r.d.slice(0, 10) : '', 0];
      if (r.a && !a.ap) a.ap = r.a;
      // 그때의 같은 지역·종류 낙찰 수준 (해설 비교용)
      const b = benchOf({ cat: a.c, sub: a.s, sd: a.sd });
      a.bm = b ? [b.n, b.med, b.local ? 1 : 0] : undefined;
    }
    // 거슬러 받은 지난 낙찰(bf)은 해설용 비교값이 없어요 → 보관소 안 '같은 달·같은 종류(같은 시·도 먼저)' 낙찰가율 중간값으로 채워요(호출 없음)
    { const mb = new Map(); const put = (k, v) => { if (!mb.has(k)) mb.set(k, []); mb.get(k).push(v); };
      const keysOf = (a) => { const m = String(a.r[3] || '').slice(0, 7); const G = a.c === 'goods' || a.c === 'car'; return G ? [[`g:${a.s || a.c}|${m}`, 0]] : [[`re:${a.c}:${a.sd || ''}|${m}`, 1], [`re:${a.c}|${m}`, 0]]; };
      for (const a of Object.values(arc)) { if (!a.r || a.r[4] || !(a.r[1] > 0 && a.r[1] < 1000) || !a.c) continue; for (const [k] of keysOf(a)) put(k, a.r[1]); }
      let nBm = 0;
      for (const a of Object.values(arc)) {
        if (!a.bf || a.bm || !a.r || a.r[4] || !a.c) continue;
        for (const [k, local] of keysOf(a)) { const v = mb.get(k); if (v && v.length >= 5) { const x = [...v].sort((p, q) => p - q); a.bm = [x.length, x[x.length >> 1], local && a.sd ? 1 : 0]; nBm++; break; } }
      }
      if (nBm) log(`지난 낙찰 결과 해설 비교값 채움: ${nBm}건`); }
    // 이미 끝난 낙찰(과거분)에도 시세 비교: 이번 빌드의 실거래 자료로 같은 시·군·구 추정값을 붙여요
    try { let nMk = 0;
      for (const a of Object.values(arc)) { if (a.mk || !a.r || a.r[4] || !a.c) continue; const m = estArcMarket(a); if (m) { a.mk = m; nMk++; } }
      if (nMk) log(`낙찰 결과 시세 비교: 지난 낙찰 ${nMk}건에 주변 시세(추정)를 붙임`); } catch (e) { log('낙찰 결과 시세 비교 건너뜀', e.message); }
    // 같은 물건이 다음 회차로 다시 나와 있으면 그 주소를 이어 줘요
    const liveByMng = new Map(items.map((it) => [String(it.id).replace(/_[^_]*$/, ''), it]));
    const live2 = new Set(items.map((it) => it.id));
    for (const [id, a] of Object.entries(arc)) {
      const n = liveByMng.get(id.replace(/_[^_]*$/, ''));
      a.nx = n && n.id !== id ? [n.id, n.min || 0, n.en ? String(n.en).slice(0, 10) : ''] : undefined;
      // 결과 없이 60일 지난 것, 1년 지난 것은 지워요
      if (today - (a.ls || 0) > (a.r && !a.r[4] ? 365 : 60)) delete arc[id];
    }
    await fs.writeFile(arcFile, JSON.stringify(arc));
    // 낙찰 결과 페이지에 '지금 진행 중인 같은 지역·같은 종류' 링크 3~4개를 서버가 그려 넣을 수 있게 물건마다 미리 골라 둬요.
    // (예전엔 스크립트로 불러와서 검색로봇이 링크를 보지 못했어요 → 정적 HTML에 바로 넣어요)
    const liveForRec = items.filter((it) => it.min && !isTrap(it) && !['right', 'stock'].includes(it.sub) && (!it.en || new Date(it.en).getTime() > Date.now()));
    const byGroup = new Map();
    const byCat = new Map();
    for (const it of liveForRec) { const k = `${it.cat}|${it.sub || ''}|${SD_SHORT(it.sd)}`; if (!byGroup.has(k)) byGroup.set(k, []); byGroup.get(k).push(it); if (!byCat.has(it.cat)) byCat.set(it.cat, []); byCat.get(it.cat).push(it); }
    const SM = {};
    // 추천 카드 이름: 글자 수로 자르면 '501호 7'처럼 면적 숫자가 반쪽만 남아서, 낱말 단위로 자르고 '…'을 붙여요
    const cutTitle = (t, n) => { const s = String(t || '').trim(); if (s.length <= n) return s; const c = s.slice(0, n); const sp = c.lastIndexOf(' '); return (sp > n * 0.5 ? c.slice(0, sp) : c).trim() + '…'; };
    for (const [id, a] of Object.entries(arc)) {
      if (!a.c) continue;
      const G = a.c === 'goods' || a.c === 'car';
      const keys = G ? [`${a.c}|${a.s || ''}|${a.sd || ''}`, `${a.c}|${a.s || ''}|`, `${a.c}||`] : [`${a.c}||${a.sd || ''}`, `${a.c}||`];
      let g = null;
      for (const k of keys) { const v = byGroup.get(k); if (v && v.length >= 2) { g = v; break; } }
      if (!g) for (const k of keys) { const v = byGroup.get(k); if (v && v.length) { g = v; break; } }
      // 그래도 없으면 같은 분류(동산·차량·부동산)에서 (상세종류·지역이 달라도) 진행 중 물건을 보여 줘요
      if (!g) { const v = byCat.get(a.c); if (v && v.length) g = v; }
      if (!g) continue;
      const same = a.sg ? g.filter((x) => x.sgg === a.sg) : [];
      const pool = same.length >= 2 ? same : g;
      SM[id] = [...pool].sort((x, y) => ((y.thumb ? 1 : 0) - (x.thumb ? 1 : 0)) || (String(x.en || '9').localeCompare(String(y.en || '9')))).slice(0, 4)
        .map((x) => [x.id, cutTitle(x.t, 34), x.min || 0, x.rate || 0]);
    }
    const shards = Array.from({ length: 64 }, () => ({}));
    for (const [id, a] of Object.entries(arc)) if (!live2.has(id)) shards[arcShard(id)][id] = SM[id] ? { ...a, sm: SM[id] } : a;
    await fs.mkdir(path.join(DIST, 'data', 'arc'), { recursive: true });
    for (let i = 0; i < 64; i++) await fs.writeFile(path.join(DIST, 'data', 'arc', String(i).padStart(2, '0') + '.json'), JSON.stringify(shards[i]));
    ARC_ALL = Object.values(arc).filter((a) => a.r); // 모아보기 '최근 1년 낙찰 통계'용
    ARC_GOODS = Object.values(arc).filter((a) => a.c === 'goods' && a.r).map((a) => ({ t: a.t, sub: a.s, use: a.u, price: a.r[0], rate: a.r[1], bidders: a.r[2], d: a.r[3], fail: a.r[4] ? 1 : 0 }));
    ARC_CARS = Object.values(arc).filter((a) => a.c === 'car' && a.r).map((a) => ({ t: a.t, price: a.r[0], rate: a.r[1], bidders: a.r[2], d: a.r[3], fail: a.r[4] ? 1 : 0, appr: a.ap }));
    ARC_SOLD = Object.entries(arc).filter(([id, a]) => !live2.has(id) && a.r && !a.r[4] && a.r[0]).map(([id, a]) => ({ id, d: a.r[3] })).sort((x, y) => String(y.d).localeCompare(String(x.d))).slice(0, 20000);
    ARC_IDSET = new Set(ARC_SOLD.map((x) => x.id));
    try { const n = setArcBench(arc); log(`낙찰 수준 비교 기준: 최근 3개월 낙찰 ${Math.round(n).toLocaleString('ko-KR')}건`); } catch (e) { log('최근 3개월 낙찰 기준 건너뜀', e.message); }
    // 공매 낙찰 통계(주간판·월간판) — 결과 보관소 전체(.cache/archive.json) 기준
    try {
      STATS = buildStats(arc, { SITE, esc, CAT_NAME, ASSET_V, SRC_KO, pageIds: ARC_IDSET });
      for (const f of STATS.files) { await fs.mkdir(path.dirname(path.join(DIST, f.path)), { recursive: true }); await fs.writeFile(path.join(DIST, f.path), f.html); }
      log(`낙찰 통계 페이지 ${STATS.files.length}개 (월간판: ${STATS.months.join(',') || '아직 없음'})`);
    } catch (e) { log('낙찰 통계 페이지 건너뜀', e.message); }
    // 낙찰 결과 허브(/results): 사이트맵에만 있던 낙찰 결과 1만여 쪽으로 사이트 안에서 가는 길을 만들어요.
    // 화면은 함수(functions/results/[[path]].js)가 그리고, 여기서는 그 함수가 읽을 목록(data/results/*.json)만 만들어요.
    try {
      RHUB = await buildResultsHub(DIST, { arc, sold: ARC_SOLD, site: SITE, updatedAt, assetV: ASSET_V, log });
    } catch (e) { log('낙찰 결과 허브 건너뜀', e.message); }
    log(`낙찰 결과 보관소: ${Object.keys(arc).length}건 (낙찰 결과 페이지 ${ARC_SOLD.length}건, 이번에 새로 들어온 결과 ${nRes}건)`);
  }
  // 목록에 보이는 물건의 사진만 받아요 (파일 수·용량 관리)
  if (!demo) {
    // 동산·차량과 우선순위 높은 부동산부터 큰 사진을 찾아요
    await attachPhotos(listed);
    // 목록 밖 물건도 상세 페이지에 '온비드 공고에 적힌 내용'(펼쳐보기)이 나오게 공고 내용만 받아요 (같은 캐시·하루 상한 공유)
    { const inList = new Set(listed.map((x) => x.id)); await attachPhotos(items.filter((x) => !inList.has(x.id)), { max: Number(process.env.DETAIL_OUT_MAX || 200), dtlOnly: true }); }
    await downloadThumbs(listed);
    await fs.mkdir(path.join(DIST, 't'), { recursive: true });
    await makeWebp(listed.flatMap((it) => [it._thumbFile, it._bigFile, ...(it._gallery || [])]));
    for (const it of listed) {
      if (it._gallery) it.gallery = [];
      for (const g of it._gallery || []) { const w = webpOf(g); await fs.copyFile(path.join(CACHE, 'thumbs', w), path.join(DIST, 't', w)); it.gallery.push(`/t/${w}`); }
      if (!it._thumbFile) continue;
      const tw = webpOf(it._thumbFile);
      await fs.copyFile(path.join(CACHE, 'thumbs', tw), path.join(DIST, 't', tw));
      it.thumb = `/t/${tw}`;
      if (it._bigFile) { const bw = webpOf(it._bigFile); await fs.copyFile(path.join(CACHE, 'thumbs', bw), path.join(DIST, 't', bw)); it.big = `/t/${bw}`; }
    }
    // 목록 밖 물건도 상세 페이지에 사진 1장씩 (예전엔 목록 2,500건만 받아 상세 페이지 65%가 사진 없음이었어요)
    // 파일 수 한도(2만 개) 때문에 1장·최대 EXTRA_PHOTO_MAX건, 마감 가까운 순. 사진은 빌드마다 900장씩 캐시에 쌓여요.
    try {
      const EXTRA = Number(process.env.EXTRA_PHOTO_MAX || 2500);
      const inList = new Set(listed.map((x) => x.id));
      const extra = items.filter((it) => !inList.has(it.id) && it.src && !isTrap(it) && !['right', 'stock'].includes(it.sub))
        .sort((a, b) => String(a.en || '9').localeCompare(String(b.en || '9'))).slice(0, EXTRA);
      await downloadThumbs(extra, { clean: false });
      await makeWebp(extra.map((it) => it._bigFile || it._thumbFile));
      let nx = 0;
      for (const it of extra) {
        const f0 = it._bigFile || it._thumbFile; if (!f0) continue;
        const f = webpOf(f0);
        await fs.copyFile(path.join(CACHE, 'thumbs', f), path.join(DIST, 't', f));
        it.thumb = it.big = `/t/${f}`; nx++;
      }
      log(`목록 밖 물건 사진: ${nx}건에 붙임 (대상 ${extra.length}건, 최대 ${EXTRA})`);
    } catch (e) { log('목록 밖 물건 사진 건너뜀', e.message); }
    // 어제 보였던 사진 주소가 오늘 사라지면 검색로봇에는 404로 남아 수집이 제한돼요
    // (네이버 진단 '접근 불가한 페이지' 7건이 모두 /t/*_s.jpg 404였어요).
    // 이번 빌드에서 빠졌어도 최근 7일 안에 쓰인 사진은 700장까지 함께 올려, 주소가 갑자기 끊기지 않게 해요.
    try {
      const thumbsDir = path.join(CACHE, 'thumbs');
      const useFile = path.join(CACHE, 'thumb-use.json');
      let use = {}; try { use = JSON.parse(await fs.readFile(useFile, 'utf8')); } catch { /* 처음 */ }
      const dayN = Math.floor(Date.now() / 864e5);
      const nowFiles = new Set(await fs.readdir(path.join(DIST, 't')).catch(() => []));
      for (const f of nowFiles) use[f] = dayN;
      const gone = Object.entries(use).filter(([f, d]) => !nowFiles.has(f) && dayN - d <= 7).sort((a, b) => b[1] - a[1]).slice(0, 700);
      let keep = 0;
      for (const [f] of gone) { try { await fs.copyFile(path.join(thumbsDir, f), path.join(DIST, 't', f)); keep++; } catch { /* 캐시에서 지워진 사진 */ } }
      for (const [f, d] of Object.entries(use)) if (dayN - d > 30) delete use[f];
      await fs.writeFile(useFile, JSON.stringify(use));
      if (keep) log(`사진 여유분 ${keep}장 함께 올림 (최근 7일 안에 쓰였지만 이번에 빠진 사진 — 검색로봇 404 예방)`);
    } catch (e) { log('사진 여유분 건너뜀', e.message); }
  }
  // 검색엔진에 내보낼 가치가 낮은 페이지(권리·재고, 함정 물건, 목록 밖이면서 사진 없는 물건)는 검색 제외
  { const listedIds = new Set(listed.map((x) => x.id));
    // 사진도, 공고 내용도, 시세 비교도, 건축물대장 정보도 없는 '숫자만 있는' 페이지만 검색에서 빼요.
    // (목록 밖 물건이라도 건축물대장·공고 내용·시세 중 하나가 있으면 내용이 있는 페이지라 검색에 내보내요)
    for (const it of items) it.lowValue = (['right', 'stock'].includes(it.sub) || !!it.trap
      || (!it.thumb && !it.dtl && !it.mkt && !it.bl)
      || (!listedIds.has(it.id) && !it.thumb && !it.bl && !it.dtl && !it.mkt)) || undefined;
    // 한 건물의 호실 수십 개가 한꺼번에 나오면 페이지가 거의 같아져요(중복 콘텐츠).
    // 같은 건물은 사진·시세 있는 것 위주로 5개만 검색에 내보내고, 나머지는 검색 제외(페이지는 그대로 열려요).
    const grp = new Map();
    for (const it of items) {
      if (it.lowValue || !['home', 'shop', 'land', 'etc'].includes(it.cat)) continue;
      // 지번(첫 번째 숫자)만 남기고 그 뒤 호실 번호(예: '122-203')·층·호·면적·괄호는 지워서 같은 건물로 묶어요
      let firstNo = true;
      const base = String(it.addr || it.t || '').replace(/\(.*?\)/g, ' ').replace(/(^|\s)(산?\d+(?:-\d+)?)(?=\s|$|,)/g, (m0, sp) => (firstNo ? ((firstNo = false), m0) : sp));
      const k = `${it.sgg || ''}|${base.replace(/제?\s*[\d-]+\s*(동|층|호)|[\d.,]+\s*㎡|\s+/g, '')}`;
      if (!grp.has(k)) grp.set(k, []); grp.get(k).push(it);
    }
    let dup = 0;
    for (const arr of grp.values()) {
      if (arr.length <= 5) continue;
      arr.sort((x, y) => (!!y.thumb - !!x.thumb) || (!!y.mkt - !!x.mkt) || (!!y.bl - !!x.bl) || String(x.en || '9').localeCompare(String(y.en || '9')));
      for (const it of arr.slice(5)) { it.lowValue = true; dup++; }
    }
    log(`같은 건물 호실 중복: ${dup}건 검색 제외 (건물당 5건만 검색에 내보내요)`); }
  // 카톡 공유 카드: 동산·차량(권리·재고 제외)과 우선순위 높은 부동산 600건만 만들어요 (scripts/og.py가 그림을 그려요)
  const OG_MAX_RE = Number(process.env.OG_MAX_RE || 600);
  const ogTargets = [...gList.filter((it) => !['right', 'stock'].includes(it.sub)), ...rList.slice(0, OG_MAX_RE)].filter((it) => it.min);
  const ogJobs = ogTargets.map((it) => {
    it.og = `/og/${it.id}.jpg`;
    const G = it.cat === 'goods' || it.cat === 'car';
    return {
      id: it.id, t: it.t, kind: G ? (it.cat === 'car' ? '차량 공매' : `${SUB_NAME[it.sub] || '동산'} 공매`) : `${CAT_NAME[it.cat] || '부동산'} 공매`,
      min: won(it.min), appr: it.appr ? won(it.appr) : '', rate: it.rate && it.rate < 100 && !it.trap ? it.rate : null,
      region: G ? '' : [SD_SHORT(it.sd), it.sgg].filter(Boolean).join(' '), end: it.en ? kdate(it.en) : '',
      thumb: (it._bigFile || it._thumbFile) ? path.join(CACHE, 'thumbs', it._bigFile || it._thumbFile) : ''
    };
  });
  await fs.writeFile(path.join(ROOT, '.cache', 'og-jobs.json'), JSON.stringify(ogJobs)).catch(async () => { await fs.mkdir(CACHE, { recursive: true }); await fs.writeFile(path.join(CACHE, 'og-jobs.json'), JSON.stringify(ogJobs)); });
  log(`공유 카드 대상 ${ogJobs.length}건`);

  const slim = listed.map((it) => {
    const { plate, pnu, sgc, evc, how, org, req, land, bld, url, prop, alc, key, addr, mod, stat, src, _thumbFile, _bigFile, big, _gallery, gallery, photos, dtl, _coll, _area, _theme, spec, og, lowValue, ...rest } = it;
    // fl: 조건 버튼용 표시 (jb=지분·토지만 등, dh=대항력 임차인 안내, yc=유치권, js=법정지상권). 공고 원문을 받은 물건만 fl이 있어요
    const rk = risksOf(it).map(([h]) => h);
    const jb = rk.some((h) => /공유지분|주의 단어/.test(h)) || undefined;
    const fl = it.dtl ? ['dh', 'yc', 'js'].filter((c, i) => rk.some((h) => [/대항력/, /유치권/, /법정지상권/][i].test(h))).join(',') : undefined;
    return { ...rest, risk: rk.filter((h) => h !== '시세 비교 없음' && !h.startsWith('명도')).length, jb, fl, sx: specLineOf(it) || undefined };
  });
  // 첫 화면 '최근 이렇게 팔렸어요': 사람들이 신기해할 종류(명품·금·차·전자)와 경쟁이 붙은 사례를 먼저
  const FUN_SUB = { luxury: 4, gold: 3, car: 3, elec: 2, bike: 2, living: 1 };
  const gRes = results.filter((r) => (r.cat === 'goods' || r.cat === 'car') && r.t && !['right', 'stock'].includes(r.sub) && !/미상|원문 확인/.test(r.t))
    .sort((a, b) => (/압수물|제품류|일괄|기타/.test(a.t) - /압수물|제품류|일괄|기타/.test(b.t)) || ((FUN_SUB[b.sub] || 0) - (FUN_SUB[a.sub] || 0)) || ((b.bidders || 0) - (a.bidders || 0)) || (b.price - a.price)).slice(0, 20);
  const medOf = (a) => { if (!a.length) return null; const x = [...a].sort((p, q) => p - q); const m = x.length >> 1; return x.length % 2 ? x[m] : Math.round((x[m - 1] + x[m]) / 2); };
  const gAll = results.filter((r) => (r.cat === 'goods' || r.cat === 'car') && !['right', 'stock'].includes(r.sub));
  const rAll = results.filter((r) => !(r.cat === 'goods' || r.cat === 'car'));
  // dist: 낙찰 1건마다 [감정가 대비 %, 이름, 낙찰가, 경쟁자 수] (첫 화면 점 그래프용, 최대 150건)
  const distOf = (arr) => arr.filter((r) => r.rate >= 20 && r.rate <= 400 && r.t).slice(0, 150).map((r) => [r.rate, String(r.t).slice(0, 40), r.price, r.bidders || 0]);
  const resStats = { g: { n: gAll.length, med: medOf(gAll.map((r) => r.rate)), comp: gAll.filter((r) => r.bidders >= 2).length, dist: distOf(gAll) },
    re: { n: rAll.length, med: medOf(rAll.map((r) => r.rate)), comp: rAll.filter((r) => r.bidders >= 2).length, dist: distOf(rAll) } };
  // 낙찰 결과 하이라이트 (최근 2주): 가장 비싸게, 가장 경쟁이 셌던, 감정가보다 가장 높게, 가장 싸게
  const VAGUE = /압수물|제품류|일괄|기타|미상|원문 확인/;
  const hiOf = (arr) => {
    const ok = arr.filter((r) => r.t && !VAGUE.test(r.t) && r.price && r.appr && r.rate >= 20 && r.rate <= 300);
    const pick = (cmp, f = () => true) => ok.filter(f).sort(cmp)[0];
    const used = new Set();
    const one = (k, r) => { if (!r || used.has(r)) return null; used.add(r); return { k, t: r.t, appr: r.appr, price: r.price, rate: r.rate, bidders: r.bidders || 0, sd: r.sd, sgg: r.sgg, sub: r.sub, cat: r.cat }; };
    return [
      one('가장 비싸게 팔린', pick((a, b) => b.price - a.price)),
      one('경쟁이 가장 셌던', pick((a, b) => (b.bidders || 0) - (a.bidders || 0), (r) => r.bidders >= 2)),
      one('감정가보다 가장 높게', pick((a, b) => b.rate - a.rate, (r) => r.rate > 100)),
      one('감정가보다 가장 싸게', pick((a, b) => a.rate - b.rate, (r) => r.rate < 100))
    ].filter(Boolean);
  };
  const resHi = { g: hiOf(results.filter((r) => (r.cat === 'goods' || r.cat === 'car') && !['right', 'stock'].includes(r.sub))), re: hiOf(results.filter((r) => !(r.cat === 'goods' || r.cat === 'car'))) };
  const recentResults = [...gRes, ...results.filter((r) => r.cat !== 'goods' && r.cat !== 'car').slice(0, 12)];
  await fs.writeFile(path.join(DIST, 'data', 'items.json'), JSON.stringify({
    updatedAt, demo, hasGoods: items.some((i) => i.cat === 'goods'), hasCar: items.some((i) => i.cat === 'car'),
    hasRank: items.some((i) => i.rank), total: items.length, results: recentResults, resStats, resHi, items: slim
  }));
  // 첫 화면용 가벼운 데이터: 동산·차량 + 화면 진열에 쓰는 부동산 일부 + 미리 센 숫자. 전체 목록은 뒤에서 따로 받아요.
  {
    const soon = (it) => it.en && new Date(it.en).getTime() - now <= 48 * 3600e3 && new Date(it.en).getTime() > now;
    const gIds = new Set(slim.filter((x) => x.cat === 'goods' || x.cat === 'car').map((x) => x.id));
    const started = (x) => !x.st || new Date(x.st).getTime() <= now;
    const reSlim = slim.filter((x) => !gIds.has(x.id)).sort((a, b) => started(b) - started(a));
    const pickRe = new Set([
      ...reSlim.slice(0, 300), ...reSlim.filter((x) => x.rank), ...reSlim.filter(soon).slice(0, 80),
      ...reSlim.filter((x) => x.rate != null && x.rate <= 60 && !x.trap).slice(0, 120), ...reSlim.filter((x) => x.mkt).slice(0, 60)
    ]);
    const homeItems = [...slim.filter((x) => gIds.has(x.id)), ...pickRe];
    const stats = {
      total: listed.length, goods: listed.filter((x) => (x.cat === 'goods' || x.cat === 'car') && !['right', 'stock'].includes(x.sub)).length,
      re: listed.filter((x) => !(x.cat === 'goods' || x.cat === 'car')).length, soon: listed.filter(soon).length
    };
    await fs.writeFile(path.join(DIST, 'data', 'home.json'), JSON.stringify({
      updatedAt, demo, partial: true, stats, hasGoods: items.some((i) => i.cat === 'goods'), hasCar: items.some((i) => i.cat === 'car'),
      hasRank: items.some((i) => i.rank), total: items.length, results: recentResults, resStats, resHi, items: homeItems
    }));
    log(`첫 화면 데이터 ${homeItems.length}건`);
    // 검색엔진·느린 폰을 위해 첫 화면 목록 30개를 미리 그려 둬요 (스크립트가 돌면 바로 바뀌어요)
    const goodOne = (x) => (x.thumb ? 2 : 0) + (x.rate != null && x.rate < 100 ? 1 : 0) + (['luxury', 'gold', 'car', 'elec'].includes(x.sub) ? 2 : 0);
    const pre = slim.filter((x) => (x.cat === 'goods' || x.cat === 'car') && !['right', 'stock', 'goods_etc', 'machine'].includes(x.sub) && x.min && !x.trap)
      .sort((a, b) => goodOne(b) - goodOne(a)).slice(0, 20).concat(reSlim.filter((x) => !x.trap).slice(0, 10));
    const preHtml = pre.map((x) => `<a class="pre-item" href="/item/${esc(x.id)}"><b>${esc(x.t)}</b><span>${won(x.min)}${x.rate && x.rate < 100 ? ` · 감정가의 ${x.rate}%` : ''}</span></a>`).join('');
    for (const f of ['goods.html']) {
      const fp = path.join(DIST, f);
      const h = await fs.readFile(fp, 'utf8');
      await fs.writeFile(fp, h.replace('<div class="list" id="list"></div>', `<div class="list" id="list">${preHtml}</div>`));
    }
  }
  // 분석 글 재료 (data/analysis-brief.json): 매일 글 쓰는 정기 작업이 읽어요
  try { const c = await writeAnalysisBrief({ DIST, items: listed, results, updatedAt, isTrap, catName: CAT_NAME }); log(`분석 글 재료: 부동산 ${c.realEstateNow}건, 7일 안 마감 ${c.realEstateClosingNext7Days}건`); } catch (e) { log('분석 글 재료 건너뜀', e.message); }
  // 검색 색인: 상세 페이지가 있는 모든 물건 (id, 이름, 시도, 시군구, 종류, 최저가, 감정가 대비%)
  await fs.writeFile(path.join(DIST, 'data', 'search.json'), JSON.stringify(items.filter((it) => !['right', 'stock'].includes(it.sub) || true)
    .map((it) => [it.id, it.t, SD_SHORT(it.sd), it.sgg || '', it.cat, it.min ?? null, it.rate && it.rate < 100 && !it.trap ? it.rate : 0])));
  await fs.writeFile(path.join(DIST, 'report.html'), reportPage(items, recentResults, demo, updatedAt));
  // 지역·종류별 모아보기 (/c/)
  const coll = await buildCollections({ DIST, SITE, ASSET_V, items, results, updatedAt, esc, won, kdate, SD_SHORT, arcCars: ARC_CARS, arcGoods: ARC_GOODS, arcAll: ARC_ALL });
  log(`모아보기 페이지 ${coll.count}개`);
  // 부동산 화면도 스크립트 없이 읽히게: 마감 가까운 물건 30개 + 지역·종류별 모아보기 링크를 미리 그려 둬요
  try {
    const fp = path.join(DIST, 'index.html');
    const preRe = items.filter((x) => ['home', 'shop', 'land', 'etc'].includes(x.cat) && !x.lowValue && !isTrap(x) && x.min)
      .sort((a, b) => String(a.en || '9').localeCompare(String(b.en || '9'))).slice(0, 30);
    const reHtml = preRe.map((x) => `<a class="pre-item" href="/item/${esc(x.id)}"><b>${esc(x.t)}</b><span>${won(x.min)}${x.rate && x.rate < 100 ? ` · 감정가의 ${x.rate}%` : ''}</span></a>`).join('');
    const links = (coll.reLinks || []).map((l) => `<a href="${esc(l.href)}">${esc(l.name)}</a>`).join('');
    let h = await fs.readFile(fp, 'utf8');
    h = h.replace('<div class="list" id="list"></div>', `<div class="list" id="list">${reHtml}</div>`);
    if (links) h = h.replace('<button class="more" id="more" hidden>더 보기</button>', `<button class="more" id="more" hidden>더 보기</button>\n<details class="card-block fold pre-links"><summary>지역·종류별 모아보기 (${coll.reLinks.length}곳)</summary><nav class="pre-links-nav">${links}</nav></details>`);
    await fs.writeFile(fp, h);
    log(`부동산 화면 미리 그림: 물건 ${preRe.length}개, 모아보기 링크 ${coll.reLinks.length}개`);
  } catch (e) { log('부동산 화면 미리 그리기 건너뜀', e.message); }
  // 정보성 가이드 10편 (/guides/). 원고는 content/guides/*.md 에 있어요.
  const guides = await buildGuides({ ROOT, DIST, SITE, ASSET_V });
  if (guides.count) { log(`가이드 페이지 ${guides.count}편 (/guides/)`); await applySchoolCards(guides); }
  // 공매 분석 (/analysis/). 원고는 content/analysis/*.md, 형식은 content/analysis/README.md
  let analysis = { count: 0, list: [], urls: [] };
  try { analysis = await buildAnalysis({ ROOT, DIST, SITE, ASSET_V, guides }); log(`공매 분석 ${analysis.count}편 (/analysis/)`); } catch (e) { log('공매 분석 빌드 건너뜀', e.message); }
  for (const it of items) { it._coll = coll.collOf(it); it._area = coll.areaOf(it); it._theme = coll.themeOf ? coll.themeOf(it) : null; }
  setResBench(results);
  try { const n = items.filter((it) => bidRange(it)).length; const w = { ok: 0, wide: 0, national: 0, none: 0, fails: 0, mkt: 0 }; for (const it of items) if (it.appr && it.min && !isTrap(it)) { const r = bandOf(it); w[r.why]++; if (r.b && r.b.base === 'min') w.min = (w.min || 0) + 1; if (r.b && r.b.lbl) w.m6 = (w.m6 || 0) + 1; if (r.b && r.b.n < 10) w.small = (w.small || 0) + 1; } log(`가격 막대(얼마 쓰면 낙찰될까): ${n}/${items.length}건 (기준 ${BENCH_LABEL}) · 보통 낙찰 띠 ${w.ok}건(최저가 대비 기준 ${w.min || 0}, 같은 시·도 6개월로 넓힘 ${w.m6 || 0}) · 띠 뺌: 폭 ${BAND_MAX_W}%p 초과 ${w.wide}·같은 시·도 자료 부족 ${w.national}·시세가 훨씬 낮음 ${w.mkt}·근거 없음 ${w.none} · 자료 10건 미만 띠 ${w.small || 0}(오차 안내 표시)`); } catch (e) { log('가격 막대 집계 건너뜀', e.message); }

  try { const dm = dupMark(items); log(`상세 제목·설명 겹침 구별: 제목 ${dm.nt}건·설명 ${dm.nd}건에 물건관리번호를 붙임`); } catch (e) { log('제목 겹침 점검 건너뜀', e.message); }
  for (const it of items) {
    const Gx = it.cat === 'goods' || it.cat === 'car';
    const same = (s) => s.id !== it.id && s.cat === it.cat && !s.trap && (!Gx || s.sub === it.sub);
    const near = (a, b) => Math.abs(Math.log((a.min || 1) / (it.min || 1))) - Math.abs(Math.log((b.min || 1) / (it.min || 1)));
    const similar = Gx ? items.filter((s) => same(s) && s.min).sort((a, b) => ((b.use === it.use) - (a.use === it.use)) || near(a, b)).slice(0, 4)
      : items.filter((s) => same(s) && s.sd === it.sd && s.sgg === it.sgg).slice(0, 4);
    if (!Gx && similar.length < 2) similar.push(...items.filter((s) => same(s) && s.sd === it.sd && !similar.includes(s)).slice(0, 4 - similar.length));
    await fs.writeFile(path.join(DIST, 'item', `${it.id}.html`), itemPage(it, tradeDetail[it.id] || [], similar, demo, updatedAt));
  }
  // 예전 주소(*.pages.dev)로 들어오면 대표 주소로 옮겨요 (검색 평가를 한 도메인으로 모으기)
  if (SITE && !/\.pages\.dev$/.test(new URL(SITE).hostname)) {
    const tag = `<script>if(/\\.pages\\.dev$/.test(location.hostname))location.replace(${JSON.stringify(SITE)}+location.pathname+location.search+location.hash)</script>`;
    const walkHtml = async (d) => { for (const e of await fs.readdir(d, { withFileTypes: true })) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) await walkHtml(f);
      else if (e.name.endsWith('.html') && !/^google|^naver/.test(e.name)) {
        let h = await fs.readFile(f, 'utf8'); const h0 = h;
        if (!h.includes('pages\\.dev$')) h = h.replace(/<head>/i, '<head>\n' + tag);
        // 푸터의 문의·삭제 요청(/contact) 링크 (모든 페이지)
        if (h.includes('href="/about"') && !h.includes('href="/contact"')) {
          h = h.replace(/<a href="\/about">사이트 소개·문의<\/a>/g, '<a href="/about">사이트 소개</a> · <a href="/contact">문의·삭제 요청</a>');
          h = h.replace(/<a href="\/about">About · Contact<\/a>/g, '<a href="/about">About</a> · <a href="/contact">Contact</a>');
        }
        // 푸터에 이용약관·개인정보처리방침 링크가 빠진 페이지는 문의 링크 뒤에 붙여요 (애드센스 심사: 모든 화면에서 정책 페이지로 가기)
        if (h.includes('<a href="/contact">문의·삭제 요청</a>') && (!h.includes('href="/terms"') || !h.includes('href="/privacy"'))) {
          const add = (h.includes('href="/terms"') ? '' : ' · <a href="/terms">이용약관·면책</a>') + (h.includes('href="/privacy"') ? '' : ' · <a href="/privacy">개인정보처리방침</a>');
          h = h.replace('<a href="/contact">문의·삭제 요청</a>', '<a href="/contact">문의·삭제 요청</a>' + add);
        }
        // 오른쪽 위 언어 바꾸기 버튼 (모든 페이지)
        if (!h.includes('/lang.js')) h = h.replace(/<\/body>/i, `<script src="/lang.js?v=${ASSET_V}" defer></script>\n</body>`);
        // 의견·요청 보내기 버튼과 '도움이 됐나요?' (모든 페이지)
        if (!h.includes('/feedback.js')) h = h.replace(/<\/body>/i, `<script src="/feedback.js?v=${ASSET_V}" defer></script>\n</body>`);
        // 최근 본 물건·다음 물건·퀴즈 미리보기 (오래 머물게)
        if (!h.includes('/engage.js')) h = h.replace(/<\/body>/i, `<script src="/engage.js?v=${ASSET_V}" defer></script>\n</body>`);
        if (h !== h0) await fs.writeFile(f, h);
      }
    } };
    await walkHtml(DIST);
  }
  // 애드센스: config/ads.json 설정대로 head 코드·광고 자리·ads.txt를 넣거나(켜짐) 자리 표시만 지워요(꺼짐)
  {
    const ads = await loadAds(ROOT); let nAd = 0;
    const walkAd = async (d) => { for (const e of await fs.readdir(d, { withFileTypes: true })) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) { await walkAd(f); continue; }
      if (!e.name.endsWith('.html') || /^google|^naver/.test(e.name)) continue;
      const h0 = await fs.readFile(f, 'utf8'); const h = applyAds(ads, h0, path.relative(DIST, f).split(path.sep).join('/'));
      if (h !== h0) { await fs.writeFile(f, h); if (h.includes('class="ad-slot"')) nAd++; }
    } };
    await walkAd(DIST);
    if (ads.client) await fs.writeFile(path.join(DIST, 'ads.txt'), adsTxt(ads));
    log(`애드센스: ${ads.client ? `게시자 ID 있음, ads.txt 생성, ${ads.enabled ? `광고 켜짐(광고 자리 있는 페이지 ${nAd}개)` : '광고 꺼짐(심사용 코드만)'}` : '게시자 ID 없음(광고 자리 표시만 지움)'}`);
  }
  // Cloudflare Pages는 한 사이트에 파일 2만 개까지라 미리 확인해요 (공유 카드는 다음 단계에서 더해져요)
  { let n = 0; const walk = async (d) => { for (const e of await fs.readdir(d, { withFileTypes: true })) { if (e.isDirectory()) await walk(path.join(d, e.name)); else n++; } };
    await walk(DIST); n += items.filter((it) => it.og).length;
    log(`배포 파일 약 ${n.toLocaleString('ko-KR')}개 (한도 20,000)${n > 18000 ? ' ⚠ 한도에 가까워요. LIST_MAX·OG_MAX_RE를 줄이세요.' : ''}`); }

  if (SITE) {
    // 정본 주소(확장자 없음)로만 알려요. .html 주소는 308로 넘어가서 색인 신호가 나뉘지 않게 해요.
    // 낙찰 결과(ARC_SOLD)는 내용이 고유하고 계속 남는 페이지라 구글 서치콘솔에만 따로 제출해요.
    // 네이버가 읽는 sitemap.xml(인덱스)·robots.txt에는 넣지 않아 '대량 생성 문서' 신호가 섞이지 않게 해요.
    const resultUrls = ARC_SOLD.map((x) => `${SITE}/item/${x.id}`);
    const urls = [`${SITE}/`, `${SITE}/goods`, `${SITE}/report`, ...STATS.urls.map((u) => `${SITE}${u}`), `${SITE}/guide`, ...(guides.urls || []), ...(analysis.urls || []), ...['en/', 'en/how-to-bid', 'en/rules', 'en/glossary', 'zh/', 'zh/how-to-bid', 'zh/rules', 'zh/glossary'].map((u) => `${SITE}/${u}`), `${SITE}/about`, `${SITE}/contact`, ...coll.urls.map((u) => `${SITE}/${u}`), `${SITE}/terms`, `${SITE}/privacy`, ...items.filter((it) => !it.lowValue).map((it) => `${SITE}/item/${it.id}`)];
    log(`사이트맵 ${urls.length + resultUrls.length}개 (핵심·진행 중 물건 ${urls.length}개 + 낙찰 결과 ${resultUrls.length}개는 구글 전용 파일로 분리, 검색 제외 ${items.filter((it) => it.lowValue).length}개)`);
    // lastmod: 물건 페이지는 공고 수정일, 나머지는 이번 빌드 날짜 (검색로봇이 바뀐 페이지부터 다시 가져가게)
    const today0 = String(updatedAt || new Date().toISOString()).slice(0, 10);
    const modOf = new Map(items.map((it) => [`${SITE}/item/${it.id}`, String(it.mod || it.st || '').slice(0, 10)]));
    // 가이드는 원고의 updated 날짜를 lastmod로 써요 (매시간 바뀌는 날짜로 보이지 않게)
    for (const g of guides.list || []) modOf.set(`${SITE}/guides/${g.slug}`, String(g.updated || '').slice(0, 10));
    if (guides.list && guides.list.length) modOf.set(`${SITE}/guides/`, String(guides.list.map((g) => g.updated || '').sort().pop() || '').slice(0, 10));
    for (const x of ARC_SOLD) modOf.set(`${SITE}/item/${x.id}`, String(x.d || '').slice(0, 10));
    // 사이트맵 인덱스로 나눠요: 핵심·가이드(품질 문서)를 먼저 한 파일로, 물건은 1,000개씩.
    // 검색로봇이 '무슨 문서부터 볼지'를 정할 때 품질 문서가 먼저 잡히게 하려는 목적이에요.
    const urlTag = (u) => { const m = modOf.has(u) ? modOf.get(u) : today0; return `<url><loc>${esc(u)}</loc>${/^\d{4}-\d{2}-\d{2}$/.test(m) ? `<lastmod>${m}</lastmod>` : ''}</url>`; };
    const asUrlset = (list) => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${list.map(urlTag).join('\n')}\n</urlset>\n`;
    // 핵심(첫화면·가이드·소개 등 40여 개) / 동네 모아보기(/c/) / 물건 상세를 서로 다른 파일로 나눠요
    const isColl = (u) => /\/c\/[^/]*$/.test(u) || /\/c\/$/.test(u);
    const coreUrls = urls.filter((u) => !u.includes('/item/') && !isColl(u));
    const collUrls = urls.filter(isColl);
    const itemUrls = urls.filter((u) => u.includes('/item/'));
    const SHARD = 1000;
    const shards = [];
    for (let i = 0; i < itemUrls.length; i += SHARD) shards.push(itemUrls.slice(i, i + SHARD));
    await fs.writeFile(path.join(DIST, 'sitemap-core.xml'), asUrlset(coreUrls));
    await fs.writeFile(path.join(DIST, 'sitemap-collections.xml'), asUrlset(collUrls));
    // 낙찰 결과 허브(/results …): 주소는 고정이고 화면은 함수가 그려요. 사이트맵에는 주소만 넣어요.
    if (RHUB.urls.length) await fs.writeFile(path.join(DIST, 'sitemap-hubs.xml'), asUrlset(RHUB.urls.map((u) => `${SITE}${u}`)));
    // 인덱스에는 핵심·가이드·모아보기만 넣어요. 물건 상세 수천 개를 함께 넣으면
    // 신생 도메인에서 '대량으로 찍어 낸 문서'로 보여 사이트 전체가 색인에서 빠질 수 있어요(네이버 12-07 기준 색인 0).
    // 물건 사이트맵 파일은 그대로 만들어 두고(수동 제출·확인용), 새 물건은 RSS·IndexNow로 알려요.
    const indexEntries = [`${SITE}/sitemap-core.xml`];
    if (collUrls.length) indexEntries.push(`${SITE}/sitemap-collections.xml`);
    if (RHUB.urls.length) indexEntries.push(`${SITE}/sitemap-hubs.xml`);
    const shardNames = [];
    for (let i = 0; i < shards.length; i++) {
      const name = `sitemap-items-${i + 1}.xml`;
      await fs.writeFile(path.join(DIST, name), asUrlset(shards[i]));
      shardNames.push(name);
    }
    log(`사이트맵: 인덱스에 핵심 ${coreUrls.length}개 + 모아보기 ${collUrls.length}개 + 낙찰 결과 허브 ${RHUB.urls.length}개 (물건 ${itemUrls.length}개는 ${shardNames.length}개 파일로 만들되 인덱스에서 뺌)`);
    // 낙찰 결과 사이트맵(구글 서치콘솔 제출용). 1,000개씩 나눠 만들고 그 목록을 sitemap-results.xml 인덱스로 묶어요.
    // sitemap.xml(네이버가 읽는 인덱스)에는 넣지 않아요 — 네이버는 core·collections만 읽습니다.
    const resultShards = [];
    for (let i = 0; i < resultUrls.length; i += SHARD) resultShards.push(resultUrls.slice(i, i + SHARD));
    const resultNames = [];
    for (let i = 0; i < resultShards.length; i++) {
      const name = `sitemap-results-${i + 1}.xml`;
      await fs.writeFile(path.join(DIST, name), asUrlset(resultShards[i]));
      resultNames.push(name);
    }
    if (resultNames.length) {
      await fs.writeFile(path.join(DIST, 'sitemap-results.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${resultNames.map((n) => `<sitemap><loc>${esc(`${SITE}/${n}`)}</loc><lastmod>${today0}</lastmod></sitemap>`).join('\n')}\n</sitemapindex>\n`);
      log(`낙찰 결과 사이트맵: ${resultUrls.length}개 → sitemap-results.xml + ${resultNames.length}개 파일(구글 서치콘솔 전용, sitemap.xml 인덱스에는 넣지 않음)`);
    } else {
      for (const n of await fs.readdir(DIST)) if (/^sitemap-results(-\d+)?\.xml$/.test(n)) await fs.rm(path.join(DIST, n));
      log('낙찰 결과 사이트맵: 낙찰 결과가 없어 만들지 않음');
    }
    await fs.writeFile(path.join(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${indexEntries.map((u) => `<sitemap><loc>${esc(u)}</loc><lastmod>${today0}</lastmod></sitemap>`).join('\n')}\n</sitemapindex>\n`);
    // RSS: 네이버 서치어드바이저에 제출하면 새 물건 페이지를 더 빨리 가져가요 (최근 들어온 50건)
    const newest = items.filter((it) => !it.lowValue && !['right', 'stock'].includes(it.sub)).sort((a, b) => String(b.st || '').localeCompare(String(a.st || ''))).slice(0, 50);
    const rfc = (d) => { const t = new Date(d); return isNaN(t) ? new Date().toUTCString() : t.toUTCString(); };
    // 12-14: 네이버가 사이트맵보다 RSS로 새 글을 더 자주 가져가요 → 매일 바뀌는 '오늘의 반값 공매'·이번 주 주목·차종/브랜드/권리 낙찰가 모음도 RSS에 실어요.
    const day0 = kstNow().toISOString().slice(0, 10);
    const halfN = items.filter((it) => !['goods', 'car'].includes(it.cat) && it.rate != null && it.rate <= 50 && it.rate >= 30).length;
    const collRss = [
      coll.urls.includes('c/re-half') ? { title: `오늘의 반값 공매 ${day0.slice(5).replace('-', '/')} — 감정가 50% 이하 부동산 ${halfN}건`, link: '/c/re-half', guid: `/c/re-half#${day0}`, date: `${day0}T08:00:00+09:00`, desc: '여러 번 유찰돼 감정가의 절반 아래로 내려온 온비드 공매 부동산을 싼 순서로 모았어요. 법원 경매가 아닌 온비드 공매예요.' } : null,
      { title: `이번 주 주목할 공매 (${day0.slice(5).replace('-', '/')} 갱신)`, link: '/report', guid: `/report#${day0}`, date: `${day0}T08:00:00+09:00`, desc: '7일 안에 마감되는 물건과 새로 나온 물건 가운데 눈여겨볼 공매를 골랐어요.' },
      ...coll.urls.filter((u) => /^c\/(car|brand|right|gold)-/.test(u)).slice(0, 30).map((u) => ({ title: (coll.titles && coll.titles[u.slice(2)]) || u, link: `/${u}`, guid: `/${u}`, date: updatedAt, desc: '온비드 공매 실제 낙찰가와 지금 입찰 중인 물건 모음이에요(공매24 집계, 참고용).' }))
    ].filter(Boolean);
    await fs.writeFile(path.join(DIST, 'rss.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>공매24 · 새로 올라온 공매 물건</title><link>${SITE}/</link><description>온비드 공매 물건을 매시간 모아 보여드려요.</description><language>ko</language><lastBuildDate>${rfc(updatedAt)}</lastBuildDate>\n${STATS.rss.map((x) => `<item><title>${esc(x.title)}</title><link>${SITE}${x.link}</link><guid isPermaLink="false">${SITE}${x.link}#${esc(x.date)}</guid><pubDate>${rfc(x.date + 'T09:00:00+09:00')}</pubDate><description>${esc(x.desc)}</description></item>\n`).join('')}${newest.map((it) => `<item><title>${esc(`${it.t} - 최저 ${won(it.min)}${it.rate ? ` (감정가의 ${it.rate}%)` : ''}`)}</title><link>${SITE}/item/${esc(it.id)}</link><guid>${SITE}/item/${esc(it.id)}</guid><pubDate>${rfc(it.st || updatedAt)}</pubDate><description>${esc(`${CAT_NAME[it.cat] || ''} 공매 · 입찰 마감 ${kdate(it.en)}`)}</description></item>`).join('\n')}
${collRss.map((x) => `<item><title>${esc(x.title)}</title><link>${SITE}${x.link}</link><guid isPermaLink="false">${SITE}${x.guid}</guid><pubDate>${rfc(x.date)}</pubDate><description>${esc(x.desc)}</description></item>`).join('\n')}
${(analysis.list || []).slice(0, 10).map((a) => `<item><title>${esc(`[공매 분석] ${a.title}`)}</title><link>${SITE}/analysis/${esc(a.slug)}</link><guid>${SITE}/analysis/${esc(a.slug)}</guid><pubDate>${rfc(a.date + 'T06:00:00+09:00')}</pubDate><description>${esc(a.description || '')}</description></item>\n`).join('')}${(guides.list || []).slice().sort((a, b) => String(b.updated).localeCompare(String(a.updated)) || a.order - b.order).slice(0, 10).map((g) => `<item><title>${esc(`[공매 가이드] ${g.title}`)}</title><link>${SITE}/guides/${esc(g.slug)}</link><guid>${SITE}/guides/${esc(g.slug)}</guid><pubDate>${rfc(g.updated || updatedAt)}</pubDate><description>${esc(g.description || '')}</description></item>`).join('\n')}\n</channel></rss>\n`);
    // 네이버 검색로봇(Yeti)·네이버 자체 봇도 전체를 읽을 수 있게 이름을 적어 둬요(* 그룹만으로도 허용되지만, 명시해 두면 진단에서 혼동이 없어요)
    await fs.writeFile(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\n\nUser-agent: Yeti\nAllow: /\n\nUser-agent: NaverBot\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
  } else {
    await fs.writeFile(path.join(DIST, 'robots.txt'), 'User-agent: *\nAllow: /\n');
  }
  // 데이터·사진 출처 표기가 빠진 페이지가 없는지 마지막에 확인해요 (정적 페이지·생성 페이지 모두)
  { const missing = [];
    const walk = async (d) => { for (const e of await fs.readdir(d, { withFileTypes: true })) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) await walk(f);
      else if (e.name.endsWith('.html') && !/^google|^naver/.test(e.name)) {
        const h = await fs.readFile(f, 'utf8');
        const rel = path.relative(DIST, f).replace(/\\/g, '/');
        const intl = /^(en|zh)\//.test(rel); // 영문·중국어 안내는 같은 뜻을 그 나라 말로 적어요
        if (!h.includes('class="src-note"') || (!intl && !h.includes(SRC_MARK))) missing.push(rel);
      }
    } };
    await walk(DIST);
    log(missing.length ? `⚠ 출처 표기 누락 ${missing.length}개: ${missing.slice(0, 5).join(', ')}` : '출처 표기: 모든 HTML 페이지에 있음'); }
  log(`완료: dist/ (물건 페이지 ${items.length}개)`);
}

main().catch((e) => { console.error(e); process.exit(1); });

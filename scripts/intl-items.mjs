// 외국인용 물건 목록 (/en/items, /zh/items)
// 공고 제목을 사전으로 옮기고(못 옮기는 한글 단어는 빼요), 지역은 로마자로, 가격은 원화 + 달러·위안 환산으로 보여줘요.
// 원문(한글) 제목도 함께 보여줘서 온비드에서 찾을 수 있게 해요. 번역은 참고용이에요.
import fs from 'node:fs/promises';
import path from 'node:path';

// ---------- 로마자 표기 (국어의 로마자 표기법 간략판: 지명용) ----------
const I = ['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h'];
const V = ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i'];
const F = ['', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'l', 'k', 'm', 'l', 'l', 'l', 'p', 'l', 'm', 'p', 'p', 't', 't', 'ng', 't', 't', 'k', 't', 'p', 't'];
const ROM_FIX = { 종로: 'Jongno', 동래: 'Dongnae', 강릉: 'Gangneung', 신라: 'Silla', 별내: 'Byeollae', 왕십리: 'Wangsimni', 청량리: 'Cheongnyangni', 대림: 'Daerim', 광명: 'Gwangmyeong' };
function romanize(word) {
  for (const [k, v] of Object.entries(ROM_FIX)) if (word === k) return v;
  let out = '', prevF = -1;
  for (const ch of word) {
    const c = ch.charCodeAt(0) - 0xac00;
    if (c < 0 || c > 11171) { out += ch; prevF = -1; continue; }
    const i = Math.floor(c / 588), v = Math.floor((c % 588) / 28), f = c % 28;
    let ini = I[i];
    if (i === 5) ini = prevF === 8 ? 'l' : (prevF === 21 || prevF === 16 || prevF === 4) ? 'n' : out ? 'r' : 'r';
    out += ini + V[v];
    out += F[f];
    prevF = f;
  }
  return out.charAt(0).toUpperCase() + out.slice(1);
}
// 성남시 분당구 → Seongnam-si Bundang-gu
function romanPlace(s) {
  return String(s || '').split(/\s+/).filter(Boolean).map((w) => {
    const m = /^(.+?)(특별자치시|특별자치도|광역시|특별시|시|군|구|읍|면|동|리)$/.exec(w);
    if (!m || m[1].length < 1) return romanize(w);
    const suf = { 시: 'si', 군: 'gun', 구: 'gu', 읍: 'eup', 면: 'myeon', 동: 'dong', 리: 'ri' }[m[2]];
    return suf ? `${romanize(m[1])}-${suf}` : romanize(m[1]);
  }).join(' ');
}
const SIDO = {
  서울: ['Seoul', '首尔'], 부산: ['Busan', '釜山'], 대구: ['Daegu', '大邱'], 인천: ['Incheon', '仁川'], 광주: ['Gwangju', '光州'], 대전: ['Daejeon', '大田'],
  울산: ['Ulsan', '蔚山'], 세종: ['Sejong', '世宗'], 경기: ['Gyeonggi', '京畿道'], 강원: ['Gangwon', '江原道'], 충북: ['Chungbuk', '忠清北道'], 충남: ['Chungnam', '忠清南道'],
  전북: ['Jeonbuk', '全北'], 전남: ['Jeonnam', '全罗南道'], 경북: ['Gyeongbuk', '庆尚北道'], 경남: ['Gyeongnam', '庆尚南道'], 제주: ['Jeju', '济州']
};
const sidoKey = (sd) => {
  const s = String(sd || '');
  if (/전남.*광주|광주.*전남/.test(s)) return '전남';
  for (const k of Object.keys(SIDO)) if (s.startsWith(k)) return k;
  if (/^충청북/.test(s)) return '충북'; if (/^충청남/.test(s)) return '충남'; if (/^전라북|^전북/.test(s)) return '전북'; if (/^전라남/.test(s)) return '전남';
  if (/^경상북/.test(s)) return '경북'; if (/^경상남/.test(s)) return '경남';
  return '';
};

// ---------- 용도(소분류) ----------
const USE = {
  아파트: ['Apartment', '公寓'], 다세대주택: ['Multi-unit house (villa)', '多户住宅'], 도시형생활주택: ['Small urban apartment', '城市型生活住宅'], 오피스텔: ['Officetel', '商住两用公寓'],
  단독주택: ['Detached house', '独栋住宅'], 기타주거용건물: ['Residential unit', '住宅'], 연립주택: ['Row house', '联排住宅'], 다가구주택: ['Multi-family house', '多户住宅'], 빌라: ['Villa', '别墅式公寓'],
  상가주택: ['Shop-house', '商住楼'], 주상복합: ['Mixed-use apartment', '商住综合楼'], 기숙사: ['Dormitory', '宿舍'], 콘도미니움: ['Condominium', '度假公寓'],
  근린생활시설: ['Shop / small commercial', '商铺'], 기타근린생활시설: ['Shop / small commercial', '商铺'], 업무시설: ['Office', '办公楼'], 사무실: ['Office', '办公室'], 판매시설: ['Retail', '零售商铺'],
  숙박시설: ['Hotel / lodging', '住宿设施'], 창고시설: ['Warehouse', '仓库'], 상업용빌딩: ['Commercial building', '商业楼'], 공장시설: ['Factory', '工厂'], 문화및집회시설: ['Cultural facility', '文化设施'],
  운동시설: ['Sports facility', '运动设施'], 의료시설: ['Medical facility', '医疗设施'], 교육연구시설: ['Education facility', '教育设施'], 위락시설: ['Entertainment facility', '娱乐设施'],
  임야: ['Forest land', '林地'], 전: ['Farmland (dry field)', '旱田'], 답: ['Rice paddy', '水田'], 대지: ['Building site', '宅基地'], 잡종지: ['Miscellaneous land', '杂种地'], 도로: ['Road land', '道路用地'],
  공장용지: ['Factory site', '工厂用地'], 목장용지: ['Ranch land', '牧场用地'], 과수원: ['Orchard', '果园'], 토지: ['Land', '土地'], 기타토지: ['Land', '土地'], 하천: ['River land', '河川用地'], 묘지: ['Cemetery land', '墓地'],
  승용차: ['Car', '轿车'], 화물차: ['Truck', '货车'], 특수자동차: ['Special vehicle', '特种车辆'], 승합차: ['Van', '面包车'], SUV: ['SUV', 'SUV'], 버스: ['Bus', '巴士'], 지게차: ['Forklift', '叉车'], 오토바이: ['Motorcycle', '摩托车'],
  귀금속: ['Gold & jewelry', '黄金首饰'], 시계: ['Watch', '手表'], 명품잡화: ['Luxury goods', '名牌商品'], 도자기: ['Ceramics', '陶瓷'], 미술품: ['Artwork', '艺术品'], 의료장비및용품: ['Medical equipment', '医疗设备'],
  어업장비: ['Fishing equipment', '渔业设备'], 주방기기: ['Kitchen equipment', '厨房设备'], 컴퓨터및주변기기: ['Computers', '电脑'], 사무용기기: ['Office equipment', '办公设备'], 사무용품: ['Office supplies', '办公用品'],
  가구: ['Furniture', '家具'], 토사석: ['Rock & soil', '砂石'], 식료품: ['Food', '食品'], 고철및금속폐기물: ['Scrap metal', '废金属'], 컨테이너및저장소: ['Containers', '集装箱']
};
const SUB_LABEL = { luxury: ['Luxury goods', '名牌商品'], gold: ['Gold & jewelry', '黄金首饰'], elec: ['Electronics', '电子产品'], living: ['Household goods', '生活用品'], machine: ['Machinery', '机械设备'], goods_etc: ['Goods', '物品'], car: ['Car', '汽车'], heavy: ['Heavy equipment', '工程机械'], bike: ['Motorcycle', '摩托车'] };

// ---------- 제목 사전 (긴 말부터 바꿔요) ----------
const WORDS = {
  // 자동차 회사
  현대자동차: ['Hyundai', '现代'], 현대: ['Hyundai', '现代'], 기아: ['Kia', '起亚'], 제네시스: ['Genesis', '捷尼赛思'], 쌍용: ['SsangYong', '双龙'], KG모빌리티: ['KG Mobility', 'KG Mobility'],
  르노삼성: ['Renault Samsung', '雷诺三星'], 르노코리아: ['Renault Korea', '雷诺韩国'], 르노: ['Renault', '雷诺'], 쉐보레: ['Chevrolet', '雪佛兰'], 한국지엠: ['GM Korea', '通用韩国'], 대우: ['Daewoo', '大宇'],
  벤츠: ['Mercedes-Benz', '奔驰'], 메르세데스: ['Mercedes', '梅赛德斯'], 비엠더블유: ['BMW', '宝马'], 아우디: ['Audi', '奥迪'], 폭스바겐: ['Volkswagen', '大众'], 볼보: ['Volvo', '沃尔沃'], 렉서스: ['Lexus', '雷克萨斯'],
  토요타: ['Toyota', '丰田'], 도요타: ['Toyota', '丰田'], 혼다: ['Honda', '本田'], 포르쉐: ['Porsche', '保时捷'], 테슬라: ['Tesla', '特斯拉'], 미니: ['MINI', 'MINI'], 랜드로버: ['Land Rover', '路虎'], 포드: ['Ford', '福特'],
  지프: ['Jeep', '吉普'], 닛산: ['Nissan', '日产'], 인피니티: ['Infiniti', '英菲尼迪'], 마세라티: ['Maserati', '玛莎拉蒂'], 페라리: ['Ferrari', '法拉利'], 람보르기니: ['Lamborghini', '兰博基尼'], 벤틀리: ['Bentley', '宾利'],
  롤스로이스: ['Rolls-Royce', '劳斯莱斯'], 캐딜락: ['Cadillac', '凯迪拉克'], 링컨: ['Lincoln', '林肯'], 푸조: ['Peugeot', '标致'], 두산: ['Doosan', '斗山'], 볼보건설기계: ['Volvo CE', '沃尔沃建筑设备'],
  // 차 모델·종류
  쏘나타: ['Sonata', 'Sonata'], 그랜저: ['Grandeur', 'Grandeur'], 아반떼: ['Avante', 'Avante'], 싼타페: ['Santa Fe', 'Santa Fe'], 투싼: ['Tucson', 'Tucson'], 스타렉스: ['Starex', 'Starex'], 스타리아: ['Staria', 'Staria'],
  포터: ['Porter', 'Porter'], 봉고: ['Bongo', 'Bongo'], 카니발: ['Carnival', 'Carnival'], 쏘렌토: ['Sorento', 'Sorento'], 스포티지: ['Sportage', 'Sportage'], 모닝: ['Morning', 'Morning'], 레이: ['Ray', 'Ray'],
  팰리세이드: ['Palisade', 'Palisade'], 코나: ['Kona', 'Kona'], 넥쏘: ['Nexo', 'Nexo'], 렉스턴: ['Rexton', 'Rexton'], 티볼리: ['Tivoli', 'Tivoli'], 코란도: ['Korando', 'Korando'], 스파크: ['Spark', 'Spark'],
  말리부: ['Malibu', 'Malibu'], 트랙스: ['Trax', 'Trax'], 마티즈: ['Matiz', 'Matiz'], 마이티: ['Mighty', 'Mighty'], 마스터: ['Master', 'Master'], 아이오닉: ['Ioniq', 'Ioniq'], 쏘울: ['Soul', 'Soul'], 니로: ['Niro', 'Niro'],
  카운티: ['County', 'County'], 에쿠스: ['Equus', 'Equus'], 제네시스쿠페: ['Genesis Coupe', 'Genesis Coupe'], 베뉴: ['Venue', 'Venue'], 캐스퍼: ['Casper', 'Casper'], 셀토스: ['Seltos', 'Seltos'], 모하비: ['Mohave', 'Mohave'],
  하이브리드: ['Hybrid', '混合动力'], 수소전기차: ['Hydrogen EV', '氢燃料电池车'], 전기차: ['EV', '电动车'], 냉동탑차: ['Refrigerated truck', '冷藏车'], 냉동차: ['Refrigerated truck', '冷藏车'], 진개덤프: ['Garbage dump truck', '垃圾自卸车'],
  덤프트럭: ['Dump truck', '自卸车'], 덤프: ['Dump truck', '自卸车'], 탑차: ['Box truck', '厢式货车'], 트럭: ['Truck', '卡车'], 중계차: ['Broadcast van', '转播车'], 굴삭기: ['Excavator', '挖掘机'], 굴착기: ['Excavator', '挖掘机'],
  지게차: ['Forklift', '叉车'], 버스: ['Bus', '巴士'], 오토바이: ['Motorcycle', '摩托车'], 승용차: ['Car', '轿车'], 화물차: ['Truck', '货车'], 구급차: ['Ambulance', '救护车'], 캠핑카: ['Camper', '房车'],
  // 귀금속·명품
  골드바: ['Gold bar', '金条'], 금괴: ['Gold bar', '金条'], 순금: ['Pure gold', '纯金'], 귀금속: ['Gold & jewelry', '黄金首饰'], 금반지: ['Gold ring', '金戒指'], 금목걸이: ['Gold necklace', '金项链'], 금팔찌: ['Gold bracelet', '金手镯'],
  반지: ['Ring', '戒指'], 목걸이: ['Necklace', '项链'], 팔찌: ['Bracelet', '手镯'], 귀걸이: ['Earrings', '耳环'], 다이아몬드: ['Diamond', '钻石'], 다이아: ['Diamond', '钻石'], 진주: ['Pearl', '珍珠'],
  시계: ['Watch', '手表'], 롤렉스: ['Rolex', '劳力士'], 까르띠에: ['Cartier', '卡地亚'], 오메가: ['Omega', '欧米茄'], 파텍필립: ['Patek Philippe', '百达翡丽'], 오데마피게: ['Audemars Piguet', '爱彼'], 브라이틀링: ['Breitling', '百年灵'],
  태그호이어: ['TAG Heuer', '泰格豪雅'], 위블로: ['Hublot', '宇舶'], 샤넬: ['Chanel', '香奈儿'], 루이비통: ['Louis Vuitton', '路易威登'], 구찌: ['Gucci', '古驰'], 에르메스: ['Hermès', '爱马仕'], 프라다: ['Prada', '普拉达'],
  디올: ['Dior', '迪奥'], 버버리: ['Burberry', '博柏利'], 몽블랑: ['Montblanc', '万宝龙'], 티파니: ['Tiffany', '蒂芙尼'], 불가리: ['Bulgari', '宝格丽'], 발렌시아가: ['Balenciaga', '巴黎世家'], 생로랑: ['Saint Laurent', '圣罗兰'],
  가방: ['Bag', '包'], 지갑: ['Wallet', '钱包'], 서브마리너: ['Submariner', 'Submariner'], 데이저스트: ['Datejust', 'Datejust'], 콤비: ['two-tone', '双色'],
  // 전자·생활
  노트북: ['Laptop', '笔记本电脑'], 태블릿: ['Tablet', '平板电脑'], 휴대폰: ['Mobile phone', '手机'], 핸드폰: ['Mobile phone', '手机'], 스마트폰: ['Smartphone', '智能手机'], 아이폰: ['iPhone', 'iPhone'], 갤럭시: ['Galaxy', 'Galaxy'],
  아이패드: ['iPad', 'iPad'], 맥북: ['MacBook', 'MacBook'], 컴퓨터: ['Computer', '电脑'], 모니터: ['Monitor', '显示器'], 카메라: ['Camera', '相机'], 텔레비전: ['TV', '电视'], 냉장고: ['Refrigerator', '冰箱'], 세탁기: ['Washing machine', '洗衣机'],
  에어컨: ['Air conditioner', '空调'], 프린터: ['Printer', '打印机'], 서버: ['Server', '服务器'], 비품: ['Office fixtures', '办公用品'], 가구: ['Furniture', '家具'], 다기세트: ['Tea set', '茶具套装'], 찻잔세트: ['Teacup set', '茶杯套装'],
  청자: ['Celadon', '青瓷'], 백자: ['White porcelain', '白瓷'], 도자기: ['Ceramics', '陶瓷'], 항아리: ['Jar', '罐'], 머그컵: ['Mug', '马克杯'], 그림: ['Painting', '画'], 미술품: ['Artwork', '艺术品'],
  // 묶음 표현
  일괄: ['(lot)', '(整批)'], '외 다수': ['and more', '等'], 등: ['etc.', '等'], 세트: ['set', '套']
};
const WORD_KEYS = Object.keys(WORDS).sort((a, b) => b.length - a.length);

function tTitle(t, lang) {
  const L = lang === 'zh' ? 1 : 0;
  let s = String(t || '');
  s = s.replace(/^\S*(청|서|소|원|관|공사|박물관|세무서|구청|시청|군청)\s*보관\s*/, '').replace(/\(모델은 원문 확인\)|원문 확인/g, '')
    .replace(/(19|20)(\d{2})년식/g, (m, a, b) => ` (${a}${b}) `).replace(/(\d+(?:\.\d+)?)\s*톤/g, (m, n) => ` ${n}${L ? '吨' : 't'} `)
    .replace(/Ⅲ/g, ' III').replace(/Ⅱ/g, ' II').replace(/(\d+)\s*점/g, ' ').replace(/외\s*\d+\s*(종|점|건|개)/g, L ? ' 等 ' : ' and more ');
  for (const k of WORD_KEYS) if (s.includes(k)) s = s.split(k).join(` ${WORDS[k][L]} `);
  // 못 옮긴 한글 단어는 빼요 (괄호 안 한글도)
  s = s.replace(/[가-힣]+/g, ' ').replace(/\(\s*\)/g, ' ').replace(/[\[\]]/g, ' ').replace(/\s*,\s*(,\s*)+/g, ', ').replace(/\s+/g, ' ').replace(/^[\s,·\-]+|[\s,·\-]+$/g, '').trim();
  // 같은 말 반복 정리
  const seen = new Set(); s = s.split(' ').filter((w) => { const k = w.toLowerCase(); if (seen.has(k) && k.length > 2) return false; seen.add(k); return true; }).join(' ');
  return s;
}
const meaningful = (s) => /[A-Za-z\u4e00-\u9fff]{2,}/.test(String(s).replace(/\((19|20)\d{2}\)/g, ''));

function areaOf(t) { const m = /(\d[\d,.]*)\s*㎡/.exec(t || ''); return m ? m[1] : ''; }

export function intlItem(it, lang) {
  const L = lang === 'zh' ? 1 : 0;
  const G = it.cat === 'goods' || it.cat === 'car';
  const useSm = String(it.use || '').split(' · ').pop();
  const useLbl = (USE[useSm] || SUB_LABEL[it.sub] || (it.cat === 'car' ? SUB_LABEL.car : G ? SUB_LABEL.goods_etc : ['Property', '房产']))[L];
  const sk = sidoKey(it.sd);
  const sdName = sk ? SIDO[sk][L] : '';
  const sgg = romanPlace(it.sgg);
  let title;
  if (G) {
    const tt = tTitle(it.t, lang);
    title = meaningful(tt) ? (tt.length > 70 ? tt.slice(0, 68) + '…' : tt) : useLbl;
  } else {
    const a = areaOf(it.t);
    title = L ? `${sdName}${sgg ? ' ' + sgg : ''} ${useLbl}${a ? ' ' + a + '㎡' : ''}` : `${useLbl}${a ? ' ' + a + '㎡' : ''} in ${sgg ? sgg + ', ' : ''}${sdName}`;
  }
  // 수도권 주택: 외국인 토지거래허가구역 (서울 전역, 경기 23개 시·군, 인천 대부분 / 오피스텔 제외)
  let permit = '';
  if (it.cat === 'home' && !/오피스텔/.test(useSm + it.t)) permit = sk === '서울' ? 'zone' : (sk === '경기' || sk === '인천') ? 'maybe' : '';
  return { title, kind: useLbl, place: G ? (sdName || '') : [sgg, sdName].filter(Boolean).join(L ? ' ' : ', '), permit };
}

async function fetchFx(log) {
  try {
    const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), 8000);
    const r = await fetch('https://api.frankfurter.app/latest?from=KRW&to=USD,CNY', { signal: ac.signal });
    clearTimeout(tm);
    if (!r.ok) throw new Error(r.status);
    const j = await r.json();
    if (!j.rates || !j.rates.USD) throw new Error('rates');
    return { usd: j.rates.USD, cny: j.rates.CNY, date: j.date };
  } catch (e) { log && log(`환율을 받지 못했어요 (${e.message}) — 외국어 목록에 환산 가격을 빼요`); return null; }
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const TXT = {
  en: {
    htmllang: 'en', title: (n) => `Korean Government Auctions Today: ${n.toLocaleString('en-US')} Cars, Gold, Watches & Apartments in English | Gongmae24`,
    desc: 'Browse live Korean public auctions (Onbid) in English: used cars, gold bars, luxury watches, apartments and land, with prices in won and US dollars. Updated every hour.',
    h1: 'Korean public auctions, in English', lead: 'Live listings from Onbid, the Korean government’s auction site, updated every hour. Prices in won with an approximate dollar value.',
    tabs: [['all', 'All'], ['car', 'Cars'], ['gold', 'Gold & jewelry'], ['luxury', 'Watches & luxury'], ['elec', 'Electronics'], ['other', 'Other goods'], ['home', 'Homes'], ['shop', 'Shops & offices'], ['land', 'Land']],
    sorts: [['end', 'Ending soon'], ['disc', 'Biggest discount'], ['low', 'Lowest price']], search: 'Search (e.g. Rolex, Hyundai, Seoul)', more: 'Show more',
    min: 'Min. bid', of: 'of appraisal', ends: 'Ends', zone: 'Foreigner permit zone', maybe: 'May need foreigner permit', none: 'Nothing matches. Try another category.',
    note: 'Titles and place names are translated automatically from the Korean notice; the Korean title under each item is the official one. Dollar amounts are approximate',
    rate: (fx) => fx ? ` (1 USD ≈ ${Math.round(1 / fx.usd).toLocaleString('en-US')} won, ${fx.date}).` : '.',
    tip: 'Tapping an item opens its full page machine-translated by Google. Before bidding, read the original notice on Onbid.',
    guide: [['/en/', 'Can foreigners bid?'], ['/en/how-to-bid', 'How to bid'], ['/en/rules', 'Rules for foreigners'], ['/en/glossary', 'Korean terms']],
    brand: 'Gongmae24', back: 'Gongmae24 home (Korean)', count: (n) => `${n.toLocaleString('en-US')} items`, cur: '$', disc: 'off'
  },
  zh: {
    htmllang: 'zh-Hans', title: (n) => `今日韩国政府公卖：${n}件汽车、黄金、名表、公寓（中文浏览）| 公卖24`,
    desc: '用中文浏览韩国政府公卖（Onbid）实时物品：二手车、金条、名表、公寓和土地，价格以韩元和人民币显示，每小时更新。',
    h1: '韩国公卖物品（中文浏览）', lead: '来自韩国政府公卖网站 Onbid 的实时物品，每小时更新。价格为韩元，并附人民币参考价。',
    tabs: [['all', '全部'], ['car', '汽车'], ['gold', '黄金首饰'], ['luxury', '名表·名牌'], ['elec', '电子产品'], ['other', '其他物品'], ['home', '住宅'], ['shop', '商铺·办公'], ['land', '土地']],
    sorts: [['end', '即将截止'], ['disc', '折扣最大'], ['low', '价格最低']], search: '搜索（如：劳力士、现代、首尔）', more: '查看更多',
    min: '最低出价', of: '评估价的', ends: '截止', zone: '外国人许可区域', maybe: '可能需要外国人许可', none: '没有符合条件的物品，请换个类别。',
    note: '标题和地名由韩文公告自动翻译，每件物品下方的韩文标题为正式名称。人民币金额为参考价',
    rate: (fx) => fx ? `（1元 ≈ ${Math.round(1 / fx.cny).toLocaleString('en-US')}韩元，${fx.date}）。` : '。',
    tip: '点击物品会打开谷歌机器翻译的详细页面。投标前请务必阅读 Onbid 上的原始公告。',
    guide: [['/zh/', '外国人能参加吗？'], ['/zh/how-to-bid', '如何投标'], ['/zh/rules', '外国人规定'], ['/zh/glossary', '韩语术语']],
    brand: '公卖24', back: '公卖24首页（韩文）', count: (n) => `共${n}件`, cur: '¥', disc: ''
  }
};

const grp = (r) => r.c === 'car' ? 'car' : r.c === 'goods' ? (r.s === 'gold' ? 'gold' : r.s === 'luxury' ? 'luxury' : r.s === 'elec' ? 'elec' : 'other') : r.c === 'home' ? 'home' : r.c === 'shop' ? 'shop' : r.c === 'land' ? 'land' : 'other';

export async function buildIntlItems({ items, DIST, SITE, ASSET_V, updatedAt, SRC_NOTE, log, isTrap }) {
  const fx = await fetchFx(log);
  const pick = items.filter((it) => !['right', 'stock'].includes(it.sub) && it.min && !(isTrap && isTrap(it)) && !/압수물|제품류/.test(it.t));
  const rows = { en: [], zh: [] };
  for (const it of pick) {
    for (const lang of ['en', 'zh']) {
      const x = intlItem(it, lang);
      rows[lang].push({ id: it.id, c: it.cat, s: it.sub || '', t: x.title, k: it.t, p: x.place, m: it.min, a: it.appr || 0, r: it.rate || 0, e: it.en ? String(it.en).slice(0, 16) : '', i: it.thumb || '', z: x.permit });
    }
  }
  await fs.mkdir(path.join(DIST, 'data'), { recursive: true });
  for (const lang of ['en', 'zh']) {
    await fs.writeFile(path.join(DIST, 'data', `intl-${lang}.json`), JSON.stringify({ fx, at: updatedAt, items: rows[lang] }));
    await fs.mkdir(path.join(DIST, lang), { recursive: true });
    await fs.writeFile(path.join(DIST, lang, 'items.html'), page(lang, rows[lang], fx, SITE, ASSET_V, SRC_NOTE));
  }
  log && log(`외국어 물건 목록: ${pick.length}건 (영어·중국어)${fx ? `, 환율 ${fx.date}` : ''}`);
  return { urls: ['en/items', 'zh/items'] };
}

function fmtMoney(lang, w, fx) {
  const won = '₩' + Math.round(w).toLocaleString('en-US');
  if (!fx) return won;
  const v = lang === 'zh' ? w * fx.cny : w * fx.usd;
  const r = v >= 1000 ? Math.round(v / 10) * 10 : Math.round(v);
  return `${won} <small>≈ ${lang === 'zh' ? '¥' : '$'}${r.toLocaleString('en-US')}</small>`;
}
function endTxt(lang, e) { const m = /^\d{4}-(\d{2})-(\d{2})/.exec(e || ''); if (!m) return ''; return lang === 'zh' ? `${+m[1]}月${+m[2]}日` : `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m[1] - 1]} ${+m[2]}`; }

function card(lang, r, fx) {
  const T = TXT[lang];
  const href = `https://gongmae24-com.translate.goog/item/${encodeURIComponent(r.id)}?_x_tr_sl=ko&_x_tr_tl=${lang === 'zh' ? 'zh-CN' : 'en'}&_x_tr_hl=${lang === 'zh' ? 'zh-CN' : 'en'}`;
  return `<a class="ix-card" href="${esc(href)}" rel="noopener">${r.i ? `<img src="${esc(r.i)}" alt="" loading="lazy">` : '<span class="ix-noimg"></span>'}<span class="ix-body"><b>${esc(r.t)}</b><span class="ix-ko" lang="ko">${esc(r.k)}</span><span class="ix-price">${fmtMoney(lang, r.m, fx)}</span><span class="ix-meta">${r.r && r.r < 100 ? `<em>${lang === 'zh' ? `${T.of}${r.r}%` : `${r.r}% ${T.of}`}</em> · ` : ''}${r.p ? esc(r.p) + ' · ' : ''}${T.ends} ${endTxt(lang, r.e)}</span>${r.z ? `<span class="ix-flag">${r.z === 'zone' ? T.zone : T.maybe}</span>` : ''}</span></a>`;
}

function page(lang, rows, fx, SITE, ASSET_V, SRC_NOTE) {
  const T = TXT[lang];
  const now = Date.now();
  const first = rows.filter((r) => !r.e || new Date(r.e + ':00+09:00').getTime() > now).sort((a, b) => ((b.c === 'goods' || b.c === 'car') - (a.c === 'goods' || a.c === 'car')) || (!!b.i - !!a.i) || a.e.localeCompare(b.e)).slice(0, 24);
  const url = `${SITE || 'https://gongmae24.com'}/${lang}/items`;
  return `<!doctype html>
<html lang="${T.htmllang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(T.title(rows.length))}</title>
<meta name="description" content="${esc(T.desc)}">
<link rel="canonical" href="${url}">
<link rel="alternate" hreflang="en" href="${(SITE || 'https://gongmae24.com')}/en/items">
<link rel="alternate" hreflang="zh-Hans" href="${(SITE || 'https://gongmae24.com')}/zh/items">
<link rel="alternate" hreflang="ko" href="${(SITE || 'https://gongmae24.com')}/">
<meta property="og:title" content="${esc(T.title(rows.length))}"><meta property="og:description" content="${esc(T.desc)}"><meta property="og:image" content="https://gongmae24.com/og.png">
<meta name="theme-color" content="#F3EFE7">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" media="print" onload="this.onload=null;this.media='all'"><noscript><link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"></noscript>
<link rel="stylesheet" href="/style.css?v=${ASSET_V}">
</head>
<body>
<div class="app intl ix">
<div class="topbar">
<a class="icon-btn" href="/${lang}/" aria-label="${esc(T.back)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></a>
<span class="topbar-title">${esc(T.brand)}</span>
<span style="width:44px"></span>
</div>
<header class="guide-hero ix-hero">
<h1>${esc(T.h1)}</h1>
<p>${esc(T.lead)}</p>
<nav class="toc" aria-label="Guide">${T.guide.map(([h, l]) => `<a href="${h}">${esc(l)}</a>`).join('')}</nav>
</header>
<section class="ix-tools">
<label class="sr-only" for="ixq">${esc(T.search)}</label>
<input id="ixq" type="search" placeholder="${esc(T.search)}" autocomplete="off">
<div class="ix-tabs" role="tablist">${T.tabs.map(([k, l], i) => `<button type="button" role="tab" data-g="${k}" aria-selected="${i ? 'false' : 'true'}">${esc(l)}</button>`).join('')}</div>
<div class="ix-sort"><span id="ixCount">${esc(T.count(rows.length))}</span><select id="ixSort" aria-label="Sort">${T.sorts.map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select></div>
</section>
<div class="ix-list" id="ixList">${first.map((r) => card(lang, r, fx)).join('')}</div>
<button type="button" class="btn-outline ix-more" id="ixMore">${esc(T.more)}</button>
<p class="disclaimer">${esc(T.note)}${esc(T.rate(fx))} ${esc(T.tip)}</p>
${SRC_NOTE || ''}
</div>
<script>window.IX=${JSON.stringify({ lang, T: { min: T.min, of: T.of, ends: T.ends, zone: T.zone, maybe: T.maybe, none: T.none, count: lang === 'zh' ? '共{n}件' : '{n} items' } }).replace(/</g, '\\u003c')};</script>
<script src="/intl-items.js?v=${ASSET_V}" defer></script>
</body>
</html>`;
}

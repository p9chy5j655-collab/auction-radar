(function () {
  'use strict';
  // 페이지마다 없는 요소가 있어도 오류 없이 넘어가도록 빈 요소를 돌려줘요
  var DUMMY = document.createElement('div');
  var $ = function (id) { return document.getElementById(id) || DUMMY; };
  var MODE = document.body.getAttribute('data-mode') || 'goods'; // goods: 동산·차량 구경, re: 부동산
  var allItems = [];
  var SINCE = {}, sinceN = 0, sinceDone = false;
  var PAGE = 24; // PC 3열·4열 모두 줄이 딱 맞게
  var CAT = { home: '아파트·주택', shop: '상가·업무', land: '토지', etc: '기타 부동산', goods: '동산', car: '차량' };
  var SUB = { right: '주식·채권·권리', gold: '금·귀금속', luxury: '명품·시계', elec: '전자기기', machine: '기계·장비', living: '생활·가구', stock: '재고·원자재', goods_etc: '기타 동산', car: '자동차', bike: '오토바이', heavy: '중장비·선박' };
  // 구경하는 재미가 있는 물건(이색): 주식·채권·재고·기계는 빼요
  var ODD = { luxury: 1, gold: 1, elec: 1, living: 1, car: 1, heavy: 1 };
  var GROUP = { luxury: 'gL', gold: 'gL', elec: 'eL', living: 'eL', car: 'cH', heavy: 'cH', right: 'oR', machine: 'oR', stock: 'oR', goods_etc: 'oR' };
  function isOdd(it) { return !!ODD[it.sub] || (!it.sub && (it.cat === 'goods' || it.cat === 'car')); }
  var GOODS_CATS = [['luxury', '명품·시계'], ['gold', '금·귀금속'], ['elec', '전자기기'], ['car', '자동차'], ['living', '생활·가구'], ['machine', '기계·장비'], ['heavy', '중장비·선박'], ['oR', '권리·기타']];
  function grp(it) {
    if (MODE === 'goods') return ({ right: 'oR', stock: 'oR', goods_etc: 'oR', bike: 'car' })[it.sub] || it.sub || it.cat;
    return GROUP[it.sub] || it.cat;
  }
  function catLabel(it) { return SUB[it.sub] || CAT[it.cat]; }
  function iconKey(it) { return it.sub && ICON[it.sub] ? it.sub : it.cat; }
  var ICON = {
    home: '<path d="M4 21V9l8-5 8 5v12"/><path d="M9 21v-6h6v6"/>',
    shop: '<path d="M4 9l1-5h14l1 5"/><path d="M4 9v11h16V9"/><path d="M4 9h16"/><path d="M10 20v-5h4v5"/>',
    land: '<path d="M3 20l6-9 4 5 3-4 5 8z"/><circle cx="17" cy="6" r="2"/>',
    etc: '<rect x="3" y="7" width="18" height="13" rx="1"/><path d="M8 7V4h8v3"/>',
    goods: '<path d="M6 3h12l3 6-9 12L3 9z"/><path d="M3 9h18"/><path d="M12 21L8 9l4-6 4 6z"/>',
    car: '<path d="M5 16l1.5-5a2 2 0 0 1 2-1.5h7a2 2 0 0 1 2 1.5L19 16"/><rect x="3" y="16" width="18" height="3" rx="1"/><circle cx="7.5" cy="19.5" r="1.5"/><circle cx="16.5" cy="19.5" r="1.5"/>',
    luxury: '<path d="M6 3h12l3 6-9 12L3 9z"/><path d="M3 9h18"/><path d="M12 21L8 9l4-6 4 6z"/>',
    gold: '<path d="M4 17l2-6h12l2 6z"/><path d="M8 11l1.5-5h5L16 11"/><path d="M4 17h16"/>',
    elec: '<rect x="4" y="5" width="16" height="11" rx="1.5"/><path d="M2 19h20"/>',
    living: '<path d="M4 12V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4"/><path d="M3 12h18v5H3z"/><path d="M5 17v2M19 17v2"/>',
    machine: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
    stock: '<path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/>',
    right: '<path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6"/><path d="M9 13h7M9 17h5"/>',
    goods_etc: '<path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4"/>',
    heavy: '<path d="M3 17h11v-5H8l-2 5"/><path d="M14 13l4-7 3 2-2 5"/><circle cx="6" cy="19" r="1.5"/><circle cx="12" cy="19" r="1.5"/>'
  };
  var HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>';
  var SHARE = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>';
  var PRICES = [
    { id: 'any', label: '상관없음', lo: 0, hi: Infinity },
    { id: 'u1', label: '1억 이하', lo: 0, hi: 1e8 },
    { id: 'u3', label: '1~3억', lo: 1e8, hi: 3e8 },
    { id: 'u6', label: '3~6억', lo: 3e8, hi: 6e8 },
    { id: 'o6', label: '6억 이상', lo: 6e8, hi: Infinity }
  ];

  var PURPOSES = [
    { id: 'live', label: '내가 살 집' },
    { id: 'invest', label: '투자 목적' },
    { id: 'small', label: '소액 재테크' },
    { id: 'fun', label: '구경·이색 물건' }
  ];
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 저장 불가 환경 */ } }
  };

  var data = { items: [], demo: false };
  var st = { tab: 'top', cat: 'all', sido: '', q: '', sort: 'auto', shown: PAGE, flt: {}, fs: fsDefault(), nogrp: '' };
  // 12-18 필터 시트: 지역(여러 곳)·가격 구간·마감·유찰·위험 제외
  function fsDefault() { return { sd: [], pmin: 0, pmax: 10, end: 0, fails: 0, safe: 0 }; }
  var FS_P = [0, 1e6, 3e6, 5e6, 1e7, 3e7, 5e7, 1e8, 3e8, 5e8, 1e9];
  var FS_PL = ['0', '100만', '300만', '500만', '1천만', '3천만', '5천만', '1억', '3억', '5억', '10억'];
  function passFs(it, f) {
    f = f || st.fs;
    if (f.sd.length && f.sd.indexOf(shortSido(it.sd)) === -1) return false;
    if (f.pmin > 0 && (it.min == null || it.min < FS_P[f.pmin])) return false;
    if (f.pmax < 10 && (it.min == null || it.min > FS_P[f.pmax])) return false;
    if (f.end) { var h = hoursLeft(it); if (!(h > 0 && h <= f.end * 24)) return false; }
    if (f.fails === -1 && (it.fails || 0) > 0) return false;
    if (f.fails > 0 && (it.fails || 0) < f.fails) return false;
    if (f.safe && (it.risk || it.jb || lowball(it))) return false;
    return true;
  }
  function fsActive(f) { f = f || st.fs; return (f.sd.length ? 1 : 0) + (f.pmin > 0 || f.pmax < 10 ? 1 : 0) + (f.end ? 1 : 0) + (f.fails ? 1 : 0) + (f.safe ? 1 : 0); }
  function fsPriceTxt(f) { if (f.pmin === 0 && f.pmax === 10) return '전체'; return (f.pmin ? FS_PL[f.pmin] : '0') + ' ~ ' + (f.pmax < 10 ? FS_PL[f.pmax] : '10억 이상'); }
  // 조건 버튼 (겹쳐서 고를 수 있어요). fl·jb는 빌드에서 공고 원문과 물건명으로 표시해 둬요
  var FLT = [
    ['half', '반값', function (i) { return isHalf(i); }],
    ['f3', '유찰 3회 이상', function (i) { return (i.fails || 0) >= 3; }, 're'],
    ['soon', '마감 임박', function (i) { return hoursLeft(i) <= 48 && hoursLeft(i) > 0; }],
    ['new', '새로 나옴', function (i) { return !!i.isNew; }],
    ['upcoming', '입찰 예정', function (i) { return !!notStarted(i); }],
    ['u1m', '100만원 이하', function (i) { return i.min != null && i.min <= 1e6; }, 'goods'],
    ['u1e', '1억 이하', function (i) { return i.min != null && i.min <= 1e8; }, 're'],
    ['nodh', '대항력 임차인 안내 없음', function (i) { return i.fl != null && i.fl.indexOf('dh') === -1; }, 're'],
    ['nojb', '지분 아닌 것만', function (i) { return !i.jb; }, 're'],
    ['safe', '위험 신호 없음', function (i) { return !i.risk && !lowball(i); }]
  ];
  // 초보자에게 조건 버튼이 너무 많지 않게 3개만 바로 보여요. 나머지(새로 나옴·위험 신호 없음 등)는 '필터' 안에 있어요.
  var FLT_MAIN = { goods: ['half', 'soon', 'u1m'], re: ['half', 'u1e', 'f3'] };
  function fltDefs() { var keep = FLT_MAIN[MODE] || []; return FLT.filter(function (f) { return (!f[3] || f[3] === MODE) && (!f[4] || f[4]()) && (keep.indexOf(f[0]) !== -1 || st.flt[f[0]]); }); }
  function passFlt(it, extra) {
    for (var k in st.flt) if (st.flt[k]) { var d = FLT.filter(function (f) { return f[0] === k; })[0]; if (d && !d[2](it)) return false; }
    if (extra) { var e = FLT.filter(function (f) { return f[0] === extra; })[0]; if (e && !e[2](it)) return false; }
    return true;
  }
  var liked = store.get('ar_liked', {});
  var cond = store.get('ar_cond', null);
  if (cond && !cond.purpose) cond.purpose = 'invest';
  var draft = cond ? { sidos: cond.sidos.slice(), price: cond.price, purpose: cond.purpose } : { sidos: [], price: 'any', purpose: '' };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function won(v) {
    if (v == null) return '비공개';
    // 1만 원 미만은 '0.7만' 대신 그대로: 7,000원 → '7천', 1,540원 → '1,540'
    if (v > 0 && v < 10000) return Math.round(v).toLocaleString('ko-KR') + '원';
    var man = Math.round(v / 10000);
    if (man >= 10000) {
      var eok = Math.floor(man / 10000), rest = man % 10000;
      return eok.toLocaleString('ko-KR') + '억' + (rest ? ' ' + rest.toLocaleString('ko-KR') + '만' : '');
    }
    return man.toLocaleString('ko-KR') + '만';
  }
  function wonU(v) { var w = won(v); return /원$|비공개/.test(w) ? w : w + '원'; }
  function hoursLeft(it) { return it.en ? (new Date(it.en).getTime() - Date.now()) / 3600e3 : Infinity; }
  function notStarted(it) { return it.st && new Date(it.st).getTime() > Date.now(); }
  function ddayLabel(it) {
    if (notStarted(it)) {
      var d = new Date(it.st);
      return '입찰 예정 ' + (d.getMonth() + 1) + '.' + d.getDate();
    }
    var h = hoursLeft(it);
    if (!isFinite(h)) return '';
    if (h < 0) return '마감';
    // 남은 시간이 아니라 한국 달력 날짜로 '오늘/내일/D-n'을 정해요
    var kday = function (t) { return Math.floor((t + 9 * 3600e3) / 864e5); };
    var dd = kday(new Date(it.en).getTime()) - kday(Date.now());
    if (dd <= 0) return '오늘 마감 ' + Math.max(1, Math.floor(h)) + '시간 남음';
    if (dd === 1) return '내일 마감';
    return '마감 D-' + dd;
  }
  // 감정가 30% 미만은 숨은 조건(인수 보증금·지분 등)이 많아 추천에서 빼요
  function lowball(it) { return !!it.trap || (it.rate != null && it.rate < 30); }
  function cheapOdd(it) { return isOdd(it) && it.min != null && it.min <= 1000000 && !it.risk && !lowball(it); }
  function isHalf(it) { return it.rate != null && it.rate <= 50 && !lowball(it); }
  function isCheap(it) { return it.cat === 'home' && it.mkt && !it.mkt.est && it.mkt.ratio <= 85 && it.mkt.ratio >= 40 && !lowball(it); }
  function isGd(i) { return i.cat === 'goods' || i.cat === 'car'; }
  // 검색: 띄어쓰기·대소문자 무시, 흔한 다른 표기도 함께 찾아요
  var SYN = [['그랜저', '그랜져'], ['아이폰', 'iphone'], ['벤츠', 'benz', 'mercedes'], ['bmw', '비엠더블유', '비엠'], ['롤렉스', 'rolex'], ['샤넬', 'chanel'], ['구찌', 'gucci'], ['루이비통', 'louis', 'vuitton'], ['에르메스', 'hermes'], ['까르띠에', 'cartier'], ['오메가', 'omega'], ['맥북', 'macbook'], ['아이패드', 'ipad'], ['갤럭시', 'galaxy'], ['삼성', 'samsung'], ['애플', 'apple'], ['포르쉐', 'porsche'], ['아우디', 'audi'], ['제네시스', 'genesis'], ['쏘나타', '소나타'], ['스타렉스', '스타랙스'], ['아파트', 'apt'], ['오피스텔', '오피스탤'], ['금', '골드', 'gold'], ['노트북', '랩탑', 'laptop']];
  function norm(t) { return String(t || '').toLowerCase().replace(/Ⅰ/g, '1').replace(/Ⅱ/g, '2').replace(/Ⅲ/g, '3').replace(/Ⅳ/g, '4').replace(/Ⅴ/g, '5').replace(/\s+/g, ''); }
  function qVariants(q) {
    var n = norm(q), out = [n];
    SYN.forEach(function (g) { g.forEach(function (w) { if (n.indexOf(norm(w)) !== -1) g.forEach(function (v) { var x = n.replace(norm(w), norm(v)); if (out.indexOf(x) === -1) out.push(x); }); }); });
    return out;
  }
  // 칸마다 따로 비교해요 (띄어쓰기를 지워 '인천광역시 계양구'가 '시계'로 잡히는 일 방지)
  function hay(it, short) {
    // 집은 '아파트·주택' 대신 실제 용도(아파트·다세대주택 등)로 찾아요: '서울 아파트'에 빌라가 섞이지 않게
    var f = [it.t, it.cat === 'home' ? (it.use || '주택') : (CAT[it.cat] || ''), it.sub === 'heavy' ? '' : (SUB[it.sub] || ''), (it.bl && it.bl.p) || ''];
    if (!short) f.push(it.sd || '', it.sgg || '', it.emd || '', (it.bl && it.bl.bn) || '');
    return f.map(norm).join('|');
  }
  function matchQ(it, vs) {
    var h = hay(it, vs[0] && vs[0].length < 2);
    for (var i = 0; i < vs.length; i++) {
      // 연도(예: 2020)는 다른 숫자(20205㎡)에 섞이지 않게 숫자 경계로 찾아요
      if (/^(19|20)\d{2}$/.test(vs[i])) { if (new RegExp('(^|[^0-9])' + vs[i] + '([^0-9]|$)').test(h)) return true; continue; }
      if (h.indexOf(vs[i]) !== -1) return true;
    }
    return false;
  }
  // 여러 낱말 검색('서울 아파트', '경기 반값 토지'): 통째로 맞거나, 낱말마다 모두 맞으면 찾아요.
  // '반값'·'마감'은 이름이 아니라 조건으로 봐요 (감정가 50% 이하, 48시간 안에 마감)
  var Q_FLAGS = { '반값': 'half', '반값이하': 'half', '마감': 'soon', '마감임박': 'soon', '곧마감': 'soon' };
  function parseQ(q) {
    var toks = String(q || '').trim().split(/\s+/).filter(Boolean), flags = {}, rest = [];
    toks.forEach(function (t) { var f = Q_FLAGS[norm(t)]; if (f) flags[f] = 1; else rest.push(t); });
    return { all: qVariants(q), toks: rest.map(qVariants), flags: flags, multi: toks.length > 1 || Object.keys(flags).length > 0 };
  }
  function matchQuery(it, pq) {
    if (pq.flags.half && !isHalf(it)) return false;
    if (pq.flags.soon && !(hoursLeft(it) <= 48 && hoursLeft(it) > 0)) return false;
    if (!pq.toks.length) return true;
    if (matchQ(it, pq.all)) return true;
    return pq.multi && pq.toks.every(function (vs) { return matchQ(it, vs); });
  }
  function matchText(text, pq) {
    var h = norm(text);
    if (pq.all.some(function (v) { return h.indexOf(v) !== -1; })) return true;
    return pq.multi && !pq.flags.half && !pq.flags.soon && pq.toks.length > 0 && pq.toks.every(function (vs) { return vs.some(function (v) { return h.indexOf(v) !== -1; }); });
  }
  function regionHit(it, vs) { var r = norm((it.sd || '') + (it.sgg || '') + (it.emd || '')); return vs.some(function (v) { return r.indexOf(v) !== -1; }) ? 1 : 0; }
  function eulReul(w) {
    var c = String(w || '').trim().slice(-1), code = c.charCodeAt(0);
    if (code >= 0xAC00 && code <= 0xD7A3) return w + ((code - 0xAC00) % 28 ? '을' : '를');
    if (/[013678]/.test(c) || /[LMNR]/i.test(c)) return w + '을';
    return w + '를';
  }
  function isRight(i) { return i.sub === 'right' || i.sub === 'stock'; }
  var RE_CATS = [['home', '아파트·주택'], ['shop', '상가·업무'], ['land', '토지']];
  function score(it) {
    var s = 0;
    if (it.cat === 'home') s += 3; else if (it.cat === 'shop' || isOdd(it)) s += 1.5;
    if (it.thumb) s += MODE === 'goods' ? 3 : 1; // 구경 화면은 사진 있는 물건을 더 앞으로
    if ((it.cat === 'goods' || it.cat === 'car') && it.rate == null) s -= 2;
    if (/서울|경기/.test(it.sd)) s += 2;
    if (it.rate != null && !lowball(it)) s += Math.max(0, (100 - it.rate) / 12);
    if (isCheap(it)) s += Math.max(0, (100 - it.mkt.ratio) / 6);
    if (hoursLeft(it) < 72) s += 1;
    if (notStarted(it)) s -= 1;
    if (it.isNew) s += 1;
    if (it.rank) s += Math.max(0, 4 - it.rank / 5);
    s -= (it.risk || 0) * 1.5;
    return s;
  }
  function fitScore(it, c) {
    var s = score(it);
    var disc = it.rate != null ? 100 - it.rate : 0;
    var mk = it.mkt ? 100 - it.mkt.ratio : 0;
    if (c.purpose === 'live') s += mk / 4 - (it.risk || 0) * 3 + (it.cat === 'home' ? 2 : 0);
    else if (c.purpose === 'invest') s += disc / 8 + mk / 3;
    else if (c.purpose === 'small') s += it.min != null ? Math.max(0, 6 - it.min / 2e7) : 0;
    else if (c.purpose === 'fun') s += (isOdd(it) ? 6 : 0) + disc / 10;
    return s;
  }
  function matchesCond(it, c) {
    if (!c) return false;
    // 비상장주식·채권 같은 권리 물건은 맞춤 추천에서 빼요 (초보자에게 맞지 않아요)
    if (isRight(it)) return false;
    if (c.purpose === 'live' && it.cat !== 'home') return false;
    if (c.purpose === 'invest' && ['home', 'shop', 'land'].indexOf(it.cat) === -1) return false;
    if (c.purpose === 'small' && (it.min == null || it.min > 1e8)) return false;
    if (c.purpose === 'fun' && !isOdd(it)) return false;
    if (c.sidos.length && c.sidos.indexOf(shortSido(it.sd)) === -1) return false;
    var p = PRICES.filter(function (x) { return x.id === c.price; })[0] || PRICES[0];
    if (it.min == null) return c.price === 'any';
    return it.min >= p.lo && it.min < p.hi;
  }
  // 화면에 보이는 지역 이름 (데이터 값은 그대로 두고 글자만 다듬어요)
  function sdLabel(s) { return s === '전남광주통합' ? '전남·광주' : s; }
  function shortSido(sd) {
    return String(sd || '').replace(/특별자치시|특별자치도|특별시|광역시|도$/g, '').replace(/^충청북$/, '충북').replace(/^충청남$/, '충남').replace(/^전라북$|^전북$/, '전북').replace(/^전라남$/, '전남').replace(/^경상북$/, '경북').replace(/^경상남$/, '경남') || '기타';
  }

  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }
  function itemUrl(it) { return '/item/' + encodeURIComponent(it.id); }
  function share(it) {
    var url = new URL(itemUrl(it), location.href).href;
    var title = it.t + ' · 최저 ' + won(it.min) + (it.rate ? ' (감정가의 ' + it.rate + '%)' : '');
    if (window.arShareCount) window.arShareCount();
    if (navigator.share) { navigator.share({ title: title, url: url }).catch(function () {}); return; }
    copyText(title + '\n' + url);
  }
  function copyText(txt) {
    var done = function () { toast('링크를 복사했어요. 카톡에 붙여넣어 보세요.'); };
    function legacy() {
      try { var ta = document.createElement('textarea'); ta.value = txt; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); var ok = document.execCommand('copy'); document.body.removeChild(ta); if (ok) return done(); } catch (e) {}
      window.prompt('아래 주소를 길게 눌러 복사하세요', txt);
    }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(txt).then(done, legacy); else legacy();
  }
  function shareSite() {
    var url = location.origin + (MODE === 'goods' ? '/goods' : '/');
    var t = MODE === 'goods' ? '공매24 - 롤렉스·명품·차까지, 나라가 파는 반값 물건 구경하기' : '공매24 - 감정가 반값 아파트·땅 공매 물건 모아보기';
    if (window.arShareCount) window.arShareCount();
    if (navigator.share) { navigator.share({ title: t, text: t, url: url }).catch(function () {}); return; }
    copyText(t + '\n' + url);
  }

  // ---------- 그리기 ----------
  function tabsDef() {
    var t;
    if (MODE === 'goods') {
      t = [
        { id: 'top', label: '추천', head: '추천 물건', sub: '사진이 있고 눈길 끄는 물건을 먼저 보여드려요.' },
        { id: 'closing', label: '곧 마감', head: '48시간 안에 마감', sub: '입찰 마감이 가까운 순서예요.', hidden: true },
        { id: 'new', label: '새로 들어온', head: '새로 들어온 물건', sub: '최근 48시간 안에 입찰이 시작됐거나 바뀐 물건이에요.', hidden: true },
        { id: 'half', label: '반값', head: '감정가 50% 이하 물건', sub: '여러 번 유찰돼 값이 많이 내려간 물건이에요.', hidden: true },
        { id: 'cheapodd', label: '100만원 이하', head: '100만원 이하로 시작하는 물건', sub: '최저가가 100만원 이하이고 위험 신호가 없는 물건이에요.', hidden: true },
        { id: 'rank', label: '온비드 인기', head: '온비드에서 관심 많은 물건', sub: '온비드에서 일주일간 관심 저장이 많았던 순위예요.' }
      ];
    } else {
      t = [
        { id: 'top', label: '주목', head: '주목할 물건', sub: '할인 폭, 지역, 주변 시세와의 차이를 함께 따져 골랐어요.' },
        { id: 'rank', label: '온비드 인기', head: '온비드에서 관심 많은 물건', sub: '온비드에서 일주일간 관심 저장이 많았던 순위예요.' },
        { id: 'half', label: '반값', head: '감정가 50% 이하 물건', sub: '여러 번 유찰돼 값이 많이 내려간 물건이에요.', hidden: true },
        { id: 'cheap', label: '시세보다 싼', head: '같은 단지 실거래보다 싼 아파트', sub: '최저가가 같은 단지 비슷한 면적 실거래 중간값의 85% 이하예요.' },
        { id: 'new', label: '새 물건', head: '새로 올라온 물건', sub: '최근 48시간 안에 입찰이 시작됐거나 바뀐 물건이에요.', hidden: true },
        { id: 'closing', label: '마감 임박', head: '48시간 안에 마감', sub: '입찰 마감이 가까운 순서예요.', hidden: true },
      ];
    }
    if (!data.items.some(function (i) { return i.rank; })) t = t.filter(function (x) { return x.id !== 'rank'; });
    // 실거래가 자료가 없는 날에는 '시세보다 싼' 탭을 숨겨요 (0건 탭이 보이지 않게)
    if (!data.items.some(isCheap)) t = t.filter(function (x) { return x.id !== 'cheap'; });
    if (!data.items.some(function (i) { return i.isNew; })) t = t.filter(function (x) { return x.id !== 'new'; });
    // 진열 줄의 '전체'에서만 여는 숨은 목록 (탭 줄에는 열렸을 때만 보여요)
    t.push({ id: 'upcoming', label: '입찰 예정', head: '곧 입찰이 시작돼요', sub: '아직 입찰 전이라 미리 보고 관심 등록해 둘 수 있어요. 시작이 빠른 순서예요.', hidden: true });
    t.push({ id: 'halfre', label: '반값 부동산', head: '반값까지 내려온 부동산', sub: '감정가 50% 이하인 집·땅·상가예요. 위험 신호가 있는 물건은 뺐어요.', hidden: true });
    t.push({ id: 'under1', label: '1억 이하 집', head: '1억 이하로 시작하는 집', sub: '최저 입찰가가 1억 원 이하인 아파트·주택이에요.', hidden: true });
    t.push({ id: 'metro', label: '수도권 80% 이하', head: '수도권 집·상가, 감정가 80% 이하', sub: '서울·경기·인천의 집·상가 중 감정가의 80% 이하로 시작하는 물건이에요.', hidden: true });
    if (MODE === 'goods') t.push({ id: 'cheap', label: '시세보다 낮게', head: '같은 단지 실거래가보다 낮게 시작하는 아파트', sub: '최저가가 같은 단지 비슷한 면적 실거래 중간값의 85% 이하예요.', hidden: true });
    if (cond) t.unshift({ id: 'cond', label: '맞춤', head: '나에게 맞는 물건', sub: '' });
    if (afP) t.unshift({ id: 'afford', label: '내 예산', head: '내 돈으로 살 수 있는 물건', sub: '부동산은 대출 규칙(LTV·DSR)까지, 동산은 현금으로, 차는 ' + (afP.carLoan ? '신용대출(5년)까지 더해' : '현금으로(취득세 약 7% 포함)') + ' 계산했어요. 실제 대출 한도는 심사에서 더 적을 수 있어요.' });
    if (sinceN) t.push({ id: 'since', label: '새 물건 ' + sinceN, head: '지난 방문 이후 새로 올라온 물건', sub: '이 기기에서 마지막으로 본 뒤 온비드에 새로 올라온 물건이에요.', hidden: true });
    var n = allItems.filter(function (i) { return liked[i.id]; }).length;
    if (n || st.tab === 'liked') t.push({ id: 'liked', label: '관심 ' + n, head: '관심 등록한 물건', sub: '동산·부동산 모두 모아 보여드려요. 마감이 지나면 사라져요.' });
    return t;
  }


  // ---------- 지난 방문 이후 새 물건 ----------
  // 지난 방문 때 본 물건 목록(짧은 지문)을 기기에만 저장해 두고, 다시 오면 그 뒤 새로 올라온 물건을 세요.
  function hid(id) { var h = 5381; for (var i = 0; i < id.length; i++) h = ((h << 5) + h + id.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
  function calcSince(items) {
    try {
      var ss = sessionStorage.getItem('ar_since');
      if (ss) { JSON.parse(ss).forEach(function (id) { SINCE[id] = 1; }); }
      else {
        var prev = JSON.parse(localStorage.getItem('ar_visit') || 'null');
        if (prev && prev.h && Date.now() - prev.t > 30 * 60e3) {
          var seen = {}; prev.h.split(',').forEach(function (x) { seen[x] = 1; });
          var ids = items.filter(function (i) { return !seen[hid(i.id)]; }).map(function (i) { return i.id; });
          ids.forEach(function (id) { SINCE[id] = 1; });
          sessionStorage.setItem('ar_since', JSON.stringify(ids));
        }
        if (!prev || Date.now() - prev.t > 30 * 60e3) localStorage.setItem('ar_visit', JSON.stringify({ t: Date.now(), h: items.map(function (i) { return hid(i.id); }).join(',') }));
      }
    } catch (e) {}
    sinceN = Object.keys(SINCE).length;
    if (sinceN > 0 && sinceN < items.length * 0.9) setTimeout(sinceBar, 0); else { SINCE = {}; sinceN = 0; }
  }
  function sinceBar() {
    var tail = $('heroTail'); if (!tail || document.querySelector('.since-bar')) return;
    var b = document.createElement('button'); b.type = 'button'; b.className = 'since-bar'; b.setAttribute('data-go', 'since');
    b.innerHTML = '<span>지난 방문 이후 새 물건</span><b>' + sinceN.toLocaleString() + '건</b><i aria-hidden="true">→</i>';
    tail.insertBefore(b, tail.firstChild);
  }
  function filtered() {
    var q = st.q.trim().toLowerCase();
    // 관심·맞춤은 화면(구경/부동산)과 상관없이 모든 물건에서 찾아요 ('내가 살 집'을 구경 화면에서 골라도 집이 나오게)
    var source = (st.tab === 'liked' || st.tab === 'since' || st.tab === 'cond' || st.tab === 'afford' || MODE === 'goods') ? allItems : data.items;
    var hideRights = MODE === 'goods' && st.cat === 'all' && !q && st.tab !== 'liked';
    // 구경 화면의 '전체'는 동산·차량만. 부동산은 부동산 칩·부동산 진열 줄의 '전체'로만 보여요
    var RE_TABS = ['halfre', 'under1', 'metro', 'cheap'];
    var goodsOnly = MODE === 'goods' && st.cat === 'all' && !q && st.tab !== 'liked' && st.tab !== 'since' && st.tab !== 'cond' && st.tab !== 'afford' && RE_TABS.indexOf(st.tab) === -1;
    var qv = q ? qVariants(q) : null, pq = q ? parseQ(st.q) : null;
    var list = source.filter(function (it) {
      if (hideRights && isRight(it)) return false;
      if (goodsOnly && !isGd(it)) return false;
      if (st.cat !== 'all' && grp(it) !== st.cat) return false;
      if (st.sido && shortSido(it.sd) !== st.sido) return false;
      if (pq && !matchQuery(it, pq)) return false;
      switch (st.tab) {
        case 'half': return isHalf(it);
        case 'rank': return !!it.rank;
        case 'cheapodd': return cheapOdd(it);
        case 'cheap': return isCheap(it);
        case 'halfre': return isHalf(it) && !isGd(it) && !it.trap;
        case 'under1': return it.cat === 'home' && it.min != null && it.min <= 1e8 && !it.trap && !lowball(it);
        case 'metro': return /서울|경기|인천/.test(it.sd) && (it.cat === 'home' || it.cat === 'shop') && it.rate != null && it.rate <= 80 && !it.trap && !lowball(it);
        case 'new': return it.isNew;
        case 'upcoming': return !!notStarted(it);
        case 'closing': return hoursLeft(it) <= 48;
        case 'odd': return isOdd(it);
        case 'liked': return !!liked[it.id];
        case 'since': return !!SINCE[it.id];
        case 'cond': return matchesCond(it, cond);
        case 'afford': return !isRight(it) && (!st.aft || st.aft === 'all' || afType(it) === st.aft) && afPass(it);
        default: return true;
      }
    }).filter(function (it) { return passFlt(it) && passFs(it); });
    // 검색어가 종류 이름(금·명품 등)이면 그 종류를, 지역 이름이면 그 지역 물건을 먼저 보여줘요
    var labelHit = function (it) { var l = norm((SUB[it.sub] || '') + '|' + (CAT[it.cat] || '')); return qv.some(function (v) { return l.indexOf(v) !== -1; }) ? 1 : 0; };
    if (qv) { qv = [].concat.apply(pq.all, pq.toks); list.sort(function (a, b) { return (labelHit(b) - labelHit(a)) || (regionHit(b, qv) - regionHit(a, qv)); }); }
    var sort = st.sort;
    if (sort === 'auto' && st.tab === 'upcoming') sort = 'start';
    if (sort === 'auto') sort = st.tab === 'cheapodd' ? 'low' : st.tab === 'rank' ? 'rank' : st.tab === 'half' ? 'rate' : st.tab === 'closing' ? 'end' : st.tab === 'cheap' ? 'mkt' : st.tab === 'cond' ? 'fit' : 'score';
    var cmp = {
      score: function (a, b) { return (MODE === 'goods' ? (isGd(b) ? 1 : 0) - (isGd(a) ? 1 : 0) : 0) || score(b) - score(a); },
      rank: function (a, b) { return (a.rank || 99) - (b.rank || 99); },
      start: function (a, b) { return new Date(a.st || 0) - new Date(b.st || 0); },
      fit: function (a, b) { return fitScore(b, cond) - fitScore(a, cond); },
      rate: function (a, b) { return (a.rate == null ? 999 : a.rate) - (b.rate == null ? 999 : b.rate); },
      mkt: function (a, b) { return (a.mkt ? a.mkt.ratio : 999) - (b.mkt ? b.mkt.ratio : 999); },
      end: function (a, b) { return hoursLeft(a) - hoursLeft(b); },
      low: function (a, b) { return (a.min == null ? Infinity : a.min) - (b.min == null ? Infinity : b.min); },
      high: function (a, b) { return (b.min || 0) - (a.min || 0); }
    }[sort];
    list.sort(cmp);
    return sort === 'score' ? mixUp(list) : list;
  }
  // 추천순에서 같은 종류·같은 지역 물건(한 기관이 한꺼번에 올린 귀금속 묶음 등)이 줄줄이 붙지 않게 섞어요.
  // 순서는 거의 그대로 두고, 바로 앞과 같은 묶음이면 뒤에서 가장 가까운 다른 물건을 당겨 와요.
// 목록 끝에 닿으면 다음 물건을 자동으로 이어 붙여요 (한 번에 3번까지, 그 뒤엔 버튼으로 — 아래 메뉴·안내에도 닿을 수 있게)
  var autoN = 0, moreIO = null;
  // 쇼핑몰처럼: 첫 화면(검색·필터 없이 추천)에서는 12개만 보여 주고 아래 테마 진열대로 이어져요.
  // '더 보기'를 한 번 누르면 그때부터 평소처럼 이어서 불러와요.
  function homeCap() {
    return MODE === 'goods' && !!document.getElementById('shelves') && !st.open && st.tab === 'top' && st.cat === 'all' && !st.q.trim() && !fsActive() && !Object.keys(st.flt).some(function (k) { return st.flt[k]; });
  }
  function autoMore() {
    if (!('IntersectionObserver' in window) || homeCap()) return;
    if (!moreIO) moreIO = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting && autoN < 3) { autoN++; st.shown += PAGE; render(); } });
    }, { rootMargin: '600px 0px' });
    moreIO.disconnect(); var m = $('more'); if (m && !m.hidden) moreIO.observe(m);
  }
  function mixUp(list) {
    var key = function (it) { return MODE === 'goods' ? (it.sub || it.cat) : it.cat + '|' + (it.sgg || it.sd || ''); };
    var out = [], rest = list.slice();
    while (rest.length) {
      // 바로 앞(옆 칸)과 두 칸 앞(2열에서 바로 위 칸)이 모두 다른 물건을 먼저 찾고, 없으면 바로 앞과만 달라도 돼요
      var last = out.length ? key(out[out.length - 1]) : null, above = out.length > 1 ? key(out[out.length - 2]) : null, j = 0, k, lim = Math.min(rest.length, 150), f = -1;
      if (last) {
        for (k = 0; k < lim; k++) { var kk = key(rest[k]); if (kk !== last && kk !== above) { f = k; break; } }
        if (f < 0) for (k = 0; k < lim; k++) if (key(rest[k]) !== last) { f = k; break; }
        if (f >= 0) j = f;
      }
      out.push(rest.splice(j, 1)[0]);
    }
    return out;
  }

  // 사진이 없을 때 쓰는 2톤 일러스트 (사람 없음)
  var ART = {
    watch:'<svg viewBox="0 0 100 100"><rect x="38" y="6" width="24" height="22" rx="4" fill="#9C3D5E" opacity=".35"/><rect x="38" y="72" width="24" height="22" rx="4" fill="#9C3D5E" opacity=".35"/><circle cx="50" cy="50" r="27" fill="#fff" stroke="#9C3D5E" stroke-width="5"/><circle cx="50" cy="50" r="19" fill="#2B2F3A"/><path d="M50 36v14l9 6" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none"/><rect x="78" y="46" width="5" height="8" rx="2" fill="#9C3D5E"/></svg>',
    bag:'<svg viewBox="0 0 100 100"><path d="M34 34c0-12 7-18 16-18s16 6 16 18" fill="none" stroke="#8A5A3C" stroke-width="5"/><rect x="18" y="34" width="64" height="48" rx="8" fill="#C27A4A"/><path d="M18 50h64" stroke="#8A5A3C" stroke-width="3"/><rect x="44" y="46" width="12" height="10" rx="2" fill="#E9C46A"/></svg>',
    gold:'<svg viewBox="0 0 100 100"><path d="M20 70l10-28h40l10 28z" fill="#E0A82E"/><path d="M30 42h40l-6-14H36z" fill="#F2C94C"/><path d="M36 28h28" stroke="#FFF3C4" stroke-width="3"/><text x="50" y="64" text-anchor="middle" font-size="9" font-weight="800" fill="#7A5300" font-family="sans-serif">999.9</text></svg>',
    car:'<svg viewBox="0 0 100 100"><path d="M12 62l6-16c2-5 6-8 12-8h36c6 0 10 3 13 8l9 16v10H12z" fill="#2F4B7C"/><path d="M28 46l5-8h28l7 8z" fill="#BFD3EE"/><circle cx="30" cy="72" r="8" fill="#15171C"/><circle cx="72" cy="72" r="8" fill="#15171C"/><circle cx="30" cy="72" r="3" fill="#C9CDD6"/><circle cx="72" cy="72" r="3" fill="#C9CDD6"/></svg>',
    suv:'<svg viewBox="0 0 100 100"><path d="M10 64l4-18c1-5 5-8 10-8h40c5 0 9 2 12 6l12 14v12H10z" fill="#6B2E2E"/><path d="M22 46l3-6h34l9 6z" fill="#D9E4F2"/><circle cx="28" cy="72" r="9" fill="#15171C"/><circle cx="74" cy="72" r="9" fill="#15171C"/><circle cx="28" cy="72" r="3.5" fill="#C9CDD6"/><circle cx="74" cy="72" r="3.5" fill="#C9CDD6"/></svg>',
    truck:'<svg viewBox="0 0 100 100"><rect x="8" y="36" width="30" height="32" rx="4" fill="#2F6FB0"/><rect x="13" y="41" width="18" height="11" rx="2" fill="#D9E4F2"/><rect x="40" y="50" width="52" height="18" fill="#8D96A3"/><circle cx="24" cy="72" r="7" fill="#15171C"/><circle cx="74" cy="72" r="7" fill="#15171C"/></svg>',
    apt:'<svg viewBox="0 0 100 100"><rect x="22" y="14" width="34" height="72" fill="#3E6B4A"/><rect x="56" y="34" width="24" height="52" fill="#5E8C68"/><g fill="#E7F2E5"><rect x="28" y="22" width="8" height="6"/><rect x="42" y="22" width="8" height="6"/><rect x="28" y="34" width="8" height="6"/><rect x="42" y="34" width="8" height="6"/><rect x="28" y="46" width="8" height="6"/><rect x="42" y="46" width="8" height="6"/><rect x="28" y="58" width="8" height="6"/><rect x="42" y="58" width="8" height="6"/><rect x="62" y="42" width="12" height="6"/><rect x="62" y="54" width="12" height="6"/></g><rect x="36" y="72" width="8" height="14" fill="#E7F2E5"/></svg>',
    house:'<svg viewBox="0 0 100 100"><path d="M14 50l36-28 36 28" fill="none" stroke="#3E6B4A" stroke-width="6" stroke-linejoin="round"/><rect x="24" y="48" width="52" height="34" fill="#5E8C68"/><rect x="44" y="60" width="12" height="22" fill="#E7F2E5"/><rect x="30" y="56" width="9" height="9" fill="#E7F2E5"/><rect x="61" y="56" width="9" height="9" fill="#E7F2E5"/></svg>',
    land:'<svg viewBox="0 0 100 100"><path d="M6 80l26-38 16 22 12-14 34 30z" fill="#7C6A43"/><path d="M32 42l7 10-7-2-7 2z" fill="#F4EDDD"/><circle cx="74" cy="26" r="8" fill="#D9A441"/><path d="M6 86h88" stroke="#7C6A43" stroke-width="3" stroke-dasharray="4 4"/></svg>',
    shop:'<svg viewBox="0 0 100 100"><rect x="16" y="40" width="68" height="44" fill="#5B4B8A"/><path d="M12 28h76l-6 14H18z" fill="#8A7BC0"/><path d="M12 28h76" stroke="#5B4B8A" stroke-width="2"/><rect x="24" y="52" width="24" height="32" fill="#E9E5F3"/><rect x="54" y="52" width="22" height="16" fill="#E9E5F3"/></svg>',
    elec:'<svg viewBox="0 0 100 100"><rect x="18" y="24" width="64" height="40" rx="4" fill="#24446B"/><rect x="23" y="29" width="54" height="30" rx="2" fill="#BFD7F2"/><path d="M10 68h80l-6 8H16z" fill="#8D96A3"/><rect x="70" y="40" width="16" height="30" rx="3" fill="#15171C"/><rect x="72" y="43" width="12" height="22" rx="1" fill="#6FA8DC"/></svg>',
    heavy:'<svg viewBox="0 0 100 100"><rect x="14" y="58" width="44" height="12" rx="6" fill="#3B3F48"/><rect x="22" y="40" width="26" height="18" rx="3" fill="#E0A82E"/><rect x="28" y="44" width="10" height="9" fill="#FFF3C4"/><path d="M48 46l20-16 14 20" fill="none" stroke="#E0A82E" stroke-width="6" stroke-linejoin="round"/><path d="M78 50l8 10-12 2z" fill="#7A5300"/><circle cx="22" cy="64" r="3" fill="#C9CDD6"/><circle cx="50" cy="64" r="3" fill="#C9CDD6"/></svg>',
    box:'<svg viewBox="0 0 100 100"><path d="M50 14l32 14v40L50 84 18 68V28z" fill="#B38B59"/><path d="M50 14l32 14-32 14-32-14z" fill="#D9B98A"/><path d="M50 42v42" stroke="#8A6A3F" stroke-width="3"/><path d="M34 21l32 14" stroke="#F4E4C8" stroke-width="5"/></svg>',
    doc:'<svg viewBox="0 0 100 100"><rect x="24" y="12" width="52" height="72" rx="6" fill="#fff" stroke="#5B4B8A" stroke-width="4"/><g stroke="#8A7BC0" stroke-width="4" stroke-linecap="round"><path d="M34 30h32M34 42h32M34 54h20"/></g><circle cx="62" cy="70" r="10" fill="#C0262D"/><path d="M58 70l3 3 5-6" stroke="#fff" stroke-width="2.5" fill="none" stroke-linecap="round"/></svg>',
    living:'<svg viewBox="0 0 100 100"><rect x="16" y="46" width="68" height="22" rx="6" fill="#C2410C"/><rect x="22" y="32" width="56" height="18" rx="6" fill="#F08A4B"/><rect x="12" y="44" width="10" height="26" rx="4" fill="#9A3412"/><rect x="78" y="44" width="10" height="26" rx="4" fill="#9A3412"/><path d="M22 70v8M78 70v8" stroke="#5B2A0E" stroke-width="4"/></svg>'
  };
  var TINT = { watch: '#F4E3EA', bag: '#F4E3EA', gold: '#F6E9C4', car: '#DFEAF6', suv: '#DFEAF6', truck: '#DFEAF6', apt: '#E3EEE2', house: '#E3EEE2', land: '#ECE4D3', shop: '#E9E5F3', elec: '#DDE8F5', heavy: '#F6ECCF', box: '#EFE6D6', doc: '#E9E5F3', living: '#F8E3D6' };
  function artKey(it) {
    var t = it.t || '';
    switch (it.sub || it.cat) {
      case 'luxury': return /가방|백|핸드백|지갑/.test(t) ? 'bag' : 'watch';
      case 'gold': return 'gold';
      case 'elec': return 'elec';
      case 'bike': return 'car';
      case 'car': return /포터|봉고|트럭|화물|카고/.test(t) ? 'truck' : /SUV|카이엔|팰리세이드|쏘렌토|싼타페|X[3-7]|GV80|카니발|투싼|스포티지/.test(t) ? 'suv' : 'car';
      case 'heavy': return 'heavy';
      case 'machine': return 'heavy';
      case 'living': return 'living';
      case 'right': case 'stock': return 'doc';
      case 'goods_etc': return 'box';
      case 'home': return /아파트|오피스텔|도시형|빌라|다세대|연립/.test(t + (it.use || '')) ? 'apt' : 'house';
      case 'land': return 'land';
      case 'shop': return 'shop';
      default: return 'shop';
    }
  }
  function shortName(it) {
    // 괄호 속 설명·끊긴 괄호는 빼고, '목걸이.팔찌'처럼 점으로 이은 이름은 '목걸이·팔찌'로 (첫 화면 큰 제목에 쓰여요)
    var t = String(it.t || '').replace(/\s*\([^)]*\)/g, '').replace(/\s*\(.*$/, '').replace(/^\d{4}년식\s*/, '').replace(/\s*[.\/,]\s*/g, '·').replace(/·+$/, '').trim();
    var w = t.split(' '), out = '';
    for (var i = 0; i < w.length; i++) { var n = out ? out + ' ' + w[i] : w[i]; if (n.length > 10) break; out = n; }
    return out || t.slice(0, 10);
  }
  // 사진이 없거나 못 불러오면 종류별 일러스트가 보여요
  function cover(it, cls) {
    var a = artKey(it);
    // 첫 화면 큰 카드(오늘의 픽)는 바로 받아서 첫 화면 표시를 앞당겨요
    var ld = /pick2|eager/.test(cls) ? 'eager" fetchpriority="high' : 'lazy" decoding="async';
    return '<div class="' + cls + ' cv art" style="background:' + TINT[a] + '">' + ART[a] +
      (it.thumb ? (/pick2|deal|ph/.test(cls) ? '<img class="bgimg" src="' + esc(it.thumb) + '" alt="' + esc(it.t || '') + ' 배경" aria-hidden="true" loading="' + ld + '">' : '') + '<img class="fgimg" src="' + esc(it.thumb) + '" alt="' + esc(it.t || '') + '" loading="' + ld + '" onerror="this.parentNode.querySelectorAll(\'img\').forEach(function(x){x.remove()})">' : '') + '</div>';
  }
  function coverOld(it, cls) {
    var k = iconKey(it);
    return '<div class="' + cls + ' cv cv-' + k + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + ICON[k] + '</svg>' +
      '<span class="cv-label">' + esc(catLabel(it)) + '</span>' +
      (it.thumb ? '<img src="' + esc(it.thumb) + '" alt="' + esc(it.t || '') + '" loading="lazy" onerror="this.remove()">' : '') + '</div>';
  }
  function badgesOf(it) {
    // 카드당 배지는 1개만: 3일 안에 마감이면 빨강, 입찰 전이면 '예정', 아니면 날짜를 회색으로
    // (위험 신호 개수는 카드가 아니라 상세 화면에서 설명과 함께 보여줘요)
    var h = hoursLeft(it);
    // 모든 카드에 날짜가 붙으면 아무것도 눈에 안 들어와요: 3일 안에 시작하거나 끝나는 것만 표시
    if (notStarted(it)) return (new Date(it.st) - Date.now() <= 72 * 3600e3) ? '<span class="badge badge-soon">' + esc(ddayLabel(it)) + '</span>' : '';
    if (h <= 72) return '<span class="badge badge-red">' + esc(ddayLabel(it)) + '</span>';
    return '';
  }
  // 카드 고정 칸용: 마감 짧은 이름 (D-3 · 오늘 마감 · 예정 12.20)
  function ddShort(it) {
    if (notStarted(it)) { var d = new Date(it.st); return '예정 ' + (d.getMonth() + 1) + '.' + d.getDate(); }
    var h = hoursLeft(it);
    if (!isFinite(h)) return '마감일 확인';
    if (h < 0) return '마감';
    var kday = function (t) { return Math.floor((t + 9 * 3600e3) / 864e5); };
    var dd = kday(new Date(it.en).getTime()) - kday(Date.now());
    return dd <= 0 ? '오늘 마감' : dd === 1 ? '내일 마감' : 'D-' + dd;
  }
  // 종류별 핵심 스펙 한 줄: 차는 연식·주행거리, 집은 면적·층, 금은 중량·순도 (빌드가 만든 sx가 없으면 이름에서 뽑아요)
  function specLine(it) {
    if (it.sx) return it.sx;
    var t = String(it.t || ''), out = [], m;
    if (it.cat === 'car' || it.sub === 'car' || it.sub === 'bike') {
      if ((m = t.match(/(\d{4})\s*년식/))) out.push(m[1] + '년식');
      if ((m = t.match(/([\d,]+)\s*km/i))) out.push(m[1] + 'km');
    } else if (it.sub === 'gold') {
      if ((m = t.match(/(\d+(?:\.\d+)?)\s*(kg|g|돈|온스)(?![a-z])/i))) out.push(m[1] + m[2]);
      if ((m = t.match(/(24|22|18|14)\s*[kK](?![a-z])/))) out.push(m[1] + 'K');
      else if ((m = t.match(/(99\.9+)\s*%?/))) out.push('순도 ' + m[1] + '%');
      else if (/순금/.test(t)) out.push('순금');
    } else if (!isGd(it)) {
      if ((m = t.match(/([\d,]+(?:\.\d+)?)\s*㎡/))) out.push(m[1] + '㎡(' + Math.round(parseFloat(m[1].replace(/,/g, '')) / 3.3058) + '평)');
      if ((m = t.match(/(?:제)?\s*(\d+)\s*층/))) out.push(m[1] + '층');
      if (it.bl && it.bl.a && out.length < 2) out.push(it.bl.a.slice(0, 4) + '년 승인');
    }
    return out.join(' · ');
  }
  function cardHtml(it, idx) {
    var isLiked = !!liked[it.id];
    var region = [catLabel(it), it.sd ? shortSido(it.sd) + (MODE === 're' && it.sgg ? ' ' + it.sgg : '') : ''].filter(Boolean).join(' · ');
    // 혜택(싸게 나옴)은 파랑, 마감 임박은 주황, 위험은 빨강 — 색 하나가 여러 뜻을 갖지 않게
    var rateTxt = it.rate != null && !lowball(it) ? (it.rate === 100 ? '<em class="flat">감정가 그대로</em>' : it.rate > 100 ? '<em class="flat">감정가의 ' + it.rate + '%</em>' : '<em class="hot">' + (100 - it.rate) + '%↓</em>') : '';
    if (MODE === 're' && it.mkt && it.mkt.ratio && !lowball(it)) rateTxt = '<em class="' + (it.mkt.ratio < 100 ? 'hot' : 'flat') + '">' + (it.mkt.est ? '주변 시세의 ' : '시세의 ') + it.mkt.ratio + '%</em>';
    var h = hoursLeft(it), dd = ddShort(it);
    var ddCls = notStarted(it) ? 's-dd up' : h <= 72 ? 's-dd urg' : 's-dd';
    var fails = it.fails ? '유찰 ' + it.fails + '회' : '처음 나옴';
    var appr = it.appr ? '감정가 ' + won(it.appr) : '감정가 비공개';
    var risk = (it.risk || it.jb || lowball(it)) ? '<span class="s-risk">위험 신호</span>' : '';
    var sp = specLine(it);
    var dup = DUP[it.id] > 1 ? '<button type="button" class="dup-btn" data-dup="' + esc(it.t) + '">같은 물건 ' + DUP[it.id] + '건 모두 보기</button>' : '';
    return '<article class="card2">' +
      '<a class="card2-link" href="' + itemUrl(it) + '">' + cover(it, 'card2-ph' + (idx < 4 && st.shown === PAGE ? ' eager' : '')) +
      '<div class="card2-body">' +
      '<div class="card-meta card-kicker">' + esc(region) + '</div>' +
      '<div class="card-title">' + esc(it.t) + '</div>' +
      '<div class="price2"><b>' + won(it.min) + '</b>' + rateTxt + '</div>' +
      '<div class="s-appr">' + esc(appr) + '</div>' +
      '<div class="s-spec">' + esc(sp) + '</div>' +
      '<div class="slots"><span class="' + ddCls + '">' + esc(dd) + '</span><span class="s-fail' + (it.fails >= 3 ? ' many' : '') + '">' + esc(fails) + '</span>' + risk + '</div>' +
      afBadge(it) +
      '</div></a>' + dup +
      '<button class="heart" data-like="' + esc(it.id) + '" aria-pressed="' + isLiked + '" aria-label="관심 등록">' + HEART + '</button></article>';
  }
  // ---------- 같은 건물 묶기 (2026-12-23) ----------
  // 한 건물의 호실 수십 개가 비슷한 사진으로 줄줄이 나오면 중복처럼 보여서, 건물 하나를 카드 하나로 묶어요.
  // 이름에서 '105동 202호 62㎡' 같은 호실 부분을 뗀 이름 + 시군구 + 좌표가 모두 같을 때만 같은 건물로 봐요.
  var UNIT_RE = /\s+((?:제?\s*(?:\d+|[A-Za-z]|[가-하])동\s+)?(?:제?\s*[\d,~-]+층\s*)?제?\s*(?:지하|비)?[\dA-Za-z,~-]+호)(?=\s|$|\().*$/;
  function bldOf(it) {
    if (isGd(it)) return null;
    var t = String(it.t || ''), m = t.match(UNIT_RE); if (!m) return null;
    var name = t.slice(0, m.index).trim(); if (!name) return null;
    return { name: name, unit: m[1].replace(/\s+/g, ' ').trim(), key: name + '|' + (it.sgg || '') + '|' + (it.lat || '') + ',' + (it.lng || '') };
  }
  var BLD_N = null, BLD = {};
  function bldCount(it) {
    if (!BLD_N) { BLD_N = {}; allItems.forEach(function (i) { var b = bldOf(i); if (b) BLD_N[b.key] = (BLD_N[b.key] || 0) + 1; }); }
    var b = bldOf(it); return b ? BLD_N[b.key] : 1;
  }
  function areaOf(it) { var m = String(it.t || '').match(/([\d.,]+)\s*㎡/); return m ? parseFloat(m[1].replace(/,/g, '')) : null; }
  function span(list, f, fmt) {
    var v = list.map(f).filter(function (x) { return x != null; }); if (!v.length) return '';
    var a = Math.min.apply(null, v), b = Math.max.apply(null, v); return a === b ? fmt(a) : fmt(a) + ' ~ ' + fmt(b);
  }
  function rateSpan(list) {
    var r = list.filter(function (i) { return i.rate != null && !lowball(i); }).map(function (i) { return i.rate; }); if (!r.length) return '';
    var a = Math.min.apply(null, r), b = Math.max.apply(null, r); return '감정가의 ' + (a === b ? a : a + '~' + b) + '%';
  }
  function bldCardHtml(g, idx) {
    var it = g.list[0], n = g.list.length;
    var soon = g.list.slice().sort(function (a, b) { return hoursLeft(a) - hoursLeft(b); })[0], h = hoursLeft(soon);
    var region = [catLabel(it), it.sd ? shortSido(it.sd) + (MODE === 're' && it.sgg ? ' ' + it.sgg : '') : ''].filter(Boolean).join(' · ');
    var risky = g.list.filter(function (i) { return i.risk || i.jb || lowball(i); }).length;
    return '<article class="card2 card2-bld"><button type="button" class="card2-link" data-bld="' + esc(g.key) + '" aria-haspopup="dialog">' +
      cover(it, 'card2-ph' + (idx < 4 && st.shown === PAGE ? ' eager' : '')) +
      '<span class="card2-body"><span class="card-meta card-kicker">' + esc(region) + '</span>' +
      '<span class="card-title">' + esc(g.name) + '</span>' +
      '<span class="price2"><b>' + esc(span(g.list, function (i) { return i.min; }, won) || '가격 비공개') + '</b></span>' +
      '<span class="s-appr">' + esc(rateSpan(g.list)) + '</span>' +
      '<span class="s-spec">' + esc(span(g.list, areaOf, function (x) { return x + '㎡'; })) + '</span>' +
      '<span class="slots"><span class="' + (notStarted(soon) ? 's-dd up' : h <= 72 ? 's-dd urg' : 's-dd') + '">' + esc(ddShort(soon)) + (g.list.some(function (i) { return ddShort(i) !== ddShort(soon); }) ? '부터' : '') + '</span>' + (risky ? '<span class="s-risk">위험 신호 ' + risky + '건</span>' : '') + '</span>' +
      '<span class="bld-more">호실 ' + n + '개 비교하기</span></span></button></article>';
  }
  function openBld(key) {
    var g = BLD[key]; if (!g) return;
    var d = document.getElementById('bldDlg');
    if (!d) {
      d = document.createElement('dialog'); d.id = 'bldDlg'; d.className = 'bld-dlg'; d.setAttribute('aria-labelledby', 'bldT'); document.body.appendChild(d);
      d.addEventListener('click', function (e) {
        if (e.target === d || e.target.closest('.bld-x')) { d.close(); return; }
        var s = e.target.closest('[data-bsort]'); if (s) paintBld(d, d._g, s.dataset.bsort);
      });
      d.addEventListener('close', function () { document.body.classList.remove('fs-lock'); });
    }
    d._g = g; paintBld(d, g, 'low'); document.body.classList.add('fs-lock'); d.showModal(); d.querySelector('.bld-list').scrollTop = 0;
  }
  function paintBld(d, g, sort) {
    var inf = function (x) { return x == null ? Infinity : x; };
    var l = g.list.slice().sort(function (a, b) {
      return (sort === 'rate' ? inf(a.rate) - inf(b.rate) : sort === 'area' ? (areaOf(b) || 0) - (areaOf(a) || 0) : sort === 'end' ? hoursLeft(a) - hoursLeft(b) : 0) || inf(a.min) - inf(b.min) || String(a.t).localeCompare(String(b.t), 'ko', { numeric: true });
    });
    d.innerHTML = '<div class="bld-head"><div><h2 id="bldT">' + esc(g.name) + '</h2><p>한 건물에서 나온 서로 다른 호실 ' + l.length + '개예요.</p></div>' +
      '<button type="button" class="icon-btn bld-x" aria-label="닫기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
      '<div class="bld-sort" role="group" aria-label="정렬">' + [['low', '가격 낮은 순'], ['rate', '감정가 대비 싼 순'], ['area', '넓은 순'], ['end', '마감 빠른 순']].map(function (s) { return '<button type="button" class="chip" data-bsort="' + s[0] + '" aria-pressed="' + (s[0] === sort) + '">' + s[1] + '</button>'; }).join('') + '</div>' +
      '<ul class="bld-list">' + l.map(function (i) {
        var b = bldOf(i), ar = areaOf(i), warn = i.risk || i.jb || lowball(i);
        return '<li><a href="' + itemUrl(i) + '"><span class="bl-u"><b>' + esc(b ? b.unit : i.t) + '</b><small>' + esc([ar ? ar + '㎡' : '', i.fails ? '유찰 ' + i.fails + '회' : '처음 나옴', ddShort(i)].filter(Boolean).join(' · ')) + (warn ? ' · <em>위험 신호</em>' : '') + '</small></span>' +
          '<span class="bl-p"><b>' + won(i.min) + '</b><small>' + (i.rate != null && !lowball(i) ? '감정가의 ' + i.rate + '%' : '') + '</small></span></a></li>';
      }).join('') + '</ul>';
  }
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-bld]'); if (b) openBld(b.dataset.bld); });
  // 목록을 '건물 묶음 또는 물건 하나'의 줄로 바꿔요. 관심·새로 온 물건 목록은 하나씩 봐야 해서 묶지 않아요.
  function groupBld(list) {
    BLD = {};
    if (st.tab === 'liked' || st.tab === 'since') return list;
    var out = [];
    list.forEach(function (it) {
      var b = bldOf(it); if (!b) { out.push(it); return; }
      if (BLD[b.key]) { BLD[b.key].list.push(it); return; }
      BLD[b.key] = { key: b.key, name: b.name, list: [it] }; out.push(BLD[b.key]);
    });
    return out.map(function (x) { return x.key && x.list && x.list.length === 1 ? x.list[0] : x; });
  }
  // 같은 이름·같은 값·같은 지역 물건(한 기관이 같은 물건 여러 개를 올린 경우)은 카드 하나로 묶어요
  var DUP = {};
  function groupDup(list) {
    DUP = {};
    if (st.tab === 'liked') return list;
    var first = {}, out = [];
    list.forEach(function (it) {
      var k = norm(it.t) + '|' + (it.min || '') + '|' + (it.sd || '');
      if (st.nogrp && norm(it.t) === norm(st.nogrp)) { out.push(it); return; }
      if (first[k]) { DUP[first[k].id]++; return; }
      first[k] = it; DUP[it.id] = 1; out.push(it);
    });
    return out;
  }

  // 목록 파일에 없는 물건까지 찾기: 검색할 때만 전체 색인(search.json)을 받아요
  var sIndex = null, sLoading = false;
  function loadIndex() {
    if (sIndex || sLoading) return; sLoading = true;
    fetch('data/search.json').then(function (r) { return r.json(); }).then(function (d) { sIndex = d; render(); }).catch(function () { sLoading = false; });
  }
  function extraHtml(list) {
    var q = st.q.trim();
    if (!q || st.tab === 'liked') return '';
    if (!sIndex) { loadIndex(); return ''; }
    var have = {}; allItems.forEach(function (i) { have[i.id] = 1; });
    var pq = parseQ(q);
    var more = sIndex.filter(function (r) {
      if (have[r[0]]) return false;
      if (MODE === 're' && (r[4] === 'goods' || r[4] === 'car')) return false;
      if (pq.flags.half && !(r[6] && r[6] <= 50 && r[6] >= 30)) return false;
      return matchText(r[1] + ' ' + r[2] + ' ' + r[3] + ' ' + (CAT[r[4]] || ''), pq);
    }).slice(0, 30);
    if (!more.length) return '';
    return '<div class="section-head" style="padding-top:12px"><h2 style="font-size:16px">다른 공매 물건 ' + more.length + (more.length === 30 ? '건+' : '건') + '</h2></div>' + more.map(function (r) {
      return '<a class="pre-item" href="/item/' + encodeURIComponent(r[0]) + '"><b>' + esc(r[1]) + '</b><span>' + esc([r[2], r[3]].filter(Boolean).join(' ')) + (r[5] != null ? ' · ' + won(r[5]) : '') + (r[6] ? ' · 감정가의 ' + r[6] + '%' : '') + '</span></a>';
    }).join('');
  }
  function saveUrl() {
    try {
      var u = new URLSearchParams();
      if (st.tab && st.tab !== 'top' && st.tab !== 'cond') u.set('tab', st.tab);
      if (st.cat && st.cat !== 'all') u.set('cat', st.cat);
      if (st.q) u.set('q', st.q);
      var fk = Object.keys(st.flt).filter(function (k) { return st.flt[k]; });
      if (fk.length) u.set('f', fk.join(','));
      var f = st.fs;
      if (f.sd.length) u.set('sd', f.sd.join('.'));
      if (f.pmin > 0 || f.pmax < 10) u.set('p', f.pmin + '-' + f.pmax);
      if (f.end) u.set('e', f.end);
      if (f.fails) u.set('fl', f.fails);
      if (f.safe) u.set('safe', 1);
      var qs = u.toString();
      history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
    } catch (e) { /* 무시 */ }
  }
  // 빈 결과: 이유를 말하고 바로 할 수 있는 일(알림 신청·필터 풀기)을 버튼으로
  function emptyHtml() {
    if (st.tab === 'liked') return '<div class="empty">하트를 눌러 관심 물건을 모아보세요.</div>';
    var q = st.q.trim(), f = st.fs, cond = {}, label;
    if (q) { cond.kw = q.slice(0, 30); label = '‘' + q + '’ 새 물건'; }
    else label = '이 조건 새 물건';
    if (f.pmax < 10) cond.max = FS_P[f.pmax];
    if (f.fails > 0) cond.fails = f.fails;
    var msg = q ? '‘' + esc(q) + '’ 물건은 지금 공매에 없어요.<br>매시간 새 물건을 확인해요. 들어오면 알려 드릴까요?' : '조건에 맞는 물건이 지금은 없어요.<br>필터를 풀거나, 새로 나오면 알림을 받아 보세요.';
    var canAlert = q || f.pmax < 10 || f.fails > 0;
    return '<div class="empty">' + msg + '<div class="empty-acts">' +
      (canAlert ? '<button type="button" class="btn-primary cond-alert" data-cond="' + esc(JSON.stringify(cond)) + '" data-label="' + esc(label) + '">' + esc(q ? '‘' + q + '’ 새로 나오면 알림 받기' : '새로 나오면 알림 받기') + '</button>' : '<a class="btn-primary" href="' + (document.getElementById('alert') ? '#alert' : '/#alert') + '">새 물건 알림 신청</a>') +
      (fsActive() || Object.keys(st.flt).some(function (k) { return st.flt[k]; }) ? '<button type="button" class="btn-outline" data-fsclear="1">필터 모두 풀기</button>' : '') +
      '</div><p class="cond-msg muted small" hidden></p></div>';
  }
  function render() {
    saveUrl();
    var defs = tabsDef();
    if (!defs.some(function (t) { return t.id === st.tab; })) st.tab = 'top';
    var cur = defs.filter(function (t) { return t.id === st.tab; })[0];
    $('tabs').innerHTML = defs.filter(function (t) { return !t.hidden || t.id === st.tab; }).map(function (t) {
      return '<button role="tab" data-tab="' + t.id + '" aria-selected="' + (t.id === st.tab) + '">' + esc(t.label) + '</button>';
    }).join('');

    var cats = [['all', '전체']];
    var present = {}; (MODE === 'goods' ? allItems : data.items).forEach(function (i) { present[grp(i)] = 1; });
    (MODE === 'goods' ? GOODS_CATS.concat(RE_CATS) : [['home', CAT.home], ['shop', CAT.shop], ['land', CAT.land], ['etc', '기타']])
      .forEach(function (g) { if (present[g[0]]) cats.push([g[0], g[1]]); });
    $('cats').innerHTML = cats.map(function (c) {
      return '<button class="chip" data-cat="' + c[0] + '" aria-pressed="' + (st.cat === c[0]) + '">' + esc(c[1]) + '</button>';
    }).join('');

    var list = filtered();
    lastList = list;
    lastLabel = (st.q.trim() ? '‘' + st.q.trim() + '’ 검색' : cur.head) + fltDefs().filter(function (f) { return st.flt[f[0]]; }).map(function (f) { return ' · ' + f[1]; }).join('');
    var fe = document.getElementById('fchips');
    if (fe) {
      // 버튼마다 '누르면 몇 건'을 미리 보여줘요 (0건이면 누를 수 없게)
      var saved = st.flt;
      fe.innerHTML = '<span class="fchips-lbl">조건</span>' + fltDefs().map(function (f) {
        var on = !!saved[f[0]], n;
        if (on) n = list.length; else { st.flt = Object.assign({}, saved); st.flt[f[0]] = 1; n = filtered().length; st.flt = saved; }
        return '<button class="chip fchip" data-flt="' + f[0] + '" aria-pressed="' + on + '"' + (!on && !n ? ' disabled' : '') + '>' + esc(f[1]) + ' <em>' + n.toLocaleString('ko-KR') + '</em></button>';
      }).join('') + (Object.keys(saved).some(function (k) { return saved[k]; }) ? '<button class="chip fchip-clear" data-fltclear="1">조건 지우기</button>' : '');
    }
    var head = cur.head;
    if (st.q.trim()) head = '‘' + st.q.trim() + '’ 검색 결과';
    $('heading').textContent = head;
    $('sub').textContent = st.tab === 'cond' && cond ? condText(cond) : cur.sub;
    $('count').textContent = list.length.toLocaleString('ko-KR') + '건';
    afStrip(); likedBar(list);
    var glist = groupBld(groupDup(list));
    var lim = homeCap() ? 12 : st.shown;
    var shown = glist.slice(0, lim);
    var ex = extraHtml(list);
    if (ex) $('count').textContent = list.length.toLocaleString('ko-KR') + '건 + 다른 물건';
    if (shown.length) $('list').innerHTML = shown.map(function (x, i) { return x.list ? bldCardHtml(x, i) : cardHtml(x, i); }).join('') + ex;
    else $('list').innerHTML = (ex || emptyHtml());
    $('more').hidden = glist.length <= lim;
    $('more').textContent = '더 보기 (' + (glist.length - lim).toLocaleString('ko-KR') + (glist.length < list.length ? '곳 남음)' : '건 남음)');
    var fn = fsActive(), fe2 = document.getElementById('fsN');
    if (fe2) { fe2.hidden = !fn; fe2.textContent = fn; }
    var fo = document.getElementById('fsOpen'); if (fo) fo.setAttribute('aria-pressed', fn ? 'true' : 'false');
    if (st.shown === PAGE) autoN = 0;
    setTimeout(autoMore, 0);

    // 관심 개수는 아직 진행 중인 물건만 세요 (끝난 물건은 결과 알림 뒤 정리돼요)
    var liveL = {}; allItems.forEach(function (i) { if (liked[i.id]) liveL[i.id] = 1; });
    var n = Object.keys(liveL).length;
    $('likedCount').hidden = !n; $('likedCount').textContent = n;
    $('clearQ').hidden = !st.q;
  }

  function plain(it) {
    if (it.appr && it.min) { var d = it.appr - it.min; if (Math.abs(d) <= it.appr * 0.005) return '감정가 그대로 시작해요'; return d > 0 ? '감정가보다 ' + won(d) + ' 싸게 시작해요' : '감정가보다 ' + won(-d) + ' 높게 시작해요'; }
    return '';
  }
  function miniHtml(it, top) {
    return '<a class="mini2" href="' + itemUrl(it) + '">' + cover(it, 'mini2-ph') +
      '<span class="mini2-top">' + top + '</span>' +
      '<span class="mini-title">' + esc(it.t) + '</span>' +
      '<span class="mini-price">' + won(it.min) + (it.rate != null && !lowball(it) ? ' <em>' + (MODE === 're' ? '감정가의 ' : '') + it.rate + '%</em>' : '') + '</span>' + (bldCount(it) > 1 ? '<span class="mini-same">이 건물에 ' + bldCount(it) + '건</span>' : '') + '</a>';
  }
  // 첫 화면 큰 사진은 목록용 작은 사진(480px) 대신 원본 크기로. 큰 파일이 없거나 더 작으면 작은 사진으로 돌아가요.
  function bigCover(it) {
    var h = cover(it, 'pick2-ph'), sm = it.thumb || '';
    if (!/_s\.webp$/.test(sm)) return h;
    var i = h.lastIndexOf('<img class="fgimg"'); if (i < 0) return h;
    return h.slice(0, i) + '<img class="fgimg" src="' + esc(sm.replace(/_s\.webp$/, '.webp')) + '" data-sm="' + esc(sm) + '" alt="' + esc(it.t || '') + '" loading="eager" fetchpriority="high"' +
      ' onload="if(this.dataset.sm&&this.naturalWidth<480){var s=this.dataset.sm;this.dataset.sm=\'\';this.src=s}" onerror="var s=this.dataset.sm;this.dataset.sm=\'\';if(s)this.src=s;else this.remove()"></div>';
  }
  function renderPick() {
    var base = data.items.filter(function (i) { return i.min != null && i.rate != null && !i.risk && !lowball(i) && !notStarted(i) && hoursLeft(i) > 6; });
    var it, label;
    if (MODE === 'goods') {
      var day = Math.floor(Date.now() / 864e5);
      var base2 = base.filter(function (i) { return !wallIds[i.id] && !wallFam[familyOf(i)]; });
      if (base2.length >= 3) base = base2;
      var pool = base.filter(function (i) { return isOdd(i) && i.thumb; }).sort(function (a, b) { return score(b) - score(a); }).slice(0, 7);
      if (!pool.length) pool = base.filter(isOdd).sort(function (a, b) { return score(b) - score(a); }).slice(0, 7);
      it = pool[day % (pool.length || 1)]; label = '오늘의 한 점';
      shownPickId = it && it.id;
    } else {
      // 첫 화면 약속이 '반값 집 구경'이라 감정가 70% 이하인 집을 먼저 골라요 (없으면 집 → 전체)
      var homes = base.filter(function (i) { return i.cat === 'home'; });
      var lowHomes = homes.filter(function (i) { return i.rate <= 70; });
      // 크게 보여 주는 자리라 선명한 원본 사진이 있는 집(_s.webp)을 먼저 골라요
      var sharp = function (i) { return /_s\.webp$/.test(i.thumb || '') ? 1 : 0; };
      it = (lowHomes.length ? lowHomes : homes.length ? homes : base).sort(function (a, b) { return sharp(b) - sharp(a) || score(b) - score(a); })[0]; label = '오늘 먼저 볼 집';
    }
    if (!it) { $('pick').hidden = true; return; }
    var big = MODE === 'goods';
    $('pick').innerHTML = '<div class="pick-label">' + label + '</div>' +
      '<a class="pick2' + (big ? ' big' : '') + '" href="' + itemUrl(it) + '">' + (big ? cover(it, 'pick2-ph') : bigCover(it)) +
      '<div class="pick2-body"><div class="badges"><span class="kicker">' + esc(catLabel(it)) + '</span>' + badgesOf(it) + '</div>' +
      '<div class="pick-title">' + esc(it.t) + '</div>' +
      '<div class="pick-price"><b>' + won(it.min) + '</b><span class="rate-chip">감정가의 ' + it.rate + '%</span></div>' +
      afBadge(it) +
      '<div class="pick-plain">' + (it.appr ? '감정가 ' + wonU(it.appr) + '짜리가 ' + wonU(it.min) + '부터 시작해요. ' + (it.rate != null && it.rate > 100 ? '감정가보다 높게 정해진 물건이에요. 이유는 공고문에서 확인하세요.' : it.fails ? (it.rate != null && it.rate < 100 ? it.fails + '번 유찰돼(안 팔려서) 값이 내려왔어요.' : it.fails + '번 유찰됐지만 값은 그대로예요.') : (it.rate != null && it.rate < 100 ? '최저가가 감정가보다 낮게 정해진 물건이에요.' : '처음 나온 물건이에요.')) : '') + (MODE === 're' && isCheap(it) ? ' · 주변 시세의 ' + it.mkt.ratio + '%' : '') + '</div>' +
      '<span class="pick-cta">' + (big ? '이 물건 자세히 보기 →' : '시세와 예상 낙찰가 따져보기') + '</span></div></a>';
  }
  // 첫 화면: 회전 낱말 + 진열장(실제 물건) + 사실 띠
  var rotTimer = null;
  function heroPool() {
    return allItems.filter(function (i) { return i.min != null && (i.rate != null || i.thumb) && !i.trap && !lowball(i) && !i.risk && !notStarted(i) && hoursLeft(i) > 6 && ['right', 'stock', 'goods_etc'].indexOf(i.sub) === -1 && !/차종 미상/.test(i.t); });
  }
  function lotHtml(it) {
    var tag = it.rate == null ? '감정가 비공개' : it.rate === 100 ? '감정가 그대로' : '감정가의 ' + it.rate + '%';
    return '<a class="lot' + (isGd(it) ? '' : ' re') + '" href="' + itemUrl(it) + '" aria-label="' + esc(it.t + ', 최저 ' + wonU(it.min) + ', ' + tag) + '">' +
      '<div class="frame">' + cover(it, 'ph') + '</div>' +
      '<div class="cap"><div class="t">' + esc(it.t) + '</div><div class="p">' + (it.min == null ? '가격 비공개' : esc(won(it.min))) +
      (it.rate != null && it.rate < 100 ? '<em>' + (100 - it.rate) + '%↓</em>' : '') + '</div>' +
      (it.rate === 100 ? '<div class="s">감정가 그대로</div>' : it.appr ? '<div class="s">감정가 ' + esc(won(it.appr)) + '</div>' : '') + afBadge(it) + '</div></a>';
  }
  function renderHero() {
    if (MODE !== 'goods' || !document.getElementById('wall')) return;
    var pool = heroPool();
    var wallSeen = {}; pool = pool.filter(function (x) { var k = familyOf(x); if (wallSeen[k]) return false; wallSeen[k] = 1; return true; });
    var g = pool.filter(isGd).sort(function (a, b) { return (b.thumb ? 1 : 0) - (a.thumb ? 1 : 0) || score(b) - score(a); });
    var r = pool.filter(function (i) { return !isGd(i); }).sort(function (a, b) { return (b.thumb ? 1 : 0) - (a.thumb ? 1 : 0) || score(b) - score(a); });
    // 같은 종류가 이어지지 않게 섞고, 부동산은 사이사이에만
    var bySub = {}; g.forEach(function (i) { var k = i.sub || i.cat; (bySub[k] = bySub[k] || []).push(i); });
    var gm = [], keys = Object.keys(bySub), more = true;
    while (more && gm.length < 12) { more = false; keys.forEach(function (k) { if (bySub[k].length && gm.length < 12) { gm.push(bySub[k].shift()); more = true; } }); }
    var reN = Math.max(4, 12 - gm.length), rm = r.slice(0, reN);
    var all = []; var gi = 0, ri = 0;
    while (gi < gm.length || ri < rm.length) { if (gi < gm.length) all.push(gm[gi++]); if (gi < gm.length) all.push(gm[gi++]); if (ri < rm.length) all.push(rm[ri++]); }
    wallIds = {}; all.forEach(function (x) { wallIds[x.id] = 1; wallFam[familyOf(x)] = 1; });
    var wide = window.matchMedia('(min-width:960px)').matches;
    var row = function (list, cls) { var h = list.map(lotHtml).join(''); return '<div class="row ' + cls + '">' + h + '</div>'; };  // 자동으로 흐르지 않고 손으로 넘겨 봐요(한 번만)
    if (all.length < 3) { $('wall').hidden = true; }
    else if (wide) { var n = Math.ceil(all.length / 3); $('wall').innerHTML = row(all.slice(0, n), 'r1') + row(all.slice(n, 2 * n), 'r2') + row(all.slice(2 * n), 'r3'); }
    else { var h2 = Math.ceil(all.length / 2); $('wall').innerHTML = row(all.slice(0, h2), 'r1') + row(all.slice(h2), 'r2'); }
    if (!wide && all.length >= 3) swipeHint($('wall'));
    // 회전 낱말: 실제 동산 이름 (없으면 부동산 종류)
    var words = gm.slice(0, 6).map(shortName).filter(function (w) { return w.length >= 2; });
    if (words.length < 3) words = words.concat(['반값 아파트', '임야', '상가']).slice(0, 6);
    var rot = document.querySelector('#rot span');
    if (rot && words.length) {
      var wi = 0; rot.textContent = words[0];
      if (rotTimer) clearInterval(rotTimer);
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) rotTimer = setInterval(function () {
        rot.classList.add('out');
        setTimeout(function () { wi = (wi + 1) % words.length; rot.textContent = words[wi]; rot.classList.remove('out'); }, 350);
      }, 2400);
    }
    // 사실 띠
    // 비상장주식·채권 같은 권리와 고철·재고는 '구경거리'가 아니라 숫자에서 빼요
    var gN = homeStats ? homeStats.goods : allItems.filter(function (i) { return isGd(i) && !isRight(i); }).length;
    var rN = homeStats ? homeStats.re : allItems.filter(function (i) { return !isGd(i); }).length;
    var soon = data.items.filter(function (i) { return !isRight(i) && hoursLeft(i) <= 48 && hoursLeft(i) > 0; }).length;
    $('facts').innerHTML = '<button data-go="top" data-gocat="all"><b>' + gN.toLocaleString('ko-KR') + '점</b><span>명품·차·금 등 동산</span></button>' +
      '<a href="/"><b>' + rN.toLocaleString('ko-KR') + '건</b><span>집·땅·상가</span></a>' +
      '<button data-go="closing" data-gocat="all"><b>' + soon.toLocaleString('ko-KR') + '건</b><span>48시간 안에 마감</span></button>';
    var mes = document.getElementById('mapEntryS'); if (mes) mes.textContent = '집·땅·상가 ' + rN.toLocaleString('ko-KR') + '건의 위치를 한눈에';
    // 검색 예시는 실제 있는 이름으로
    if (words.length >= 2) $('q').placeholder = words.slice(0, 3).join(', ') + '…';
  }

  function renderCircles() {
    var el = document.getElementById('circles'); if (!el) return;
    var cnt = {}; allItems.forEach(function (i) { var g = grp(i); cnt[g] = (cnt[g] || 0) + 1; });
    var AK = { luxury: 'watch', gold: 'gold', elec: 'elec', car: 'car', living: 'living', heavy: 'heavy', oR: 'doc', home: 'apt', shop: 'shop', land: 'land' };
    // 버튼이 많으면 고르기 어려워서: 동산은 많은 순 6개, 부동산은 한 버튼으로 묶어요 (나머지는 '전체 물건'의 종류 필터에)
    var gc = GOODS_CATS.filter(function (g) { return g[0] !== 'oR' && cnt[g[0]]; }).sort(function (a, b) { return cnt[b[0]] - cnt[a[0]]; }).slice(0, 6);
    var reN = RE_CATS.reduce(function (s0, g) { return s0 + (cnt[g[0]] || 0); }, 0);
    // 집·땅·상가는 '추천' 바로 다음(왼쪽)에 둬요 (2026-12-19)
    el.innerHTML = '<button class="cat2" data-circle="all" aria-current="true">추천</button>' +
      (reN ? '<a class="cat2" href="/"><i aria-hidden="true" style="background:' + TINT.apt + '">' + ART.apt + '</i>집·땅·상가 <em>' + reN.toLocaleString('ko-KR') + '</em></a>' : '') +
      gc.map(function (g) {
      var a = AK[g[0]] || 'box';
      return '<button class="cat2" data-circle="' + g[0] + '"><i aria-hidden="true" style="background:' + TINT[a] + '">' + ART[a] + '</i>' + esc(g[1]) + ' <em>' + cnt[g[0]].toLocaleString('ko-KR') + '</em></button>';
    }).join('');
  }
  function shelfHtml(sh) {
    return '<section class="shelf' + (sh.re ? ' shelf-re' : '') + '"><div class="section-head"><h2>' + (sh.re ? '<span class="re-tag">부동산</span>' : '') + esc(sh.title) + '</h2><button class="link-btn" data-go="' + sh.go + '"' + (sh.cat ? ' data-gocat="' + sh.cat + '"' : '') + '>' + (MODE === 're' ? '모두 보기' : esc(sh.sub) + ' · 전체') + '</button></div>' +
      '<div class="scroller">' + sh.list.map(function (i) { return miniHtml(i, sh.top(i)); }).join('') + '</div></section>';
  }

  // 진열장 좌우 넘김 안내: 진행 막대 + "밀어서 더 보기" (한 번 넘기면 글자는 사라짐), 처음 온 사람에겐 살짝 밀었다 돌아오는 움직임 1회
  function swipeHint(w) {
    if (!w || w.dataset.hint) return; w.dataset.hint = 1;
    var box = document.createElement('div'); box.className = 'swipe-hint';
    box.innerHTML = '<span class="sh-bar"><i></i></span><span class="sh-t">밀어서 더 보기 →</span>';
    w.parentNode.insertBefore(box, w.nextSibling);
    var bar = box.querySelector('i'), t = box.querySelector('.sh-t');
    var upd = function () { var m = w.scrollWidth - w.clientWidth; if (m <= 4) { box.hidden = true; return; } var vis = w.clientWidth / w.scrollWidth; bar.style.width = (vis * 100) + '%'; bar.style.transform = 'translateX(' + ((w.scrollLeft / m) * (1 - vis) / vis * 100) + '%)'; };
    var done = false;
    w.addEventListener('scroll', function () { upd(); if (!done && w.scrollLeft > 20) { done = true; t.classList.add('off'); try { localStorage.setItem('ar_swiped', '1'); } catch (e) {} } }, { passive: true });
    window.addEventListener('resize', upd); upd();
    var seen = false; try { seen = localStorage.getItem('ar_swiped') === '1'; } catch (e) {}
    if (seen) { t.classList.add('off'); return; }
    if (matchMedia('(prefers-reduced-motion:reduce)').matches || !('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (es) { if (!es[0].isIntersecting) return; io.disconnect();
      setTimeout(function () { if (w.scrollLeft > 0) return; w.style.scrollSnapType = 'none'; w.scrollTo({ left: 56, behavior: 'smooth' });
        setTimeout(function () { w.scrollTo({ left: 0, behavior: 'smooth' }); setTimeout(function () { w.style.scrollSnapType = ''; done = false; }, 500); }, 550); done = true; }, 700);
    }, { threshold: 0.6 });
    io.observe(w);
  }
  var shownPickId = null, pageSeen = { id: {}, name: {} }, homeStats = null, wallIds = {}, wallFam = {};
  // 같은 계열 물건: 첫 낱말이 길면(고려청자박물관 …) 첫 낱말, 짧으면(현대 스타렉스 …) 앞 두 낱말로 묶어요
  function familyOf(x) {
    var w = String(x.t || '').replace(/[()\[\]]/g, ' ').trim().split(/\s+/);
    return (w[0] && w[0].length >= 4 ? w[0] : w.slice(0, 2).join(' ')) + '|' + (isGd(x) ? '' : (x.sgg || ''));
  }
  // 같은 건물의 다른 호수·면적처럼 이름이 거의 같은 물건을 하나로 봐요 (숫자·면적·괄호 빼고 비교)
  function baseName(x) { return String(x.t || '').replace(/\([^)]*\)|\[[^\]]*\]/g, '').replace(/[\d.,]+\s*(㎡|평|호|층|동|번지)?/g, '').replace(/\s+/g, ''); }
  var quizOpened = false, lastList = [], lastLabel = '';
  // 물건을 누르면 지금 보던 목록 순서를 기억해 둬요 (상세 화면의 '다음 물건'용)
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="/item/"]'); if (!a) return;
    try {
      var ids = lastList.slice(0, 300).map(function (i) { return i.id; });
      var label = lastLabel;
      // 목록 밖(진열장·오늘의 한 점)에서 눌렀으면 그 물건을 맨 앞에 두고 이어서 목록을 보여줘요
      sessionStorage.setItem('ar_ctx', JSON.stringify({ ids: ids, label: label }));
    } catch (er) { /* 무시 */ }
  }, true);
  function renderShelves(closing) {
    if (!document.getElementById('shelves')) return;
    var items = data.items, shelves = [];
    var dd = function (i) { return '<span class="badge badge-red">' + esc(ddayLabel(i)) + '</span>'; };
    var lab = function (i) { return '<span class="kicker">' + esc(catLabel(i)) + '</span>'; };
    var cl = closing.filter(function (i) { return !i.risk && !notStarted(i) && !isRight(i); }).sort(function (a, b) { return score(b) - score(a); }).slice(0, 40);
    if (MODE === 'goods') {
      if (cl.length) shelves.push({ title: '오늘·내일 마감', sub: '48시간 이내', go: 'closing', list: cl, top: dd });
      var small = items.filter(cheapOdd).sort(function (a, b) { return a.min - b.min; }).slice(0, 40);
      if (small.length) shelves.push({ title: '100만 원 이하로 시작해요', sub: '소액 물건', go: 'cheapodd', list: small, top: lab });
      [['car', '자동차 모음'], ['luxury', '명품·시계 모음'], ['gold', '금·귀금속 모음'], ['elec', '전자기기 모음']].forEach(function (c) {
        var l = items.filter(function (i) { return grp(i) === c[0] && !i.risk; }).sort(function (a, b) { return score(b) - score(a); }).slice(0, 40);
        var total = allItems.filter(function (i) { return grp(i) === c[0]; }).length;
        if (l.length >= 2) shelves.push({ title: c[1], sub: total + (c[0] === 'car' ? '대' : '점'), go: 'top', cat: c[0], list: l, top: function (i) { return badgesOf(i); } });
      });
      var ranked = items.filter(function (i) { return i.rank && !i.trap && !lowball(i) && !isRight(i); }).sort(function (a, b) { return a.rank - b.rank; }).slice(0, 40);
      if (ranked.length) shelves.push({ title: '온비드에서 관심 많은 물건', sub: '이번 주 관심 저장 순', go: 'rank', list: ranked, top: function (i) { return '<span class="badge badge-hot">' + i.rank + '위</span>'; } });
      // 동산이 적어도 첫 화면이 비지 않게 부동산 줄을 사이사이 넣어요 (위험 신호 있는 물건 제외)
      var reS = [], reAll = allItems.filter(function (i) { return !isGd(i) && !i.trap && !lowball(i) && i.min != null; });
      var half = reAll.filter(isHalf).sort(function (a, b) { return a.rate - b.rate; }).slice(0, 40);
      if (half.length) reS.push({ title: '반값까지 내려온 부동산', sub: '감정가 50% 이하', go: 'halfre', cat: 'all', list: half, top: lab });
      var under1 = reAll.filter(function (i) { return i.cat === 'home' && i.min <= 1e8; }).sort(function (a, b) { return score(b) - score(a); }).slice(0, 40);
      if (under1.length) reS.push({ title: '1억 이하로 시작하는 집', sub: '아파트·주택', go: 'under1', cat: 'all', list: under1, top: lab });
      var metro = reAll.filter(function (i) { return /서울|경기|인천/.test(i.sd) && (i.cat === 'home' || i.cat === 'shop') && i.rate != null && i.rate <= 80; }).sort(function (a, b) { return a.rate - b.rate; }).slice(0, 40);
      if (metro.length) reS.push({ title: '수도권 집·상가, 감정가 80% 이하', sub: '서울·경기·인천', go: 'metro', cat: 'all', list: metro, top: function (i) { return '<span class="badge">' + esc(shortSido(i.sd)) + '</span>'; } });
      var mk = reAll.filter(isCheap).sort(function (a, b) { return a.mkt.ratio - b.mkt.ratio; }).slice(0, 40);
      if (mk.length) reS.push({ title: '같은 단지 실거래가보다 낮게 시작하는 아파트', sub: '실거래가 비교', go: 'cheap', cat: 'all', list: mk, top: function (i) { return '<span class="badge badge-blue">시세의 ' + i.mkt.ratio + '%</span>'; } });
      reS.forEach(function (x) { x.re = true; });
      // 동산 모음이 2개 이상이면 부동산 줄은 첫 화면에서 빼요 (부동산은 아래 카드와 부동산 탭에서)
      if (shelves.length < 2) shelves = shelves.concat(reS.slice(0, 2));
    } else {
      var ranked2 = items.filter(function (i) { return i.rank && !i.trap && !lowball(i); }).sort(function (a, b) { return a.rank - b.rank; }).slice(0, 40);
      if (ranked2.length) shelves.push({ title: '온비드에서 관심 많은 물건', sub: '이번 주 관심 저장 순', go: 'rank', list: ranked2, top: function (i) { return '<span class="badge badge-hot">' + i.rank + '위</span>'; } });
      if (cl.length) shelves.push({ title: '곧 마감돼요', sub: '48시간 이내', go: 'closing', list: cl, top: dd });
      var half = items.filter(isHalf).sort(function (a, b) { return a.rate - b.rate; }).slice(0, 40);
      if (half.length) shelves.push({ title: '반값 부동산', sub: '감정가 50% 이하', go: 'half', list: half, top: lab });
    }
    // 같은 물건(또는 같은 건물의 다른 호수처럼 이름이 같은 물건)은 한 화면에 한 번만 보여줘요
    var seenId = {}, seenName = {};
    if (shownPickId) seenId[shownPickId] = 1;
    // 첫 화면 진열장에 이미 나온 물건은 모음에서 빼요 (모음이 너무 비면 다시 넣어요)
    var nameKey = function (x) { return baseName(x) + '|' + (x.sgg || ''); };
    shelves = shelves.map(function (sh) {
      var out = [], local = {};
      var take = function (allowWall) {
        sh.list.forEach(function (x) {
          var nk = nameKey(x);
          if (out.length >= 12 || seenId[x.id] || seenName[nk] || local[nk] || (!allowWall && wallIds[x.id])) return;
          local[nk] = 1; out.push(x);
        });
      };
      take(false);
      if (out.length < 4) take(true); // 진열장과 겹쳐도 모음이 비지 않게
      out.forEach(function (x) { seenId[x.id] = 1; seenName[nameKey(x)] = 1; });
      sh.list = out; return sh;
    }).filter(function (sh) { return sh.list.length >= 2; });
    pageSeen = { id: seenId, name: seenName };
    var SHOW = MODE === 'goods' ? 2 : 3; // 첫 화면은 진열대 2줄만, 나머지는 '모음 더 보기'
    if (shelves.length > SHOW) {
      $('shelves').innerHTML = shelves.slice(0, SHOW).map(shelfHtml).join('') +
        '<div id="moreShelves" hidden>' + shelves.slice(SHOW).map(shelfHtml).join('') + '</div>' +
        '<button class="more" id="moreShelvesBtn" type="button">모음 ' + (shelves.length - SHOW) + '개 더 보기</button>';
      return;
    }
    $('shelves').innerHTML = shelves.map(shelfHtml).join('');
  }
  // 낙찰가 맞히기: 최근 실제 낙찰 결과로 4지선다 퀴즈 (기기에만 점수 저장)
  var quiz = { i: 0, answered: false };
  function quizPool() {
    var all = (data.results || []).filter(function (r) { return r.appr && r.price && r.rate >= 20 && r.rate <= 200; });
    // 구경 화면에서는 동산·차량 낙찰 결과로 문제를 내고, 부족할 때만 다른 결과를 섞어요
    if (MODE === 'goods') {
      var g = all.filter(function (r) { return r.cat === 'goods' || r.cat === 'car'; });
      return g.length >= 3 ? g : g.concat(all.filter(function (r) { return r.cat !== 'goods' && r.cat !== 'car'; }));
    }
    return all;
  }
  function kday(iso) {
    if (!iso) return '';
    var d = new Date(iso); if (isNaN(d)) return '';
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일(' + '일월화수목금토'.charAt(d.getDay()) + ')';
  }
  function quizKind(r) {
    var t = (r.t || '') + ' ' + (r.use || '');
    if (r.cat === 'car') return '차량';
    if (r.cat === 'goods') return /금|반지|목걸이|팔찌|귀금속/.test(t) ? '귀금속' : /시계|가방|명품/.test(t) ? '명품' : '동산';
    if (/아파트/.test(t)) return '아파트';
    return CAT[r.cat] || '부동산';
  }
  function renderQuiz() {
    var pool = quizPool();
    var qo = document.getElementById('quizOpen');
    if (!pool.length) { $('quiz').hidden = true; if (qo) qo.hidden = true; return; }
    // 첫 화면에서는 '맞혀 보기' 버튼을 눌러야 퀴즈가 열려요 (부동산 화면 등 버튼이 없는 곳은 바로 보여요)
    $('quiz').hidden = !!qo && !quizOpened;
    var day = Math.floor(Date.now() / 864e5);
    var r = pool[(day + quiz.i) % pool.length];
    var sc = store.get('ar_quiz', { right: 0, total: 0, streak: 0 });
    $('quizScore').textContent = sc.total ? '맞힌 문제 ' + sc.right + '/' + sc.total + (sc.streak > 1 ? ' · ' + sc.streak + '연속' : '') : '';
    // 정답(실제 낙찰가율)과 그럴듯한 오답 3개. 최저 입찰가보다 낮은 보기는 만들지 않아요(그 값으로는 낙찰될 수 없으니까요)
    var minRate = r.min && r.appr ? Math.ceil(r.min / r.appr * 100) : 0;
    var rates = [r.rate], cands = [r.rate - 18, r.rate + 15, r.rate - 9, r.rate + 30, r.rate + 8, r.rate - 30, r.rate + 45];
    var seed = (day + quiz.i) % 5;
    for (var k = 0; rates.length < 4 && k < cands.length * 2; k++) {
      var c = Math.round(cands[(k + seed) % cands.length]);
      if (c >= 10 && c >= minRate && rates.every(function (x) { return Math.abs(x - c) >= 8; })) rates.push(c);
    }
    // 정답도 보기와 같은 단위로 맞춰 '끝자리'로 정답이 드러나지 않게, 같은 금액 보기는 빼요
    var unit = r.appr >= 1e8 ? 1e6 : r.appr >= 1e7 ? 1e5 : 1e4;
    var opts = [], seenP = {};
    rates.forEach(function (x) {
      var pr = x === r.rate ? r.price : Math.round(r.appr * x / 100 / unit) * unit;
      var shown = Math.round(pr / unit) * unit;
      if (seenP[shown] && x !== r.rate) return;
      seenP[shown] = 1; opts.push({ rate: x, price: shown, real: pr, ok: x === r.rate });
    });
    opts.sort(function (a, b) { return a.price - b.price; });
    quiz.opts = opts; quiz.r = r; quiz.answered = false;
    var region = [shortSido(r.sd), r.sgg].filter(function (x) { return x && x !== '기타'; }).join(' ');
    var what = [r.use, r.area ? (Math.round(r.area * 10) / 10) + '㎡' + (r.area >= 10 && /home|shop/.test(r.cat) ? ' (약 ' + Math.round(r.area / 3.3058) + '평)' : '') : ''].filter(Boolean).join(' · ');
    var facts = [
      kday(r.dt) ? ['언제', kday(r.dt) + ' 개찰'] : null,
      region ? ['어디', region] : null,
      what ? ['무엇', what] : null,
      ['감정가', wonU(r.appr) + ''],
      r.fails != null ? ['유찰', r.fails ? r.fails + '번 안 팔린 뒤 나온 회차' : '처음 나온 회차'] : null,
      r.min ? ['그 회차 최저 입찰가', wonU(r.min) + ' (감정가의 ' + minRate + '%)'] : null
    ].filter(Boolean);
    $('quizBody').innerHTML = '<p class="quiz-lead">온비드에서 실제로 끝난 입찰이에요. 아래 정보를 보고 낙찰가를 맞혀 보세요.</p>' +
      '<div class="quiz-q"><div class="badges"><span class="badge">' + esc(quizKind(r)) + '</span>' + (r.prop ? '<span class="badge">' + esc(r.prop) + '</span>' : '') + '</div><b>' + esc(r.t) + '</b></div>' +
      '<dl class="quiz-facts">' + facts.map(function (f) { return '<div><dt>' + esc(f[0]) + '</dt><dd>' + esc(f[1]) + '</dd></div>'; }).join('') + '</dl>' +
      (r.min ? '<p class="quiz-hint">힌트: 최저 입찰가보다 낮게는 낙찰될 수 없어요. 여러 명이 경쟁하면 더 올라가요.</p>' : '') +
      '<div class="quiz-opts">' + opts.map(function (o, i) { return '<button class="quiz-opt" data-qa="' + i + '">' + wonU(o.price) + '</button>'; }).join('') + '</div>' +
      '<div class="quiz-result" id="quizResult"></div>';
  }
  function answerQuiz(i) {
    if (quiz.answered) return;
    quiz.answered = true;
    var o = quiz.opts[i], r = quiz.r;
    var sc = store.get('ar_quiz', { right: 0, total: 0, streak: 0 });
    sc.total++; if (o.ok) { sc.right++; sc.streak++; } else sc.streak = 0;
    store.set('ar_quiz', sc);
    document.querySelectorAll('.quiz-opt').forEach(function (b, k) {
      b.disabled = true;
      if (quiz.opts[k].ok) b.classList.add('ok'); else if (k === i) b.classList.add('no');
    });
    var why = [];
    if (r.min && r.price > r.min) why.push('최저 입찰가보다 ' + wonU(r.price - r.min) + ' 높게 써서 낙찰됐어요');
    else if (r.min && r.price <= r.min * 1.01) why.push('최저 입찰가 거의 그대로 낙찰됐어요');
    if (r.bidders != null) why.push(r.bidders <= 1 ? (r.rate > 100 ? '혼자 입찰했지만 감정가보다 높게 썼어요' : '혼자 입찰해서 경쟁이 없었어요') : r.bidders + '명이 입찰했어요');
    if (r.rate > 100 && !(r.bidders != null && r.bidders <= 1)) why.push('경쟁이 붙어 감정가보다 높게 팔렸어요');
    $('quizResult').innerHTML = '<p><b>' + (o.ok ? '정답이에요. ' : '아까워요. ') + '</b>실제 낙찰가는 <b>' + wonU(r.price) + '</b>, 감정가의 <b>' + r.rate + '%</b>예요.' +
      (why.length ? '<br>' + esc(why.join('. ')) + '.' : '') + '</p>' +
      '<div class="quiz-next"><button class="btn-outline" id="quizNext" type="button">다음 문제</button><button class="btn-outline" id="quizShare" type="button">카톡으로 문제 내기</button></div>';
    $('quizScore').textContent = '맞힌 문제 ' + sc.right + '/' + sc.total + (sc.streak > 1 ? ' · ' + sc.streak + '연속' : '');
  }

  // 구경 화면: 많이 싸게 나온 부동산을 '왜 싼지' 설명과 함께 (위험 신호가 있는 물건은 빼요)
  function dealWhy(it) {
    var s = '감정가 ' + won(it.appr) + '짜리가 ' + won(it.min) + '부터 시작해요. ';
    if (it.fails >= 1) s += '그동안 ' + it.fails + '번 아무도 사지 않아(유찰) 회차마다 최저가가 내려왔어요.';
    else s += '공고에 유찰 기록은 없지만 최저가가 감정가보다 낮게 정해져 있어요. 이유는 공고문에서 확인하세요.';
    return s;
  }
  function renderDeals() {
    var el = document.getElementById('reDeals'); if (!el || MODE !== 'goods') return;
    var isG = function (i) { return i.cat === 'goods' || i.cat === 'car'; };
    var re = allItems.filter(function (i) {
      return !isG(i) && i.appr && i.min && i.rate != null && i.rate >= 30 && i.rate <= 60 && !i.trap && !i.risk && !notStarted(i) && hoursLeft(i) > 6;
    });
    var catW = { home: 3, shop: 1, land: 0, etc: 0 };
    re.sort(function (a, b) {
      var sa = (a.mkt ? 15 : 0) + (a.thumb ? 5 : 0) + (catW[a.cat] || 0) + (60 - a.rate) / 3;
      var sb = (b.mkt ? 15 : 0) + (b.thumb ? 5 : 0) + (catW[b.cat] || 0) + (60 - b.rate) / 3;
      return sb - sa;
    });
    var sparse = data.items.length < 30;
    var dn = {}, list = re.filter(function (x) {
      var k = baseName(x) + '|' + (x.sgg || '');
      if (pageSeen.id[x.id] || pageSeen.name[k] || dn[k]) return false;
      dn[k] = 1; return true;
    }).slice(0, sparse ? 5 : 3);
    if (!list.length) { el.hidden = true; return; }
    el.innerHTML = '<div class="section-head"><h2>감정가보다 많이 내려온 부동산</h2><a class="link-btn" href="/?tab=half">반값 부동산 전체</a></div>' +
      '<p class="section-sub">감정가의 60% 이하로 내려온 집·땅·상가 중 위험 신호가 없는 물건만 골랐어요.</p>' +
      list.map(function (it) {
        return '<a class="deal" href="' + itemUrl(it) + '">' + cover(it, 'deal-ph') +
          '<div class="deal-body"><div class="deal-top"><span class="kicker">' + esc(catLabel(it)) + '</span>' + badgesOf(it) + '</div>' +
          '<div class="card-title">' + esc(it.t) + '</div>' +
          '<div class="deal-price"><b>' + won(it.min) + '</b><span class="rate-chip">감정가의 ' + it.rate + '%</span></div>' +
          '<p class="deal-why">' + esc(dealWhy(it)) + '</p>' +
          (it.mkt ? '<p class="deal-mkt">같은 단지 최근 실거래 중간값 ' + won(it.mkt.med) + ' → 그 값의 ' + it.mkt.ratio + '%예요.</p>' : '') +
          '<span class="deal-cta">왜 내려왔는지 보기 →</span></div></a>';
      }).join('') +
      '<p class="note pad-x">싸게 나온 데는 이유가 있을 수 있어요. 입찰 전 공고문과 등기부를 꼭 확인하세요.</p>';
    el.hidden = false;
    // 동산이 적을 때는 퀴즈 위로 올려 첫 화면을 채워요
    if (sparse) { var q = document.getElementById('quiz'); if (q && q.parentNode) q.parentNode.insertBefore(el, q); }
  }

  // 오늘의 숫자: 매일 바뀌는 사실 카드 (투자 표현 없이)
  function renderNumbers() {
    var el = document.getElementById('extras'); if (!el || MODE !== 'goods') return;
    var real = data.items.filter(function (i) { return i.min != null && i.sub !== 'right' && i.sub !== 'stock'; });
    var cars = real.filter(function (i) { return i.cat === 'car'; }).sort(function (a, b) { return b.min - a.min; });
    var cards = [];
    if (cars.length) cards.push(['오늘 가장 비싼 차', won(cars[0].min), cars[0].t, cars[0]]);
    if (cars.length > 1) cards.push(['오늘 가장 싼 차', won(cars[cars.length - 1].min), cars[cars.length - 1].t, cars[cars.length - 1]]);
    if (cars.length > 1 && cars[cars.length - 1].min > 0) cards.push(['같은 돈이면?', Math.round(cars[0].min / cars[cars.length - 1].min) + '대', cars[0].t + ' 1대 시작가면 ' + eulReul(cars[cars.length - 1].t) + ' ' + Math.round(cars[0].min / cars[cars.length - 1].min) + '대 살 수 있어요 (시작가 기준)', null]);
    var newN = real.filter(function (i) { return i.isNew; }).length;
    cards.push(['새로 들어온 물건', newN + '점', '최근 48시간', null, 'new']);
    var smallN = real.filter(cheapOdd).length;
    if (smallN) cards.push(['100만 원 이하', smallN + '점', '소액으로 구경해요', null, 'cheapodd']);
    el.innerHTML = '<section class="numbers"><div class="scroller">' + cards.map(function (c) {
      var inner = '<span class="num-label">' + esc(c[0]) + '</span><b>' + esc(c[1]) + '</b><span class="num-sub">' + esc(c[2]) + '</span>';
      return c[3] ? '<a class="num" href="' + itemUrl(c[3]) + '">' + inner + '</a>' : '<button class="num" ' + (c[4] ? 'data-go="' + c[4] + '"' : 'disabled') + '>' + inner + '</button>';
    }).join('') + '</div></section>';
  }

  // 낙찰 분포 점 그래프: 점 하나 = 낙찰 1건, 가로 = 감정가 대비 낙찰가(%), 가운데 세로선 = 감정가(100%)
  // 감정가보다 비싸게 = 주황, 싸게 = 파랑 (색만이 아니라 선의 왼쪽/오른쪽 위치로도 구분돼요)
  function renderResViz(rsS) {
    var el = document.getElementById('resViz'); if (!el) return;
    var d = rsS && rsS.dist;
    if (!d || d.length < 5) { el.hidden = true; return; }
    el.hidden = false;
    // 감정가 대비 낙찰가를 구간으로 묶어 막대로 보여줘요 (100% 왼쪽은 싸게, 오른쪽은 비싸게)
    var B = [
      { lo: 0, hi: 50, l: '50%↓' }, { lo: 50, hi: 70, l: '50~70' }, { lo: 70, hi: 90, l: '70~90' }, { lo: 90, hi: 100, l: '90~100' },
      { lo: 100, hi: 120, l: '100~120' }, { lo: 120, hi: 150, l: '120~150' }, { lo: 150, hi: 1e9, l: '150%↑' }
    ];
    B.forEach(function (k) { k.items = d.filter(function (p) { return k.lo === 100 ? p[0] > 100 && p[0] < k.hi : k.hi === 100 ? p[0] >= k.lo && p[0] <= 100 : p[0] >= k.lo && p[0] < k.hi; }); });
    var max = Math.max.apply(null, B.map(function (k) { return k.items.length; })) || 1;
    var over = d.filter(function (p) { return p[0] > 100; }).length, under = d.length - over;
    var pctOver = Math.round(over / d.length * 100);
    el.innerHTML =
      '<div class="rv2-head"><div><span class="rv2-k">감정가보다 비싸게 팔린 비율</span><b class="rv2-big ' + (pctOver >= 50 ? 'up' : 'dn') + '">' + pctOver + '%</b></div>' +
      '<div class="rv2-split"><span class="dn">싸게 <b>' + under + '</b>건</span><span class="up">비싸게 <b>' + over + '</b>건</span></div></div>' +
      '<div class="rv2-chart" role="group" aria-label="감정가 대비 낙찰가 구간별 건수">' +
      B.map(function (k, i) {
        var n = k.items.length, h = n ? Math.max(6, Math.round(n / max * 100)) : 0, up = k.lo >= 100;
        return (i === 4 ? '<i class="rv2-div" aria-hidden="true"><span>감정가</span></i>' : '') +
          '<button type="button" class="rv2-col" data-rb="' + i + '"' + (n ? '' : ' disabled') + ' aria-label="감정가의 ' + k.l + ' 구간 ' + n + '건">' +
          '<span class="rv2-n">' + (n || '') + '</span><span class="rv2-bar ' + (up ? 'up' : 'dn') + '" style="height:' + h + '%"></span>' +
          '<span class="rv2-l">' + k.l + '</span></button>';
      }).join('') + '</div>' +
      '<div class="rv2-axis"><span class="dn">← 감정가보다 싸게</span><span class="rv2-cap">감정가 대비 낙찰가(%)</span><span class="up">비싸게 →</span></div>' +
      '<div class="rv-tip" id="rvTip">' + (rsS.med ? '절반은 감정가의 <b>' + rsS.med + '%</b> 이상에 팔렸어요. ' : '') + '막대를 누르면 그 구간 물건이 보여요.</div>';
    var sel = -1;
    el.onclick = function (e) {
      var bt = e.target.closest('[data-rb]'); if (!bt) return;
      var i = +bt.dataset.rb, k = B[i];
      el.querySelectorAll('.rv2-col').forEach(function (c) { c.classList.toggle('on', +c.dataset.rb === i && sel !== i); });
      if (sel === i) { sel = -1; $('rvTip').innerHTML = '막대를 누르면 그 구간 물건이 보여요.'; return; }
      sel = i;
      var top = k.items.slice().sort(function (a, b) { return (b[3] || 0) - (a[3] || 0) || b[2] - a[2]; }).slice(0, 3);
      $('rvTip').innerHTML = '<b>감정가의 ' + k.l + (k.l.indexOf('%') < 0 ? '%' : '') + '</b>에 팔린 ' + k.items.length + '건' +
        '<ul class="rv2-list">' + top.map(function (p) { return '<li><span>' + esc(p[1]) + '</span><em>' + p[0] + '% · ' + won(p[2]) + (p[3] ? ' · ' + p[3] + '명' : '') + '</em></li>'; }).join('') + '</ul>';
    };
  }
  function renderResults() {
    var rs = data.results || [];
    $('resultsWrap').hidden = !rs.length;
    var rsS = data.resStats && (MODE === 'goods' ? data.resStats.g : data.resStats.re);
    var sumEl = $('resSum');
    if (sumEl) {
      sumEl.hidden = !(rsS && rsS.n >= 5 && rsS.med);
      if (!sumEl.hidden) sumEl.innerHTML = '최근 2주 ' + (MODE === 'goods' ? '동산·차량' : '부동산') + ' <b>' + rsS.n.toLocaleString('ko-KR') + '건</b>이 낙찰됐고, 낙찰가는 감정가의 <b>중간 ' + rsS.med + '%</b>였어요.' + (rsS.comp ? ' 그중 ' + rsS.comp.toLocaleString('ko-KR') + '건은 2명 이상이 경쟁했어요.' : '');
    }
    renderResViz(rsS);
    var hi = data.resHi && (MODE === 'goods' ? data.resHi.g : data.resHi.re);
    var hiEl = document.getElementById('resHi');
    if (hiEl) {
      hiEl.hidden = !(hi && hi.length >= 2);
      if (!hiEl.hidden) hiEl.innerHTML = hi.map(function (h) {
        var big = /경쟁/.test(h.k) ? h.bidders + '명' : /비싸게/.test(h.k) ? (h.price >= 1e10 ? Math.round(h.price / 1e8).toLocaleString('ko-KR') + '억' : won(h.price)) : h.rate + '%';
        return '<div class="hi-card"><span class="hi-k">' + esc(h.k) + '</span><b class="hi-big">' + esc(big) + '</b><span class="hi-t">' + esc(h.t) + '</span>' +
          '<span class="hi-s">감정 ' + won(h.appr) + ' → ' + won(h.price) + (h.bidders ? ' · ' + h.bidders + '명' : '') + '</span></div>';
      }).join('');
    }
    var fold = hi && hi.length >= 2;
    $('results').hidden = fold;
    var mb = document.getElementById('resMore');
    if (fold && !mb) { mb = document.createElement('button'); mb.id = 'resMore'; mb.className = 'more'; mb.type = 'button'; mb.textContent = '낙찰 사례 더 보기'; $('results').after(mb); mb.addEventListener('click', function () { $('results').hidden = false; mb.remove(); }); }
    $('results').innerHTML = rs.slice(0, MODE === 'goods' ? 5 : 5).map(function (r) {
      var over = r.rate > 100;
      return '<div class="result-card"><div class="row-between"><b class="rc-title">' + esc(r.t) + '</b><span class="rc-tag ' + (over ? 'over' : r.rate < 70 ? 'low' : r.bidders >= 3 ? '' : 'low') + '">' + (over ? '감정가보다 높게' : r.bidders >= 3 ? r.bidders + '명 경쟁' : r.rate < 90 ? '감정가보다 낮게' : '감정가 근처') + '</span></div>' +
        '<div class="rc-line">감정 ' + won(r.appr) + ' → <strong>' + won(r.price) + '</strong><span class="rc-rate">' + r.rate + '%</span></div>' +
        '<div class="rscale"><i class="rs-ref"></i><b class="' + (over ? 'up' : 'dn') + '" style="left:' + (Math.min(r.rate, 250) / 2.5) + '%"></b></div>' +
        '<div class="card-meta">' + esc([shortSido(r.sd), r.sgg].filter(Boolean).join(' ')) + (r.bidders ? ' · ' + r.bidders + '명 경쟁' : '') + '</div></div>';
    }).join('');
  }

  function renderStatic() {
    var items = data.items;
    $('sNew').innerHTML = items.filter(function (i) { return i.isNew; }).length.toLocaleString('ko-KR') + '<small>건</small>';
    var closing = items.filter(function (i) { return hoursLeft(i) <= 48 && hoursLeft(i) > 0; }).sort(function (a, b) { return hoursLeft(a) - hoursLeft(b); });
    $('sClosing').innerHTML = closing.length.toLocaleString('ko-KR') + '<small>건</small>';
    $('sHalf').innerHTML = items.filter(isHalf).length.toLocaleString('ko-KR') + '<small>건</small>';
    // 0건인 요약 칸은 눌러도 빈 목록이라 누를 수 없게 해요
    ['sNew', 'sClosing', 'sHalf'].forEach(function (id) { var el = $(id), b = el && el.closest('button'); if (b) b.disabled = parseInt(el.textContent, 10) === 0; });
    renderHero(); renderCircles(); renderPick(); renderQuiz(); renderShelves(closing); renderDeals(); renderResults();

    var counts = {};
    items.forEach(function (i) { var s = shortSido(i.sd); counts[s] = (counts[s] || 0) + 1; });
    var sidos = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; });
    $('sido').innerHTML = '<option value="">전국 (' + items.length.toLocaleString('ko-KR') + ')</option>' + sidos.map(function (s) {
      return '<option value="' + esc(s) + '">' + esc(sdLabel(s)) + ' (' + counts[s].toLocaleString('ko-KR') + ')</option>';
    }).join('');

    var sgg = {};
    items.filter(function (i) { return i.cat === 'home' || i.cat === 'shop'; }).forEach(function (i) { if (i.sgg) sgg[i.sgg] = (sgg[i.sgg] || 0) + score(i); });
    var hot = Object.keys(sgg).sort(function (a, b) { return sgg[b] - sgg[a]; }).slice(0, 4).map(function (s) { return s.split(' ').pop(); });
    if (MODE === 'goods') { hot.unshift('100만원 이하'); if (data.hasGoods) hot.unshift('명품'); }
    hot.push('반값 아파트');
    $('hot').innerHTML = hot.map(function (w) { return '<button data-hot="' + esc(w) + '">' + (MODE === 're' ? '' : '#') + esc(w) + '</button>'; }).join('');

    var d = data.updatedAt ? new Date(data.updatedAt) : null;
    $('updated').textContent = (MODE === 'goods' ? '지금 공매 중 ' + (homeStats ? homeStats.total : allItems.length).toLocaleString('ko-KR') + '건' : '부동산 공매 ' + items.length.toLocaleString('ko-KR') + '건') +
      (d ? ' · ' + d.toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' 기준' : '');
    $('demo').hidden = !data.demo;
    var ageH = d ? (Date.now() - d.getTime()) / 3600e3 : 0;
    if (!data.demo && ageH > 3) {
      $('stale').textContent = '지금 보이는 정보는 ' + Math.floor(ageH) + '시간 전 기준이에요. 그 사이 바뀐 내용이 있을 수 있으니 입찰 전 온비드 원문을 꼭 확인하세요.';
      $('stale').hidden = false;
    }
    renderCond();
  }

  function condText(c) {
    var p = PRICES.filter(function (x) { return x.id === c.price; })[0] || PRICES[0];
    var pu = PURPOSES.filter(function (x) { return x.id === c.purpose; })[0];
    return (pu ? pu.label + ' · ' : '') + (c.sidos.length ? c.sidos.map(sdLabel).join('·') : '전국') + ' · 예산 ' + p.label;
  }
  function renderCond() {
    var counts = {};
    // 맞춤은 모든 물건에서 찾으니 지역도 전체 기준으로 (주소 없는 '기타'는 고를 이유가 없어 빼요)
    allItems.forEach(function (i) { var s = shortSido(i.sd); if (s !== '기타') counts[s] = (counts[s] || 0) + 1; });
    var sidos = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; });
    $('condSido').innerHTML = sidos.map(function (s) {
      return '<button class="chip" data-csido="' + esc(s) + '" aria-pressed="' + (draft.sidos.indexOf(s) !== -1) + '">' + esc(sdLabel(s)) + '</button>';
    }).join('');
    var sum = document.getElementById('condSidoSum');
    if (sum) sum.textContent = !draft.sidos.length ? '전국' : draft.sidos.slice(0, 3).map(sdLabel).join(', ') + (draft.sidos.length > 3 ? ' 외 ' + (draft.sidos.length - 3) + '곳' : '');
    $('condPurpose').innerHTML = PURPOSES.map(function (p) {
      return '<button class="chip" data-cpurpose="' + p.id + '" aria-pressed="' + (draft.purpose === p.id) + '">' + p.label + '</button>';
    }).join('');
    $('condSave').disabled = !draft.purpose;
    $('condSave').textContent = draft.purpose ? '맞춤 물건 보기' : '목적을 먼저 골라 주세요';
    $('onboard').hidden = !!cond || store.get('ar_onboard_closed', false);
    $('condPrice').innerHTML = PRICES.map(function (p) {
      return '<button class="chip" data-cprice="' + p.id + '" aria-pressed="' + (draft.price === p.id) + '">' + p.label + '</button>';
    }).join('');
    $('condForm').hidden = !!cond && !condEditing;
    $('condDone').hidden = !cond || condEditing;
    if (cond) {
      var n = (MODE === 'goods' ? allItems : data.items).filter(function (i) { return matchesCond(i, cond); }).length;
      $('condSummary').textContent = condText(cond) + ' — 맞는 물건이 지금 ' + n + '건 있어요. 다음에 들어오면 새로 올라온 물건을 위에 알려드릴게요.';
      var fresh = data.items.filter(function (i) { return matchesCond(i, cond) && !notStarted(i) && i.st && new Date(i.st).getTime() > (cond.seen || 0); });
      if (fresh.length && !noticeShown) {
        $('condNotice').innerHTML = '<span>맞춤 조건에 맞는 <b>새 물건 ' + fresh.length + '건</b>이 올라왔어요.</span><button id="condGo">보기</button>';
        $('condNotice').hidden = false;
        noticeShown = true;
      }
    }
  }
  var condEditing = false, noticeShown = false;

  // ---------- 이벤트 ----------
  document.addEventListener('click', function (e) {
    if (e.target && e.target.id === 'moreShelvesBtn') { $('moreShelves').hidden = false; e.target.remove(); }
  });
  var fb = document.getElementById('findBtn');
  if (fb) fb.addEventListener('click', function () { st.q = $('q').value; addHist(st.q); acHide(); st.tab = 'top'; st.cat = 'all'; st.shown = PAGE; render(); (document.querySelector('.main-list') || $('tabs')).scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  function go(tab, keep) {
    // 다른 목록으로 갈 때는 이전 검색어·지역·종류 필터를 지워서, 버튼이 약속한 목록 그대로 보여줘요
    if (!keep) { st.q = ''; st.sido = ''; st.flt = {}; if ($('q')) $('q').value = ''; if ($('sido')) $('sido').value = ''; }
    st.tab = tab; st.shown = PAGE; render(); (document.querySelector('.main-list') || $('tabs')).scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('button,[data-go]');
    if (!b) return;
    var ds = b.dataset;
    if (ds.qa) { answerQuiz(+ds.qa); return; }
    if (b.id === 'quizOpen') { quizOpened = true; b.hidden = true; renderQuiz(); $('quiz').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (b.id === 'quizNext') { quiz.i++; renderQuiz(); return; }
    if (b.id === 'quizShare') {
      var sc2 = store.get('ar_quiz', { right: 0, total: 0, streak: 0 });
      var txt = (sc2.total ? '나는 공매24 \'얼마에 팔렸을까?\'에서 ' + sc2.total + '문제 중 ' + sc2.right + '개 맞혔어. ' : '') +
        '이거 실제 공매에서 얼마에 팔렸게?\n' + quiz.r.t + ' · 감정가 ' + wonU(quiz.r.appr) + '';
      var u = location.origin + location.pathname;
      if (navigator.share) navigator.share({ title: '얼마에 팔렸을까?', text: txt, url: u }).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(txt + '\n' + u).then(function () { toast('문제를 복사했어요. 카톡에 붙여넣어 보세요.'); });
      return;
    }
    if (ds.flt) { st.flt[ds.flt] = !st.flt[ds.flt]; if (!st.flt[ds.flt]) delete st.flt[ds.flt]; st.shown = PAGE; render(); return; }
    if (ds.fltclear) { st.flt = {}; st.shown = PAGE; render(); return; }
    if (ds.tab) { st.tab = ds.tab; st.shown = PAGE; render(); }
    else if (ds.cat) { st.cat = ds.cat; st.shown = PAGE; render(); }
    else if (ds.circle) {
      st.cat = ds.circle; st.tab = 'top'; st.shown = PAGE; render();
      document.querySelectorAll('#circles .cat2').forEach(function (x) { if (x.getAttribute('data-circle') === ds.circle) x.setAttribute('aria-current', 'true'); else x.removeAttribute('aria-current'); });
      if (ds.circle !== 'all') (document.querySelector('.main-list') || $('tabs')).scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    else if (ds.go) { e.preventDefault(); st.cat = ds.gocat || 'all'; go(ds.go); }
    else if (ds.like) {
      if (liked[ds.like]) delete liked[ds.like]; else { liked[ds.like] = Date.now(); toast('관심 물건에 담았어요.'); }
      store.set('ar_liked', liked); render();
      if (window.ARLikeHook) window.ARLikeHook(ds.like, !!liked[ds.like]);
    } else if (ds.share) {
      share(data.items.filter(function (i) { return i.id === ds.share; })[0]);
    } else if (ds.hot) {
      var w = ds.hot;
      if (w === '반값 아파트') { st.q = ''; st.cat = 'home'; st.tab = 'half'; }
      else if (w === '명품') { st.q = ''; st.cat = 'gL'; st.tab = 'top'; }
      else if (w === '100만원 이하') { st.q = ''; st.cat = 'all'; st.tab = 'cheapodd'; }
      else { st.q = w; st.tab = 'top'; st.cat = 'all'; }
      $('q').value = st.q; st.shown = PAGE; go(st.tab, true);
    } else if (ds.csido) {
      var i = draft.sidos.indexOf(ds.csido);
      if (i === -1) draft.sidos.push(ds.csido); else draft.sidos.splice(i, 1);
      renderCond();
    } else if (ds.cprice) { draft.price = ds.cprice; renderCond(); }
    else if (ds.cpurpose) {
      draft.purpose = ds.cpurpose;
      if (ds.cpurpose === 'small' && draft.price === 'any') draft.price = 'u1';
      renderCond();
    }
    else if (b.id === 'onboardGo') { store.set('ar_onboard_closed', true); $('onboard').hidden = true; if ($('alertFold').tagName) $('alertFold').open = true; $('alert').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    else if (b.id === 'condSave') {
      if (!draft.purpose) return;
      cond = { sidos: draft.sidos.slice(), price: draft.price, purpose: draft.purpose, seen: Date.now() };
      store.set('ar_cond', cond); condEditing = false; renderCond(); toast('맞춤 조건을 저장했어요.'); go('cond');
    } else if (b.id === 'condEdit') { condEditing = true; renderCond(); }
    else if (b.id === 'condShow' || b.id === 'condGo') {
      $('condNotice').hidden = true;
      if (cond) { cond.seen = Date.now(); store.set('ar_cond', cond); }
      go('cond');
    } else if (b.id === 'likedBtn') { go('liked'); }
    else if (b.id === 'siteShare') { shareSite(); }
    else if (b.id === 'more') { autoN = 0; if (homeCap()) { st.open = true; } else st.shown += PAGE; render(); }
    else if (b.id === 'clearQ') { st.q = ''; $('q').value = ''; render(); $('q').focus(); }
  });
  var qTimer;
  $('q').addEventListener('input', function (e) {
    clearTimeout(qTimer);
    qTimer = setTimeout(function () { st.q = e.target.value; st.nogrp = ''; st.shown = PAGE; render(); }, 150);
  });
  $('sido').addEventListener('change', function (e) { st.sido = e.target.value; st.shown = PAGE; render(); });
  $('sort').addEventListener('change', function (e) { st.sort = e.target.value; render(); });

  // ---------- 12-18 검색 자동완성·최근 검색어 ----------
  var acEl = document.getElementById('ac'), qEl = document.getElementById('q'), acIdx = -1;
  function hist() { var h = store.get('ar_qhist', []); return Array.isArray(h) ? h : []; }
  function addHist(q) { q = String(q || '').trim(); if (!q) return; var h = hist().filter(function (x) { return x !== q; }); h.unshift(q); store.set('ar_qhist', h.slice(0, 8)); }
  function acHide() { if (!acEl) return; acEl.hidden = true; acIdx = -1; if (qEl) qEl.setAttribute('aria-expanded', 'false'); }
  var acPool = null;
  function acCands() {
    if (acPool) return acPool;
    var m = {};
    var add = function (w, n) { w = String(w || '').trim(); if (w.length < 2) return; m[w] = (m[w] || 0) + (n || 1); };
    allItems.forEach(function (it) { add(shortName(it)); add(SUB[it.sub] || CAT[it.cat]); if (it.sd) add(shortSido(it.sd)); if (it.sgg) add(it.sgg); });
    acPool = Object.keys(m).map(function (k) { return [k, m[k]]; });
    return acPool;
  }
  function acShow() {
    if (!acEl || !qEl) return;
    var q = qEl.value.trim(), html = '';
    if (!q) {
      var h = hist();
      if (!h.length) { acHide(); return; }
      html = '<div class="ac-h"><b>최근 검색</b><button type="button" class="ac-clr" data-acclr="all">전체 삭제</button></div>' +
        h.map(function (w) { return '<div class="ac-row"><button type="button" class="ac-i" role="option" data-acq="' + esc(w) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></svg>' + esc(w) + '</button><button type="button" class="ac-del" data-acdel="' + esc(w) + '" aria-label="' + esc(w) + ' 지우기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button></div>'; }).join('');
    } else {
      var n = norm(q);
      var list = acCands().filter(function (c) { return norm(c[0]).indexOf(n) !== -1 && norm(c[0]) !== n; })
        .sort(function (a, b) { return (norm(b[0]).indexOf(n) === 0) - (norm(a[0]).indexOf(n) === 0) || b[1] - a[1]; }).slice(0, 7);
      if (!list.length) { acHide(); return; }
      html = list.map(function (c) {
        var w = esc(c[0]), i = c[0].toLowerCase().indexOf(q.toLowerCase());
        if (i >= 0) w = esc(c[0].slice(0, i)) + '<mark>' + esc(c[0].slice(i, i + q.length)) + '</mark>' + esc(c[0].slice(i + q.length));
        return '<div class="ac-row"><button type="button" class="ac-i" role="option" data-acq="' + esc(c[0]) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg><span>' + w + '</span><em>' + c[1].toLocaleString('ko-KR') + '건</em></button></div>';
      }).join('');
    }
    acEl.innerHTML = html; acEl.hidden = false; acIdx = -1; qEl.setAttribute('aria-expanded', 'true');
  }
  function acPick(w) {
    st.q = w; qEl.value = w; st.tab = 'top'; st.cat = 'all'; st.shown = PAGE; st.nogrp = '';
    addHist(w); acHide(); qEl.blur(); render();
    (document.querySelector('.main-list') || $('tabs')).scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  if (qEl && acEl) {
    qEl.addEventListener('focus', acShow);
    qEl.addEventListener('input', acShow);
    qEl.addEventListener('keydown', function (e) {
      var opts = acEl.hidden ? [] : acEl.querySelectorAll('.ac-i');
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (!opts.length) return; e.preventDefault();
        acIdx = (acIdx + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length;
        opts.forEach(function (o, i) { o.classList.toggle('on', i === acIdx); });
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (acIdx >= 0 && opts[acIdx]) { acPick(opts[acIdx].getAttribute('data-acq')); return; }
        st.q = qEl.value; addHist(st.q); acHide(); qEl.blur(); st.shown = PAGE; render();
        (document.querySelector('.main-list') || $('tabs')).scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (e.key === 'Escape') acHide();
    });
    acEl.addEventListener('mousedown', function (e) { e.preventDefault(); });
    acEl.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.acq != null) acPick(b.dataset.acq);
      else if (b.dataset.acdel != null) { store.set('ar_qhist', hist().filter(function (x) { return x !== b.dataset.acdel; })); acShow(); }
      else if (b.dataset.acclr) { store.set('ar_qhist', []); acHide(); }
    });
    document.addEventListener('click', function (e) { if (!e.target.closest('.search')) acHide(); });
  }

  // ---------- 12-18 필터 시트 ----------
  var fsDraft = null;
  function fsEl(id) { return document.getElementById(id); }
  function fsPaint() {
    var f = fsDraft;
    var cnt = {}; (MODE === 'goods' ? allItems : data.items).forEach(function (i) { if (i.sd) { var k = shortSido(i.sd); cnt[k] = (cnt[k] || 0) + 1; } });
    fsEl('fsSido').innerHTML = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; }).map(function (k) {
      return '<button type="button" class="chip" data-sd="' + esc(k) + '" aria-pressed="' + (f.sd.indexOf(k) !== -1) + '">' + esc(sdLabel(k)) + ' <em>' + cnt[k] + '</em></button>';
    }).join('');
    fsEl('fsPmin').value = f.pmin; fsEl('fsPmax').value = f.pmax;
    fsEl('fsPriceTxt').textContent = fsPriceTxt(f);
    var lo = f.pmin * 10, hi = f.pmax * 10; fsEl('fsPmin').parentNode.style.setProperty('--lo', lo + '%'); fsEl('fsPmin').parentNode.style.setProperty('--hi', hi + '%');
    fsEl('fsEnd').querySelectorAll('.chip').forEach(function (b) { b.setAttribute('aria-pressed', +b.dataset.v === f.end); });
    fsEl('fsFails').querySelectorAll('.chip').forEach(function (b) { b.setAttribute('aria-pressed', +b.dataset.v === f.fails); });
    fsEl('fsSafe').checked = !!f.safe;
    var keep = st.fs; st.fs = f; var n = groupDup(filtered()).length; st.fs = keep; groupDup(filtered());
    fsEl('fsApply').textContent = n ? n.toLocaleString('ko-KR') + '건 보기' : '맞는 물건 없음';
    fsEl('fsApply').disabled = false;
  }
  function fsOpen() {
    if (!fsEl('fsSheet')) return;
    fsDraft = JSON.parse(JSON.stringify(st.fs)); fsPaint();
    fsEl('fsSheet').hidden = false; fsEl('fsBack').hidden = false; document.body.classList.add('fs-lock');
    setTimeout(function () { fsEl('fsClose').focus(); }, 30);
  }
  function fsClose() { if (!fsEl('fsSheet')) return; fsEl('fsSheet').hidden = true; fsEl('fsBack').hidden = true; document.body.classList.remove('fs-lock'); }
  if (fsEl('fsSheet')) {
    fsEl('fsOpen').addEventListener('click', fsOpen);
    fsEl('fsClose').addEventListener('click', fsClose);
    fsEl('fsBack').addEventListener('click', fsClose);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !fsEl('fsSheet').hidden) fsClose(); });
    fsEl('fsSheet').addEventListener('click', function (e) {
      var b = e.target.closest('button.chip'); if (!b) return;
      if (b.dataset.sd) { var i = fsDraft.sd.indexOf(b.dataset.sd); if (i === -1) fsDraft.sd.push(b.dataset.sd); else fsDraft.sd.splice(i, 1); }
      else if (b.parentNode.id === 'fsEnd') fsDraft.end = +b.dataset.v;
      else if (b.parentNode.id === 'fsFails') fsDraft.fails = +b.dataset.v;
      fsPaint();
    });
    ['fsPmin', 'fsPmax'].forEach(function (id) {
      fsEl(id).addEventListener('input', function () {
        var a = +fsEl('fsPmin').value, b = +fsEl('fsPmax').value;
        if (a > b) { if (id === 'fsPmin') b = a; else a = b; }
        fsDraft.pmin = a; fsDraft.pmax = b; fsPaint();
      });
    });
    fsEl('fsSafe').addEventListener('change', function () { fsDraft.safe = fsEl('fsSafe').checked ? 1 : 0; fsPaint(); });
    fsEl('fsReset').addEventListener('click', function () { fsDraft = fsDefault(); fsPaint(); });
    fsEl('fsApply').addEventListener('click', function () {
      st.fs = fsDraft; st.shown = PAGE; fsClose(); render();
      (document.querySelector('.main-list') || $('tabs')).scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-fsclear],[data-dup]'); if (!b) return;
    if (b.dataset.fsclear) { st.fs = fsDefault(); st.flt = {}; st.shown = PAGE; render(); }
    else if (b.dataset.dup) { st.q = b.dataset.dup; st.nogrp = b.dataset.dup; if (qEl) qEl.value = st.q; st.tab = 'top'; st.cat = 'all'; st.shown = PAGE; render(); (document.querySelector('.main-list') || $('tabs')).scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  });
  // 검색창 고정 위치: 머리말 + 종류 탭 높이 바로 아래
  function dockTop() {
    var t = document.querySelector('.topbar2'), c = document.getElementById('circles');
    var h = (t ? t.offsetHeight : 0) + (c && c.classList.contains('cat-tabs') ? c.offsetHeight : 0);
    document.documentElement.style.setProperty('--dock-top', h + 'px');
  }
  window.addEventListener('resize', dockTop); setTimeout(dockTop, 0); setTimeout(dockTop, 600); setTimeout(dockTop, 2000);

  // ---------- 홈 화면 추가 (PWA) ----------
  var deferred;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault(); deferred = e;
    if (!installMuted()) $('install').hidden = false;
  });
  // 한 번 닫으면 30일 동안 다시 안 보여요
  function installMuted() { var t = store.get('ar_install_x', 0); return t && Date.now() - t < 30 * 864e5; }
  function installClose() { $('install').hidden = true; store.set('ar_install_x', Date.now()); }
  $('installBtn').addEventListener('click', function () {
    if (deferred) { deferred.prompt(); deferred = null; $('install').hidden = true; }
    else installClose();
  });
  if (document.getElementById('installX')) document.getElementById('installX').addEventListener('click', installClose);
  var ios = /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.navigator.standalone;
  if (ios && !installMuted()) {
    $('installText').textContent = '공유 버튼 → ‘홈 화면에 추가’를 누르면 앱처럼 쓸 수 있어요.';
    $('installBtn').hidden = true;
    $('install').hidden = false;
  }
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () {});

  // ---------- 시작 ----------
  var params = new URLSearchParams(location.search);
  if (params.get('tab')) st.tab = params.get('tab');
  else if (cond) st.tab = 'cond';
  if (params.get('cat')) st.cat = params.get('cat');
  if (params.get('q')) st.q = params.get('q');
  if (params.get('f')) params.get('f').split(',').forEach(function (k) { st.flt[k] = 1; });
  if (params.get('sd')) st.fs.sd = params.get('sd').split('.').filter(Boolean);
  if (params.get('p')) { var pp = params.get('p').split('-').map(Number); if (pp[0] >= 0 && pp[0] <= 10) st.fs.pmin = pp[0]; if (pp[1] >= 0 && pp[1] <= 10) st.fs.pmax = pp[1]; }
  if (params.get('e')) st.fs.end = +params.get('e') || 0;
  if (params.get('fl')) st.fs.fails = +params.get('fl') || 0;
  if (params.get('safe')) st.fs.safe = 1;
  if (st.q && document.getElementById('q')) document.getElementById('q').value = st.q;
  var isGx = function (i) { return i.cat === 'goods' || i.cat === 'car'; };
  function setData(d) {
    d.items = d.items.filter(function (i) { return !(i.en && new Date(i.en).getTime() < Date.now()); });
    allItems = d.items; acPool = null;
    if (!sinceDone) { sinceDone = true; calcSince(d.items); }
    data = Object.assign({}, d, { items: d.items.filter(function (i) { return MODE === 'goods' ? isGx(i) : !isGx(i); }) });
    // 결과: 구경 화면은 동산·차량 결과를 먼저, 없으면 전체
    var gRes = (d.results || []).filter(isGx);
    data.results = MODE === 'goods' ? (gRes.length ? gRes.concat((d.results || []).filter(function (r) { return !isGx(r); })) : (d.results || [])) : (d.results || []).filter(function (r) { return !isGx(r); });
  }
  // ---------- 내 돈으로 살 수 있는 물건 (계산은 afford-calc.js) ----------
  // 한 번 넣으면 사이트 전체가 내 예산 기준으로 바뀌어요: 입구 카드·머리줄 알약·'내 예산' 탭·모든 카드 표시
  var AF = window.AFFORD || null, afP = AF ? AF.load() : null, afCache = {}, afKey = '';
  function afEok(v) { return v >= 1e8 ? (Math.round(v / 1e7) / 10).toLocaleString('ko-KR') + '억' : won(v); }
  function afOf(it, P) {
    P = P || afP; if (!AF || !P || !it) return null;
    if (P !== afP) return AF.calc(it, P);
    var k = JSON.stringify(afP); if (k !== afKey) { afCache = {}; afKey = k; }
    if (!(it.id in afCache)) afCache[it.id] = AF.calc(it, afP);
    return afCache[it.id];
  }
  function afNearLim(P) { return Math.max(3e7, (P || afP).cash * 0.2); }
  function afCashOnly(it, r) { return r && r.ok && (r.kind === 'cash' || it.min + (r.costs || 0) <= afP.cash); }
  // 종류: 부동산(re) · 동산(goods) · 차량(car). '내 예산' 탭은 화면(구경/부동산)과 상관없이 세 종류를 모두 다뤄요
  function afType(it) { return it.cat === 'car' ? 'car' : it.cat === 'goods' ? 'goods' : 're'; }
  var AF_TYPES = [['all', '전체'], ['re', '부동산'], ['goods', '동산'], ['car', '차량']];
  function afPool(type) { type = type === undefined ? (st.aft || 'all') : type; return (allItems.length ? allItems : data.items).filter(function (i) { return i.min && !lowball(i) && !isRight(i) && (type === 'all' || afType(i) === type); }); }
  function afCount(P) { var n = 0; afPool('all').forEach(function (i) { var r = afOf(i, P); if (r && r.ok) n++; }); return n; }
  function afBadge(it) {
    if (!afP) return '';
    var r = afOf(it); if (!r) return '';
    if (r.ok) return '<span class="afb ok">✓ 내 돈으로 가능</span>';
    if (r.short <= afNearLim()) return '<span class="afb near">' + afEok(r.short) + ' 부족</span>';
    return '';
  }
  function afPass(it) {
    var r = afOf(it); if (!r || lowball(it)) return false;
    var g = st.afg || 'ok';
    if (g === 'near') return !r.ok && r.short <= afNearLim();
    if (g === 'cash') return afCashOnly(it, r);
    if (g === 'loan') return r.ok && !afCashOnly(it, r);
    return r.ok;
  }
  function afRenderEntry() {
    var t = document.getElementById('afEntryT'), sub = document.getElementById('afEntryS'), pill = document.getElementById('afPill');
    if (!AF) { var e = document.getElementById('afEntry'); if (e) e.hidden = true; return; }
    if (!afP) { if (t && !t.closest('.quick-grid')) { t.textContent = '내 돈으로 살 수 있는 물건 찾기'; sub.textContent = '연봉·현금만 넣으면 대출까지 계산해요'; } if (pill) pill.hidden = true; return; }
    var n = afCount();
    if (t) { var qg = t.closest('.quick-grid'); t.textContent = qg ? '내 예산 물건 ' + n.toLocaleString('ko-KR') + '건' : '내 예산으로 살 수 있는 물건 ' + n.toLocaleString('ko-KR') + '건'; sub.textContent = qg ? '현금 ' + afEok(afP.cash) + ' 기준' : '현금 ' + afEok(afP.cash) + (afP.income ? ' · 연봉 ' + afEok(afP.income) : '') + ' 기준 · 눌러서 보기'; }
    if (pill) { pill.hidden = false; pill.textContent = '예산 ' + afEok(afP.cash); }
  }
  function afStrip() {
    var el = document.getElementById('afStrip'); if (!el) return;
    if (st.tab !== 'afford' || !afP) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    var saved = st.afg || 'ok', pool = afPool(), cnt = {};
    var aft = st.aft || 'all';
    var groups = aft === 'goods' ? [['ok', '살 수 있는 것'], ['near', '조금 부족']] : [['ok', '살 수 있는 것'], ['cash', '현금만으로'], ['loan', aft === 'car' ? '신용대출 더해서' : '대출 더해서'], ['near', '조금 부족']];
    if (!groups.some(function (g) { return g[0] === saved; })) { saved = 'ok'; st.afg = 'ok'; }
    var tcnt = {};
    AF_TYPES.forEach(function (t) { tcnt[t[0]] = afPool(t[0]).filter(afPass).length; });
    groups.forEach(function (g) { st.afg = g[0]; cnt[g[0]] = pool.filter(afPass).length; }); st.afg = saved;
    var maxes = afP.homes === 'own' ? '<p class="af-sumn">집이 있으면 새 주택 대출이 대부분 막혀 주택은 현금만으로 계산했어요.</p>'
      : '<div class="af-max"><div><span>서울·규제지역</span><b>' + afEok(AF.maxHouse(afP, 'reg')) + '</b></div><div><span>그 밖의 수도권</span><b>' + afEok(AF.maxHouse(afP, 'metro')) + '</b></div><div><span>지방</span><b>' + afEok(AF.maxHouse(afP, 'local')) + '</b></div></div><p class="af-sumn">대출을 더해 계산상 살 수 있는 집값 최대치 (최저가 낙찰 가정, 취득세·등기비 포함)</p>';
    el.innerHTML = '<div class="af-sumh"><span>현금 <b>' + afEok(afP.cash) + '</b>' + (afP.income ? ' · 연봉 <b>' + afEok(afP.income) + '</b>' : '') + ' 기준</span><span class="af-acts"><button type="button" class="link-btn" data-afopen="1">바꾸기</button><button type="button" class="link-btn af-reset" data-afreset="1">지우기</button></span></div>' + maxes +
      '<div class="af-tchips" role="tablist" aria-label="종류">' + AF_TYPES.map(function (t) { return '<button type="button" role="tab" class="af-tchip" data-aft="' + t[0] + '" aria-selected="' + (aft === t[0]) + '"' + (tcnt[t[0]] || aft === t[0] ? '' : ' disabled') + '>' + t[1] + ' <em>' + tcnt[t[0]].toLocaleString('ko-KR') + '</em></button>'; }).join('') + '</div>' +
      '<div class="af-gchips">' + groups.map(function (g) { return '<button type="button" class="chip" data-afg="' + g[0] + '" aria-pressed="' + (saved === g[0]) + '"' + (cnt[g[0]] ? '' : ' disabled') + '>' + g[1] + ' <em>' + cnt[g[0]].toLocaleString('ko-KR') + '</em></button>'; }).join('') + '</div>' +
      '<p class="af-warn">계산 결과는 참고용이에요. 낙찰 잔금 대출은 은행마다 기준이 다르고, 세입자 몫을 빼는 방공제 등으로 한도가 줄 수 있어요. 입찰 전 은행 2~3곳에 꼭 물어보세요. 공매24는 대출을 중개하지 않아요.</p>';
  }
  function afOpen() {
    var sh = document.getElementById('afford'); if (!sh || !AF) return;
    sh.hidden = false; $('afBack').hidden = false; document.body.classList.add('af-lock');
    afPreview();
    setTimeout(function () { var i = $('afCash'); if (i && !i.value) i.focus(); }, 60);
  }
  function afReset() {
    AF.clear(); afP = null; afCache = {}; afKey = '';
    ['afCash', 'afIncome', 'afDebt'].forEach(function (k) { var i = $(k); if (i) i.value = ''; });
    var f = $('afFirst'); if (f) f.checked = false; $('afRate').value = AF.RULES.rate; $('afRateN').value = AF.RULES.rateNonHouse; $('afRateC').value = AF.RULES.rateCredit; if ($('afCarLoan')) $('afCarLoan').checked = false; afPreview();
    afClose(); if (st.tab === 'afford') st.tab = 'top';
    afRenderEntry(); renderHero(); if (typeof renderPick === 'function') renderPick(); render();
    toast('입력한 예산을 지웠어요.');
  }
  function afClose() { var sh = document.getElementById('afford'); if (!sh) return; sh.hidden = true; $('afBack').hidden = true; document.body.classList.remove('af-lock'); }
  var afHomes = 'none', afT = 0;
  function afRead() {
    var cash = (parseFloat($('afCash').value) || 0) * 1e4;
    return { income: (parseFloat($('afIncome').value) || 0) * 1e4, cash: cash, debt: (parseFloat($('afDebt').value) || 0) * 1e4, homes: afHomes, first: afHomes === 'none' && $('afFirst').checked,
      rate: parseFloat($('afRate').value) || AF.RULES.rate, rateN: parseFloat($('afRateN').value) || AF.RULES.rateNonHouse, rateC: parseFloat($('afRateC').value) || AF.RULES.rateCredit, carLoan: !!($('afCarLoan') && $('afCarLoan').checked) };
  }
  function afPreview() {
    clearTimeout(afT);
    afT = setTimeout(function () {
      var P = afRead(), b = $('afGo');
      if (!P.cash) { b.textContent = '살 수 있는 물건 보기'; return; }
      b.textContent = '살 수 있는 물건 ' + afCount(P).toLocaleString('ko-KR') + '건 보기';
    }, 200);
  }
  function initAfford() {
    var f = document.getElementById('afForm');
    if (!f || !AF) { var e = document.getElementById('afEntry'); if (e) e.hidden = true; return; }
    var setHomes = function (h) { afHomes = h; f.querySelectorAll('[data-homes]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.homes === h); b.classList.toggle('on', b.dataset.homes === h); }); $('afFirstWrap').hidden = h !== 'none'; };
    if (afP) { $('afIncome').value = afP.income ? Math.round(afP.income / 1e4) : ''; $('afCash').value = Math.round(afP.cash / 1e4) || ''; $('afDebt').value = afP.debt ? Math.round(afP.debt / 1e4) : ''; $('afFirst').checked = !!afP.first; }
    $('afRate').value = (afP && afP.rate) || AF.RULES.rate;
    $('afRateN').value = (afP && afP.rateN) || AF.RULES.rateNonHouse;
    $('afRateC').value = (afP && afP.rateC) || AF.RULES.rateCredit;
    if ($('afCarLoan')) $('afCarLoan').checked = !!(afP && afP.carLoan);
    $('afRuleNote').textContent = AF.RULES.asOf + ' 기준. 집: 은행 잔금 대출, DSR 40%, 규제지역 LTV 40%(생애최초 70%)·비규제 70%(지방 생애최초 80%), 수도권·규제지역 15억 이하 6억 한도. 상가·토지·오피스텔: LTV 70%, 2금융권 DSR 50%, 금리는 주담대+1%p 가정. 차: 신용대출 5년·연봉 이내. 스트레스 금리 수도권 +' + AF.RULES.stressMetro + '%p·지방 +' + AF.RULES.stressLocal + '%p. 기본 금리는 한국은행 2026년 9월 평균(주담대 4.88%, 신용대출 6.49%)이에요.';
    setHomes((afP && afP.homes) || 'none');
    f.addEventListener('click', function (e) { var b = e.target.closest('[data-homes]'); if (b) { setHomes(b.dataset.homes); afPreview(); } });
    f.addEventListener('input', afPreview);
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var P = afRead();
      if (!P.cash) { toast('쓸 수 있는 현금을 넣어 주세요.'); $('afCash').focus(); return; }
      afP = P; AF.save(afP); afClose();
      st.afg = 'ok'; st.q = ''; st.cat = 'all'; st.flt = {}; if ($('q')) $('q').value = '';
      afRenderEntry(); renderHero(); if (typeof renderPick === 'function') renderPick(); go('afford', true);
    });
    $('afClose').onclick = afClose; $('afBack').onclick = afClose;
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') afClose(); });
    $('afEntry').onclick = function () { if (afP) { st.afg = 'ok'; st.q = ''; if ($('q')) $('q').value = ''; go('afford', true); } else afOpen(); };
    $('afPill').onclick = afOpen;
    document.addEventListener('click', function (e) {
      var tt = e.target.closest('[data-aft]'); if (tt) { st.aft = tt.dataset.aft; st.shown = PAGE; render(); return; }
      var g = e.target.closest('[data-afg]'); if (g) { st.afg = g.dataset.afg; st.shown = PAGE; render(); return; }
      if (e.target.closest('[data-afopen]')) afOpen();
      if (e.target.closest('[data-afreset]')) afReset();
    });
    afRenderEntry();
    if (location.hash === '#afford') afOpen();
  }

  // ---------- 관심 물건: 비교하기 · 마감일 캘린더에 넣기 ----------
  function likedBar(list) {
    var bar = document.getElementById('likedBar');
    if (!bar) { bar = document.createElement('div'); bar.id = 'likedBar'; bar.className = 'liked-bar'; $('list').parentNode.insertBefore(bar, $('list')); }
    if (st.tab !== 'liked' || !list.length) { bar.hidden = true; bar.innerHTML = ''; return; }
    var live = list.filter(function (i) { return i.en && new Date(i.en).getTime() > Date.now(); });
    bar.hidden = false;
    bar.innerHTML = (list.length >= 2 ? '<button type="button" class="btn-primary lb-cmp" data-cmp="1">나란히 비교하기</button>' : '<span class="muted small">하트를 2개 이상 누르면 나란히 비교할 수 있어요.</span>') +
      (live.length && window.GCAL ? '<button type="button" class="btn-outline lb-cal" data-calall="1">마감일 ' + live.length + '건 캘린더에 넣기</button>' : '');
  }
  var cmpSel = [];
  function cmpRows(items) {
    var minOf = function (arr) { var v = arr.filter(function (x) { return x != null; }); return v.length ? Math.min.apply(null, v) : null; };
    var best = { min: minOf(items.map(function (i) { return i.min; })), rate: minOf(items.map(function (i) { return i.rate != null && !lowball(i) ? i.rate : null; })), mkt: minOf(items.map(function (i) { return i.mkt ? i.mkt.ratio : null; })) };
    var hit = function (ok, txt) { return ok ? '<b class="cmp-best">' + txt + '</b>' : txt; };
    var rows = [
      ['', function (i) { return '<a class="cmp-ph" href="' + itemUrl(i) + '">' + cover(i, 'cmp-img') + '</a><a class="cmp-t" href="' + itemUrl(i) + '">' + esc(i.t) + '</a>'; }],
      ['종류·지역', function (i) { return esc(catLabel(i) + (i.sd ? ' · ' + shortSido(i.sd) + (i.sgg && !isGd(i) ? ' ' + i.sgg : '') : '')); }],
      ['최저 입찰가', function (i) { return hit(i.min === best.min && items.length > 1, wonU(i.min)); }],
      ['감정가', function (i) { return i.appr ? wonU(i.appr) : '비공개'; }],
      ['감정가 대비', function (i) { return i.rate == null ? '-' : hit(i.rate === best.rate && items.length > 1, i.rate + '%' + (i.rate === 100 ? ' (그대로)' : '')); }],
      ['유찰', function (i) { return i.fails ? i.fails + '번' : i.rate != null && i.rate < 100 ? '자료 없음' : '첫 회차'; }],
      ['마감', function (i) { var h = hoursLeft(i); return h === Infinity ? '-' : h <= 0 ? '마감됨' : (h < 48 ? '<b class="cmp-warn">' : '') + kdateS(i.en) + ' (' + (h < 24 ? Math.max(1, Math.round(h)) + '시간 남음' : 'D-' + Math.ceil(h / 24)) + ')' + (h < 48 ? '</b>' : ''); }],
      ['주변 시세 대비', function (i) { return i.mkt ? hit(i.mkt.ratio === best.mkt && items.length > 1, i.mkt.ratio + '%') : '-'; }],
      ['위험 신호', function (i) { var n = (i.risk || 0) + (lowball(i) ? 1 : 0); return n ? '<b class="cmp-warn">' + n + '개</b>' : '없음'; }]
    ];
    if (afP && AF) rows.push(['내 예산', function (i) {
      var r = afOf(i); if (!r) return '-';
      return (r.ok ? '<b class="cmp-ok">가능</b>' : '<b class="cmp-warn">' + afEok(r.short) + ' 부족</b>') + '<small>' + (r.loan ? (r.type || '대출') + ' ' + afEok(r.loan) + ' · 월 ' + won(r.monthly) + ' + ' : '') + '현금 ' + afEok(r.need) + '</small>';
    }]);
    rows.push(['', function (i) { return '<a class="cmp-go" href="' + itemUrl(i) + '">자세히 보기 →</a>'; }]);
    return rows;
  }
  function kdateS(d) { var t = new Date(d); return (t.getMonth() + 1) + '.' + t.getDate() + ' ' + String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0'); }
  function cmpOpen() {
    var all = allItems.filter(function (i) { return liked[i.id]; });
    if (all.length < 2) { toast('하트를 2개 이상 눌러 주세요.'); return; }
    cmpSel = cmpSel.filter(function (id) { return all.some(function (i) { return i.id === id; }); });
    if (cmpSel.length < 2) cmpSel = all.slice(0, 3).map(function (i) { return i.id; });
    var sh = document.getElementById('cmpSheet');
    if (!sh) {
      sh = document.createElement('section'); sh.id = 'cmpSheet'; sh.className = 'cmp-sheet'; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true'); sh.setAttribute('aria-label', '관심 물건 비교');
      var bk = document.createElement('div'); bk.id = 'cmpBack'; bk.className = 'af-back';
      document.body.appendChild(bk); document.body.appendChild(sh);
      bk.onclick = cmpClose;
      sh.addEventListener('click', function (e) {
        if (e.target.closest('[data-cmpx]')) { cmpClose(); return; }
        var c = e.target.closest('[data-cmpid]'); if (!c) return;
        var id = c.dataset.cmpid, k = cmpSel.indexOf(id);
        if (k >= 0) { if (cmpSel.length <= 2) { toast('2개 이상은 골라야 비교할 수 있어요.'); return; } cmpSel.splice(k, 1); }
        else { if (cmpSel.length >= 3) cmpSel.shift(); cmpSel.push(id); }
        cmpPaint();
      });
    }
    cmpPaint();
    sh.hidden = false; $('cmpBack').hidden = false; document.body.classList.add('af-lock');
  }
  function cmpPaint() {
    var sh = $('cmpSheet'), all = allItems.filter(function (i) { return liked[i.id]; });
    var items = cmpSel.map(function (id) { return all.filter(function (i) { return i.id === id; })[0]; }).filter(Boolean);
    var rows = cmpRows(items);
    sh.innerHTML = '<div class="af-grab" aria-hidden="true"></div><div class="cmp-head"><h2>나란히 비교</h2><button type="button" class="icon-btn" data-cmpx="1" aria-label="닫기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
      (all.length > 2 ? '<p class="muted small">비교할 물건을 2~3개 골라 주세요.</p><div class="cmp-pick">' + all.map(function (i) { return '<button type="button" class="chip" data-cmpid="' + esc(i.id) + '" aria-pressed="' + (cmpSel.indexOf(i.id) >= 0) + '">' + esc(i.t.length > 16 ? i.t.slice(0, 15) + '…' : i.t) + '</button>'; }).join('') + '</div>' : '') +
      '<div class="cmp-wrap"><table class="cmp-tbl" style="--n:' + items.length + '"><tbody>' + rows.map(function (r) {
        return '<tr>' + (r[0] ? '<th scope="row">' + r[0] + '</th>' : '<th></th>') + items.map(function (i) { return '<td>' + r[1](i) + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>' +
      '<p class="muted small cmp-note">굵은 파란 글씨는 고른 물건 중 가장 유리한 값이에요. 위험 신호와 내 예산 결과는 참고용이니 온비드 공고문을 꼭 확인하세요.</p>';
  }
  function cmpClose() { var sh = $('cmpSheet'); if (sh) sh.hidden = true; var b = $('cmpBack'); if (b) b.hidden = true; document.body.classList.remove('af-lock'); }
  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-cmp]')) { cmpOpen(); return; }
    if (e.target.closest('[data-calall]') && window.GCAL) {
      var evs = allItems.filter(function (i) { return liked[i.id] && i.en && new Date(i.en).getTime() > Date.now(); }).map(function (i) { return window.GCAL.evOf({ id: i.id, t: i.t, en: i.en, minTxt: wonU(i.min) }); }).filter(Boolean);
      if (evs.length) { window.GCAL.download(evs, 'gongmae24-관심물건-마감.ics'); toast('캘린더 파일을 받았어요. 열면 ' + evs.length + '건이 한 번에 들어가요.'); }
    }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') cmpClose(); });

  function loadFail() {
    $('updated').textContent = '물건을 불러오지 못했어요. 잠시 후 다시 열어 주세요.';
    $('list').innerHTML = '<div class="empty">물건을 불러오지 못했어요.<br>인터넷 연결을 확인하고 새로고침해 주세요.</div>';
    // 첫 화면 위쪽에도 바로 보이게: 다시 시도 버튼
    if (!document.getElementById('loadErr')) {
      var box = document.createElement('div');
      box.id = 'loadErr'; box.className = 'load-err'; box.setAttribute('role', 'alert');
      box.innerHTML = '<p><b>물건 목록을 불러오지 못했어요</b><span>인터넷 연결이 잠깐 끊겼을 수 있어요.</span></p><button type="button" class="btn-primary">다시 시도</button>';
      box.querySelector('button').onclick = function () { location.reload(); };
      var top = $('updated') && $('updated').closest('.hero-copy, header, section');
      if (top) top.parentNode.insertBefore(box, top.nextSibling);
      else { var anchor = document.getElementById('pick') || $('list'); anchor.parentNode.insertBefore(box, anchor); }
    }
  }
  // 관심·예측했던 물건이 끝나면 실제 낙찰가를 알려줘요 (data/sold.json: 최근 2주 결과)
  function checkSold() {
    var preds = store.get('ar_pred', {}), seenS = store.get('ar_sold_seen', {});
    var live = {}; allItems.forEach(function (i) { live[i.id] = 1; });
    var ask = Object.keys(liked).concat(Object.keys(preds)).filter(function (k, i, a) { return a.indexOf(k) === i && !live[k] && !seenS[k]; });
    if (!ask.length) return;
    getJson('data/sold.json').then(function (sold) {
      var msgs = [], now = Date.now();
      ask.forEach(function (id) {
        var r = sold[id], p = preds[id];
        if (!r) {
          // 결과가 아직 없는 오래된 관심 물건은 조용히 정리해요 (45일)
          if (liked[id] && now - liked[id] > 45 * 864e5) delete liked[id];
          if (p && now - p.at > 45 * 864e5) delete preds[id];
          return;
        }
        var name = (p && p.t) || r[5] || '관심 물건';
        var who = liked[id] && p ? '관심·예측한' : p ? '예측한' : '관심 등록한';
        var line;
        if (r[6]) line = who + ' ‘' + esc(name) + '’ → <b>유찰</b> (아무도 입찰하지 않았어요). 다음 회차에 더 싸게 다시 나올 수 있어요.';
        else {
          line = who + ' ‘' + esc(name) + '’ → <b>' + wonU(r[0]) + '</b>에 낙찰' + (r[2] ? ' (감정가의 ' + r[2] + '%' + (r[3] ? ', ' + r[3] + '명 경쟁' : '') + ')' : '');
          if (p) { var err = Math.round(Math.abs(p.v - r[0]) / r[0] * 100); line += '<br>내 예측 ' + wonU(p.v) + ' · 오차 ' + err + '%' + (err <= 5 ? '<span class="hit">거의 맞혔어요!</span>' : ''); }
        }
        msgs.push([id, line]);
      });
      store.set('ar_liked', liked); store.set('ar_pred', preds);
      if (!msgs.length) return;
      var box = document.createElement('section');
      box.className = 'sold-note'; box.setAttribute('role', 'status');
      box.innerHTML = '<h3>지난번에 본 물건, 이렇게 끝났어요</h3><ul>' + msgs.slice(0, 5).map(function (m) { return '<li>' + m[1] + '</li>'; }).join('') + '</ul><button type="button">확인했어요</button>';
      var anchor = document.getElementById('pick');
      if (anchor) anchor.parentNode.insertBefore(box, anchor); else return;
      box.querySelector('button').addEventListener('click', function () {
        msgs.forEach(function (m) { seenS[m[0]] = now; delete liked[m[0]]; delete preds[m[0]]; });
        store.set('ar_sold_seen', seenS); store.set('ar_liked', liked); store.set('ar_pred', preds); box.remove(); render();
      });
    }).catch(function () { /* 결과 파일이 없으면 넘어가요 */ });
  }
  var getJson = function (u) { return fetch(u, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); };
  // 전체 목록(items.json, 약 1.8MB)은 첫 화면을 다 그린 뒤에 받아요.
  // 예전엔 첫 화면 데이터와 동시에 받아서 휴대폰에서 첫 화면 데이터가 늦게 도착했어요(2026-12-15 점검).
  var fullP = null;
  var getFull = function () { return fullP || (fullP = getJson('data/items.json')); };
  // 사용자가 먼저 화면을 만지면 바로, 아니면 화면이 한가해질 때(늦어도 2.5초 안) 실행해요
  var afterFirstPaint = function (fn) {
    var done = false;
    var evs = ['pointerdown', 'keydown', 'scroll'];
    var go = function () { if (done) return; done = true; evs.forEach(function (ev) { window.removeEventListener(ev, go, true); }); fn(); };
    evs.forEach(function (ev) { window.addEventListener(ev, go, { capture: true, passive: true }); });
    if ('requestIdleCallback' in window) window.requestIdleCallback(go, { timeout: 2500 }); else setTimeout(go, 1200);
  };
  // 구경 화면은 가벼운 첫 화면 데이터로 먼저 그리고, 전체 목록은 받아지는 대로 바꿔요
  var first = MODE === 'goods' ? getJson('data/home.json').catch(function () { return getFull(); }) : getFull();
  first.then(function (d) {
    if (d.stats) homeStats = d.stats;
    setData(d);
    renderStatic(); render(); initAfford();
    if (d.partial) afterFirstPaint(function () { getFull().then(function (fd) {
      var keepPick = shownPickId;
      setData(fd);
      checkSold();
      shownPickId = keepPick;
      render(); renderCircles(); afRenderEntry();
      // 전체 목록이 오면 부동산 진열과 카드도 다시 채워요 (첫 화면 데이터에 없던 물건 반영)
      var closing2 = data.items.filter(function (i) { return hoursLeft(i) <= 48 && hoursLeft(i) > 0; });
      renderShelves(closing2); var rd = document.getElementById('reDeals'); if (rd) rd.hidden = true; renderDeals();
    }).catch(function () { /* 전체 목록을 못 받아도 첫 화면은 그대로 */ }); });
    else {
      checkSold();
    }
  }).catch(loadFail);
})();

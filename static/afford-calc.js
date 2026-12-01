// 공매24 '내 돈으로 살 수 있는 물건' 계산 (첫 화면·부동산·상세 화면 공용)
// 입력값(연봉·현금 등)은 이 창에만 잠시 기억하고(sessionStorage 'ar_afford') 서버로 보내지 않아요.
// 대출 규칙은 아래 RULES 한곳에 모았어요. 정부 발표로 바뀌면 여기만 고치면 돼요. 결과는 '계산상' 참고값이에요.
(function () {
  var RULES = {
    asOf: '2026-12-01',
    rate: 4.9,                 // 기본 주담대 금리(%) — 이용자가 바꿀 수 있어요 (2026년 10월 은행 주담대 평균 약 4.9%)
    years: 30,                 // 원리금 균등 30년 가정
    dsr: 0.40,                 // 은행권 DSR 40%
    stressMetro: 3.0,          // 스트레스 DSR 가산금리: 수도권·규제지역 3.0%p
    stressLocal: 0.75,         // 지방 0.75%p (2026-12-31까지)
    stressLocalAfter: 1.5,     // 유예가 끝난 뒤 가정값
    ltvReg: 0.40, ltvNonReg: 0.70,          // 무주택·처분조건부 1주택
    ltvFirstReg: 0.70, ltvFirstMetro: 0.70, ltvFirstLocal: 0.80,   // 생애최초
    ltvNonHouse: 0.70,         // 상가·토지·오피스텔 등 비주택
    auctionMax: 0.80,          // 경락잔금대출은 보통 낙찰가의 80%가 상한
    caps: [[15e8, 6e8], [25e8, 4e8], [Infinity, 2e8]],   // 수도권·규제지역 주택가격별 주담대 한도
    carTax: 0.07,              // 차량 취득세 등 약 7%
    nonHouseTax: 0.046,        // 비주택 취득세 등 4.6%
    feeRe: 0.005,              // 법무·등기비 약 0.5%
    deposit: 0.10              // 입찰보증금 10% (현금)
  };
  // 규제지역: 서울 전역 + 경기 12곳(2025-10-16) + 구리·용인 기흥·화성 동탄(2026-07-01)
  var REG_GG = /과천|광명|성남시\s*(분당|수정|중원)|수원시\s*(영통|장안|팔달)|안양시\s*동안|용인시\s*(수지|기흥)|의왕|하남|구리|동탄/;
  function isMetro(it) { return /서울|경기|인천/.test(it.sd || ''); }
  function isReg(it) { var sd = it.sd || ''; if (/서울/.test(sd)) return true; if (/경기/.test(sd)) return REG_GG.test((it.sgg || '') + ' ' + (it.emd || '')); return false; }
  function isHouse(it) { return it.cat === 'home' && !/오피스텔/.test((it.use || '') + (it.t || '')); }
  function pmt(P, r, n) { return r ? P * r / (1 - Math.pow(1 + r, -n)) : P / n; }
  function pv(A, r, n) { return r ? A * (1 - Math.pow(1 + r, -n)) / r : A * n; }
  function stressOf(it) {
    if (isMetro(it) || isReg(it)) return RULES.stressMetro;
    return Date.now() < new Date('2027-01-01T00:00:00+09:00').getTime() ? RULES.stressLocal : RULES.stressLocalAfter;
  }
  function houseTax(p) { return p <= 6e8 ? 0.011 : p <= 9e8 ? 0.022 : 0.033; }

  // 한 물건을 최저가로 낙찰받는다고 보고 계산해요
  function calc(it, P, price) {
    price = price || it.min;
    if (!price || !P) return null;
    var cash = P.cash || 0;
    if (it.cat === 'goods' || it.cat === 'car') {
      if (['right', 'stock'].indexOf(it.sub) >= 0) return null;
      var tax = it.cat === 'car' && it.sub !== 'heavy' ? RULES.carTax : 0;
      var need = Math.round(price * (1 + tax));
      return { ok: cash >= need, need: need, loan: 0, short: Math.max(0, need - cash), kind: 'cash' };
    }
    var house = isHouse(it), reg = isReg(it), metro = isMetro(it);
    var rate = (P.rate || RULES.rate) / 100;
    // 1) 담보 기준 한도 (LTV)
    var ltv;
    if (house) {
      if (P.homes === 'own') ltv = 0;
      else if (P.first) ltv = reg ? RULES.ltvFirstReg : metro ? RULES.ltvFirstMetro : RULES.ltvFirstLocal;
      else ltv = reg ? RULES.ltvReg : RULES.ltvNonReg;
    } else ltv = RULES.ltvNonHouse;
    var base = Math.min(price, it.appr || price);
    var byLtv = base * ltv, byAuction = price * RULES.auctionMax;
    // 2) 주택가격별 한도 (수도권·규제지역 주택)
    var byCap = Infinity;
    if (house && (metro || reg)) for (var i = 0; i < RULES.caps.length; i++) if (price <= RULES.caps[i][0]) { byCap = RULES.caps[i][1]; break; }
    // 3) 소득 기준 한도 (DSR, 스트레스 금리 적용)
    var yearly = Math.max(0, (P.income || 0) * RULES.dsr - (P.debt || 0) * 12);
    var byDsr = pv(yearly / 12, (rate + stressOf(it) / 100) / 12, RULES.years * 12);
    var lims = [['담보(LTV)', byLtv], ['낙찰가 80%', byAuction], ['주택가격별 한도', byCap], ['소득(DSR)', byDsr]];
    var loan = Infinity, by = '';
    lims.forEach(function (l) { if (l[1] < loan) { loan = l[1]; by = l[0]; } });
    loan = Math.max(0, Math.floor(loan / 1e5) * 1e5);
    if (ltv === 0) by = '유주택자 주택 대출 제한';
    var taxRate = house ? houseTax(price) : RULES.nonHouseTax;
    var costs = Math.round(price * (taxRate + RULES.feeRe));
    var need = Math.round(price + costs - loan);
    var depositNeed = Math.round(price * RULES.deposit);
    var cashNeed = Math.max(need, depositNeed);
    return {
      ok: cash >= cashNeed, need: cashNeed, loan: loan, by: by, costs: costs, short: Math.max(0, cashNeed - cash),
      monthly: loan ? Math.round(pmt(loan, rate / 12, RULES.years * 12)) : 0, reg: reg, metro: metro, house: house, kind: 'loan'
    };
  }
  // 이 조건으로 살 수 있는 집값 최대치 (지역 유형별 대략값)
  function maxHouse(P, zone) {
    var it = zone === 'reg' ? { cat: 'home', sd: '서울' } : zone === 'metro' ? { cat: 'home', sd: '인천' } : { cat: 'home', sd: '경북' };
    var lo = 0, hi = 60e8;
    for (var k = 0; k < 40; k++) { var mid = (lo + hi) / 2, r = calc(it, P, mid); if (r && r.ok) lo = mid; else hi = mid; }
    return Math.floor(lo / 1e6) * 1e6;
  }
  // 입력값은 이 창(탭)에서만 기억해요: 창을 닫으면 사라져요 (sessionStorage). 예전 버전이 남긴 값은 지워요.
  try { localStorage.removeItem('ar_afford'); } catch (e) { /* 무시 */ }
  function load() { try { var v = sessionStorage.getItem('ar_afford'); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
  function save(P) { try { sessionStorage.setItem('ar_afford', JSON.stringify(P)); } catch (e) { /* 저장 불가 */ } }
  function clear() { try { sessionStorage.removeItem('ar_afford'); } catch (e) { /* 무시 */ } }
  window.AFFORD = { RULES: RULES, calc: calc, maxHouse: maxHouse, load: load, save: save, clear: clear, isReg: isReg };
})();

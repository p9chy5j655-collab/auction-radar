// 알림 조건 (웹 알림·이메일 공통). 저장할 때 걸러내고, 보낼 때 같은 규칙으로 맞춰 봐요.
// { price, purpose, sidos, sggs:['서울|송파구'], types:['apt','land',...], kw:'롤렉스', max:300000000 }
export const TYPES = {
  re: (it) => it.cat === 'home' || it.cat === 'shop' || it.cat === 'land' || it.cat === 'etc',
  apt: (it) => it.cat === 'home' && /아파트/.test(`${it.use || ''} ${it.t || ''}`),
  house: (it) => it.cat === 'home' && !/아파트/.test(`${it.use || ''} ${it.t || ''}`),
  shop: (it) => it.cat === 'shop', land: (it) => it.cat === 'land',
  car: (it) => it.cat === 'car' || it.sub === 'car', gold: (it) => it.sub === 'gold', luxury: (it) => it.sub === 'luxury',
  elec: (it) => it.sub === 'elec', goods: (it) => it.cat === 'goods'
};
export function cleanCond(c) {
  if (!c || typeof c !== 'object') return null;
  const price = ['any', 'u1', 'u3', 'u6', 'o6'].includes(c.price) ? c.price : 'any';
  const purpose = ['live', 'invest', 'small', 'fun'].includes(c.purpose) ? c.purpose : '';
  const sidos = Array.isArray(c.sidos) ? c.sidos.filter((s) => typeof s === 'string' && s.length < 20).slice(0, 20) : [];
  const sggs = Array.isArray(c.sggs) ? c.sggs.filter((s) => typeof s === 'string' && /^[^|]{1,12}\|[^|]{1,15}$/.test(s)).slice(0, 10) : [];
  const types = Array.isArray(c.types) ? c.types.filter((s) => Object.prototype.hasOwnProperty.call(TYPES, s)).slice(0, 9) : [];
  const kw = typeof c.kw === 'string' ? c.kw.replace(/[<>]/g, '').trim().slice(0, 20) : '';
  const max = Number(c.max) > 0 && Number(c.max) < 1e13 ? Math.round(Number(c.max)) : 0;
  // 유찰 횟수 조건: 0(상관없음) / 1(1회 이상) / 2(2회 이상) / 3(3회 이상)
  const fails = [1, 2, 3].includes(Number(c.fails)) ? Number(c.fails) : 0;
  if (!purpose && !sidos.length && price === 'any' && !sggs.length && !types.length && !kw && !max && !fails) return null;
  const out = { price, purpose, sidos };
  if (sggs.length) out.sggs = sggs; if (types.length) out.types = types; if (kw) out.kw = kw; if (max) out.max = max; if (fails) out.fails = fails;
  return out;
}
// '서울특별시' → '서울' (화면과 같은 짧은 이름)
export function shortSd(sd) { // scripts/build.mjs 의 SD_SHORT 와 같은 규칙
  return String(sd || '').replace(/특별자치시|특별자치도|특별시|광역시/g, '')
    .replace(/^충청북도$/, '충북').replace(/^충청남도$/, '충남').replace(/^전라북도$|^전북$/, '전북').replace(/^전라남도$/, '전남')
    .replace(/^경상북도$/, '경북').replace(/^경상남도$/, '경남').replace(/도$/, '');
}
export function extraMatch(it, c) {
  if (c.sggs && c.sggs.length && c.sggs.indexOf(`${shortSd(it.sd)}|${it.sgg || ''}`) === -1) return false;
  if (c.types && c.types.length && !c.types.some((k) => TYPES[k](it))) return false;
  if (c.kw && String(it.t || '').toLowerCase().indexOf(c.kw.toLowerCase()) === -1) return false;
  if (c.max && (it.min == null || it.min > c.max)) return false;
  if (c.fails && !((it.fails || 0) >= c.fails)) return false;
  return true;
}

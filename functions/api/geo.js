// 부동산 주소 → 위경도(카카오 로컬 API) 변환 통로.
// 사이트를 만드는 GitHub Actions가 빌드할 때 이 주소로 물어봐요.
// 카카오 REST 키는 Cloudflare에만 두고, 결과는 KV에 오래 저장해서 같은 주소를 다시 묻지 않아요.
// 다만 KV 무료 한도(하루 쓰기 1,000건)를 지키려고, 한 번에 여러 주소를 물을 때는 KV에 쓰지 않아요.
// (빌드는 좌표를 dist/data/geo.json 좌표표로 사이트에 실어 두고, 다음 빌드가 그 표를 먼저 읽어요)
const MAX_BATCH = 30;
const KV_SMALL = 12;            // 이만큼 이하로 물었을 때만 KV에 남겨요
const TTL = 60 * 60 * 24 * 120; // 120일

async function sha256hex(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' }
  });
}

function clean(q) {
  const s = String(q || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  return /[가-힣]/.test(s) ? s : '';
}

async function kakao(q, key) {
  const url = 'https://dapi.kakao.com/v2/local/search/address.json?size=1&query=' + encodeURIComponent(q);
  const res = await fetch(url, { headers: { Authorization: 'KakaoAK ' + key } });
  if (!res.ok) return null;
  const j = await res.json().catch(() => null);
  const d = j && (j.documents || [])[0];
  if (!d) return null;
  const x = Number(d.x != null ? d.x : d.address && d.address.x);
  const y = Number(d.y != null ? d.y : d.address && d.address.y);
  return x && y ? [y, x] : null;
}

async function lookup(queries, env, opt) {
  // many=true(대량 채우기)면 결과만 돌려주고 KV에는 쓰지 않아요
  const write = !(opt && opt.nokv) && queries.length <= KV_SMALL;
  const out = {};
  const kv = env.PUSH_SUBS;
  const cacheKey = {};
  const missing = [];
  for (const q of queries) {
    if (!q) continue;
    out[q] = null;
    cacheKey[q] = 'geo:' + (await sha256hex(q));
    if (!kv) { missing.push(q); continue; }
    try {
      const hit = await kv.get(cacheKey[q]);
      if (hit === '0') continue;                       // 없다고 확인된 주소
      if (hit) {
        const v = JSON.parse(hit);
        if (Array.isArray(v)) { out[q] = v; continue; }
      }
    } catch { /* 캐시를 못 읽으면 그냥 물어봐요 */ }
    missing.push(q);
  }

  const key = env.KAKAO_REST_KEY || '';
  let calls = 0;
  if (key && missing.length) {
    // 카카오에 한꺼번에 너무 몰리지 않게 6개씩 나눠 물어봐요
    for (let i = 0; i < missing.length; i += 6) {
      const part = missing.slice(i, i + 6);
      const got = await Promise.all(part.map((q) => kakao(q, key).catch(() => null)));
      for (let k = 0; k < part.length; k++) {
        const q = part[k];
        const v = got[k];
        out[q] = v;
        calls++;
        // 찾은 좌표만, 그리고 소량일 때만 KV에 남겨요 (실패는 좌표표에만 기록)
        if (write && kv && v) kv.put(cacheKey[q], JSON.stringify(v), { expirationTtl: TTL }).catch(() => {});
      }
    }
  }
  return { out, calls, missing: missing.length };
}

export async function onRequestPost(context) {
  const { request, env } = context;
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: 'bad_json' }, 400); }
  const list = Array.isArray(body && body.q) ? body.q.slice(0, MAX_BATCH).map(clean).filter(Boolean) : [];
  if (!list.length) return json({ ok: false, error: 'no_query' }, 400);
  if (!env.KAKAO_REST_KEY) return json({ ok: false, error: 'no_key' }, 503);
  const { out, calls } = await lookup(list, env, { nokv: !!(body && body.nokv) });
  return json({ ok: true, r: out, calls });
}

// GET ?q=주소 → 좌표 / GET (q 없음) → 접속 지역(시·도)만 알려 줘요.
// 접속 지역은 Cloudflare가 접속 주소로 대략 판단한 값이고, 저장하지 않아요. 휴대폰 데이터 접속은 실제와 다를 수 있어요.
const SD = {
  '11': '서울특별시', '26': '부산광역시', '27': '대구광역시', '28': '인천광역시', '29': '전남광주통합특별시', '30': '대전광역시', '31': '울산광역시',
  '50': '세종특별자치시', '41': '경기도', '42': '강원특별자치도', '51': '강원특별자치도', '43': '충청북도', '44': '충청남도', '45': '전북특별자치도',
  '52': '전북특별자치도', '46': '전남광주통합특별시', '47': '경상북도', '48': '경상남도', '49': '제주특별자치도'
};
function region(request) {
  const cf = request.cf || {};
  const code = String(cf.regionCode || '').replace(/^KR-/, '');
  const sd = cf.country === 'KR' ? SD[code] || '' : '';
  return new Response(JSON.stringify({ sd }), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store' } });
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const q = clean(new URL(request.url).searchParams.get('q'));
  if (!q) return region(request);
  if (!env.KAKAO_REST_KEY) return json({ ok: false, error: 'no_key' }, 503);
  const { out } = await lookup([q], env);
  return json({ ok: true, latlng: out[q] || null });
}

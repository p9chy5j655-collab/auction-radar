// 웹 푸시 구독 저장소 (Cloudflare KV 바인딩 이름: PUSH_SUBS)
// 브라우저가 만든 구독 정보(endpoint·키)와, 어떤 물건·조건을 알려줄지만 저장해요.
// 그 밖의 개인 정보(이름·전화번호 등)는 받지 않아요.
const PREFIX = 'sub:';
const TTL = 60 * 60 * 24 * 200; // 200일 동안 한 번도 갱신되지 않으면 지워져요
const MAX_LIKED = 200;

async function sha256hex(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' }
  });
}

function cleanCond(c) {
  if (!c || typeof c !== 'object') return null;
  const price = ['any', 'u1', 'u3', 'u6', 'o6'].includes(c.price) ? c.price : 'any';
  const purpose = ['live', 'invest', 'small', 'fun'].includes(c.purpose) ? c.purpose : '';
  const sidos = Array.isArray(c.sidos) ? c.sidos.filter((s) => typeof s === 'string').slice(0, 20) : [];
  if (!purpose && !sidos.length && price === 'any') return null;
  return { price, purpose, sidos };
}

function parseSub(b) {
  const s = b && b.subscription;
  if (!s || typeof s.endpoint !== 'string' || !/^https:\/\//.test(s.endpoint) || s.endpoint.length > 1200) return null;
  if (!s.keys || typeof s.keys.p256dh !== 'string' || typeof s.keys.auth !== 'string') return null;
  return { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh.slice(0, 200), auth: s.keys.auth.slice(0, 60) } };
}

async function readBody(request) {
  try { return await request.json(); } catch { return null; }
}

function recordOf(body, sub, prev) {
  const likedIds = Array.isArray(body.likedIds)
    ? [...new Set(body.likedIds.filter((x) => typeof x === 'string' && x.length < 80))].slice(0, MAX_LIKED)
    : (prev && prev.likedIds) || [];
  const alertCond = 'alertCond' in body ? cleanCond(body.alertCond) : (prev && prev.alertCond) || null;
  return {
    endpoint: sub.endpoint,
    keys: sub.keys,
    likedIds,
    alertCond,
    ua: String(body.ua || (prev && prev.ua) || '').slice(0, 180),
    at: Date.now()
  };
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const kv = env.PUSH_SUBS;
  if (!kv) return json({ ok: false, error: 'no_kv' }, 503);
  const body = await readBody(request);
  const sub = parseSub(body);
  if (!sub) return json({ ok: false, error: 'bad_subscription' }, 400);
  const key = PREFIX + (await sha256hex(sub.endpoint));
  let prev = null;
  try { prev = JSON.parse((await kv.get(key)) || 'null'); } catch { prev = null; }
  // 브라우저가 알림 주소를 바꾼 경우: 예전 주소에 저장된 관심 물건·조건을 이어받고 예전 기록은 지워요
  if (body && typeof body.oldEndpoint === 'string' && /^https:\/\//.test(body.oldEndpoint) && body.oldEndpoint !== sub.endpoint) {
    const oldKey = PREFIX + (await sha256hex(body.oldEndpoint));
    try { const o = JSON.parse((await kv.get(oldKey)) || 'null'); if (o && !prev) prev = o; } catch { /* 무시 */ }
    await kv.delete(oldKey).catch(() => {});
  }
  const rec = recordOf(body, sub, prev);
  if (prev) {
    rec.sent = prev.sent || {}; rec.day = prev.day || null; rec.pending = prev.pending || [];
    // 달라진 것이 없으면 다시 쓰지 않아요. 화면을 열 때마다 하는 '하루 한 번 동기화'가
    // KV 무료 쓰기 한도(하루 1,000건)를 갈아먹지 않게 하려는 것이에요.
    const unchanged = prev.endpoint === rec.endpoint && (prev.ua || '') === rec.ua
      && JSON.stringify(prev.likedIds || []) === JSON.stringify(rec.likedIds)
      && JSON.stringify(prev.alertCond || null) === JSON.stringify(rec.alertCond);
    if (unchanged && prev.at && Date.now() - prev.at < 190 * 86400e3) {
      return json({ ok: true, liked: rec.likedIds.length, cond: !!rec.alertCond, unchanged: true });
    }
  }
  await kv.put(key, JSON.stringify(rec), { expirationTtl: TTL });
  return json({ ok: true, liked: rec.likedIds.length, cond: !!rec.alertCond });
}

export async function onRequestDelete(context) {
  const { request, env } = context;
  const kv = env.PUSH_SUBS;
  if (!kv) return json({ ok: false, error: 'no_kv' }, 503);
  const body = await readBody(request);
  const endpoint = body && (body.endpoint || (body.subscription && body.subscription.endpoint));
  if (typeof endpoint !== 'string' || !/^https:\/\//.test(endpoint)) return json({ ok: false, error: 'bad_endpoint' }, 400);
  await kv.delete(PREFIX + (await sha256hex(endpoint)));
  return json({ ok: true });
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const kv = env.PUSH_SUBS;
  if (!kv) return json({ ok: false, error: 'no_kv' }, 503);
  const endpoint = new URL(request.url).searchParams.get('endpoint') || '';
  if (!/^https:\/\//.test(endpoint)) return json({ ok: false, error: 'bad_endpoint' }, 400);
  const raw = await kv.get(PREFIX + (await sha256hex(endpoint)));
  if (!raw) return json({ ok: true, subscribed: false });
  let rec = null;
  try { rec = JSON.parse(raw); } catch { /* 깨진 값 */ }
  return json({ ok: true, subscribed: !!rec, liked: rec ? (rec.likedIds || []).length : 0, cond: !!(rec && rec.alertCond) });
}

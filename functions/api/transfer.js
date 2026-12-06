// 관심 물건·조건 알림을 다른 기기로 옮기기 (로그인 없음)
// - POST {d:{ar_liked, ar_cond, ar_pred, ar_recent}} → {code}  : 8자리 옮기기 코드 (24시간 뒤 자동 삭제)
// - GET  ?c=코드                                         → {d}     : 다른 기기에서 받아 이 기기 저장소에 합쳐요
// 저장하는 것은 이 기기에 있던 관심 물건 번호·조건·최근 본 물건뿐이에요(이메일·이름 없음).
// KV 쓰기는 코드 1개에 1번뿐이고(지우기는 TTL로 자동), 하루 만들기 수는 Cache API로 세어 KV 쓰기를 늘리지 않아요.
const PREFIX = 'move:';
const TTL = 60 * 60 * 24;
const MAX_BYTES = 24000;
const DAY_MAX = 300; // KV 쓰기 한도(하루 1,000건) 안에서 옮기기에 쓰는 몫
const KEYS = ['ar_liked', 'ar_cond', 'ar_pred', 'ar_recent'];
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}
function newCode() { const a = crypto.getRandomValues(new Uint8Array(8)); return [...a].map((b) => ABC[b % ABC.length]).join(''); }
const okCode = (c) => typeof c === 'string' && /^[A-Z2-9]{8}$/.test(c);

async function dayCount(bump) {
  const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const key = new Request(`https://gongmae24.com/__move-count/${day}`);
  const cache = caches.default;
  const hit = await cache.match(key);
  let n = hit ? Number(await hit.text()) || 0 : 0;
  if (bump) { n++; await cache.put(key, new Response(String(n), { headers: { 'Cache-Control': 'max-age=90000' } })); }
  return n;
}

export async function onRequestPost({ request, env }) {
  const kv = env.PUSH_SUBS;
  if (!kv) return json({ error: 'not_ready' }, 503);
  const raw = await request.text();
  if (raw.length > MAX_BYTES) return json({ error: 'too_big' }, 413);
  let body; try { body = JSON.parse(raw); } catch { return json({ error: 'bad_json' }, 400); }
  const d = {};
  for (const k of KEYS) if (body && body.d && body.d[k] != null && typeof body.d[k] === 'object') d[k] = body.d[k];
  if (!Object.keys(d).length) return json({ error: 'empty' }, 400);
  if (await dayCount(false) >= DAY_MAX) return json({ error: 'busy' }, 429);
  let code = newCode();
  if (await kv.get(PREFIX + code)) code = newCode();
  await kv.put(PREFIX + code, JSON.stringify(d), { expirationTtl: TTL });
  await dayCount(true);
  return json({ code });
}

export async function onRequestGet({ request, env }) {
  const kv = env.PUSH_SUBS;
  if (!kv) return json({ error: 'not_ready' }, 503);
  const c = String(new URL(request.url).searchParams.get('c') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!okCode(c)) return json({ error: 'bad_code' }, 400);
  const v = await kv.get(PREFIX + c);
  if (!v) return json({ error: 'not_found' }, 404);
  return json({ d: JSON.parse(v) });
}

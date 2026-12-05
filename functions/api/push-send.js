import { extraMatch } from './cond.js';
import { sendMail } from './email-alert.js';
// 지난 빌드와 비교해 새로 올라온 물건·값이 내려간 물건을, 구독한 사람에게 웹 푸시로 보내요.
// 호출은 Cloudflare Worker 크론(gongmae24-push-cron)이 10분마다 한 번 해요.
// X-Push-Key 헤더가 PUSH_ADMIN_SECRET과 같아야 실행돼요.
const SITE = 'https://gongmae24.com';
const PRICES = {
  any: { lo: 0, hi: Infinity },
  u1: { lo: 0, hi: 1e8 },
  u3: { lo: 1e8, hi: 3e8 },
  u6: { lo: 3e8, hi: 6e8 },
  o6: { lo: 6e8, hi: Infinity }
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

async function readJson(env, request, file = '/data/changes.json') {
  // 배포된 사이트의 data 파일을 그대로 읽어요 (같은 사이트 안이라 ASSETS로 바로)
  const url = new URL(file, request.url);
  try {
    if (env.ASSETS) {
      const res = await env.ASSETS.fetch(new Request(url.toString(), { headers: { 'Cache-Control': 'no-cache' } }));
      if (res.ok) return await res.json();
    }
  } catch { /* 아래 네트워크 시도 */ }
  const res = await fetch(url.toString(), { headers: { 'Cache-Control': 'no-cache' } });
  if (!res.ok) return null;
  return res.json();
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const key = env.PUSH_ADMIN_SECRET || '';
  if (!key) return json({ ok: false, error: 'no_secret' }, 503);
  if (request.headers.get('X-Push-Key') !== key) return json({ ok: false, error: 'forbidden' }, 403);
  const kv = env.PUSH_SUBS;
  if (!kv) return json({ ok: false, error: 'no_kv' }, 503);
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return json({ ok: false, error: 'no_vapid' }, 503);

  let body = {};
  try { body = (await request.json()) || {}; } catch { body = {}; }
  const changes = await readJson(env, request).catch(() => null);
  if (!changes || !changes.generatedAt) return json({ ok: false, error: 'no_changes' }, 200);
  changes._sold = await readJson(env, request, '/data/sold.json').catch(() => null) || {};

  const last = await kv.get('state:lastBuild');
  if (!body.force && last === changes.generatedAt) {
    return json({ ok: true, skipped: true, generatedAt: changes.generatedAt });
  }

  // 한 번 호출에 보낼 수 있는 요청 수에 한도가 있어서(무료 요금제), 구독자를 40명씩 나눠 처리하고
  // 다 돌 때까지 같은 빌드를 이어서 처리해요 (state:cursor). 다 돌면 그 빌드는 '보냄'으로 표시해요.
  // 주의: 이 KV에는 지도 좌표('geo:') 키가 수백 개 들어 있어요. 통째로 나열하면 앞쪽이 모두 geo:라서
  // 구독자가 목록에 아예 안 나오고(알림이 안 감), 매번 '다음 쪽' 표시를 쓰게 돼요(하루 144번 쓰기).
  // 그래서 구독 키만 따로 나열해요.
  const BATCH = 40;
  const PREFIXES = ['sub:', 'mail:'];
  let cur = null;
  try { cur = JSON.parse((await kv.get('state:cursor')) || 'null'); } catch { cur = null; }
  const hadCursor = !!(cur && cur.gen);
  if (!cur || cur.gen !== changes.generatedAt || body.force) cur = { gen: changes.generatedAt };
  const pages = [];
  if (body.only) {
    pages.push({ prefix: 'sub:', keys: [{ name: 'sub:' + body.only }], list_complete: true, cursor: '' });
  } else {
    for (const p of PREFIXES) {
      const l = await kv.list({ prefix: p, limit: BATCH, cursor: cur[p] || undefined });
      pages.push({ prefix: p, keys: l.keys, list_complete: l.list_complete, cursor: l.cursor });
    }
  }
  const keys = pages.flatMap((pg) => pg.keys);
  const more = pages.some((pg) => !pg.list_complete && pg.cursor);
  const quiet = isQuiet();
  const today = kstDay();
  let sent = 0, failed = 0, removed = 0, matched = 0, queued = 0;
  const errors = [];

  for (const k of keys) {
    const raw = await kv.get(k.name);
    if (!raw) continue;
    let rec;
    try { rec = JSON.parse(raw); } catch { continue; }
    const isMail = k.name.startsWith('mail:');
    if (isMail && !rec.verified) continue; // 확인 메일을 누르기 전에는 보내지 않아요
    rec.sent = rec.sent || {};
    rec.pending = Array.isArray(rec.pending) ? rec.pending : [];
    if (!rec.day || rec.day.d !== today) rec.day = { d: today, n: 0 };
    // 새 알림 + 밤사이 미뤄 둔 알림 (최근 것 우선, 같은 tag는 하나만)
    const fresh = buildMessages(rec, changes);
    let queue = [...fresh, ...rec.pending].filter((m, i, arr) => arr.findIndex((x) => x.payload.tag === m.payload.tag) === i);
    if (!queue.length) continue;
    matched++;
    let gone = false, okAny = false;
    const keep = [];
    for (const m of queue) {
      // 밤 10시~아침 8시, 또는 오늘 3건을 이미 보냈으면 보관했다가 다음에 보내요
      if (quiet || rec.day.n >= 3) { keep.push(m); continue; }
      const r = isMail ? await sendAlertMail(rec, m, env) : await sendPush(rec, m, env);
      if (r.ok) { sent++; okAny = true; rec.day.n++; }
      else if (r.gone) { gone = true; break; }
      else { failed++; keep.push(m); if (errors.length < 5) errors.push(r.status + ' ' + (r.body || '').slice(0, 80)); }
    }
    if (gone) { await kv.delete(k.name); removed++; continue; }
    rec.pending = keep.slice(0, 5);
    queued += rec.pending.length;
    // 오래된 '보냄' 표시는 정리해요 (14일)
    const cutoff = Date.now() - 14 * 86400e3;
    for (const [tag, at] of Object.entries(rec.sent)) if (at < cutoff) delete rec.sent[tag];
    // 내용이 달라졌을 때만 다시 써요 (발송 실패로 대기만 하는 구독자가 매 10분 쓰기를 만들지 않게)
    const after = JSON.stringify(rec);
    if (after !== raw) await kv.put(k.name, after, { expirationTtl: 60 * 60 * 24 * 200 }).catch(() => {});
  }

  if (more && !body.only) {
    // 아직 남은 구독자가 있을 때만 '다음 쪽'을 저장해요 (네트워크 요청 한도 때문에 40명씩)
    const next = { gen: changes.generatedAt };
    for (const pg of pages) if (!pg.list_complete && pg.cursor) next[pg.prefix] = pg.cursor;
    await kv.put('state:cursor', JSON.stringify(next), { expirationTtl: 60 * 60 * 24 });
  } else if (!body.only) {
    if (hadCursor) await kv.delete('state:cursor').catch(() => {});
    if (failed === 0 || sent > 0) await kv.put('state:lastBuild', changes.generatedAt, { expirationTtl: 60 * 60 * 24 * 7 });
  }
  return json({ ok: true, generatedAt: changes.generatedAt, batch: keys.length, more, quiet, matched, sent, queued, failed, removed, errors });
}

async function sendAlertMail(rec, m, env) {
  const p = m.payload || {};
  const unsub = `${SITE}/api/email-alert?unsub=${rec.utok}`;
  const html = `<div style="font-family:sans-serif;font-size:15px;line-height:1.6;color:#15171C;max-width:520px">
<p style="font-size:17px;font-weight:800;margin:0 0 6px">${esc(p.title)}</p><p style="margin:0 0 14px">${esc(p.body)}</p>
<p><a href="${p.url}" style="display:inline-block;background:#1D4ED8;color:#fff;text-decoration:none;padding:11px 18px;border-radius:10px;font-weight:700">물건 보러 가기</a></p>
<p style="color:#6B7280;font-size:12px;margin-top:18px">공매24가 신청하신 관심 물건 알림을 보내드려요. 정보는 참고용이니 입찰 전 온비드 공고문을 꼭 확인하세요.<br><a href="${unsub}" style="color:#6B7280">알림 끊기</a></p></div>`;
  const r = await sendMail(env, rec.email, `[공매24] ${p.title}`, html, `${p.title}\n${p.body}\n${p.url}\n\n알림 끊기: ${unsub}`);
  return r.ok ? { ok: true } : { ok: false, status: r.status, body: r.body };
}
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function kstDay() { return new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); }
function isQuiet() { const h = new Date(Date.now() + 9 * 3600e3).getUTCHours(); return h >= 22 || h < 8; }

// ---------- 어떤 사람에게 무슨 알림을 보낼지 ----------
function won(v) {
  if (v == null) return '가격 미정';
  const man = Math.round(v / 10000);
  if (man >= 10000) {
    const eok = Math.floor(man / 10000), rest = man % 10000;
    return eok + '억' + (rest ? ' ' + rest.toLocaleString('en-US') + '만' : '');
  }
  return man.toLocaleString('en-US') + '만';
}
function short(t) {
  const s = String(t || '').replace(/\s+/g, ' ').trim();
  return s.length > 36 ? s.slice(0, 35) + '…' : s;
}
function shortSido(sd) {
  const s = String(sd || '').replace(/특별자치시|특별자치도|특별시|광역시|도$/g, '');
  return ({ 충청북: '충북', 충청남: '충남', 전라북: '전북', 전라남: '전남', 경상북: '경북', 경상남: '경남' })[s] || s || '기타';
}
function matchesCond(it, c) {
  if (!c) return false;
  const cat = it.cat || '';
  if (c.purpose === 'live' && cat !== 'home') return false;
  if (c.purpose === 'invest' && ['home', 'shop', 'land'].indexOf(cat) === -1) return false;
  if (c.purpose === 'small' && (it.min == null || it.min > 1e8)) return false;
  if (c.purpose === 'fun' && ['luxury', 'gold', 'elec', 'living', 'car', 'heavy'].indexOf(it.sub) === -1) return false;
  if (c.sidos && c.sidos.length && c.sidos.indexOf(shortSido(it.sd)) === -1) return false;
  if (!extraMatch(it, c)) return false;
  const p = PRICES[c.price] || PRICES.any;
  if (it.min == null) return c.price === 'any';
  return it.min >= p.lo && it.min < p.hi;
}

function buildMessages(rec, changes) {
  const msgs = [];
  const liked = {};
  (rec.likedIds || []).forEach((id) => { liked[id] = 1; });

  // 같은 물건이 유찰돼 다음 회차(새 번호)로 내려온 경우도 잡아요 (d.from: 예전 회차 번호들)
  const sent = rec.sent || (rec.sent = {});
  const mark = (tag) => { sent[tag] = Date.now(); };
  const drops = (changes.drops || []).filter((d) => (liked[d.id] || (d.from || []).some((f) => liked[f])) && !sent['drop-' + d.id + '-' + d.min]);
  drops.forEach((d) => mark('drop-' + d.id + '-' + d.min));
  if (drops.length) {
    const d = drops[0];
    const more = drops.length > 1 ? ` 외 ${drops.length - 1}건` : '';
    msgs.push({
      payload: {
        title: d.from && d.from.length ? '관심 물건이 더 싸게 다시 나왔어요' : '값이 내려갔어요',
        body: `${short(d.t)} 최저 ${won(d.prev)} → ${won(d.min)}${more}`,
        url: `${SITE}/item/${encodeURIComponent(d.id)}`,
        tag: 'drop-' + d.id
      }
    });
  }

  // 관심 물건 결과: 낙찰됐으면 얼마에 팔렸는지, 유찰됐으면 다음 회차 안내 (물건마다 한 번, 최근 3일 결과만)
  const since3 = new Date(Date.now() - 3 * 86400e3 + 9 * 3600e3).toISOString().slice(0, 10);
  const res = Object.keys(liked).filter((id) => changes._sold && changes._sold[id] && !sent['res-' + id] && (changes._sold[id][4] || '') >= since3);
  res.forEach((id) => mark('res-' + id));
  if (res.length) {
    const id = res[0], r = changes._sold[id], more = res.length > 1 ? ` 외 ${res.length - 1}건` : '';
    msgs.push({
      payload: r[6]
        ? { title: '관심 물건이 유찰됐어요', body: `${short(r[5])} · 다음 회차에 더 낮은 값으로 다시 나올 수 있어요${more}`, url: `${SITE}/item/${encodeURIComponent(id)}`, tag: 'res-' + id }
        : { title: '관심 물건 낙찰 결과가 나왔어요', body: `${short(r[5])} ${won(r[0])}${r[2] ? ` (감정가의 ${r[2]}%)` : ''}${r[3] ? ` · ${r[3]}명 입찰` : ''}${more}`, url: `${SITE}/item/${encodeURIComponent(id)}`, tag: 'res-' + id }
    });
  }

  // 관심 물건 마감 하루 전 (물건마다 한 번)
  const soon = (changes.soon || []).filter((x) => liked[x.id] && !sent['soon-' + x.id]);
  if (soon.length) {
    const x = soon[0];
    soon.forEach((y) => mark('soon-' + y.id));
    const end = new Date(new Date(x.en).getTime() + 9 * 3600e3);
    msgs.push({
      payload: {
        title: '내일 입찰 마감이에요',
        body: `${short(x.t)} · ${end.getUTCMonth() + 1}/${end.getUTCDate()} ${String(end.getUTCHours()).padStart(2, '0')}:${String(end.getUTCMinutes()).padStart(2, '0')} 마감${soon.length > 1 ? ` 외 ${soon.length - 1}건` : ''}`,
        url: `${SITE}/item/${encodeURIComponent(x.id)}`,
        tag: 'soon-' + x.id
      }
    });
  }

  const c = rec.alertCond;
  if (c) {
    const news = (changes.news || []).filter((n) => !liked[n.id] && !sent['new-' + n.id] && matchesCond(n, c));
    news.forEach((n) => mark('new-' + n.id));
    if (news.length) {
      const n = news[0];
      msgs.push({
        payload: {
          title: `조건에 맞는 새 물건 ${news.length}건`,
          body: `${short(n.t)} 최저 ${won(n.min)}${n.rate ? ` · 감정가의 ${n.rate}%` : ''}${news.length > 1 ? ` 외 ${news.length - 1}건` : ''}`,
          url: `${SITE}/realestate?tab=cond`,
          tag: 'new-' + n.id
        }
      });
    }
  }
  return msgs;
}

// ---------- Web Push (RFC 8291 aes128gcm + VAPID) ----------
const te = new TextEncoder();

function b64uToBytes(s) {
  const t = String(s).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(t + '='.repeat((4 - (t.length % 4)) % 4));
  const b = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
  return b;
}
function bytesToB64u(bytes) {
  let s = '';
  const a = new Uint8Array(bytes);
  for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function concat(...arrs) {
  const out = new Uint8Array(arrs.reduce((n, a) => n + a.length, 0));
  let o = 0;
  for (const a of arrs) { out.set(a, o); o += a.length; }
  return out;
}
async function hmac(keyBytes, data) {
  const k = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}
async function hkdfExpand(prk, info, len) {
  let t = new Uint8Array(0), out = new Uint8Array(0);
  for (let i = 1; out.length < len; i++) {
    t = await hmac(prk, concat(t, info, new Uint8Array([i])));
    out = concat(out, t);
  }
  return out.slice(0, len);
}

async function encryptPayload(text, keys) {
  const uaPub = b64uToBytes(keys.p256dh);
  const auth = b64uToBytes(keys.auth);
  const eph = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const uaKey = await crypto.subtle.importKey('raw', uaPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, eph.privateKey, 256));
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey));

  const prkKey = await hmac(auth, shared);
  const ikm = await hkdfExpand(prkKey, concat(te.encode('WebPush: info\0'), uaPub, asPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = await hkdfExpand(prk, te.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdfExpand(prk, te.encode('Content-Encoding: nonce\0'), 12);

  const plain = concat(te.encode(text), new Uint8Array([2]));
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce, tagLength: 128 }, aes, plain));

  const rs = new Uint8Array([0, 0, 16, 0]); // 레코드 크기 4096
  return concat(salt, rs, new Uint8Array([asPub.length]), asPub, ct);
}

async function vapidAuth(endpoint, env) {
  const pub = b64uToBytes(env.VAPID_PUBLIC_KEY);
  const d = b64uToBytes(env.VAPID_PRIVATE_KEY);
  const jwk = { kty: 'EC', crv: 'P-256', x: bytesToB64u(pub.slice(1, 33)), y: bytesToB64u(pub.slice(33, 65)), d: bytesToB64u(d) };
  const priv = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const head = bytesToB64u(te.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claim = bytesToB64u(te.encode(JSON.stringify({
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: env.VAPID_SUBJECT || 'mailto:woo13105685@gmail.com'
  })));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, priv, te.encode(head + '.' + claim)));
  return { jwt: head + '.' + claim + '.' + bytesToB64u(sig), key: env.VAPID_PUBLIC_KEY };
}

async function sendPush(rec, msg, env) {
  try {
    const body = await encryptPayload(JSON.stringify(msg.payload), rec.keys);
    const auth = await vapidAuth(rec.endpoint, env);
    const res = await fetch(rec.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Encoding': 'aes128gcm',
        'TTL': '86400',
        'Urgency': msg.payload.urgency || 'normal',
        'Authorization': 'vapid t=' + auth.jwt + ', k=' + auth.key
      },
      body
    });
    if (res.status === 404 || res.status === 410) return { ok: false, gone: true, status: res.status };
    if (!res.ok) return { ok: false, status: res.status, body: await res.text().catch(() => '') };
    return { ok: true, status: res.status };
  } catch (e) {
    return { ok: false, status: 0, body: String((e && e.message) || e) };
  }
}
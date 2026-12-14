import { cleanCond } from './cond.js';
// 이메일 알림 (웹 알림을 받을 수 없는 아이폰 사파리·카톡 안 브라우저 등의 대체 수단)
// - POST {email, id}            : 처음이면 확인 메일을 보내고, 확인된 주소면 물건을 알림 목록에 더해요
// - POST {mtok, id, off:true}   : 이 물건 알림 끄기 (mtok: 처음 신청할 때 받은 기기용 열쇠)
// - GET  ?confirm=토큰           : 확인 메일의 링크 → 알림 켜기
// - GET  ?unsub=토큰             : 메일 아래 '알림 끊기' → 주소와 목록을 모두 지워요
// 저장하는 것은 이메일 주소와 알림 받을 물건 번호뿐이에요. (KV: PUSH_SUBS, 키 'mail:'+주소의 해시)
const SITE = 'https://gongmae24.com';
const PREFIX = 'mail:';
const TTL = 60 * 60 * 24 * 200;
const MAX_IDS = 100;

async function sha256hex(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function rand() { const a = crypto.getRandomValues(new Uint8Array(18)); return [...a].map((b) => b.toString(16).padStart(2, '0')).join(''); }
function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}
function page(title, msg) {
  return new Response(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title} | 공매24</title><link rel="stylesheet" href="/style.css"></head><body><div class="app"><section class="card-block nf"><h1>${title}</h1><p class="muted">${msg}</p><div class="nf-links"><a href="/">공매24 첫 화면</a><a href="/realestate">부동산 공매</a></div></section></div></body></html>`,
    { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}
const okEmail = (e) => typeof e === 'string' && e.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
const okId = (id) => typeof id === 'string' && id.length > 3 && id.length < 80 && /^[\w\-.:]+$/.test(id);

// 측정: 새 이메일 알림 신청 수 (feedback.js countEvent와 같은 키 형식, 순환 import를 피하려고 여기 따로 둬요)
async function countEventMail(kv) {
  const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const k = `ev:alert:sub:${day}`;
  try { await kv.put(k, String(parseInt((await kv.get(k)) || '0', 10) + 1), { expirationTtl: 120 * 86400 }); } catch { /* 무시 */ }
}

export async function sendMail(env, to, subject, html, text) {
  if (!env.RESEND_API_KEY) return { ok: false, status: 0, body: 'no_key' };
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: env.MAIL_FROM || '공매24 알림 <alert@gongmae24.com>', to: [to], subject, html, text })
    });
    return { ok: res.ok, status: res.status, body: res.ok ? '' : (await res.text().catch(() => '')).slice(0, 200) };
  } catch (e) { return { ok: false, status: 0, body: String(e && e.message || e) }; }
}

function confirmMail(rec) {
  const link = `${SITE}/api/email-alert?confirm=${rec.ctok}`;
  const html = `<div style="font-family:sans-serif;font-size:15px;line-height:1.6;color:#15171C;max-width:520px">
<p><b>공매24 이메일 알림</b>을 신청하셨나요?</p>
<p>아래 버튼을 누르면 관심 물건의 값이 내려가거나 마감이 다가올 때 이 주소로 알려드려요.</p>
<p><a href="${link}" style="display:inline-block;background:#1D4ED8;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:700">알림 받기 확인</a></p>
<p style="color:#6B7280;font-size:13px">직접 신청하지 않으셨다면 이 메일은 무시하세요. 확인하지 않으면 메일을 보내지 않아요.</p></div>`;
  return { subject: '[공매24] 이메일 알림 확인', html, text: `공매24 이메일 알림을 받으려면 이 링크를 눌러 주세요: ${link}\n직접 신청하지 않으셨다면 무시하세요.` };
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const kv = env.PUSH_SUBS;
  if (!kv) return json({ ok: false, error: 'no_kv' }, 503);
  if (!env.RESEND_API_KEY) return json({ ok: false, error: 'no_mail' }, 503);
  let b = null;
  try { b = await request.json(); } catch { b = null; }
  if (!b) return json({ ok: false, error: 'bad' }, 400);

  // 1) 이미 신청한 기기: mtok으로 물건 더하기/빼기 (클릭 한 번)
  if (typeof b.mtok === 'string' && b.mtok.length > 20) {
    const ref = await kv.get('mtok:' + b.mtok);
    if (!ref) return json({ ok: false, error: 'expired' }, 404);
    const rec = JSON.parse((await kv.get(ref)) || 'null');
    if (!rec) return json({ ok: false, error: 'expired' }, 404);
    if (okId(b.id)) {
      rec.likedIds = (rec.likedIds || []).filter((x) => x !== b.id);
      if (!b.off) rec.likedIds.unshift(b.id);
      rec.likedIds = rec.likedIds.slice(0, MAX_IDS);
    }
    if ('cond' in b) rec.alertCond = cleanCond(b.cond);
    rec.at = Date.now();
    await kv.put(ref, JSON.stringify(rec), { expirationTtl: TTL });
    await kv.put('mtok:' + b.mtok, ref, { expirationTtl: TTL });
    return json({ ok: true, verified: !!rec.verified, count: rec.likedIds.length, cond: !!rec.alertCond });
  }

  // 2) 처음 신청: 이메일 + 물건 → 확인 메일
  const email = String(b.email || '').trim().toLowerCase();
  if (!okEmail(email)) return json({ ok: false, error: 'bad_email' }, 400);
  const key = PREFIX + (await sha256hex(email));
  let rec = null;
  try { rec = JSON.parse((await kv.get(key)) || 'null'); } catch { rec = null; }
  // 같은 주소로 확인 메일을 너무 자주 보내지 않게 (10분에 한 번)
  const now = Date.now();
  const isNew = !rec;
  if (!rec) rec = { type: 'mail', email, likedIds: [], verified: false, ctok: rand(), utok: rand(), created: now };
  if (okId(b.id)) { rec.likedIds = [b.id, ...(rec.likedIds || []).filter((x) => x !== b.id)].slice(0, MAX_IDS); }
  if ('cond' in b) rec.alertCond = cleanCond(b.cond);
  rec.at = now;
  const mtok = rand();
  let mailed = false;
  if (!rec.verified && (!rec.mailedAt || now - rec.mailedAt > 10 * 60e3)) {
    const m = confirmMail(rec);
    const r = await sendMail(env, email, m.subject, m.html, m.text);
    if (!r.ok) return json({ ok: false, error: 'mail_fail', detail: r.status }, 502);
    rec.mailedAt = now; mailed = true;
  }
  await kv.put(key, JSON.stringify(rec), { expirationTtl: TTL });
  await kv.put('mtok:' + mtok, key, { expirationTtl: TTL });
  await kv.put('ctok:' + rec.ctok, key, { expirationTtl: TTL });
  if (isNew) await countEventMail(kv);
  return json({ ok: true, verified: !!rec.verified, mailed, mtok });
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const kv = env.PUSH_SUBS;
  if (!kv) return page('잠시 뒤 다시 시도해 주세요', '알림 저장소를 준비하지 못했어요.');
  const u = new URL(request.url);
  const confirm = u.searchParams.get('confirm'), unsub = u.searchParams.get('unsub'), mtok = u.searchParams.get('mtok');
  if (mtok) { // 기기에서 확인 여부 묻기
    const ref = await kv.get('mtok:' + mtok);
    const rec = ref ? JSON.parse((await kv.get(ref)) || 'null') : null;
    return json({ ok: !!rec, verified: !!(rec && rec.verified), count: rec ? (rec.likedIds || []).length : 0 });
  }
  const tok = confirm || unsub;
  if (!tok || !/^[0-9a-f]{20,64}$/.test(tok)) return page('잘못된 링크예요', '메일에 있는 링크를 그대로 눌러 주세요.');
  // 토큰으로 기록 찾기 (토큰 → 키 색인)
  let key = await kv.get((confirm ? 'ctok:' : 'utok:') + tok);
  if (!key) {
    // 색인이 아직 없으면 목록을 훑어 찾고 색인을 만들어요 (첫 확인 때 한 번)
    let cursor;
    do {
      const l = await kv.list({ prefix: PREFIX, cursor, limit: 1000 });
      for (const k of l.keys) {
        const r = JSON.parse((await kv.get(k.name)) || 'null');
        if (r && (r.ctok === tok || r.utok === tok)) { key = k.name; break; }
      }
      cursor = l.list_complete ? null : l.cursor;
    } while (!key && cursor);
  }
  const rec = key ? JSON.parse((await kv.get(key)) || 'null') : null;
  if (!rec) return page('이미 끝난 링크예요', '알림이 이미 해지됐거나 링크가 만료됐어요.');
  if (unsub) {
    await kv.delete(key);
    await kv.delete('utok:' + rec.utok).catch(() => {});
    await kv.delete('ctok:' + rec.ctok).catch(() => {});
    return page('이메일 알림을 끊었어요', '이 주소로는 더 이상 공매24 알림 메일을 보내지 않아요. 저장했던 이메일 주소와 물건 목록도 지웠어요.');
  }
  rec.verified = true; rec.at = Date.now();
  await kv.put(key, JSON.stringify(rec), { expirationTtl: TTL });
  await kv.put('utok:' + rec.utok, key, { expirationTtl: TTL });
  return page('이메일 알림이 켜졌어요', `관심 물건 ${(rec.likedIds || []).length}건의 값이 내려가거나 다음 회차로 싸게 나오면, 그리고 마감 하루 전에 메일로 알려드려요. 하루 최대 3통, 밤 10시~아침 8시에는 보내지 않아요. 메일 아래 '알림 끊기'로 언제든 그만 받을 수 있어요.`);
}

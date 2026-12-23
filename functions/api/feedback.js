// 방문자 의견·요청 받기
// - POST {kind:'불편해요'|'기능 제안'|'정보 오류'|'기타', text, email?, page}  → 운영자 메일로 바로 보내고 KV에 180일 보관
// - POST {kind:'react', target:'insight'|'afford', vote:'up'|'down', text?, page} → 반응 수를 세고, 아쉬운 점을 적으면 메일로 보내요
// - POST {kind:'open', ev:'share:click'} → 공유 버튼 누른 횟수(누적)
// - POST {kind:'open', ev:'notice:shown'|'notice:open'} → '공고 내용 펼쳐보기'가 보인 횟수(10명 중 1명만 셈)·누른 횟수
// - POST {kind:'ev', ev:'like:add'|'result:view'|'guide:to-list'} → 90일 계획 측정 이벤트(날짜별 숫자만, 2026-12-14)
// - POST {kind:'dwell', t, s, f, i, a} → 체류 시간(초)을 페이지 종류별 하루 합계로만 세요(2026-12-23, 누가 봤는지는 남기지 않음)
//   알림 신청(alert:sub)은 push-subscribe·email-alert 서버에서 직접 세요(버튼 클릭이 아니라 실제 신청 성공만).
// - GET  ?stats=1 → 반응 수(👍/👎)와 펼쳐보기 비율, 최근 14일 측정 이벤트만 공개
// 이름·전화번호는 받지 않아요. 같은 접속(IP 해시)에서 10분에 5번까지만 받아요.
import { sendMail } from './email-alert.js';

const KINDS = ['불편해요', '기능 제안', '정보 오류', '기타'];
const TARGETS = ['insight', 'afford'];
const DWELL_TYPES = ['home', 'item', 'analysis', 'guide', 'list', 'other'];
function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}
async function sha(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].slice(0, 12).map((x) => x.toString(16).padStart(2, '0')).join('');
}
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clip = (s, n) => String(s == null ? '' : s).replace(/\s+$/g, '').slice(0, n);

// 90일 계획 측정 이벤트: 날짜별 숫자 하나만 남겨요(누가 했는지는 남기지 않음). 120일 뒤 자동 삭제.
export const EVENTS = ['alert:sub', 'like:add', 'result:view', 'guide:to-list'];
export async function countEvent(kv, ev) {
  if (!kv || !EVENTS.includes(ev)) return;
  const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); // 한국 날짜
  const k = `ev:${ev}:${day}`;
  try { await kv.put(k, String(parseInt((await kv.get(k)) || '0', 10) + 1), { expirationTtl: 120 * 86400 }); } catch { /* 측정 실패는 무시 */ }
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const kv = env.PUSH_SUBS;
  if (!kv) return json({ ok: false, error: 'no_kv' }, 503);
  let b = null;
  try { b = await request.json(); } catch { b = null; }
  if (!b) return json({ ok: false, error: 'bad' }, 400);
  // 측정 이벤트는 도배 방지 키를 쓰지 않아요(KV 쓰기 절약). 알림 신청은 서버에서만 세요.
  if (b.kind === 'ev') {
    if (!['like:add', 'result:view', 'guide:to-list'].includes(b.ev)) return json({ ok: false, error: 'bad' }, 400);
    const ua = request.headers.get('User-Agent') || '';
    if (/bot|crawl|spider|slurp|Yeti|preview/i.test(ua)) return json({ ok: true, skipped: 'bot' });
    await countEvent(kv, b.ev);
    return json({ ok: true });
  }

  // 체류 시간: 하루 합계 하나(dw:날짜)에 더해요. 봇 이름이 든 접속은 버리고, 아무 반응이 없던 화면은 건수(na)만 세요.
  if (b.kind === 'dwell') {
    const ua = request.headers.get('User-Agent') || '';
    if (/bot|crawl|spider|slurp|Yeti|Daum|preview|Headless|Lighthouse|PhantomJS|Playwright|Puppeteer|Selenium/i.test(ua)) return json({ ok: true, skipped: 'bot' });
    const t = DWELL_TYPES.includes(b.t) ? b.t : 'other';
    const sec = Math.max(0, Math.min(1800, Math.round(Number(b.s) || 0)));
    const f = b.f === 1, a = b.a === 1, i = [1, 2, 3].includes(b.i) ? b.i : 3;
    if (!f && !sec) return json({ ok: true });
    const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    const k = 'dw:' + day;
    let d = null;
    try { d = JSON.parse((await kv.get(k)) || 'null'); } catch { d = null; }
    if (!d) d = { pv: {}, sec: {}, s1: 0, s2: 0, na: 0 };
    if (f && !a) d.na++;
    if (a) {
      if (f) { d.pv[t] = (d.pv[t] || 0) + 1; if (i === 1) d.s1++; if (i === 2) d.s2++; }
      d.sec[t] = (d.sec[t] || 0) + sec;
    }
    try { await kv.put(k, JSON.stringify(d), { expirationTtl: 120 * 86400 }); } catch { /* 측정 실패는 무시 */ }
    return json({ ok: true });
  }

  // 도배 방지: 같은 접속에서 10분에 5번
  const ip = request.headers.get('CF-Connecting-IP') || '';
  const rk = 'fbrate:' + (await sha(ip + (new Date().toISOString().slice(0, 15))));
  const n = parseInt((await kv.get(rk)) || '0', 10);
  if (n >= 5) return json({ ok: false, error: 'too_many' }, 429);
  await kv.put(rk, String(n + 1), { expirationTtl: 900 });

  const page = clip(b.page, 300).replace(/[^\x20-\x7E가-힣]/g, '');
  const ua = clip(request.headers.get('User-Agent'), 200);
  const to = env.FEEDBACK_TO || 'woo13105685@gmail.com';

  if (b.kind === 'open') {
    // 12-12: 'share:click' = 공유 버튼 누른 횟수(누적 숫자 하나만, 누가 눌렀는지는 남기지 않아요)
    const ev = ['notice:shown', 'notice:open', 'share:click'].includes(b.ev) ? b.ev : null;
    if (!ev) return json({ ok: false, error: 'bad' }, 400);
    const ck = 'fbo:' + ev;
    await kv.put(ck, String(parseInt((await kv.get(ck)) || '0', 10) + 1));
    return json({ ok: true });
  }

  if (b.kind === 'react') {
    const target = TARGETS.includes(b.target) ? b.target : null;
    const vote = b.vote === 'up' ? 'up' : b.vote === 'down' ? 'down' : null;
    if (!target || !vote) return json({ ok: false, error: 'bad' }, 400);
    const ck = `fbc:${target}:${vote}`;
    await kv.put(ck, String(parseInt((await kv.get(ck)) || '0', 10) + 1));
    const text = clip(b.text, 1000);
    if (text) {
      const name = target === 'insight' ? '공매24 해설' : '내 돈으로 살 수 있을까';
      await kv.put('fb:' + Date.now() + ':' + (await sha(text)), JSON.stringify({ kind: 'react', target, vote, text, page, ua, at: Date.now() }), { expirationTtl: 60 * 60 * 24 * 180 });
      await sendMail(env, to, `[공매24 의견] ${name}이(가) 아쉬웠어요`,
        `<div style="font-family:sans-serif;font-size:15px;line-height:1.6"><p><b>${esc(name)}</b>에 👎를 누르고 남긴 의견이에요.</p><blockquote style="margin:0;padding:10px 14px;background:#F5F3EF;border-radius:10px;white-space:pre-wrap">${esc(text)}</blockquote><p style="color:#6B7280;font-size:13px">페이지: <a href="https://gongmae24.com${esc(page)}">${esc(page)}</a><br>기기: ${esc(ua)}</p></div>`,
        `${name} 👎 의견\n\n${text}\n\n페이지: https://gongmae24.com${page}\n기기: ${ua}`);
    }
    return json({ ok: true });
  }

  const kind = KINDS.includes(b.kind) ? b.kind : '기타';
  const text = clip(b.text, 3000);
  if (text.length < 2) return json({ ok: false, error: 'empty' }, 400);
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(b.email || '').trim()) ? String(b.email).trim().slice(0, 120) : '';
  await kv.put('fb:' + Date.now() + ':' + (await sha(text)), JSON.stringify({ kind, text, email, page, ua, at: Date.now() }), { expirationTtl: 60 * 60 * 24 * 180 });
  const r = await sendMail(env, to, `[공매24 의견] ${kind}${email ? ' (답장 원함)' : ''}`,
    `<div style="font-family:sans-serif;font-size:15px;line-height:1.6"><p><b>${esc(kind)}</b></p><blockquote style="margin:0;padding:10px 14px;background:#F5F3EF;border-radius:10px;white-space:pre-wrap">${esc(text)}</blockquote>
<p style="color:#6B7280;font-size:13px">답장 받을 이메일: ${email ? `<a href="mailto:${esc(email)}">${esc(email)}</a>` : '없음'}<br>페이지: <a href="https://gongmae24.com${esc(page)}">${esc(page)}</a><br>기기: ${esc(ua)}</p></div>`,
    `[${kind}]\n${text}\n\n답장 받을 이메일: ${email || '없음'}\n페이지: https://gongmae24.com${page}\n기기: ${ua}`);
  return json({ ok: true, mailed: r.ok });
}

export async function onRequestGet(context) {
  const { env } = context;
  const kv = env.PUSH_SUBS;
  if (!kv) return json({ ok: false }, 503);
  const out = {};
  for (const t of TARGETS) out[t] = { up: parseInt((await kv.get(`fbc:${t}:up`)) || '0', 10), down: parseInt((await kv.get(`fbc:${t}:down`)) || '0', 10) };
  // 보인 횟수는 10명 중 1명만 세서(KV 쓰기 한도 절약) ×10으로 추정해요
  const shown = parseInt((await kv.get('fbo:notice:shown')) || '0', 10) * 10;
  const opened = parseInt((await kv.get('fbo:notice:open')) || '0', 10);
  const shares = parseInt((await kv.get('fbo:share:click')) || '0', 10);
  // 최근 14일 측정 이벤트 (날짜별)
  const events = {};
  for (const ev of EVENTS) {
    events[ev] = {};
    for (let i = 0; i < 14; i++) {
      const day = new Date(Date.now() + 9 * 3600e3 - i * 864e5).toISOString().slice(0, 10);
      const v = parseInt((await kv.get(`ev:${ev}:${day}`)) || '0', 10);
      if (v) events[ev][day] = v;
    }
  }
  // 최근 14일 체류 시간 (날짜별 하루 합계)
  const dwell = {};
  for (let i = 0; i < 14; i++) {
    const day = new Date(Date.now() + 9 * 3600e3 - i * 864e5).toISOString().slice(0, 10);
    try { const v = JSON.parse((await kv.get('dw:' + day)) || 'null'); if (v) dwell[day] = v; } catch { /* 없음 */ }
  }
  return json({ ok: true, react: out, shares, events, dwell, noticeOpen: { shownEst: shown, opened, rate: shown ? Math.round((opened / shown) * 1000) / 10 : null } });
}

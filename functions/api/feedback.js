// 방문자 의견·요청 받기
// - POST {kind:'불편해요'|'기능 제안'|'정보 오류'|'기타', text, email?, page}  → 운영자 메일로 바로 보내고 KV에 180일 보관
// - POST {kind:'react', target:'insight'|'afford', vote:'up'|'down', text?, page} → 반응 수를 세고, 아쉬운 점을 적으면 메일로 보내요
// - POST {kind:'open', ev:'share:click'} → 공유 버튼 누른 횟수(누적)
// - POST {kind:'open', ev:'notice:shown'|'notice:open'} → '공고 내용 펼쳐보기'가 보인 횟수(10명 중 1명만 셈)·누른 횟수
// - GET  ?stats=1 → 반응 수(👍/👎)와 펼쳐보기 비율만 공개
// 이름·전화번호는 받지 않아요. 같은 접속(IP 해시)에서 10분에 5번까지만 받아요.
import { sendMail } from './email-alert.js';

const KINDS = ['불편해요', '기능 제안', '정보 오류', '기타'];
const TARGETS = ['insight', 'afford'];
function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}
async function sha(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].slice(0, 12).map((x) => x.toString(16).padStart(2, '0')).join('');
}
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clip = (s, n) => String(s == null ? '' : s).replace(/\s+$/g, '').slice(0, n);

export async function onRequestPost(context) {
  const { request, env } = context;
  const kv = env.PUSH_SUBS;
  if (!kv) return json({ ok: false, error: 'no_kv' }, 503);
  let b = null;
  try { b = await request.json(); } catch { b = null; }
  if (!b) return json({ ok: false, error: 'bad' }, 400);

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
  return json({ ok: true, react: out, shares, noticeOpen: { shownEst: shown, opened, rate: shown ? Math.round((opened / shown) * 1000) / 10 : null } });
}

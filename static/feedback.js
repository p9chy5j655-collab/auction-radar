/* 공매24 의견·요청 보내기 + '도움이 됐나요?' 반응 버튼
 * - 모든 페이지 아래에 '의견·요청 보내기' 버튼 → 작은 창(종류·내용·답장 이메일 선택)
 * - 상세 화면의 '공매24 해설', '내 돈으로 살 수 있을까' 아래에 👍 👎
 * 보고 있던 페이지 주소만 함께 보내고, 이름·전화번호는 받지 않아요.
 */
(function () {
  'use strict';
  var KINDS = [['불편해요', '불편해요'], ['기능 제안', '기능 제안'], ['정보 오류', '정보 오류'], ['기타', '기타']];
  function store(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function setStore(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 무시 */ } }
  function page() { return location.pathname + location.search; }
  function post(body) {
    return fetch('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (j) { j.status = r.status; return j; }); }).catch(function () { return { ok: false }; });
  }
  function toast(msg) {
    var t = document.getElementById('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }

  // ---------- 의견 보내기 창 ----------
  var sheet, back;
  function open(kind, preset) {
    if (!sheet) {
      back = document.createElement('div'); back.className = 'af-back'; back.hidden = true;
      sheet = document.createElement('section'); sheet.className = 'afford af-sheet fb-sheet'; sheet.hidden = true;
      sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-labelledby', 'fbTitle');
      sheet.innerHTML = '<div class="af-grab" aria-hidden="true"></div>' +
        '<div class="af-head"><div><span class="kicker">공매24에 바라는 점</span><h2 id="fbTitle">의견·요청 보내기</h2></div><button type="button" class="icon-btn af-x" data-fbx="1" aria-label="닫기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
        '<form class="fb-form" novalidate>' +
        '<div class="chips fb-kinds" role="radiogroup" aria-label="종류">' + KINDS.map(function (k, i) { return '<button type="button" class="chip" role="radio" data-fbk="' + k[0] + '" aria-checked="' + (i === 0) + '">' + k[1] + '</button>'; }).join('') + '</div>' +
        '<label class="sr-only" for="fbText">내용</label><textarea id="fbText" rows="5" maxlength="3000" placeholder="어떤 점이 불편했는지, 어떤 기능이 있으면 좋을지 편하게 적어 주세요."></textarea>' +
        '<label class="af-f sm"><span>답장 받을 이메일 (선택)</span><span class="input-row sm"><input id="fbEmail" type="email" inputmode="email" autocomplete="email" placeholder="답장이 필요할 때만"></span></label>' +
        '<p class="muted small">지금 보고 있는 페이지 주소가 함께 전달돼요. 이름·전화번호는 받지 않아요.</p>' +
        '<button type="submit" class="btn-primary af-go">보내기</button></form>';
      document.body.appendChild(back); document.body.appendChild(sheet);
      back.onclick = close;
      sheet.addEventListener('click', function (e) {
        if (e.target.closest('[data-fbx]')) { close(); return; }
        var k = e.target.closest('[data-fbk]'); if (k) pick(k.getAttribute('data-fbk'));
      });
      sheet.querySelector('form').addEventListener('submit', function (e) {
        e.preventDefault();
        var ta = sheet.querySelector('#fbText'), em = sheet.querySelector('#fbEmail'), btn = sheet.querySelector('.af-go');
        var text = ta.value.trim();
        if (text.length < 2) { ta.focus(); toast('내용을 조금만 적어 주세요.'); return; }
        var kindSel = sheet.querySelector('[data-fbk][aria-checked="true"]');
        btn.disabled = true; btn.textContent = '보내는 중…';
        post({ kind: kindSel ? kindSel.getAttribute('data-fbk') : '기타', text: text, email: em.value.trim(), page: page() }).then(function (r) {
          btn.disabled = false; btn.textContent = '보내기';
          if (r && r.ok) { ta.value = ''; close(); toast('보내 주셔서 고마워요. 꼼꼼히 읽고 반영할게요.'); }
          else toast(r && r.status === 429 ? '잠시 뒤에 다시 보내 주세요.' : '보내지 못했어요. 잠시 뒤 다시 해 주세요.');
        });
      });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && sheet && !sheet.hidden) close(); });
    }
    pick(kind || '불편해요');
    if (preset) sheet.querySelector('#fbText').value = preset;
    sheet.hidden = false; back.hidden = false; document.body.classList.add('af-lock');
    setTimeout(function () { try { sheet.querySelector('#fbText').focus(); } catch (e) { /* 무시 */ } }, 60);
  }
  function pick(kind) { sheet.querySelectorAll('[data-fbk]').forEach(function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-fbk') === kind)); }); }
  function close() { if (!sheet) return; sheet.hidden = true; back.hidden = true; document.body.classList.remove('af-lock'); }

  // 모든 페이지 아래(출처 표기 바로 위)에 버튼
  function addFooterBtn() {
    if (document.querySelector('.fb-foot')) return;
    var anchor = document.querySelector('.src-note') || document.querySelector('.disclaimer');
    if (!anchor) return;
    var d = document.createElement('div');
    d.className = 'fb-foot';
    d.innerHTML = '<span>의견이나 오류 제보</span><button type="button" class="btn-outline" data-fbopen="1">보내기</button>';
    anchor.parentNode.insertBefore(d, anchor);
  }

  // ---------- 도움이 됐나요? 👍 👎 ----------
  function react(el, target) {
    if (!el || el.querySelector('.fb-react')) return;
    var key = 'ar_react_' + target + '_' + location.pathname;
    var done = store(key, '');
    var box = document.createElement('div');
    box.className = 'fb-react';
    var paint = function () {
      var v = store(key, '');
      box.innerHTML = v ? '<span class="fb-thx">' + (v === 'up' ? '의견 감사합니다' : '의견 감사합니다. 반영할게요.') + '</span>'
        : '<span>도움이 됐나요?</span><button type="button" data-rv="up" aria-label="도움이 됐어요">좋아요</button><button type="button" data-rv="down" aria-label="아쉬워요">아쉬워요</button>';
    };
    paint();
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-rv]'); if (!b) return;
      var vote = b.getAttribute('data-rv');
      setStore(key, vote);
      if (vote === 'up') { post({ kind: 'react', target: target, vote: 'up', page: page() }); paint(); return; }
      box.innerHTML = '<form class="fb-why"><label for="fbw_' + target + '">어떤 점이 아쉬웠나요? (선택)</label><div class="mail-row"><input id="fbw_' + target + '" type="text" maxlength="500" placeholder="예: 계산이 실제와 달라요"><button type="submit" class="btn-primary">보내기</button></div></form>';
      var f = box.querySelector('form'), inp = f.querySelector('input');
      setTimeout(function () { try { inp.focus(); } catch (er) { /* 무시 */ } }, 50);
      var sent = false;
      var send = function () { if (sent) return; sent = true; post({ kind: 'react', target: target, vote: 'down', text: inp.value.trim(), page: page() }); paint(); };
      f.addEventListener('submit', function (ev) { ev.preventDefault(); send(); });
      inp.addEventListener('blur', function () { setTimeout(function () { if (!inp.value.trim()) send(); }, 300); });
    });
    el.appendChild(box);
    if (done) return;
  }

  document.addEventListener('click', function (e) {
    var t = e.target; if (!t || !t.closest) return;
    if (t.closest('[data-fbopen]')) { e.preventDefault(); open(t.closest('[data-fbopen]').getAttribute('data-fbkind') || ''); }
  });

  function boot() {
    addFooterBtn();
    react(document.querySelector('.insight'), 'insight');
    // '내 돈으로 살 수 있을까'는 item.js가 만든 뒤에 붙여요
    var tries = 0;
    // 계산기 아래 반응 버튼은 뺐어요(같은 질문이 두 번 보이지 않게)
    void tries;
  }
  window.ARFeedback = { open: open };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();

/* 체류 시간 재기 (2026-12-23)
 * 쿠키·개인정보 없이, 화면이 실제로 떠 있던 시간만 페이지 종류별 하루 합계로 보내요.
 * 스크롤·터치·클릭·키 입력이 한 번도 없던 화면(자동 접속일 가능성)은 시간에 넣지 않고 건수만 따로 세요.
 * 이 탭에서 몇 번째 페이지인지만 탭 안(sessionStorage)에 잠깐 기억해요(탭을 닫으면 지워져요).
 */
(function () {
  'use strict';
  try {
    var ua = navigator.userAgent || '';
    if (navigator.webdriver || /bot|crawl|spider|slurp|Yeti|Daum|preview|Headless|Lighthouse|PhantomJS|Playwright|Puppeteer|Selenium/i.test(ua)) return;
    var p = location.pathname;
    var type = p === '/' ? 'home' : /^\/item\//.test(p) ? 'item' : /^\/analysis\//.test(p) ? 'analysis' : /^\/guides?\//.test(p) ? 'guide' : /^\/(c|stats|results?|goods)(\/|$)/.test(p) ? 'list' : 'other';
    var idx = 1;
    try { idx = (parseInt(sessionStorage.getItem('ar_pv') || '0', 10) || 0) + 1; sessionStorage.setItem('ar_pv', String(idx)); } catch (e) { /* 무시 */ }
    var acc = 0, since = document.visibilityState === 'visible' ? Date.now() : 0, sentSec = 0, pvSent = false, naSent = false, act = false;
    var mark = function () { act = true; };
    ['scroll', 'pointerdown', 'touchstart', 'keydown', 'mousemove', 'wheel'].forEach(function (ev) { addEventListener(ev, mark, { passive: true, once: true, capture: true }); });
    var send = function (o) {
      var body = JSON.stringify(o);
      if (navigator.sendBeacon) navigator.sendBeacon('/api/feedback', new Blob([body], { type: 'application/json' }));
      else fetch('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body, keepalive: true });
    };
    var flush = function (final) {
      if (since) { acc += Date.now() - since; since = 0; }
      if (act) {
        var delta = Math.min(1800, Math.round(acc / 1000)) - sentSec;
        if (pvSent && delta < 1) return;
        send({ kind: 'dwell', t: type, s: Math.max(0, delta), f: pvSent ? 0 : 1, i: idx > 2 ? 3 : idx, a: 1 });
        pvSent = true; sentSec += Math.max(0, delta);
      } else if (final === true && !naSent && !pvSent) {
        naSent = true; send({ kind: 'dwell', t: type, s: 0, f: 1, i: idx > 2 ? 3 : idx, a: 0 });
      }
    };
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') flush(); else if (!since) since = Date.now();
    });
    addEventListener('pagehide', function () { flush(true); });
    addEventListener('pageshow', function (e) { if (e.persisted && !since && document.visibilityState === 'visible') since = Date.now(); });
  } catch (e) { /* 측정 실패는 무시 */ }
})();

/* 공매24 웹 푸시 (무료, 광고 없음)
 * - 상세 화면: '값이 내려가면 알려줘' (그 물건만)
 * - 맞춤 조건 화면: '조건 맞는 새 물건 알림' (내 조건으로)
 * 구독 정보는 브라우저가 만든 주소와 키만 서버에 저장하고, 이름·전화번호 같은 개인 정보는 보내지 않아요.
 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var cfgP = null;
  function cfg() {
    if (!cfgP) cfgP = fetch('/api/config', { cache: 'no-cache' }).then(function (r) { return r.json(); }).catch(function () { return {}; });
    return cfgP;
  }
  function supported() { return ('serviceWorker' in navigator) && ('PushManager' in window) && ('Notification' in window); }
  function isIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function isAndroid() { return /android/i.test(navigator.userAgent); }
  // 카카오톡·네이버·인스타그램 같은 앱 안의 브라우저는 알림을 못 받아요 → 기본 브라우저로 열기 안내
  function inApp() { var u = navigator.userAgent; return /KAKAOTALK|NAVER\(inapp|NAVER|Instagram|FBAN|FBAV|Line\/|DaumApps|everytimeApp|BAND\/|; wv\)/i.test(u) ? (/KAKAOTALK/i.test(u) ? 'kakao' : 'app') : ''; }
  function openExternal() {
    var url = location.href;
    if (inApp() === 'kakao') { location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(url); return; }
    if (isAndroid()) { location.href = 'intent://' + url.replace(/^https?:\/\//, '') + '#Intent;scheme=https;package=com.android.chrome;end'; return; }
  }
  function standalone() { return !!(window.navigator.standalone) || !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches); }
  function store(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function setStore(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 저장 불가 */ } }

  function b64ToBytes(s) {
    var t = String(s).replace(/-/g, '+').replace(/_/g, '/');
    var bin = atob(t + '='.repeat((4 - (t.length % 4)) % 4));
    var b = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
    return b;
  }
  function bytesToB64(buf) {
    var a = new Uint8Array(buf || new ArrayBuffer(0)), s = '';
    for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function subJson(s) {
    try { if (s.toJSON) return s.toJSON(); } catch (e) { /* 아래에서 직접 만드는 값 사용 */ }
    return {
      endpoint: s.endpoint,
      keys: { p256dh: bytesToB64(s.getKey && s.getKey('p256dh')), auth: bytesToB64(s.getKey && s.getKey('auth')) }
    };
  }
  function watched() {
    var liked = store('ar_liked', {}) || {}, extra = store('ar_alert', {}) || {};
    var ids = Object.keys(liked).concat(Object.keys(extra));
    var out = [];
    for (var i = 0; i < ids.length; i++) if (out.indexOf(ids[i]) === -1) out.push(ids[i]);
    return out.slice(0, 200);
  }
  function condOf() {
    var c = store('ar_cond', null);
    if (!c) return null;
    var o = { price: c.price || 'any', purpose: c.purpose || '', sidos: (c.sidos || []).slice() };
    ['sggs', 'types', 'kw', 'max', 'fails'].forEach(function (k) { if (c[k]) o[k] = c[k]; });
    return o;
  }

  function reg() {
    if (!navigator.serviceWorker) return Promise.reject(new Error('nosw'));
    return navigator.serviceWorker.register('/sw.js').then(function () { return navigator.serviceWorker.ready; });
  }
  function current() {
    if (!supported()) return Promise.resolve(null);
    return navigator.serviceWorker.getRegistration().then(function (r) {
      return r ? r.pushManager.getSubscription() : null;
    }).catch(function () { return null; });
  }
  function save(sub, method) {
    var body = { subscription: subJson(sub), likedIds: watched(), alertCond: condOf(), ua: navigator.userAgent.slice(0, 160) };
    return fetch('/api/push-subscribe', {
      method: method || 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }).then(function (r) { return r.ok; }).catch(function () { return false; });
  }
  function drop(endpoint) {
    return fetch('/api/push-subscribe', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint: endpoint })
    }).then(function (r) { return r.ok; }).catch(function () { return false; });
  }

  function subscribe() {
    if (inApp()) return Promise.resolve({ error: 'inapp' });
    if (isIOS() && !standalone()) return Promise.resolve({ error: 'ios' });
    if (!supported()) return Promise.resolve({ error: isIOS() ? 'iosold' : 'unsupported' });
    return cfg().then(function (c) {
      if (!c || !c.vapidPublicKey) return { error: 'nopush' };
      var perm = Notification.permission;
      if (perm === 'denied') return { error: 'denied' };
      var ask = perm === 'granted' ? Promise.resolve(perm) : new Promise(function (res) {
        try { var pr = Notification.requestPermission(function (v) { res(v); }); if (pr && pr.then) pr.then(res, function () { res('default'); }); } catch (er) { res('default'); }
      });
      return ask.then(function (p) {
        if (p !== 'granted') return { error: 'denied' };
        var r;
        return reg().then(function (rr) {
          r = rr;
          return r.pushManager.getSubscription().then(function (s) {
            return s || r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(c.vapidPublicKey) });
          });
        }).then(function (s) {
          if (!s) return { error: 'fail' };
          return save(s, 'POST').then(function (ok) {
            if (!ok) return { error: 'server' };
            setStore('ar_push_sync', Date.now());
            // 이 기기에서 알림이 실제로 뜨는지 바로 확인할 수 있게 한 번 보여줘요
            try { r.showNotification('공매24 알림이 켜졌어요', { body: '관심 물건 값이 내려가거나 조건에 맞는 새 물건이 나오면 이렇게 알려드려요.', icon: '/icon-192.png', badge: '/icon-192.png', tag: 'welcome' }); } catch (er) { /* 무시 */ }
            return { ok: true };
          });
        });
      });
    }).catch(function () { return { error: 'fail' }; });
  }
  function unsubscribe() {
    return current().then(function (s) {
      if (!s) return { ok: true };
      return drop(s.endpoint).then(function () {
        return s.unsubscribe().catch(function () {}) .then(function () { return { ok: true }; });
      });
    }).catch(function () { return { error: 'fail' }; });
  }
  function sync() {
    return current().then(function (s) { if (!s) return false; return save(s, 'POST'); });
  }

  // ---------- 화면 ----------
  var MSG = {
    ios: '아이폰은 홈 화면에 추가한 공매24 앱에서만 알림을 받을 수 있어요.',
    iosold: '아이폰은 iOS 16.4 이상에서 알림을 받을 수 있어요. 설정 → 일반 → 소프트웨어 업데이트 후 다시 해 주세요.',
    inapp: '카카오톡·네이버 같은 앱 안의 화면에서는 알림을 받을 수 없어요. 크롬·사파리로 열어 주세요.',
    denied: '알림이 막혀 있어요. 주소창 왼쪽 자물쇠(또는 ⋮ → 설정 → 사이트 설정 → 알림)에서 gongmae24.com을 허용해 주세요.',
    unsupported: '이 브라우저는 알림을 지원하지 않아요.',
    nopush: '알림을 준비하지 못했어요. 잠시 뒤 다시 해 주세요.',
    server: '알림을 저장하지 못했어요. 잠시 뒤 다시 해 주세요.',
    fail: '알림을 준비하지 못했어요. 잠시 뒤 다시 해 주세요.'
  };
  function say(el, text, code) {
    if (!el) return;
    el.hidden = !text;
    if (code === 'ios') {
      el.innerHTML = '<b>' + MSG.ios + '</b><ol class="push-steps"><li>사파리 아래쪽 <b>공유 버튼</b>(네모에 위 화살표)을 눌러요</li><li><b>홈 화면에 추가</b>를 눌러요</li><li>홈 화면의 <b>공매24</b> 아이콘으로 열고 이 버튼을 다시 눌러요</li></ol>';
      return;
    }
    if (code === 'inapp') {
      el.innerHTML = '<b>' + MSG.inapp + '</b>' + (inApp() === 'kakao' || isAndroid() ? '<button type="button" class="link-btn push-ext" data-pushext="1">기본 브라우저로 열기 →</button>' : '<span class="push-steps">오른쪽 위 ··· 또는 공유 메뉴에서 <b>Safari로 열기</b>를 눌러 주세요.</span>');
      return;
    }
    el.textContent = text || '';
  }

  function paintToggle() {
    var b = $('pushToggle'), m = $('pushMsg');
    if (!b) return;
    if (!supported()) { b.textContent = '알림 받을 수 없는 브라우저예요'; b.disabled = true; return; }
    if (isIOS() && !standalone()) { b.textContent = '홈 화면에 추가하고 알림 받기'; b.disabled = false; return; }
    current().then(function (s) {
      var on = !!s;
      b.textContent = on ? '알림 끄기' : '새 물건 알림 받기';
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.classList.toggle('on', on);
      if (on) {
        var c = condOf();
        say(m, c ? '지금 조건으로 알려드리고 있어요. 조건을 바꾸면 자동으로 다시 맞춰요.' : '맞춤 조건을 저장하면 그 조건에 맞는 새 물건만 알려드려요.');
      }
    });
  }

  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;

    var tg = t.closest('#pushToggle');
    if (tg) {
      e.preventDefault();
      var m = $('pushMsg');
      if (inApp()) { say(m, MSG.inapp, 'inapp'); return; }
      if (isIOS() && !standalone()) { say(m, MSG.ios, 'ios'); return; }
      say(m, '알림을 준비하고 있어요…');
      current().then(function (s) {
        var wasOn = !!s;
        return (wasOn ? unsubscribe() : subscribe()).then(function (r) { return { r: r, wasOn: wasOn }; });
      }).then(function (x) {
        var r = x.r;
        if (r && r.error) { say(m, MSG[r.error] || MSG.fail, r.error); return; }
        paintToggle();
        checkItemBtn();
        say(m, x.wasOn ? '이 기기의 공매24 알림을 모두 껐어요. 언제든 다시 켤 수 있어요.' : (condOf() ? '알림을 켰어요. 조건에 맞는 새 물건이 나오면 알려드릴게요.' : '알림을 켰어요. 위에서 목적·예산·지역을 골라 조건을 저장해야 새 물건 알림이 와요. 하트 누른 물건은 값이 내려가면 알려드려요.'));
      });
      return;
    }

    var ib = t.closest('#pushItem');
    if (ib) {
      e.preventDefault();
      var id = ib.getAttribute('data-id');
      var msg = $('pushItemMsg');
      var x = store('ar_alert', {}) || {};
      if (x[id]) {
        // 이 물건만 끄기: 다른 물건·새 물건 알림은 그대로 두고 목록에서만 빼요 (웹 알림·이메일 둘 다)
        delete x[id]; setStore('ar_alert', x);
        checkItemBtn(); say(msg, '이 물건 알림을 껐어요.');
        sync(); mailPost({ id: id, off: true });
        return;
      }
      x[id] = Date.now(); setStore('ar_alert', x);
      say(msg, '알림을 준비하고 있어요…');
      var undo = function () { var y = store('ar_alert', {}) || {}; delete y[id]; setStore('ar_alert', y); checkItemBtn(); };
      cfg().then(function (c) {
        var canPush = !inApp() && !(isIOS() && !standalone()) && supported() && Notification.permission !== 'denied' && c && c.vapidPublicKey;
        var viaMail = function (why) {
          if (!(c && c.emailReady)) { undo(); say(msg, MSG[why] || MSG.fail, why); return; }
          mailFlow(id, msg, why, undo);
        };
        if (!canPush) { viaMail(inApp() ? 'inapp' : (isIOS() && !standalone()) ? 'ios' : Notification.permission === 'denied' ? 'denied' : 'unsupported'); return; }
        current().then(function (s) {
          // 이미 알림을 켜 둔 기기면 구독은 그대로 두고 물건 목록만 맞춰요
          if (s) return save(s, 'POST').then(function (ok) { return ok ? { ok: true } : { error: 'server' }; });
          return subscribe();
        }).then(function (r) {
          if (r && r.error) { viaMail(r.error); return; }
          say(msg, '이 물건 값이 내려가거나 다음 회차로 다시 나오면 알려드릴게요.');
          checkItemBtn(); paintToggle();
        });
      });
      return;
    }

    if (t.closest('[data-pushext]')) { e.preventDefault(); openExternal(); return; }
    // 관심(하트)·맞춤 조건을 바꾸면 이미 구독한 사람의 조건도 따라 바뀌게 (상세 화면 하트 #like·#like2 포함)
    if (t.closest('[data-like]') || t.closest('#condSave') || t.closest('#like') || t.closest('#like2')) {
      setTimeout(function () { sync(); }, 400);
      setTimeout(paintToggle, 600);
    }
  }, true);

  // ---------- 이메일 알림 (웹 알림이 안 되는 기기의 대체 수단) ----------
  function mailPost(body) {
    var m = store('ar_mail', null);
    if (!m || !m.mtok) return Promise.resolve(null);
    body.mtok = m.mtok;
    return fetch('/api/email-alert', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { if (r.status === 404) { setStore('ar_mail', null); return null; } return r.json(); }).catch(function () { return null; });
  }
  var WHY = { ios: '아이폰 사파리에서는 웹 알림을 받을 수 없어요.', inapp: '앱 안의 화면에서는 웹 알림을 받을 수 없어요.', denied: '이 브라우저는 알림이 막혀 있어요.', unsupported: '이 브라우저는 웹 알림을 지원하지 않아요.' };
  function mailDone(msg, r, email) {
    if (r && r.verified) say(msg, (email ? email + '로 ' : '메일로 ') + '알려드릴게요. 값이 내려가거나 다음 회차로 다시 나오면, 마감 하루 전에도 보내드려요.');
    else say(msg, '확인 메일을 보냈어요' + (email ? ' (' + email + ')' : '') + '. 메일의 [알림 받기 확인]을 한 번 누르면 시작돼요. 메일이 안 보이면 스팸함을 확인해 주세요.');
    checkItemBtn();
  }
  function mailFlow(id, msg, why, undo) {
    var m = store('ar_mail', null);
    if (m && m.mtok) {
      // 이미 이메일을 등록한 기기: 클릭 한 번으로 끝
      mailPost({ id: id }).then(function (r) { if (r && r.ok) mailDone(msg, r, m.email); else { setStore('ar_mail', null); mailFlow(id, msg, why, undo); } });
      return;
    }
    if (!msg) return;
    undo(); // 이메일을 넣기 전까지는 '켜짐'으로 표시하지 않아요
    msg.hidden = false;
    msg.innerHTML = '<form class="mail-form" novalidate><b>' + (WHY[why] || '') + ' 대신 이메일로 알려드릴게요.</b>' +
      '<div class="mail-row"><input type="email" inputmode="email" autocomplete="email" placeholder="이메일 주소" aria-label="알림 받을 이메일 주소" required><button type="submit" class="btn-primary">메일로 받기</button></div>' +
      '<small>처음 한 번만 확인 메일을 눌러 주세요. 다음 물건부터는 버튼 한 번이에요. 이메일은 알림에만 쓰고, 메일 아래 \'알림 끊기\'로 언제든 지울 수 있어요.</small>' +
      (why === 'inapp' && (inApp() === 'kakao' || isAndroid()) ? '<button type="button" class="link-btn push-ext" data-pushext="1">또는 크롬으로 열어 웹 알림 받기 →</button>' : '') +
      (why === 'ios' ? '<small>홈 화면에 추가한 공매24 앱에서는 웹 알림도 받을 수 있어요 (공유 → 홈 화면에 추가).</small>' : '') + '</form>';
    var f = msg.querySelector('form'), inp = f.querySelector('input');
    setTimeout(function () { try { inp.focus(); } catch (e) { /* 무시 */ } }, 50);
    f.onsubmit = function (ev) {
      ev.preventDefault();
      var email = String(inp.value || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { inp.focus(); inp.setCustomValidity('이메일 주소를 확인해 주세요'); inp.reportValidity(); return; }
      var btn = f.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = '보내는 중…';
      fetch('/api/email-alert', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email, id: id }) })
        .then(function (r) { return r.json(); }).then(function (r) {
          if (!r || !r.ok) { btn.disabled = false; btn.textContent = '메일로 받기'; say(msg, r && r.error === 'bad_email' ? '이메일 주소를 다시 확인해 주세요.' : '메일을 보내지 못했어요. 잠시 뒤 다시 해 주세요.'); undo(); return; }
          setStore('ar_mail', { mtok: r.mtok, email: email });
          var y = store('ar_alert', {}) || {}; y[id] = Date.now(); setStore('ar_alert', y);
          mailDone(msg, r, email);
        }).catch(function () { btn.disabled = false; btn.textContent = '메일로 받기'; say(msg, '메일을 보내지 못했어요. 잠시 뒤 다시 해 주세요.'); undo(); });
    };
  }

  function checkItemBtn() {
    var b = $('pushItem');
    if (!b) return;
    var id = b.getAttribute('data-id');
    var on = !!(store('ar_alert', {}) || {})[id];
    b.textContent = on ? '이 물건 알림 끄기' : '얼마에 팔렸는지·값 내림 알려줘';
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.classList.toggle('on', on);
  }

  window.ARPush = { supported: supported, subscribe: subscribe, unsubscribe: unsubscribe, sync: sync, current: current };

  function boot() {
    paintToggle();
    checkItemBtn();
    // 켜 둔 기기는 하루 한 번 관심 물건·조건을 서버와 다시 맞춰요 (다른 화면에서 바꾼 것, 구독 주소 변경 대비)
    var last = store('ar_push_sync', 0) || 0;
    if (Date.now() - last > 20 * 3600e3) current().then(function (s) { if (s) save(s, 'POST').then(function (ok) { if (ok) setStore('ar_push_sync', Date.now()); }); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();

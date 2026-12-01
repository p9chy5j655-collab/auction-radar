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
  function isIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent); }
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
    return { price: c.price || 'any', purpose: c.purpose || '', sidos: (c.sidos || []).slice() };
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
    if (!supported()) return Promise.resolve({ error: 'unsupported' });
    if (isIOS() && !standalone()) return Promise.resolve({ error: 'ios' });
    return cfg().then(function (c) {
      if (!c || !c.vapidPublicKey) return { error: 'nopush' };
      var perm = Notification.permission;
      if (perm === 'denied') return { error: 'denied' };
      var ask = perm === 'granted' ? Promise.resolve(perm) : new Promise(function (res) {
        try { var pr = Notification.requestPermission(function (v) { res(v); }); if (pr && pr.then) pr.then(res, function () { res('default'); }); } catch (er) { res('default'); }
      });
      return ask.then(function (p) {
        if (p !== 'granted') return { error: 'denied' };
        return reg().then(function (r) {
          return r.pushManager.getSubscription().then(function (s) {
            return s || r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(c.vapidPublicKey) });
          });
        }).then(function (s) {
          if (!s) return { error: 'fail' };
          return save(s, 'POST').then(function (ok) { return ok ? { ok: true } : { error: 'server' }; });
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
    ios: '아이폰·아이패드는 홈 화면에 추가한 뒤에 알림을 받을 수 있어요. 공유 버튼 → 홈 화면에 추가.',
    denied: '알림이 막혀 있어요. 주소창 왼쪽 자물쇠(또는 ⋮ → 설정 → 사이트 설정 → 알림)에서 gongmae24.com을 허용해 주세요.',
    unsupported: '이 브라우저는 알림을 지원하지 않아요.',
    nopush: '알림을 준비하지 못했어요. 잠시 뒤 다시 해 주세요.',
    server: '알림을 저장하지 못했어요. 잠시 뒤 다시 해 주세요.',
    fail: '알림을 준비하지 못했어요. 잠시 뒤 다시 해 주세요.'
  };
  function say(el, text) { if (el) { el.textContent = text || ''; el.hidden = !text; } }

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
      if (isIOS() && !standalone()) { say(m, MSG.ios); return; }
      say(m, '알림을 준비하고 있어요…');
      current().then(function (s) {
        var wasOn = !!s;
        return (wasOn ? unsubscribe() : subscribe()).then(function (r) { return { r: r, wasOn: wasOn }; });
      }).then(function (x) {
        var r = x.r;
        if (r && r.error) { say(m, MSG[r.error] || MSG.fail); return; }
        paintToggle();
        checkItemBtn();
        say(m, x.wasOn ? '이 기기의 공매24 알림을 모두 껐어요. 언제든 다시 켤 수 있어요.' : '알림을 준비했어요. 조건에 맞는 새 물건이 나오면 알려드릴게요.');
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
        // 이 물건만 끄기: 다른 물건·새 물건 알림은 그대로 두고 목록에서만 빼요
        delete x[id]; setStore('ar_alert', x);
        checkItemBtn(); say(msg, '이 물건 알림을 껐어요.');
        sync();
        return;
      }
      if (isIOS() && !standalone()) { say(msg, MSG.ios); return; }
      say(msg, '알림을 준비하고 있어요…');
      x[id] = Date.now(); setStore('ar_alert', x);
      current().then(function (s) {
        // 이미 알림을 켜 둔 기기면 구독은 그대로 두고 물건 목록만 맞춰요
        if (s) return save(s, 'POST').then(function (ok) { return ok ? { ok: true } : { error: 'server' }; });
        return subscribe();
      }).then(function (r) {
        if (r && r.error) { var y = store('ar_alert', {}) || {}; delete y[id]; setStore('ar_alert', y); say(msg, MSG[r.error] || MSG.fail); checkItemBtn(); return; }
        say(msg, '이 물건 값이 내려가거나 다음 회차로 다시 나오면 알려드릴게요.');
        checkItemBtn(); paintToggle();
      });
      return;
    }

    // 관심(하트)·맞춤 조건을 바꾸면 이미 구독한 사람의 조건도 따라 바뀌게
    if (t.closest('[data-like]') || t.closest('#condSave')) {
      setTimeout(function () { sync(); }, 400);
      setTimeout(paintToggle, 600);
    }
  }, true);

  function checkItemBtn() {
    var b = $('pushItem');
    if (!b) return;
    var id = b.getAttribute('data-id');
    var on = !!(store('ar_alert', {}) || {})[id];
    b.textContent = on ? '이 물건 알림 끄기' : '값이 내려가면 알려줘';
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.classList.toggle('on', on);
  }

  window.ARPush = { supported: supported, subscribe: subscribe, unsubscribe: unsubscribe, sync: sync, current: current };

  function boot() {
    paintToggle();
    checkItemBtn();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();

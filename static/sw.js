// 공매24 서비스워커: 화면은 빠르게, 데이터는 항상 최신으로
// 알림(웹 푸시)은 화면을 열지 않아도 여기서 받아요.
const CACHE = 'ar-v5';
const SHELL = ['./', './guide', './icon.svg', './manifest.webmanifest'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // 데이터와 물건 페이지는 네트워크 우선, 실패하면 저장본
  e.respondWith(
    fetch(req, { cache: 'no-cache' }).then((res) => {
      const copy = res.clone();
      if (res.ok) caches.open(CACHE).then((c) => c.put(req, copy));
      return res;
    }).catch(() => caches.match(req).then((r) => r || caches.match('./')))
  );
});

// ---------- 웹 푸시 알림 ----------
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { title: '공매24', body: e.data ? e.data.text() : '' }; }
  const title = d.title || '공매24 알림';
  const url = d.url || '/realestate';
  e.waitUntil(self.registration.showNotification(title, {
    body: d.body || '',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: d.tag || undefined,
    renotify: !!d.tag,
    data: { url },
    vibrate: [80, 40, 80]
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/realestate';
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        try { if (new URL(c.url).origin === location.origin) { c.focus(); if ('navigate' in c) c.navigate(url); return; } } catch (_) { /* 다른 창 */ }
      }
      return self.clients.openWindow(url);
    })
  );
});

// 브라우저가 알림 주소를 바꾸면(만료·재설치 등) 새 주소로 다시 등록하고, 예전 주소의 관심 물건·조건을 이어받아요
self.addEventListener('pushsubscriptionchange', (e) => {
  const old = e.oldSubscription;
  e.waitUntil(
    fetch('/api/config', { cache: 'no-cache' }).then((r) => r.json()).then((c) => {
      if (!c || !c.vapidPublicKey) return null;
      const t = c.vapidPublicKey.replace(/-/g, '+').replace(/_/g, '/');
      const bin = atob(t + '='.repeat((4 - (t.length % 4)) % 4));
      const key = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) key[i] = bin.charCodeAt(i);
      return e.newSubscription || self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    }).then((sub) => {
      if (!sub) return null;
      return fetch('/api/push-subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subscription: sub.toJSON(), oldEndpoint: old && old.endpoint }) });
    }).catch(() => null)
  );
});

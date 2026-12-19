/* 공매24 오래 머물게 하기
 * 1) 첫 화면 위쪽에 '낙찰가 맞히기' 퀴즈 미리보기 (아래에 숨어 있던 퀴즈를 바로 열어요)
 * 2) 첫 화면 '최근 본 물건' 줄 (이 기기에만 저장, 최대 12개)
 * 3) 물건 상세 '다음 물건' 카드: 목록에서 보던 순서대로 다음 물건으로 넘어가요
 */
(function () {
  'use strict';
  var RK = 'ar_recent', TK = 'ar_trail';
  function ls(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 무시 */ } }
  function ss(k, d) { try { var v = sessionStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function ssSet(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 무시 */ } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function won(v) {
    if (!v) return '';
    if (v >= 1e8) { var e = Math.floor(v / 1e8), m = Math.round((v % 1e8) / 1e4); return e + '억' + (m ? ' ' + m.toLocaleString('ko-KR') + '만' : '') + '원'; }
    if (v >= 1e4) return Math.round(v / 1e4).toLocaleString('ko-KR') + '만원';
    return v.toLocaleString('ko-KR') + '원';
  }
  // 12-12: 공유 클릭 수만 세요(누적 숫자 하나, 개인정보·쿠키 없음). 상세·목록·모아보기·리포트 공유 버튼이 함께 써요.
  window.arShareCount = function () {
    try {
      var body = JSON.stringify({ kind: 'open', ev: 'share:click' });
      if (navigator.sendBeacon) navigator.sendBeacon('/api/feedback', new Blob([body], { type: 'application/json' }));
      else fetch('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body, keepalive: true });
    } catch (e) { /* 무시 */ }
  };
  // 2026-12-14 90일 계획 측정: 찜(관심 등록)·가이드→목록 이동을 날짜별 숫자로만 세요(개인정보·쿠키 없음)
  function arEv(ev) {
    try {
      var body = JSON.stringify({ kind: 'ev', ev: ev });
      if (navigator.sendBeacon) navigator.sendBeacon('/api/feedback', new Blob([body], { type: 'application/json' }));
      else fetch('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body, keepalive: true });
    } catch (e) { /* 무시 */ }
  }
  window.arEv = arEv;
  function likedN() { var o = ls('ar_liked', {}) || {}; return Object.keys(o).length; }
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target : null; if (!t) return;
    // 찜: 관심 버튼을 누른 뒤 관심 물건 수가 늘었을 때만
    if (t.closest('#like, #like2, [data-like]')) {
      var before = likedN();
      setTimeout(function () { if (likedN() > before) arEv('like:add'); }, 50);
    }
    // 가이드 → 목록(모아보기·부동산·첫 화면 목록·물건)으로 이동
    var a = t.closest('a[href]');
    if (a && /^\/guides?(\/|$)/.test(location.pathname)) {
      var h = a.getAttribute('href') || '';
      if (/^\/(c\/|realestate|item\/|\?|$)/.test(h)) arEv('guide:to-list');
    }
  }, true);
  // [data-copy] 버튼: 적힌 글(통계 요약+출처)을 그대로 복사
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('[data-copy]') : null; if (!b) return;
    var txt = b.getAttribute('data-copy') + '\n' + location.href.split('#')[0], label = b.textContent;
    var ok = function () { b.textContent = '복사했어요'; setTimeout(function () { b.textContent = label; }, 2000); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(txt).then(ok, function () { window.prompt('아래 글을 길게 눌러 복사하세요', txt); });
    else window.prompt('아래 글을 길게 눌러 복사하세요', txt);
  });
  // [data-share] 버튼: 공유 창(카톡·문자), 안 되면 링크 복사
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('[data-share]') : null; if (!b) return;
    e.preventDefault();
    var c = document.querySelector('link[rel=canonical]');
    var url = (c && c.href) || location.href;
    var t = b.getAttribute('data-share') || document.title.replace(/\s*\|\s*공매24\s*$/, '');
    window.arShareCount();
    if (navigator.share) { navigator.share({ title: t, text: t, url: url }).catch(function () {}); return; }
    var txt = t + '\n' + url, label = b.textContent;
    var ok = function () { b.textContent = '링크를 복사했어요'; setTimeout(function () { b.textContent = label; }, 2000); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(txt).then(ok, function () { window.prompt('아래 주소를 길게 눌러 복사하세요', txt); });
    else window.prompt('아래 주소를 길게 눌러 복사하세요', txt);
  });
  var idOf = function (href) { var m = /\/item\/([^/?#]+?)(?:\.html)?(?:[?#]|$)/.exec(href || ''); return m ? decodeURIComponent(m[1]) : ''; };

  // 목록에서 물건을 누르면, 화면에 보이던 물건 순서를 기억해요 (다음 물건 카드용)
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[href*="/item/"]');
    if (!a || document.getElementById('item-data')) return;
    var ids = [], seen = {};
    document.querySelectorAll('a[href*="/item/"]').forEach(function (x) { var id = idOf(x.getAttribute('href')); if (id && !seen[id]) { seen[id] = 1; ids.push(id); } });
    if (ids.length > 1) ssSet(TK, ids.slice(0, 300));
  }, true);

  // ---------- 물건 상세 ----------
  function itemPage() {
    var el = document.getElementById('item-data'); if (!el) return;
    var it; try { it = JSON.parse(el.textContent); } catch (e) { return; }
    var img = document.querySelector('meta[property="og:image"]');
    var rec = { id: it.id, t: it.t, min: it.min || 0, appr: it.appr || 0, cat: it.cat, img: img && !/og\.png$/.test(img.content) ? img.content.replace(/^https?:\/\/[^/]+/, '') : '', at: Date.now() };
    var list = ls(RK, []).filter(function (x) { return x && x.id !== it.id; });
    list.unshift(rec); lsSet(RK, list.slice(0, 12));

    // 다음 물건: 보던 목록에서 다음 순서 → 없으면 비슷한 물건 첫 번째
    var trail = ss(TK, []), i = trail.indexOf(it.id), nextId = i >= 0 ? trail[i + 1] : '';
    var nextA = null;
    if (!nextId) { nextA = document.querySelector('a.mini[href*="/item/"]'); nextId = nextA ? idOf(nextA.getAttribute('href')) : ''; }
    if (!nextId || nextId === it.id) return;
    if (!nextA) nextA = document.querySelector('a[href*="/item/' + CSS.escape(nextId) + '"]');
    var name = nextA ? (nextA.querySelector('.mini-title, b, strong') || nextA).textContent.trim().slice(0, 40) : '';
    var card = document.createElement('a');
    card.className = 'next-item'; card.href = '/item/' + encodeURIComponent(nextId);
    card.innerHTML = '<span class="ni-k">' + (i >= 0 ? '보던 목록의 다음 물건' : '다음으로 볼 만한 물건') + '</span><b>' + esc(name || '다음 물건 보기') + '</b><span class="ni-go" aria-hidden="true">→</span>';
    var anchor = document.querySelector('.my-afford') || document.getElementById('bldSec') || document.querySelector('.insight');
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(card, anchor.nextSibling);
    // 다음 물건을 미리 받아 둬서 누르면 바로 열려요
    var pf = document.createElement('link'); pf.rel = 'prefetch'; pf.href = card.href; document.head.appendChild(pf);
  }

  // ---------- 첫 화면 ----------
  function recentStrip() {
    var tail = document.getElementById('heroTail'); if (!tail || document.querySelector('.recent')) return;
    var list = ls(RK, []).filter(function (x) { return x && x.id; });
    if (list.length < 1) return;
    var sec = document.createElement('div');
    sec.className = 'recent';
    sec.innerHTML = '<div class="recent-h"><b>최근 본 물건</b><button type="button" class="link-btn" data-rclear="1">지우기</button></div>' +
      '<div class="scroller recent-row">' + list.map(function (x) {
        return '<a class="rc" href="/item/' + encodeURIComponent(x.id) + '">' + (x.img ? '<img src="' + esc(x.img) + '" alt="' + esc(x.t || '') + '" loading="lazy" decoding="async">' : '<span class="rc-ph" aria-hidden="true"><svg viewBox="0 0 24 24" style="width:30px;height:30px;stroke:#9A9A9A"><path d="M3 20h18M5 20V9l7-5 7 5v11"/></svg></span>') +
          '<span class="rc-t">' + esc(x.t) + '</span>' + (x.min ? '<span class="rc-p">' + esc(won(x.min)) + '</span>' : '') + '</a>';
      }).join('') + '</div>';
    var me = tail.querySelector('.map-entry');
    if (me) me.parentNode.insertBefore(sec, me); else tail.appendChild(sec);
    sec.addEventListener('click', function (e) { if (e.target.closest('[data-rclear]')) { lsSet(RK, []); sec.remove(); } });
  }

  function quizTeaser() {
    var qo = document.getElementById('quizOpen'), pick = document.getElementById('pick');
    if (!qo || !pick || document.querySelector('.quiz-teaser')) return;
    fetch('/data/home.json').then(function (r) { return r.json(); }).then(function (d) {
      var r = (d.results || []).filter(function (x) { return x.price && x.appr && x.t; });
      if (r.length < 3) return;
      var x = r[new Date().getDate() % r.length];
      var t = document.createElement('button');
      t.type = 'button'; t.className = 'quiz-teaser';
      t.innerHTML = '<span class="qt-k">오늘의 낙찰가 퀴즈</span><b>' + esc(x.t.replace(/\s*\([^)]*\)/g, '').slice(0, 26)) + ', 얼마에 팔렸을까요?</b>' +
        '<span class="qt-s">감정가 ' + esc(won(x.appr)) + ' · 실제로 끝난 입찰이에요</span><span class="qt-go">맞혀 보기 →</span>';
      t.addEventListener('click', function () { qo.click(); });
      pick.parentNode.insertBefore(t, pick.nextSibling);
    }).catch(function () { /* 퀴즈 미리보기 없이 */ });
  }


  // ---------- 우리 지역 공매 (접속 지역 → 시·도, 바꾸면 이 기기에 기억) ----------
  var SDS = ['서울특별시', '경기도', '인천광역시', '부산광역시', '대구광역시', '대전광역시', '울산광역시', '세종특별자치시', '강원특별자치도', '충청북도', '충청남도', '전북특별자치도', '전남광주통합특별시', '경상북도', '경상남도', '제주특별자치도'];
  var SHORT = { '서울특별시': '서울', '부산광역시': '부산', '대구광역시': '대구', '인천광역시': '인천', '대전광역시': '대전', '울산광역시': '울산', '세종특별자치시': '세종', '강원특별자치도': '강원', '충청북도': '충북', '충청남도': '충남', '전북특별자치도': '전북', '전남광주통합특별시': '전남·광주', '경상북도': '경북', '경상남도': '경남', '제주특별자치도': '제주', '경기도': '경기' };
  var short = function (sd) { return SHORT[sd] || sd || ''; };
  function nearRow() {
    var anchor = document.getElementById('heroTail') || document.getElementById('afEntry');
    if (!anchor || anchor.closest('.quick-grid') || document.querySelector('.near')) return;
    var RE = document.body.getAttribute('data-mode') === 're';
    var saved = ls('ar_region', '');
    var sdP = saved ? Promise.resolve(saved) : fetch('/api/geo').then(function (r) { return r.json(); }).then(function (j) { return j.sd || ''; }).catch(function () { return ''; });
    Promise.all([sdP, fetch('/data/home.json').then(function (r) { return r.json(); })]).then(function (v) {
      var sd = v[0], items = (v[1].items || []).filter(function (x) { return x.sd && x.min && (!RE || /home|shop|land/.test(x.cat)); });
      var sec = document.createElement('section'); sec.className = 'near'; sec.setAttribute('aria-label', '우리 지역 공매');
      var paint = function (sd) {
        var list = items.filter(function (x) { return x.sd === sd; })
          .sort(function (a, b) { return (b.thumb ? 1 : 0) - (a.thumb ? 1 : 0) || String(a.en).localeCompare(String(b.en)); }).slice(0, 12);
        sec.innerHTML = '<div class="recent-h"><b>' + (sd ? esc(short(sd)) + ' 공매' : '우리 지역 공매') + (sd ? ' <span class="near-n">' + list.length + (list.length >= 12 ? '+' : '') + '</span>' : '') + '</b>' +
          '<label class="near-pick"><span class="sr-only">지역 바꾸기</span><select>' + (sd ? '' : '<option value="">지역 고르기</option>') + SDS.map(function (x) { return '<option value="' + x + '"' + (x === sd ? ' selected' : '') + '>' + esc(short(x)) + '</option>'; }).join('') + '</select></label></div>' +
          (sd ? (list.length ? '<div class="scroller recent-row">' + list.map(function (x) {
            var off = x.rate != null && x.rate < 100 ? '<em>' + (100 - x.rate) + '%↓</em>' : '';
            return '<a class="rc" href="/item/' + encodeURIComponent(x.id) + '">' + (x.thumb ? '<img src="' + esc(x.thumb) + '" alt="' + esc(x.t || '') + '" loading="lazy" decoding="async">' : '<span class="rc-ph" aria-hidden="true"><svg viewBox="0 0 24 24" style="width:30px;height:30px;stroke:#9A9A9A;fill:none;stroke-width:1.6"><path d="M3 20h18M5 20V9l7-5 7 5v11"/></svg></span>') +
              '<span class="rc-t">' + esc(x.t) + '</span><span class="rc-p">' + esc(won(x.min)) + ' ' + off + '</span></a>';
          }).join('') + '</div>' : '<p class="muted small near-empty">지금 이 지역에 나온 물건이 없어요.</p>') : '<p class="muted small near-empty">지역을 고르면 그 지역 물건을 먼저 보여 드려요.</p>');
        sec.querySelector('select').addEventListener('change', function (e) { lsSet('ar_region', e.target.value); paint(e.target.value); });
      };
      paint(SDS.indexOf(sd) >= 0 ? sd : '');
      if (anchor.id === 'heroTail') { var me = anchor.querySelector('.map-entry'); if (me) me.parentNode.insertBefore(sec, me); else anchor.appendChild(sec); }
      else anchor.parentNode.insertBefore(sec, anchor.nextSibling);
    }).catch(function () { /* 없이 */ });
  }


  // ---------- 조건 알림 (모아보기·동네 페이지의 '이 조건 새 물건 알림 받기') ----------
  function loadPush() {
    if (window.ARPush) return Promise.resolve(window.ARPush);
    return new Promise(function (res) { var sc = document.createElement('script'); sc.src = '/push.js'; sc.onload = function () { res(window.ARPush || null); }; sc.onerror = function () { res(null); }; document.head.appendChild(sc); });
  }
  function condMail(cond, msg, label) {
    var m = ls('ar_mail', null);
    var post = function (body) { return fetch('/api/email-alert', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function (r) { return r.json(); }).catch(function () { return null; }); };
    if (m && m.mtok) { post({ mtok: m.mtok, cond: cond }).then(function (r) { msg.textContent = r && r.ok ? (m.email || '메일') + '로 ' + label + ' 소식을 보내 드릴게요.' : '저장하지 못했어요. 잠시 뒤 다시 해 주세요.'; }); return; }
    msg.innerHTML = '<form class="mail-form" novalidate><b>이 기기에서는 웹 알림을 받을 수 없어요. 이메일로 받을래요?</b><div class="mail-row"><input type="email" inputmode="email" autocomplete="email" placeholder="이메일 주소" aria-label="알림 받을 이메일" required><button type="submit" class="btn-primary">메일로 받기</button></div><small>확인 메일을 한 번 눌러 주면 시작돼요. 메일 아래 \'알림 끊기\'로 언제든 지울 수 있어요.</small></form>';
    var f = msg.querySelector('form'), inp = f.querySelector('input');
    f.onsubmit = function (ev) {
      ev.preventDefault();
      var email = String(inp.value || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { inp.focus(); return; }
      post({ email: email, cond: cond }).then(function (r) {
        if (!r || !r.ok) { msg.textContent = '메일을 보내지 못했어요. 주소를 확인해 주세요.'; return; }
        lsSet('ar_mail', { mtok: r.mtok, email: email });
        msg.textContent = r.verified ? email + '로 ' + label + ' 소식을 보내 드릴게요.' : '확인 메일을 보냈어요(' + email + '). [알림 받기 확인]을 누르면 시작돼요.';
      });
    };
  }
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('.cond-alert'); if (!b) return;
    var cond; try { cond = JSON.parse(b.getAttribute('data-cond')); } catch (er) { return; }
    var label = b.getAttribute('data-label') || '새 물건';
    var msg = b.parentNode.querySelector('.cond-msg') || b; msg.hidden = false;
    var prev = ls('ar_cond', null) || {};
    var next = { price: prev.price || 'any', purpose: '', sidos: cond.sidos || [], sggs: cond.sggs || [], types: cond.types || [], label: label, at: Date.now() };
    // 12-14: 브랜드·차종·회원권 페이지의 키워드(kw)·상한가(max)·유찰(fails)도 함께 저장해요(전엔 빠져서 '롤렉스' 알림이 명품 전체로 갔어요).
    ['kw', 'max', 'fails'].forEach(function (k) { if (cond[k]) next[k] = cond[k]; });
    lsSet('ar_cond', next);
    b.disabled = true; b.textContent = '알림 켜는 중…';
    loadPush().then(function (P) { return P ? P.subscribe() : { error: 'unsupported' }; }).then(function (r) {
      b.disabled = false;
      if (r && !r.error) { b.textContent = '알림 켜짐'; b.setAttribute('aria-pressed', 'true'); msg.textContent = label + '이 나오면 알려 드릴게요. 맞춤 탭에서 바꿀 수 있어요.'; var m = ls('ar_mail', null); if (m && m.mtok) condMail(next, document.createElement('p'), label); return; }
      b.textContent = '이 조건 새 물건 알림 받기';
      if (r && r.error === 'denied') { msg.textContent = '알림이 꺼져 있어요. 브라우저 설정에서 공매24 알림을 허용하거나 이메일로 받아 보세요.'; }
      condMail(next, msg, label);
    }).catch(function () { b.disabled = false; condMail(next, msg, label); });
  });

  // 시안처럼 종류 탭(추천·금·차·…)을 머리말 바로 아래 한 줄로
  function catTabs() {
    var c = document.getElementById('circles'), top = document.querySelector('.topbar2');
    if (!c || !top || c.classList.contains('cat-tabs')) return;
    c.classList.add('cat-tabs'); top.parentNode.insertBefore(c, top.nextSibling);
  }

  // 다른 기기로 옮기기: 로그인 없이 8자리 코드(또는 링크)로 관심 물건·조건·최근 본 물건을 옮겨요. 코드는 24시간 뒤 사라져요.
  var MK = ['ar_liked', 'ar_cond', 'ar_pred', 'ar_recent'];
  function moveMerge(d) {
    var n = 0;
    ['ar_liked', 'ar_pred'].forEach(function (k) {
      if (!d[k]) return; var cur = ls(k, {}) || {};
      Object.keys(d[k]).forEach(function (id) { if (!cur[id]) { cur[id] = d[k][id]; if (k === 'ar_liked') n++; } });
      lsSet(k, cur);
    });
    if (Array.isArray(d.ar_recent)) {
      var r = ls(RK, []), seen = {}; r.forEach(function (x) { if (x && x.id) seen[x.id] = 1; });
      d.ar_recent.forEach(function (x) { if (x && x.id && !seen[x.id]) { seen[x.id] = 1; r.push(x); } });
      lsSet(RK, r.slice(0, 12));
    }
    var condNew = d.ar_cond && !ls('ar_cond', null);
    if (condNew) lsSet('ar_cond', d.ar_cond);
    return '관심 물건 ' + n + '개를 더했어요' + (condNew ? ', 맞춤 조건도 가져왔어요' : '') + '. 알림은 이 기기에서 다시 켜 주세요.';
  }
  function moveGet(code, out) {
    out.textContent = '가져오는 중…';
    fetch('/api/transfer?c=' + encodeURIComponent(code)).then(function (r) { return r.json(); }).then(function (j) {
      if (!j || !j.d) { out.textContent = j && j.error === 'not_found' ? '코드를 찾지 못했어요. 24시간이 지났거나 잘못 입력했을 수 있어요.' : '코드를 확인해 주세요(영문·숫자 8자리).'; return; }
      out.textContent = moveMerge(j.d);
      setTimeout(function () { location.href = location.pathname; }, 1800);
    }).catch(function () { out.textContent = '연결이 불안정해요. 잠시 뒤 다시 해 주세요.'; });
  }
  function moveSheet() {
    var old = document.getElementById('moveSheet'); if (old) { old.remove(); return; }
    var liked = Object.keys(ls('ar_liked', {}) || {}).length, cond = ls('ar_cond', null);
    var box = document.createElement('section');
    box.id = 'moveSheet'; box.className = 'card-block move-sheet';
    box.innerHTML = '<h2>다른 기기로 옮기기</h2><p class="muted small">로그인 없이 코드로 옮겨요. 이메일·이름은 받지 않아요. 코드는 24시간 뒤 사라져요.</p>' +
      '<p><b>이 기기에서 보내기</b><br><span class="muted small">관심 물건 ' + liked + '개' + (cond ? ' · 맞춤 조건 1개' : '') + '</span></p>' +
      '<button type="button" class="btn-outline" data-mv="make">옮기기 코드 만들기</button><p class="move-out" aria-live="polite"></p>' +
      '<p><b>다른 기기에서 받은 코드 넣기</b></p><div class="input-row"><input id="moveCode" inputmode="text" autocapitalize="characters" maxlength="9" placeholder="예: AB3K7QMZ" aria-label="옮기기 코드"><button type="button" class="btn-outline" data-mv="get">가져오기</button></div><p class="move-in" aria-live="polite"></p>';
    var anchor = document.querySelector('.move-row');
    anchor.parentNode.insertBefore(box, anchor.nextSibling);
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-mv]'); if (!b) return;
      if (b.getAttribute('data-mv') === 'get') { var c = (box.querySelector('#moveCode').value || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); moveGet(c, box.querySelector('.move-in')); return; }
      if (b.getAttribute('data-mv') === 'share') { var u = b.getAttribute('data-u'); if (navigator.share) navigator.share({ title: '공매24 관심 물건 옮기기', url: u }).catch(function () {}); else if (navigator.clipboard) navigator.clipboard.writeText(u).then(function () { b.textContent = '링크 복사됨'; }); return; }
      var d = {}; MK.forEach(function (k) { var v = ls(k, null); if (v) d[k] = v; });
      var out = box.querySelector('.move-out');
      if (!Object.keys(d).length) { out.textContent = '옮길 관심 물건이 아직 없어요. 물건 상세에서 하트를 눌러 담아 보세요.'; return; }
      b.disabled = true; out.textContent = '만드는 중…';
      fetch('/api/transfer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ d: d }) }).then(function (r) { return r.json(); }).then(function (j) {
        b.disabled = false;
        if (!j || !j.code) { out.textContent = j && j.error === 'busy' ? '오늘 요청이 많아요. 내일 다시 해 주세요.' : '만들지 못했어요. 잠시 뒤 다시 해 주세요.'; return; }
        var u = location.origin + '/?move=' + j.code;
        out.innerHTML = '코드 <b class="move-code">' + esc(j.code) + '</b><br><span class="muted small">다른 기기에서 이 코드를 넣거나, 아래 링크를 그 기기로 보내 여세요(카톡 나에게 보내기·메일 등).</span><br><button type="button" class="btn-outline" data-mv="share" data-u="' + esc(u) + '">링크 보내기</button>';
      }).catch(function () { b.disabled = false; out.textContent = '연결이 불안정해요. 잠시 뒤 다시 해 주세요.'; });
    });
  }
  function moveRow() {
    if (document.querySelector('.move-row')) return;
    var home = document.getElementById('heroTail'), like2 = document.getElementById('like2');
    var host = home || (like2 && like2.parentNode); if (!host) return;
    var row = document.createElement('p');
    row.className = 'move-row small';
    row.innerHTML = '<button type="button" class="link-btn" data-move="1">관심 물건 다른 기기로 옮기기</button>';
    if (home) { var me = home.querySelector('.map-entry'); if (me) home.insertBefore(row, me); else home.appendChild(row); }
    else host.parentNode.insertBefore(row, host.nextSibling);
    row.addEventListener('click', function (e) { if (e.target.closest('[data-move]')) moveSheet(); });
    // 링크(?move=코드)로 들어오면 바로 가져와요
    var q = /[?&]move=([A-Za-z0-9]{8})/.exec(location.search);
    if (q) { moveSheet(); var inp = document.getElementById('moveCode'); if (inp) inp.value = q[1].toUpperCase(); moveGet(q[1].toUpperCase(), document.querySelector('#moveSheet .move-in')); }
  }
  function boot() { catTabs(); itemPage(); recentStrip(); nearRow(); quizTeaser(); moveRow(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

  // ---------- 관심 담으면: 알림 켠 기기는 바로 서버와 맞추고, 아니면 한 번만 알림을 권해요 ----------
  window.ARLikeHook = function (id, on) {
    var P = window.ARPush; if (!P) return;
    P.current().then(function (s) {
      if (s) { P.sync(); return; }
      if (!on || ls('ar_likeask', 0)) return;
      lsSet('ar_likeask', Date.now());
      var ios = /iphone|ipad|ipod/i.test(navigator.userAgent), sa = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
      if (!P.supported() && !(ios && !sa)) return;
      nudge(ios && !sa ? '홈 화면에 추가하면 값이 내려갈 때 알림을 받을 수 있어요.' : '이 물건 값이 내려가거나 마감 전날이면 알려드릴까요?',
        ios && !sa ? null : '알림 받기', function (b) { b.disabled = true; P.subscribe().then(function (r) { b.closest('.nudge').remove(); if (r && r.ok) flash('알림을 켰어요. 관심 물건 소식을 보내드려요.'); }); });
    });
  };
  function nudge(text, btn, fn) {
    var old = document.querySelector('.nudge'); if (old) old.remove();
    var d = document.createElement('div'); d.className = 'nudge'; d.setAttribute('role', 'status');
    d.innerHTML = '<span>' + text + '</span>' + (btn ? '<button type="button" class="nd-go">' + btn + '</button>' : '') + '<button type="button" class="nd-x" aria-label="닫기">×</button>';
    document.body.appendChild(d);
    d.querySelector('.nd-x').onclick = function () { d.remove(); };
    if (btn) d.querySelector('.nd-go').onclick = function () { fn(this); };
    setTimeout(function () { if (d.isConnected) d.remove(); }, 12000);
  }
  function flash(t) { nudge(t, null); }

  // ---------- 홈 화면에 추가 (앱처럼 쓰기) — 모든 페이지 공통 ----------
  // 1) 휴대폰에서 물건을 조금 둘러본 뒤(스크롤) 아래쪽에 작은 안내가 떠요. 닫으면 14일 동안 안 떠요.
  // 2) 맨 아래 '앱으로 설치' 링크는 언제든 눌러서 다시 볼 수 있어요.
  // 3) 안드로이드 크롬은 바로 설치 창, 아이폰 사파리는 그림 3단계, 카카오톡·네이버 앱 안에서는 바깥 브라우저로 열기 안내.
  var bip = null;
  var UA = navigator.userAgent;
  var isIOS = /iphone|ipad|ipod/i.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);
  var inApp = /KAKAOTALK|NAVER\(|; ?wv\)|Instagram|FBAN|FBAV|Line\/|DaumApps|everytimeApp/i.test(UA);
  var isKakao = /KAKAOTALK/i.test(UA);
  var mobile = /android|iphone|ipad|ipod/i.test(UA) || isIOS;
  function installed() { return matchMedia('(display-mode: standalone)').matches || navigator.standalone || ls('ar_a2hs_done', 0); }
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); bip = e; });
  window.addEventListener('appinstalled', function () { lsSet('ar_a2hs_done', 1); var c = document.querySelector('.a2hs'); if (c) c.remove(); });
  try { if (!sessionStorage.getItem('ar_vs')) { sessionStorage.setItem('ar_vs', 1); lsSet('ar_visits', (ls('ar_visits', 0) || 0) + 1); } } catch (e) {}
  var SHARE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7.5 7.5L12 3l4.5 4.5M5 11v8a2 2 0 002 2h10a2 2 0 002-2v-8"/></svg>';
  var PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>';
  function sheet(html) {
    var old = document.querySelector('.a2-sheet'); if (old) old.remove();
    var w = document.createElement('div'); w.className = 'a2-sheet'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true'); w.setAttribute('aria-label', '공매24 홈 화면에 추가');
    w.innerHTML = '<div class="a2-bg"></div><div class="a2-box"><button type="button" class="a2-close" aria-label="닫기">×</button>' + html + '</div>';
    document.body.appendChild(w);
    var close = function () { w.remove(); };
    w.querySelector('.a2-bg').onclick = close; w.querySelector('.a2-close').onclick = close;
    var ok = w.querySelector('.a2-ok'); if (ok) ok.onclick = close;
    return w;
  }
  function openInstall() {
    if (installed()) { sheet('<h3>이미 설치돼 있어요</h3><p>휴대폰 홈 화면의 <b>공매24</b> 아이콘으로 열면 돼요.</p><button type="button" class="a2-ok">확인</button>'); return; }
    if (inApp) {
      var url = location.href.split('#')[0];
      if (isKakao) { location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(url); return; }
      var w = sheet('<h3>다른 브라우저에서 열어 주세요</h3><p>지금은 앱 안의 브라우저라 홈 화면에 추가할 수 없어요. 오른쪽 위 <b>⋯</b> 메뉴에서 <b>' + (isIOS ? 'Safari로 열기' : '다른 브라우저로 열기') + '</b>를 누르거나, 주소를 복사해 ' + (isIOS ? '사파리' : '크롬') + '에 붙여 넣어 주세요.</p><button type="button" class="a2-copy">주소 복사하기</button>');
      w.querySelector('.a2-copy').onclick = function () { var b = this; (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(function () { b.textContent = '복사했어요'; }, function () { prompt('이 주소를 복사해 주세요', url); }); };
      return;
    }
    if (bip) { bip.prompt(); bip.userChoice.then(function (r) { if (r && r.outcome === 'accepted') lsSet('ar_a2hs_done', 1); var c = document.querySelector('.a2hs'); if (c) c.remove(); bip = null; }); return; }
    if (isIOS) {
      sheet('<h3>아이폰 홈 화면에 추가하기</h3><ol class="a2-steps"><li><span class="a2-ic">' + SHARE + '</span><div>사파리 아래쪽 가운데 <b>공유 버튼</b>을 눌러요</div></li><li><span class="a2-ic">' + PLUS + '</span><div>메뉴를 조금 내려서 <b>홈 화면에 추가</b>를 눌러요</div></li><li><span class="a2-ic a2-ic-t">추가</span><div>오른쪽 위 <b>추가</b>를 누르면 끝! 앱처럼 열리고 알림도 받을 수 있어요</div></li></ol><button type="button" class="a2-ok">알겠어요</button>');
      return;
    }
    sheet('<h3>홈 화면에 추가하기</h3><ol class="a2-steps"><li><span class="a2-ic a2-ic-t">⋮</span><div>크롬 오른쪽 위 <b>⋮ 메뉴</b>를 눌러요</div></li><li><span class="a2-ic">' + PLUS + '</span><div><b>홈 화면에 추가</b> 또는 <b>앱 설치</b>를 눌러요</div></li></ol><button type="button" class="a2-ok">알겠어요</button>');
  }
  window.gm24Install = openInstall;
  function installCard() {
    if (!mobile || installed() || document.querySelector('.a2hs')) return;
    if (Date.now() - (ls('ar_a2hs_x', 0) || 0) < 14 * 86400e3) return;
    var c = document.createElement('div'); c.className = 'a2hs'; c.setAttribute('role', 'region'); c.setAttribute('aria-label', '앱처럼 쓰기 안내');
    c.innerHTML = '<img src="/icon-192.png" alt="" width="40" height="40"><div><b>공매24를 앱처럼 쓰기</b><span>홈 화면에 두면 한 번에 열리고 새 물건 알림도 받아요</span></div><button type="button" class="a2-go">설치</button><button type="button" class="a2-x" aria-label="14일 동안 안 보기">×</button>';
    document.body.appendChild(c);
    requestAnimationFrame(function () { c.classList.add('on'); });
    c.querySelector('.a2-x').onclick = function () { lsSet('ar_a2hs_x', Date.now()); c.remove(); };
    c.querySelector('.a2-go').onclick = openInstall;
  }
  // 첫 방문은 물건을 좀 둘러본 뒤(화면 1.5장 스크롤) 또는 25초 뒤, 다시 온 사람은 3초 뒤
  var shown = false;
  function trigger() { if (shown) return; shown = true; installCard(); }
  if ((ls('ar_visits', 0) || 0) >= 2) setTimeout(trigger, 3000);
  else { setTimeout(trigger, 25000); window.addEventListener('scroll', function onS() { if (scrollY > innerHeight * 1.5) { window.removeEventListener('scroll', onS); trigger(); } }, { passive: true }); }
  // 맨 아래 '앱으로 설치' 링크 (모든 페이지)
  function footLink() {
    if (installed() || document.querySelector('.a2-foot')) return;
    var d = document.querySelector('p.disclaimer'); if (!d) return;
    var a = document.createElement('button'); a.type = 'button'; a.className = 'a2-foot'; a.innerHTML = PLUS + '<span>공매24 앱으로 설치하기 (무료, 홈 화면에 추가)</span>';
    a.onclick = openInstall; d.parentNode.insertBefore(a, d);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', footLink); else footLink();
  if (location.hash === '#install-app') setTimeout(openInstall, 300);
})();

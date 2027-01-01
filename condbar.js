/* 공매24 조건 알림 바 (첫 화면·부동산 화면 위)
 * 지역·분류·최대 가격·유찰 횟수를 고르고 버튼 한 번으로 새 물건 알림을 신청해요.
 * 웹 알림이 안 되는 기기(아이폰 사파리·카톡 안 브라우저)는 이메일로 같은 조건을 받아요.
 * 저장되는 것은 조건과 (이메일 신청 시) 확인된 주소뿐이에요. */
(function () {
  'use strict';
  var host = document.getElementById('condBar');
  if (!host) return;

  var TYPES = [
    ['', '분류 전체'],
    ['re', '부동산 전체'],
    ['apt', '아파트'],
    ['house', '주택·빌라'],
    ['shop', '상가·업무'],
    ['land', '토지'],
    ['car', '차량'],
    ['goods', '동산 전체'],
    ['gold', '금·귀금속'],
    ['luxury', '명품·시계'],
    ['elec', '전자기기']
  ];
  var SIDOS = ['', '서울', '경기', '인천', '부산', '대구', '광주', '대전', '울산', '세종', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주', '전남광주통합'];
  var MAXS = [['', '가격 전체'], ['10000000', '1천만원 이하'], ['100000000', '1억 이하'], ['300000000', '3억 이하'], ['500000000', '5억 이하']];
  var FAILS = [['', '유찰 전체'], ['1', '유찰 1회 이상'], ['2', '유찰 2회 이상'], ['3', '유찰 3회 이상']];

  function ls(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 저장 불가 */ } }
  function opt(list, val) { return list.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === val ? ' selected' : '') + '>' + x[1] + '</option>'; }).join(''); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  var saved = ls('ar_condbar', {}) || {};
  host.className = 'condbar';
  host.innerHTML = '<div class="cb-head"><b>이 조건에 맞는 새 물건이 나오면 알려드릴까요?</b><span>무료 · 광고 없음</span></div>' +
    '<p class="cb-sub">매시간 새로 올라온 물건 중 고른 조건에 맞는 것만 골라 알려드려요. 언제든 끌 수 있어요.</p>' +
    '<div class="cb-row">' +
    '<label><span class="sr-only">분류</span><select data-k="type">' + opt(TYPES, saved.type || '') + '</select></label>' +
    '<label><span class="sr-only">지역</span><select data-k="sido">' + opt(SIDOS.map(function (s) { return [s, s ? (s === '전남광주통합' ? '전남·광주' : s) : '지역 전체']; }), saved.sido || '') + '</select></label>' +
    '<label><span class="sr-only">최대 가격</span><select data-k="max">' + opt(MAXS, saved.max || '') + '</select></label>' +
    '<label><span class="sr-only">유찰 횟수</span><select data-k="fails">' + opt(FAILS, saved.fails || '') + '</select></label>' +
    '</div>' +
    '<div class="cb-acts"><button type="button" class="btn-primary" data-act="push">이 조건으로 알림 받기</button>' +
    '<button type="button" class="link-btn" data-act="mail">이메일로 받기</button></div>' +
    '<div class="cb-msg" role="status" hidden></div>';

  var msg = host.querySelector('.cb-msg');
  function say(html) { msg.hidden = !html; msg.innerHTML = html || ''; }
  function selected() {
    var out = {};
    host.querySelectorAll('select[data-k]').forEach(function (s) { out[s.getAttribute('data-k')] = s.value; });
    return out;
  }
  function condOf(v) {
    v = v || selected();
    var c = { price: 'any', purpose: '', sidos: v.sido ? [v.sido] : [] };
    if (v.type) c.types = [v.type];
    if (v.max) c.max = Number(v.max);
    if (v.fails) c.fails = Number(v.fails);
    return c;
  }
  function labelOf(v) {
    var t = TYPES.filter(function (x) { return x[0] === (v.type || ''); })[0];
    var s = v.sido ? (v.sido === '전남광주통합' ? '전남·광주' : v.sido) : '전국';
    var m = MAXS.filter(function (x) { return x[0] === (v.max || ''); })[0];
    var f = FAILS.filter(function (x) { return x[0] === (v.fails || ''); })[0];
    return [s, t ? t[1] : '분류 전체', m ? m[1] : '가격 전체', f ? f[1] : '유찰 전체'].filter(Boolean).join(' · ');
  }
  host.addEventListener('change', function () { lsSet('ar_condbar', selected()); say(''); });

  // 기존 맞춤 조건(목적·예산)은 그대로 두고, 이 바에서 고른 조건으로 알림만 새로 맞춰요
  function saveLocal(cond, label) {
    var prev = ls('ar_cond', null) || {};
    lsSet('ar_cond', { price: prev.price || 'any', purpose: prev.purpose || '', sidos: cond.sidos || [], types: cond.types || [], max: cond.max, fails: cond.fails, label: label, at: Date.now() });
  }
  function loadPush() {
    if (window.ARPush) return Promise.resolve(window.ARPush);
    return new Promise(function (res) {
      var sc = document.createElement('script'); sc.src = '/push.js';
      sc.onload = function () { res(window.ARPush || null); }; sc.onerror = function () { res(null); };
      document.head.appendChild(sc);
    });
  }
  function mailForm(cond, label) {
    var m = ls('ar_mail', null);
    if (m && m.mtok) {
      fetch('/api/email-alert', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mtok: m.mtok, cond: cond }) })
        .then(function (r) { return r.json(); }).then(function (r) {
          if (r && r.ok) say('<b>이메일 알림을 켰어요.</b> ' + esc(m.email || '') + '로 조건에 맞는 새 물건이 나오면 알려드릴게요.');
          else say('저장하지 못했어요. 잠시 뒤 다시 해 주세요.');
        }).catch(function () { say('연결이 불안정해요. 잠시 뒤 다시 해 주세요.'); });
      return;
    }
    say('<form class="cb-mail" novalidate><b>이메일로 받을게요 (' + esc(label) + ')</b>' +
      '<div class="mail-row"><input type="email" inputmode="email" autocomplete="email" placeholder="이메일 주소" aria-label="알림 받을 이메일" required><button type="submit" class="btn-primary">메일로 받기</button></div>' +
      '<small>확인 메일의 [알림 받기 확인]을 한 번 누르면 시작돼요. 주소는 알림에만 쓰고, 메일 아래 [알림 끊기]로 언제든 지울 수 있어요.</small></form>');
    var f = msg.querySelector('form'), inp = f.querySelector('input');
    try { inp.focus(); } catch (e) { /* 무시 */ }
    f.onsubmit = function (ev) {
      ev.preventDefault();
      var email = String(inp.value || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { inp.focus(); return; }
      var btn = f.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = '보내는 중…';
      fetch('/api/email-alert', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email, cond: cond }) })
        .then(function (r) { return r.json(); }).then(function (r) {
          if (!r || !r.ok) { btn.disabled = false; btn.textContent = '메일로 받기'; say(r && r.error === 'bad_email' ? '이메일 주소를 다시 확인해 주세요.' : '메일을 보내지 못했어요. 잠시 뒤 다시 해 주세요.'); return; }
          lsSet('ar_mail', { mtok: r.mtok, email: email });
          say('<b>확인 메일을 보냈어요.</b> ' + esc(email) + '로 간 메일의 [알림 받기 확인]을 누르면 시작돼요. 안 보이면 스팸함을 확인해 주세요.');
        }).catch(function () { btn.disabled = false; btn.textContent = '메일로 받기'; say('메일을 보내지 못했어요. 잠시 뒤 다시 해 주세요.'); });
    };
  }
  host.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('[data-act]');
    if (!b) return;
    var v = selected(), cond = condOf(v), label = labelOf(v);
    saveLocal(cond, label);
    if (b.getAttribute('data-act') === 'mail') { mailForm(cond, label); return; }
    b.disabled = true; say('알림을 준비하고 있어요…');
    loadPush().then(function (P) {
      return P ? P.subscribe() : { error: 'unsupported' };
    }).then(function (r) {
      b.disabled = false;
      if (r && !r.error) {
        say('<b>알림을 켰어요.</b> ' + esc(label) + ' 조건에 맞는 새 물건이 나오면 알려드릴게요.');
        var m = ls('ar_mail', null); // 이 기기에서 예전에 이메일로 받던 사람은 조건도 함께 맞춰요
        if (m && m.mtok) fetch('/api/email-alert', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mtok: m.mtok, cond: cond }) }).catch(function () {});
        return;
      }
      var why = { ios: '아이폰 사파리는 홈 화면에 추가한 앱에서만 알림을 받을 수 있어요.', inapp: '카카오톡·네이버 같은 앱 안에서는 알림을 받을 수 없어요.', denied: '브라우저에서 알림이 막혀 있어요.', unsupported: '이 브라우저는 알림을 지원하지 않아요.' }[r && r.error];
      if (why) say('<span>' + esc(why) + ' 대신 이메일로 받아 보세요.</span>');
      mailForm(cond, label);
    }).catch(function () { b.disabled = false; mailForm(cond, label); });
  });
})();

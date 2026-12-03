/* 공매24 '지도로 보기' (카카오 지도)
 * 부동산 물건을 지도에 찍고, 내 맞춤 조건(예산·지역·목적)에 맞는 물건은 강조 색으로 보여줘요.
 * 좌표는 빌드할 때 주소로 미리 계산해 data/items.json 의 lat·lng 에 담아 둡니다.
 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var PRICES = {
    any: { lo: 0, hi: Infinity }, u1: { lo: 0, hi: 1e8 }, u3: { lo: 1e8, hi: 3e8 },
    u6: { lo: 3e8, hi: 6e8 }, o6: { lo: 6e8, hi: Infinity }
  };
  var HOT = '#C0262D', COLD = '#4B6B8A';
  var items = [], cond = null, map = null, clusterer = null, clustererHot = null, info = null, sdkPromise = null, ready = false;
  // 공유용: ?view=map&lat=37.55&lng=126.99&level=6 처럼 열면 그 위치부터 보여줘요
  var start = (function () {
    var p = new URLSearchParams(location.search);
    var lat = parseFloat(p.get('lat')), lng = parseFloat(p.get('lng')), lv = parseInt(p.get('level'), 10);
    return (isFinite(lat) && isFinite(lng)) ? { lat: lat, lng: lng, level: isFinite(lv) ? lv : 6, done: false } : null;
  })();

  function store(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function won(v) {
    if (v == null) return '가격 미정';
    if (v > 0 && v < 10000) return Math.round(v).toLocaleString('ko-KR');
    var man = Math.round(v / 10000);
    if (man >= 10000) { var eok = Math.floor(man / 10000), r = man % 10000; return eok + '억' + (r ? ' ' + r.toLocaleString('ko-KR') + '만' : ''); }
    return man.toLocaleString('ko-KR') + '만';
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function shortSido(sd) {
    return String(sd || '').replace(/특별자치시|특별자치도|특별시|광역시|도$/g, '').replace(/^충청북$/, '충북').replace(/^충청남$/, '충남').replace(/^전라북$|^전북$/, '전북').replace(/^전라남$/, '전남').replace(/^경상북$/, '경북').replace(/^경상남$/, '경남') || '기타';
  }
  // 강조 기준: '내 예산'을 넣었으면 그걸로(살 수 있는 물건), 아니면 맞춤 조건으로
  function afP() { try { return window.AFFORD && window.AFFORD.load(); } catch (e) { return null; } }
  function condMatch(it) {
    var P = afP();
    if (P) { var r = window.AFFORD.calc(it, P); return !!(r && r.ok); }
    var c = cond;
    if (!c) return false;
    var cat = it.cat || '';
    if (['right', 'stock'].indexOf(it.sub) !== -1) return false;
    if (c.purpose === 'live' && cat !== 'home') return false;
    if (c.purpose === 'invest' && ['home', 'shop', 'land'].indexOf(cat) === -1) return false;
    if (c.purpose === 'small' && (it.min == null || it.min > 1e8)) return false;
    if (c.purpose === 'fun') return false;
    if (c.sidos && c.sidos.length && c.sidos.indexOf(shortSido(it.sd)) === -1) return false;
    var p = PRICES[c.price] || PRICES.any;
    if (it.min == null) return c.price === 'any';
    return it.min >= p.lo && it.min < p.hi;
  }
  function pin(color, size) {
    var s = '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size + '"><circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + (size / 2 - 1.5) + '" fill="' + color + '" stroke="#ffffff" stroke-width="2"/></svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
  }

  function loadSdk() {
    if (sdkPromise) return sdkPromise;
    sdkPromise = fetch('/api/config', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (c) {
      if (!c || !c.kakaoJsKey) throw new Error('nokey');
      return new Promise(function (resolve, reject) {
        if (window.kakao && window.kakao.maps) return resolve();
        var s = document.createElement('script');
        s.src = 'https://dapi.kakao.com/v2/maps/sdk.js?appkey=' + encodeURIComponent(c.kakaoJsKey) + '&libraries=clusterer&autoload=false';
        s.onload = function () {
          if (!window.kakao || !window.kakao.maps) return reject(new Error('nosdk'));
          window.kakao.maps.load(function () { resolve(); });
        };
        s.onerror = function () { reject(new Error('sdkblocked')); };
        document.head.appendChild(s);
      });
    });
    return sdkPromise;
  }

  function note(text) { var n = $('mapNote'); if (n) { n.textContent = text || ''; n.hidden = !text; } }

  function draw() {
    if (!map) return;
    var pts = items.filter(function (i) { return i.lat && i.lng; });
    var hot = pts.filter(condMatch);
    var rest = pts.filter(function (i) { return !condMatch(i); });

    if (clusterer) clusterer.clear();
    if (clustererHot) clustererHot.clear();

    var mHot = [], mRest = [], bounds = new kakao.maps.LatLngBounds();
    var hotImg = new kakao.maps.MarkerImage(pin(HOT, 18), new kakao.maps.Size(18, 18));
    var coldImg = new kakao.maps.MarkerImage(pin(COLD, 14), new kakao.maps.Size(14, 14));

    pts.forEach(function (it) {
      var pos = new kakao.maps.LatLng(it.lat, it.lng);
      bounds.extend(pos);
      var isHot = condMatch(it);
      var mk = new kakao.maps.Marker({ position: pos, image: isHot ? hotImg : coldImg, title: it.t, zIndex: isHot ? 3 : 1 });
      kakao.maps.event.addListener(mk, 'click', function () { openInfo(it, pos); });
      (isHot ? mHot : mRest).push(mk);
    });

    var hotStyle = { width: '34px', height: '34px', background: 'rgba(192,38,45,.92)', borderRadius: '17px', color: '#fff', textAlign: 'center', lineHeight: '34px', fontSize: '12px', fontWeight: '700' };
    var hotStyle2 = { width: '42px', height: '42px', background: 'rgba(192,38,45,.92)', borderRadius: '21px', color: '#fff', textAlign: 'center', lineHeight: '42px', fontSize: '13px', fontWeight: '700' };
    clustererHot = new kakao.maps.MarkerClusterer({ map: map, averageCenter: true, minLevel: 5, gridSize: 50, disableClickZoom: false, markers: mHot, styles: [hotStyle, hotStyle2] });
    clusterer = new kakao.maps.MarkerClusterer({ map: map, averageCenter: true, minLevel: 5, gridSize: 60, disableClickZoom: false, markers: mRest });
    if (!pts.length) { note('지도에 표시할 좌표를 아직 준비하지 못했어요. 잠시 뒤 새로고침해 주세요.'); return; }
    note('');
    if (start) {
      if (!start.done) {
        start.done = true;
        map.setLevel(start.level);
        map.setCenter(new kakao.maps.LatLng(start.lat, start.lng));
      }
    } else {
      try { map.setBounds(bounds); } catch (e) { /* 한 점뿐이면 확대만 */ map.setLevel(6); }
    }
    var c = $('mapCount');
    if (c) c.textContent = '지도에 ' + pts.length.toLocaleString('ko-KR') + '건' + (hot.length ? ' · 내 조건 ' + hot.length.toLocaleString('ko-KR') + '건' : '');
  }

  function openInfo(it, pos) {
    if (!info) info = new kakao.maps.CustomOverlay({ yAnchor: 1.35, zIndex: 10 });
    var rate = it.rate != null ? '감정가의 ' + it.rate + '%' : '감정가 비공개';
    var el = document.createElement('div');
    el.className = 'map-card';
    el.innerHTML =
      '<button type="button" class="map-card-x" aria-label="닫기">×</button>' +
      '<b>' + esc(it.t) + '</b>' +
      '<span class="map-card-meta">' + esc([shortSido(it.sd), it.sgg, it.emd].filter(Boolean).join(' ')) + ' · ' + rate + '</span>' +
      '<span class="map-card-price">' + (it.min == null ? '최저가 미정' : '최저 ' + won(it.min) + '원') + '</span>' +
      '<a href="/item/' + encodeURIComponent(it.id) + '">자세히 보기 →</a>';
    el.querySelector('.map-card-x').addEventListener('click', function (e) { e.stopPropagation(); info.setMap(null); });
    info.setContent(el);
    info.setPosition(pos);
    info.setMap(map);
  }

  function initMap() {
    var el = $('kmap');
    if (!el || map) return;
    map = new kakao.maps.Map(el, { center: new kakao.maps.LatLng(37.5665, 126.978), level: 9 });
    map.addControl(new kakao.maps.ZoomControl(), kakao.maps.ControlPosition.RIGHT);
    ready = true;
    if (navigator.geolocation && !document.getElementById('myLoc')) {
      var b = document.createElement('button'); b.type = 'button'; b.id = 'myLoc'; b.className = 'my-loc'; b.textContent = '내 위치로 보기';
      b.addEventListener('click', function () {
        b.disabled = true; b.textContent = '위치 확인 중…';
        navigator.geolocation.getCurrentPosition(function (p) {
          map.setCenter(new kakao.maps.LatLng(p.coords.latitude, p.coords.longitude)); map.setLevel(6);
          b.disabled = false; b.textContent = '내 위치로 보기';
        }, function () { b.disabled = false; b.textContent = '위치를 쓸 수 없어요'; setTimeout(function () { b.textContent = '내 위치로 보기'; }, 2500); }, { enableHighAccuracy: false, timeout: 8000, maximumAge: 600000 });
      });
      el.parentNode.style.position = 'relative'; el.parentNode.appendChild(b);
    }
    draw();
  }

  function legend() {
    var lg = document.querySelector('#mapPanel .map-legend'); if (!lg) return;
    var P = afP();
    lg.innerHTML = '<span class="lg hot"></span>' + (P ? '내 예산으로 살 수 있는 물건' : cond ? '내 조건에 맞는 물건' : '강조할 조건 없음 (내 예산을 넣어 보세요)') + '<span class="lg cold"></span>그 외 물건';
  }
  function setView(view) {
    var panel = $('mapPanel');
    var on = view === 'map';
    if (panel) panel.hidden = !on;
    ['tabs', 'cats', 'fchips', 'list', 'more', 'sub'].forEach(function (id) { var n = $(id); if (n) n.style.display = on ? 'none' : ''; });
    var row = document.querySelector('.filter-row');
    if (row) row.style.display = on ? 'none' : '';
    var head = $('heading') ? $('heading').closest('.section-head') : null;
    if (head) head.style.display = on ? 'none' : '';
    document.body.classList.toggle('map-mode', on);
    var bs = document.querySelectorAll('#viewbar [data-view]');
    for (var i = 0; i < bs.length; i++) bs[i].setAttribute('aria-pressed', bs[i].getAttribute('data-view') === view ? 'true' : 'false');
    try { history.replaceState(null, '', location.pathname + '?view=' + view + location.hash); } catch (e) { /* 무시 */ }
    if (!on) return;
    cond = store('ar_cond', null); legend();
    loadSdk().then(function () {
      initMap();
      if (ready) { map.relayout(); draw(); }
    }).catch(function (err) {
      note(err && err.message === 'nokey' ? '지도 열쇠를 준비하지 못했어요.' : '카카오 지도를 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.');
    });
  }

  function boot() {
    var bar = $('viewbar');
    if (!bar) return;
    var want = new URLSearchParams(location.search).get('view');
    fetch('data/items.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (d) {
      items = (d.items || []).filter(function (i) { return i.cat !== 'goods' && i.cat !== 'car' && i.lat && i.lng; });
      if (want === 'map') { setView('map'); setTimeout(function () { var v = $('viewbar'); if (v && location.hash === '#viewbar') v.scrollIntoView({ block: 'start' }); }, 300); }
    }).catch(function () { /* 목록만 보여줘요 */ });
    bar.addEventListener('click', function (e) {
      var b = e.target.closest('[data-view]');
      if (b) setView(b.getAttribute('data-view'));
    });
    // 맞춤 조건을 저장·수정하면 지도에 강조 색을 바로 다시 칠해요
    document.addEventListener('click', function (e) {
      if (!e.target || !e.target.closest || !e.target.closest('#condSave,#condEdit')) return;
      setTimeout(function () {
        if (!ready || !map || !$('mapPanel') || $('mapPanel').hidden) return;
        cond = store('ar_cond', null);
        draw();
      }, 600);
    }, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();

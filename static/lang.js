/* 공매24 언어 바꾸기: 오른쪽 위 지구본 버튼
   영어·중국어는 Google 번역으로 지금 보고 있는 페이지를 그대로 번역해서 보여줘요 (자동 번역).
   번역 화면에서는 '한국어'를 누르면 원래 페이지로 돌아와요. */
(function () {
  var SITE = 'gongmae24.com';
  var PROXY = 'gongmae24-com.translate.goog';
  var host = location.hostname;
  var inProxy = host === PROXY;
  var params = new URLSearchParams(location.search);
  // 직접 쓴 외국인 안내 페이지(/en/, /zh/)에서는 번역 대신 서로의 같은 페이지로 이동해요
  var gm = location.pathname.match(/^\/(en|zh)(\/.*)?$/);
  var guideRest = gm ? (gm[2] || '/').replace(/\.html$/, '') : '';
  var cur = gm ? (gm[1] === 'zh' ? 'zh-CN' : 'en') : inProxy ? (params.get('_x_tr_tl') || 'en') : 'ko';
  // [코드, 메뉴 이름, 버튼 표시, 작은 설명(그 나라 말로)]
  var LANGS = [['ko', '한국어', 'KO', ''], ['en', 'English', 'EN', 'Google Translate (auto)'], ['zh-CN', '简体中文', '中文', '谷歌自动翻译']];
  function cleanSearch() {
    var p = new URLSearchParams(location.search);
    ['_x_tr_sl', '_x_tr_tl', '_x_tr_hl', '_x_tr_pto', '_x_tr_hist'].forEach(function (k) { p.delete(k); });
    var s = p.toString(); return s ? '?' + s : '';
  }
  function urlFor(code) {
    if (gm) return code === 'ko' ? '/guide' : '/' + (code === 'en' ? 'en' : 'zh') + guideRest;
    var path = location.pathname, s = cleanSearch(), h = location.hash;
    if (code === 'ko') return 'https://' + SITE + path + s + h;
    var q = (s ? s + '&' : '?') + '_x_tr_sl=ko&_x_tr_tl=' + code + '&_x_tr_hl=' + code + '&_x_tr_pto=wapp';
    return 'https://' + PROXY + path + q + h;
  }
  function mount() {
    var bar = document.querySelector('.topbar2') || document.querySelector('.topbar');
    if (!bar || bar.querySelector('.lang')) return;
    var curL = LANGS.filter(function (l) { return l[0] === cur; })[0] || LANGS[0];
    var wrap = document.createElement('div');
    wrap.className = 'lang notranslate'; wrap.setAttribute('translate', 'no');
    wrap.innerHTML = '<button type="button" class="lang-btn" aria-haspopup="true" aria-expanded="false" aria-label="언어 바꾸기 (Language)">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9s1.3-6.3 3.8-9z"/></svg><span>' + curL[2] + '</span></button>' +
      '<div class="lang-menu" role="menu" hidden>' + LANGS.map(function (l) {
        var note = gm ? (l[0] === 'ko' ? '공매 초보 가이드' : '') : l[3];
        return '<a role="menuitem" href="' + urlFor(l[0]) + '"' + (l[0] === cur ? ' aria-current="true"' : '') + '>' + l[1] + (note ? ' <small>' + note + '</small>' : '') + '</a>';
      }).join('') + (gm ? '' : '<div class="lang-guide"><span>Foreigner guide · 外国人指南</span><a href="/en/">English</a><a href="/zh/">中文</a></div>') + '</div>';
    // 위치: 큰 머리띠는 오른쪽 아이콘들 앞, 작은 머리띠는 오른쪽 끝 자리에
    if (bar.classList.contains('topbar2')) { var first = bar.querySelector('.ibtn'); bar.insertBefore(wrap, first || null); }
    else {
      var last = bar.lastElementChild, acts = bar.querySelector('.topbar-actions');
      if (acts) acts.insertBefore(wrap, acts.firstChild);
      else if (last && last.tagName === 'SPAN' && !last.className) bar.replaceChild(wrap, last);
      else bar.appendChild(wrap);
    }
    var btn = wrap.querySelector('.lang-btn'), menu = wrap.querySelector('.lang-menu');
    function close() { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); }
    btn.addEventListener('click', function (e) { e.stopPropagation(); var open = menu.hidden; menu.hidden = !open; btn.setAttribute('aria-expanded', String(open)); });
    document.addEventListener('click', function (e) { if (!wrap.contains(e.target)) close(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();

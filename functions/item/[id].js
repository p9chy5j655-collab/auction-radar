// 마감·취소돼 목록에서 빠진 물건의 예전 주소로 들어오면, 첫 화면으로 튕기지 않고
// '이 물건은 마감됐어요' 안내와 결과(낙찰가·유찰), 지금 진행 중인 비슷한 물건을 보여줘요.
// 진행 중인 물건은 정적 페이지가 그대로 나가고, 없는 주소일 때만 이 안내가 나가요.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const won = (n) => {
  if (!n) return '-';
  const eok = Math.floor(n / 1e8), man = Math.round((n % 1e8) / 1e4);
  if (n < 1e4) return n.toLocaleString('ko-KR') + '원';
  return (eok ? eok.toLocaleString('ko-KR') + '억' + (man ? ' ' : '') : '') + (man ? man.toLocaleString('ko-KR') + '만' : '') + '원';
};
const md = (ymd) => { const m = /^\d{4}-(\d{2})-(\d{2})/.exec(ymd || ''); return m ? `${+m[1]}월 ${+m[2]}일` : ''; };

async function loadJson(context, p) {
  try {
    const r = await context.env.ASSETS.fetch(new URL(p, context.request.url));
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

export async function onRequest(context) {
  const res = await context.next();
  if (res.status !== 404) return res;
  const raw = decodeURIComponent(String(context.params.id || '')).replace(/\.html$/, '');
  const [closed, sold] = await Promise.all([loadJson(context, '/data/closed.json'), loadJson(context, '/data/sold.json')]);
  const c = closed && closed[raw];
  if (!c) return res; // 처음 보는 주소는 일반 404 안내
  const [t, , cat, sub, sd, appr, min, en, sgg] = c;
  const G = cat === 'goods' || cat === 'car';
  const s = sold && sold[raw];
  let result;
  if (s && !s[6] && s[0]) {
    result = `<div class="cl-res ok"><span>낙찰됐어요${s[4] ? ` · ${md(s[4])}` : ''}</span><b>${esc(won(s[0]))}</b><em>${s[2] ? `감정가의 ${s[2]}%` : ''}${s[3] ? ` · ${s[3]}명 경쟁` : ''}</em></div>`;
  } else if (s && s[6]) {
    result = `<div class="cl-res"><span>유찰됐어요${s[4] ? ` · ${md(s[4])}` : ''}</span><b>아무도 사지 않았어요</b><em>보통 다음 회차에 최저가를 낮춰 다시 나와요. 온비드에서 같은 물건을 찾아보세요.</em></div>`;
  } else {
    result = `<div class="cl-res"><span>${en ? `${md(en)} 입찰 마감` : '입찰 마감'}</span><b>결과를 집계하고 있어요</b><em>낙찰 결과는 보통 마감 뒤 며칠 안에 공개돼요.</em></div>`;
  }
  const back = G ? '/' : '/realestate';
  const kw = String(t).replace(/\d{4}년식|\d+(\.\d+)?㎡|공매/g, ' ').split(/\s+/).filter((w) => w.length > 1).slice(0, 2).join(' ');
  const title = `${t} - 마감된 공매 물건 | 공매24`;
  const desc = `${t} 공매는 마감됐어요.${s && s[0] && !s[6] ? ` ${won(s[0])}에 낙찰.` : ''} 지금 진행 중인 비슷한 공매 물건을 확인하세요.`;
  const html = `<!doctype html>
<html lang="ko"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}"><meta name="robots" content="noindex,follow">
<meta property="og:title" content="${esc(t)} · 마감된 공매"><meta property="og:description" content="${esc(desc)}"><meta property="og:image" content="https://gongmae24.com/og.png">
<meta name="theme-color" content="#F3EFE7"><link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="/style.css">
</head><body class="item-page closed-page">
<div class="app">
<div class="topbar"><a class="icon-btn" href="${back}" aria-label="목록으로"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></a><span class="topbar-title">마감된 물건</span><span style="width:44px"></span></div>
<section class="card-block cl-head">
<span class="cl-badge">입찰 마감</span>
<h1>${esc(t)}</h1>
<p class="muted">${esc([sd, sgg].filter(Boolean).join(' '))}${appr ? ` · 감정가 ${esc(won(appr))}` : ''}${min ? ` · 마지막 최저가 ${esc(won(min))}` : ''}</p>
${result}
</section>
<section class="card-block">
<h2>지금 진행 중인 비슷한 물건</h2>
<div class="cl-sim" id="clSim"><p class="muted small">불러오는 중…</p></div>
<div class="cl-acts">
<a class="btn-primary" href="${G ? `/?q=${encodeURIComponent(kw)}` : '/realestate'}">${G ? '비슷한 물건 더 보기' : '진행 중인 부동산 보기'}</a>
<a class="btn-outline" href="/">첫 화면</a>
</div>
</section>
<p class="disclaimer">결과는 공개 자료를 정리한 참고 정보예요. 정확한 내용은 온비드에서 확인하세요.</p>
<p class="src-note">데이터 출처: 공공데이터포털(data.go.kr) · 한국자산관리공사(캠코) 온비드 OpenAPI · 국토교통부 실거래가 공개자료<br>물건 사진 출처: 한국자산관리공사 온비드(onbid.co.kr) 공고 원문</p>
</div>
<script>
(function(){
  var cat=${JSON.stringify(cat || '')}, sub=${JSON.stringify(sub || '')}, sd=${JSON.stringify(sd || '')}, min=${Number(min) || 0};
  function w(n){if(!n)return'';var e=Math.floor(n/1e8),m=Math.round(n%1e8/1e4);return(e?e.toLocaleString('ko-KR')+'억'+(m?' ':''):'')+(m?m.toLocaleString('ko-KR')+'만':'')+'원';}
  var box=document.getElementById('clSim');
  fetch('/data/home.json').then(function(r){return r.json()}).then(function(d){
    var now=Date.now();
    var a=(d.items||[]).filter(function(i){return i.cat===cat&&(!sub||i.sub===sub||!(cat==='goods'||cat==='car'))&&(!i.en||new Date(i.en).getTime()>now)});
    if(!(cat==='goods'||cat==='car')&&sd)a.sort(function(x,y){return((y.sd||'').indexOf(sd)>=0)-((x.sd||'').indexOf(sd)>=0)});
    else if(min)a.sort(function(x,y){return Math.abs(Math.log((x.min||1)/min))-Math.abs(Math.log((y.min||1)/min))});
    a.sort(function(x,y){return(!!y.thumb)-(!!x.thumb)});a=a.slice(0,4);
    if(!a.length){box.innerHTML='<p class="muted small">지금은 같은 종류의 진행 중 물건이 없어요. 아래 버튼으로 다른 물건을 구경해 보세요.</p>';return;}
    box.innerHTML=a.map(function(i){return '<a class="cl-card" href="/item/'+encodeURIComponent(i.id)+'">'+(i.thumb?'<img src="'+i.thumb+'" alt="" loading="lazy">':'<span class="cl-noimg"></span>')+'<b>'+String(i.t).replace(/[<&]/g,'')+'</b><span>최저 '+w(i.min)+(i.rate&&i.rate<100?' · 감정가의 '+i.rate+'%':'')+'</span></a>'}).join('');
  }).catch(function(){box.innerHTML='<p class="muted small">목록을 불러오지 못했어요. 아래 버튼으로 진행 중 물건을 보세요.</p>';});
})();
</script>
<script src="/lang.js" defer></script>
</body></html>`;
  return new Response(html, { status: 410, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=600', 'X-Robots-Tag': 'noindex' } });
}

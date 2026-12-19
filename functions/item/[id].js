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
// 보관소의 시·도 이름은 이미 짧은 이름이지만, 예전 자료에는 '서울특별시'처럼 긴 이름도 있어요.
const SD_SHORT = (sd) => String(sd || '').replace(/특별자치시|특별자치도|특별시|광역시/g, '').replace(/도$/, '');

async function loadJson(context, p) {
  try {
    const r = await context.env.ASSETS.fetch(new URL(p, context.request.url));
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

function arcShard(id) { let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % 64; }
const CAT_NAME = { home: '아파트·주택', shop: '상가·업무', land: '토지', etc: '부동산', goods: '동산', car: '차량' };
const SUB_NAME = { gold: '금·귀금속', luxury: '명품·시계', elec: '전자기기', machine: '기계·장비', living: '생활·가구', goods_etc: '동산', car: '자동차', bike: '오토바이', heavy: '중장비·선박' };
const pct = (a, b) => (a && b ? Math.round((a / b) * 100) : 0);
// 낙찰 결과 허브(/results)의 지역 주소. scripts/results-hub.mjs의 SD_SLUG와 같아야 해요.
const SD_SLUG = { 서울: 'seoul', 부산: 'busan', 대구: 'daegu', 인천: 'incheon', 광주: 'gwangju', 대전: 'daejeon', 울산: 'ulsan', 세종: 'sejong', 경기: 'gyeonggi', 강원: 'gangwon', 충북: 'chungbuk', 충남: 'chungnam', 전북: 'jeonbuk', 전남: 'jeonnam', 전남광주통합: 'jeonnam-gwangju', 경북: 'gyeongbuk', 경남: 'gyeongnam', 제주: 'jeju' };
// 온비드가 개인정보로 이름을 가린 물건은 '전라남도 무안군 ***************'처럼 별표가 제목·설명에 그대로 나가
// 검색 결과와 공유 카드에서 무슨 물건인지 알 수 없었어요(낙찰 결과 페이지 표본 300건 중 84건=28%, 2026-12-14 확인).
// 이름이 가려졌거나 비어 있으면 지역·종류·면적으로 다시 만들어요.
const readableName = (a, what) => {
  const raw = String(a.t ?? '').replace(/\s+/g, ' ').trim();
  const masked = /\*{2,}/.test(raw);
  // '미상 반지 미상'처럼 제조사·모델 칸의 '미상·불상'이 이름 앞뒤에 붙은 것도 빼요(12-15)
  const cleaned = raw.replace(/\*{2,}/g, ' ').replace(/(^|\s)(미상|불상)(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
  const broken = !cleaned || /^(undefined|null)$/i.test(cleaned);
  if (!masked && !broken && cleaned.length >= 2) return cleaned;
  const kind = String(a.u || what || '물건').replace(/\s+/g, ' ').trim();
  const area = a.ar ? ` ${Number(a.ar).toLocaleString('ko-KR')}㎡` : '';
  const where = [a.sd, a.sg].filter(Boolean).join(' ');
  const head = broken ? where : cleaned;
  const tail = kind && !head.includes(kind) ? ` ${kind}${area}` : area;
  const out = `${head}${tail}`.replace(/\s+/g, ' ').trim() || `${where} ${kind}`.trim();
  return out && out !== '물건' ? out : '공매 물건';
};

export async function onRequest(context) {
  // .html 주소는 정본(확장자 없음) 주소로 308 이동해요.
  // 정적 페이지가 남아 있는 물건은 Cloudflare Pages가 알아서 308로 넘기지만,
  // 목록에서 빠진(마감) 물건은 정적 파일이 없어서 이 함수가 .html 주소를 그대로 200으로 열어 줬고,
  // 그 결과 같은 물건이 .html·정본 두 주소로 색인되거나 NOINDEX로만 잡히는 일이 생겼어요(2026-12-08 서치콘솔 확인).
  // 어느 경우든 .html 주소는 정본으로만 모으도록 여기서 한 번 더 308을 겁니다.
  if (/\.html$/i.test(new URL(context.request.url).pathname)) {
    const url = new URL(context.request.url);
    return new Response(null, {
      status: 308,
      headers: { Location: url.pathname.replace(/\.html$/i, '') + url.search, 'Cache-Control': 'public, max-age=86400' }
    });
  }
  const res = await context.next();
  if (res.status !== 404) return res;
  const raw = decodeURIComponent(String(context.params.id || ''));
  // 1) 결과 보관소(1년) → 2) 예전 방식(최근 40일)
  const shard = await loadJson(context, `/data/arc/${String(arcShard(raw)).padStart(2, '0')}.json`);
  let a = shard && shard[raw];
  if (!a) {
    const [closed, sold] = await Promise.all([loadJson(context, '/data/closed.json'), loadJson(context, '/data/sold.json')]);
    const c = closed && closed[raw];
    if (!c || c.length < 9) return res; // 처음 보는 주소는 일반 404 안내
    const s0 = sold && sold[raw];
    a = { t: c[0], c: c[2], s: c[3], sd: c[4], ap: c[5], mn: c[6], en: c[7], sg: c[8], r: s0 ? (s0[6] ? [0, 0, 0, s0[4], 1] : [s0[0], s0[2], s0[3], s0[4], 0]) : undefined };
  }
  const cat = a.c, sub = a.s || '', sd = a.sd || '', appr = a.ap || 0, min = a.mn || 0, en = a.en || '', sgg = a.sg || '';
  const G = cat === 'goods' || cat === 'car';
  const what = SUB_NAME[sub] || CAT_NAME[cat] || '물건';
  const t = readableName(a, what);
  const r = a.r;
  const won_ = r && !r[4] && r[0] ? r[0] : 0; // 낙찰가
  const rate = won_ ? (r[1] || pct(won_, appr)) : 0;
  const nx = a.nx; // 다음 회차 [아이디, 최저가, 마감일]
  // 주변 실거래(국토교통부)와 비교: 빌드가 물건이 진행 중일 때 저장해 둔 값 [중간값, 건수, 추정여부, 최저가/시세%]
  const mk = Array.isArray(a.mk) && a.mk[0] > 0 ? a.mk : null;
  const mkVsWon = mk && won_ ? Math.round((won_ / mk[0]) * 100) : 0;
  let result;
  if (won_) {
    result = `<div class="cl-res ok"><span>낙찰됐어요${r[3] ? ` · ${md(r[3])} 개찰` : ''}</span><b>${esc(won(won_))}</b><em>${rate ? `감정가의 ${rate}%` : ''}${r[2] ? ` · 유효 입찰자 ${r[2]}명` : ''}</em></div>`;
  } else if (r && r[4]) {
    result = `<div class="cl-res"><span>유찰됐어요${r[3] ? ` · ${md(r[3])} 개찰` : ''}</span><b>아무도 사지 않았어요</b><em>${nx ? `다음 회차가 진행 중이에요${nx[1] ? ` · 최저 ${esc(won(nx[1]))}` : ''}${nx[2] ? ` · ${md(nx[2])} 마감` : ''}` : '보통 다음 회차에 최저가를 낮춰 다시 나와요.'}</em></div>`;
  } else {
    result = `<div class="cl-res"><span>${en ? `${md(en)} 입찰 마감` : '입찰 마감'}</span><b>결과를 기다리고 있어요</b><em>낙찰 결과는 보통 마감 뒤 며칠 안에 공개되고, 이 페이지에 자동으로 올라와요.</em></div>`;
  }
  // 사실만 정리한 해설
  const L = [];
  if (won_) {
    if (min && won_ > min) L.push(`최저가 ${won(min)}보다 ${won(won_ - min)}(${pct(won_, min) - 100}%) 더 높게 낙찰됐어요.`);
    else if (min && won_ === min) L.push(`최저가 그대로 낙찰됐어요.`);
    if (a.fl) L.push(`이 물건은 ${a.fl}번 유찰된 뒤에 팔렸어요.`);
    else if (appr && min && min >= appr) L.push(`첫 회차(감정가 그대로)에서 바로 팔렸어요.`);
    if (a.bm && rate) {
      const [n, med, local] = a.bm;
      L.push(`같은 시기 ${local && sd ? sd + ' ' : ''}${what} ${n}건은 감정가의 중간 ${med}%에 낙찰됐어요. 이 물건(${rate}%)은 ${rate > med + 3 ? '그보다 높게' : rate < med - 3 ? '그보다 낮게' : '비슷한 수준에'} 팔렸어요.`);
    }
    // 주변 실거래(같은 단지·같은 동)와 비교 — 데이터가 붙은 물건만
    if (mk && mkVsWon) {
      L.push(`${mk[2] ? '같은 시·군·구 실거래로 낸 주변 시세(추정)' : '같은 단지 비슷한 면적 실거래 중간값'} ${won(mk[0])}(${mk[1]}건)과 비교하면, 낙찰가는 시세의 ${mkVsWon}%${mkVsWon < 100 ? `로 시세보다 ${won(mk[0] - won_)} 낮아요` : `로 시세보다 ${won(won_ - mk[0])} 높아요`}.`);
    }
    if (r[2] >= 5) L.push(`유효 입찰자가 ${r[2]}명으로 경쟁이 많았던 물건이에요.`);
    else if (r[2] === 1) L.push(`혼자 입찰해 낙찰된 물건이에요.`);
  }
  const rows = [
    ['감정가', appr ? won(appr) : ''], ['마지막 최저가', min ? `${won(min)}${appr && min < appr ? ` (${pct(min, appr)}%)` : ''}` : ''],
    ['낙찰가', won_ ? `${won(won_)}${rate ? ` (감정가의 ${rate}%)` : ''}` : ''],
    ['낙찰가율', won_ && rate ? `감정가의 ${rate}%` : ''],
    ['유효 입찰자', r && r[2] != null && won_ ? (r[2] ? `${r[2]}명 (경쟁률 ${r[2]}:1)` : '혼자 입찰') : ''],
    ['주변 시세 대비', won_ && mk && mkVsWon ? `${mk[2] ? '주변 시세(추정)' : '실거래 중간값'} ${won(mk[0])}의 ${mkVsWon}%` : ''],
    ['유찰 횟수', a.fl ? `${a.fl}번` : (won_ ? '없음' : '')], ['입찰 마감', en ? `${en.slice(0, 4)}년 ${md(en)}` : ''],
    ['개찰일', r && r[3] ? `${r[3].slice(0, 4)}년 ${md(r[3])}` : ''], ['종류', a.u || what], ['면적', a.ar ? `${a.ar}㎡` : ''], ['위치', [sd, sgg].filter(Boolean).join(' ')]
  ].filter((x) => x[1]);
  // 낙찰 결과 중 시세 비교나 비슷한 낙찰 사례 비교가 있는 페이지만 검색에 내보내요 (scripts/build.mjs richResult와 같은 규칙)
  const rich = !!a.c && a.s !== 'right' && a.s !== 'stock' && (!!mk || ((a.c === 'car' || a.c === 'goods') && a.s !== 'goods_etc' && Array.isArray(a.bm) && a.bm[0] >= 3));
  const index = !!won_ && rich;
  const back = G ? '/' : '/realestate';
  const kw = String(t).replace(/\d{4}년식|\d+(\.\d+)?㎡|공매/g, ' ').split(/\s+/).filter((w) => w.length > 1).slice(0, 2).join(' ');
  // 추천 물건은 빌드가 미리 골라 둔 목록(a.sm)으로 서버에서 바로 그려요 — 검색로봇이 스크립트 없이도 링크를 읽어요
  const recs = Array.isArray(a.sm) ? a.sm : [];
  const recHtml = recs.length ? recs.map((x) => `<a class="cl-card" href="/item/${encodeURIComponent(x[0])}"><span class="cl-noimg"></span><b>${esc(x[1])}</b><span>최저 ${esc(won(x[2]))}${x[3] && x[3] < 100 ? ` · 감정가의 ${x[3]}%` : ''}</span></a>`).join('') : '';
  const title = won_ ? `${t} 낙찰가 ${won(won_)}${rate ? `(감정가의 ${rate}%)` : ''} | 공매24 낙찰 결과` : `${t} - 마감된 공매 물건 | 공매24`;
  const desc = won_ ? `${t} 공매 결과: 감정가 ${won(appr)}, 최저가 ${won(min)}에서 ${won(won_)}에 낙찰${r[2] ? `(${r[2]}명 경쟁)` : ''}. 같은 시기 비슷한 물건 낙찰 수준과 비교해 보세요.` : `${t} 공매는 마감됐어요. 지금 진행 중인 비슷한 공매 물건을 확인하세요.`;
  const html = `<!doctype html>
<html lang="ko"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}"><meta name="robots" content="${index ? 'index,follow' : 'noindex,follow'}"><link rel="canonical" href="https://gongmae24.com/item/${esc(encodeURIComponent(raw))}">
<meta property="og:title" content="${esc(t)} · ${won_ ? `${esc(won(won_))}에 낙찰` : '마감된 공매'}"><meta property="og:description" content="${esc(desc)}"><meta property="og:image" content="https://gongmae24.com/og.png">
<meta name="theme-color" content="#F3EFE7"><link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" media="print" onload="this.onload=null;this.media='all'"><noscript><link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"></noscript>
<link rel="stylesheet" href="/style.css">
</head><body class="item-page closed-page">
<div class="app">
<div class="topbar"><a class="icon-btn" href="${back}" aria-label="목록으로"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></a><span class="topbar-title">${won_ ? '낙찰 결과' : '마감된 물건'}</span><span style="width:44px"></span></div>
<section class="card-block cl-head">
<span class="cl-badge">${won_ ? '공매 낙찰 결과' : r && r[4] ? '유찰' : '입찰 마감'}</span>
<h1>${esc(t)}</h1>
<p class="muted">${esc([[sd, sgg].filter(Boolean).join(' '), appr ? `감정가 ${won(appr)}` : '', min ? `마지막 최저가 ${won(min)}` : ''].filter(Boolean).join(' · '))}</p>
${result}
${nx ? `<a class="btn-primary cl-next" href="/item/${esc(encodeURIComponent(nx[0]))}">다음 회차 물건 보기${nx[1] ? ` · 최저 ${esc(won(nx[1]))}` : ''}</a>` : ''}
</section>
${L.length ? `<section class="card-block insight"><h2>공매24 해설</h2><ul>${L.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><p class="muted small">온비드 공개 결과를 정리한 사실이에요. 앞으로의 낙찰가를 보장하지 않아요.</p></section>` : ''}
<section class="card-block"><h2>${won_ ? '결과 한눈에' : '물건 정보'}</h2><dl class="rs-tbl">${rows.map((x) => `<dt>${esc(x[0])}</dt><dd>${esc(x[1])}</dd>`).join('')}</dl>${a.ad ? `<p class="muted small">주소: ${esc(a.ad)}</p>` : ''}</section>
<section class="card-block">
<h2>지금 진행 중인 비슷한 물건</h2>${won_ ? '<p class="muted small">이 결과를 참고해서 입찰가를 생각해 보세요.</p>' : ''}
<div class="cl-sim" id="clSim">${recHtml || '<p class="muted small">불러오는 중…</p>'}</div>
<div class="cl-acts">
<a class="btn-primary" href="${G ? `/?q=${encodeURIComponent(kw)}` : '/realestate'}">${G ? '비슷한 물건 더 보기' : '진행 중인 부동산 보기'}</a>
${won_ && r[3] ? `<a class="btn-outline" href="/results/${esc(String(r[3]).slice(0, 7))}">${+String(r[3]).slice(5, 7)}월 낙찰 결과 더 보기</a>` : ''}
${SD_SLUG[SD_SHORT(sd)] ? `<a class="btn-outline" href="/results/${SD_SLUG[SD_SHORT(sd)]}">${esc(SD_SHORT(sd))} 낙찰 결과 모아보기</a>` : ''}
<a class="btn-outline" href="/results">낙찰 결과 전체 (달별·지역별)</a>
</div>
</section>
<p class="disclaimer">결과는 공개 자료를 정리한 참고 정보예요. 정확한 내용은 온비드에서 확인하세요.<br><a href="/">공매24 홈</a> · <a href="/about">사이트 소개</a> · <a href="/contact">문의·삭제 요청</a> · <a href="/terms">이용약관·면책</a> · <a href="/privacy">개인정보처리방침</a></p>
<p class="src-note">데이터 출처: 공공데이터포털(data.go.kr) · 한국자산관리공사(캠코) 온비드 OpenAPI · 국토교통부 실거래가 공개자료<br>물건 사진 출처: 한국자산관리공사 온비드(onbid.co.kr) 공고 원문</p>
</div>
<script>
(function(){
  var cat=${JSON.stringify(cat || '')}, sub=${JSON.stringify(sub || '')}, sd=${JSON.stringify(sd || '')}, min=${Number(min) || 0};
  function w(n){if(!n)return'';var e=Math.floor(n/1e8),m=Math.round(n%1e8/1e4);return(e?e.toLocaleString('ko-KR')+'억'+(m?' ':''):'')+(m?m.toLocaleString('ko-KR')+'만':'')+'원';}
  var box=document.getElementById('clSim');
  if(!box||box.querySelector('.cl-card'))return; // 빌드가 미리 그린 목록이 있으면 그대로 두어요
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
<script>try{if(!/bot|crawl|spider/i.test(navigator.userAgent)&&navigator.sendBeacon)navigator.sendBeacon('/api/feedback',new Blob([JSON.stringify({kind:'ev',ev:'result:view'})],{type:'application/json'}))}catch(e){}</script>
<script src="/lang.js" defer></script>
<script src="/feedback.js" defer></script>
</body></html>`;
  const h = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=600' };
  if (!index) h['X-Robots-Tag'] = 'noindex';
  // 낙찰 결과는 계속 남는 페이지(200), 결과가 없거나 유찰이면 검색에서는 빼요
  // 낙찰됐지만 내용이 적은 결과 페이지는 200으로 열고 검색에서만 빼요(noindex)
  return new Response(html, { status: index || won_ || nx || !r ? 200 : 410, headers: h });
}

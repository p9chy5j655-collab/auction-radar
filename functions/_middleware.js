// 예전 주소(auction-radar-fg9.pages.dev 같은 *.pages.dev)와 www.gongmae24.com으로 들어온 요청은
// 대표 주소(https://gongmae24.com)로 301 이동시켜요.
// 검색엔진 평가·유입이 한 도메인에 모이게 하는 것이 목적이고, 경로와 쿼리스트링은 그대로 유지해요.
// 12-15: www.gongmae24.com이 같은 화면을 200으로 그대로 보여 줘서, 구글이 같은 페이지를 두 주소로 보고
// '중복 페이지(Google에서 다른 표준을 선택함)'·'표준이 없는 중복 페이지'로 분류하던 것을 막아요.
// gongmae24.com·로컬 개발 주소는 손대지 않아 반복 이동(무한 리다이렉트)이 생기지 않아요.
const CANONICAL_ORIGIN = 'https://gongmae24.com';

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const host = url.hostname.toLowerCase();
  // 2026-12-20: 부동산 화면이 첫 화면(/)이 됐어요. 예전 /realestate 주소는 쿼리를 유지한 채 /로 보내요.
  const p = url.pathname.replace(/\/+$/, '');
  if (p === '/realestate' || p === '/realestate.html') {
    return new Response(null, { status: 301, headers: { Location: (host.endsWith('.pages.dev') || host === 'www.gongmae24.com' ? CANONICAL_ORIGIN : '') + '/' + url.search + url.hash, 'Cache-Control': 'public, max-age=86400' } });
  }
  if (!host.endsWith('.pages.dev') && host !== 'www.gongmae24.com') return context.next();
  return new Response(null, {
    status: 301,
    headers: {
      Location: CANONICAL_ORIGIN + url.pathname + url.search,
      'Cache-Control': 'public, max-age=86400',
      'X-Robots-Tag': 'noindex'
    }
  });
}

// 예전 주소(auction-radar-fg9.pages.dev 같은 *.pages.dev)로 들어온 요청은
// 대표 주소(https://gongmae24.com)로 301 이동시켜요.
// 검색엔진 평가·유입이 한 도메인에 모이게 하는 것이 목적이고, 경로와 쿼리스트링은 그대로 유지해요.
// gongmae24.com·www.gongmae24.com·로컬 개발 주소는 손대지 않아 반복 이동(무한 리다이렉트)이 생기지 않아요.
const CANONICAL_ORIGIN = 'https://gongmae24.com';

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const host = url.hostname.toLowerCase();
  if (!host.endsWith('.pages.dev')) return context.next();
  return new Response(null, {
    status: 301,
    headers: {
      Location: CANONICAL_ORIGIN + url.pathname + url.search,
      'Cache-Control': 'public, max-age=86400',
      'X-Robots-Tag': 'noindex'
    }
  });
}

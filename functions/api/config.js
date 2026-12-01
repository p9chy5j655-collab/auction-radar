// 화면에서 쓰는 공개 값만 내려줘요 (카카오 지도 JavaScript 키, 웹 푸시 VAPID 공개키).
// 비밀 값(카카오 REST 키, VAPID 비밀키, 발송 비밀번호)은 여기서 절대 내보내지 않아요.
export async function onRequestGet(context) {
  const { env } = context;
  const body = {
    ok: true,
    kakaoJsKey: env.KAKAO_JS_KEY || '',
    vapidPublicKey: env.VAPID_PUBLIC_KEY || '',
    pushReady: !!(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && env.PUSH_SUBS),
    emailReady: !!(env.RESEND_API_KEY && env.PUSH_SUBS)
  };
  return new Response(JSON.stringify(body), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=600',
      'Access-Control-Allow-Origin': '*'
    }
  });
}

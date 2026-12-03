// 접속 지역(시·도)만 알려 줘요. Cloudflare가 접속 주소로 대략 판단한 값이고, 저장하지 않아요.
// 휴대폰 데이터 접속은 실제와 다를 수 있어서 화면에서 '지역 바꾸기'를 함께 보여 줘요.
const SD = {
  '11': '서울특별시', '26': '부산광역시', '27': '대구광역시', '28': '인천광역시', '29': '전남광주통합특별시', '30': '대전광역시', '31': '울산광역시',
  '50': '세종특별자치시', '41': '경기도', '42': '강원특별자치도', '51': '강원특별자치도', '43': '충청북도', '44': '충청남도', '45': '전북특별자치도',
  '52': '전북특별자치도', '46': '전남광주통합특별시', '47': '경상북도', '48': '경상남도', '49': '제주특별자치도'
};
export function onRequestGet({ request }) {
  const cf = request.cf || {};
  const code = String(cf.regionCode || '').replace(/^KR-/, '');
  const sd = cf.country === 'KR' ? SD[code] || '' : '';
  return new Response(JSON.stringify({ sd }), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store' } });
}

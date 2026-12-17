// 애드센스 설정(config/ads.json)을 읽어 사이트에 넣을 조각을 만들어요.
// - client만 있으면: 모든 페이지 <head>에 애드센스 코드 + ads.txt (심사·사이트 확인용, 광고 단위는 아직 없음)
// - enabled + 광고 단위 ID가 있으면: 정해 둔 자리(<!--AD:이름-->)에 '광고' 표시와 함께 광고 단위
// 광고는 버튼 바로 옆에 두지 않고(실수 클릭 방지), 자리 높이를 미리 잡아 화면이 밀리지 않게 해요.
import fs from 'node:fs/promises';
import path from 'node:path';

export async function loadAds(ROOT) {
  try {
    const c = JSON.parse(await fs.readFile(path.join(ROOT, 'config', 'ads.json'), 'utf8'));
    const client = /^ca-pub-\d{10,20}$/.test(String(c.client || '').trim()) ? String(c.client).trim() : '';
    return { client, enabled: !!(client && c.enabled), slots: c.slots || {} };
  } catch { return { client: '', enabled: false, slots: {} }; }
}
export function adHead(ads) {
  return ads.client ? `<meta name="google-adsense-account" content="${ads.client}">\n<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ads.client}" crossorigin="anonymous"></script>` : '';
}
export function adsTxt(ads) {
  return ads.client ? `google.com, ${ads.client.replace(/^ca-/, '')}, DIRECT, f08c47fec0942fa0\n` : '';
}
export function adUnit(ads, name) {
  const slot = String((ads.slots || {})[name] || '').trim();
  if (!ads.enabled || !/^\d{6,20}$/.test(slot)) return '';
  return `<aside class="ad-slot" aria-label="광고"><span class="ad-label">광고</span><ins class="adsbygoogle" style="display:block" data-ad-client="${ads.client}" data-ad-slot="${slot}" data-ad-format="auto" data-full-width-responsive="true"></ins><script>(adsbygoogle=window.adsbygoogle||[]).push({});</script></aside>`;
}
// HTML 한 장에 애드센스 조각을 넣어요 (head 코드, 표시 자리 교체, 가이드는 본문 중간에 자리 하나)
export function applyAds(ads, html, rel) {
  let h = html;
  if (ads.client && !h.includes('adsbygoogle.js')) h = h.replace(/<\/head>/i, adHead(ads) + '\n</head>');
  const mid = /^guides\/(?!index)/.test(rel) ? 'guide_mid' : /^stats\//.test(rel) ? 'stats_mid' : '';
  if (mid && !h.includes(`<!--AD:${mid}-->`)) {
    let n = 0; h = h.replace(/<h2/g, (m) => (++n === 3 ? `<!--AD:${mid}-->\n<h2` : m));
  }
  return h.replace(/<!--AD:([a-z_]+)-->/g, (m, name) => adUnit(ads, name));
}

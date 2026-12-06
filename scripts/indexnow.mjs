// IndexNow: 새로 생긴 페이지와 사라진(마감) 페이지를 네이버·빙 등에 바로 알려요.
// 검색로봇이 찾아오길 기다리지 않아서 색인이 빨라져요. (구글은 IndexNow를 쓰지 않아 서치콘솔 사이트맵으로 알려요)
// 한 번 알린 주소는 .cache/indexnow.json 에 적어 두고 다시 보내지 않아요.
import fs from 'node:fs/promises';
import path from 'node:path';

const KEY = 'cdec868b1b4c42c4aa3f6fb84d50d6f1';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const RAW = (process.env.SITE_URL || '').trim().replace(/\/$/, '');
const SITE = RAW && !RAW.includes('.pages.dev') ? RAW : 'https://gongmae24.com';
const host = new URL(SITE).hostname;
const ENDPOINTS = ['https://api.indexnow.org/indexnow', 'https://searchadvisor.naver.com/indexnow'];

const locsOf = (x) => [...x.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&'));
const xml = await fs.readFile(path.join(ROOT, 'dist', 'sitemap.xml'), 'utf8');
let now = locsOf(xml);
// 사이트맵이 인덱스면 안에 든 사이트맵 파일들을 펼쳐서 실제 페이지 주소를 모아요
if (/<sitemapindex/.test(xml)) {
  const all = [];
  for (const u of now) {
    const rel = new URL(u).pathname.replace(/^\//, '');
    try { all.push(...locsOf(await fs.readFile(path.join(ROOT, 'dist', rel), 'utf8'))); } catch { /* 없는 파일은 건너뜀 */ }
  }
  now = all;
}
const file = path.join(ROOT, '.cache', 'indexnow.json');
let sent = {};
try { sent = JSON.parse(await fs.readFile(file, 'utf8')); } catch { /* 처음 */ }
const day = Math.floor(Date.now() / 864e5);
const nowSet = new Set(now);
const fresh = now.filter((u) => !sent[u]);
const gone = Object.keys(sent).filter((u) => !nowSet.has(u));
// 첫 화면·목록·낙찰 통계는 매일 한 번 다시 알려요 (내용이 매시간·매일 바뀌어요)
const daily = [SITE + '/', SITE + '/realestate', SITE + '/report', SITE + '/c/', SITE + '/stats/', SITE + '/stats/weekly', SITE + '/guides/'].filter((u) => sent[u] && sent[u] < day);
const list = [...new Set([...daily, ...fresh, ...gone])].slice(0, 9500);
if (!list.length) { console.log('[indexnow] 새로 알릴 주소 없음'); process.exit(0); }

let ok = false;
for (const ep of ENDPOINTS) {
  try {
    const r = await fetch(ep, { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ host, key: KEY, keyLocation: `${SITE}/${KEY}.txt`, urlList: list }) });
    console.log(`[indexnow] ${ep} → ${r.status} (${list.length}개: 새 ${fresh.length}, 마감 ${gone.length}, 매일 ${daily.length})`);
    if (r.status === 200 || r.status === 202) ok = true;
  } catch (e) { console.log(`[indexnow] ${ep} 실패: ${e.message}`); }
}
if (ok) {
  for (const u of list) { if (nowSet.has(u)) sent[u] = day; else delete sent[u]; }
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(sent));
}

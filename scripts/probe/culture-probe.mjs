// 임시 조사(2026-12-03): 한국문화정보원 한눈에보는문화정보 양 재기. 키는 출력하지 않는다.
const key = process.env.DATA_GO_KR_KEY;
if (!key) { console.log('키 없음'); process.exit(1); }
const B = 'https://apis.data.go.kr/B553457/cultureinfo/';
const tag = (x, t) => { const m = x.match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`)); return m ? m[1].trim() : ''; };
async function get(fn, p) {
  const u = B + fn + '?serviceKey=' + encodeURIComponent(key) + '&' + new URLSearchParams(p);
  const r = await fetch(u); return r.text();
}
const base = { PageNo: '1', numOfrows: '5', from: '20261201', to: '20261214' };
for (const [fn, extra] of [['period2', {}], ['area2', { sido: '경기' }], ['area2', { sido: '경기도' }], ['realm2', {}]]) {
  const t = await get(fn, { ...base, ...extra });
  console.log('=== RAW', fn, JSON.stringify(extra), '\n', t.slice(0, 2500));
}
// 전부 받아 세기
const all = [];
for (let pg = 1; pg <= 60; pg++) {
  const t = await get('period2', { PageNo: String(pg), numOfrows: '100', from: '20261201', to: '20261214' });
  const items = t.split('<item>').slice(1).map((s) => s.split('</item>')[0]);
  if (pg === 1) console.log('totalCount', tag(t, 'totalCount'), 'resultCode', tag(t, 'resultCode'), tag(t, 'resultMsg'));
  for (const s of items) all.push({ title: tag(s, 'title'), start: tag(s, 'startDate'), end: tag(s, 'endDate'), place: tag(s, 'place'), realm: tag(s, 'realmName'), area: tag(s, 'area'), sigungu: tag(s, 'sigungu'), x: tag(s, 'gpsX'), y: tag(s, 'gpsY') });
  if (items.length < 100) break;
}
console.log('받은 건수', all.length);
const cnt = (f) => { const m = {}; for (const a of all) { const k = f(a); m[k] = (m[k] || 0) + 1; } return Object.entries(m).sort((a, b) => b[1] - a[1]); };
console.log('시도별', JSON.stringify(cnt((a) => a.area)));
for (const sd of ['서울', '경기', '인천']) console.log(sd, '시군구별', JSON.stringify(cnt((a) => a.area.startsWith(sd) ? a.sigungu : null).filter(([k]) => k !== 'null')));
console.log('분야', JSON.stringify(cnt((a) => a.realm)));
console.log('좌표 있음', all.filter((a) => a.x && a.y).length);
console.log('제목 중복', all.length - new Set(all.map((a) => a.title + a.place)).size);
for (const sd of ['경기', '인천']) for (const a of all.filter((a) => a.area.startsWith(sd)).slice(0, 8)) console.log('예', sd, a.sigungu, '|', a.title, '|', a.place, '|', a.start, '~', a.end, '|', a.realm);

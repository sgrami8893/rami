// 지금 문 연 병원·의원 자료 확인(국립중앙의료원 병·의원 목록, 약국과 같은 서비스).
// 실행: node probe-hosp.mjs  (C:\Users\ksin0\Documents\rami\.env 의 DATA_GO_KR_KEY 사용, 키는 출력하지 않음)
import { writeFileSync } from 'node:fs';

const KEY = (process.env.DATA_GO_KR_KEY ?? '').trim();
if (!KEY) { console.log('DATA_GO_KR_KEY 없음'); process.exit(1); }
const K = /%[0-9A-Fa-f]{2}/.test(KEY) ? KEY : encodeURIComponent(KEY);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tag = (x, t) => { const m = new RegExp(`<${t}>([^<]*)</${t}>`).exec(x); return m ? m[1].trim() : ''; };
const rows = [];
for (const sido of ['서울특별시', '경기도', '인천광역시']) {
  for (let p = 1; ; p++) {
    const url = `https://apis.data.go.kr/B552657/HsptlAsembySearchService/getHsptlMdcncListInfoInqire?serviceKey=${K}&Q0=${encodeURIComponent(sido)}&pageNo=${p}&numOfRows=1000`;
    let x = '';
    for (let t = 0; t < 5; t++) { try { x = await (await fetch(url)).text(); if (x.includes('<item>') || x.includes('totalCount')) break; } catch {} await sleep(1500); }
    const items = x.split('<item>').slice(1);
    if (p === 1) console.log(sido, 'totalCount', tag(x, 'totalCount'), items.length ? '' : x.slice(0, 300).replace(KEY, '***'));
    for (const it of items) {
      const d = []; for (let i = 1; i <= 8; i++) d.push([tag(it, `dutyTime${i}s`), tag(it, `dutyTime${i}c`)]);
      rows.push({ id: tag(it, 'hpid'), n: tag(it, 'dutyName'), div: tag(it, 'dutyDivNam'), addr: tag(it, 'dutyAddr'), tel: tag(it, 'dutyTel1'), lat: +tag(it, 'wgs84Lat'), lng: +tag(it, 'wgs84Lon'), er: tag(it, 'dutyEryn'), d });
    }
    if (items.length < 1000) break;
    await sleep(200);
  }
}
const n = rows.length, c = (f) => rows.filter(f).length;
const late = (r) => r.d.slice(0, 5).some(([, e]) => +e >= 2100);
const S = {
  total: n, coords: c((r) => r.lat > 30), anyHours: c((r) => r.d.some(([s]) => s)),
  weekdayLate21: c(late), sat: c((r) => r.d[5][0]), satAfternoon: c((r) => +r.d[5][1] >= 1500), sun: c((r) => r.d[6][0]), holiday: c((r) => r.d[7][0]),
  byDiv: Object.fromEntries([...rows.reduce((m, r) => m.set(r.div, (m.get(r.div) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1])),
};
console.log(JSON.stringify(S, null, 1));
writeFileSync('hosp-summary.json', JSON.stringify(S, null, 1));
writeFileSync('hosp-rows.json', JSON.stringify(rows));
console.log('저장: hosp-summary.json, hosp-rows.json', rows.length);

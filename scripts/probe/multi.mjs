// 임시: 공공시설개방(수도권) 요약 + 수영장 다시
const D = (process.env.DATA_GO_KR_KEY ?? '').trim();
const DK = /%[0-9A-Fa-f]{2}/.test(D) ? D : encodeURIComponent(D);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rows = [];
for (let p = 1; p < 60; p++) {
  let j = null;
  for (let t = 0; t < 4 && !j; t++) { try { j = await (await fetch(`https://api.data.go.kr/openapi/tn_pubr_public_pblfclt_opn_info_api?serviceKey=${DK}&type=json&pageNo=${p}&numOfRows=1000`)).json(); } catch { await sleep(2000); } }
  const it = j?.response?.body?.items ?? j?.body?.items ?? []; const arr = Array.isArray(it) ? it : it.item ?? [];
  if (p === 1) console.log('total', j?.response?.body?.totalCount ?? j?.body?.totalCount);
  rows.push(...arr); if (arr.length < 1000) break;
}
const metro = rows.filter((r) => /^(서울|경기|인천)/.test(r.rdnmadr || r.lnmadr || ''));
const cnt = (a, f) => Object.fromEntries([...a.reduce((m, r) => m.set(f(r), (m.get(f(r)) ?? 0) + 1), new Map())].sort((x, y) => y[1] - x[1]).slice(0, 30));
console.log(JSON.stringify({ all: rows.length, metro: metro.length, coords: metro.filter((r) => +r.latitude > 30).length, sido: cnt(metro, (r) => (r.rdnmadr || r.lnmadr).slice(0, 2)), type: cnt(metro, (r) => r.openFcltyType), sbscr: cnt(metro, (r) => r.sbscrptnMthSe), home: metro.filter((r) => r.homepageUrl).length, sgg: cnt(metro, (r) => (r.rdnmadr || r.lnmadr).split(' ').slice(0, 2).join(' ')) }));
console.log(metro.slice(0, 15).map((r) => [r.openFcltyNm, r.openFcltyType, r.weekdayOperOpenHhmm + '-' + r.weekdayOperColseHhmm, r.pchrgUseYn, r.sbscrptnMthSe, r.homepageUrl, r.referenceDate].join(' | ')).join('\n'));
for (let t = 0; t < 3; t++) {
  const r = await fetch(`https://apis.data.go.kr/1741000/swimming_pools/info?serviceKey=${DK}&pageNo=1&numOfRows=3&returnType=json`); const x = await r.text();
  console.log(`== 수영장 HTTP ${r.status}\n${x.replaceAll(D, '***').slice(0, 2500)}`); if (r.status === 200) break; await sleep(5000);
}

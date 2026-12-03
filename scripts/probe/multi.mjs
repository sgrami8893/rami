// 임시: 수영장(수도권·영업중) 요약
const D = (process.env.DATA_GO_KR_KEY ?? '').trim();
const DK = /%[0-9A-Fa-f]{2}/.test(D) ? D : encodeURIComponent(D);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rows = [];
for (let p = 1; p < 10; p++) {
  let j = null;
  for (let t = 0; t < 6 && !j; t++) { try { const r = await fetch(`https://apis.data.go.kr/1741000/swimming_pools/info?serviceKey=${DK}&pageNo=${p}&numOfRows=500&returnType=json`); if (r.status === 200) j = await r.json(); else await sleep(4000); } catch { await sleep(4000); } }
  const it = j?.response?.body?.items?.item ?? []; rows.push(...it); if (it.length < 500) break;
}
const addr = (r) => r.ROAD_NM_ADDR || r.LOTNO_ADDR || '';
const m = rows.filter((r) => /^(서울|경기|인천)/.test(addr(r)));
const open = m.filter((r) => r.SALS_STTS_CD === '01');
const cnt = (a, f) => Object.fromEntries([...a.reduce((mm, r) => mm.set(f(r), (mm.get(f(r)) ?? 0) + 1), new Map())].sort((x, y) => y[1] - x[1]).slice(0, 40));
console.log(JSON.stringify({ all: rows.length, metro: m.length, open: open.length, coords: open.filter((r) => r.CRD_INFO_X).length, pub: cnt(open, (r) => r.PBP_SE_NM), sido: cnt(open, (r) => addr(r).slice(0, 2)), sgg: cnt(open, (r) => addr(r).split(' ').slice(0, 2).join(' ')) }));
console.log(open.slice(0, 40).map((r) => `${r.PBP_SE_NM} | ${r.BPLC_NM} | ${addr(r).slice(0, 30)} | ${r.LCPMT_YMD}`).join('\n'));

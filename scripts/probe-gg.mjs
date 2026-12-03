// 임시(병합 전 지움): 경기데이터드림 체육시설·반려견 놀이터 양 세기. 키는 출력하지 않음
const KEY = (process.env.GG_KEY ?? '').trim();
if (!KEY) { console.log('GG_KEY 없음'); process.exit(1); }
const hide = (s) => String(s).split(KEY).join('***');
for (const svc of ['PubPhstFtM', 'OTHERHALFANIENTPARK', 'TBGGPHSTRNFACLTM']) {
  const rows = [];
  for (let p = 1; p <= 50; p++) {
    const t = await (await fetch(`https://openapi.gg.go.kr/${svc}?KEY=${KEY}&Type=json&pIndex=${p}&pSize=1000`)).text();
    let j; try { j = JSON.parse(t); } catch { console.log(svc, 'not json', hide(t.slice(0, 200))); break; }
    const blk = j[svc];
    if (!blk) { console.log(svc, hide(JSON.stringify(j).slice(0, 300))); break; }
    if (p === 1) console.log(svc, 'head', JSON.stringify(blk[0]));
    const r = blk[1]?.row ?? []; rows.push(...r);
    if (r.length < 1000) break;
  }
  if (!rows.length) continue;
  const cnt = (k) => Object.fromEntries([...rows.reduce((m, r) => m.set(r[k], (m.get(r[k]) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1]));
  const xy = rows.filter((r) => +(r.REFINE_WGS84_LAT ?? r.LAT ?? 0) > 33).length;
  console.log(`\n== ${svc} total ${rows.length}, coords ${xy}`);
  console.log('keys', Object.keys(rows[0]).join(','));
  console.log('sample', JSON.stringify(rows[0]));
  console.log('sample2', JSON.stringify(rows[Math.floor(rows.length / 2)]));
  console.log('bySigun', JSON.stringify(cnt('SIGUN_NM')));
  for (const k of ['FACLT_DIV_NM', 'FACLT_KIND_NM', 'INDUTYPE_NM', 'DATA_STD_DE', 'BIZPLC_NM']) if (k in rows[0] && k !== 'BIZPLC_NM') console.log(k, JSON.stringify(cnt(k)).slice(0, 2500));
}

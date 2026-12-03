// 임시(병합 전 지움): 경기데이터드림 체육시설·반려견 놀이터 양 세기. 키는 출력하지 않음
const KEY = (process.env.GG_KEY ?? '').trim();
if (!KEY) { console.log('GG_KEY 없음'); process.exit(1); }
const hide = (s) => String(s).split(KEY).join('***');
for (const svc of ['TBGGPHSTRNFACLTM']) {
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
  const pub = rows.filter((r) => r.FACLT_DIV_NM === '공공' && r.FACLT_STATE_NM === '정상운영');
  const pc = (arr, k) => Object.fromEntries([...arr.reduce((m, r) => m.set(r[k], (m.get(r[k]) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1]));
  const okxy = pub.filter((r) => +r.REFINE_WGS84_LAT > 33);
  const main = okxy.filter((r) => /체육관|수영장|테니스|축구|풋살|게이트볼|파크골프|야구|간이운동장|롤러|빙상|국궁|씨름|육상|기타체육시설/.test(r.INDUTYPE_NM ?? ''));
  console.log('PUB state', JSON.stringify(pc(rows.filter((r) => r.FACLT_DIV_NM === '공공'), 'FACLT_STATE_NM')));
  console.log('PUB ok', pub.length, 'xy', okxy.length, 'sports', main.length);
  console.log('PUB bySigungu', JSON.stringify(pc(main, 'SIGNGU_NM')));
  console.log('PUB gym+pool bySigungu', JSON.stringify(pc(main.filter((r) => /체육관|수영장/.test(r.INDUTYPE_NM)), 'SIGNGU_NM')));
  console.log('PUB kinds', JSON.stringify(pc(main, 'INDUTYPE_NM')));
  console.log('PUB upd years', JSON.stringify(pc(pub.map((r) => ({ y: (r.UPD_DTM ?? '').slice(0, 4) })), 'y')));
  console.log('PUB homepage', pub.filter((r) => r.FACLT_HMPG_ADDR).length, 'tel', pub.filter((r) => r.FACLT_TELNO).length, 'livelh', JSON.stringify(pc(pub, 'LIVELH_OPENPUBL_YN')));
  console.log('PUB sido', JSON.stringify(pc(rows, 'SIDO_NM')));
  const cnt = (k) => Object.fromEntries([...rows.reduce((m, r) => m.set(r[k], (m.get(r[k]) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1]));
  const xy = rows.filter((r) => +(r.REFINE_WGS84_LAT ?? r.LAT ?? 0) > 33).length;
  console.log(`\n== ${svc} total ${rows.length}, coords ${xy}`);
  console.log('keys', Object.keys(rows[0]).join(','));
  console.log('sample', JSON.stringify(rows[0]));
  console.log('sample2', JSON.stringify(rows[Math.floor(rows.length / 2)]));
  console.log('bySigun', JSON.stringify(cnt('SIGUN_NM')));
  for (const k of ['FACLT_DIV_NM', 'FACLT_KIND_NM', 'INDUTYPE_NM', 'DATA_STD_DE', 'BIZPLC_NM']) if (k in rows[0] && k !== 'BIZPLC_NM') console.log(k, JSON.stringify(cnt(k)).slice(0, 2500));
}

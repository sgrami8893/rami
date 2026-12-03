// 임시 조사(2026-12-03): 서울 공공예약 중 '프로그램'(시설 대관 말고) 구별 양. 키는 출력하지 않는다.
const K = process.env.SEOUL_KEY; if (!K) { console.log('키 없음'); process.exit(1); }
const S = (svc, a, b) => fetch(`http://openapi.seoul.go.kr:8088/${K}/json/${svc}/${a}/${b}/`).then((r) => r.json());
async function all(svc) { const out = []; for (let a = 1; a < 40000; a += 1000) { const j = await S(svc, a, a + 999); const o = j[svc]; if (!o) break; out.push(...o.row); if (o.row.length < 1000) break; } return out; }
const cnt = (arr, f) => { const m = {}; for (const a of arr) { const k = f(a); m[k] = (m[k] || 0) + 1; } return Object.entries(m).sort((a, b) => b[1] - a[1]); };
const d = (s) => (s || '').slice(0, 10);
let rv = [];
for (const s of ['ListPublicReservationCulture', 'ListPublicReservationEducation']) rv.push(...(await all(s)).map((x) => ({ ...x, _s: s })));
const prog = rv.filter((a) => a.SVCSTATNM === '접수중' && a.MINCLASSNM !== '서울형키즈카페');
const fresh = prog.filter((a) => d(a.RCPTBGNDT) >= '2026-11-26');
const free = prog.filter((a) => a.PAYATNM === '무료');
console.log('프로그램 접수중', prog.length, '무료', free.length, '최근 7일 새로 접수 시작', fresh.length);
console.log('구별 접수중', JSON.stringify(cnt(prog, (a) => a.AREANM)));
console.log('구별 무료', JSON.stringify(cnt(free, (a) => a.AREANM)));
console.log('구별 새로', JSON.stringify(cnt(fresh, (a) => a.AREANM)));
console.log('종류', JSON.stringify(cnt(prog, (a) => a.MINCLASSNM)));
for (const a of fresh.filter((a) => a.AREANM === '마포구' || a.AREANM === '노원구').slice(0, 12)) console.log('RV', JSON.stringify({ g: a.AREANM, n: a.SVCNM, p: a.PLACENM, c: a.MINCLASSNM, f: a.PAYATNM, rb: d(a.RCPTBGNDT), re: d(a.RCPTENDDT), ub: d(a.SVCOPNBGNDT), ue: d(a.SVCOPNENDDT), t: a.USETGTINFO, x: a.X, y: a.Y }));

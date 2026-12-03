// 임시 조사(2026-12-03): 서울 동네 소식 자료 양 재기. 키는 출력하지 않는다.
const K = process.env.SEOUL_KEY; if (!K) { console.log('키 없음'); process.exit(1); }
const S = (svc, a, b, extra = '') => fetch(`http://openapi.seoul.go.kr:8088/${K}/json/${svc}/${a}/${b}/${extra}`).then((r) => r.json());
async function all(svc) { const out = []; for (let a = 1; a < 40000; a += 1000) { const j = await S(svc, a, a + 999); const o = j[svc]; if (!o) { console.log(svc, JSON.stringify(j).slice(0, 200)); break; } out.push(...o.row); if (o.row.length < 1000) break; } return out; }
const W0 = '2026-12-07', W1 = '2026-12-13';
const cnt = (arr, f) => { const m = {}; for (const a of arr) { const k = f(a); if (k == null) continue; m[k] = (m[k] || 0) + 1; } return Object.entries(m).sort((a, b) => b[1] - a[1]); };
const ev = await all('culturalEventInfo');
const d = (s) => (s || '').slice(0, 10);
const days = (a) => (new Date(d(a.END_DATE)) - new Date(d(a.STRTDATE))) / 864e5;
const wk = ev.filter((a) => d(a.STRTDATE) <= W1 && d(a.END_DATE) >= W0);
const wkShort = wk.filter((a) => days(a) <= 31);
const wkFree = wkShort.filter((a) => a.IS_FREE === '무료');
console.log('문화행사 전체', ev.length, '다음 주 걸침', wk.length, '31일 이하', wkShort.length, '무료', wkFree.length);
console.log('구별(31일 이하·무료)', JSON.stringify(cnt(wkFree, (a) => a.GUNAME)));
console.log('구별(31일 이하 전체)', JSON.stringify(cnt(wkShort, (a) => a.GUNAME)));
console.log('분류', JSON.stringify(cnt(wkFree, (a) => a.CODENAME)));
console.log('주최', JSON.stringify(cnt(wkFree, (a) => a.ORG_NAME).slice(0, 10)));
for (const g of ['마포구', '관악구', '노원구']) for (const a of wkFree.filter((a) => a.GUNAME === g).slice(0, 8)) console.log('EV', JSON.stringify({ g, t: a.TITLE, p: a.PLACE, c: a.CODENAME, s: d(a.STRTDATE), e: d(a.END_DATE), tm: a.PRO_TIME, lat: a.LAT, lng: a.LOT, u: a.HMPG_ADDR, who: a.USE_TRGT }));
let rv = [];
for (const s of ['ListPublicReservationCulture', 'ListPublicReservationEducation', 'ListPublicReservationSport', 'ListPublicReservationInstitution']) { const r = await all(s); console.log(s, r.length); rv.push(...r.map((x) => ({ ...x, _s: s }))); }
const open = rv.filter((a) => a.SVCSTATNM === '접수중');
console.log('예약 접수중', open.length, '무료', open.filter((a) => a.PAYATNM === '무료').length);
console.log('예약 접수중 구별', JSON.stringify(cnt(open, (a) => a.AREANM)));
console.log('예약 종류', JSON.stringify(cnt(open, (a) => a._s.replace('ListPublicReservation', '') + '/' + a.MINCLASSNM).slice(0, 25)));
for (const g of ['마포구', '관악구']) for (const a of open.filter((a) => a.AREANM === g && a._s !== 'ListPublicReservationInstitution').slice(0, 10)) console.log('RV', JSON.stringify({ g, n: a.SVCNM, p: a.PLACENM, c: a.MINCLASSNM, f: a.PAYATNM, rb: d(a.RCPTBGNDT), re: d(a.RCPTENDDT), ub: d(a.SVCOPNBGNDT), ue: d(a.SVCOPNENDDT), x: a.X, y: a.Y, u: a.SVCURL }));
const acc = [];
for (let a = 1; a < 5000; a += 1000) { const t = await fetch(`http://openapi.seoul.go.kr:8088/${K}/xml/AccInfo/${a}/${a + 999}/`).then((r) => r.text()); const rows = t.split('<row>').slice(1); const g = (s, k) => (s.match(new RegExp(`<${k}>([\\s\\S]*?)</${k}>`)) || [])[1] || ''; for (const r of rows) acc.push({ s: g(r, 'occr_date'), e: g(r, 'exp_clr_date'), ty: g(r, 'acc_type'), x: g(r, 'grs80tm_x'), y: g(r, 'grs80tm_y'), info: g(r, 'acc_info').replace(/&#13;/g, ' ').slice(0, 140) }); if (rows.length < 1000) break; }
const dd = (s) => (new Date(s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6, 8)) - new Date('2026-12-03')) / 864e5;
const longAcc = acc.filter((a) => a.e && dd(a.e) >= 3);
console.log('돌발 전체', acc.length, '3일 넘게 남음', longAcc.length, '종류', JSON.stringify(cnt(acc, (a) => a.ty)));
for (const a of longAcc.slice(0, 25)) console.log('ACC', JSON.stringify(a));

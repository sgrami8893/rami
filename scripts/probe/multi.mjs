// 임시: 서울 공공예약 체육시설 전체 요약
const S = (process.env.SEOUL_KEY ?? '').trim();
const rows = [];
for (let a = 1; a <= 2000; a += 1000) {
  const j = await (await fetch(`http://openapi.seoul.go.kr:8088/${S}/json/ListPublicReservationSport/${a}/${a + 999}/`)).json();
  rows.push(...(j.ListPublicReservationSport?.row ?? []));
}
const cnt = (f) => Object.fromEntries([...rows.reduce((m, r) => m.set(f(r), (m.get(f(r)) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1]));
const places = new Set(rows.map((r) => r.PLACENM + '|' + r.AREANM));
console.log(JSON.stringify({ n: rows.length, places: places.size, coords: rows.filter((r) => +r.Y > 30).length, type: cnt((r) => r.MINCLASSNM), state: cnt((r) => r.SVCSTATNM), pay: cnt((r) => r.PAYATNM), gu: cnt((r) => r.AREANM), gubun: cnt((r) => r.GUBUN) }, null, 0));
console.log(rows.slice(0, 40).map((r) => `${r.AREANM} ${r.MINCLASSNM} ${r.PLACENM} / ${r.SVCNM} / ${r.SVCSTATNM}`).join('\n'));

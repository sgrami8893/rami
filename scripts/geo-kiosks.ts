// 무인민원발급기 좌표 붙이기(2026-11-30 사용자 승인). 원천 자료에 좌표가 없어서 도로명주소로 건물 중심 좌표를 찾는다.
// 사용(국내 PC, .cache/juso/ 에 주소정보 내비게이션용DB를 풀어 둔 상태): npm run geo-kiosks
//   → src/data/kiosk-geo.json ({ 도로명주소: [위도, 경도] }) 저장. 이 파일만 올리면 된다(kiosks.json은 그대로, 자료를 새로 받아도 좌표 유지).
//   → 못 찾은 곳은 scripts/fixtures/out/kiosk-geo-miss.json 에 이유와 함께.
// VWorld 지오코더는 쓰지 않는다(받은 결과 저장 금지 약관). 좌표는 건물 가운데(층·출입구 아님).
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { loadRoadGeo, loadJusoGeo, parseJibunAddress, parseRoadAddress, placeKey, sidoCode } from './lib/juso-geo.ts';
import { LAWD } from './lib/rent-lawd.ts';

const JUSO = '.cache/juso', OUT = 'src/data/kiosk-geo.json', MISS = 'scripts/fixtures/out/kiosk-geo-miss.json';
type K = { id: string; name: string; roadAddress: string | null; lat: number | null; lng: number | null };
const ks = JSON.parse(await readFile('src/data/kiosks.json', 'utf8')) as K[];
console.log(`무인발급기 ${ks.length.toLocaleString('ko-KR')}곳, 주소정보 읽는 중(${JUSO})…`);
const geo = await loadRoadGeo(JUSO, (s) => console.log(s));
if (!geo.files.length) { console.error(`${JUSO} 폴더에 .txt 파일이 없어요. 주소정보 내비게이션용DB 압축을 이 폴더에 풀어 주세요.`); process.exit(1); }
const out: Record<string, [number, number]> = {};
const miss: { name: string; addr: string | null; why: string }[] = [];
for (const k of ks) {
  if (!k.roadAddress) { miss.push({ name: k.name, addr: null, why: '도로명주소 없음' }); continue; }
  if (out[k.roadAddress]) continue;
  const r = geo.lookup(k.roadAddress);
  if ('ll' in r) out[k.roadAddress] = r.ll; else miss.push({ name: k.name, addr: k.roadAddress, why: r.miss });
}
const sorted = Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b, 'ko')));
await writeFile(OUT, JSON.stringify(sorted) + '\n');
await mkdir('scripts/fixtures/out', { recursive: true });
await writeFile(MISS, JSON.stringify(miss, null, 1) + '\n');
const hit = ks.filter((k) => k.roadAddress && out[k.roadAddress]).length;
const why = miss.reduce<Record<string, number>>((a, m) => { const w = m.why.replace(/'.*'/, "'…'"); a[w] = (a[w] ?? 0) + 1; return a; }, {});
console.log(`\n좌표 찾음 ${hit.toLocaleString('ko-KR')}곳 / ${ks.length.toLocaleString('ko-KR')}곳 (${Math.round((hit / ks.length) * 100)}%)`);
console.log('못 찾은 이유:', why);
console.log(`→ ${OUT} 를 GitHub src/data 에 올려 주세요. 못 찾은 목록: ${MISS}`);

// 공영주차장도 같은 방법으로(2026-12-01 전체 점검: 마포구 31곳 전부 등 55곳이 원천 자료에 좌표가 없어 지도에 안 보였다).
// → src/data/parking-geo.json ({ 도로명주소: [위도, 경도] }). 원천 좌표가 있는 곳은 건드리지 않는다(src/lib/parking.ts가 좌표 없을 때만 씀).
// 주차장 자료는 '신촌로28길29'처럼 도로명과 건물번호를 붙여 쓴 곳이 많아 띄어서 찾는다.
type P = { name: string; roadAddress: string | null; jibunAddress: string | null; lat: number | null };
const pk = JSON.parse(await readFile('src/data/parking.json', 'utf8').catch(() => '[]')) as P[];
const fixRoad = (s: string) => s.replace(/(로|길)(\d+(?:-\d+)?)\s*$/, '$1 $2');
const pout: Record<string, [number, number]> = {};
const pmiss: { name: string; addr: string | null; why: string }[] = [];
// 1) 도로명주소로. 2) 못 찾았거나 도로명주소가 없으면 지번주소로(2026-12-01: 남은 20곳 대부분이 지번만 있음).
//    자료에 따라 두 칸이 뒤바뀐 곳도 있어(신문로) 두 칸 모두 두 방법으로 본다. 결과 키는 도로명주소, 없으면 지번주소(src/lib/parking.ts 같은 규칙).
const keyOf = (l: P) => l.roadAddress || l.jibunAddress || '';
const addrs = (l: P) => [l.roadAddress, l.jibunAddress].filter((x): x is string => !!x);
/** 지번주소의 시·군·구 글자 → 법정동코드 앞 5자리 후보(rent-lawd.ts) */
const codesOf = (area: string[]) => {
  const sd = sidoCode(area[0]);
  return LAWD.filter((l) => l.code.startsWith(sd) && area.includes(l.city) && (!l.gu || area.includes(l.gu) || !area.some((w) => /구$/.test(w) && w !== l.city))).map((l) => l.code);
};
const later: { l: P; tries: { codes: string[]; dong: string; jibun: string }[]; why: string }[] = [];
for (const l of pk.filter((x) => x.lat === null)) {
  const k = keyOf(l);
  if (!k) { pmiss.push({ name: l.name, addr: null, why: '주소 없음' }); continue; }
  if (pout[k]) continue;
  let why = '도로명주소 없음';
  for (const a of addrs(l)) {
    if (!parseRoadAddress(fixRoad(a))) continue;
    const r = geo.lookup(fixRoad(a));
    if ('ll' in r) { pout[k] = r.ll; break; } else why = r.miss;
  }
  if (pout[k]) continue;
  const tries = addrs(l).map(parseJibunAddress).filter((x): x is NonNullable<typeof x> => !!x).map((j) => ({ codes: codesOf(j.area), dong: j.dong, jibun: j.jibun })).filter((t) => t.codes.length);
  if (tries.length) later.push({ l, tries, why }); else pmiss.push({ name: l.name, addr: k, why: `${why}, 지번주소도 못 읽음` });
}
if (later.length) {
  console.log(`\n주차장 ${later.length}곳은 지번주소로 다시 찾는 중…`);
  const need = new Set(later.flatMap((x) => x.tries.flatMap((t) => t.codes.map((c) => placeKey(c, t.dong, t.jibun)))));
  const jg = await loadJusoGeo(JUSO, need, (s) => console.log(s));
  for (const { l, tries, why } of later) {
    const k = keyOf(l);
    for (const t of tries) { for (const c of t.codes) { const ll = jg.lookup(c, t.dong, t.jibun); if (ll) { pout[k] = ll; break; } } if (pout[k]) break; }
    if (!pout[k]) pmiss.push({ name: l.name, addr: k, why: `${why}, 지번(${tries.map((t) => `${t.dong} ${t.jibun}`).join(', ')})도 없음` });
  }
}
await writeFile('src/data/parking-geo.json', JSON.stringify(Object.fromEntries(Object.entries(pout).sort(([a], [b]) => a.localeCompare(b, 'ko')))) + '\n');
await writeFile('scripts/fixtures/out/parking-geo-miss.json', JSON.stringify(pmiss, null, 1) + '\n');
const pn = pk.filter((x) => x.lat === null), phit = pn.filter((x) => pout[keyOf(x)]).length;
console.log(`\n주차장(원천 좌표 없음) ${pn.length}곳 중 ${phit}곳 좌표 찾음 → src/data/parking-geo.json 도 GitHub src/data 에 올려 주세요. 못 찾은 목록: scripts/fixtures/out/parking-geo-miss.json`);

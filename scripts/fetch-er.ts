// 응급실 받기(2026-12-03 개선 10 '밤에 아플 때 응급실'). 동 화면 '여기 살면 하루' 아플 때 줄에 쓴다.
// 자료: 국립중앙의료원 전국 병·의원 찾기 서비스(공공데이터포털 15000736, 키 DATA_GO_KR_KEY, 이미 승인)
//   getHsptlMdcncListInfoInqire 응답의 dutyEryn(응급실 운영 1)·dutyEmclsName(권역·지역 응급의료센터, 지역응급의료기관)을 쓴다.
//   응급실은 법으로 24시간 문을 연다. 실시간 빈 병상은 따로 활용신청이 필요한 응급의료 API(15000563) 몫이라 여기선 안 한다.
// 응급실 있는 병원은 모두 내과가 있어 내과(D001)·소아청소년과(D002) 목록만 훑는다. 서울·인천·경기.
// 결과 src/data/life/er.json: { at, rows: [[hpid, 이름, 위도, 경도, 구분, 전화, 주소], …] }
import { writeFileSync, mkdirSync } from 'node:fs';
const KEY = process.env.DATA_GO_KR_KEY ?? '';
if (!KEY) throw new Error('DATA_GO_KR_KEY가 없어요');
const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const tag = (x: string, t: string) => x.match(new RegExp(`<${t}>([^<]*)</${t}>`))?.[1]?.trim() ?? '';
async function page(sido: string, qd: string, p: number) {
  const u = `https://apis.data.go.kr/B552657/HsptlAsembySearchService/getHsptlMdcncListInfoInqire?serviceKey=${encodeURIComponent(KEY)}&Q0=${encodeURIComponent(sido)}&QD=${qd}&pageNo=${p}&numOfRows=1000`;
  for (let i = 0; i < 5; i++) {
    try { const r = await fetch(u, { signal: AbortSignal.timeout(120_000) }); const t = await r.text(); if (r.ok && t.includes('<resultCode>00</resultCode>')) return t; console.log(`HTTP ${r.status} ${t.slice(0, 160)}`); }
    catch (e) { console.log(`다시 시도: ${(e as Error).message}`); }
    await sleep(4000 * (i + 1));
  }
  throw new Error(`못 받음 ${sido} ${qd} ${p}`);
}
const by = new Map<string, (string | number)[]>();
for (const sido of ['서울특별시', '인천광역시', '경기도']) for (const qd of ['D001', 'D002']) {
  let total = 0, seen = 0;
  for (let p = 1; p < 60; p++) {
    const t = await page(sido, qd, p);
    total = Number(tag(t, 'totalCount')) || 0;
    const items = t.split('<item>').slice(1);
    seen += items.length;
    for (const it of items) {
      if (tag(it, 'dutyEryn') !== '1') continue;
      const id = tag(it, 'hpid'), lat = Number(tag(it, 'wgs84Lat')), lng = Number(tag(it, 'wgs84Lon'));
      if (!id || by.has(id) || !(lat > 33 && lng > 124)) continue;
      by.set(id, [id, tag(it, 'dutyName'), +lat.toFixed(6), +lng.toFixed(6), tag(it, 'dutyEmclsName'), tag(it, 'dutyTel3') || tag(it, 'dutyTel1'), tag(it, 'dutyAddr')]);
    }
    if (seen >= total || !items.length) break;
    await sleep(300);
  }
  console.log(`${sido} ${qd}: ${seen}/${total}곳 훑음, 응급실 모두 ${by.size}곳`);
}
const rows = [...by.values()].sort((a, b) => String(a[0]).localeCompare(String(b[0])));
const kinds: Record<string, number> = {};
for (const r of rows) kinds[String(r[4])] = (kinds[String(r[4])] ?? 0) + 1;
console.log(`응급실 ${rows.length}곳`, JSON.stringify(kinds));
if (rows.length < 100) throw new Error(`너무 적어요(${rows.length}). 저장하지 않아요`);
mkdirSync('src/data/life', { recursive: true });
writeFileSync('src/data/life/er.json', JSON.stringify({ at: new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), rows }));

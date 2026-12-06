// 머리말 검색 시트용 작은 색인(2026-11-26 v2). 시·군·구마다 세 도구 주소 + 전월세 동 페이지.
// [이름, 설명(시·도 시·군·구), 검색 키(별칭), {r?, p?, m?}] — 지금 보는 도구의 주소가 먼저 쓰인다(SearchSheet).
import { SIGUNGU, SIDO, type SidoSlug } from '../../scripts/lib/regions.ts';
import { regionsIn, regionPath, subGuOf } from '../lib/data.ts';
import { SIDOS as PARKING_SIDOS, regionsOf as parkingRegionsOf, parkingPath } from '../lib/parking.ts';
import { HAS_PAGES, SIDOS as RENT_SIDOS, sigunguOf as rentSigunguOf, rentPath, DONG_PAGES } from '../lib/rent.ts';
import { TOOLS } from '../config.ts';
import { hdongOf } from '../lib/hdong.ts';
import { guOf } from '../lib/gu.ts';
import { exploreIndex } from '../lib/explore.ts';
import subway from '../data/subway.json';

// 역 별명(2026-12-03 사용자 '장소 찾기': 역·별명도 찾게). 역 이름 → 같이 찾힐 말
const NICK: Record<string, string> = {
  홍대입구: '홍대 연남', 건대입구: '건대', 서울대입구: '서울대 샤로수길', 안암: '고대 고려대', 한국외대앞: '외대', 혜화: '대학로', 삼성: '코엑스',
  잠실: '롯데월드 롯데월드타워 롯데타워', 신사: '가로수길', 녹사평: '경리단길', 망원: '망리단길', 성수: '성수동 카페거리', 이대: '이화여대', 신촌: '연대 연세대', 회기: '경희대',
  // 2026-12-07 전체 점검: '고터'·'디엠씨'·'타임스퀘어'·'인천공항'이 안 찾히고 '롯데월드타워'는 월드컵경기장역으로 잘못 감
  고속터미널: '고터 고속버스터미널', 디지털미디어시티: '디엠씨 DMC 상암', 영등포: '타임스퀘어',
};

const ALIAS: Record<string, string> = {
  'gyeonggi/seongnam-si': '판교 위례 분당', 'gyeonggi/hwaseong-si': '동탄 봉담', 'gyeonggi/suwon-si': '광교', 'gyeonggi/anyang-si': '평촌', 'gyeonggi/gunpo-si': '산본',
  'gyeonggi/hanam-si': '미사 위례', 'gyeonggi/namyangju-si': '다산 별내', 'gyeonggi/paju-si': '운정', 'gyeonggi/goyang-si': '일산 삼송 원흥', 'gyeonggi/yongin-si': '수지 기흥 처인',
  'gyeonggi/gimpo-si': '한강신도시', 'seoul/songpa-gu': '위례 잠실', 'incheon/yeonsu-gu': '송도', 'incheon/seohae-gu': '청라 서구', 'incheon/geomdan-gu': '서구',
  'incheon/michuhol-gu': '남구', 'incheon/jemulpo-gu': '중구 동구', 'incheon/yeongjong-gu': '영종도 인천공항 인천국제공항',
};
const live = (s: string) => TOOLS.some((t) => t.slug === s && t.status === 'live');
export function GET() {
  type H = { r?: string; p?: string; m?: string };
  const sgg = new Map<string, { n: string; c: string; k: string; h: H }>();
  const put = (sido: SidoSlug, sg: string, key: keyof H, href: string) => {
    const id = `${sido}/${sg}`;
    const nm = SIGUNGU[sido].find((x) => x.slug === sg)?.name ?? sg;
    const e = sgg.get(id) ?? { n: nm, c: SIDO[sido].aliases[0], k: `${subGuOf(sido, sg).join(' ')} ${ALIAS[id] ?? ''}`.trim(), h: {} };
    e.h[key] = href; sgg.set(id, e);
  };
  if (live('rent') && HAS_PAGES) RENT_SIDOS.forEach((s) => rentSigunguOf(s).forEach((a) => put(s, a.sigungu, 'r', rentPath(s, a.sigungu))));
  if (live('parking')) PARKING_SIDOS.forEach((s) => parkingRegionsOf(s).forEach((r) => put(s, r.sigungu, 'p', parkingPath(s, r.sigungu))));
  if (live('muin')) (['seoul', 'gyeonggi', 'incheon'] as SidoSlug[]).forEach((s) => regionsIn(s).forEach((r) => put(s, r.sigungu, 'm', regionPath(s, r.sigungu))));
  const rows: [string, string, string, H, 1?, [number, number]?][] = [...sgg.values()].map((e) => [e.n, e.c, e.k, e.h]);
  // 동 줄: 검색 키에 그 법정동으로 이어지는 행정동 이름(망원1동 등)을 넣고, 다섯째 칸 1 = '행정동 ○○' 안내를 붙일 줄(SearchSheet)
  if (live('rent')) {
    const has = new Set(DONG_PAGES.map((a) => `${a.sido}/${a.sigungu}/${a.dong}`));
    for (const a of DONG_PAGES) {
      const hd = hdongOf(a.sido, a.sigungu, a.dong!, (d) => has.has(`${a.sido}/${a.sigungu}/${d}`));
      const gu = guOf(a.sido, a.sigungu, a.dong); // 일반구 있는 시는 '경기 수원시 영통구'처럼 구까지(설명 칸도 검색되므로 '영통구'로도 찾힘)
      rows.push([a.dong!, `${SIDO[a.sido as SidoSlug].aliases[0]} ${a.sigunguName}${gu ? ` ${gu}` : ''}`, hd.join(' '), { r: rentPath(a.sido, a.sigungu, a.dong) }, hd.length ? 1 : undefined]);
    }
  }
  // 동·역 줄 여섯째 칸 = [위도, 경도]: 지도가 있는 화면은 이동하지 않고 그 자리로 옮긴다(SearchSheet → window.kkFocus)
  const ex = exploreIndex().dong;
  const ll = new Map(ex.map((d) => [`${d[5]}|${d[2]}`, [d[0], d[1]] as [number, number]]));
  for (const r of rows) if (r[1].includes(' ')) { const sg = r[1].split(' ').slice(1).join(' '); const at = ll.get(`${sg}|${r[0]}`) ?? ll.get(`${sg.split(' ')[0]}|${r[0]}`); if (at) { r[4] ??= undefined; r[5] = at; } }
  // 역 줄: 같은 이름 역(노선 여러 개)은 하나로, 가장 가까운 동(동 화면이 있는 동)으로 잇는다. 가운데 거리 기준이라 설명은 '근처'
  if (live('rent')) {
    const st = new Map<string, { lat: number; lng: number; ln: Set<string> }>();
    for (const [n, ln, lat, lng] of (subway as { s: [string, string, number, number][] }).s) { const e = st.get(n) ?? { lat, lng, ln: new Set<string>() }; e.ln.add(ln); st.set(n, e); }
    const withHref = ex.filter((d) => d[4]);
    for (const [n, e] of st) {
      let best = withHref[0], bd = Infinity;
      for (const d of withHref) { const k = (d[0] - e.lat) ** 2 + ((d[1] - e.lng) * 0.8) ** 2; if (k < bd) { bd = k; best = d; } }
      if (!best || bd > 0.0004) continue; // 2km 넘게 떨어진 역(수도권 밖 등)은 뺀다
      rows.push([`${n}역`, `${best[5]} ${best[2]} 근처`, `${NICK[n] ?? ''} ${[...e.ln].join(' ')}`.trim(), { r: best[4]! }, undefined, [e.lat, e.lng]]);
    }
  }
  return new Response(JSON.stringify(rows), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}

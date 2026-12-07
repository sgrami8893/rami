// '여기 살면 하루' 줄 계산(2026-12-03). 동 화면 카드(DongDay.astro)와 검색 제목·소개 글(개선 33 A안)이 같이 쓴다.
// 사실 숫자만, 판정·추천 말 없음.
import { HUBS, hubRows, hubLL } from './commute-hubs.ts';
import { CLINIC, PHARM, pharmFacts } from './life-places.ts';
import { clock } from './lasttrain.ts';
import type { ShopCover } from './shops.ts';
import type { RentArea } from './rent.ts';
import { kidSchools, schoolShort } from './schools.ts';
import { erNear } from './er.ts';
import { kinders, kinderShort } from './kinders.ts';
import { daycares } from './daycare-near.ts';
import { kidsNight, shopsNear } from './shops.ts';
import type { TourView, TourPt } from '../scripts/map/tour.ts';

export type DayProps = {
  a: RentArea; code: string | null; center: [number, number] | null; cover?: ShopCover[];
  last: { wk: number; st: string; km?: number; at?: [number, number]; line: string; term: string; back?: { term: string; wk: number } | null } | null;
  water?: { n: string; min: number } | null; park?: { n: string; min: number } | null;
  homes?: [number, number][];
};
export type DayRow = { k: string; t: string; v: string; s: string; s2?: string; vv?: { cls: string; t: string; v: string; s: string }[] };
/** 하루 카드 줄을 누르면 지도에 그 자리(2026-12-04 사용자 '콘텐츠 최대한 지도로' 시안 1). view = 둘러보기 핀 층 그대로, seg/btn = 이미 있는 지도 버튼을 대신 누름 */
export type DayMap = { view?: TourView; seg?: string; btn?: string };

export function dayRows({ a, code, center, last, water, park, homes = [] }: DayProps) {

const dong = a.dong!;
const nf = (v: number) => v.toLocaleString('ko-KR');
const amt = (v: number | null | undefined) => (v == null ? '–' : v >= 10000 ? `${Math.floor(v / 10000)}억${v % 10000 ? ` ${nf(v % 10000)}` : ''}` : nf(v));
const km = (p: [number, number], q: [number, number]) => Math.hypot((p[0] - q[0]) * 111.32, (p[1] - q[1]) * 111.32 * Math.cos((p[0] * Math.PI) / 180));

// 아침: 큰 직장 거리 15곳 중 가까운 두 곳(45분 안)
const hubs = code ? HUBS.map((h) => ({ h, r: hubRows(h).find((x) => x.code === code) })).filter((x) => x.r).sort((x, y) => x.r!.min - y.r!.min).slice(0, 2) : [];
// 아플 때: 걸어서 15분쯤(1km) 안, 평일 밤 9시 넘어 여는 병원·의원 / 밤 10시 넘어 여는 약국
const R = 1;
const lateClinicL = center ? CLINIC.filter((c) => km(center, [c.lat, c.lng]) <= R && pharmFacts(c).late) : [];
const lateClinic = lateClinicL.length;
const sunClinic = center ? CLINIC.filter((c) => km(center, [c.lat, c.lng]) <= R && !!pharmFacts(c).sun).length : 0;
const latePharmL = center ? PHARM.filter((p) => km(center, [p.lat, p.lng]) <= R && p.days.slice(0, 5).some((d) => d && Number(d[1]) >= 2200)) : [];
const latePharm = latePharmL.length;
// 한 달 집값(검색 제목·소개 글용): 1인 가구가 많이 사는 종류 중 월세 거래 가장 많은 것
const T = [['villa', '빌라', 'v'], ['officetel', '오피스텔', 'o'], ['house', '원룸·다가구', 'h'], ['apt', '아파트', 'a']] as const;
const pick = T.map(([t, nm]) => ({ t, nm, x: a.byType[t] })).filter((r) => r.x?.wolse?.monthly?.median != null && (r.x.wolse.n ?? 0) >= 10).sort((p, q) => (q.x!.wolse!.n ?? 0) - (p.x!.wolse!.n ?? 0))[0];
const wol = pick ? { nm: pick.nm, dep: pick.x!.wolse!.deposit?.median ?? null, mon: pick.x!.wolse!.monthly!.median!, n: pick.x!.wolse!.n } : null;
// 카드 '한 달 집값' 줄(2026-12-07 사용자 전체 점검 결정 1번 추천대로): 지도에서 고른 종류·전세/월세 하나를 따른다.
// 종류 4 × 전세·월세 2를 다 만들어 두고 html[data-rt][data-rk]로 하나만 보인다(.rm-vj…). 고른 종류 거래가 적으면 다른 종류로 바꾸지 않고 '적어요'.
const eok = (v: number) => (v >= 10000 ? `${Math.floor(v / 10000)}억${v % 10000 ? ` ${nf(v % 10000)}만` : ''}` : `${nf(v)}만`);
const monVV = T.flatMap(([t, nm, c]) => (['j', 'w'] as const).map((k) => {
  const x = a.byType[t], w = x?.wolse, j = x?.jeonse, cls = `rm-${c}${k}`;
  if (k === 'w') return w?.monthly?.median != null && (w.n ?? 0) >= 10
    ? { cls, t: '한 달 집값', v: `${nm} 월세 ${amt(w.deposit?.median ?? null)}/${w.monthly.median}만`, s: `최근 12개월 ${nf(w.n)}건의 가운데 값` }
    : { cls, t: '한 달 집값', v: `${nm} 월세 거래가 적어요`, s: `최근 12개월 ${nf(w?.n ?? 0)}건이라 가운데 값을 안 보여 줘요` };
  return j?.median != null && (j.n ?? 0) >= 10
    ? { cls, t: '전세 집값', v: `${nm} 전세 ${eok(j.median)}`, s: `최근 12개월 ${nf(j.n)}건의 가운데 값` }
    : { cls, t: '전세 집값', v: `${nm} 전세 거래가 적어요`, s: `최근 12개월 ${nf(j?.n ?? 0)}건이라 가운데 값을 안 보여 줘요` };
}));
const hasRent = T.some(([t]) => (a.byType[t]?.n ?? 0) > 0);
const walk = water ?? park;

// '생활 편의'(편의점·마트·카페·헬스장 걸어서 분) 줄은 뺐다(2026-12-07 사용자 전체 점검 결정 3번 추천대로: 어디나 있는 것, src/lib/common.ts).
// 가게는 동 화면 '걸어서 닿는 생활' 칸에 그대로 있다.
// 늦은 밤: 집 앞 역 막차 두 방향(2026-12-07 결정 2). 회사→집 막차는 출퇴근 칸에서 회사를 넣으면 따로 나온다
const lastV = last ? [`${clock(last.wk)} ${last.term}행`, last.back ? `${clock(last.back.wk)} ${last.back.term}행` : ''].filter(Boolean).join(' · ') : '';
// 아이 키우기(학군, 2026-12-03 사용자 '학군 상권도 필요'): 초·중학교까지 분·학급당 학생 수는 교육부 학교 위치·학교알리미 공시가 들어오면 칸을 넣는다
// 아이 학교(개선 32): 가장 가까운 공립 초·중학교까지 걸어서(집들 가운데 값), 초등 학급당 학생 수
const kids = kidSchools(homes, center);
const ke = kids.find((x) => x.k === 'e');
// 유치원(개선 11): 가장 가까운 곳, 사립이면 가장 가까운 공립도
const kin = kinders(homes, center);
// 어린이집(개선 11, 2026-12-04): 가장 가까운 곳, 국공립이 아니면 가장 가까운 국공립도(직장 어린이집 뺌)
const dc = daycares(homes, center);
// 응급실(개선 10): 집들 가운데(없으면 동 가운데)에서 가장 가까운 곳, 곧은 거리
const hc: [number, number] | null = homes.length >= 10 ? [homes.reduce((x, h) => x + h[0], 0) / homes.length, homes.reduce((x, h) => x + h[1], 0) / homes.length] : center;
const er = erNear(hc);
const night = kidsNight(hc);
// 지도: 줄마다 무엇을 띄울지. 핀은 이름 + 숫자 두 줄, 누르면 우리 카드(바깥 지도는 카드 안 작은 링크)
const kko = (n: string, la: number, lo: number) => `https://map.kakao.com/link/map/${encodeURIComponent(n)},${la},${lo}`;
const pt = (n: string, t: string, ll: [number, number], ic: string, kind: string): TourPt => ({ n, t, lat: ll[0], lng: ll[1], k: 'shop', ic, kind, href: kko(n, ll[0], ll[1]), ext: true });
const maps: Record<string, DayMap> = {};
const home = `${dong} 가운데`;
if (center && hubs.length) {
  const hp = hubs.map((x) => ({ x, ll: hubLL(x.h) })).filter((y): y is { x: typeof y.x; ll: [number, number] } => !!y.ll);
  if (hp.length) maps.am = { view: { pts: hp.map(({ x, ll }) => pt(x.h.name, `${x.r!.min}분 · ${x.r!.how}`, ll, 'work', '출퇴근 곳')), center, home, homeAt: center, lines: hp.map(({ ll }) => [center, ll]), dash: true, label: `${dong}에서 아침 출근 · 대중교통 어림, 선은 방향만`, maxZoom: 15 } };
}
if (center && last?.at) maps.night = { view: { pts: [pt(`${last.st}역`, `집 앞 역 막차 평일 ${lastV}`, last.at, 'train', `${last.line} 막차`)], center, home, homeAt: center, lines: [[center, last.at]], dash: true, label: `${dong} 늦은 밤 · 집 앞 역 막차`, maxZoom: 16 } };
if (center) {
  const pts: TourPt[] = [
    ...(er ? [pt(er.name, `직선 ${er.km}km`, [er.lat, er.lng], 'er', '응급실(24시간)')] : []),
    ...(night ? [pt(night.n, `직선 ${night.km}km`, [night.lat, night.lng], 'kids', '밤·휴일 아이 진료')] : []),
    ...lateClinicL.map((c) => pt(c.name, '평일 밤 9시 넘어 열어요', [c.lat, c.lng], 'clinic', '병원')),
    ...latePharmL.map((p) => pt(p.name, '평일 밤 10시 넘어 열어요', [p.lat, p.lng], 'pill', '약국')),
  ];
  if (pts.length) maps.sick = { view: { pts, center, circle: { c: center, r: R * 1000, t: '걸어서 15분쯤(1km)' }, home, label: `${dong} 아플 때 · 밤에 여는 병원·약국과 응급실`, maxZoom: 16 } };
}
maps.wkd = { btn: 'data-kn-walk-go' };
// 아이 층(2026-12-07 합친 동네 지도 5단계): '아이가 있다면'에 적힌 곳 그대로(가장 가까운 어린이집·유치원·초·중학교·소아과). 숫자도 글과 같은 '걸어서 N분'
if (center) {
  const kp: TourPt[] = [
    ...daycares(homes, center).map((x) => pt(x.name, `걸어서 ${x.min}분`, [x.lat, x.lng], 'baby', x.pub ? '국공립 어린이집' : `어린이집(${x.kind})`)),
    ...kinders(homes, center).map((x) => pt(kinderShort(x.name), `걸어서 ${x.min}분`, [x.lat, x.lng], 'school', x.pub ? '공립 유치원' : '유치원')),
    ...kidSchools(homes, center).map((x) => pt(schoolShort(x.name), `걸어서 ${x.min}분`, [x.lat, x.lng], 'school', x.k === 'e' ? '초등학교' : '중학교')),
    ...shopsNear(center).filter((x) => x.k === 'kids' && x.min != null && x.lat != null).map((x) => pt(x.n ?? '소아과', `걸어서 ${x.min}분`, [x.lat!, x.lng!], 'kids', '소아과')),
  ];
  if (kp.length) maps.kid = { view: { pts: kp, center, home, homeAt: center, label: `${dong} 아이 · 가장 가까운 어린이집·유치원·학교·소아과`, maxZoom: 16 } };
}
const rows: DayRow[] = ([
  hubs.length ? { k: 'am', t: '아침 출근', v: hubs.map((x) => `${x.h.name} ${x.r!.min}분`).join(' · '), s: '동 가운데서 대중교통 어림, 큰 직장 거리 15곳 중 가까운 곳' } : { k: 'am', t: '아침 출근', v: '큰 직장 거리 15곳 모두 45분 넘게', s: '회사를 넣으면 내 출근 시간이 나와요' },
  { k: 'sick', t: '아플 때', v: `밤 9시 넘어 여는 병원 ${lateClinic}곳 · 약국 ${latePharm}곳`, s: `동 가운데서 걸어서 15분쯤(1km) 안${sunClinic ? ` · 일요일 여는 병원 ${sunClinic}곳` : ''}`, s2: er ? `응급실(24시간) ${er.name} · 직선 ${er.km}km` : undefined },
  last ? { k: 'night', t: '늦은 밤 · 집 앞 역 막차', v: `${last.st}역 평일 ${lastV}`, s: `${last.line} · 동 가운데서 가장 가까운 역${last.km != null ? `(직선 ${last.km}km)` : ''}` } : null,
  walk ? { k: 'wkd', t: '주말', v: `${walk.n.replace(/\s*\([^)]*\)/g, '')}까지 걸어서 ${walk.min}분`, s: water && park ? `공원까지 ${park.min}분` : '' } : null,
  // '2년 뒤 재계약' 줄은 뺐다(2026-12-07 결정 1: 재계약 숫자는 동 화면 맨 위 한 줄에만)
  hasRent ? { k: 'mon', t: '한 달 집값', v: '', s: '', vv: monVV } : null,
] as (DayRow | null)[]).filter((x): x is DayRow => !!x);
// 아이 학교는 띠 밖 접힌 줄(2026-12-03 사용자: 혼자·둘이와 상관없이 아이가 있을 수도 없을 수도 → 모두에게 '아이가 있다면 ▸')
const kinTxt = kin.length ? kin.map((x, i) => `${i ? '공립 ' : ''}${kinderShort(x.name)} 걸어서 ${x.min}분`).join(' · ') : '';
const dcTxt = dc.length ? dc.map((x, i) => `${i ? '국공립 ' : ''}${x.name}${i ? '' : `(${x.kind})`} 걸어서 ${x.min}분`).join(' · ') : '';
// 소아과(2026-12-07 전체 점검 제안): 가장 가까운 소아과까지 걸어서 분(심평원 병원정보, 생활 가게와 같은 자료)(밤·휴일 아이 진료는 '아플 때' 줄에 이미 있어 여기 다시 적지 않음)
const ped = shopsNear(center).find((x) => x.k === 'kids' && x.min != null);
const kid: (DayRow & { kv?: string; ks?: string; cv?: string; cs?: string; pv?: string; ps?: string }) | null = kids.length || kin.length || dc.length || ped ? {
  k: 'kid', t: '아이 학교',
  v: kids.map((x) => `${schoolShort(x.name)} 걸어서 ${x.min}분`).join(' · '),
  s: kids.length ? [ke?.per ? `${schoolShort(ke.name)} 학급당 ${Math.round(ke.per)}명 · 수도권 보통 ${Math.round(ke.mid ?? 0)}명` : '', '가장 가까운 공립 학교 · 배정은 주소로 따로 정해져요'].filter(Boolean).join(' · ') : '',
  kv: kinTxt || undefined,
  pv: ped ? `소아과 걸어서 ${ped.min}분${ped.n ? ` · ${ped.n}` : ''}` : undefined,
  ps: ped ? '가장 가까운 소아청소년과 · 진료 시간은 병원에 확인해요' : undefined,
  cv: dcTxt || undefined,
  cs: dc.length ? `가장 가까운 어린이집${dc.length > 1 ? '과 국공립' : ''}(직장 어린이집 빼고) · 입소는 아이사랑에서 대기 신청해요` : undefined,
  ks: kin.length ? `가장 가까운 유치원${kin.length > 1 ? '(사립)과 공립' : ''} · 입학은 '처음학교로' 추첨이에요` : undefined,
} : null;
// 카드를 그릴지(줄 4개 이상)는 예전처럼 재계약 줄까지 세어 정한다(재계약은 맨 위 한 줄로 옮겼을 뿐, 카드가 그려지는 동이 바뀌지 않게)
const cardN = rows.length + (T.some(([t]) => { const r = (a.byType[t] as any)?.renew; return !!(r?.wolse || r?.jeonse); }) ? 1 : 0);
return { rows, cardN, maps, er, kid, kids, hub: hubs[0] ? { name: hubs[0].h.name, min: hubs[0].r!.min } : null, lateClinic, latePharm, last, walk, wol: wol ? { ...wol, txt: `${amt(wol.dep)}/${wol.mon}만` } : null };
}

/** 검색 제목·소개 글(개선 33 A안, 2026-12-03 사용자 선택). 카드가 그려질 때(줄 4개 이상)만, 아니면 null → 원래 제목 */
export function daySeo(d: ReturnType<typeof dayRows>, dong: string, place: string, sg = '') {
  if (d.cardN < 4) return null;
  const head = [d.hub && `출근 ${d.hub.min}분`, d.last && `막차 ${clock(d.last.wk)}`, d.wol && `월세 ${d.wol.txt}`].filter(Boolean);
  if (head.length < 2) return null;
  const sick = d.lateClinic || d.latePharm ? `밤 9시 넘어 여는 ${[d.lateClinic && `병원 ${d.lateClinic}곳`, d.latePharm && `약국 ${d.latePharm}곳`].filter(Boolean).join('·')}` : '';
  const facts = [
    d.hub && `${d.hub.name} ${d.hub.min}분`,
    sick,
    d.last && `막차 평일 ${clock(d.last.wk)}(${d.last.st}역)`,
    d.walk && `${d.walk.n.replace(/\s*\([^)]*\)/g, '')} 걸어서 ${d.walk.min}분`,
    d.wol && `${d.wol.nm} 월세 시세 ${d.wol.txt}(최근 12개월 ${d.wol.n.toLocaleString('ko-KR')}건)`,
  ].filter(Boolean);
  // 제목은 사람들이 실제로 치는 'OO구 OO동 살기 어때' 꼴로(2026-12-07 검색 노출 스레드). 같은 이름 동(중동 등)이 많아 구 이름을 앞에 붙인다. 판정 말은 쓰지 않음
  return { title: `${sg ? `${sg} ` : ''}${dong} 살기 어때요? ${head.join('·')}`, description: `${place}에 살면: ${facts.join(', ')}.` };
}

// 생활 지도의 약국·공중화장실(2026-12-01 사용자 '약국 공중화장실처럼 지도로 만들 수 있는 애들은 지도로', '메뉴는 묶을 수 있는 건 묶으면서').
// 주차장·발급기와 같은 지도(map/pins.ts, '모서리 콕' 핀)와 같은 주소 모양: /pharmacy/{시도}/{시군구}/, /toilet/{시도}/{시군구}/.
// 동은 법정동 경계(emd)의 코드로 붙어 있다(scripts/fetch-life.ts·build-toilet.ts). 사실만, 순위·판정 없음.
import { pharmacies, clinics, toilets, sportsRows, childcareRows } from './life.ts';
import { SIDO, SIGUNGU, type SidoSlug } from '../../scripts/lib/regions.ts';

type Geo = { features: { properties: { k: string; c: string } }[] };
const emd = import.meta.glob<Geo>('../data/geo/emd/*.json', { eager: true, import: 'default' });
/** 동 코드 → [시도, 시군구 slug, 동 이름] */
const where = new Map<string, [SidoSlug, string, string]>();
for (const [p, g] of Object.entries(emd)) {
  const [sido, sg] = p.split('/').pop()!.replace(/\.json$/, '').split('__') as [SidoSlug, string];
  for (const f of g.features) where.set(f.properties.c, [sido, sg, f.properties.k]);
}
export const sidoShort = (s: SidoSlug) => SIDO[s].aliases[0];
export const sggName = (s: SidoSlug, sg: string) => SIGUNGU[s].find((x) => x.slug === sg)?.name ?? sg;
export const LIFE_SIDOS: SidoSlug[] = ['seoul', 'gyeonggi', 'incheon'];

// ───────── 약국 ─────────
const DAYS = ['월', '화', '수', '목', '금', '토', '일', '공휴일'];
const t = (s: string) => `${s.slice(0, 2)}:${s.slice(2)}`;
/** 'HHMM-HHMM|…' → 요일별 [시작, 끝] (없으면 null) */
// 원자료 시간 다듬기(2026-12-03 버그 찾기 41·42번): 자정 넘어 닫는 '0900-0100'은 '2500'(새벽 1시)으로 바꿔 '~새벽 1시'로 읽히게.
// 닫는 시각이 여는 시각보다 앞이거나 같은 것('0900-0730', '0900-0900')은 잘못 적힌 자료라 시간을 보이지 않는다(odd → '전화로 확인')
const fixDay = (x: string): [string, string] | false => { const [a, b] = x.split('-'); const s = Number(a), e = Number(b); if (!/^\d{4}$/.test(a ?? '') || !/^\d{4}$/.test(b ?? '')) return false;
  // 하루를 다 덮는 '0000-2400'·'0600-3000'은 24시간으로(2026-12-03 버그 찾기 77번: '~자정'·'~새벽 6시'로 보였다)
  if ((s === 0 && (e === 2400 || e === 0)) || e - s >= 2400) return ['0000', '2400'];
  if (e > s || e === 2400 || (e === 0 && s > 0)) return [a, b]; if (e > 0 && e <= 600) return [a, String(e + 2400)]; return false; };
const days = (h: string) => Array.from({ length: 8 }, (_, i) => { const x = (h || '').split('|')[i]; if (!x) return null; const d = fixDay(x); return d === false ? 'odd' as const : d; });
const clean = (h: string) => { const d = days(h); return d.includes('odd') ? { days: d.map(() => null), odd: true } : { days: d as ([string, string] | null)[], odd: false }; };
const end = (r: [string, string] | null) => (r ? Number(r[1]) : 0);
export interface Pharmacy { id: string; name: string; lat: number; lng: number; code: string; sido: SidoSlug; sg: string; dong: string; addr: string; tel: string; days: ([string, string] | null)[]; /** 원자료 시간이 맞지 않음 */ odd?: boolean }
// 같은 이름·같은 자리인데 코드만 다른 중복(약국 45쌍·병원 7곳, 버그 찾기 76번)은 하나만: 요일 시간이 더 많이 적힌 것을 남긴다
const filled = (h: string) => (h || '').split('|').filter(Boolean).length;
const dedupe = <T extends unknown[]>(rows: T[]) => { const best = new Map<string, T>(); for (const r of rows) { const k = `${String(r[1]).replace(/\s/g, '')}|${Number(r[2]).toFixed(4)}|${Number(r[3]).toFixed(4)}`; const o = best.get(k); if (!o || filled(String(r[7])) > filled(String(o[7]))) best.set(k, r); } return rows.filter((r) => best.get(`${String(r[1]).replace(/\s/g, '')}|${Number(r[2]).toFixed(4)}|${Number(r[3]).toFixed(4)}`) === r); };
export const PHARM: Pharmacy[] = dedupe(pharmacies()).flatMap(([id, name, lat, lng, code, addr, tel, h]) => {
  const w = where.get(code); if (!w) return [];
  return [{ id, name, lat, lng, code, sido: w[0], sg: w[1], dong: w[2], addr, tel, ...clean(h) }];
});
/** 밤·주말 병원(2026-12-03): 약국과 같은 모양 + 진료과목. 시간 글자·핀 글자는 약국 함수를 같이 쓴다 */
/** dept: 진료과목 '내과,소아청소년과'(받은 4개 과 중 그 병원에 있는 것) */
export interface Clinic extends Pharmacy { dept: string }
// 밤·주말 병원은 설명대로 '평일 밤 9시 넘어·일요일·공휴일 중 하루라도' 진료하는 곳만(2026-12-03 버그 찾기 92번: 2,234곳 중 194곳이 아니었다).
// 미용 성형·피부 의원은 뺀다. 이름에 다른 진료과가 뚜렷하면(정신건강의학과·마취통증의학과 등) 받은 4개 과 표시를 붙이지 않는다(원자료 과목이 맞지 않았다)
// 2026-12-07 사용자 "미용 전용 의원은 빼야": 이름에 스킨·더마·슬림·비만·다이어트·탈모가 든 곳도 뺀다(남아 있던 4곳). 병원을 보여 주는 모든 곳(생활 지도·하루 카드 아플 때·밤 아이 진료)이 이 목록 하나를 쓴다
const BEAUTY = /성형|피부|미용|에스테틱|뷰티|모발|라인|쁘띠|스킨|더마|슬림|비만|다이어트|탈모/;
const OTHER = /(정신건강|마취통증|재활|정형외과|신경외과|신경과|안과|치과|한의|비뇨|산부인과|여성의원|외과|영상의학|통증)/;
export const CLINIC: Clinic[] = dedupe(clinics()).flatMap(([id, name, lat, lng, code, addr, tel, h, dept]) => {
  const w = where.get(code); if (!w) return [];
  if (BEAUTY.test(name)) return [];
  const c = clean(h), wk = c.days.slice(0, 5);
  if (!c.odd && !(wk.some((d) => !!d && (Number(d[1]) >= 2100 || d[1] === '0000')) || c.days[6] || c.days[7])) return [];
  const own = /(내과|소아|이비인후|가정의학)/.test(name);
  return [{ id, name, lat, lng, code, sido: w[0], sg: w[1], dong: w[2], addr, tel, ...c, dept: OTHER.test(name) && !own ? '' : dept }];
});
/** 체육관·수영장(2026-12-03): 공공·운영 중. 운영시간은 자료에 없어 시설 전화·홈페이지로 넘긴다 */
export interface Sport { id: string; name: string; lat: number; lng: number; code: string; sido: SidoSlug; sg: string; dong: string; addr: string; tel: string; kind: string }
export const SPORT: Sport[] = sportsRows().flatMap(([id, name, lat, lng, code, addr, tel, kind]) => {
  const w = where.get(code); if (!w) return [];
  return [{ id, name, lat, lng, code, sido: w[0], sg: w[1], dong: w[2], addr, tel, kind }];
});
/** 어린이집(2026-12-04 개선 11): 운영 중인 곳만. 운영시간·입소 대기는 자료에 없어(대기는 아이사랑 포털) 유형·정원만. 판정 없음 */
export interface Daycare { id: string; name: string; lat: number; lng: number; code: string; sido: SidoSlug; sg: string; dong: string; addr: string; tel: string; kind: string; cap: number | null; now: number | null }
/** 포털 XML이 &amp; 같은 글자를 그대로 넘겨서 되돌린다 */
export const unent = (x: string) => x.replace(/&(amp|lt|gt|quot|#39|apos);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'" } as Record<string, string>)[e]);
export const DAYCARE: Daycare[] = childcareRows().flatMap(([id, name, lat, lng, code, addr, tel, kind, cap, now]) => {
  const w = where.get(code); if (!w) return [];
  return [{ id, name: unent(name), lat, lng, code, sido: w[0], sg: w[1], dong: w[2], addr: unent(addr).replace(/\(\s*\)/g, '').replace(/\s+/g, ' ').trim(), tel, kind, cap, now }];
});
/** 핀·칩에 쓰는 짧은 유형: 국공립 · 민간 · 가정 · 직장 · 법인(사회복지법인·법인·단체등) · 협동 */
export const daycareKind = (k: string) => (/법인/.test(k) ? '법인' : k || '어린이집');
/** 조건 칩 표시 글자: u 국공립 · m 민간 · h 가정 · w 직장 */
export const daycareFlag = (k: string) => (k === '국공립' ? 'u' : k === '민간' ? 'm' : k === '가정' ? 'h' : k === '직장' ? 'w' : '');
/** 평일(월~금) 가장 흔한 시간 */
const weekday = (p: Pharmacy) => { const m = new Map<string, number>(); for (const d of p.days.slice(0, 5)) if (d) m.set(d.join('-'), (m.get(d.join('-')) ?? 0) + 1); const top = [...m].sort((a, b) => b[1] - a[1])[0]?.[0]; return top ? (top.split('-') as [string, string]) : null; };
const range = (r: [string, string] | null) => (r?.[0] === '0000' && r[1] === '2400' ? '24시간' : r ? `${t(r[0])}~${Number(r[1]) > 2400 ? (Number(r[1]) < 2500 ? `밤 12:${r[1].slice(2)}` : `새벽 ${t(String(Number(r[1]) - 2400).padStart(4, '0'))}`) : t(r[1])}` : '쉼');
/** 밤 시간만 적힌 곳(공공심야약국 22~01시, 버그 찾기 78번): 낮에 닫힌 것처럼 보이지 않게 따로 적는다 */
export const pharmNightOnly = (p: Pharmacy) => { const ds = p.days.filter((d): d is [string, string] => !!d); return ds.length > 0 && ds.every((d) => Number(d[0]) >= 2000); };
export const pharmFacts = (p: Pharmacy) => ({
  weekday: weekday(p), sat: p.days[5], sun: p.days[6], hol: p.days[7],
  /** 평일 밤 9시 넘어서까지 */ late: p.days.slice(0, 5).some((d) => end(d) >= 2100),
  /** 공휴일 */ holiday: !!p.days[7],
});
export const pharmHoursText = (p: Pharmacy) => { if (p.odd) return '운영시간 자료가 맞지 않아요 · 전화로 확인해 주세요'; if (!p.days.some(Boolean)) return '운영시간 자료가 없어요 · 전화로 확인해 주세요'; const f = pharmFacts(p); if (pharmNightOnly(p)) return `공공심야약국 밤 시간 ${range(f.weekday)} · 낮 시간은 자료에 없어 전화로 확인해 주세요`; return `평일 ${range(f.weekday)} · 토 ${range(f.sat)} · 일 ${range(f.sun)}${f.hol ? ` · 공휴일 ${range(f.hol)}` : ''}`; };
/** 핀 글자: 평일 문 닫는 시각(~22시), 자정 넘으면 '~자정' */
export const pharmTag = (p: Pharmacy) => {
  const w = pharmFacts(p).weekday; if (!w || p.odd) return '시간 확인';
  const e = Number(w[1]), h = Math.floor(e / 100), m = e % 100;
  if (w[0] === '0000' && e === 2400) return '24시간';
  if (pharmNightOnly(p)) return `심야 ~${e > 2400 ? `새벽 ${h - 24}시` : '자정'}`;
  if (e === 0 || e === 2400) return '~자정';
  if (e > 2400) return h === 24 ? `~밤 12시${m ? ` ${m}분` : ''}` : `~새벽 ${h - 24}시${m ? ` ${m}분` : ''}`; // '~새벽 0시30분'은 어색(90번)
  return m ? `~${h}시 ${m}분` : `~${h}시`; // 핀 시간 모양 하나로(99번)
};
/** 지도 운영시간('평일|토요일|공휴일|일요일', 발급기와 같은 모양) */
export const pharmHours = (p: Pharmacy) => { const f = pharmFacts(p); return [f.weekday, f.sat, f.hol, f.sun].map((r) => (r ? `${r[0]}-${Number(r[1]) > 2400 ? String(Number(r[1]) - 2400).padStart(4, '0') : r[1]}` : '')).join('|'); }; // 지금 여는지 계산은 자정 넘김을 '닫는 시각 < 여는 시각'으로 읽는다(hours.ts)
export const DAY_NAMES = DAYS;

// ───────── 공중화장실 ─────────
/** 개방시간 글자 다듬기(원본이 자유 글자라 흔한 모양만): '00~24'·'00:00-24:00'·'00:00~00:00' → '24시간', '09시~18시'·'9~18시' → '09:00~18:00',
 *  '11시간'처럼 길이만 적힌 것은 시각을 알 수 없어 빈칸(목록에 안 씀). 나머지(미개방·불규칙·요일별 글자)는 그대로 */
export function normOpen(o: string) {
  const raw = String(o ?? '').trim();
  // 원자료 오타 정리(2026-12-03 버그 찾기 94번): '23:.00'·'18;00'·'∼'·'09:0022:00'·'080:30'·'17:300'·'1800'
  let s = raw.replace(/\s+/g, '').replace(/[∼～〜]/g, '~').replace(/;/g, ':').replace(/:\./g, ':').replace(/-/g, '~').replace(/\([^)]*월\)/g, '');
  s = s.replace(/(\d{2}:\d{2})(\d{2}:\d{2})/, '$1~$2').replace(/(^|\D)(\d{2})\d:/g, '$1$2:').replace(/:(\d{2})\d(?=\D|$)/g, ':$1').replace(/~(\d{2})(\d{2})(?=\D|$)/, '~$1:$2');
  if (/^0{1,2}(:00)?~(24|0{1,2})(:00)?$/.test(s) || /^24시(간)?$/.test(s)) return '24시간';
  if (!s || /^\d+시간$|^시간확인$|^\d+$/.test(s)) return '';
  const m = /(\d{1,2})(?:[:시](\d{1,2})?분?)?~(익일|익)?(\d{1,2})(?:[:시](\d{1,2})?분?)?/.exec(s);
  if (!m || (!/[:시]/.test(m[0]))) return raw;
  const a = Number(m[1]), am = Number(m[2] ?? 0);
  let b = Number(m[4]);
  const bm = Number(m[5] ?? 0);
  if (a > 24 || am > 59 || b > 30 || bm > 59) return raw;
  if (m[3] || (b < a && b <= 6)) b = b < 24 ? b + 24 : b;
  const p2 = (n: number) => String(n).padStart(2, '0');
  const end = b > 24 || (b === 24 && bm > 0) ? (b === 24 ? `밤 12:${p2(bm)}` : `새벽 ${p2(b - 24)}:${p2(bm)}`) : `${p2(b)}:${p2(bm)}`;
  if (a === 0 && am === 0 && b === 24 && bm === 0) return '24시간';
  const wk = /^(\(?평일\)?|\(?월~금\)?|주중)/.test(s) ? '평일 ' : '';
  const off = /휴관|휴무|폐쇄|미개방/.test(s) ? ' (쉬는 날 있어요)' : '';
  return `${wk}${p2(a)}:${p2(am)}~${end}${off}`;
}
/** 화장실 핀 글자: 24시간 / 닫는 시각(~18시) / '화장실' */
export function toiletTag(open: string) {
  if (open === '24시간') return '24시간';
  const m = /~(?:(새벽|밤) )?(\d{2}):(\d{2})/.exec(open);
  if (!m) return '화장실';
  if (m[1]) return m[1] === '밤' ? '~자정' : `~새벽 ${Number(m[2])}시`;
  const h = Number(m[2]);
  return h >= 24 ? '~자정' : m[3] === '00' ? `~${h}시` : `~${h}시 ${Number(m[3])}분`;
}
export interface Toilet { id: string; name: string; kind: string; addr: string; code: string; sido: SidoSlug; sg: string; dong: string; open: string; flags: string; tel: string; lat: number | null; lng: number | null }
const tRows = toilets.all;
// 원자료 정리(2026-12-03 버그 찾기 44번): 이름의 줄바꿈·겹친 빈칸은 한 칸으로, '(공사중)'·'폐쇄'는 빼고, 이름·주소가 같은 중복(916곳)은 하나만
const tSeen = new Set<string>();
export const TOILET: Toilet[] = tRows.flatMap((r) => {
  const [id, name0, kind, addr, code, open, flags, tel] = r as string[];
  const name = String(name0 ?? '').replace(/\s+/g, ' ').trim();
  if (/공사\s*중|폐쇄|폐업/.test(name)) return [];
  const key = `${name.replace(/\s/g, '')}|${String(addr ?? '').replace(/\s/g, '')}`;
  if (tSeen.has(key)) return [];
  tSeen.add(key);
  const w = where.get(code) ?? null;
  // 동 코드가 없으면(도로명만 있는 주소) 주소 앞머리로 시·군·구만
  if (!w) return [];
  const ll = toilets.geo[addr];
  return [{ id, name, kind, addr, code, sido: w[0], sg: w[1], dong: w[2], open: normOpen(open), flags, tel, lat: ll?.[0] ?? null, lng: ll?.[1] ?? null }];
});
export const TOILET_FLAG: Record<string, string> = { b: '비상벨', d: '기저귀 교환대', a: '장애인용 칸', c: '입구 CCTV' };

// ───────── 지역 묶음 ─────────
export function regions<T extends { sido: SidoSlug; sg: string }>(list: T[], sido: SidoSlug) {
  const by = new Map<string, T[]>();
  for (const x of list) if (x.sido === sido) by.set(x.sg, [...(by.get(x.sg) ?? []), x]);
  return [...by].map(([sg, xs]) => ({ sg, name: sggName(sido, sg), list: xs })).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
}
export const pharmPath = (s?: SidoSlug, sg?: string) => `/pharmacy/${s ? `${s}/` : ''}${sg ? `${sg}/` : ''}`;
export const sportPath = (s?: SidoSlug, sg?: string) => `/sports/${s ? `${s}/` : ''}${sg ? `${sg}/` : ''}`;
export const clinicPath = (s?: SidoSlug, sg?: string) => `/clinic/${s ? `${s}/` : ''}${sg ? `${sg}/` : ''}`;
export const daycarePath = (s?: SidoSlug, sg?: string) => `/childcare/${s ? `${s}/` : ''}${sg ? `${sg}/` : ''}`;
export const toiletPath = (s?: SidoSlug, sg?: string) => `/toilet/${s ? `${s}/` : ''}${sg ? `${sg}/` : ''}`;

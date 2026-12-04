// 동네 생활 자료(2026-12-01): 동네 콕보기 동 페이지 '생활' 칸 + 생활 지도(약국·공중화장실).
// 원천: scripts/fetch-life.ts(인구·나이대·약국, GitHub에서 매달 자동), scripts/build-toilet.ts(공중화장실 CSV).
// 키는 법정동 경계(src/data/geo/emd)의 c: 동은 8자리, 읍·면 아래 리는 10자리. move.ts dongCode()로 얻는다.
// 사실 숫자만. 순위·좋다/나쁘다 판정 문구를 만들지 않는다. 비교는 수도권 가운데 값(중앙값)만.
type Pop = { ym: string; d: Record<string, [number, number]> };
type Rows = { at?: string; base?: string; rows: (string | number)[][] };
const files = import.meta.glob<{ default: unknown }>('../data/life/*.json', { eager: true });
const get = <T>(n: string) => (files[`../data/life/${n}.json`]?.default as T | undefined) ?? null;
const age = get<{ ym: string; d: Record<string, number[]> }>('age');
const pop = get<Pop>('pop'), hh = get<Pop>('hh'), pharm = get<Rows>('pharmacy'), clinic = get<Rows>('clinic'), sports = get<Rows>('sports'), toilet = get<Rows>('toilet'), childcare = get<Rows>('childcare');
const toiletGeo = get<Record<string, [number, number]>>('toilet-geo') ?? {};

const countBy = (rows: (string | number)[][] | undefined, col: number) => {
  const m = new Map<string, number>();
  for (const r of rows ?? []) { const c = String(r[col] ?? ''); if (c) m.set(c, (m.get(c) ?? 0) + 1); }
  return m;
};
const pharmN = countBy(pharm?.rows, 4), toiletN = countBy(toilet?.rows, 4);

export interface DongLife {
  /** 주민등록 인구 */ pop: number | null;
  /** 세대 수 */ hh: number | null;
  /** 1인 세대 비율 %(행정동 자료를 넓이 비율로 나눈 어림값) */ one: number | null;
  /** 약국 수 */ pharm: number | null;
  /** 공중·개방화장실 수 */ toilet: number | null;
  /** 20~30대 비율 %(주민등록, 2026-12-02 또래 인구) */ young: number | null;
  /** 0~9세 아이 비율 % */ kids: number | null;
}
export function lifeOf(code: string | null | undefined): DongLife | null {
  if (!code) return null;
  const p = pop?.d[code], h = hh?.d[code], g = age?.d[code];
  const pct = (x: number) => (g && g[0] > 0 ? Math.round((x / g[0]) * 1000) / 10 : null);
  const v: DongLife = {
    pop: p ? p[0] : null, hh: p ? p[1] : null,
    one: h && h[0] > 0 ? Math.round((h[1] / h[0]) * 1000) / 10 : null,
    pharm: pharm ? pharmN.get(code) ?? 0 : null, toilet: toilet ? toiletN.get(code) ?? 0 : null,
    young: g ? pct(g[2] + g[3]) : null, kids: g ? pct(g[1]) : null,
  };
  return Object.values(v).some((x) => x != null) ? v : null;
}

/** 기준 시점(화면 '2026년 11월 말 기준' 등) */
export const LIFE_BASIS = { age: age?.ym ?? null, pop: pop?.ym ?? null, hh: hh?.ym ?? null, pharm: pharm?.at ?? null, clinic: clinic?.at ?? null, sports: sports?.at ?? null, toilet: toilet?.base ?? null, childcare: childcare?.at ?? null };

const median = (xs: number[]) => { const a = xs.filter(Number.isFinite).sort((x, y) => x - y); if (!a.length) return null; const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
/** 수도권 동(인구 자료가 있는 법정동·리) 가운데 값. 비교 문장에만 쓴다('수도권 동 가운데 값 N명') */
export const LIFE_MEDIAN = (() => {
  const codes = Object.keys(pop?.d ?? {}).filter((c) => (pop!.d[c][0] ?? 0) > 0);
  const all = codes.map((c) => lifeOf(c)!);
  const m = (k: keyof DongLife) => median(all.map((x) => x?.[k]).filter((x): x is number => x != null));
  return { pop: m('pop'), hh: m('hh'), one: m('one'), pharm: m('pharm'), toilet: m('toilet'), young: m('young'), kids: m('kids') };
})();

/** 나이 비율은 리처럼 사람이 아주 적은 곳이 많아 '동 가운데'가 낮게 나온다(20~30대 18.5%) → 수도권 사람 전체로 나눈 값(2026-12-02) */
export const AGE_ALL = (() => {
  const v = Object.values(age?.d ?? {}); const t = v.reduce((a, x) => a + (x[0] || 0), 0);
  const r = (f: (x: number[]) => number) => (t > 0 ? Math.round((v.reduce((a, x) => a + (f(x) || 0), 0) / t) * 1000) / 10 : null);
  return { young: r((x) => x[2] + x[3]), kids: r((x) => x[1]) };
})();

/** 지도용 약국: [id, 이름, 위도, 경도, 동코드, 주소, 전화, 요일별 시간(월…일, 공휴일 'HHMM-HHMM' '|' 8칸)] */
export const pharmacies = () => (pharm?.rows ?? []) as [string, string, number, number, string, string, string, string][];
/** 밤·주말 병원(2026-12-03): 약국과 같은 칸 + 9번째 진료과목('내과,소아청소년과', 내과·소아청소년과·이비인후과·가정의학과 중). 평일 밤 9시 넘어·일요일·공휴일 중 하나라도 여는 곳만(scripts/fetch-life.ts) */
/** 체육관·수영장(2026-12-03): [id, 이름, 위도, 경도, 동코드, 주소, 전화, '체육관'|'수영장'] */
export const sportsRows = () => (sports?.rows ?? []) as [string, string, number, number, string, string, string, string][];
/** 어린이집(2026-12-04): [번호, 이름, 위도, 경도, 동 코드, 주소, 전화, 유형, 정원, 현원] (scripts/fetch-childcare.ts) */
export const childcareRows = () => ((childcare?.rows ?? []) as unknown[][]).filter((r) => r.length >= 10) as [string, string, number, number, string, string, string, string, number | null, number | null][];
export const clinics = () => (clinic?.rows ?? []) as [string, string, number, number, string, string, string, string, string][];
/** 공중화장실: all = [관리번호, 이름, 구분, 주소, 동코드, 개방시간, 표시(b 비상벨·d 기저귀·a 장애인용·c CCTV), 전화], geo = { 주소: [위도, 경도] }(PC에서 geo-toilets) */
export const toilets = { all: (toilet?.rows ?? []) as string[][], geo: toiletGeo };

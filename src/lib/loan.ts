// 나라 전세대출(주택도시기금 버팀목) 이자 계산(2026-12-02 사용자 "대출이자나 이런거도 같이 볼수있음좋겠는데", "계산도되고").
// - 나라 금리표(src/data/loan/rates.json)만 쓴다. 은행 상품은 다루지 않는다(사용자 2026-12-02 '은행은 빼기', 링크 한 줄만).
// - 판정·추천 없이 '이 칸이면 연 N%, 한 달 이자 약 N만 원'만. 실제 금리·한도·자격은 은행 심사로 정해진다고 늘 함께 적는다.
// - 계산은 브라우저 안에서만(넣은 값은 어디로도 보내지 않음). 금액 단위는 만 원.
import RATES from '../data/loan/rates.json' with { type: 'json' };

export type Who = 'y' | 'n' | 'o';
export type Product = { id: string; name: string; sub: string; who: string[]; maxDep: number; limit: number; ratio: number; deps: number[]; incomes: number[]; rates: number[][] };
export type Cut = { id: string; l: string; p: number; for?: string[]; until?: string; group?: string };
export type LoanData = Omit<typeof RATES, 'checked'> & { checked: string | null; products: Product[]; cuts: Cut[] };
export const LOAN = RATES as unknown as LoanData;

export const WHO: { k: Who; l: string; s: string }[] = [
  { k: 'y', l: '청년', s: '만 19~34세' },
  { k: 'n', l: '신혼부부', s: '혼인 7년 안' },
  { k: 'o', l: '그 밖', s: '' },
];
/** 연소득 칩(만 원, 위 끝). 부부는 둘 합쳐서 */
export const INCOMES = [
  { k: 2000, l: '2천 이하' },
  { k: 4000, l: '2천~4천' },
  { k: 6000, l: '4천~6천' },
  { k: 7500, l: '6천~7천5백' },
];

/** 이 사람이 보는 대표 상품(청년→청년전용, 신혼→신혼부부전용, 그 밖→버팀목) */
export function mainProduct(who: Who, d: LoanData = LOAN): Product {
  return d.products.find((p) => p.id === (who === 'y' ? 'youth' : who === 'n' ? 'newly' : 'basic'))!;
}

/** 표에서 이 소득·보증금 칸 금리(없으면 null) */
export function cellRate(p: Product, income: number, dep: number): number | null {
  const i = p.incomes.findIndex((x) => income <= x);
  const j = p.deps.findIndex((x) => dep <= x);
  if (i < 0 || j < 0) return null;
  return p.rates[i]?.[j] ?? null;
}

export const minRate = (p: Product) => Math.min(...p.rates.flat());
export const maxRate = (p: Product) => Math.max(...p.rates.flat());

/** 쓸 수 있는 우대(기한 지난 것·다른 상품 것 뺌) */
export function cutsFor(p: Product, today: string, d: LoanData = LOAN): Cut[] {
  return d.cuts.filter((c) => (!c.for || c.for.includes(p.id)) && (!c.until || today <= c.until));
}

/** 우대 합: 같은 묶음(자녀)은 하나만, 합계 상한 cutCap(단 한 항목이 더 크면 그 값까지) */
export function cutSum(picked: Cut[], d: LoanData = LOAN): number {
  const byGroup = new Map<string, number>();
  let sum = 0;
  for (const c of picked) {
    if (c.group) byGroup.set(c.group, Math.max(byGroup.get(c.group) ?? 0, c.p));
    else sum += c.p;
  }
  for (const v of byGroup.values()) sum += v;
  const cap = Math.max(d.cutCap, ...picked.map((c) => c.p));
  return Math.round(Math.min(sum, cap) * 100) / 100;
}

export type Calc =
  | { ok: true; p: Product; rate: number; base: number; cut: number; loan: number; own: number; monthly: number; twoYears: number }
  | { ok: false; p: Product; why: string };

/** 보증금(만 원)·나·연소득(칩 위 끝)·고른 우대 → 대출·금리·한 달 이자 */
export function calcLoan(dep: number, who: Who, income: number, picked: string[] = [], today = '2026-12-02', d: LoanData = LOAN, p = mainProduct(who, d)): Calc {
  const cap = (d.incomeCap as Record<string, number>)[who] ?? 5000;
  if (!(dep > 0)) return { ok: false, p, why: '보증금을 넣어 주세요.' };
  if (dep > p.maxDep) return { ok: false, p, why: `${p.name}은 보증금 ${won(p.maxDep)} 이하 집만 돼요.` };
  const lo = [0, ...INCOMES.map((x) => x.k)][INCOMES.findIndex((x) => x.k === income)] ?? 0;
  if (lo >= cap) return { ok: false, p, why: `연소득 ${won(cap)}이 넘으면 ${who === 'n' ? '이 대출은' : '신혼부부나 자녀 둘 이상일 때만'} 받을 수 있어요.` };
  const base = cellRate(p, income, dep);
  if (base == null) return { ok: false, p, why: '이 칸은 금리표에 없어요.' };
  const cuts = cutsFor(p, today, d).filter((c) => picked.includes(c.id));
  const cut = cutSum(cuts, d);
  const rate = Math.max(d.floor, Math.round((base - cut) * 100) / 100);
  const loan = Math.min(Math.floor((dep * p.ratio) / 100) * 100, p.limit);
  const monthly = (loan * rate) / 100 / 12;
  return { ok: true, p, rate, base, cut, loan, own: dep - loan, monthly, twoYears: monthly * 24 };
}

/** 1억 5,000만 / 4,000만 / 3,500만 처럼(만 원 단위 입력). 사이트 금액 쓰는 법 한 가지(2026-12-07 전체 점검 C-6: 건물 이력 '최근 전세 7억 7천'만 달랐다) */
export function won(v: number): string {
  const e = Math.floor(v / 10000), r = Math.round(v % 10000);
  const rs = r === 0 ? '' : `${r.toLocaleString('ko-KR')}만`;
  if (!e) return rs || '0';
  return rs ? `${e}억 ${rs}` : `${e}억`;
}
/** 한 달 이자 글: '약 31만 원'(1만 원 아래는 '1만 원이 안 돼요') */
export const manWon = (v: number) => (v < 1 ? '1만 원이 안 돼요' : `약 ${Math.round(v).toLocaleString('ko-KR')}만 원`);

/** 화면에 보여도 되는지: 공식 표와 맞춰 본 날(checked)이 있어야 함. 미리 보기는 주소 ?loan=1 */
export const loanReady = (d: LoanData = LOAN) => typeof d.checked === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.checked);

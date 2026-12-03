// 동네 콕보기(2026-12-01 사용자 '이사 어디 가지 판단 기준', '1순위는 출퇴근 거리랑 집값')용 '예산 안 거래 수' 칸 나누기.
// 동마다·유형마다 최근 12개월 실거래를 금액 칸으로 세어 둔다 → 브라우저가 예산을 받으면 칸을 더해 '예산 안 거래 N건'을 바로 센다.
// 칸 경계를 예산 단추(1천만 원 단위)와 맞춰서 단추로 고른 예산은 정확히 센다. 개별 거래·층·지번은 남기지 않는다(건수만).
// 전세: 보증금 1천만 원 칸(b = 올림(보증금/1000), 최대 J_MAX = 20억 이상 한 칸)
// 월세: 보증금 500만 원 칸 × 월세 5만 원 칸(최대 각각 W_DMAX·W_MMAX)
export const KOK = { MONTHS: 12, J_STEP: 1000, J_MAX: 200, W_DSTEP: 500, W_DMAX: 60, W_MSTEP: 5, W_MMAX: 60 } as const;
/** 한 유형: j = [칸, 건수, 칸, 건수, …], w = [보증금 칸, 월세 칸, 건수, …] */
export type KokHist = { j: number[]; w: number[] };
export type KokType = 'v' | 'o' | 'a' | 'h';

export class HistAcc {
  private j = new Map<number, number>();
  private w = new Map<number, number>();
  add(deposit: number, monthly: number) {
    if (monthly === 0) {
      const b = Math.min(KOK.J_MAX, Math.max(0, Math.ceil(deposit / KOK.J_STEP)));
      this.j.set(b, (this.j.get(b) ?? 0) + 1);
    } else {
      const d = Math.min(KOK.W_DMAX, Math.max(0, Math.ceil(deposit / KOK.W_DSTEP)));
      const m = Math.min(KOK.W_MMAX, Math.max(0, Math.ceil(monthly / KOK.W_MSTEP)));
      const k = d * 1000 + m;
      this.w.set(k, (this.w.get(k) ?? 0) + 1);
    }
  }
  get empty() { return !this.j.size && !this.w.size; }
  out(): KokHist {
    return {
      j: [...this.j].sort((a, b) => a[0] - b[0]).flat(),
      w: [...this.w].sort((a, b) => a[0] - b[0]).flatMap(([k, c]) => [Math.floor(k / 1000), k % 1000, c]),
    };
  }
}

/** 예산 안 건수와 전체 건수. 월세는 보증금·월세 둘 다 예산 안 */
export function countIn(h: KokHist | undefined, kind: 'j' | 'w', dep: number, mon = 0): [number, number] {
  if (!h) return [0, 0];
  let hit = 0, all = 0;
  if (kind === 'j') {
    for (let i = 0; i < h.j.length; i += 2) { all += h.j[i + 1]; if (h.j[i] * KOK.J_STEP <= dep) hit += h.j[i + 1]; }
  } else {
    for (let i = 0; i < h.w.length; i += 3) { all += h.w[i + 2]; if (h.w[i] * KOK.W_DSTEP <= dep && h.w[i + 1] * KOK.W_MSTEP <= mon) hit += h.w[i + 2]; }
  }
  return [hit, all];
}


/** '담은 동네 나란히'의 같은 예산 넓이 칸(src/lib/kok-more.ts가 미리 계산, 브라우저가 읽음).
 *  전세 5천만~6억 5천만 간격 12칸, 월세 보증금 단추 5 × 월세 단추 5 = 25칸. 값은 예산 안 거래 넓이(평) 가운데값, 0은 거래 적음 */
export const MORE_J = Array.from({ length: 12 }, (_, i) => (i + 1) * 5000);
export const MORE_WD = [500, 1000, 2000, 3000, 5000], MORE_WM = [40, 50, 60, 80, 100];
export type KokMore = { to: string; d: Record<string, { a: Partial<Record<KokType, { j: number[]; w: number[] }>>; y: Partial<Record<KokType, number>>; w?: { m: string[]; mn: number; p: string[]; pn: number }; l?: KokLife }> };
/** 동마다 [역까지 오르막 m(가까운 역 기준, 없으면 null), 편의점·마트·코인빨래방·소아과 걸어서 분(15분 안에 없으면 0), 가장 가까운 천·공원 이름, 걸어서 분(없으면 0)] */
export type KokLife = [number | null, number, number, number, number, string, number];
export function pyIn(m: KokMore | null, code: string, t: KokType, k: 'j' | 'w', dep: number, mon: number): { py: number; approx: boolean } | null {
  const a = m?.d[code]?.a[t]; if (!a) return null;
  if (k === 'j') {
    const i = Math.min(MORE_J.length, Math.floor(dep / 5000)) - 1;
    if (i < 0) return null;
    return a.j[i] ? { py: a.j[i], approx: MORE_J[i] !== dep } : null;
  }
  const di = MORE_WD.indexOf(dep), mi = MORE_WM.indexOf(mon);
  if (di < 0 || mi < 0) return null;
  const v = a.w[di * MORE_WM.length + mi];
  return v ? { py: v, approx: false } : null;
}

/** 예산 안 거래의 몫 한 마디(동네 찾기 목록·카드·동 화면이 같은 말을 쓰게, 개선 15). '10건 중 N건'. 거래 5건 미만이면 건수 그대로 */
export function budgetShare(h: number, all: number) {
  if (!all || !h) return '예산 안 거래 없음';
  if (all < 5) return `거래 ${all}건 중 <b>${h}건</b> 예산 안`;
  const n = Math.round((h / all) * 10);
  return n < 1 ? '예산 안 집이 <b>드물어요</b>' : `10건 중 <b>${n}건</b> 예산 안`;
}

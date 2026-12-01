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


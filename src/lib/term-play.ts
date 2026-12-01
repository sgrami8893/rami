// '만져 보기' 막대 값(2026-12-01 초보 세입자 배우기). 빌드 때 쓰고, 브라우저 스크립트(scripts/ui/term-play.ts)가 그린다.
// 거래 원본은 페이지에 싣지 않으므로, 실거래 분포의 분위수(최저·10%·25%·가운데·75%·90%·최고)를 이어 막대를 그린다.
// 막대 수는 홀수로 맞춰 한가운데 막대 값이 실제 시세(중위값)와 정확히 같다.
export interface PlayDist { n: number; min: number; p10?: number; p25: number; median: number; p75: number; p90?: number; max: number }
export const PLAY_MAX = 15;
export const PLAY_MIN = 5;

export function playPoints(d: PlayDist): { values: number[]; drawn: boolean } | null {
  if (!d || d.n < PLAY_MIN) return null;
  let n = Math.min(d.n, PLAY_MAX);
  if (n % 2 === 0) n -= 1;
  const knots: [number, number][] = [[0, d.min], ...(d.p10 !== undefined ? [[0.1, d.p10] as [number, number]] : []), [0.25, d.p25], [0.5, d.median], [0.75, d.p75], ...(d.p90 !== undefined ? [[0.9, d.p90] as [number, number]] : []), [1, d.max]];
  const at = (r: number) => {
    for (let i = 1; i < knots.length; i++) {
      const [r0, v0] = knots[i - 1], [r1, v1] = knots[i];
      if (r <= r1) return v0 + (v1 - v0) * (r1 === r0 ? 0 : (r - r0) / (r1 - r0));
    }
    return d.max;
  };
  const values = Array.from({ length: n }, (_, i) => (i === (n - 1) / 2 ? d.median : Math.round(at(i / (n - 1)) / 100) * 100));
  values.sort((a, b) => a - b);
  values[(n - 1) / 2] = d.median;
  return { values, drawn: d.n > n };
}

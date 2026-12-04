// 집 공부 '우리 숫자' 칸 예시(빌드 때만, rent.ts가 Vite 전용이라 study.ts와 나눔).
// 특정 동네를 꼽지 않도록 거래가 넉넉한 동을 고르게 섞어 두고, 브라우저가 무작위로 하나를 보여 준다('다른 동네 보기'로 넘김).
import { stats, periodText, rentPath, hasDongPage } from './rent.ts';
import { renewTop } from './renew-top.ts';
import { manwon } from '../../scripts/lib/rent.ts';

const hrefOf = (a: (typeof stats.areas)[number]) => rentPath(a.sido, a.sigungu, a.dong);
const spread = <T,>(xs: T[], k: number) => { const step = Math.max(1, Math.floor(xs.length / k)); return xs.filter((_, i) => i % step === 0).slice(0, k); };
export const STUDY_PERIOD = periodText();

/** 재계약 오른 폭: [이름, 건수, 가운데 %, 내림, 그대로, 5%까지, 5% 넘게, 갱신요구권 쓴 계약 가운데 %|null, 동 화면] */
export type RenewSample = [string, number, number, number, number, number, number, number | null, string];
export function renewSamples(k = 24): RenewSample[] {
  const xs = stats.areas.flatMap((a) => {
    if (!a.dong || !hasDongPage(a)) return [];
    const t = renewTop(a);
    if (!t || t.d.n < 30) return [];
    const ur = Object.values(a.byType).find((x) => x?.renew && (t.k === '전세' ? x.renew.jeonse : x.renew.wolse) === t.d)?.renew?.usedRight;
    const d = t.d, up5 = d.n - d.down - d.same - d.over5;
    return [[`${a.sigunguName} ${a.dong} ${t.nm} ${t.k}`, d.n, d.median, d.down, d.same, up5, d.over5, t.k === '전세' && ur ? ur.median : null, hrefOf(a)] as RenewSample];
  });
  return spread(xs, k);
}

/** 시세: [이름, 건수, 가운데, 10건 중 8건 아래, 위, 동 화면] (빌라 전세, 넓이 섞임) */
export type PriceSample = [string, number, string, string, string, string];
export function priceSamples(k = 24): PriceSample[] {
  const xs = stats.areas.flatMap((a) => {
    const j = a.dong && hasDongPage(a) ? a.byType.villa?.jeonse : null;
    if (!j || j.n < 30 || j.p10 === undefined || j.p90 === undefined) return [];
    return [[`${a.sigunguName} ${a.dong} 빌라 전세`, j.n, manwon(j.median), manwon(j.p10), manwon(j.p90), hrefOf(a)] as PriceSample];
  });
  return spread(xs, k);
}

/** 수도권 전체 재계약(시·군·구 칸만 더해 겹치지 않게): 건수와 그대로·5% 넘게·내림 비율(%) */
export function renewTotals() {
  let n = 0, same = 0, down = 0, over5 = 0;
  for (const a of stats.areas) {
    if (a.dong !== null) continue;
    for (const t of Object.values(a.byType)) for (const d of [t?.renew?.jeonse, t?.renew?.wolse]) if (d) { n += d.n; same += d.same; down += d.down; over5 += d.over5; }
  }
  const p = (x: number) => (n ? Math.round((x / n) * 100) : 0);
  return { n, same: p(same), down: p(down), over5: p(over5) };
}

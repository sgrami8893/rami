// 10걸음 '시세 보기' 칸 예시(빌드 때만, rent.ts가 Vite 전용이라 first-steps.ts와 나눔).
import { stats } from './rent.ts';
import { playPoints } from './term-play.ts';

/** '시세 보기' 칸 예시 동네: 특정 동네를 꼽지 않도록 빌라 전세 거래가 넉넉한 동을 고르게 섞어 두고, 브라우저가 무작위로 하나를 고른다 */
export function priceSamples(k = 24) {
  const xs = stats.areas.filter((a) => a.dong && (a.byType.villa?.jeonse?.n ?? 0) >= 30);
  const step = Math.max(1, Math.floor(xs.length / k));
  return xs.filter((_, i) => i % step === 0).slice(0, k).flatMap((a) => {
    const p = playPoints(a.byType.villa!.jeonse!);
    return p ? [{ w: `${a.sigunguName} ${a.dong} 빌라 전세`, n: a.byType.villa!.jeonse!.n, v: p.values }] : [];
  });
}

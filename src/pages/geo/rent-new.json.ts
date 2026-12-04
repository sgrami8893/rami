// 동 코드 → 가장 최근 올라온 날의 새 전월세 계약 줄(2026-12-04 사용자 시안 3 '새' 표시).
// 내 월세를 넣은 사람에게만 쓴다(dong-near.ts): 같은 종류·넓이 띠 새 계약이 올라온 동 이름표에 '새'. 원본 src/data/rent-new.json(층·지번 없음)
// 모양: { day: YYMMDD, d: { 동코드: [종류, 넓이10㎡, 보증금, 월세][] } }
import type { APIRoute } from 'astro';
import { dongCode } from '../../lib/move.ts';
import type { NewFile } from '../../../scripts/lib/rent-new.ts';
const files = import.meta.glob<NewFile>('../../data/rent-new.json', { eager: true, import: 'default' });
export const GET: APIRoute = () => {
  const f = Object.values(files)[0];
  const day = Math.max(0, ...Object.keys(f?.days ?? {}).filter((k) => (f!.days[k] ?? 0) > 0).map(Number));
  const d: Record<string, [number, number, number, number][]> = {};
  for (const [k, rows] of Object.entries(f?.d ?? {})) {
    const [sido, sg, dong] = k.split('/');
    const c = dongCode(sido as never, sg, dong);
    const xs = rows.filter((r) => r[0] === day).map((r) => [r[1], r[2], r[3], r[4]] as [number, number, number, number]);
    if (c && xs.length) d[c] = xs;
  }
  return new Response(JSON.stringify({ day, d }), { headers: { 'Content-Type': 'application/json' } });
};

/// <reference types="vite/client" />
// 어디나 같은 정보 찾기(전체 점검 C-9, 2026-12-04 사용자 '헬스장 가까운 게 좋은 건가? 다 있는 거 아닌가?').
// 수도권 동(사람 300명 넘는 곳)마다 가장 가까운 곳까지 걸어서 분을 재고, 사는 사람 수로 무게를 둬서
// '걸어서 10분 안인 사람 비율'과 가운데 값·위 20% 값을 낸다. 75% 넘으면 '흔함' = 동네끼리 차이가 안 나는 정보.
// 그리고 첫 화면 이름표(home-traits.ts)·동 화면 '알고 보면'(dong-fact.ts)에 흔한 종류가 나오는 동이 몇 곳인지 센다(2026-12-07 결정 3).
// 잰 흔한 종류가 src/lib/common.ts COMMON_NOW와 다르면 알린다(하루 카드·나란히·동네 찾기 글은 scripts/test/common-kinds.test.ts가 그 목록으로 본다).
import { lifeOf } from '../../src/lib/life.ts';
import { shopsNear } from '../../src/lib/shops.ts';
import { walkMin } from '../lib/tour.ts';
import { liveCenter } from '../../src/lib/move.ts';
import { buildHomeTraits } from '../../src/lib/home-traits.ts';
import { dongFacts } from '../../src/lib/dong-fact.ts';
import { COMMON_SHARE, COMMON_MIN, COMMON_NOW } from '../../src/lib/common.ts';
import sub from '../../src/data/subway.json' with { type: 'json' };

const emd = import.meta.glob<{ features: { properties: Record<string, unknown> }[] }>('../../src/data/geo/emd/*.json', { eager: true, import: 'default' });
const S = (sub as unknown as { s: [string, string, number, number][] }).s;
const meters = (a: [number, number], b: [number, number]) => Math.hypot(b[0] - a[0], (b[1] - a[1]) * Math.cos((a[0] * Math.PI) / 180)) * 111_320;
export const COMMON = COMMON_SHARE, WITHIN = COMMON_MIN;
/** 이름표 글자 앞머리 → 종류(흔함 판정과 맞대기) */
const LABEL_KIND: [RegExp, string][] = [[/^빨래방/, 'laundry'], [/^헬스장/, 'gym'], [/^마트/, 'mart'], [/^소아과/, 'kids'], [/^편의점/, 'conv'], [/^카페/, 'cafe'], [/^역 /, 'st']];

export function run() {
  const rows: { pop: number; v: Record<string, number | null> }[] = [];
  const centers = new Map<string, [number, number]>();
  for (const [p, g] of Object.entries(emd)) for (const f of g.features) {
    const { c, l, k } = f.properties as { c: string; l: [number, number]; k: string };
    if (!c || !l) continue;
    const ll = liveCenter(p.split('/').pop()!.replace(/\.json$/, ''), k, l) ?? l;
    centers.set(c, ll);
    const pop = lifeOf(c)?.pop ?? 0; if (pop < 300) continue;
    let best = Infinity; for (const s of S) best = Math.min(best, meters(ll, [s[2], s[3]]));
    const v: Record<string, number | null> = { st: walkMin(best) };
    for (const x of shopsNear(ll)) v[x.k] = x.min;
    rows.push({ pop, v });
  }
  const T = rows.reduce((a, r) => a + r.pop, 0);
  const kinds = [...new Set(rows.flatMap((r) => Object.keys(r.v)))];
  const wq = (pairs: [number, number][], p: number) => { const s = [...pairs].sort((a, b) => a[0] - b[0]); let a = 0; for (const [x, w] of s) { a += w; if (a >= p * T) return x; } return s.at(-1)?.[0] ?? 0; };
  const table = kinds.map((k) => {
    const pairs = rows.map((r) => [r.v[k] ?? 999, r.pop] as [number, number]);
    const share = pairs.filter(([x]) => x <= WITHIN).reduce((a, [, w]) => a + w, 0) / T;
    return { k, share: Math.round(share * 100), mid: wq(pairs, 0.5), top20: wq(pairs, 0.2), common: share >= COMMON };
  }).sort((a, b) => b.share - a.share);
  const common = new Set(table.filter((x) => x.common).map((x) => x.k));
  const hits = new Map<string, number>();
  for (const [, t] of buildHomeTraits(centers)) for (const l of new Set([...t[1], ...t[2]])) {
    const k = LABEL_KIND.find(([re]) => re.test(l))?.[1];
    if (k && common.has(k)) hits.set(k, (hits.get(k) ?? 0) + 1);
  }
  // 동 화면 '알고 보면' 사실(dong-fact.ts k = 가게 종류 열쇠일 때)
  const facts = new Map<string, number>();
  for (const [, f] of dongFacts()) if (common.has(f.k)) facts.set(f.k, (facts.get(f.k) ?? 0) + 1);
  // 잰 흔한 종류와 COMMON_NOW가 같은지(다르면 common.ts를 고치고 하루 카드·나란히·동네 찾기 글을 다시 본다)
  const now = new Set(Object.keys(COMMON_NOW));
  const drift = [...[...common].filter((k) => !now.has(k)).map((k) => `+${k}`), ...[...now].filter((k) => !common.has(k)).map((k) => `-${k}`)];
  return { dongs: rows.length, table, hits: [...hits], facts: [...facts], drift };
}

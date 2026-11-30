// 행정동 → 법정동(2026-11-30 사용자 결정): 사이트의 동은 모두 법정동. 행정동 이름(망원1동·은행1동 등)으로 찾거나 골라도
// 그 행정동 넓이를 가장 많이 차지하는 법정동으로 이어 준다. 표는 scripts/geo/build-hdong.py가 행안부 구역 도형으로 만든다.
import table from '../data/geo/hdong.json';
type T = Record<string, Record<string, [string, number][]>>;
const T = table as unknown as T;
/** 행안부 이름은 '망원제1동' → 사람들이 쓰는 '망원1동'도 같이 */
const forms = (h: string) => [...new Set([h, h.replace(/제(\d)/, '$1')])];
/** 이 법정동으로 이어지는 행정동 이름들(법정동과 이름이 같은 것은 뺌). has가 있으면 그 법정동 중 페이지 있는 첫 곳을 대표로 */
export function hdongOf(sido: string, sg: string, dong: string, has?: (d: string) => boolean): string[] {
  const m = T[`${sido}__${sg}`];
  if (!m) return [];
  const out: string[] = [];
  for (const [h, ls] of Object.entries(m)) {
    const top = has ? ls.find(([d]) => has(d))?.[0] : ls[0]?.[0];
    if (top === dong) for (const f of forms(h)) if (f !== dong) out.push(f);
  }
  return out;
}

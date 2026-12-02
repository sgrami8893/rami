// 역까지 오르막(2026-12-02): 가까운 역에서 이 동네 집(전월세 거래 건물)들까지 걸으면 몇 m 올라가는지. 사실 숫자만, '언덕 동네' 같은 판정 없음.
// 원천: scripts/geo/build-elev.py(Copernicus DEM GLO-30) → src/data/elev.json { d: {동코드: [건물 수, 동 안 높낮이m, [[역 번호, 오르막m], ...]]} }
// 역 번호는 src/data/subway.json s 배열 순서(출퇴근 계산 kok-commute.ts와 같은 그래프).
import raw from '../data/elev.json' with { type: 'json' };
import sub from '../data/subway.json' with { type: 'json' };
import { DATA_SOURCES } from '../config.ts';

type Row = [number, number, [number, number][]];
const E = raw as { at: string; d: Record<string, Row> };
const S = (sub as { s: [string, string, number, number][] }).s;
const km = (a: [number, number], b: [number, number]) => Math.hypot((a[0] - b[0]) * 111.32, (a[1] - b[1]) * 111.32 * Math.cos((a[0] * Math.PI) / 180));

/** 5m 안쪽은 30m 땅 높이 자료로 가리기 어려워 '거의 없음'으로 본다 */
export const FLAT_M = 5;

/** 동 화면용: 동 가운데에서 가장 가까운 역 기준 오르막 */
export function elevOf(code: string | null | undefined, center: [number, number] | null) {
  const r = code ? E.d[code] : undefined;
  if (!r || !r[2].length) return null;
  const seen = new Set<string>(); // 같은 역 이름(환승역 여러 노선)은 한 번만
  const near = (center ? [...r[2]].sort((x, y) => km(center, [S[x[0]][2], S[x[0]][3]]) - km(center, [S[y[0]][2], S[y[0]][3]])) : r[2])
    .filter((x) => !seen.has(S[x[0]][0]) && !!seen.add(S[x[0]][0])).slice(0, 2).map((x) => ({ st: S[x[0]][0], up: x[1] }));
  return { st: near[0].st, up: near[0].up, next: near[1] ?? null, range: r[1], ups: r[2] };
}

/** 수도권 동 가운데 값(각 동의 가장 가까운 역 기준 오르막의 중앙값). 비교 한 줄에만 쓴다 */
export const ELEV_MEDIAN = (() => {
  const v = Object.values(E.d).filter((r) => r[2].length).map((r) => Math.min(...r[2].map((x) => x[1]))).sort((a, b) => a - b);
  return v.length ? v[Math.floor(v.length / 2)] : null;
})();

export const ELEV_SOURCE = { ...DATA_SOURCES.elev, label: '계산', date: E.at };

// 지하철 막차(2026-12-02 사용자 'ㄱㄱ'): 동 가운데에서 가장 가까운 역의 가장 늦은 열차. 시각표 그대로, 판정 없음.
// 원천: scripts/geo/build-lasttrain.py(철도산업정보센터 열차별 운행시각표) → src/data/lasttrain.json
//   { d: {"역 번호": [[다음 역 번호, 종착역 번호, 평일 분, 휴일 분(-1 없음)], ...]} }, 분은 그날 0시부터(자정 넘으면 1440 이상)
// 역 번호는 src/data/subway.json s 배열 순서(출퇴근 계산 kok-commute.ts와 같은 그래프).
import raw from '../data/lasttrain.json';
import sub from '../data/subway.json';
import { DATA_SOURCES } from '../config.ts';
import { clock } from './clock.ts';
export { clock };

const T = raw as unknown as { at: string; d: Record<string, [number, number, number, number][]> };
const S = (sub as unknown as { s: [string, string, number, number][] }).s;
const km = (a: [number, number], b: [number, number]) => Math.hypot((a[0] - b[0]) * 111.32, (a[1] - b[1]) * 111.32 * Math.cos((a[0] * Math.PI) / 180));

/** 동 화면용: 동 가운데에서 2km 안 가장 가까운 역(이름 기준, 환승역은 모든 노선)의 가장 늦은 평일 열차 */
export function lastOf(center: [number, number] | null) {
  if (!center) return null;
  let best = -1, bd = 2;
  S.forEach((s, i) => { const d = km(center, [s[2], s[3]]); if (d < bd && T.d[i]) { bd = d; best = i; } });
  if (best < 0) return null;
  const nm = S[best][0];
  const all = S.flatMap((s, i) => (s[0] === nm ? (T.d[i] ?? []).map((r) => ({ line: s[1], r, at: [s[2], s[3]] as [number, number] })) : []));
  // 바로 옆 역에서 끝나는 짧은 열차(충정로 → 애오개행, 서원 → 관악산행)는 집에 가는 막차로 읽히므로 뺀다(2026-12-03 버그 87). 그런 것만 있으면 그대로
  const far = all.filter((x) => x.r[1] !== x.r[0] && km(x.at, [S[x.r[1]][2], S[x.r[1]][3]]) >= 3);
  const rows = far.length ? far : all;
  if (!rows.length) return null;
  const top = rows.reduce((a, b) => (b.r[2] > a.r[2] ? b : a));
  // 반대 방향(같은 노선, 다음 역이 다른 쪽) 막차도: 집에 오는 막차와 나가는 막차가 다르다(개선 3, 2026-12-03)
  const opp = rows.filter((x) => x.line === top.line && x.r[0] !== top.r[0] && S[x.r[0]][0] !== S[top.r[0]][0]);
  const o = opp.length ? opp.reduce((a, b) => (b.r[2] > a.r[2] ? b : a)) : null;
  return {
    st: nm, km: Math.round(bd * 10) / 10, at: top.at, line: top.line, term: S[top.r[1]][0], wk: top.r[2], hol: top.r[3] >= 0 ? top.r[3] : null,
    back: o ? { term: S[o.r[1]][0], wk: o.r[2], hol: o.r[3] >= 0 ? o.r[3] : null } : null,
  };
}

export const LAST_SOURCE = { ...DATA_SOURCES.kric, label: '시각표', date: T.at };

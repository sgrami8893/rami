// '임대·청약'(/apply/, 2026-12-07 사용자 "GH LH SH 모든 임대 … 청약까지 … 언제든지 볼 수 있게 메뉴에 첫 화면에 … 지도에서도").
// 지금 접수 중이거나 곧 받는 공고만 한 목록·한 지도에 모은다. 판정·추천 말 없이 사실(금액·날짜)만, 자세한 건 공고 원문 링크.
//  - 임대: 마이홈포털 모집공고 + 그 공고가 걸린 단지(src/lib/pubrent.ts, LH·SH·GH·iH·도시공사)
//  - 청약: 청약홈 분양정보(scripts/fetch-apply.ts → src/data/apply.json). 파일이 없으면 개발 화면에서만 견본.
import sample from '../../scripts/fixtures/apply.sample.json';
import { PUB, type PubRow } from './pubrent.ts';
import { py } from './pyeong.ts';

export type ApUnit = [string, number, number]; // [형 이름, 면적 ㎡, 금액 만원]
/** [id, 이름, 종류, 시·도, 시·군·구, 공급 위치, 위도, 경도, 자리 정확(1)/동 가운데(0), 세대 수, 접수 시작, 접수 끝, 발표일, 입주 예정 YYYYMM, 공고 링크, 형별 금액] */
export type ApRow = [string, string, string, string, string, string, number, number, number, number, string, string, string, string, string, ApUnit[]];
export type ApFile = { at: string; sample?: boolean; a: ApRow[] };
const real = Object.values(import.meta.glob<ApFile>('../data/apply.json', { eager: true, import: 'default' }))[0];
export const APPLY: ApFile | null = real ?? (import.meta.env.DEV ? (sample as unknown as ApFile) : null);

import { todayK, md, eok, type ApPin, type ApItem } from './apply-fmt.ts';
export * from './apply-fmt.ts';

const rentTxt = (m: number) => (m >= 1 ? `${+m.toFixed(1)}만` : m > 0 ? `${Math.round(m * 10000).toLocaleString('ko-KR')}원` : '0');
export const instName = (s: string) => s.replace(/^LH.*$/, 'LH').replace(/^SH공사$/, 'SH').replace(/^서울주택도시공사$/, 'SH').replace(/^경기주택도시공사$/, 'GH').replace(/^인천도시공사$/, 'iH');
const sidoShort = (s: string) => s.replace(/특별시|광역시/, '').replace('경기도', '경기');

/** 청약 형별 금액을 평마다 한 줄로(같은 평의 여러 형은 가장 낮은 값~가장 높은 값), 많으면 6줄까지 */
const byPy = (us: ApUnit[]): [string, string][] => {
  const m = new Map<number, [number, number]>();
  for (const u of us) { const k = py(u[1]), c = m.get(k); m.set(k, c ? [Math.min(c[0], u[2]), Math.max(c[1], u[2])] : [u[2], u[2]]); }
  return [...m.entries()].sort((a, b) => a[0] - b[0]).slice(0, 6).map(([k, [lo, hi]]) => [`${k}평`, hi > lo ? `${eok(lo)}~${eok(hi)}` : eok(lo)]);
};
const rentPin = (r: PubRow): ApPin => {
  const u = r[9][0];
  return { id: `r:${r[0]}`, nm: r[1], ll: [r[5], r[6]],
    v: u ? `${u[1] >= 10000 ? eok(u[1]) : u[1].toLocaleString('ko-KR')}/${rentTxt(u[2])}` : r[2],
    s: u ? `${r[2]} · ${py(u[0])}평` : instName(r[3]),
    rows: r[9].map(([a, d, m]) => [`${py(a)}평`, `보증금 ${eok(d)} · 월 ${rentTxt(m)}`] as [string, string]),
    note: [r[2], instName(r[3]), r[4] ? `${r[4].toLocaleString('ko-KR')}세대` : '', r[8] ? `${r[8]}년 준공` : ''].filter(Boolean).join(' · ') };
};

/** 지금 접수 중·곧 접수 공고(임대 + 청약), 마감 빠른 순. 빌드 날 기준(날마다 새벽 배포) */
export function applyItems(pub = PUB, ap = APPLY, t = todayK()): ApItem[] {
  const out: ApItem[] = [];
  if (pub) {
    for (const n of pub.n) {
      if (n[5] && n[5] < t) continue;
      const hs = pub.h.filter((r) => r[10] === n[0]);
      const u = hs.flatMap((r) => r[9]).sort((a, b) => a[1] - b[1])[0];
      out.push({ k: 'r', id: `r${n[0]}`, nm: n[1].replace(/^\[[^\]]+\]\s*/, ''), where: [sidoShort(n[7]), n[8]].filter(Boolean).join(' '), who: instName(n[2]), type: n[3], b: n[4], e: n[5], url: n[6],
        price: u ? `보증금 ${eok(u[1])} · 월 ${rentTxt(u[2])}부터` : '', pins: hs.map(rentPin), extra: !hs.length && /매입|전세임대/.test(n[3]) ? '집이 여러 곳' : '' });
    }
  }
  if (ap) {
    for (const r of ap.a) {
      if (!r[11] || r[11] < t) continue;
      const us = r[15], lo = us.length ? Math.min(...us.map((u) => u[2])) : 0, hi = us.length ? Math.max(...us.map((u) => u[2])) : 0;
      const price = lo ? `분양가 ${eok(lo)}${hi > lo ? `~${eok(hi)}` : ''}` : '';
      const u0 = us.find((u) => u[2] === lo);
      const mv = r[13].length === 6 ? `${r[13].slice(0, 4)}년 ${Number(r[13].slice(4))}월 입주 예정` : '';
      const pin: ApPin | null = r[6] && r[7] ? { id: `a:${r[0]}`, nm: r[1], ll: [r[6], r[7]], v: lo ? `분양가 ${eok(lo)}${hi > lo ? '~' : ''}` : r[2],
        s: [u0 ? `${py(u0[1])}평` : '', r[9] ? `${r[9].toLocaleString('ko-KR')}${/오피스텔/.test(r[2]) ? '실' : '세대'}` : ''].filter(Boolean).join(' · '),
        ...(r[8] ? {} : { approx: 1 as const }),
        rows: byPy(us),
        note: [r[2], r[9] ? `${r[9].toLocaleString('ko-KR')}${/오피스텔/.test(r[2]) ? '실' : '세대'}` : '', mv, r[12] ? `발표 ${md(r[12])}` : ''].filter(Boolean).join(' · ') } : null;
      out.push({ k: 'a', id: `a${r[0]}`, nm: r[1], where: [r[3], r[4]].filter(Boolean).join(' '), who: '', type: r[2], b: r[10], e: r[11], url: r[14], price, pins: pin ? [pin] : [] });
    }
  }
  // 날짜 빠른 순: 받는 중이면 끝나는 날, 곧 받는 것이면 시작하는 날
  const key = (x: ApItem) => (x.b && x.b > t ? x.b : x.e || '99999999');
  return out.sort((a, b) => key(a).localeCompare(key(b)) || a.nm.localeCompare(b.nm, 'ko'));
}
export const applyCount = (items = applyItems()) => ({ r: items.filter((x) => x.k === 'r').length, a: items.filter((x) => x.k === 'a').length });
export const APPLY_AT = [PUB?.at, APPLY?.at].filter(Boolean).sort().at(-1) ?? '';
export const APPLY_SAMPLE = !!(PUB?.sample || APPLY?.sample);

// 화면 그림 비교(2026-12-07 사용자 'ㅇㅇ', 자동화 5) 규칙. 찍기는 scripts/e2e/shots.mjs, 비교는 scripts/e2e/shot-diff.mjs.
// PR이 만든 화면을 dev 미리보기와 같은 조건(가짜 바탕 지도·움직임 끔·/api 막음)으로 찍어 견준다.
import { SMOKE_PAGES } from './smoke.ts';

export const SHOT_WIDTHS = [375, 390, 1024, 1280, 1440];
/** 찍을 화면: 배포 뒤 확인과 같은 주요 화면 */
export const SHOT_PAGES: string[] = SMOKE_PAGES.map((p) => p.path);
/** 다른 픽셀이 이 비율을 넘으면 '바뀜'(글꼴 가장자리 흔들림은 넘지 않게) */
export const CHANGE_RATIO = 0.002;

export const viewportOf = (w: number) => (w < 1024 ? { width: w, height: w <= 375 ? 812 : 844, mobile: true } : { width: w, height: 900, mobile: false });

export function shotName(path: string, w: number): string {
  const slug = path === '/' ? 'home' : path.split('/').filter(Boolean).map((s) => (/^[\w-]+$/.test(s) ? s : 'x' + [...new TextEncoder().encode(s)].map((b) => b.toString(16)).join('').slice(0, 12))).join('-');
  return `${slug.toLowerCase()}-${w}.png`;
}

export const isChanged = (d: { diffPx: number; totalPx: number; sizeDiff: boolean }) => d.sizeDiff || d.diffPx / Math.max(d.totalPx, 1) > CHANGE_RATIO;

export type DiffRow = { name: string; path: string; width: number; diffPx: number; totalPx: number; sizeDiff: boolean; changed: boolean; missing?: 'base' | 'head' };

/** PR 댓글. imgBase 아래에 이름 그대로 '기준|PR|차이' 붙인 그림이 있다고 본다 */
export function diffReport(rows: DiffRow[], imgBase: string, note = ''): string {
  const ch = rows.filter((r) => r.changed);
  const out = ['<!-- visual-diff -->', `### 화면 그림 비교 — 바뀐 화면 ${ch.length ? ch.length + '장' : '없음'} (찍은 ${rows.length}장, 폭 ${SHOT_WIDTHS.join('·')})`, ''];
  if (note) out.push(note, '');
  if (!ch.length) { out.push('dev 미리보기와 견줘 눈에 띄게 달라진 화면이 없어요.'); return out.join('\n'); }
  out.push('왼쪽 dev 미리보기 · 가운데 이 PR · 오른쪽 다른 곳(빨강). 의도한 변화면 그대로 두면 돼요.', '');
  for (const r of ch) {
    const why = r.missing ? (r.missing === 'base' ? '새 화면(기준 없음)' : '이 PR에서 안 찍힘') : r.sizeDiff ? '크기가 달라짐' : `${((r.diffPx / r.totalPx) * 100).toFixed(1)}% 달라짐`;
    out.push(`<details${ch.length <= 6 ? ' open' : ''}><summary><b>${r.path}</b> 폭 ${r.width} — ${why}</summary>`, '', `![${r.path} ${r.width}](${imgBase}/${r.name})`, '', '</details>');
  }
  return out.join('\n');
}

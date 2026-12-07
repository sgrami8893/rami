// 배포 뒤 확인(스모크, 2026-12-07 사용자 'ㅇㅇ' 자동화 6) 판정 규칙. 브라우저는 scripts/e2e/smoke.mjs가 돌리고, 여기는 결과만 판정한다.
// 깨짐(breaks) = 사이트를 이전 배포로 되돌릴 이유: 안 열림·빈 화면·지도 안 뜸·핀 0개.
// 살펴볼 것(warns) = 이슈로만 알림: 네이버 대신 예비 지도, 브라우저 JS 오류, 느림. (바깥 사정일 수 있어 되돌리지 않는다)

export type PageSpec = { path: string; name: string; map: boolean; needMarks?: boolean };
export type PageResult = {
  path: string; device: 'PC' | '폰'; status: number; textLen: number; errors: string[]; ms: number;
  map?: { made: boolean; base: string; marks: number };
};
export type Finding = { key: string; text: string };

/** 확인할 주요 화면(PC 1440·폰 390 둘 다). 화면을 늘리면 여기만 고친다 */
export const SMOKE_PAGES: PageSpec[] = [
  { path: '/', name: '첫 화면', map: true, needMarks: true },
  { path: '/rent/', name: '집값', map: true, needMarks: true },
  { path: '/kok/seoul/mapo-gu/망원동/', name: '동 화면(망원동)', map: true, needMarks: true },
  { path: '/kok/', name: '동네 찾기', map: true },
  { path: '/apply/', name: '임대·청약', map: true, needMarks: true },
  { path: '/guide/', name: '집 공부', map: false },
  { path: '/my/', name: '담은 곳', map: true },
];

export const SMOKE_RULES = { minText: 40, slowMs: 20_000 };

const statusText = (s: number) => (s === 0 ? '응답 없음' : s === 404 ? '없는 페이지(404)' : `오류 ${s}`);
const nameOf = (path: string) => SMOKE_PAGES.find((p) => p.path === path)?.name ?? path;

export function judge(results: PageResult[]): { breaks: Finding[]; warns: Finding[] } {
  const breaks: Finding[] = [];
  const warns: Finding[] = [];
  const js = new Map<string, Set<string>>();
  for (const r of results) {
    const spec = SMOKE_PAGES.find((p) => p.path === r.path);
    const at = `${nameOf(r.path)} ${r.device}`;
    const id = `${r.path}:${r.device}`;
    if (r.status !== 200) { breaks.push({ key: `status:${id}`, text: `${at}: 열리지 않아요 — ${statusText(r.status)}` }); continue; }
    if (r.textLen < SMOKE_RULES.minText) breaks.push({ key: `empty:${id}`, text: `${at}: 글자가 거의 없어요(빈 화면)` });
    if (spec?.map) {
      if (!r.map?.made) breaks.push({ key: `nomap:${id}`, text: `${at}: 지도가 뜨지 않아요` });
      else {
        if (spec.needMarks && r.map.marks === 0) breaks.push({ key: `nopins:${id}`, text: `${at}: 지도에 핀·이름표가 하나도 없어요` });
        if (r.map.base !== 'naver') warns.push({ key: `base:${id}`, text: `${at}: 바탕 지도가 네이버가 아니에요(${r.map.base === 'backup' ? '예비 지도로 넘어감' : '아직 준비 안 됨'})` });
      }
    }
    for (const e of r.errors) { const m = e.split('\n')[0].slice(0, 140); if (!js.has(m)) js.set(m, new Set()); js.get(m)!.add(id); }
    if (r.ms > SMOKE_RULES.slowMs) warns.push({ key: `slow:${id}`, text: `${at}: 다 뜨는 데 ${(r.ms / 1000).toFixed(0)}초 걸렸어요` });
  }
  for (const [msg, at] of js) {
    const first = [...at][0];
    warns.push({ key: `js:${first}`, text: `브라우저 오류 "${msg}" — 화면 ${at.size}곳(${[...at].map((x) => { const [p, d] = x.split(':'); return `${nameOf(p)} ${d}`; }).join(', ')})` });
  }
  return { breaks, warns };
}

/** 첫 확인과 다시 확인에서 둘 다 깨진 것만(한 번 튀는 건 되돌리지 않음) */
export function stillBroken(first: Finding[], second: Finding[]): Finding[] {
  const again = new Set(second.map((b) => b.key));
  return first.filter((b) => again.has(b.key));
}

export function smokeReport(o: { site: string; breaks: Finding[]; warns: Finding[]; checked: number }): string {
  const lines = [`**배포 뒤 확인** ${o.site} · 화면 ${o.checked}개(PC·폰) · 깨진 곳 ${o.breaks.length}곳 · 살펴볼 것 ${o.warns.length}개`, ''];
  if (o.breaks.length) lines.push('### 깨진 곳', ...o.breaks.map((b) => `- ${b.text}`), '');
  if (o.warns.length) lines.push('### 살펴볼 것', ...o.warns.map((w) => `- ${w.text}`), '');
  if (!o.breaks.length && !o.warns.length) lines.push('모든 화면이 잘 열려요.');
  return lines.join('\n');
}

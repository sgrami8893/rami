// 청년이라면(2026-12-04): 이 동이 속한 시·도와 시군구의 청년 주거 지원 정책 이름·신청 때·링크.
// 자료: 온통청년 청년정책 오픈API(scripts/fetch-youth.ts → src/data/youth.json). 나라 정책은 어디서나 같아서 링크 한 줄로.
// 판정·추천 없음, 사실만. 받을 수 있는지는 조건마다 달라서 '공고에서 확인'으로 넘긴다.
type Row = [string, string, string, string, string, string, string, string, string, string, string, string, string, string];
const files = import.meta.glob<{ default: { at: string; rows: Row[] } }>('../data/youth.json', { eager: true });
const data = Object.values(files)[0]?.default ?? null;
export const YOUTH_AT = data?.at ?? null;
const LOCAL = /^(서울특별시|인천광역시|경기도|경기주택도시공사|인천도시공사|서울주택도시공사)/;
// 신청하는 정책이 아닌 것(시설 늘리기·단지 만들기)은 뺀다. 이름 없이 부서만 적힌 옛 줄도 뺀다
const rows = (data?.rows ?? []).filter((r) => LOCAL.test(r[5]) && !/(확충|조성)\s*$/.test(r[1]));
const md = (v: string) => `${Number(v.slice(4, 6))}월 ${Number(v.slice(6, 8))}일`;
export type YouthItem = { name: string; kind: string; when: string; open: boolean; ended: boolean; age: string; url: string; local: boolean };
/** 신청 때: 지금 신청 중 / ○월 ○일부터 / 올해 신청 끝남(○월) / 공고 확인 */
function when(aply: string, today: string): { t: string; open: boolean; ended?: boolean } {
  const m = aply.match(/(\d{8})\s*~\s*(\d{8})/);
  if (!m) return { t: '때마다 공고', open: false };
  const [, a, b] = m;
  if (today < a) return { t: `${a.slice(0, 4) !== today.slice(0, 4) ? `${a.slice(0, 4)}년 ` : ''}${md(a)}부터 신청`, open: false };
  if (today <= b) return { t: `지금 신청 중 · ${md(b)}까지`, open: true };
  const ma = Number(a.slice(4, 6)), mb = Number(b.slice(4, 6));
  return { t: `올해 신청 끝남(${ma === mb ? ma : `${ma}~${mb}`}월)`, open: false, ended: true };
}
const clean = (n: string) => n.replace(/^\(?\d{4}년?\)?\s*/, '').replace(/^\(([^)]+)\)\s*(.+)$/, '$2($1)').replace(/\s+/g, ' ').trim();
/** 이 시군구(5자리 코드)에 닿는 정책. 지금 신청 중 먼저, 그다음 시군구만의 것, 전월세 지원 먼저. 올해 신청이 끝난 것은 맨 뒤(화면은 접힘 안, 2026-12-07 전체 점검) */
// 시·도 전체 정책(코드 4곳 넘게)은 시·도 앞 두 자리로 맞추고, 시군구 정책은 그 시군구 코드로 맞춘다(동 코드가 없으면 시·도 것만)
const SIDO: Record<string, string> = { seoul: '11', incheon: '28', gyeonggi: '41' };
const local = (r: Row) => r[12].split(',').length <= 3;
export function youthFor(sido: string, sgg: string | null, today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, '')): YouthItem[] {
  const sd = SIDO[sido];
  if (!sd) return [];
  const mine = rows.filter((r) => local(r)
    ? !!sgg && r[12].split(',').some((z) => z === sgg || (sgg.endsWith('0') && z.slice(0, 4) === sgg.slice(0, 4)))
    : r[12].split(',').some((z) => z.startsWith(sd)));
  // 시군구 것과 이름이 같은 시·도 것(예: 인천시 청년월세 지원사업)은 시군구 것만
  const localNames = mine.filter(local).map((r) => r[1].replace(/^\([^)]*\)\s*/, '').replace(/\s+/g, ''));
  const list = mine.filter((r) => local(r) || !localNames.includes(r[1].replace(/\s+/g, '')));
  return list.map((r) => {
    const w = when(r[8], today);
    const lo = Number(r[10]), hi = Number(r[11]);
    const age = lo > 0 && hi > 0 && hi <= 45 ? `만 ${lo}~${hi}세` : '';
    return { name: clean(r[1]), kind: r[2], when: w.t, open: w.open, ended: !!w.ended, age, url: /^https?:\/\//.test(r[9]) ? r[9] : '', local: local(r) };
  }).sort((a, b) => Number(a.ended) - Number(b.ended) || Number(b.open) - Number(a.open) || Number(b.local) - Number(a.local) || Number(b.kind.startsWith('전월세')) - Number(a.kind.startsWith('전월세')));
}

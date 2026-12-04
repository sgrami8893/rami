// 집 공부 8장 '서울·인천·경기 청년 주거 지원' 칸(빌드 때만). 자료는 온통청년 오픈API를 받아 둔 src/data/youth.json
// (scripts/fetch-youth.ts, 'Track API keys' 스레드 PR #367). 파일이 아직 없으면 빈 목록 → 화면은 공식 링크만 보여 준다.
// 시·도마다 '시·도 전체'(시군구 코드 4곳 이상) 정책과 '구·시만의' 정책을 나눈다. 같은 이름(인천 구마다 청년월세)은 한 줄로 묶는다.
// 집을 사는 쪽(분양·주택담보대출)과 신청하는 정책이 아닌 것(확충·조성)은 뺀다. 판정·추천 없이 이름·지원 내용·신청 때·링크만.
type Row = [string, string, string, string, string, string, string, string, string, string, string, string, string, string];
const files = import.meta.glob<{ default: { at: string; rows: Row[] } }>('../data/youth.json', { eager: true });
const data = Object.values(files)[0]?.default ?? null;
export const YOUTH_DATA_AT = data?.at ?? null;

const SIDO = [['seoul', '11', '서울'], ['incheon', '28', '인천'], ['gyeonggi', '41', '경기']] as const;
const LOCAL_ORG = /^(서울특별시|인천광역시|경기도|경기주택도시공사|인천도시공사|서울주택도시공사|주택정책과)/;
const DROP = /(확충|조성|분양|아카데미|공급 확대)/;
const md = (v: string) => `${Number(v.slice(4, 6))}월 ${Number(v.slice(6, 8))}일`;
const clean = (n: string) => n.replace(/^\(([^)]*)\)\s*/, '').replace(/^\d{4}년?\s*/, '').replace(/\s+/g, ' ').trim();
const area = (n: string) => n.match(/^\(([^)]*)\)/)?.[1] ?? '';
/** 지원 내용 첫 줄(기호·괄호 설명 덜어 냄, 70자) */
const what = (s: string) => {
  const t = s.split(/\n/).map((x) => x.replace(/^[\s○ㅇ·\-*※1)2)]+/, '').trim()).find((x) => x.length > 4) ?? '';
  return t.length > 70 ? `${t.slice(0, 68)}…` : t;
};
function when(aply: string, today: string) {
  const m = aply.match(/(\d{8})\s*~\s*(\d{8})/);
  if (!m) return '때마다 공고';
  const [, a, b] = m;
  if (today < a) return `${md(a)}부터 신청`;
  if (today <= b) return `지금 신청 중 · ${md(b)}까지`;
  return `${a.slice(0, 4)}년 신청 끝남(${md(a)}~${md(b)})`;
}
export type YouthLine = { name: string; what: string; when: string; url: string; where: string };
export type YouthSido = { key: string; name: string; all: YouthLine[]; local: YouthLine[] };

export function youthBySido(today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, '')): YouthSido[] {
  const rows = (data?.rows ?? []).filter((r) => LOCAL_ORG.test(r[5]) && !DROP.test(r[1]) && !/주택담보대출/.test(r[4]));
  return SIDO.map(([key, code, name]) => {
    const mine = rows.filter((r) => r[12].split(',').some((z) => z.startsWith(code)));
    const line = (r: Row, where = ''): YouthLine => ({ name: clean(r[1]), what: what(r[4]) || what(r[3]), when: when(r[8], today), url: r[9] || `https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/${r[0]}`, where });
    const all = mine.filter((r) => r[12].split(',').length > 3).map((r) => line(r));
    // 구·시만의 정책: 같은 이름은 한 줄로, 어디 것인지 모아 적는다
    const loc = new Map<string, { r: Row; where: string[] }>();
    for (const r of mine.filter((x) => x[12].split(',').length <= 3)) {
      const k = clean(r[1]).replace(/\s+/g, '');
      const w = area(r[1]) || r[5].replace(/^경기도\s*/, '').split(' ')[0];
      const cur = loc.get(k);
      if (cur) cur.where.push(w); else loc.set(k, { r, where: [w] });
    }
    // 시·도 전체 것과 이름이 같은 구 것(인천 구마다 청년월세)은 시·도 줄 하나로 둔다
    const allNames = new Set(all.map((x) => x.name.replace(/\s+/g, '')));
    const local = [...loc.entries()].filter(([k]) => !allNames.has(k)).map(([, v]) => v).map((v) => line(v.r, v.where.filter(Boolean).join('·')));
    return { key, name, all, local };
  });
}

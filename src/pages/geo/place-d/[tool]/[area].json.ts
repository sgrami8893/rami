// 생활 지도 핀을 눌렀을 때 카드에 채울 자세한 정보(2026-12-01 사용자 '약국이나 화장실은 상세보기할게 없어?').
// 지도 핀 파일(/geo/pharmacy.json 등)은 가볍게 두고, 누를 때 그 시·군·구 것만 받는다. /geo/place-d/{도구}/{시도}__{시군구}.json
//   약국: { id: [주소, 전화, 'HHMM-HHMM|…'(월~일·공휴일 8칸)] }
//   병원: 약국과 같은 칸 + 진료과목('내과,소아청소년과', 2026-12-03)
//   화장실: { id: [주소, 전화, 구분(공중·개방), 개방시간 글자, 시설 글자] }
import type { APIRoute, GetStaticPaths } from 'astro';
import { PHARM, CLINIC, SPORT, TOILET, DAYCARE } from '../../../../lib/life-places.ts';

const group = <T extends { sido: string; sg: string }>(xs: T[]) => {
  const m = new Map<string, T[]>();
  for (const x of xs) { const k = `${x.sido}__${x.sg}`; m.set(k, [...(m.get(k) ?? []), x]); }
  return m;
};
export const getStaticPaths: GetStaticPaths = () => [
  ...[...group(PHARM)].map(([area, xs]) => ({ params: { tool: 'pharmacy', area }, props: { body: Object.fromEntries(xs.map((p) => [p.id, [p.addr, p.tel, p.days.map((d) => (d ? d.join('-') : '')).join('|')]])) } })),
  ...[...group(SPORT)].map(([area, xs]) => ({ params: { tool: 'sports', area }, props: { body: Object.fromEntries(xs.map((p) => [p.id, [p.addr, p.tel, '', p.kind]])) } })),
  // 어린이집: [주소, 전화, '', 유형, 정원, 현원]
  ...[...group(DAYCARE)].map(([area, xs]) => ({ params: { tool: 'childcare', area }, props: { body: Object.fromEntries(xs.map((p) => [p.id, [p.addr, p.tel, '', p.kind, p.cap ?? '', p.now ?? '']])) } })),
  ...[...group(CLINIC)].map(([area, xs]) => ({ params: { tool: 'clinic', area }, props: { body: Object.fromEntries(xs.map((p) => [p.id, [p.addr, p.tel, p.days.map((d) => (d ? d.join('-') : '')).join('|'), p.dept]])) } })),
  ...[...group(TOILET)].map(([area, xs]) => ({ params: { tool: 'toilet', area }, props: { body: Object.fromEntries(xs.map((t) => [t.id, [t.addr, t.tel, t.kind, t.open, t.flags]])) } })),
];
export const GET: APIRoute = ({ props }) => new Response(JSON.stringify(props.body), { headers: { 'Content-Type': 'application/json' } });

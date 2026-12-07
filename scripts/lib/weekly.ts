// 매주 월요일 숫자 세 개(2026-12-03 사용자 ㅇㅇ, 사전 부검 위험 1 '만들기만 하고 아무도 안 봤다').
// 지난주(월~일, 한국 날짜)와 그 전 주를 나란히 놓고 한 줄로 쓴다. 가져오기는 scripts/weekly-numbers.ts, 여기는 계산·글만.

import { topErrs, errLabel } from '../../functions/lib/errs.ts';

export interface Week { from: string; to: string }
export interface Pair<T> { last: T | null; prev: T | null; note?: string }
export interface Numbers {
  weeks: { last: Week; prev: Week };
  /** Cloudflare Web Analytics: 방문(visits)·페이지 본 수(pageviews) 주 합계 */
  visits: Pair<{ visits: number; views: number; kokViews?: number }>;
  /** 구글 서치 콘솔: 검색 노출·클릭 주 합계 */
  google: Pair<{ impressions: number; clicks: number }>;
  /** 동네 찾기(/api/ev): 시작(open)·끝까지(list) 주 합계 */
  kok: Pair<{ open: number; list: number; steps?: Record<string, number> }>;
  /** 구글 색인 비율: 사이트맵 주소 중 표본을 URL 검사로 확인(사이트맵 API의 '색인됨' 숫자는 구글이 더 이상 채우지 않음) */
  /** 손님 화면 오류(/api/err, 2026-12-07): 주 합계와 많이 난 칸 셋 */
  errs?: Pair<{ total: number; top: [string, number][] }>;
  index?: { submitted: number; checked: number; indexed: number } | null;
  indexNote?: string;
}

const DAY = 864e5;
/** 한국 날짜 YYYY-MM-DD */
export const kstDay = (t: number) => new Date(t + 9 * 3600e3).toISOString().slice(0, 10);
/** 한국 날짜 하루의 시작(UTC ISO) */
export const kstStartIso = (day: string) => new Date(Date.parse(day + 'T00:00:00Z') - 9 * 3600e3).toISOString();
const addDays = (day: string, n: number) => new Date(Date.parse(day + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);

/** 지금(한국 시각) 기준 지난주 월~일, 그 전 주 월~일 */
export function lastWeeks(now = Date.now()): { last: Week; prev: Week } {
  const today = kstDay(now);
  const dow = (new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7; // 월=0
  const thisMon = addDays(today, -dow);
  const lastMon = addDays(thisMon, -7), prevMon = addDays(thisMon, -14);
  return { last: { from: lastMon, to: addDays(lastMon, 6) }, prev: { from: prevMon, to: addDays(prevMon, 6) } };
}

/** /api/ev 의 날짜별 개수를 주마다 더한다 */
export function sumKok(days: { day: string; n: Record<string, number> }[], w: Week) {
  let open = 0, list = 0;
  for (const d of days) if (d.day >= w.from && d.day <= w.to) { open += d.n.open ?? 0; list += d.n.list ?? 0; }
  return { open, list };
}

/** /api/err 날짜별 칸 개수를 주마다 더한다(많은 것 셋) */
export function sumErrs(days: { day: string; n: Record<string, number> }[], w: Week) {
  const by: Record<string, number> = {};
  let total = 0;
  for (const d of days) if (d.day >= w.from && d.day <= w.to) for (const [k, n] of Object.entries(d.n)) { by[k] = (by[k] ?? 0) + n; total += n; }
  return { total, top: topErrs(by, 3) };
}

/** 동네 찾기 단계 이름(functions/lib/stats.ts FUNNEL·EXTRA와 같은 순서). 어디서 많이 나가는지 보려고 단계마다 센다(2026-12-07) */
export const KOK_STEPS: readonly [string, string][] = [['open', '시작'], ['to', '오가는 곳 고름'], ['list', '결과'], ['price', '집값 바꿈'], ['dong', '동네 열기'], ['rent', '집 구경'], ['cand', '나란히']];
/** 주마다 단계별 합계(link 포함) */
export function sumKokSteps(days: { day: string; n: Record<string, number> }[], w: Week) {
  const out: Record<string, number> = Object.fromEntries([...KOK_STEPS.map(([k]) => k), 'link'].map((k) => [k, 0]));
  for (const d of days) if (d.day >= w.from && d.day <= w.to) for (const k of Object.keys(out)) out[k] += d.n[k] ?? 0;
  return out;
}

const fmt = (n: number) => n.toLocaleString('ko-KR');
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
/** 하루 평균(소수 한 자리, 10 넘으면 정수) */
export const perDay = (n: number) => { const v = n / 7; return v >= 10 ? String(Math.round(v)) : String(Math.round(v * 10) / 10); };
/** 지난주 vs 그 전 주: '▲3' '▼2' '같음' (전주 숫자가 없으면 빈 글) */
export function delta(a: number, b: number | null | undefined, unit = '') {
  if (b == null) return '';
  const d = Math.round((a - b) * 10) / 10;
  return d === 0 ? '같음' : d > 0 ? `▲${fmt(d)}${unit}` : `▼${fmt(-d)}${unit}`;
}
const vs = (a: number, b: number | null | undefined, show = fmt) => b == null ? '' : ` (전주 ${show(b)}, ${delta(a, b)})`;

/** 자동으로 못 가져올 때 사람이 직접 보는 곳 */
export const LINKS = {
  cf: 'https://dash.cloudflare.com/?to=/:account/web-analytics',
  gsc: 'https://search.google.com/search-console/performance/search-analytics?resource_id=sc-domain%3Adongnekokkok.kr',
  naver: 'https://searchadvisor.naver.com/console/board',
  kok: 'https://dongnekokkok.kr/api/ev',
};

/** 한 줄 요약 + 자세한 줄들(마크다운) */
export function report(x: Numbers): { line: string; md: string } {
  const { last, prev } = x.weeks;
  const parts: string[] = [];
  const rows: string[] = [];

  const v = x.visits;
  if (v.last) {
    const a = v.last.visits, b = v.prev?.visits;
    parts.push(`하루 방문 ${perDay(a)}번${b == null ? '' : ` (전주 ${perDay(b)}번)`}`);
    rows.push(`- **방문**(Cloudflare): 일주일 ${fmt(a)}번, 하루 평균 ${perDay(a)}번${vs(a, b)}. 페이지 본 수 ${fmt(v.last.views)}${vs(v.last.views, v.prev?.views)}.`);
  } else {
    parts.push('방문 수 연결 전');
    rows.push(`- **방문**: 아직 자동으로 못 가져와요${v.note ? `(${v.note})` : ''}. [Cloudflare Web Analytics](${LINKS.cf})에서 봐요.`);
  }

  const g = x.google;
  if (g.last) {
    parts.push(`구글 노출 ${fmt(g.last.impressions)}·클릭 ${fmt(g.last.clicks)}${g.prev ? ` (전주 ${fmt(g.prev.impressions)}·${fmt(g.prev.clicks)})` : ''}`);
    rows.push(`- **구글 검색**: 노출 ${fmt(g.last.impressions)}번${vs(g.last.impressions, g.prev?.impressions)}, 클릭 ${fmt(g.last.clicks)}번${vs(g.last.clicks, g.prev?.clicks)}. 구글은 하루이틀 늦게 모여서 일요일 숫자는 덜 들어왔을 수 있어요.`);
  } else {
    parts.push('구글 검색 연결 전');
    rows.push(`- **구글 검색**: 아직 자동으로 못 가져와요${g.note ? `(${g.note})` : ''}. [서치 콘솔 실적](${LINKS.gsc})에서 봐요.`);
  }
  const ix = x.index;
  if (ix && ix.checked) {
    const pct = Math.round((ix.indexed / ix.checked) * 100);
    parts.push(`구글 색인 약 ${pct}%`);
    rows.push(`- **구글 색인**: 사이트맵에 낸 주소 ${fmt(ix.submitted)}개 중 ${fmt(ix.checked)}개를 골라 검사했더니 ${fmt(ix.indexed)}개(약 ${pct}%)가 색인돼 있어요. 2월 말에 30%가 안 되면 위험 신호예요.`);
  } else {
    rows.push(`- **구글 색인**: 아직 자동으로 못 가져와요${x.indexNote ? `(${x.indexNote})` : ''}. [서치 콘솔 페이지 색인 생성](https://search.google.com/search-console/index?resource_id=sc-domain%3Adongnekokkok.kr)에서 '색인 생성됨' ÷ 사이트맵 '발견된 페이지'로 봐요. 2월 말 30% 미만이면 위험 신호예요.`);
  }
  rows.push(`- **네이버 검색**: 네이버는 자동으로 가져올 길이 없어요. [서치어드바이저 리포트](${LINKS.naver})에서 '검색 노출·클릭'을 봐요.`);

  const k = x.kok;
  if (k.last) {
    const r = k.last.open ? ` · ${Math.round((k.last.list / k.last.open) * 100)}%` : '';
    parts.push(`동네 찾기 끝까지 ${fmt(k.last.list)}번${k.prev ? ` (전주 ${fmt(k.prev.list)}번)` : ''}`);
    rows.push(`- **동네 찾기**: 시작 ${fmt(k.last.open)}번${vs(k.last.open, k.prev?.open)}, 끝까지 ${fmt(k.last.list)}번${vs(k.last.list, k.prev?.list)}${r}.`);
    const kv = x.visits.last?.kokViews;
    if (kv != null) rows.push(`  - 동네 찾기 화면(/kok/)을 연 수(Cloudflare): ${fmt(kv)}번.`);
    const st = k.last.steps;
    if (st) rows.push(`  - 단계별: ${KOK_STEPS.map(([key, t]) => `${t} ${fmt(st[key] ?? 0)}`).join(' → ')} · 링크로 결과부터 ${fmt(st.link ?? 0)}번. (12-07부터 첫 화면이 오가는 곳: 고르면 바로 결과, 집값은 결과에서 바꾼 사람만)`);
  } else {
    parts.push('동네 찾기 연결 전');
    rows.push(`- **동네 찾기**: 아직 자동으로 못 가져와요${k.note ? `(${k.note})` : ''}. [동네 찾기 통계](${LINKS.kok})에서 운영자 키로 봐요.`);
  }

  const er = x.errs;
  if (er?.last) {
    rows.push(`- **화면 오류**(손님 브라우저, 개수·종류만): ${fmt(er.last.total)}번${vs(er.last.total, er.prev?.total)}${er.last.top.length ? `. 많은 것: ${er.last.top.map(([k, n]) => `${errLabel(k)} ${fmt(n)}`).join(', ')}` : ''}. '우리 코드'가 늘었으면 그 화면부터 봐요.`);
  } else if (er) rows.push(`- **화면 오류**: 아직 자동으로 못 가져와요${er.note ? `(${er.note})` : ''}.`);
  const line = `지난주(${md(last.from)}~${md(last.to)}) ${parts.join(' · ')}`;
  return { line, md: [`**${line}**`, '', `비교: 그 전 주 ${md(prev.from)}~${md(prev.to)}`, '', ...rows].join('\n') };
}

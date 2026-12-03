// 집 구경 '이 집에서'(2026-12-03 사용자 B안 '건물로 하면 거리가 더 정확'): 집(건물)마다 출퇴근 분과 걸어서 역·편의점·빨래방·헬스장·소아과.
// - 걸어서: 빌드 때 계산한 건물 이력 12번째 칸(src/lib/bld-near.ts). 동 화면 '걸어서 닿는 생활'과 같은 자료·같은 어림.
// - 출퇴근: 동네 찾기에서 넣은 곳(?to=, ?by=)으로 이 브라우저 안에서만 계산(kok-dong.ts와 같은 버스+지하철/자차 어림). 어디로도 보내지 않는다.
// - 줄 세우기: 동네 찾기에서 고른 중요한 것 순서(?pr=)대로, 비슷한 값(같은 칸)끼리 묶어 다음 것으로. 점수·추천 말은 쓰지 않는다.
// - 매물은 다루지 않는다: 마지막에 네이버부동산·호갱노노 두 곳으로 똑같이 넘긴다(이름 가나다순, 로고 없이 글자만, 2026-12-03 사용자).
import { dv } from './dv.ts';
import { copyText } from './copy.ts';
import { loadSubway, fromPlace, carMin } from './kok-commute.ts';
import { loadBus, fromPlaceTransit } from './kok-transit.ts';
import { parsePri, type PriKey } from '../../scripts/lib/kok-pri.ts';
import type { Bld } from './rent-bld.ts';
import type { Night } from '../../scripts/lib/night.ts';
export type { Night };

export type Near = [number, string, number, number, number, number];
export type Place = { n: string; ll: [number, number]; car: boolean };
const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

let placeP: Promise<Place | null> | null = null, placeKey = '';
/** 동네 찾기에서 넣은 출퇴근 곳(주소 ?to=). d동코드 · s역이름@위도 · a위도,경도,이름 */
export function placeOf(): Promise<Place | null> {
  const P = new URLSearchParams(location.search), to = P.get('to') ?? '', car = P.get('by') === 'c';
  const key = `${to}|${car}`;
  if (placeP && placeKey === key) return placeP;
  placeKey = key;
  placeP = (async () => {
    if (!to) return null;
    const am = to.match(/^a(-?\d+\.\d+),(-?\d+\.\d+),(.+)$/);
    if (am) return { n: am[3], ll: [Number(am[1]), Number(am[2])] as [number, number], car };
    if (to[0] === 's') { const g = await loadSubway().catch(() => null); const [nm, lat] = to.slice(1).split('@'); const s = g?.s.find((x) => x[0] === nm && x[2].toFixed(3) === lat); return s ? { n: `${s[0]}역`, ll: [s[2], s[3]] as [number, number], car } : null; }
    if (to[0] === 'd') {
      const rows = await fetch(dv('/geo/rent/compare.json')).then((r) => (r.ok ? r.json() : null)).catch(() => null) as { d: unknown[][] } | null;
      const r = rows?.d.find((x) => x[0] === to.slice(1));
      const ll = r?.[9] as [number, number] | undefined;
      return r && ll ? { n: String(r[1]), ll, car } : null;
    }
    return null;
  })();
  return placeP;
}

let fnKey: Place | null = null, fnVal: ((c: [number, number]) => number | null) | null = null;
/** 출퇴근 어림 분(자차면 빠를 때 값). 계산이 안 되면 null */
export async function commuteFn(p: Place): Promise<(c: [number, number]) => number | null> {
  if (fnKey === p && fnVal) return fnVal;
  if (p.car) fnVal = (c) => carMin(c, p.ll)[0];
  else {
    const g = await loadSubway().catch(() => null);
    const bus = g ? await loadBus().catch(() => null) : null;
    if (!g) fnVal = () => null;
    else if (bus) { const f = fromPlaceTransit(g, bus, p.ll); fnVal = (c) => f(c).min ?? null; }
    else { const f = fromPlace(g, p.ll); fnVal = (c) => f(c).min ?? null; }
  }
  fnKey = p;
  return fnVal!;
}
/** 자차는 '빠를 때~느릴 때' 글자 */
export const commuteText = (p: Place, c: [number, number], min: number | null) => (min == null ? null : p.car ? `${carMin(c, p.ll).join('~')}분` : `${min}분`);

/** 건물 줄 세우기에 쓰는 중요한 것(건물마다 값이 다른 것만). 출퇴근 곳이 있고 고른 게 없으면 출퇴근 하나 */
const BLD_PRI: PriKey[] = ['c', 't', 's', 'k', 'y', 'w'];
export function sortKeys(hasPlace: boolean): PriKey[] {
  const pr = parsePri(new URLSearchParams(location.search).get('pr')).filter((k) => BLD_PRI.includes(k) && (k !== 'c' || hasPlace));
  return pr.length ? pr : hasPlace ? ['c'] : [];
}
export const PRI_WORD: Partial<Record<PriKey, string>> = { c: '출퇴근', t: '역 가까이', s: '생활 가게', k: '소아과', y: '새 건물', w: '넓게' };
const BIG = 999;
/** 같은 칸끼리 묶는 값(작을수록 앞). 출퇴근 5분 · 걸어서 3분 · 지은 해 5년 · 넓이 3평 단위 */
export function bucket(k: PriKey, o: { com: number | null; near: Near | null; year: number | null; area: number | null }, exact = false): number {
  const n = o.near, q = (v: number, d: number) => (exact ? v : Math.floor(v / d)), w = (v: number | undefined) => (v ? q(v, 3) : BIG);
  switch (k) {
    case 'c': return o.com == null ? BIG : q(o.com, 5);
    case 't': return w(n?.[0]);
    case 's': return n && n[2] && n[3] ? q(Math.max(n[2], n[3]), 3) : BIG;
    case 'k': return w(n?.[5]);
    case 'y': return o.year ? -q(o.year, 5) : BIG;
    case 'w': return o.area ? -q(o.area / 3.3, 3) : BIG;
    default: return 0;
  }
}

/** 목록 한 줄: '여의도역까지 25분 · 걸어서 역 3분 · 편의점 1분 · 빨래방 5분'. 고른 순서 첫째는 진하게 */
export function nearLine(near: Near | null, place: Place | null, com: string | null, first: PriKey | undefined, kids: boolean): HTMLElement | null {
  const parts: [string, string, boolean][] = [];
  if (place && com) parts.push([`${place.n}까지 `, com, first === 'c']);
  if (near) {
    const walk: [string, number, boolean][] = [['역', near[0], first === 't'], ['편의점', near[2], first === 's'], ['빨래방', near[3], first === 's']];
    if (kids) walk.push(['소아과', near[5], first === 'k']);
    walk.filter((x) => x[1]).forEach((x, i) => parts.push([`${i ? '' : '걸어서 '}${x[0]} `, `${x[1]}분`, x[2]]));
  }
  if (!parts.length) return null;
  const el = h('span', 'home-near-l');
  parts.forEach(([l, v, on], i) => { if (i) el.append(' · '); const s = h('span', on ? 'on' : ''); s.append(l, h('b', '', v)); el.append(s); });
  return el;
}

/** 지번 주소(시·군·구 + 동 + 지번) */
export const addrOf = (b: Pick<Bld, 'dong' | 'jibun'>, sg = '') => `${sg ? `${sg} ` : ''}${b.dong} ${b.jibun}`.trim();
/** 부동산 앱으로 넘기는 주소(그 건물이 가운데 오게 크게 확대한 지도). 매물은 그 앱에서 본다.
 *  건물 페이지로 바로는 못 건다(2026-12-03 사용자 질문): 두 앱 모두 자체 번호를 공개하지 않고, 번호를 얻으려면 수집이 필요해 약관상 위험 → 지도 + '주소 복사' */
// 호갱노노는 좌표 주소가 없고 모든 이동이 건물 단위 → 검색 주소에 지번 주소를 넣어 연다(2026-12-03 사용자가 찾은 hogangnono.com/search?q=안양시 관양동 1815)
// 호갱노노는 건물 이름으로 찾을 때 가장 정확(2026-12-03 사용자) → 이름이 있으면 '동 + 건물 이름', 없으면 지번 주소
export const hgQuery = (b: Pick<Bld, 'dong' | 'jibun' | 'name'>, sg = '') => { const nm = (b.name || '').replace(/\([^)]*\)/g, '').trim(); return nm && nm !== b.dong ? `${b.dong} ${nm}` : addrOf(b, sg); };
export function outLinks(b: Pick<Bld, 't' | 'lat' | 'lng' | 'dong' | 'jibun' | 'name'>, sg = ''): { n: string; href: string }[] {
  if (b.lat == null || b.lng == null) return [];
  const ll = `${b.lat.toFixed(5)},${b.lng.toFixed(5)}`;
  const naver = b.t === 2 ? `https://new.land.naver.com/complexes?ms=${ll},18&a=APT&e=RETAIL` : b.t === 1 ? `https://new.land.naver.com/offices?ms=${ll},18&a=OPST&e=RETAIL` : `https://new.land.naver.com/houses?ms=${ll},18&a=VL&e=RETAIL`;
  return [
    { n: '네이버부동산', href: naver },
    { n: '호갱노노', href: `https://hogangnono.com/search?q=${encodeURIComponent(hgQuery(b, sg)).replace(/%20/g, '+')}` },
  ];
}
/** 건물 화면 '지금 나와 있는 집은 부동산 앱에서 봐요' */
export function goBox(b: Pick<Bld, 't' | 'lat' | 'lng' | 'dong' | 'jibun' | 'name'>, sg = ''): HTMLElement | null {
  const ls = outLinks(b, sg);
  if (!ls.length) return null;
  const box = h('section', 'home-go');
  box.append(h('h4', 'home-go-h', '지금 나와 있는 집은 부동산 앱에서 봐요'), h('p', 'home-go-p', '이 집 근처로 열려요. 다른 사이트로 넘어가요.'));
  const row = h('div', 'home-go-b');
  for (const l of ls) { const a = h('a', '', `${l.n}에서 보기`); a.href = l.href; a.target = '_blank'; a.rel = 'noopener'; a.append(h('span', 'sr-only', ' (새 창)')); row.append(a); }
  // 주소 복사: 앱 검색창에 붙여 넣어 바로 찾게(지번 주소, 시·군·구 + 동 + 지번)
  const addr = addrOf(b, sg);
  const cp = h('button', 'home-go-c'); cp.type = 'button';
  cp.append(h('b', '', addr), h('span', '', '주소 복사'));
  cp.setAttribute('aria-label', `${addr} 주소 복사`);
  cp.addEventListener('click', () => { void copyText(addr, cp); });
  box.append(row, cp, h('p', 'home-go-s', '앱 검색창에 주소를 붙여 넣으면 이 건물을 바로 찾을 수 있어요 · 동네콕콕은 매물을 다루지 않아요'));
  return box;
}

/** 건물 화면 '이 집에서': 출퇴근 + 걸어서 역·편의점·빨래방·헬스장(·소아과), 동네 집들 범위 한 줄 */
export function nearBox(b: Bld, near: Near | null, range: string | null, kids: boolean, nightAt = ''): HTMLElement | null {
  if (!near && b.lat == null && !b.night) return null;
  const box = h('section', 'home-nb');
  const hd = h('h4', 'home-nb-h', '이 집에서'); hd.append(h('small', '', '가장 가까운 곳 · 어림'));
  box.append(hd);
  const row = (l: string, v: string, s: string, big = false) => { const d = h('div', `home-nb-r${big ? ' big' : ''}`); d.append(h('span', '', l), h('b', '', v), h('small', '', s)); return d; };
  const com = h('div'); box.append(com);
  void placeOf().then(async (p) => {
    if (!p || b.lat == null || b.lng == null) return;
    const c: [number, number] = [b.lat, b.lng];
    const m = (await commuteFn(p))(c), t = commuteText(p, c, m);
    if (t) com.replaceWith(row(`${p.n}까지`, t, p.car ? '자차 · 출근 시간' : near?.[1] ? `${near[1]}역 쪽 · 버스·지하철` : '버스·지하철', true));
  });
  if (near) {
    const items: [string, number, string][] = [['지하철역', near[0], near[1] ? `${near[1]}역` : ''], ['편의점', near[2], ''], ['코인빨래방', near[3], ''], ['헬스장', near[4], '']];
    if (kids) items.push(['소아과', near[5], '']);
    for (const [l, v, s] of items) box.append(row(l, v ? `${v}분` : '15분 밖', s));
  }
  if (range) box.append(h('p', 'home-nb-x', range));
  const nt = b.night ? nightPart(b.night, nightAt) : null;
  if (nt) box.append(nt);
  return box;
}

const dist = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)}km` : `${Math.max(10, Math.round(m / 10) * 10)}m`);
/** '창밖·밤길'(2026-12-03 사용자 B안 — 1호선 철길 옆 월세집, 노래바가 많은 줄 몰랐던 경험): 판정 없이 직선거리·개수만. 업소 이름·자리는 보여 주지 않는다 */
export function nightPart(n: Night, at: string): HTMLElement {
  const [rm, rn, , , dm, dn, bars] = n;
  const sec = h('div', 'home-nb-n');
  const hd = h('h5', 'home-nb-nh', '창밖·밤길'); hd.append(h('small', '', '집에서 직선거리'));
  const row = (l: string, v: string, s: string) => { const d = h('div', 'home-nb-r'); d.append(h('span', '', l), h('b', '', v), h('small', '', s)); return d; };
  sec.append(hd,
    row('지상 철길', rm ? dist(rm) : '500m 밖', rm ? rn : ''),
    row('큰 도로', dm ? dist(dm) : '500m 밖', dm ? dn || '고속도로·자동차 전용도로' : '고속도로·자동차 전용도로'));
  if (bars >= 0) sec.append(row('유흥·단란주점', bars ? `${bars}곳` : '없어요', '200m 안 · 영업 중인 곳'));
  sec.append(h('p', 'home-nb-x', '소리는 층·창 방향·이중창에 따라 크게 달라요. 계약 전에 저녁에 한 번 더 가 보면 좋아요.'));
  const ym = at ? ` · ${at.slice(0, 7).replace('-', '.')} 기준` : '';
  sec.append(h('p', 'home-nb-src', `철길·도로 © OpenStreetMap 기여자 · 업소 행정안전부 인허가${ym}`));
  return sec;
}

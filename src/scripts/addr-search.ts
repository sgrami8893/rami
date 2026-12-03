// 주소·건물 검색(행정안전부 도로명주소 검색 API). 승인키가 있을 때만 SearchSheet가 불러온다(config.ts JUSO).
// 2026-12-01 사용자 '주소검색은 꼭 동네만 찾아야 하는지, 건물 찾아가면 안 되는지, 지번이나 등등':
// - 도로명(월드컵로 10)·지번(서교동 395-166)·건물 이름(마포래미안푸르지오)을 넣으면 건물 줄을 보여 준다.
// - 그 건물이 우리 전월세 자료(최근 3년)에 있으면 '전월세 이력 N건' → 동 페이지의 건물 이력(#bld=)을 바로 연다.
// - 이력이 없으면 '지도에서 보기' → 그 자리로 지도를 옮긴다(#at=위도,경도). 좌표는 우리 건물 자료에 있으면 그것을, 없으면
//   누를 때만 브이월드 주소 좌표 변환을 브라우저에서 한 번 부른다(저장·캐시 안 함, 약관 19-6).
// - 검색어는 브라우저가 juso.go.kr로 직접 보내고, 우리 서버·분석 도구·저장소에는 남기지 않는다.
import { dv } from './dv.ts';
import { ICONS } from '../lib/icons.ts';
import { toast } from './ui/toast.ts';

type Row = [string, string, string, { r?: string; p?: string; m?: string }, 1?];
export type Juso = { roadAddr: string; jibunAddr: string; siNm: string; sggNm: string; emdNm: string; lnbrMnnm: string; lnbrSlno: string; mtYn: string; bdNm: string; bdKdcd?: string };
type Res = { results?: { common?: { errorCode?: string; errorMessage?: string }; juso?: Juso[] | null } };
type Out = { list: Juso[]; err?: string };
/** 건물 원자료 한 줄(/geo/rent-b/): [동, 지번, 이름, 유형, 건축년도, 위도, 경도, 면적별 거래, …] */
type BRow = [string, string, string, 0 | 1 | 2, number, number | null, number | null, number[][], ...unknown[]];

const looksLikeAddr = (s: string) => /\d/.test(s) || /(로|길)\s*$/.test(s.trim()) || /(로|길)\s*\d/.test(s);
/** '은이로 60번길 1'처럼 도로명과 '번길'을 띄어 쓰면 API가 못 찾는다 → 붙여 쓴다(2026-11-30 사용자 제보). '60 번길'도 붙인다 */
export const normAddr = (s: string) => s.replace(/(\d+)\s+(번길|길|로)(?=\s|$|\d)/g, '$1$2').replace(/([가-힣]+(?:로|길))\s+(\d+(?:번길|길))/g, '$1$2').replace(/(\d+(?:번길|길))(\d)/g, '$1 $2').replace(/\s+/g, ' ').trim();
export const OURS = /^(서울|경기|인천)/;
const TYPE = ['빌라', '오피스텔', '아파트'] as const;
/** 우리 자료의 건물 이력은 3건 이상일 때만 보여 준다(rent-buildings BLD_MIN과 같은 값) */
const BLD_MIN = 3;
const svg = (name: keyof typeof ICONS) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

/** JSONP(행안부가 교차 출처 호출용으로 주는 addrLinkApiJsonp.do). 응답은 우리 콜백 하나만 부르고, 8초 넘으면 버린다 */
let jn = 0;
function jsonp<T>(base: string, q: Record<string, string>, cbKey = 'callback', wait = 8000): Promise<T | Record<string, never>> {
  return new Promise((res) => {
    const cb = `__dnkkJ${++jn}`, s = document.createElement('script');
    const done = (v: T | Record<string, never>) => { delete (window as unknown as Record<string, unknown>)[cb]; s.remove(); clearTimeout(t); res(v); };
    const t = window.setTimeout(() => done({}), wait);
    (window as unknown as Record<string, unknown>)[cb] = (v: T) => done(v);
    const u = new URL(base);
    u.search = new URLSearchParams({ ...q, [cbKey]: cb }).toString();
    s.src = u.href; s.referrerPolicy = 'origin'; s.onerror = () => done({});
    document.head.append(s);
  });
}

let timer = 0, seq = 0;
const cache = new Map<string, Out>();
const files = new Map<string, Promise<BRow[] | null>>();
/** 시·군·구 건물 파일(지도와 같은 파일·같은 주소라 브라우저 캐시를 같이 쓴다) */
const loadFile = (file: string) => {
  if (!files.has(file)) files.set(file, fetch(dv(`/geo/rent-b/${file}.json`)).then((r) => (r.ok ? r.json() : null)).then((x: { b: BRow[] } | null) => x?.b ?? null).catch(() => { files.delete(file); return null; }));
  return files.get(file)!;
};
const dealsOf = (r: BRow) => r[7].reduce((s, u) => s + Math.floor((u.length - 1) / 3), 0);
const jibunOf = (a: Juso) => `${a.mtYn === '1' ? '산' : ''}${Number(a.lnbrMnnm)}${a.lnbrSlno && a.lnbrSlno !== '0' ? `-${Number(a.lnbrSlno)}` : ''}`;
/** '서울특별시 마포구 월드컵로 10 (서교동)' → '월드컵로 10' */
export const roadShort = (a: Juso) => a.roadAddr.replace(/\s*\(.*\)\s*$/, '').split(' ').slice(a.sggNm.split(' ').length + 1).join(' ');

/** 결과가 없거나 실패하면 검색 안내 줄(#v-s-msg)에 이유를 쓴다. 목록 검색 결과가 이미 보이면(안내 줄이 숨겨짐) 건드리지 않는다 */
const say = (t: string) => { const m = document.getElementById('v-s-msg'); if (m && !m.hidden) m.textContent = t; };

/** 우리 동 목록에서 주소의 법정동 줄 찾기(시군구 이름이 '성남시 분당구'처럼 두 단어일 수 있음, 2026-11-30 은행동 제보) */
function dongRow(rows: Row[], a: Juso) {
  return rows.find(([n, c]) => {
    if (n !== a.emdNm) return false;
    const [sd, ...rest] = c.split(' '); const sg = rest.join(' ');
    return a.siNm.startsWith(sd.slice(0, 2)) && !!sg && (a.sggNm.includes(sg) || sg.includes(a.sggNm) || a.sggNm.split(' ').every((w) => c.includes(w)));
  });
}
/** 시·군·구 줄(동 페이지가 없는 동일 때 시·군·구 화면으로) */
function sggRow(rows: Row[], a: Juso) {
  return rows.find(([n, c, , , isD]) => !isD && !c.includes(' ') && a.siNm.startsWith(c.slice(0, 2)) && (a.sggNm === n || a.sggNm.startsWith(`${n} `)));
}
/** '/rent/seoul/mapo-gu/망원동/' → 'seoul__mapo-gu' */
const fileOf = (href?: string) => { const m = href?.match(/^\/(?:rent|parking|muin|pharmacy|clinic|sports|toilet)\/([a-z]+)\/([a-z0-9-]+)\//); return m ? `${m[1]}__${m[2]}` : ''; };

type Hit = { a: Juso; label: string; sub: string; href: string; kind: 'hist' | 'map'; n: number; lat?: number | null; lng?: number | null; geo?: string };

async function resolve(a: Juso, rows: Row[], pref: 'r' | 'p' | 'm'): Promise<Hit | null> {
  if (!OURS.test(a.siNm)) return null;
  const dr = dongRow(rows, a), sr = sggRow(rows, a);
  const file = fileOf(dr?.[3].r ?? sr?.[3].r);
  const jb = jibunOf(a);
  const road = roadShort(a);
  const name = a.bdNm && !/^\d/.test(a.bdNm) ? a.bdNm : '';
  let best: BRow | null = null;
  if (file) {
    const b = await loadFile(file);
    for (const r of b ?? []) if (r[0] === a.emdNm && r[1] === jb && (!best || dealsOf(r) > dealsOf(best))) best = r;
  }
  const n = best ? dealsOf(best) : 0;
  const label = name || (best && !/^\(/.test(best[2]) ? best[2] : '') || road || `${a.emdNm} ${jb}`;
  const where = `${a.emdNm} ${jb}${road && label !== road ? ` · ${road}` : ''}`;
  if (best && n >= BLD_MIN && dr?.[3].r) {
    const id = `${file}|${best[0]}|${best[1]}|${best[3]}`;
    return { a, label, sub: `${where} · ${TYPE[best[3]]}`, href: `${dr[3].r}#bld=${encodeURIComponent(id)}`, kind: 'hist', n };
  }
  // 이력이 없으면 지금 보는 도구 지도에서 그 자리로(전월세는 동 화면, 생활 지도는 시·군·구 화면)
  const base = (pref === 'r' ? dr?.[3].r : undefined) ?? sr?.[3][pref] ?? dr?.[3].r ?? sr?.[3].r;
  if (!base) return null;
  const why = best ? `최근 3년 전월세 ${n}건이라 이력은 안 보여요` : '최근 3년 전월세 신고가 없어요';
  return { a, label, sub: `${where} · ${why}`, href: base, kind: 'map', n, lat: best?.[5], lng: best?.[6], geo: a.jibunAddr };
}

/** 누를 때만 브이월드 주소→좌표(지번). 결과는 지도 이동에만 쓰고 저장하지 않는다 */
// 2026-12-02 사용자 '원래 잘 됐는데 갑자기 오래 찾음': 브이월드 점검·장애 때 8초씩 '위치 찾는 중…'에 멈췄다 →
// 4초 넘으면 버리고(부른 곳이 동 가운데 등으로 대신 찾음), 한 번 응답이 없으면 2분 동안은 부르지 않고 바로 대신 찾는다
let vwDownAt = 0;
export async function geocode(addr: string): Promise<[number, number] | null> {
  const key = document.getElementById('v-sheet')?.dataset.vw;
  if (!key) return null;
  if (Date.now() - vwDownAt < 120000) return null;
  type V = { response?: { status?: string; result?: { point?: { x: string; y: string } } } };
  const j = await jsonp<V>('https://api.vworld.kr/req/address', { service: 'address', request: 'getcoord', version: '2.0', crs: 'epsg:4326', type: 'parcel', refine: 'true', simple: 'true', format: 'json', address: addr, key }, 'callback', 4000);
  if (!(j as V).response) { vwDownAt = Date.now(); toast('위치 찾기 서버(브이월드)가 지금 응답하지 않아요. 점검 중일 수 있어요.', { key: 'vw-geo', gap: 60000 }); return null; }
  const p = (j as V).response?.status === 'OK' ? (j as V).response!.result?.point : undefined;
  return p ? [Number(p.y), Number(p.x)] : null;
}

function rowEl(h: Hit) {
  const a = document.createElement('a');
  a.className = `v-sb v-sb-${h.kind}`; a.href = h.href;
  const ic = document.createElement('span'); ic.className = 'v-sb-ic'; ic.innerHTML = svg('building');
  const tx = document.createElement('span'); tx.className = 'v-sb-tx';
  const t = document.createElement('b'); t.textContent = h.label;
  const s = document.createElement('small'); s.textContent = h.sub;
  tx.append(t, s);
  const go = document.createElement('span'); go.className = 'v-sb-go';
  go.textContent = h.kind === 'hist' ? `전월세 이력 ${h.n}건` : '지도에서 보기';
  a.append(ic, tx, go);
  // 같은 화면 안의 건물이면 주소만 바뀌니(#bld=) 검색 창을 닫아 이력이 보이게
  if (h.kind === 'hist') a.addEventListener('click', () => { if (new URL(h.href, location.href).pathname === location.pathname) document.querySelector<HTMLElement>('[data-sheet-close]')?.click(); });
  if (h.kind === 'map') a.addEventListener('click', async (e) => {
    e.preventDefault();
    let ll: [number, number] | null = h.lat && h.lng ? [h.lat, h.lng] : null;
    if (!ll && h.geo) { go.textContent = '위치 찾는 중…'; ll = await geocode(h.geo); go.textContent = '지도에서 보기'; }
    const at = ll ? `#at=${ll[0].toFixed(5)},${ll[1].toFixed(5)},${encodeURIComponent(h.label)}` : '';
    if (!ll) toast('이 주소의 정확한 위치를 찾지 못해서 그 동네 지도로 옮길게요.');
    const url = new URL(h.href, location.href); url.hash = at;
    if (url.pathname === location.pathname) { history.replaceState(history.state, '', url.href); window.dispatchEvent(new HashChangeEvent('hashchange')); document.querySelector<HTMLElement>('[data-sheet-close]')?.click(); }
    else location.href = url.href;
  });
  return a;
}

/** 행안부 주소 검색 한 번(캐시). 동네 찾기 출퇴근 곳 찾기(kok-page.ts)도 같이 쓴다 */
export async function jusoFind(kw: string): Promise<Out> {
  const key = document.getElementById('v-sheet')?.dataset.juso;
  if (!key) return { list: [], err: 'nokey' };
  let got = cache.get(kw);
  if (!got) {
      const q = { confmKey: key, currentPage: '1', countPerPage: '20', keyword: kw, resultType: 'json' };
      let j: Res = {};
      try {
        // 6초 안에 답이 없으면 끊고 JSONP로 한 번 더(예전엔 시간 제한이 없어 '찾는 중'에 멈출 수 있었다)
        const ac = new AbortController(); const t = window.setTimeout(() => ac.abort(), 6000);
        try {
          const u = new URL('https://business.juso.go.kr/addrlink/addrLinkApi.do');
          u.search = new URLSearchParams(q).toString();
          const r = await fetch(u, { referrerPolicy: 'origin', credentials: 'omit', signal: ac.signal });
          j = await r.json() as Res;
        } finally { clearTimeout(t); }
      } catch { j = await jsonp<Res>('https://business.juso.go.kr/addrlink/addrLinkApiJsonp.do', q) as Res; } // 교차 출처가 막히거나 늦으면 JSONP로
      const c = j.results?.common;
      got = !c ? { list: [], err: 'net' } : c.errorCode === '0' ? { list: j.results!.juso ?? [] } : { list: [], err: `${c.errorMessage ?? ''}(${c.errorCode ?? ''})` };
      if (got.err !== 'net') cache.set(kw, got); // 연결 실패는 다음 입력 때 다시 해 본다
  }
  return got;
}

/** localHits = 동네 목록에서 찾은 수. 숫자·도로명이 없어도 동네가 하나도 안 나오면 건물 이름으로 찾아 본다 */
export function addrSearch(raw: string, rows: Row[], pref: 'r' | 'p' | 'm', _label: Record<'r' | 'p' | 'm', string>, localHits = 0) {
  const box = document.getElementById('v-s-addr');
  const sheet = document.getElementById('v-sheet');
  const key = sheet?.dataset.juso;
  if (!box || !key) return;
  const kw = normAddr(raw.replace(/[%=><[\]]/g, '')); // API가 거부하는 특수문자 제거 + 띄어쓰기 정리
  clearTimeout(timer);
  const addr = looksLikeAddr(kw);
  // 건물 이름: 동네가 걸려도 3글자 넘는 이름은 같이 찾는다('래미안'·'자이' 등, 2026-12-03 장소 찾기). 동·구·시·역으로 끝나는 말은 동네 목록으로 충분
  const byName = !addr && /[가-힣A-Za-z]{2,}/.test(kw) && (localHits === 0 || (kw.length >= 3 && !/(동|구|시|군|읍|면|리|역)$/.test(kw)));
  if (kw.length < 2 || (!addr && !byName) || (addr && kw.length < 3)) { box.hidden = true; if (/\d/.test(kw) && kw.length < 3) say('주소는 도로명과 건물번호까지 넣어 주세요(예: 월드컵로 10).'); return; }
  box.dataset.first = addr ? '1' : '';
  const my = ++seq;
  timer = window.setTimeout(async () => {
    const got = await jusoFind(kw);
    if (my !== seq) return; // 더 새 입력이 있으면 버린다
    const mine = got.list.filter((a) => OURS.test(a.siNm));
    const seen = new Set<string>();
    const hits = (await Promise.all(mine.slice(0, 12).map((a) => resolve(a, rows, pref)))).filter((h): h is Hit => {
      if (!h) return false;
      const k = `${h.a.sggNm}|${h.a.emdNm}|${jibunOf(h.a)}`;
      if (seen.has(k)) return false; seen.add(k); return true;
    });
    if (my !== seq) return;
    // 이력 있는 건물을 먼저
    hits.sort((x, y) => Number(y.kind === 'hist') - Number(x.kind === 'hist'));
    const out = box.querySelector('.v-s-addr-list')!;
    out.replaceChildren(...hits.slice(0, 8).map(rowEl));
    box.hidden = !hits.length;
    if (hits.length) say(hits.some((h) => h.kind === 'hist') ? '건물을 누르면 전월세 이력이 바로 열려요.' : '건물을 누르면 지도가 그 자리로 옮겨 가요.');
    else if (got.err === 'net') say('주소 검색 서버에 연결하지 못했어요. 잠시 뒤 다시 해 보거나 동 이름으로 찾아 주세요.');
    else if (got.err) say(`주소 검색이 지금 안 돼요${got.err.length > 4 ? `: ${got.err}` : ''}. 동 이름으로 찾아 주세요.`);
    else if (got.list.length && !mine.length) say(`'${got.list[0].siNm} ${got.list[0].sggNm}' 주소예요. 지금은 서울·경기·인천만 있어요.`);
    else if (!addr) say('찾는 동네나 건물이 없어요. 동 이름(예: 망원동), 도로명 주소(예: 월드컵로 10), 지번(예: 서교동 395-166)으로 넣어 보세요.');
    else say('그 주소를 찾지 못했어요. 도로명과 건물번호(예: 월드컵로 10)나 동과 지번(예: 서교동 395-166)으로 넣어 보세요.');
  }, 350);
}

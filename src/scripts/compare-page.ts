// 동네 비교 화면(/rent/compare/, 2026-11-30): ?d=코드,… (없으면 이 브라우저에 담아 둔 동) → 표 한 장. 유형은 위 [아파트|빌라|오피스텔](RentMode)을 따른다.
// 판단 없는 사실 숫자만. 고르기·빼기는 주소(?d=)와 담은 목록(localStorage)을 함께 바꾼다.
import { dv } from './dv.ts';
import { onPage, noteUrl } from './soft-nav.ts';
import { announce, copyText } from './copy.ts';
import { readCmp, writeCmp, CMP_MAX, type CmpItem } from './compare-store.ts';
import { rentMode } from './v2-rent-mode.ts';

type Med = [number | null, number, number | null, number | null, number];
type Row = [string, string, string, string, string, [Med, Med, Med], (number | null)[], [number, number, string | null], [number, number, string | null]];
type Index = { period: string; d: Row[] };
let index: Promise<Index> | null = null;
const load = (src: string) => (index ??= fetch(dv(src)).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<Index>; }));

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const won = (v: number | null) => {
  if (v === null) return '–';
  const e = Math.floor(v / 10000), r = v % 10000;
  return e ? `${e}억${r ? ` ${r.toLocaleString('ko-KR')}` : ''}` : r.toLocaleString('ko-KR');
};
const pct = (v: number | null) => (v === null ? '<span class="cmp-na">자료 적음</span>' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}%`);
const TI = { v: 0, o: 1, a: 2 } as const;
const TN = { v: '빌라', o: '오피스텔', a: '아파트' } as const;

function codesFromUrl(): string[] | null {
  const q = new URLSearchParams(location.search).get('d');
  if (q === null) return null;
  return [...new Set(q.split(',').filter((c) => /^\d{8}$/.test(c)))].slice(0, CMP_MAX);
}
function setUrl(codes: string[]) {
  const u = new URL(location.href);
  if (codes.length) u.searchParams.set('d', codes.join(',')); else u.searchParams.delete('d');
  u.searchParams.delete('m');
  history.replaceState(history.state, '', u.href.replace(/%2C/gi, ','));
  noteUrl();
}

function mount() {
  const root = document.getElementById('cmp');
  if (!root || root.dataset.ready) return;
  root.dataset.ready = '1';
  const $ = <T extends Element>(s: string) => root.querySelector<T>(s)!;
  const q = $<HTMLInputElement>('#cmp-q'), hits = $<HTMLElement>('#cmp-hits'), full = $<HTMLElement>('.cmp-full');
  const table = $<HTMLTableElement>('.cmp-t'), wrap = $<HTMLElement>('.cmp-wrap'), empty = $<HTMLElement>('.cmp-empty');
  let rows: Row[] = [];
  let byCode = new Map<string, Row>();
  let codes: string[] = [];

  const save = () => {
    setUrl(codes);
    writeCmp(codes.map((c) => ({ c, n: byCode.get(c)?.[1] ?? '' })).filter((x): x is CmpItem => !!x.n));
  };

  const render = () => {
    const picked = codes.map((c) => byCode.get(c)).filter((r): r is Row => !!r);
    empty.hidden = picked.length > 0;
    wrap.hidden = picked.length === 0;
    full.hidden = picked.length < CMP_MAX;
    q.disabled = picked.length >= CMP_MAX;
    const move = root.querySelector<HTMLAnchorElement>('.cmp-move');
    if (move) move.href = `/rent/move/${picked.length ? `?d=${picked[0][0]}` : ''}`;
    if (!picked.length) { table.innerHTML = ''; return; }
    const t = rentMode().t, ti = TI[t];
    const cell = (f: (r: Row) => string) => picked.map((r) => `<td>${f(r)}</td>`).join('');
    const grp = (label: string) => `<tr class="cmp-g"><th scope="rowgroup" colspan="${picked.length + 1}">${label}</th></tr>`;
    const row = (label: string, f: (r: Row) => string) => `<tr><th scope="row">${label}</th>${cell(f)}</tr>`;
    const m = (r: Row) => r[5][ti];
    table.innerHTML = `<caption class="sr-only">${TN[t]} 기준 동네 비교: ${picked.map((r) => esc(r[1])).join(', ')}</caption>
      <thead><tr><td></td>${picked.map((r) => `<th scope="col"><a href="${esc(r[4])}">${esc(r[1])}</a><small>${esc(r[2])} ${esc(r[3])}</small><button type="button" class="cmp-del" data-c="${r[0]}" aria-label="${esc(r[1])} 비교에서 빼기">빼기</button></th>`).join('')}</tr></thead>
      <tbody>
        ${grp(`${TN[t]} 전세`)}
        ${row('중위', (r) => won(m(r)[0]))}
        ${row('1년 변화', (r) => pct(r[6][ti * 2]))}
        ${row('거래', (r) => `${m(r)[1].toLocaleString('ko-KR')}건`)}
        ${grp(`${TN[t]} 월세`)}
        ${row('보증금 / 월', (r) => (m(r)[2] === null ? '–' : `${won(m(r)[2])} / ${m(r)[3]}`))}
        ${row('1년 변화', (r) => pct(r[6][ti * 2 + 1]))}
        ${row('거래', (r) => `${m(r)[4].toLocaleString('ko-KR')}건`)}
        ${grp('생활')}
        ${row('공영주차장', (r) => (r[7][0] ? `${r[7][2] ? `<a href="${esc(r[7][2])}">` : ''}${r[7][0]}곳${r[7][2] ? '</a>' : ''}<small>${r[7][1].toLocaleString('ko-KR')}면</small>` : '없음'))}
        ${row('무인발급기', (r) => (r[8][0] ? `${r[8][2] ? `<a href="${esc(r[8][2])}">` : ''}${r[8][0]}곳${r[8][2] ? '</a>' : ''}${r[8][1] ? `<small>24시간 ${r[8][1]}곳</small>` : ''}` : '없음'))}
      </tbody>`;
  };

  const find = () => {
    const s = q.value.trim().replace(/\s+/g, '');
    if (!s || !rows.length) { hits.hidden = true; hits.innerHTML = ''; return; }
    const found = rows.filter((r) => !codes.includes(r[0]) && (r[1].includes(s) || `${r[3]}${r[1]}`.includes(s) || `${r[2]}${r[3]}${r[1]}`.includes(s)))
      .sort((a, b) => Number(!a[1].startsWith(s)) - Number(!b[1].startsWith(s))).slice(0, 8);
    hits.hidden = false;
    hits.innerHTML = found.length
      ? found.map((r) => `<button type="button" data-c="${r[0]}"><b>${esc(r[1])}</b><span>${esc(r[2])} ${esc(r[3])}</span></button>`).join('')
      : '<p>찾는 동네가 없어요. 최근 12개월 거래 10건 이상인 동만 있어요.</p>';
  };
  q.addEventListener('input', find);
  hits.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button[data-c]');
    if (!b || codes.length >= CMP_MAX) return;
    codes = [...codes, b.dataset.c!];
    q.value = ''; find(); save(); render();
    announce(`${byCode.get(b.dataset.c!)?.[1] ?? ''} 더했어요. 지금 ${codes.length}곳이에요.`);
    if (codes.length < CMP_MAX) q.focus();
  });
  table.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('.cmp-del');
    if (!b) return;
    const name = byCode.get(b.dataset.c!)?.[1] ?? '';
    codes = codes.filter((c) => c !== b.dataset.c);
    save(); render();
    announce(`${name} 뺐어요. 지금 ${codes.length}곳이에요.`);
    (codes.length ? table.querySelector<HTMLButtonElement>('.cmp-del') : q)?.focus();
  });
  root.querySelector<HTMLButtonElement>('.cmp-copy')?.addEventListener('click', (e) => { void copyText(location.href, e.currentTarget as HTMLElement); });
  document.addEventListener('rent:mode', () => { if (document.getElementById('cmp') === root) render(); });

  load(root.dataset.src!).then((x) => {
    rows = x?.d ?? [];
    byCode = new Map(rows.map((r) => [r[0], r]));
    root.querySelector('.cmp-period')!.textContent = x?.period ? `${x.period}` : '';
    const fromUrl = codesFromUrl(), tray = readCmp().map((c) => c.c);
    // 동 화면 '다른 동네와 비교'(?d=그 동&m=1): 담아 둔 동네에 그 동을 더해 연다(3곳이 넘으면 그 동 + 앞의 2곳)
    const merge = new URLSearchParams(location.search).get('m') === '1' && fromUrl?.length === 1;
    codes = (merge ? [...new Set([...tray.filter((c) => c !== fromUrl![0]).slice(0, CMP_MAX - 1), fromUrl![0]])] : fromUrl ?? tray).filter((c) => byCode.has(c));
    if (merge) save(); else if (!fromUrl && codes.length) setUrl(codes);
    $<HTMLElement>('.cmp-loading').hidden = true;
    render(); find();
  }).catch(() => { $<HTMLElement>('.cmp-loading').textContent = '동네 숫자를 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.'; });
}

export function initComparePage() { onPage(mount); }

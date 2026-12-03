// 동네 비교 화면(/rent/compare/, 2026-11-30 다시 설계): 지도에서 동 칸을 누르면(rent:cmp-pick) 칸 ①②③에 들어가고 표가 늘어난다.
// - 이 화면에 있는 동안만 html[data-cmp="1"]: 지도는 동 칸 누름을 '비교에 넣기'로 쓰고, 움직여도 동 화면으로 바뀌지 않는다(map/rent.ts)
// - 고른 동은 html[data-cmp-pick]과 주소 ?d=코드,… 에만(저장·로그인 없음). 이미 있는 동을 다시 누르면 뺀다
// - '가까운 동네'는 첫 동 칸 가운데에서 가까운 순(동 칸 가운데 좌표, 사용자 위치 아님)
import { dv } from './dv.ts';
import { onPage, noteUrl } from './soft-nav.ts';
import { announce, copyText } from './copy.ts';
import { toast } from './ui/toast.ts';
import { emptyBox, failBox } from './ui/empty.ts';
import { rentMode } from './v2-rent-mode.ts';

const MAX = 3;
type Med = [number | null, number, number | null, number | null, number];
type Row = [string, string, string, string, string, [Med, Med, Med, Med?], (number | null)[], [number, number, string | null], [number, number, string | null], [number, number] | null];
type Index = { period: string; d: Row[] };
let index: Promise<Index> | null = null;
const load = (src: string) => (index ??= fetch(dv(src)).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<Index>; }).catch((e) => { index = null; throw e; }));

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const won = (v: number | null) => {
  if (v === null) return '–';
  const e = Math.floor(v / 10000), r = v % 10000;
  return e ? `${e}억${r ? ` ${r.toLocaleString('ko-KR')}만` : ''}` : `${r.toLocaleString('ko-KR')}만`; // '만' 빠지면 '3억 380원'으로 읽힘(2026-12-03 버그 찾기)
};
const pct = (v: number | null) => (v === null ? '<span class="cmp-na">거래 적음</span>' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}%`);
const TI = { v: 0, o: 1, a: 2, h: 3 } as const;
const TN = { v: '빌라', o: '오피스텔', a: '아파트', h: '원룸·다가구' } as const;
const neun = (w: string) => { const ch = w.charCodeAt(w.length - 1) - 0xac00; return ch >= 0 && ch <= 11171 && ch % 28 ? `${w}은` : `${w}는`; };
const eun = (w: string) => { const ch = w.charCodeAt(w.length - 1) - 0xac00; return ch >= 0 && ch <= 11171 && ch % 28 ? `${w}을` : `${w}를`; };

const setPick = (codes: string[]) => {
  const h = document.documentElement.dataset;
  h.cmp = '1'; h.cmpPick = codes.join(',');
  document.dispatchEvent(new CustomEvent('rent:cmp'));
};
const clearPick = () => {
  const h = document.documentElement.dataset;
  if (h.cmp !== '1') return;
  delete h.cmp; delete h.cmpPick;
  document.dispatchEvent(new CustomEvent('rent:cmp'));
};
function setUrl(codes: string[]) {
  const u = new URL(location.href);
  if (codes.length) u.searchParams.set('d', codes.join(',')); else u.searchParams.delete('d');
  history.replaceState(history.state, '', u.href.replace(/%2C/gi, ','));
  noteUrl();
}

function mount(root: HTMLElement) {
  root.dataset.ready = '1';
  const $ = <T extends Element>(s: string) => root.querySelector<T>(s)!;
  const q = $<HTMLInputElement>('#cmp-q'), hits = $<HTMLElement>('#cmp-hits');
  const table = $<HTMLTableElement>('.cmp-t'), wrap = $<HTMLElement>('.cmp-wrap'), near = $<HTMLElement>('.cmp-near'), hint = $<HTMLElement>('.cmp-hint');
  const slots = [...root.querySelectorAll<HTMLElement>('.cmp-slot')];
  let rows: Row[] = [];
  let byCode = new Map<string, Row>();
  let codes = (new URLSearchParams(location.search).get('d') ?? '').split(',').filter((c) => /^\d{8}$/.test(c)).slice(0, MAX);
  setPick(codes);

  // 아직 고른 동이 없으면: 최근 본 동네(이 기기, PlaceBar가 저장한 'dnkk:recent:v1')
  const recent = () => {
    let rec: { h: string; t: string }[] = [];
    try { rec = JSON.parse(localStorage.getItem('dnkk:recent:v1') || '[]'); } catch { /* 없음 */ }
    const byHref = new Map(rows.filter((r) => r[4].split('/').filter(Boolean).length === 4).map((r) => [decodeURIComponent(r[4]), r]));
    return [...new Set(rec.filter((x) => x.t === 'rent').map((x) => byHref.get(decodeURIComponent(x.h))).filter((r): r is Row => !!r))].slice(0, 4);
  };
  const nearest = () => {
    const base = byCode.get(codes[codes.length - 1] ?? '')?.[9];
    if (!base) return [];
    const kx = Math.cos((base[0] * Math.PI) / 180);
    return rows.filter((r) => r[9] && !codes.includes(r[0]))
      .map((r) => ({ r, d: (r[9]![0] - base[0]) ** 2 + ((r[9]![1] - base[1]) * kx) ** 2 }))
      .sort((a, b) => a.d - b.d).slice(0, 4).map((x) => x.r);
  };

  // 담을 수 없을 때 이유를 공통 토스트로(2026-12-01 사용자 '안 되는 이유를 토스트로, 모든 곳에'). 화면 읽기에도 role=status로 읽힌다
  const warn = (msg: string) => toast(msg);
  // 끝내기: 이 탭에서 다른 화면을 거쳐 왔으면 그 화면으로 되돌아가고, 아니면 첫 동(없으면 전월세 첫 화면)으로
  const exitHref = () => byCode.get(codes[0] ?? '')?.[4] ?? '/rent/';
  const onExit = (e: Event) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('[data-cmp-exit]');
    if (!a || document.getElementById('cmp') !== root) return;
    if (Number(history.state?.depth) > 0) { e.preventDefault(); e.stopPropagation(); history.back(); return; }
    a.href = exitHref();
  };
  document.addEventListener('click', onExit, true);

  const render = () => {
    document.querySelectorAll<HTMLAnchorElement>('[data-cmp-exit]').forEach((a) => { a.href = exitHref(); });
    const picked = codes.map((c) => byCode.get(c)).filter((r): r is Row => !!r);
    // 칸 ①②③
    slots.forEach((el, i) => {
      const r = picked[i];
      el.classList.toggle('is-empty', !r);
      el.classList.toggle('is-next', !r && i === picked.length);
      el.querySelector('.nm')!.innerHTML = r ? `<b>${esc(r[1])}</b><small>${esc(r[3])}</small>` : i === picked.length ? '지도에서 누르기' : '';
      const x = el.querySelector<HTMLButtonElement>('.x')!;
      x.hidden = !r; if (r) { x.dataset.c = r[0]; x.setAttribute('aria-label', `${r[1]} 빼기`); }
    });
    hint.hidden = picked.length >= MAX;
    hint.textContent = picked.length === 0 ? '구·시를 누르면 동이 보이고, 동을 누르면 여기에 들어와요.' : picked.length < MAX ? '지도에서 다른 동을 누르거나 아래에서 바로 넣어요. 같은 동을 다시 누르면 빠져요.' : '';
    // 가까운 동네
    const nb = picked.length >= MAX ? [] : picked.length ? nearest() : recent();
    near.hidden = nb.length === 0;
    near.querySelector('p')!.textContent = picked.length ? '가까운 동네 바로 넣기' : '최근 본 동네 바로 넣기';
    $<HTMLElement>('.cmp-near-list').innerHTML = nb.map((r) => `<button type="button" class="v-chip cmp-add" data-c="${r[0]}"><span aria-hidden="true">+</span>${esc(r[1])}</button>`).join('');
    q.disabled = picked.length >= MAX;
    wrap.hidden = picked.length === 0;
    if (!picked.length) { table.innerHTML = ''; return; }
    const t = rentMode().t, ti = TI[t];
    const cell = (f: (r: Row) => string) => picked.map((r) => `<td>${f(r)}</td>`).join('');
    const grp = (label: string) => `<tr class="cmp-g"><th scope="rowgroup" colspan="${picked.length + 1}">${label}</th></tr>`;
    const row = (label: string, f: (r: Row) => string) => `<tr><th scope="row">${label}</th>${cell(f)}</tr>`;
    const m = (r: Row) => r[5][ti];
    const link = (n: number, unit: string, href: string | null, sub: string) => (n ? `${href ? `<a href="${esc(href)}">` : ''}${n}${unit}${href ? '</a>' : ''}${sub}` : '없음');
    table.innerHTML = `<caption class="sr-only">${TN[t]} 기준 동네 비교: ${picked.map((r) => esc(r[1])).join(', ')}</caption>
      <thead><tr><td></td>${picked.map((r, i) => `<th scope="col"><span class="no" aria-hidden="true">${'①②③'[i]}</span><a href="${esc(r[4])}">${esc(r[1])}</a></th>`).join('')}</tr></thead>
      <tbody>
        ${grp(`${TN[t]} 전세`)}
        ${row('시세', (r) => won(m(r)[0]))}
        ${row('1년 변화', (r) => pct(r[6][ti * 2]))}
        ${row('거래', (r) => `${m(r)[1].toLocaleString('ko-KR')}건`)}
        ${grp(`${TN[t]} 월세`)}
        ${row('보증금 / 월', (r) => (m(r)[2] === null ? '–' : `${won(m(r)[2])} / ${m(r)[3]}만`))}
        ${row('1년 변화', (r) => pct(r[6][ti * 2 + 1]))}
        ${row('거래', (r) => `${m(r)[4].toLocaleString('ko-KR')}건`)}
        ${grp('생활')}
        ${row('공영주차장', (r) => link(r[7][0], '곳', r[7][2], `<small>${r[7][1].toLocaleString('ko-KR')}칸</small>`))}
        ${row('무인발급기', (r) => link(r[8][0], '곳', r[8][2], r[8][1] ? `<small>24시간 ${r[8][1]}곳</small>` : ''))}
      </tbody>`;
  };

  const commit = () => { setUrl(codes); setPick(codes); render(); };
  const add = (c: string, k = '') => {
    const r = byCode.get(c);
    if (!rows.length) { warn('동네 숫자를 불러오는 중이에요. 잠시 뒤 다시 눌러 주세요.'); return false; }
    if (!r) { warn(`${k ? `${neun(k)} ` : '이 동은 '}최근 12개월 전월세 거래가 없어 비교할 숫자가 없어요.`); return false; }
    if (codes.includes(c)) { codes = codes.filter((x) => x !== c); commit(); announce(`${eun(r[1])} 뺐어요. 지금 ${codes.length}곳이에요.`); return true; }
    if (codes.length >= MAX) { warn('3곳까지 넣을 수 있어요. 칸의 ✕로 한 곳을 빼고 눌러 주세요.'); slots.forEach((s) => s.animate?.([{ transform: 'translateX(0)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(0)' }], { duration: 240 })); return false; }
    codes = [...codes, c]; commit();
    announce(`${eun(r[1])} ${codes.length}번에 넣었어요.`);
    return true;
  };

  const find = () => {
    const s = q.value.trim().replace(/\s+/g, '');
    if (!s || !rows.length) { hits.hidden = true; hits.innerHTML = ''; return; }
    const found = rows.filter((r) => !codes.includes(r[0]) && (r[1].includes(s) || `${r[3]}${r[1]}`.includes(s) || `${r[2]}${r[3]}${r[1]}`.includes(s)))
      .sort((a, b) => Number(!a[1].startsWith(s)) - Number(!b[1].startsWith(s))).slice(0, 8);
    hits.hidden = false;
    hits.innerHTML = found.length
      ? found.map((r) => `<button type="button" data-c="${r[0]}"><b>${esc(r[1])}</b><span>${esc(r[2])} ${esc(r[3])}</span></button>`).join('')
      : '';
    if (!found.length) hits.append(emptyBox({ art: 'search', size: 'inline', title: `'${s}'는 찾지 못했어요`, desc: '최근 12개월 전월세 거래가 있는 동만 있어요. 이름 일부로 찾아 보세요.' }));
  };
  q.addEventListener('input', find);
  hits.addEventListener('click', (e) => { const b = (e.target as Element).closest<HTMLButtonElement>('button[data-c]'); if (b && add(b.dataset.c!)) { q.value = ''; find(); } });
  near.addEventListener('click', (e) => { const b = (e.target as Element).closest<HTMLButtonElement>('button[data-c]'); if (b) add(b.dataset.c!); });
  root.addEventListener('click', (e) => {
    const x = (e.target as Element).closest<HTMLButtonElement>('.cmp-slot .x');
    if (x) add(x.dataset.c!);
  });
  root.querySelector<HTMLButtonElement>('.cmp-copy')?.addEventListener('click', (e) => { void copyText(location.href, e.currentTarget as HTMLElement); });
  const onPick = (e: Event) => { if (document.getElementById('cmp') !== root) return; const d = (e as CustomEvent<{ c: string; k?: string }>).detail; add(d.c, d.k); };
  const onMode = () => { if (document.getElementById('cmp') === root) render(); };
  document.addEventListener('rent:cmp-pick', onPick);
  document.addEventListener('rent:mode', onMode);
  const off = () => { if (document.getElementById('cmp') === root) return; document.removeEventListener('rent:cmp-pick', onPick); document.removeEventListener('rent:mode', onMode); document.removeEventListener('dnkk:swap', off); document.removeEventListener('click', onExit, true); };
  document.addEventListener('dnkk:swap', off);

  const get = () => load(root.dataset.src!).then((x) => {
    if (document.getElementById('cmp') !== root) return;
    rows = x?.d ?? [];
    byCode = new Map(rows.map((r) => [r[0], r]));
    root.querySelector('.cmp-period')!.textContent = x?.period ?? '';
    codes = codes.filter((c) => byCode.has(c));
    $<HTMLElement>('.cmp-loading').hidden = true;
    commit();
    // 공유 주소로 바로 열었을 때(이 탭에서 화면 이동 없이): 지도를 첫 동의 시·군·구로 옮겨 고른 동이 보이게
    const first = byCode.get(codes[0] ?? '');
    if (first && !(Number(history.state?.depth) > 0)) {
      const [, , sido, slug] = first[4].split('/');
      document.dispatchEvent(new CustomEvent('dnkk:swap', { detail: { focus: { sido, slug }, url: location.href, remount: false, quiet: false } }));
    }
  }).catch(() => { const el = $<HTMLElement>('.cmp-loading'); el.replaceChildren(failBox('동네 숫자를 불러오지 못했어요', () => { el.textContent = '동네 숫자를 모으고 있어요'; void get(); })); });
  void get();
}

export function initComparePage() {
  onPage(() => {
    const root = document.getElementById('cmp');
    if (!root) { clearPick(); return; }
    if (!root.dataset.ready) mount(root);
  });
}

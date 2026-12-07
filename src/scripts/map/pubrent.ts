// 공공임대 '지금 접수 중'(2026-12-05 사용자 "접수 중인 것만 보여 주면 되고 따로 메뉴가 있어야 하나" → 집값 판 안 한 줄).
// - 집값 판 '처음이라면' 아래 한 줄(RentPubLine.astro) 또는 지도 '보기' 칩 '공공임대'(2026-12-07, 둘 다 [data-rm-p])를 누르면 html[data-pub="1"]: 판이 접수 중·곧 접수 공고 목록으로 바뀐다.
// - 지도에는 접수 중 공고가 걸린 단지만 잎 핀(.kk-lf)으로. 목록 '지도'를 누르면 그 단지로 가서 우리 카드(넓이별 보증금·월세·접수 기간).
// - 바깥(마이홈포털)은 카드·목록의 작은 '공고 ↗' 링크로만. 판정·추천 말 없음.
import type * as Leaflet from 'leaflet';
import { dv } from '../dv.ts';
import { arm } from './motion.ts';
import { toast } from '../ui/toast.ts';
import type { Ctx } from './shell.ts';
import { openStack, shortNames } from './stack-pick.ts';
import type { PubFile, PubRow, PubNotice } from '../../lib/pubrent.ts';
import { m2py, py } from '../../lib/pyeong.ts';
import { tagOf } from '../../lib/apply-fmt.ts';

const MYHOME = 'https://www.myhome.go.kr/hws/portal/sch/selectRsdtRcritNtcView.do';
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
import { won } from '../../lib/money.ts';
const rentTxt = (m: number) => (m >= 1 ? `${+m.toFixed(1)}만` : m > 0 ? `${Math.round(m * 10000).toLocaleString('ko-KR')}원` : '0');
const shortDep = (man: number) => (man >= 10000 ? `${+(man / 10000).toFixed(1)}억` : man.toLocaleString('ko-KR'));
const md = (d: string) => (d.length === 8 ? `${Number(d.slice(4, 6))}월 ${Number(d.slice(6))}일` : '');
const instName = (s: string) => s.replace(/^LH.*$/, 'LH').replace(/^SH공사$/, 'SH').replace(/^경기주택도시공사$/, 'GH').replace(/^인천도시공사$/, 'iH');
const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, '');
const noticeState = (n: PubNotice) => { const t = today(); return n[4] && n[4] > t ? `${md(n[4])}부터 접수` : n[5] ? `${md(n[5])}까지 접수` : '접수 중'; };

export function mountPubRent(ctx: Ctx, L: typeof Leaflet, map: Leaflet.Map, signal: AbortSignal) {
  const root = document.documentElement;
  const on = () => root.dataset.pub === '1';
  const pane = map.getPane('pubPane') ?? map.createPane('pubPane');
  pane.style.zIndex = '610'; // 시세 핀(markerPane 600) 위
  const layer = L.layerGroup().addTo(map);
  let data: Promise<PubFile> | null = null;
  const load = () => (data ??= fetch(dv('/geo/pubrent.json')).then((r) => (r.ok ? r.json() as Promise<PubFile> : Promise.reject(new Error(String(r.status))))).catch((e) => { data = null; throw e; }));
  let sel = '';
  let seq = 0;

  const unitsHtml = (r: PubRow) => r[9].length
    ? `<table class="pr-t"><thead><tr><th scope="col">전용 넓이</th><th scope="col">보증금</th><th scope="col">월세</th></tr></thead><tbody>${r[9].map(([a, d, m]) => `<tr><td>${m2py(a)}</td><td>${won(d)}</td><td>${rentTxt(m)}</td></tr>`).join('')}</tbody></table><p class="pr-tn">기본형 금액이에요. 보증금을 더 내면 월세가 줄어드는 전환도 돼요.</p>`
    : '<p class="pr-tn">금액 자료가 아직 없어요. 공급 기관 공고에서 확인해 주세요.</p>';
  const openCard = (r: PubRow, ns: Map<string, PubNotice>, kb: boolean) => {
    // 핀을 다시 그리지 않고 고른 표시만 바꾼다(누를 때마다 핀이 전부 번쩍였다, 2026-12-07 공통 작업 '핀 깜빡임'). 고른 단지가 묶음 안에 숨어 있을 때만 다시 놓는다
    sel = r[0]; if (marks.has(sel) || !last) restyle(); else place(last);
    const n = r[10] ? ns.get(r[10]) : undefined;
    ctx.pick({ key: `pub:${r[0]}`, title: r[1], detail: (body) => {
      body.innerHTML = `<p class="pr-k">${esc(r[2])} · ${esc(instName(r[3]))}${r[4] ? ` · ${r[4].toLocaleString('ko-KR')}세대` : ''}</p>${r[7] ? `<p class="pr-a">${esc(r[7].replace(/^(서울특별시|인천광역시|경기도)\s*/, ''))}${r[8] ? ` · ${esc(r[8])}년 준공` : ''}</p>` : ''}
        ${unitsHtml(r)}
        ${n ? `<p class="pr-nt"><b>${esc(noticeState(n))}</b> · ${esc(n[1])}</p>` : '<p class="pr-nt is-off">지금 접수 중인 공고는 없어요</p>'}
        <p class="pr-ft"><span>자료: 마이홈포털(국토교통부)</span><a href="${esc(n?.[6] || MYHOME)}" target="_blank" rel="noopener">${n ? '공고 보기' : '공고 찾기'} ↗</a></p>`;
    } }, kb);
  };

  // ---- 왼쪽 판: 접수 중 공고 목록 ----
  const panel = () => {
    let el = document.querySelector<HTMLElement>('#main .pub-panel');
    if (!el) {
      const at = document.querySelector('#main .v-rentmode') ?? document.querySelector('#main .v-place');
      if (!at) return null;
      el = document.createElement('section'); el.className = 'pub-panel'; el.setAttribute('aria-label', '공공임대 접수 중 공고');
      at.after(el);
      el.addEventListener('click', (e) => {
        const b = (e.target as Element).closest<HTMLElement>('[data-pub-k]'); if (b) void focusRow(b.dataset.pubK!); // '‹ 집값으로'는 v2-rent-mode.ts가 받는다
      });
    }
    return el;
  };
  const focusRow = async (k: string) => {
    const d = await load(); const r = d.h.find((x) => x[0] === k); if (!r) return;
    map.setView([r[5], r[6]], Math.max(map.getZoom(), 15));
    openCard(r, new Map(d.n.map((x) => [x[0], x])), false);
  };
  const paintPanel = (d: PubFile) => {
    const el = panel(); if (!el) return;
    const t = today();
    const ns = d.n.filter((x) => !x[5] || x[5] >= t).sort((a, b) => a[4].localeCompare(b[4]) || a[5].localeCompare(b[5]));
    const byN = new Map<string, PubRow>(); for (const r of d.h) if (r[10] && !byN.has(r[10])) byN.set(r[10], r);
    const place = document.querySelector('#main .v-h1')?.textContent?.trim().split(/\s/)[0] ?? '';
    const where = (x: PubNotice) => `${x[7].replace(/특별시|광역시/, '').replace('경기도', '경기')}${x[8] ? ` ${x[8]}` : ''}`;
    el.innerHTML = `<button type="button" class="pr-back" data-pub-back>‹ ${esc(place)} 집값으로</button>
      <h2 class="pr-h">공공임대 <b>접수 중·곧 접수 ${ns.length}건</b></h2>
      <p class="pr-lead">수도권 공고 · 접수 날짜 빠른 순${ns.some((x) => byN.has(x[0])) ? ' · <b>지도</b>를 누르면 그 단지로 가요' : ''}${d.sample ? ' <b>(견본 자료)</b>' : ''}</p>
      ${ns.length ? `<ul class="pr-ns">${ns.map((x) => { const r = byN.get(x[0]); return `<li><div class="a"><p class="n">${esc(x[1].replace(/^\[[^\]]+\]\s*/, ''))}</p><p class="m">${esc(where(x))} · ${esc(instName(x[2]))} · ${esc(x[3])} · <b>${esc(noticeState(x))}</b></p></div>${r ? `<button type="button" class="go" data-pub-k="${esc(r[0])}" aria-label="${esc(r[1])} 지도에서 보기">지도</button>` : `<a class="out" href="${esc(x[6] || MYHOME)}" target="_blank" rel="noopener" aria-label="${esc(x[1])} 공고 보기(새 창)">공고 ↗</a>`}</li>`; }).join('')}</ul>`
        : '<p class="pr-none">지금 수도권에서 접수 중이거나 곧 접수하는 공공임대 공고가 없어요.</p>'}
      <p class="pr-guide"><a href="/guide/study/public-rental-types/">공공임대 종류(행복주택·국민임대…) 알아보기 ›</a></p>
      <p class="pr-src">자료: 마이홈포털 모집공고(국토교통부) · ${esc(d.at)} 기준 · 금액·자격은 공고를 따라요 · <a href="${MYHOME}" target="_blank" rel="noopener">공고 모두 보기 ↗</a></p>`;
  };

  // 꼬리표는 임대·청약 지도(/apply/)의 같은 임대 핀과 같은 글자: '12/15부터' · '12/9까지'(2026-12-07 공통 작업 '핀 통일')
  const pinHtml = (r: PubRow, more = 0, n?: PubNotice) => {
    const u = r[9][0];
    return `<span class="kk-lf pr-lf${r[0] === sel ? ' is-on' : ''}"><span class="kk-lfi"><span class="kk-h"><span class="kk-h1">${esc(r[1])}</span>${more ? `<span class="pr-more">외 ${more}곳</span>` : ''}</span><b class="kk-v">${u ? `${shortDep(u[1])}/${rentTxt(u[2])}` : esc(r[2])}</b><small class="kk-s">${u ? `${esc(r[2])} · ${py(u[0])}평` : `${r[4] ? `${r[4].toLocaleString('ko-KR')}세대 · ` : ''}${esc(instName(r[3]))}`}</small></span><em class="pr-tag">${esc(n ? tagOf(n[4], n[5]) : '접수 중')}</em></span>`;
  };
  let painted = false;
  let last: PubFile | null = null;
  const marks = new Map<string, Leaflet.Marker>(); // 지금 지도에 놓인 핀(묶음이면 맨 앞 단지)
  const restyle = () => { for (const [k, m] of marks) { m.getElement()?.querySelector('.kk-lf')?.classList.toggle('is-on', k === sel); m.setZIndexOffset(k === sel ? 1000 : 0); } };
  // 접수 중 공고가 걸린 단지만 잎 핀. 화면에서 겹치는 핀은 하나로 묶고(이름 옆 '외 N곳') 누르면 그 범위로 확대(설계도 원칙 7 '겹치면 묶고 줌마다 자세히').
  // 2026-12-07 PC 점검: 서울 동북쪽 단지 핀끼리 겹쳐 '접수 중' 꼬리표가 옆 핀 이름을 가렸다
  const place = (d: PubFile) => {
    const ns = new Map(d.n.map((x) => [x[0], x]));
    layer.clearLayers(); marks.clear();
    const rows = d.h.filter((x) => x[10]).sort((a, b) => Number(b[0] === sel) - Number(a[0] === sel));
    const W = 170, H = 70, flat = map.getZoom() >= map.getMaxZoom() - 1;
    const groups: { p: Leaflet.Point; rs: PubRow[] }[] = [];
    for (const r of rows) {
      const p = map.latLngToContainerPoint([r[5], r[6]]);
      // 가장 가까이서는 거의 같은 자리(15m 안)끼리만 묶는다: 확대로 못 푸는 묶음이라 누르면 그 자리에서 펼쳐 고른다(stack-pick.ts)
      const g = flat ? groups.find((x) => map.distance([x.rs[0][5], x.rs[0][6]], [r[5], r[6]]) < 15) : groups.find((x) => Math.abs(x.p.x - p.x) < W && Math.abs(x.p.y - p.y) < H);
      if (g) g.rs.push(r); else groups.push({ p, rs: [r] });
    }
    for (const { rs } of groups) {
      const r = rs[0], more = rs.length - 1;
      const m = L.marker([r[5], r[6]], { pane: 'pubPane', keyboard: true, zIndexOffset: r[0] === sel ? 1000 : 0, title: more ? `${r[1]} 외 ${more}곳` : r[1], alt: r[1],
        icon: L.divIcon({ className: 'pr-wrap', iconSize: [0, 0], html: pinHtml(r, more, ns.get(r[10])) }) });
      m.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        // 같은 자리 단지(2026-12-07 사용자 '같은자리 두곳은 내가 지도에서도 선택하게'): 확대해도 안 풀리면 그 자리에서 펼쳐 고른다
        if (more && (flat || rs.every((x) => map.distance([x[5], x[6]], [r[5], r[6]]) < 15))) {
          const kb = (e as Leaflet.LeafletMouseEvent).originalEvent instanceof KeyboardEvent;
          const nms = shortNames(rs.map((x) => x[1]));
          openStack(L, map, L.latLng(r[5], r[6]), rs.map((x, i) => { const u = x[9][0]; return { head: nms[i], value: u ? `${shortDep(u[1])}/${rentTxt(u[2])}` : esc(x[2]), sub: u ? `${esc(x[2])} · ${py(u[0])}평` : undefined, cls: 'pr-lf', aria: `${x[1]}, ${x[2]}, ${ns.get(x[10]) ? noticeState(ns.get(x[10])!) : '접수 중'}` }; }),
            (i) => openCard(rs[i], ns, kb), { title: `같은 자리 단지 ${rs.length}곳`, from: m.getElement() });
          return;
        }
        if (more) { arm(map); map.fitBounds(L.latLngBounds(rs.map((x) => [x[5], x[6]] as [number, number])), { padding: [120, 120], maxZoom: Math.min(map.getMaxZoom(), map.getZoom() + 4) }); return; }
        openCard(r, ns, (e as Leaflet.LeafletMouseEvent).originalEvent instanceof KeyboardEvent);
      });
      m.on('add', () => { const el = m.getElement(); el?.setAttribute('role', 'button'); el?.setAttribute('aria-label', more ? `${r[1]} 외 ${more}곳, 접수 중, ${flat || rs.every((x) => map.distance([x[5], x[6]], [r[5], r[6]]) < 15) ? '눌러서 고르기' : '눌러서 확대'}` : `${r[1]}, ${r[2]}, ${ns.get(r[10]) ? noticeState(ns.get(r[10])!) : '접수 중'}`); });
      m.addTo(layer); marks.set(r[0], m);
    }
  };
  const draw = async () => {
    const my = ++seq;
    if (!on()) { layer.clearLayers(); marks.clear(); painted = false; return; }
    let d: PubFile;
    try { d = await load(); } catch { toast('공공임대 자료를 못 받았어요. 잠시 뒤 다시 해 주세요.', { key: 'pub-fail' }); return; }
    if (my !== seq || !on()) return;
    if (!painted || !document.querySelector('#main .pub-panel')) { paintPanel(d); painted = true; }
    last = d; place(d);
  };
  const onZoom = () => { if (on() && last) place(last); };
  map.on('zoomend', onZoom);
  signal.addEventListener('abort', () => map.off('zoomend', onZoom));
  let tm = 0;
  document.addEventListener('rent:pub', () => {
    if (!on()) { sel = ''; ctx.unpick?.('pub:'); document.querySelector('#main .pub-panel')?.remove(); layer.clearLayers(); marks.clear(); return; }
    arm(map); painted = false; void draw(); (document.querySelector('#main') as HTMLElement | null)?.scrollTo?.(0, 0);
  }, { signal });
  document.addEventListener('dnkk:swap', () => { painted = false; if (on()) requestAnimationFrame(() => void draw()); }, { signal });
  if (on()) void draw();
  return { destroy() { clearTimeout(tm); map.off('zoomend', onZoom); layer.remove(); document.querySelector('#main .pub-panel')?.remove(); } };
}

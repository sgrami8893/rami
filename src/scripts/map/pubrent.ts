// 공공임대 지도(2026-12-04 사용자 '공공임대지도', 시안 public-rental/ '집 종류 칩' 안 고름).
// - 전월세 지도 집 종류 칩 '공공임대'(html[data-pub="1"])를 고르면 시세 핀·동 이름표를 숨기고 공공임대 단지 잎 핀을 그린다.
//   핀: 띠 = 단지 이름, 값 = 가장 작은 집 보증금/월세(금액 없으면 공급 유형), 아래 = 유형·세대 수. 접수 중 공고가 있으면 '접수 중' 꼬리표.
// - 핀을 누르면 우리 카드 먼저(넓이별 보증금·월세·공고 상태), 바깥(마이홈포털)은 카드 안 작은 링크.
// - 왼쪽 판(#main)에는 지도에 보이는 칸의 '지금 접수 중 공고'와 단지 목록을 그린다(지도를 옮기면 따라 바뀜).
// - 매입임대·공공기숙사는 집을 골라 들어가는 게 아니라 공고로 배정돼서 핀을 찍지 않고 개수 한 줄만(scripts/fetch-pubrent.ts).
// - 판정·추천 말 없음: 이름·유형·기관·세대 수·금액·접수 기간만.
import type * as Leaflet from 'leaflet';
import { dv } from '../dv.ts';
import { arm } from './motion.ts';
import { toast } from '../ui/toast.ts';
import type { Ctx } from './shell.ts';
import type { PubFile, PubRow, PubNotice } from '../../lib/pubrent.ts';
import { m2py, py } from '../../lib/pyeong.ts';

const MAX_PINS = 70; // 한 화면 잎 핀 상한(나머지는 작은 점)
const MYHOME = 'https://www.myhome.go.kr/hws/portal/sch/selectRsdtRcritNtcView.do';
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const won = (man: number) => (man >= 10000 ? `${Math.floor(man / 10000)}억${man % 10000 ? ` ${(man % 10000).toLocaleString('ko-KR')}만` : ''}` : `${man.toLocaleString('ko-KR')}만`);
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
  const dots = L.canvas({ pane: 'pubPane', padding: 0.2 });
  let data: Promise<PubFile> | null = null;
  const load = () => (data ??= fetch(dv('/geo/pubrent.json')).then((r) => (r.ok ? r.json() as Promise<PubFile> : Promise.reject(new Error(String(r.status))))).catch((e) => { data = null; throw e; }));
  let sel = '';
  let seq = 0;

  const unitsHtml = (r: PubRow) => r[9].length
    ? `<table class="pr-t"><thead><tr><th scope="col">전용 넓이</th><th scope="col">보증금</th><th scope="col">월세</th></tr></thead><tbody>${r[9].map(([a, d, m]) => `<tr><td>${m2py(a)}</td><td>${won(d)}</td><td>${rentTxt(m)}</td></tr>`).join('')}</tbody></table><p class="pr-tn">기본형 금액이에요. 보증금을 더 내면 월세가 줄어드는 전환도 돼요.</p>`
    : '<p class="pr-tn">금액 자료가 아직 없어요. 공급 기관 공고에서 확인해 주세요.</p>';
  const openCard = (r: PubRow, ns: Map<string, PubNotice>, kb: boolean) => {
    sel = r[0]; void draw();
    const n = r[10] ? ns.get(r[10]) : undefined;
    ctx.pick({ key: `pub:${r[0]}`, title: r[1], detail: (body) => {
      body.innerHTML = `<p class="pr-k">${esc(r[2])} · ${esc(instName(r[3]))}${r[4] ? ` · ${r[4].toLocaleString('ko-KR')}세대` : ''}</p>${r[7] ? `<p class="pr-a">${esc(r[7].replace(/^(서울특별시|인천광역시|경기도)\s*/, ''))}${r[8] ? ` · ${esc(r[8])}년 준공` : ''}</p>` : ''}
        ${unitsHtml(r)}
        ${n ? `<p class="pr-nt"><b>${esc(noticeState(n))}</b> · ${esc(n[1])}</p>` : '<p class="pr-nt is-off">지금 접수 중인 공고는 없어요</p>'}
        <p class="pr-ft"><span>자료: 마이홈포털(국토교통부)</span><a href="${esc(n?.[6] || MYHOME)}" target="_blank" rel="noopener">${n ? '공고 보기' : '공고 찾기'} ↗</a></p>`;
    } }, kb);
  };

  // ---- 왼쪽 판 ----
  const panel = () => {
    let el = document.querySelector<HTMLElement>('#main .pub-panel');
    if (!el) {
      const at = document.querySelector('#main .v-rentmode') ?? document.querySelector('#main .v-place');
      if (!at) return null;
      el = document.createElement('section'); el.className = 'pub-panel'; el.setAttribute('aria-label', '공공임대 단지');
      at.after(el);
      el.addEventListener('click', (e) => { const b = (e.target as Element).closest<HTMLElement>('[data-pub-k]'); if (b) void focusRow(b.dataset.pubK!); });
    }
    return el;
  };
  const focusRow = async (k: string) => {
    const d = await load(); const r = d.h.find((x) => x[0] === k); if (!r) return;
    if (!map.getBounds().pad(-0.15).contains([r[5], r[6]])) map.setView([r[5], r[6]], Math.max(map.getZoom(), 15));
    openCard(r, new Map(d.n.map((x) => [x[0], x])), false);
  };
  const paintPanel = (d: PubFile, inView: PubRow[], ns: Map<string, PubNotice>) => {
    const el = panel(); if (!el) return;
    const rows = inView.slice(0, 60);
    const nIds = new Set(inView.map((r) => r[10]).filter(Boolean));
    // 지도 칸 단지에 걸린 공고 + 같은 시·군·구 공고(단지가 안 걸린 매입임대 공고 등). 없으면 같은 시·도 공고 수만
    const sggs = new Set<string>(); for (const r of inView) { const m = /^(서울특별시|인천광역시|경기도)\s+(\S+(?:\s\S+구)?)/.exec(r[7]); if (m) sggs.add(m[2]); }
    const near = d.n.filter((x) => nIds.has(x[0]) || (x[8] && sggs.has(x[8])));
    const types: Record<string, number> = {}; for (const r of inView) types[r[2]] = (types[r[2]] ?? 0) + 1;
    const buy = Object.values(d.buy).reduce((a, b) => a + b, 0);
    el.innerHTML = `<h2 class="pr-h">지도에 보이는 공공임대 <b>${inView.length.toLocaleString('ko-KR')}곳</b></h2>
      <p class="pr-lead">행복주택·국민임대 같은 공공임대 단지와 기본 보증금·월세예요${d.sample ? ' <b>(견본 자료)</b>' : ''}</p>
      <div class="pr-box"><p class="pr-bk">지금 접수 중인 공고</p>${near.length ? `<ul>${near.slice(0, 4).map((x) => `<li><a href="${esc(x[6] || MYHOME)}" target="_blank" rel="noopener"><span class="n">${esc(x[1])}</span><span class="m">${esc(instName(x[2]))} · ${esc(x[3])} · <b>${esc(noticeState(x))}</b> ↗</span></a></li>`).join('')}</ul>` : `<p class="pr-none">이 근처엔 지금 접수 중인 공고가 없어요.</p>`}<a class="pr-all" href="${MYHOME}" target="_blank" rel="noopener">수도권 공고 모두 보기(마이홈포털) ↗</a></div>
      ${inView.length ? `<p class="pr-types">${Object.entries(types).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<span>${esc(k)} ${v}</span>`).join('')}</p>` : ''}
      ${rows.length ? `<ul class="pr-list">${rows.map((r) => { const u = r[9][0]; return `<li><button type="button" data-pub-k="${esc(r[0])}"${r[0] === sel ? ' aria-current="true"' : ''}><span class="a"><span class="t">${esc(r[1])}</span><span class="b">${esc(r[2])} · ${esc(instName(r[3]))}${r[4] ? ` · ${r[4].toLocaleString('ko-KR')}세대` : ''}${r[10] ? ' · <b>접수 중</b>' : ''}</span></span><span class="r">${u ? `${shortDep(u[1])}/${rentTxt(u[2])}<small>가장 작은 집 ${m2py(u[0])}</small>` : '<small>금액 자료 없음</small>'}</span></button></li>`; }).join('')}</ul>${inView.length > rows.length ? `<p class="pr-more">지도를 확대하면 나머지 ${(inView.length - rows.length).toLocaleString('ko-KR')}곳도 보여요</p>` : ''}`
        : '<p class="pr-none">지도에 보이는 칸에 공공임대 단지가 없어요. 지도를 옮기거나 축소해 보세요.</p>'}
      <p class="pr-note">빌라를 한 채씩 사서 빌려주는 <b>매입임대</b>·공공기숙사(수도권 ${buy.toLocaleString('ko-KR')}곳)는 지도에 찍지 않아요. 집을 골라 들어가는 게 아니라 공고로 신청하면 배정돼요.</p>
      <p class="pr-guide"><a href="/guide/study/public-rental-types/">공공임대 종류(행복주택·국민임대…) 알아보기 ›</a></p>
      <p class="pr-src">자료: 마이홈포털 공공임대 단지정보·모집공고(국토교통부) · ${esc(d.at)} 기준 · 금액은 기본형이고 실제 계약 조건은 공고를 따라요</p>`;
  };

  const pinHtml = (r: PubRow, open: boolean) => {
    const u = r[9][0];
    return `<span class="kk-lf pr-lf${r[0] === sel ? ' is-on' : ''}"><span class="kk-lfi"><span class="kk-h"><span class="kk-h1">${esc(r[1])}</span></span><b class="kk-v">${u ? `${shortDep(u[1])}/${rentTxt(u[2])}` : esc(r[2])}</b><small class="kk-s">${u ? `${esc(r[2])} · ${py(u[0])}평` : `${r[4] ? `${r[4].toLocaleString('ko-KR')}세대 · ` : ''}${esc(instName(r[3]))}`}</small></span>${open ? '<em class="pr-tag">접수 중</em>' : ''}</span>`;
  };
  const draw = async () => {
    const my = ++seq;
    if (!on()) { layer.clearLayers(); return; }
    let d: PubFile;
    try { d = await load(); } catch { toast('공공임대 자료를 못 받았어요. 잠시 뒤 다시 해 주세요', { key: 'pub-fail' }); return; }
    if (my !== seq || !on()) return;
    const ns = new Map(d.n.map((x) => [x[0], x]));
    const b = map.getBounds();
    const inView = d.h.filter((r) => b.contains([r[5], r[6]]))
      .sort((x, y) => Number(!!y[10]) - Number(!!x[10]) || Number(y[9].length > 0) - Number(x[9].length > 0) || y[4] - x[4]);
    paintPanel(d, inView, ns);
    layer.clearLayers();
    // 겹치면 뒤 순서는 작은 점(접수 중 → 금액 있는 곳 → 세대 많은 곳 순으로 잎 핀)
    const boxes: [number, number, number, number][] = [];
    const order = [...inView].sort((x, y) => Number(y[0] === sel) - Number(x[0] === sel));
    let pins = 0;
    for (const r of order) {
      const p = map.latLngToContainerPoint([r[5], r[6]]);
      const w = Math.min(200, Math.max(112, 34 + r[1].length * 11)), box: [number, number, number, number] = [p.x - 4, p.y - 58, p.x + w, p.y + 4];
      const hit = boxes.some((q) => !(box[2] < q[0] || box[0] > q[2] || box[3] < q[1] || box[1] > q[3]));
      if ((hit || pins >= MAX_PINS) && r[0] !== sel) {
        L.circleMarker([r[5], r[6]], { renderer: dots, pane: 'pubPane', radius: 5, weight: 2, color: '#fff', fillColor: '#3B7366', fillOpacity: 1 })
          .on('click', (e) => { L.DomEvent.stopPropagation(e); openCard(r, ns, false); }).addTo(layer);
        continue;
      }
      boxes.push(box); pins++;
      const m = L.marker([r[5], r[6]], { pane: 'pubPane', keyboard: true, zIndexOffset: r[0] === sel ? 1000 : r[10] ? 500 : 0, title: r[1], alt: r[1],
        icon: L.divIcon({ className: 'pr-wrap', iconSize: [0, 0], html: pinHtml(r, !!r[10]) }) });
      m.on('click', (e) => { L.DomEvent.stopPropagation(e); openCard(r, ns, (e as Leaflet.LeafletMouseEvent).originalEvent instanceof KeyboardEvent); });
      m.on('add', () => { const el = m.getElement(); el?.setAttribute('role', 'button'); el?.setAttribute('aria-label', `${r[1]}, ${r[2]}${r[10] ? ', 접수 중' : ''}`); });
      m.addTo(layer);
    }
  };
  let tm = 0;
  const later = () => { clearTimeout(tm); tm = window.setTimeout(() => void draw(), 80); };
  map.on('moveend', later);
  document.addEventListener('rent:pub', () => {
    if (!on()) { sel = ''; ctx.unpick?.('pub:'); document.querySelector('#main .pub-panel')?.remove(); layer.clearLayers(); return; }
    arm(map);
    // 멀리(시·도 단계)서 켜면 단지가 너무 빽빽해서 한 단계 당겨 온다
    if (map.getZoom() < 12) map.setZoom(12); else void draw();
  }, { signal });
  document.addEventListener('dnkk:swap', () => { if (on()) requestAnimationFrame(() => void draw()); }, { signal });
  if (on()) { if (map.getZoom() < 12) map.setZoom(12); else void draw(); }
  return { destroy() { clearTimeout(tm); map.off('moveend', later); layer.remove(); document.querySelector('#main .pub-panel')?.remove(); } };
}

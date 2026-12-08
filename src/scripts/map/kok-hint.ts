// 동네 찾기 '중요한 것' 고르는 동안 지도가 바로 답한다(2026-12-02 사용자 "지도를 활용 안 하는 건 별로" → 시안 6A).
// 고른 것 가운데 지도에 바로 보일 수 있는 것(역까지 평지·역 가까이·생활 가게·천변·공원·아이)이 두드러진 동만 진한 이름표 + 그 사실,
// 나머지 동은 이름만. 첫 화면 지도(explore.ts)와 같은 자료(/geo/explore.json)·같은 이름표 모양. 점수·추천 말 없음.
// 출퇴근·넓게·고를 집·새 건물은 회사·예산이 있어야 해서 여기선 그리지 않는다(결과 목록에서).
import type * as Leaflet from 'leaflet';
import { esc, placeLabels, reduced } from './base.ts';
import { dv } from '../dv.ts';
import type { HomeT, Trait } from '../../lib/home-traits.ts';

type Dg = [number, number, string, string | null, string | null, string, string | null, HomeT | null];
const Z_DONG = 12;
const grName = (g: [string, number]) => (g[0].length > 7 ? (/(천|강)$/.test(g[0]) ? '천변' : '공원') : g[0]);
/** 중요한 것 → 그 동의 사실 한 토막(두드러지지 않으면 null) */
const TAG: Partial<Record<string, (t: Trait) => string | null>> = {
  f: (t) => (t.st?.[2] ? `${t.st[0]}역 ${t.st[1]}분, 오르막 없음` : null),
  t: (t) => (t.st && t.st[1] <= 10 ? `역 ${t.st[1]}분` : null),
  s: (t) => { const x = ([['빨래방', t.la], ['마트', t.ma], ['헬스장', t.gy]] as [string, number | undefined][]).filter((v) => v[1]).sort((a, b) => a[1]! - b[1]!)[0]; return x ? `${x[0]} ${x[1]}분` : null; },
  g: (t) => (t.gr ? `${grName(t.gr)} ${t.gr[1]}분` : null),
  k: (t) => (t.pe ? `소아과 ${t.pe}분` : t.ki ? `아이 ${Math.round(t.ki)}%` : null),
};
export const hintable = (keys: string[]) => keys.filter((k) => TAG[k]);

export function kokHint(L: typeof Leaflet, map: Leaflet.Map, signal: AbortSignal) {
  let keys: string[] = [], on = false, flew = false, seq = 0;
  let idx: Dg[] | null = null;
  const lbl = L.layerGroup().addTo(map);
  const draw = async () => {
    const my = ++seq;
    lbl.clearLayers();
    const fs = keys.map((k) => TAG[k]).filter((f): f is (t: Trait) => string | null => !!f);
    if (!on || !fs.length || map.getZoom() < Z_DONG) return;
    idx ??= await fetch(dv('/geo/explore.json')).then((r) => (r.ok ? r.json() : { dong: [] })).then((x: { dong: Dg[] }) => x.dong).catch(() => []);
    if (my !== seq) return;
    const v = map.getBounds().pad(0.1), size = map.getSize(), mid = size.divideBy(2);
    const list = idx!.filter((d) => v.contains([d[0], d[1]])).map((d) => {
      const tg = d[7] ? fs.map((f) => f(d[7]![0])) : [];
      const hit = tg.length === fs.length && tg.every(Boolean);
      return { d, line: hit ? [...new Set(tg as string[])].slice(0, 2).join(' · ') : null, k: (hit ? 0 : 1e6) + map.latLngToContainerPoint([d[0], d[1]]).distanceTo(mid) };
    }).sort((a, b) => a.k - b.k);
    const items: { el: HTMLElement; x: number; y: number; w: number; h: number }[] = [];
    for (const { d, line } of list) {
      if (!line) continue; // 이름만 되풀이(바탕 지도 동 이름과 겹침)는 두지 않기(2026-12-04, 설계도 3-11)
      const m = L.marker([d[0], d[1]], { keyboard: true, title: '', icon: L.divIcon({ className: 'mv-lbl-wrap ex-wrap', iconSize: [0, 0], html: `<span class="ex-lbl ${line ? '' : 'is-plain'}"><b>${esc(d[2])}</b>${line ? `<s>${esc(line)}</s>` : ''}</span>` }) });
      m.on('click', () => map.flyTo([d[0], d[1]], Math.max(map.getZoom() + 1, 14), { animate: !reduced() }));
      m.addTo(lbl);
      const wrap = m.getElement(); if (!wrap) continue;
      wrap.setAttribute('role', 'button'); wrap.setAttribute('aria-label', `${d[2]}${line ? `, ${line}` : ''}. 눌러서 가까이`);
      const el = wrap.querySelector<HTMLElement>('.ex-lbl')!;
      const p = map.latLngToContainerPoint([d[0], d[1]]); const w = el.offsetWidth, h = el.offsetHeight;
      if (p.x - w / 2 < 2 || p.x + w / 2 > size.x - 2 || p.y - h < 2 || p.y > size.y) { wrap.style.visibility = 'hidden'; continue; }
      items.push({ el: wrap, x: p.x, y: p.y - h / 2, w: w + 16, h: h + 16 });
    }
    placeLabels(items);
  };
  const onMove = () => void draw();
  map.on('moveend zoomend', onMove);
  const apply = (d: { keys: string[]; ask: boolean }) => {
    keys = d.keys; on = d.ask;
    // 처음 고른 순간 동 이름이 보이는 거리로(서울 가운데). 사용자가 이미 옮겼으면 그대로
    if (on && hintable(keys).length && map.getZoom() < Z_DONG && !flew) { flew = true; map.flyTo([37.553, 126.95], 12, { animate: !reduced(), duration: 0.8 }); return; }
    void draw();
  };
  document.addEventListener('kok:pri', (e) => apply((e as CustomEvent<{ keys: string[]; ask: boolean }>).detail), { signal });
  // 지도보다 먼저 보낸 값(주소에 pr=가 있어 바로 '회사' 단계로 연 경우, 2026-12-03 점검)
  const last = (window as unknown as { __kokPri?: { keys: string[]; ask: boolean } }).__kokPri;
  if (last) apply(last);
  signal.addEventListener('abort', () => { map.off('moveend zoomend', onMove); lbl.remove(); });
}

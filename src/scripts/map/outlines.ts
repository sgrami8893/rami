// 건물 외곽선·아파트 단지 경계(2026-12-01, 사용자 '일단 적용'). 자료: /geo/rent-o/{file}.json(src/lib/rent-outlines.ts)
// - 줌 16부터: 고른 건물(아파트는 단지)만 그린다(2026-12-03 사용자 '선택한 건물 아니면 경계 지울까', 덜 빽빽하게). 진한 선 + 흰 테.
// - 아파트: 단지(건물군) 경계를 파선으로. 알약은 단지 도형 안쪽 중심점(polylabel)으로 옮긴다(사용자 2026-11-30).
// - 필지 경계는 그리지 않는다. 출처 '행정안전부 도로명주소 건물 도형', 참고용(지도 귀퉁이·/about/).
import type * as Leaflet from 'leaflet';
import { dv } from '../dv.ts';
import { netFail } from '../ui/toast.ts';
type Ring = number[];
type Grp = { c: [number, number]; o: Ring[]; b: Ring[] };
type OF = { o: Record<string, Ring[]>; g: Record<string, Grp>; og: Record<string, string> };
type Bx = { id: string; file: string; dong: string; jibun: string; t: number; lat: number | null; lng: number | null };

export const Z_OUTLINE = 16;
const STYLE = { fill: '#F6B98A', line: '#3B7366' };

const dec = (r: Ring): [number, number][] => { const out: [number, number][] = []; let x = 0, y = 0; for (let i = 0; i + 1 < r.length; i += 2) { x += r[i]; y += r[i + 1]; out.push([y / 1e6, x / 1e6]); } return out; };

export function makeOutlines(L: typeof Leaflet, map: Leaflet.Map, src: string, onPick: (b: Bx) => void) {
  const cache = new Map<string, Promise<OF | null>>();
  const got = new Map<string, OF>();
  const load = (file: string) => {
    if (!cache.has(file)) cache.set(file, fetch(dv(`${src}${file}.json`)).then((r) => (r.ok ? (r.json() as Promise<OF | null>) : null)).catch(() => { netFail(); return null; }).then((x) => { if (x) got.set(file, x); return x; }));
    return cache.get(file)!;
  };
  // 자기 층(동 칸 위, 알약 아래). 확대 상세 화면(kk-detail)에서 동 칸·경계 층은 숨겨지지만 이 층은 보여야 한다
  if (!map.getPane('v2-bld')) map.createPane('v2-bld').style.zIndex = '430';
  const rend = L.canvas({ pane: 'v2-bld', padding: 0.3, tolerance: 3 });
  const group = L.layerGroup().addTo(map);
  let attr = false;
  const setAttr = (on: boolean) => {
    const c = (map as unknown as { attributionControl?: Leaflet.Control.Attribution }).attributionControl;
    if (!c || on === attr) return; attr = on;
    const t = '건물 모양: 행정안전부 도로명주소(참고용)';
    if (on) c.addAttribution(t); else c.removeAttribution(t);
  };

  return {
    /** 파일만 먼저 받기 시작(건물 파일과 동시에, 2026-12-03 확대 속도 점검: 건물 파일을 다 받은 뒤에야 받기 시작해 폰 첫 알약이 1.6초 더 늦었음) */
    warm(files: string[]) { for (const f of files) void load(f); },
    /** 화면의 시·군·구 파일을 받아 두고, 아파트 알약 자리를 단지 안쪽 중심으로 옮긴다 */
    async prepare(files: string[], list: Bx[]) {
      await Promise.all(files.map(load));
      for (const b of list) {
        if (b.t !== 2) continue;
        const f = got.get(b.file); const gid = f?.og[`${b.dong}|${b.jibun}`];
        const c = gid ? f!.g[gid]?.c : null;
        if (c) { b.lng = c[0]; b.lat = c[1]; }
      }
    },
    draw(list: Bx[], active: string | null) {
      group.clearLayers();
      const on = map.getZoom() >= Z_OUTLINE - 0.01;
      setAttr(on && list.length > 0);
      if (!on) return;
      const view = map.getBounds().pad(0.2);
      const seen = new Set<string>();
      const later: (() => void)[] = [];
      for (const b of list) {
        const f = got.get(b.file); if (!f) continue;
        const k = `${b.dong}|${b.jibun}`;
        const sel = b.id === active;
        if (!sel) continue; // 고른 건물(단지)만 그린다(2026-12-03 사용자: 덜 빽빽하게)
        const gid = b.t === 2 ? f.og[k] : undefined;
        if (gid) {
          if (seen.has(`${b.file}|${gid}`)) continue; seen.add(`${b.file}|${gid}`);
          const g = f.g[gid]; if (!g) continue;
          const rings = g.o.map(dec); if (!rings.length || !view.intersects(L.latLngBounds(rings.flat()))) continue;
          const paint = () => {
            if (sel) L.polygon(rings, { renderer: rend, interactive: false, color: '#fff', weight: 6, opacity: 0.95, fill: false }).addTo(group);
            const p = L.polygon(rings, { renderer: rend, color: STYLE.line, weight: sel ? 2.4 : 1.6, opacity: sel ? 0.95 : 0.55, dashArray: '7 5', lineJoin: 'round', fillColor: STYLE.line, fillOpacity: sel ? 0.08 : 0.035 });
            p.on('click', (e) => { L.DomEvent.stopPropagation(e); onPick(b); });
            p.addTo(group);
            for (const r of g.b) L.polygon(dec(r), { renderer: rend, interactive: false, color: STYLE.line, weight: 1, opacity: 0.45, fillColor: STYLE.fill, fillOpacity: sel ? 0.6 : 0.38 }).addTo(group);
          };
          if (sel) later.push(paint); else paint();
          continue;
        }
        const rs = f.o[k]; if (!rs) continue;
        const rings = rs.map(dec); if (!view.intersects(L.latLngBounds(rings.flat()))) continue;
        const paint = () => {
          if (sel) L.polygon(rings, { renderer: rend, interactive: false, color: '#fff', weight: 6, opacity: 0.95, fill: false, lineJoin: 'round' }).addTo(group);
          const p = L.polygon(rings, { renderer: rend, color: STYLE.line, weight: sel ? 2.4 : 1, opacity: sel ? 1 : 0.45, lineJoin: 'round', fillColor: STYLE.fill, fillOpacity: sel ? 0.75 : 0.38 });
          p.on('click', (e) => { L.DomEvent.stopPropagation(e); onPick(b); });
          p.addTo(group);
        };
        if (sel) later.push(paint); else paint();
      }
      for (const f of later) f(); // 고른 건물은 맨 위에
    },
    clear() { group.clearLayers(); setAttr(false); },
  };
}

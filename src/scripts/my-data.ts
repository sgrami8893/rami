// 담은 곳(/my/) 목록과 지도(map/my.ts)가 같이 쓰는 자료. 지도 코드(Leaflet)를 목록에 끌어오지 않게 따로 둔다.
import { dv } from './dv.ts';

export type MyDong = [number, number, string, string | null, string | null, string, string];
let idxP: Promise<Record<string, MyDong>> | null = null;
/** /geo/my.json(동 코드 → 자리·이름·한 줄·주소·시·군·구·경계 파일). 담은 곳 목록(my/index.astro)도 같이 쓴다 */
export const loadMyIndex = (): Promise<Record<string, MyDong>> => (idxP ??= fetch(dv('/geo/my.json')).then((r) => (r.ok ? (r.json() as Promise<Record<string, MyDong>>) : {})).catch(() => { idxP = null; return {}; }));
export const readCand = (): string[] => { try { const v = JSON.parse(localStorage.getItem('dnkk:kok:cand:v1') || '[]'); return Array.isArray(v) ? v.map(String).filter((c) => /^\d{8}$/.test(c)) : []; } catch { return []; } };

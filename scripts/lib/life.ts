// 동네 생활 자료(2026-12-01, 동네 콕보기 '생활' 칸 + 생활 지도) 공통 도구. 계산만 하고 네트워크는 쓰지 않는다(테스트 가능).
// - 좌표 → 법정동(우리 경계 src/data/geo/emd 의 c, 8자리) 찾기
// - 여러 모양의 정부 API 응답에서 항목 꺼내기, 필드 이름 후보로 값 고르기
// - 약국 운영시간을 한 줄 문자열로 줄이기
// - 행정동 단위 세대 자료를 법정동으로 나누기(행정동 넓이 중 각 법정동 비율로)
import { parsePage } from './parking-api.ts';

export type Ring = [number, number][]; // [lng, lat]
export type Geom = { type: 'Polygon'; coordinates: Ring[] } | { type: 'MultiPolygon'; coordinates: Ring[][] };
export interface EmdFeature { properties: { k: string; c: string }; geometry: Geom }
interface Poly { c: string; file: string; k: string; rings: Ring[][]; box: [number, number, number, number] }

const inRing = (x: number, y: number, r: Ring) => {
  let ins = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
};
/** 다각형 하나(바깥 고리 + 구멍들) 안인지 */
const inPolygon = (x: number, y: number, p: Ring[]) => inRing(x, y, p[0]) && !p.slice(1).some((h) => inRing(x, y, h));

/** 법정동 경계로 좌표 → 동 찾기. files = { 'seoul__mapo-gu': features } */
export class DongIndex {
  private polys: Poly[] = [];
  constructor(files: Record<string, EmdFeature[]>) {
    for (const [file, fs] of Object.entries(files)) for (const f of fs) {
      const rings = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
      let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
      for (const p of rings) for (const [x, y] of p[0]) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }
      this.polys.push({ c: f.properties.c, file, k: f.properties.k, rings, box: [a, b, c, d] });
    }
  }
  get size() { return this.polys.length; }
  /** 좌표가 들어가는 법정동. 경계 틈(바다·강 위 등)이면 null */
  find(lat: number, lng: number): { c: string; file: string; k: string } | null {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    for (const p of this.polys) {
      const [a, b, c, d] = p.box;
      if (lng < a || lng > c || lat < b || lat > d) continue;
      if (p.rings.some((r) => inPolygon(lng, lat, r))) return { c: p.c, file: p.file, k: p.k };
    }
    return null;
  }
  /** (파일, 동 이름) → 코드 */
  codeOf(file: string, name: string) { return this.polys.find((p) => p.file === file && p.k === name)?.c ?? null; }
  namesIn(file: string) { return this.polys.filter((p) => p.file === file).map((p) => p.k); }
}

/** 정부 API 응답에서 항목·총건수 꺼내기: data.go.kr 표준(response.body.items.item, XML 포함), odcloud(data[]), 그 밖의 모양(첫 배열) */
export function pickItems(text: string): { items: Record<string, unknown>[]; total: number } {
  const t = text.trim();
  if (t.startsWith('<')) { const p = parsePage(t); return { items: p.items, total: p.totalCount }; }
  const j = JSON.parse(t);
  const auth = j?.OpenAPI_ServiceResponse?.cmmMsgHeader;
  if (auth) throw new Error(`API 오류 ${auth.returnReasonCode ?? ''} ${auth.returnAuthMsg ?? auth.errMsg ?? ''}`.trim());
  if (Array.isArray(j?.data)) return { items: j.data, total: Number(j.totalCount ?? j.matchCount ?? j.data.length) };
  if (j?.response?.body || j?.body) { const p = parsePage(t); return { items: p.items, total: p.totalCount }; }
  // 모양을 모르는 응답: 객체 안에서 가장 먼저 나오는 '객체 배열'과 totalCount 비슷한 숫자
  let items: Record<string, unknown>[] | null = null, total = NaN;
  const walk = (o: unknown, depth = 0) => {
    if (!o || typeof o !== 'object' || depth > 6) return;
    for (const [k, v] of Object.entries(o)) {
      if (!items && Array.isArray(v) && v.length && typeof v[0] === 'object') items = v as Record<string, unknown>[];
      else if (/^(totalCount|totCnt|totalCnt)$/i.test(k)) total = Number(v);
      else if (v && typeof v === 'object' && !Array.isArray(v)) { // 결과 코드가 정상이 아니면 오류
        const code = (v as Record<string, unknown>).resultCode;
        if (code != null && !['0', '00', '000', '0000', 'INFO-000', 'NORMAL_SERVICE'].includes(String(code))) throw new Error(`API 오류 ${code} ${(v as Record<string, unknown>).resultMsg ?? ''}`.trim());
        walk(v, depth + 1);
      }
    }
  };
  walk(j);
  const out: Record<string, unknown>[] = items ?? [];
  return { items: out, total: Number.isFinite(total) ? total : out.length };
}

/** 필드 이름 후보 중 처음 있는 값(문자열로, 앞뒤 공백 제거) */
export const pick = (o: Record<string, unknown>, ...keys: string[]): string => {
  for (const k of keys) { const v = o[k]; if (v != null && String(v).trim() !== '') return String(v).trim(); }
  return '';
};
export const num = (s: string) => { const n = Number(String(s).replace(/,/g, '')); return Number.isFinite(n) ? n : NaN; };

/** 'HHMM' → 'HHMM'(검증), 2400·2500 같은 다음 날 표기는 그대로 둔다(자정 넘김) */
const hhmm = (v: string) => { const m = /^(\d{1,2}):?(\d{2})$/.exec(String(v).trim()); return m ? m[1].padStart(2, '0') + m[2] : ''; };
/** 약국 요일별 시간(1=월 … 7=일, 8=공휴일) → 'HHMM-HHMM|…' 8칸. 문 닫는 날은 빈칸 */
export function encodeWeekHours(o: Record<string, unknown>): string {
  const out: string[] = [];
  for (let d = 1; d <= 8; d++) {
    const s = hhmm(pick(o, `dutyTime${d}s`)), c = hhmm(pick(o, `dutyTime${d}c`));
    out.push(s && c ? `${s}-${c}` : '');
  }
  return out.join('|').replace(/\|+$/, '');
}

/** 행정동 이름 맞추기: '망원제1동' = '망원1동', 가운뎃점·공백 무시 */
export const normH = (s: string) => s.replace(/\s+/g, '').replace(/·/g, '.').replace(/제(\d)/g, '$1');

/**
 * 행정동 세대 자료 → 법정동. hdong = { '망원1동': [['망원동', 97], …] } (행정동 넓이 중 각 법정동 비율 %).
 * 표에 없는 행정동은 같은 이름의 법정동으로 본다(표가 이름이 같은 것은 뺐다). 비율대로 세대 수를 나눠 더한다.
 * 반환: 법정동 이름 → [전체 세대, 1인 세대] (어림값, 소수)
 */
export function allocateHh(rows: { name: string; total: number; one: number }[], hdong: Record<string, [string, number][]>, dongNames: string[]) {
  const table = new Map(Object.entries(hdong).map(([h, v]) => [normH(h), v]));
  const names = new Set(dongNames);
  const out = new Map<string, [number, number]>();
  const miss: string[] = [];
  for (const r of rows) {
    let parts = table.get(normH(r.name));
    if (!parts) parts = names.has(r.name) ? [[r.name, 100]] : names.has(normH(r.name)) ? [[normH(r.name), 100]] : undefined;
    if (!parts) { miss.push(r.name); continue; }
    const sum = parts.reduce((s, [, p]) => s + p, 0) || 1;
    for (const [d, p] of parts) {
      const cur = out.get(d) ?? [0, 0];
      cur[0] += (r.total * p) / sum; cur[1] += (r.one * p) / sum;
      out.set(d, cur);
    }
  }
  return { out, miss };
}

export const median = (xs: number[]) => {
  const a = xs.filter(Number.isFinite).sort((x, y) => x - y);
  if (!a.length) return null;
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};

/** 수도권 주소인지(약국·화장실 주소 앞머리) */
export const SIDO_OF = (addr: string): 'seoul' | 'gyeonggi' | 'incheon' | null =>
  /^\s*서울/.test(addr) ? 'seoul' : /^\s*경기/.test(addr) ? 'gyeonggi' : /^\s*인천/.test(addr) ? 'incheon' : null;

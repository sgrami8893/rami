// 건물 외곽선·아파트 단지 경계(2026-12-01). 원본 src/data/rent-outlines/{sido}.json(scripts/geo/build-outlines.py)을
// 빌드 때 시·군·구별 정적 JSON(/geo/rent-o/{sido}__{slug}.json)으로 나눈다. 줌 16부터 지도에 그린다(src/scripts/map/rent.ts).
// 출처: 행정안전부 도로명주소 건물 도형(juso.go.kr). 우리 거래 건물만 단순화해 쓰고 원본 속성은 옮기지 않는다(층 없음).
// 필지(연속지적도)는 쓰지 않는다: 편집도라 경계가 어긋날 수 있다(사용자 판단 2026-11-30).
type Ring = number[]; // [경도0, 위도0, d경도, d위도, …] 1e-6도 정수
type Grp = { c: [number, number]; o: Ring[]; b: Ring[] };
type OutlineFile = { v: 1; sido: string; generatedAt: string; o: Record<string, Ring[]>; g: Record<string, Grp>; og: Record<string, string> };
const raw = Object.values(import.meta.glob<OutlineFile>('../data/rent-outlines/*.json', { eager: true, import: 'default' }));

const bySgg = new Map<string, { o: Record<string, Ring[]>; g: Record<string, Grp>; og: Record<string, string> }>();
for (const f of raw) {
  const get = (slug: string) => { const k = `${f.sido}__${slug}`; let x = bySgg.get(k); if (!x) bySgg.set(k, (x = { o: {}, g: {}, og: {} })); return x; };
  for (const [key, rings] of Object.entries(f.o)) { const [slug, dong, jibun] = key.split('|'); get(slug).o[`${dong}|${jibun}`] = rings; }
  for (const [key, gid] of Object.entries(f.og)) {
    const [slug, dong, jibun] = key.split('|'); const x = get(slug);
    x.og[`${dong}|${jibun}`] = gid; x.g[gid] ??= f.g[gid];
  }
}
export const HAS_OUTLINES = bySgg.size > 0;
export const OUTLINE_BASE = raw.map((f) => f.generatedAt).sort()[0]?.slice(0, 7) ?? '';
export const outlineFiles = () => [...bySgg.keys()];
export const outlineCollection = (file: string) => bySgg.get(file) ?? null;

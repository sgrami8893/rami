// 일반구가 있는 시(수원·성남·고양·용인·안양·안산·부천·화성)의 동 → 구 이름(2026-12-01 사용자 '구랑 동 안 나오는 동네 점검').
// 동네콕콕은 이런 시를 시 하나로 묶어 페이지를 만들어서, 동 화면 제목이 '수원시 매탄동'처럼 구 없이 나왔다.
// 경계 자료(src/data/geo/emd)의 법정동코드 앞 5자리 = 시·군·구 코드 → 전월세 지역코드 표(LAWD)의 구 이름으로 찾는다.
// 한 법정동이 두 구에 걸치면(화성 능동: 병점구·동탄구) 둘 다 '·'로 잇는다.
import fs from 'node:fs';
import path from 'node:path';
import { LAWD } from '../../scripts/lib/rent-lawd.ts';

const guByCode = new Map(LAWD.filter((l) => l.gu).map((l) => [l.code, l.gu!]));
let table: Map<string, string> | null = null;
function load() {
  if (table) return table;
  table = new Map();
  const dir = path.join(process.cwd(), 'src', 'data', 'geo', 'emd');
  if (!fs.existsSync(dir)) return table;
  const many = new Map<string, Set<string>>();
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.json')) continue;
    const file = f.slice(0, -5);
    const fc = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as { features: { properties: { k: string; c: string } }[] };
    for (const { properties: { k, c } } of fc.features) {
      const gu = guByCode.get(String(c).slice(0, 5));
      if (!gu) continue;
      const key = `${file}|${k}`;
      many.set(key, (many.get(key) ?? new Set()).add(gu));
    }
  }
  for (const [k, s] of many) table.set(k, [...s].join('·'));
  return table;
}

/** 그 동의 일반구 이름(없으면 null). 예: guOf('gyeonggi', 'suwon-si', '매탄동') → '영통구' */
export const guOf = (sido: string, sigungu: string, dong: string | null | undefined) => (dong ? load().get(`${sido}__${sigungu}|${dong}`) ?? null : null);
/** 화면에 쓰는 동 위치 이름: '수원시 영통구 매탄동', 구 없는 곳은 '마포구 망원동' 그대로 */
export const dongPlace = (sido: string, sigungu: string, sigunguName: string, dong: string) => {
  const gu = guOf(sido, sigungu, dong);
  return gu ? `${sigunguName} ${gu} ${dong}` : `${sigunguName} ${dong}`;
};
/** 시·군·구 이름에 구를 붙인 것: '수원시 영통구'(구 없는 곳은 시·군·구 이름 그대로) */
export const sggWithGu = (sido: string, sigungu: string, sigunguName: string, dong: string | null | undefined) => {
  const gu = guOf(sido, sigungu, dong);
  return gu ? `${sigunguName} ${gu}` : sigunguName;
};

// 건물 정보(건축물대장) 받을 지번 목록과 저장 파일 — API(fetch-bld.ts)와 통째 파일(build-bld-file.ts)이 함께 쓴다(2026-12-07).
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync, readdirSync } from 'node:fs';
import type { Reg } from './bld-sum.ts';

export const SIDO_FILES = ['seoul', 'gyeonggi', 'incheon'] as const;
export type Sido = (typeof SIDO_FILES)[number];
export type RegFile = { v: 1; sido: Sido; updated: string; source?: string; r: Record<string, Reg>; miss: Record<string, string> };
export const OUT = 'src/data/bld-reg', REPORT = 'src/data/bld-reg.report.json';

export const parseJibun = (j: string) => {
  const m = j.match(/^(산)?(\d+)(?:-(\d+))?$/);
  return m ? { plat: m[1] ? '1' : '0', bun: m[2].padStart(4, '0'), ji: (m[3] ?? '0').padStart(4, '0') } : null;
};
export type Parcel = NonNullable<ReturnType<typeof parseJibun>>;
export type Target = { sido: Sido; key: string; code10: string; p: Parcel; w: number };

/** 지번 → 법정동코드: 경계 자료(src/data/geo/emd/{sido}__{sgg}.json)의 동 이름 k → 코드 c(동 8자리, 리 10자리) */
export async function loadEmdCodes() {
  const emdCode = new Map<string, string>();
  for (const f of readdirSync('src/data/geo/emd')) {
    const g = JSON.parse(await readFile(`src/data/geo/emd/${f}`, 'utf8')) as { features: { properties: { k: string; c: string } }[] };
    const file = f.replace(/\.json$/, '');
    for (const ft of g.features) emdCode.set(`${file}|${ft.properties.k}`, ft.properties.c.padEnd(10, '0'));
  }
  return emdCode;
}

/** 대상 지번 모으기(전월세 + 매매 건물). 키 'sido|sgg|동|지번' → Target(w = 거래 수) */
export async function loadTargets(emdCode: Map<string, string>) {
  const want = new Map<string, Target>();
  let noCode = 0;
  const histLen = (h: unknown) => (Array.isArray(h) ? (h as unknown[][]).reduce((s, a) => s + Math.floor((a.length - 1) / 3), 0) : 0);
  for (const dir of ['src/data/rent-buildings', 'src/data/sale-buildings']) {
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
      const d = JSON.parse(await readFile(`${dir}/${f}`, 'utf8')) as { sido: Sido; b: unknown[][] };
      if (!SIDO_FILES.includes(d.sido)) continue;
      for (const b of d.b) {
        const [sgg, dong, jibun] = b as [string, string, string];
        const key = `${sgg}|${dong}|${jibun}`;
        const w = histLen(dir.includes('rent') ? b[8] : b[4]);
        const prev = want.get(`${d.sido}|${key}`);
        if (prev) { prev.w += w; continue; }
        const code10 = emdCode.get(`${d.sido}__${sgg}|${dong}`), p = parseJibun(jibun);
        if (!code10 || !p) { noCode++; continue; }
        want.set(`${d.sido}|${key}`, { sido: d.sido, key, code10, p, w });
      }
    }
  }
  return { want, noCode };
}

export async function loadRegFiles() {
  await mkdir(OUT, { recursive: true });
  const files = new Map<Sido, RegFile>();
  for (const s of SIDO_FILES) {
    const f = `${OUT}/${s}.json`;
    files.set(s, existsSync(f) ? JSON.parse(await readFile(f, 'utf8')) : { v: 1, sido: s, updated: '', r: {}, miss: {} });
  }
  return files;
}

export async function saveRegFiles(files: Map<Sido, RegFile>, want: Map<string, Target>, today: string, lastRun: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  for (const [s, F] of files) { F.updated = today; await writeFile(`${OUT}/${s}.json`, JSON.stringify(F)); }
  const done = [...want.values()].filter((x) => files.get(x.sido)!.r[x.key]).length;
  const prev = existsSync(REPORT) ? JSON.parse(await readFile(REPORT, 'utf8')) : {};
  await writeFile(REPORT, JSON.stringify({ ...prev, updated: new Date().toISOString(), targets: want.size, have: done, coverage: +(done / Math.max(1, want.size)).toFixed(4), lastRun, ...extra }, null, 1));
}

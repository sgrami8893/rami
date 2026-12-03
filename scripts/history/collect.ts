// 날짜별 자료 기록(2026-12-03 사용자 "모을 수 있는 자료는 모으면 좋지"). scripts/data-history.ts가 Vite로 불러 쓴다
// (사이트 코드가 쓰는 import.meta.glob·JSON 가져오기를 그대로 쓰려고). 화면과 같은 계산으로 동·건물마다 요약값만 뽑는다.
// 원자료(거래 한 건·가게 이름·전화)는 넣지 않는다 — 개수·가운데 값·분만. 건물 단위 전세사기 자료는 다루지 않는다.
import { KOK_PAGES, cmpRow } from '../../src/lib/kok.ts';
import { stats } from '../../src/lib/rent.ts';
import { dongCode } from '../../src/lib/move.ts';
import { dayRows } from '../../src/lib/dong-day.ts';
import { HUBS, hubRows } from '../../src/lib/commute-hubs.ts';
import { lastOf } from '../../src/lib/lasttrain.ts';
import { walkView } from '../../src/lib/tour.ts';
import { shopsNear, shopsCover } from '../../src/lib/shops.ts';
import { buildingRows, buildingFiles } from '../../src/lib/rent-buildings.ts';
import { fileOf } from '../../src/lib/rent-geo.ts';
import { monthIndex } from '../lib/rent-buildings.ts';
import { lifeOf, pharmacies, clinics } from '../../src/lib/life.ts';
import parking from '../../src/data/parking.json';
import lasttrain from '../../src/data/lasttrain.json';
import crowd from '../../src/data/crowd.json';

const TYPES = ['villa', 'officetel', 'apt', 'house'] as const;
type Row = (string | number | null)[];
export type Section = { cols: string[]; at?: string | null; note: string; rows: Row[] } | { at?: string | null; note: string; data: unknown };

/** 동·시군구 전월세: 종류마다 [거래, 전세 가운데, 전세 건수, 월세 보증금 가운데, 월세 가운데, 월세 건수, 재계약 전세 %, 재계약 월세 %] */
function rent(): Section {
  const cols = ['곳', ...TYPES.flatMap((t) => [`${t}.n`, `${t}.전세`, `${t}.전세n`, `${t}.보증금`, `${t}.월세`, `${t}.월세n`, `${t}.재계약전세%`, `${t}.재계약월세%`])];
  const rows = stats.areas.map((a) => [`${a.sido}|${a.sigungu}|${a.dong ?? ''}`, ...TYPES.flatMap((t) => {
    const x = a.byType[t]; const r = x?.renew;
    return x ? [x.n, x.jeonse?.median ?? null, x.jeonse?.n ?? 0, x.wolse?.deposit?.median ?? null, x.wolse?.monthly?.median ?? null, x.wolse?.n ?? 0, r?.jeonse?.median ?? null, r?.wolse?.median ?? null] : [0, null, 0, null, null, 0, null, null];
  })]);
  return { cols, at: `${stats.from}~${stats.to}`, note: '국토부 전월세 실거래 최근 12개월 가운데 값(만 원). 재계약 %는 갱신 계약의 종전 대비 가운데 값', rows };
}

/** 동마다 '여기 살면 하루' 숫자(동 화면 카드와 같은 계산) */
function day(): Section {
  const cols = ['곳', '법정동', '출근(가까운 큰 직장 두 곳: [이름, 분])', '집에서 걸어서({종류: [N분 안, 집 %]})', '동 가운데서 걸어서({종류: 분})', '밤병원', '밤약국', '일요일병원', '막차역', '막차(자정 기준 분)', '천·공원 분', '한달종류', '한달보증금', '한달월세', '한달n', '20~30대%', '아이%', '인구'];
  const rows: Row[] = [];
  for (const a of KOK_PAGES) {
    const code = dongCode(a.sido as any, a.sigungu, a.dong!);
    const center = (cmpRow(code)?.[9] ?? null) as [number, number] | null;
    const tour = walkView(code, center);
    const first = (k: string) => tour.list.find((r) => r.k === k);
    const homes = (buildingRows(fileOf(a.sido, a.sigungu))?.rows ?? []).filter((r) => r[1] === a.dong && r[6] && r[7]).map((r) => [r[6], r[7]] as [number, number]);
    const cover = shopsCover(homes);
    const last = lastOf(center);
    const d = dayRows({ a, code, center, cover, last, water: first('water'), park: first('park') });
    const hubs = code ? HUBS.map((h) => ({ h, r: hubRows(h).find((x) => x.code === code) })).filter((x) => x.r).sort((x, y) => x.r!.min - y.r!.min).slice(0, 2).map((x) => [x.h.name, x.r!.min]) : [];
    const sun = d.rows.find((r) => r.k === 'sick')?.s.match(/일요일 여는 병원 (\d+)곳/)?.[1];
    const life = lifeOf(code);
    rows.push([`${a.sido}|${a.sigungu}|${a.dong}`, code, hubs,
      Object.fromEntries(cover.map((c) => [c.k, [c.t, c.share]])),
      Object.fromEntries(shopsNear(center).filter((x) => x.min != null).map((x) => [x.k, x.min])),
      d.lateClinic, d.latePharm, sun ? Number(sun) : 0,
      last ? `${last.st} ${last.line}` : null, last?.wk ?? null, d.walk?.min ?? null,
      d.wol?.nm ?? null, d.wol?.dep ?? null, d.wol?.mon ?? null, d.wol?.n ?? null,
      life?.young ?? null, life?.kids ?? null, life?.pop ?? null]);
  }
  return { cols, note: "동 화면 '여기 살면 하루' 카드와 같은 계산. 출근은 대중교통 어림 분(45분 안만), 밤병원·밤약국·일요일병원은 동 가운데 1km 안 곳 수", rows };
}

/** 건물마다 최근 12개월 [거래, 전세 가운데, 월세 가운데](3년 창 밖으로 밀려난 거래도 요약은 남게) */
function bld(): Section {
  const rows: Row[] = [];
  for (const f of buildingFiles()) {
    const g = buildingRows(f)!;
    const sgg = f.split('__');
    const last12 = monthIndex(g.from, g.to) - 11; // 최근 12개월이 시작하는 달 번호
    for (const r of g.rows as any[]) {
      const areas = r[8] as number[][];
      const je: number[] = [], wo: number[] = []; let n = 0, nAll = 0;
      for (const ar of areas) for (let i = 1; i + 2 < ar.length; i += 3) {
        const m = ar[i], dep = ar[i + 1], mon = ar[i + 2]; if (m == null) continue;
        nAll++;
        if (m < last12) continue;
        n++; if (mon === 0) je.push(dep); else wo.push(mon);
      }
      if (!nAll) continue;
      rows.push([`${sgg[0]}|${sgg[1]}|${r[1]}|${r[2]}`, r[4], nAll, n, med(je), med(wo)]);
    }
  }
  return { cols: ['곳(시도|시군구|동|지번)', '종류', '3년거래', '12개월거래', '12개월전세', '12개월월세'], at: `${stats.from}~${stats.to}`, note: '전월세 실거래 건물별 요약(만 원). 층·계약일·개인 정보 없음. 종류 0 빌라 1 오피스텔 2 아파트 3 원룸·다가구', rows };
}
const med = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); const h = s.length >> 1; return s.length % 2 ? s[h] : Math.round((s[h - 1] + s[h]) / 2); };

/** 법정동마다 약국·밤병원 곳 수(원천에 법정동 코드가 있는 것만) */
function care(): Section {
  const m = new Map<string, number[]>();
  const add = (code: string, i: number) => { const v = m.get(code) ?? [0, 0, 0]; v[i]++; m.set(code, v); };
  for (const p of pharmacies()) { add(p[4], 0); if (String(p[7]).split('|').slice(0, 5).some((d) => d && Number(d.split('-')[1]) >= 2200)) add(p[4], 1); }
  for (const c of clinics()) add(c[4], 2);
  return { cols: ['법정동', '약국', '밤10시넘어약국', '밤·휴일병원'], note: '국립중앙의료원 약국·병의원. 곳 수만', rows: [...m].sort().map(([k, v]) => [k, ...v]) };
}

/** 시군구·동마다 공영주차장 곳 수·면 수 */
function park(): Section {
  const m = new Map<string, number[]>();
  for (const p of parking as any[]) { const k = `${p.sido}|${p.sigungu}|${p.dong ?? ''}`; const v = m.get(k) ?? [0, 0]; v[0]++; v[1] += p.spaces ?? 0; m.set(k, v); }
  return { cols: ['곳', '주차장', '면'], note: '전국주차장정보표준데이터(공영)', rows: [...m].sort().map(([k, v]) => [k, ...v]) };
}

export function collect(): Record<string, Section> {
  return {
    rent: rent(), day: day(), bld: bld(), care: care(), park: park(),
    lasttrain: { at: (lasttrain as any).at, note: '역·방향별 평일·주말 막차(철도산업정보센터)', data: (lasttrain as any).d },
    crowd: { at: (crowd as any).at, note: '서울교통공사 출근길 혼잡도(정원 대비 %)', data: { slots: (crowd as any).slots, d: (crowd as any).d } },
  };
}

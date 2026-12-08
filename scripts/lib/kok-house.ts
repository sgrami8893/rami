import { lastMonths, type Deal } from './rent.ts';
import { regionOfDeal } from './rent-lawd.ts';
import { HistAcc, KOK, HOUSE_V } from './kok-hist.ts';

/** 원룸·다가구(건물 이력이 없음)는 수집 때 동별로 미리 센다 → src/data/rent-house-hist.json. 키 '시도|시군구|동' */
export function houseHist(all: Deal[], { now = new Date() } = {}) {
  const { from, to, deals } = lastMonths(all.filter((d) => d.type === 'house'), KOK.MONTHS, now);
  const acc = new Map<string, HistAcc>();
  for (const d of deals) {
    const r = regionOfDeal(d.code, d.dong);
    if (!r) continue;
    const k = `${r.sido}|${r.sigungu}|${d.dong}`;
    let a = acc.get(k); if (!a) { a = new HistAcc(); acc.set(k, a); }
    a.add(d.deposit, d.monthly);
  }
  return { v: HOUSE_V, from, to, d: Object.fromEntries([...acc].map(([k, a]) => [k, a.out()])) };
}

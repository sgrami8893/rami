// 동네 카드 그림 한 장에 담을 숫자(2026-12-07 사용자 '좋아 12', '매매전세도'). 동 화면이 빌드 때 만들어 '카드' 버튼에 싣고, 그림은 브라우저가 그린다(share-card.ts).
// 사실 숫자만: 재계약 오른 폭(같은 집 앞뒤 금액) · 가장 많이 거래된 집 종류의 월세·전세·매매 가운데 값 · 최근 8일 새 계약 · 가까운 역 막차. 판정 말 없음.
import type { RentArea } from '../../scripts/lib/rent.ts';
import { renewTop, signPct } from './renew-top.ts';
import { dongSale } from './sale.ts';
import { newDealsOf } from './rent-new.ts';
import { clock } from './clock.ts';
import { eok, wol } from './money.ts';

const TYPES = [['villa', '빌라', 0], ['officetel', '오피스텔', 1], ['apt', '아파트', 2], ['house', '원룸·다가구', -1]] as const;
type Last = { st: string; line: string; term: string; wk: number } | null;
export function dongCard(a: RentArea, place: string, last: Last, periodTo: string) {
  const dong = a.dong!;
  const nf = (v: number) => v.toLocaleString('ko-KR');
  const rt = renewTop(a);
  const main = TYPES.map(([t, nm, si]) => ({ t, nm, si, x: a.byType[t] })).filter((r) => r.x && r.x.n > 0).sort((p, q) => q.x!.n - p.x!.n)[0];
  const rows: { k: string; v: string; s?: string }[] = [];
  if (main) {
    const x = main.x!;
    if (x.wolse?.monthly?.median != null && x.wolse.deposit?.median != null) rows.push({ k: '월세', v: wol(x.wolse.deposit.median, x.wolse.monthly.median), s: `${main.nm} 가운데 값 · ${nf(x.wolse.n)}건` });
    if (x.jeonse?.median != null) rows.push({ k: '전세', v: eok(x.jeonse.median), s: `${main.nm} 가운데 값 · ${nf(x.jeonse.n)}건` });
    const s = main.si >= 0 ? dongSale(a.sido, a.sigungu, dong)?.[main.si as 0 | 1 | 2] : null;
    if (s?.med != null) rows.push({ k: '매매', v: eok(s.med), s: `${main.nm} 가운데 값 · ${nf(s.n)}건` });
  }
  const nw = newDealsOf(a.sido, a.sigungu, dong).length;
  if (nw) rows.push({ k: '새 계약', v: `${nf(nw)}건`, s: '최근 8일 새로 올라온 전월세' });
  if (last) rows.push({ k: '막차', v: clock(last.wk), s: `${last.st}역 ${last.line} ${last.term}행 · 평일` });
  const hero = rt ? { k: '재계약하면 보통', v: signPct(rt.d.median), s: `${rt.nm} ${rt.k} · 최근 12개월 ${nf(rt.d.n)}건 · 같은 집 앞뒤 금액` } : null;
  if (!hero && rows.length < 2) return null;
  return { dong, place, hero, rows, basis: `최근 12개월(${periodTo.replace('-', '.')}까지) 국토교통부 실거래가 공개자료로 셌어요. 가운데 값은 금액순 한가운데 계약이에요.` };
}

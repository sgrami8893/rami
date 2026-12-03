// 생활 가게 공통(2026-12-01 사용자 '젊은 1인·신혼부부 세입자 위주'). 네트워크 없음(테스트 scripts/test/shops.test.ts).
export type ShopKind = 'conv' | 'daiso' | 'mart' | 'laundry' | 'gym' | 'cafe' | 'kids' | 'vet' | 'lib' | 'bike' | 'knight';
/** 상가정보 업종 소분류 코드 → 종류(2023 업종 분류) */
export const SHOP_KIND: Record<string, ShopKind> = { G20405: 'conv', S20902: 'laundry', R10307: 'gym', I21201: 'cafe' };
/** 마트: 종합 소매 중 대형마트·체인 슈퍼 + 이름에 '마트'·'식자재'가 든 동네 마트(띄어쓰기 없앤 이름에 맞춤).
 *  2026-12-03 사용자 '데이터 부족한 것들은 보완할 방법': 체인만 넣으니 동네 마트가 많은 곳도 '마트 멀다'가 됨 → 넓힘.
 *  편의점(이마트24·○○마트24)·전자제품(하이마트)·'스마트'·아이스크림·과자·무인 할인점은 뺀다 */
export const MART = /^(?!.*(이마트24|마트24|하이마트|스마트|아이스크림|과자|무인)).*(마트|홈플러스|롯데슈퍼|더프레시|노브랜드|킴스클럽|코스트코|트레이더스|하나로클럽|식자재)/i;
/** 화면 순서·이름 */
// 다이소는 뺀다(2026-12-02 확인: 상가정보에 다이소 이름 가게가 수도권 136곳뿐, 마포는 0 → '15분 안에 없어요'가 틀린 말이 됨)
// 동물병원(2026-12-03 반려 세입자): 상가정보 업종 이름에 '수의'·'동물병원'이 든 소분류
// 따릉이(2026-12-03): 서울 열린데이터광장 대여소 정보(서울만). 서울 밖은 자료가 없으니 '없어요'라고 하지 않고 줄을 뺀다(ONLY_NEAR)
// 따릉이(bike)는 서울만이라 동 화면 본문 목록에서 뺌(2026-12-03 통일성 규칙) → '서울 더 보기'(bikeNear)
export const SHOP_ORDER: ShopKind[] = ['conv', 'mart', 'laundry', 'gym', 'cafe', 'kids', 'vet', 'lib'];
/** 가까이 있을 때만 보여 주는 종류(자료가 일부 지역뿐) */
export const ONLY_NEAR = new Set<ShopKind>(['bike']);
/** 동물병원 업종: 상가정보 소분류 이름으로 찾는다(코드를 외워 두지 않아 분류가 바뀌어도 따라감) */
export const VET_NAME = /수의|동물\s*병원/;
export const SHOP_NAME: Record<ShopKind, string> = { conv: '편의점', daiso: '다이소', mart: '마트', laundry: '코인빨래방', gym: '헬스장', cafe: '카페', kids: '소아과', vet: '동물병원', lib: '도서관', bike: '따릉이', knight: '밤·휴일 아이 진료' };
/** 콕 라인 아이콘(24, 선 2) */
export const SHOP_IC: Record<ShopKind, string> = {
  conv: '<path d="M4 9h16v11H4z"/><path d="M3 9l2-5h14l2 5"/><path d="M9 20v-5h6v5"/>',
  daiso: '<path d="M6 8h12l-1 12H7Z"/><path d="M9 8a3 3 0 0 1 6 0"/>',
  mart: '<path d="M3 4h2l2.4 11h11L21 8H6.2"/><circle cx="9" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/>',
  laundry: '<rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="13" r="4"/><path d="M8 6.5h.01M11 6.5h2"/>',
  gym: '<path d="M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12"/>',
  cafe: '<path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5Z"/><path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16"/><path d="M9 3v3M12 3v3"/>',
  kids: '<path d="M9.5 4h5v5.5H20v5h-5.5V20h-5v-5.5H4v-5h5.5Z"/>',
  vet: '<circle cx="6" cy="10" r="1.8"/><circle cx="10" cy="6" r="1.8"/><circle cx="14" cy="6" r="1.8"/><circle cx="18" cy="10" r="1.8"/><path d="M12 11c-3 0-5.5 3.5-5.5 6 0 1.7 1.3 2.5 2.7 2.5 1.2 0 1.8-.6 2.8-.6s1.6.6 2.8.6c1.4 0 2.7-.8 2.7-2.5 0-2.5-2.5-6-5.5-6Z"/>',
  lib: '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5Z"/><path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H13v16h5.5a1.5 1.5 0 0 0 1.5-1.5Z"/>',
  knight: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/>',
  bike: '<circle cx="6" cy="16" r="3.5"/><circle cx="18" cy="16" r="3.5"/><path d="M6 16l4-7h5l3 7M10 9 8.5 6H7M15 9l-1.5-3H16"/>',
};
/** 5번째 칸: 도서관은 평일 문 닫는 시각 'HH:MM'(문체부 전국도서관표준데이터), 밤·휴일 아이 진료(knight)는 진료 시간 글 그대로(서울형 소아의료체계, 2026-12-03) */
export type ShopRow = [ShopKind, string, number, number] | [ShopKind, string, number, number, string];
/** 'HH:MM' → '밤 10시'·'저녁 6시'·'오후 5시 30분' */
export function closeLabel(t: string | undefined): string | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(t ?? ''); if (!m) return null;
  const h = Number(m[1]), mi = Number(m[2]); if (!h || h > 24) return null;
  if (h === 24 || (h === 23 && mi >= 59)) return '자정';
  const w = h >= 21 ? '밤' : h >= 18 ? '저녁' : '오후', hh = h > 12 ? h - 12 : h;
  return `${w} ${hh}시${mi ? ` ${mi}분` : ''}`;
}
/** 보여 줄 가게 이름(2026-12-02 점검 '롯데쇼핑롯데슈퍼창천점주'처럼 등록 이름 그대로라 읽기 어려움): 회사 이름·'(주)' 빼고 브랜드와 지점 사이 띄우기. 카카오맵 찾기에도 이 이름을 쓴다 */
const BRANDS = ['GS더프레시', '이마트에브리데이', '이마트24', '이마트', '롯데슈퍼', '롯데마트', '홈플러스익스프레스', '홈플러스', '노브랜드', '농협하나로마트', '하나로마트', '킴스클럽', 'GS25', 'CU', '세븐일레븐', '미니스톱', '워시엔조이', '크린토피아', '이지워시'];
export function shopName(raw: string) {
  let n = raw.trim().replace(/^롯데쇼핑\s*/, '').replace(/주식회사|\(주\)|㈜/g, '').replace(/점주(\s.*)?$/, '점').replace(/주\s+(?=\S+점$)/, ' ')
    .replace(/^지에스25/, 'GS25').replace(/^지에스더프레시/, 'GS더프레시').replace(/^씨유/, 'CU');
  const b = BRANDS.find((x) => n.startsWith(x) && n.length > x.length && n[x.length] !== ' ' && !/^\d/.test(n.slice(x.length)));
  if (b) n = `${b} ${n.slice(b.length)}`;
  return n.replace(/\s+/g, ' ').trim();
}

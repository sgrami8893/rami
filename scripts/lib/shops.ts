// 생활 가게 공통(2026-12-01 사용자 '젊은 1인·신혼부부 세입자 위주'). 네트워크 없음(테스트 scripts/test/shops.test.ts).
export type ShopKind = 'conv' | 'daiso' | 'mart' | 'laundry' | 'gym' | 'cafe' | 'kids';
/** 상가정보 업종 소분류 코드 → 종류(2023 업종 분류) */
export const SHOP_KIND: Record<string, ShopKind> = { G20405: 'conv', S20902: 'laundry', R10307: 'gym', I21201: 'cafe' };
/** 마트: 종합 소매 중 대형마트·체인 슈퍼 이름(띄어쓰기 없앤 이름에 맞춤). 동네 작은 슈퍼는 넣지 않는다 */
export const MART = /^(이마트(?!24)|홈플러스|롯데(마트|슈퍼)|롯데쇼핑.*롯데(마트|슈퍼)|(GS|지에스)더프레시|노브랜드|(농협)?하나로(마트|클럽)|킴스클럽|코스트코|트레이더스|메가마트)/i;
/** 화면 순서·이름 */
// 다이소는 뺀다(2026-12-02 확인: 상가정보에 다이소 이름 가게가 수도권 136곳뿐, 마포는 0 → '15분 안에 없어요'가 틀린 말이 됨)
export const SHOP_ORDER: ShopKind[] = ['conv', 'mart', 'laundry', 'gym', 'cafe', 'kids'];
export const SHOP_NAME: Record<ShopKind, string> = { conv: '편의점', daiso: '다이소', mart: '마트', laundry: '코인빨래방', gym: '헬스장', cafe: '카페', kids: '소아과' };
/** 콕 라인 아이콘(24, 선 2) */
export const SHOP_IC: Record<ShopKind, string> = {
  conv: '<path d="M4 9h16v11H4z"/><path d="M3 9l2-5h14l2 5"/><path d="M9 20v-5h6v5"/>',
  daiso: '<path d="M6 8h12l-1 12H7Z"/><path d="M9 8a3 3 0 0 1 6 0"/>',
  mart: '<path d="M3 4h2l2.4 11h11L21 8H6.2"/><circle cx="9" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/>',
  laundry: '<rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="13" r="4"/><path d="M8 6.5h.01M11 6.5h2"/>',
  gym: '<path d="M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12"/>',
  cafe: '<path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5Z"/><path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16"/><path d="M9 3v3M12 3v3"/>',
  kids: '<path d="M9.5 4h5v5.5H20v5h-5.5V20h-5v-5.5H4v-5h5.5Z"/>',
};
export type ShopRow = [ShopKind, string, number, number];

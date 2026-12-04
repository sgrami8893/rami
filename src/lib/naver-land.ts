// 네이버 부동산으로 넘기는 지도 주소(건물 화면·담은 집 비교, home-near.ts outLinks)
/** 폰 브라우저인지(네이버 부동산이 기기마다 다른 주소를 받으므로 UA로 가른다. iPadOS는 'Macintosh'+터치) */
export const isPhoneUA = (ua = typeof navigator === 'undefined' ? '' : navigator.userAgent, touch = typeof navigator === 'undefined' ? 0 : navigator.maxTouchPoints) =>
  /Android|iPhone|iPad|iPod|Mobi/i.test(ua) || (/Macintosh/.test(ua) && touch > 1);
/** 네이버 부동산 지도 주소. PC 주소(new.land)는 폰에서 열면 '요청할 수 없는 페이지'가 떠서(2026-12-04 사용자 제보)
 *  폰은 모바일 주소(m.land.naver.com/map/위도:경도:줌/종류/B1:B2 = 전세·월세)로 연다. 사용자가 폰에서 열리는 것 확인. */
export function naverLand(t: number, lat: number, lng: number, phone: boolean): string {
  const a = t === 2 ? 'APT' : t === 1 ? 'OPST' : 'VL';
  if (phone) return `https://m.land.naver.com/map/${lat.toFixed(5)}:${lng.toFixed(5)}:18/${a}/B1:B2`;
  const path = t === 2 ? 'complexes' : t === 1 ? 'offices' : 'houses';
  return `https://new.land.naver.com/${path}?ms=${lat.toFixed(5)},${lng.toFixed(5)},18&a=${a}&e=RETAIL`;
}

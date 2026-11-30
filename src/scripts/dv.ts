// 우리 자료 주소에 버전을 붙인다(src/lib/data-version.ts). /geo/*·/search.json을 받을 땐 반드시 이걸 거친다
// (scripts/test/cache.test.ts가 확인). 버전이 없으면(예외) 캐시에 묶이지 않게 그때그때 다른 값을 붙인다.
export const dv = (u: string) => `${u}${u.includes('?') ? '&' : '?'}v=${document.documentElement.dataset.dv || `t${Date.now()}`}`;

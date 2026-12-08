// 화면 옮기기(검사 공통). 합친 한 장 지도(설계도 0-3, 2026-12-08)부터 집값 · 임대·청약은 메뉴 칸이 아니라 지도 위 스위치 줄에서 켠다.
// 사람이 누를 수 있는 단추가 지금 화면에 보이면 그것을 누르고, 없으면(다 뜨기 전 등) 같은 길(soft-nav)로 가는 링크를 본문에 넣어 누른다.
export async function menuGo(p, h, { timeout = 8000 } = {}) {
  // 보이지만 다른 것에 가려 못 누르면(폰 임대·청약 화면은 목록이 지도를 덮는다) 아래 링크 길로
  const pick = async (sels) => { for (const s of sels) { const l = p.locator(s).locator('visible=true').first(); if (await l.count()) { try { await l.click({ timeout: Math.min(timeout, 2500) }); return true; } catch { /* 다음 길 */ } } } return false; };
  if (h === '/rent/') { if (await p.evaluate(() => location.pathname.startsWith('/rent/'))) return; if (await pick(['[data-sw-host] a[data-sw-n="rent"]:not([aria-current])'])) return; }
  else if (h === '/') { if (await pick(['.v-tab a[href="/"]', '.v-hd .v-logo'])) return; }
  else if (await pick([`.v-tab a[href="${h}"]`, `.v-tools a[href="${h}"]`, `#main a[href="${h}"]`, `.ex-ctl a[href="${h}"]`, `.kk-swm a[href="${h}"]`])) return;
  await p.evaluate((h) => { const a = document.createElement('a'); a.href = h; a.className = 'sr-only'; (document.querySelector('#main') ?? document.body).append(a); a.click(); a.remove(); }, h);
}
/** 그 주소의 화면에 와 있나(집값은 보던 지역 화면 /rent/서울/… 으로 바로 간다) */
export const atPath = (path, h) => (h === '/rent/' ? path.startsWith('/rent/') : path === h);

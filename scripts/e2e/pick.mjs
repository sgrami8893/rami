// 칩 누르기 도우미(2026-12-07 '고르는 알약', 설계도 3-4).
// 메뉴 칸 번호는 chip-pick.ts optsOf와 같은 걸 빼고 세야 맞아요(묶음 줄 '‹' .kd-gback 포함 — 빠뜨리면 한 칸씩 밀려 없는 칸을 기다림, 2026-12-07 CI 칩 줄 40건).
// 하나만 고르는 칩 묶음은 알약 하나(.kk-pick ▾)로 접혀 있어, 사람은 알약을 눌러 작은 메뉴에서 고른다.
// 검사도 사람처럼: 칩이 보이면 그대로 누르고, 접혀 있으면 알약을 열어 같은 자리의 메뉴 칸을 누른다.
export async function pickClick(page, sel, text, timeout = 15000) {
  const loc = page.locator(sel, text ? { hasText: text } : undefined).first();
  await loc.waitFor({ state: 'attached', timeout });
  const at = await loc.evaluate((el) => {
    const g = el.parentElement?.closest('[data-pick]');
    if (!g || el.parentElement !== g || el.matches('.kk-pick, .lc-back, .kd-gback, .kk-cmore')) return null;
    const os = [...g.querySelectorAll(':scope > button, :scope > a')].filter((o) => !o.matches('.kk-pick, .lc-back, .kd-gback, .kk-cmore') && !o.hidden);
    const menu = g.querySelector(':scope > .kk-pickmenu');
    return { i: os.indexOf(el), on: el.getAttribute('aria-pressed') === 'true' || el.hasAttribute('aria-current'), menu: menu?.id ?? '' };
  });
  if (!at) return loc.click({ timeout });
  if (at.i < 0 || !at.menu) throw new Error(`접힌 칩 묶음에서 '${sel}' 자리를 못 찾음`);
  if (at.on) return; // 이미 고른 값
  await page.locator(`.kk-pick[popovertarget="${at.menu}"]`).click({ timeout });
  await page.locator(`#${at.menu} [data-pick-i="${at.i}"]`).click({ timeout });
}

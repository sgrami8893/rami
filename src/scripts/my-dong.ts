// 우리 동네(2026-12-03 사용자 "우리 동네 고정은 나도 생각했어", 시안 1~6 추천안).
// 로그인 없이 이 기기(localStorage)에 사는 동 하나만. 담기(★, 이사 후보 3곳)와 다른 것: 우리 동네 = 지금 사는 곳 하나, 집 아이콘.
// 두는 곳: 동 화면 제목 옆 '우리 동네로', 첫 화면 '내 위치' 한 줄. 쓰는 곳: 첫 화면이 그 동으로 열리고 한 줄 카드(PC)·알약(폰).
// 서버로 보내지 않는다.
export type MyDong = { code: string; name: string; href: string };
const KEY = 'dnkk:mydong:v1';

export function getMyDong(): MyDong | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null') as MyDong | null;
    return v && typeof v.code === 'string' && typeof v.name === 'string' && typeof v.href === 'string' && v.href.startsWith('/kok/') ? v : null;
  } catch { return null; }
}

/** null이면 푼다. 저장을 못 하면(사생활 보호 창 등) false */
export function setMyDong(v: MyDong | null): boolean {
  try {
    if (v) localStorage.setItem(KEY, JSON.stringify({ code: v.code, name: v.name, href: v.href }));
    else localStorage.removeItem(KEY);
    document.dispatchEvent(new CustomEvent('dnkk:mydong'));
    return true;
  } catch { return false; }
}

const same = (a: string, b: string) => { try { return decodeURI(a) === decodeURI(b); } catch { return a === b; } };
/** 지금 보는 화면이 우리 동네 화면인가 */
export const isMyDongPage = (path = location.pathname) => { const m = getMyDong(); return !!m && same(path, m.href); };

/** PC 왼쪽 메뉴·폰 아래 메뉴의 '우리 동네' 칸(2026-12-03 사용자 ㅇㅇ "우리 동네는 어디서 보는 거야?").
 *  둔 사람만 보이고, 우리 동네 화면에선 이 칸이 켜지고 바로 앞 '동네' 칸은 꺼진다. 폰 아래 메뉴는 4칸 → 5칸 */
export function initMineNav() {
  const paint = () => {
    const m = getMyDong(), here = isMyDongPage();
    for (const a of document.querySelectorAll<HTMLAnchorElement>('a[data-mine-nav]')) {
      a.hidden = !m;
      if (m) { a.href = m.href; a.title = `우리 동네 ${m.name}`; }
      const home = a.previousElementSibling as HTMLElement | null;
      if (here) { a.setAttribute('aria-current', 'page'); if (home?.hasAttribute('aria-current')) { home.removeAttribute('aria-current'); home.dataset.mineOff = '1'; } }
      else { a.removeAttribute('aria-current'); if (home?.dataset.mineOff) { home.setAttribute('aria-current', 'page'); delete home.dataset.mineOff; } }
    }
    document.documentElement.classList.toggle('has-mine', !!m);
  };
  paint();
  // 화면이 바뀌면 soft-nav가 메뉴 켜짐을 새 화면대로 맞춘 뒤라, 이전에 꺼 둔 표시는 버린다
  document.addEventListener('dnkk:swap', () => { document.querySelectorAll<HTMLElement>('[data-mine-off]').forEach((x) => delete x.dataset.mineOff); paint(); });
  document.addEventListener('dnkk:mydong', paint);
}

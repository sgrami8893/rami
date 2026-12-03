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
    return true;
  } catch { return false; }
}

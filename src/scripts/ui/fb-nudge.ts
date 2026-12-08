// 오래 둘러본 사람에게 의견 한마디 청하기(2026-12-03 사용자 '그래', 로그인이 없으니 반복해서 뜨면 짜증 → 기기당 평생 한 번).
// 동 화면을 5곳 넘게 봤거나 세 번째 방문일 때 화면 아래 작은 한 줄. 가리는 창 없음. 닫든 안 닫든 한 번만.
// 이미 의견을 보낸 기기(kk-fb-sent)엔 안 뜬다. 세는 것은 이 기기 localStorage에만(동 코드 대신 주소 몇 개, 서버로 안 감).
const K = 'kk-fbn', SENT = 'kk-fb-sent', SES = 'kk-fbn-s';
type S = { d: string[]; v: number; day?: string; shown?: 1 };
const read = (): S => { try { return { d: [], v: 0, ...JSON.parse(localStorage.getItem(K) ?? '{}') } as S; } catch { return { d: [], v: 0 }; } };
const write = (s: S) => { try { localStorage.setItem(K, JSON.stringify(s)); } catch {} };
const isDong = (p: string) => /^\/kok\/[^/]+\/[^/]+\/[^/]+\/$/.test(p);

function show(s: S) {
  if (document.querySelector('.fbn') || location.pathname === '/contact/') return;
  s.shown = 1; write(s);
  const el = document.createElement('div');
  el.className = 'fbn'; el.setAttribute('role', 'status');
  el.innerHTML = '<a href="/contact/">둘러보니 어땠어요? <b>한마디 남기기</b></a><button type="button" aria-label="닫기">✕</button>';
  el.querySelector('button')!.addEventListener('click', () => el.remove());
  el.querySelector('a')!.addEventListener('click', () => el.remove());
  document.body.appendChild(el);
}

function tick() {
  try { if (localStorage.getItem(SENT)) return; } catch { return; }
  const s = read();
  if (s.shown) return;
  if (isDong(location.pathname) && !s.d.includes(location.pathname)) { s.d = [...s.d, location.pathname].slice(-6); }
  write(s);
  if (s.d.length > 5 || s.v >= 3) setTimeout(() => show(s), 1500);
}

export function initFbNudge() {
  try {
    // 방문은 날짜로 센다: 탭마다 세면 처음 온 날 탭 셋만 열어도 집값 화면을 열자마자 떴다(2026-12-08 디자인 검사)
    if (!sessionStorage.getItem(SES)) { sessionStorage.setItem(SES, '1'); const s = read(), day = new Date().toDateString(); if (s.day !== day) { s.day = day; s.v += 1; } write(s); }
  } catch {}
  tick();
  document.addEventListener('dnkk:swap', () => setTimeout(tick, 0));
}

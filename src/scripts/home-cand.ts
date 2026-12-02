// 담은 집(2026-12-02 사용자 B안 '이 동네 집 구경하기' + "직관적이고 쉬워야 해, 업무 느낌 난다").
// - 전월세 건물 목록·건물 이력에서 ★로 담는다. 이 브라우저(localStorage)에만, 서버 전송·로그인 없음. 최대 5곳.
// - 담으면 'home:cand' 이벤트 → 목록의 '담은 집 N곳 비교하기' 버튼·★가 같이 바뀐다.
// - 저장하는 것은 다시 찾는 데 필요한 공개 정보뿐(건물 id·파일·이름·동·화면 주소). 층·호수·가격은 저장하지 않는다(비교 때 자료에서 다시 읽음).
import { toast } from './ui/toast.ts';
import { announce } from './copy.ts';

export const HOME_KEY = 'dnkk:home:cand:v1';
export const HOME_MAX = 5;
export type HomeCand = { id: string; file: string; src: string; name: string; dong: string; path: string };

export function readHomes(): HomeCand[] {
  try {
    const v = JSON.parse(localStorage.getItem(HOME_KEY) || '[]');
    return Array.isArray(v) ? v.filter((x) => x && typeof x.id === 'string' && typeof x.file === 'string' && typeof x.path === 'string' && x.path.startsWith('/')).slice(0, HOME_MAX) : [];
  } catch { return []; }
}
const write = (v: HomeCand[]) => { try { localStorage.setItem(HOME_KEY, JSON.stringify(v)); return true; } catch { return false; } };
export const hasHome = (id: string) => readHomes().some((x) => x.id === id);

/** ★ 누르기: 담기/빼기. 담겼으면 true */
export function toggleHome(c: HomeCand): boolean {
  const list = readHomes();
  const on = list.some((x) => x.id === c.id);
  const name = c.name || '이름 없는 건물';
  if (!on && list.length >= HOME_MAX) { toast(`집은 ${HOME_MAX}곳까지 담을 수 있어요. 담은 집 비교에서 한 곳을 빼고 담아 주세요.`); return false; }
  const next = on ? list.filter((x) => x.id !== c.id) : [...list, c];
  if (!write(next)) { toast('이 브라우저는 저장을 막고 있어요(사생활 보호 모드 등). 일반 창에서 다시 눌러 주세요.'); return on; }
  if (on) announce(`${name}을(를) 담은 집에서 뺐어요.`);
  else toast(next.length >= 2 ? `${name} 담았어요. 아래 '담은 집 ${next.length}곳 비교하기'로 나란히 봐요.` : `${name} 담았어요. 마음에 드는 집을 더 담아 비교해 봐요.`);
  document.dispatchEvent(new CustomEvent('home:cand', { detail: next.length }));
  return !on;
}
export function removeHome(id: string) {
  const next = readHomes().filter((x) => x.id !== id);
  write(next);
  document.dispatchEvent(new CustomEvent('home:cand', { detail: next.length }));
}

const STAR = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 3.6l2.5 5.2 5.7.8-4.1 4 1 5.6L12 16.5l-5.1 2.7 1-5.6-4.1-4 5.7-.8z" fill="var(--st-f, none)" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
/** ★ 버튼(목록 줄·건물 이력 머리 공용) */
export function starBtn(c: HomeCand): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'home-star'; b.innerHTML = STAR;
  const paint = () => { const on = hasHome(c.id); b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', `${c.name || '이름 없는 건물'} ${on ? '담은 집에서 빼기' : '담기'}`); };
  paint();
  b.addEventListener('click', (e) => { e.stopPropagation(); toggleHome(c); paint(); });
  const onCand = () => { if (!b.isConnected) { document.removeEventListener('home:cand', onCand); return; } paint(); };
  document.addEventListener('home:cand', onCand);
  return b;
}

/** 보러 가기 전에 이것만(공식 사이트 링크. /guide/first/와 같은 주소) */
export const TIPS = [
  { t: '집주인과 빚 확인', s: '등기부 · 인터넷등기소', href: 'https://www.iros.go.kr' },
  { t: '불법 건축 아닌지', s: '건축물대장 · 정부24', href: 'https://www.gov.kr' },
  { t: '보증보험 되는지', s: 'HUG 안심전세', href: 'https://www.khug.or.kr' },
  { t: '처음이라면', s: '집 구하기 10걸음', href: '/guide/first/' },
];
export function tipsBlock(): HTMLElement {
  const box = document.createElement('section');
  box.className = 'home-tips';
  const h = document.createElement('h4'); h.className = 'home-tips-h'; h.textContent = '보러 가기 전에 이것만 확인해요';
  const ul = document.createElement('div'); ul.className = 'home-tips-g';
  for (const x of TIPS) {
    const a = document.createElement('a'); a.href = x.href;
    const ext = x.href.startsWith('http');
    if (ext) { a.target = '_blank'; a.rel = 'noopener'; }
    const b = document.createElement('b'); b.textContent = x.t;
    const s = document.createElement('small'); s.textContent = x.s;
    a.append(b, s);
    if (ext) { const sr = document.createElement('span'); sr.className = 'sr-only'; sr.textContent = '(새 창)'; a.append(sr); }
    ul.append(a);
  }
  box.append(h, ul);
  return box;
}

/** 담은 집 비교 버튼(목록 아래 · 담은 곳 화면). 담은 집이 없으면 숨김 */
export function cmpBtn(): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'v-btn pri home-cmp';
  const paint = () => { const n = readHomes().length; b.hidden = n === 0; b.textContent = n >= 2 ? `★ 담은 집 ${n}곳 비교하기` : '★ 담은 집 보기'; };
  paint();
  const onCand = () => { if (!b.isConnected) { document.removeEventListener('home:cand', onCand); return; } paint(); };
  document.addEventListener('home:cand', onCand);
  b.addEventListener('click', () => { void import('./home-compare.ts').then((m) => m.openCompare(b)); });
  return b;
}

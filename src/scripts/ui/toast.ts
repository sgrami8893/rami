// 사이트 공통 토스트(2026-12-01 사용자 '안 되는 것들 이유를 토스트라도 알려 줘, 모든 곳에').
// 규칙: 눌렀는데 안 되는 것·막힌 것은 조용히 넘기지 말고 이 toast()로 이유를 짧게(해요체) 알린다.
//  - 성공 안내는 지금처럼 copy.ts announce()(화면 읽기 전용), '안 되는 이유'만 토스트.
//  - 화면에 하나만(새 알림이 오면 바꿔 끼움), 글 길이에 맞춰 3.5~6초 뒤 사라짐.
//  - 누름을 막지 않는다(pointer-events: none) → 지도·내용 조작은 토스트 위로도 그대로 된다.
//  - 자리: 화면 아래 가운데. 모바일 지도 화면이면 바텀시트·하단 바·지도 알약·요약 카드 바로 위,
//    PC 지도 화면이면 지도 칸 가운데 아래. 흐림 효과 없음.
//  - 화면 읽기 프로그램: role=status(aria-live=polite)로 같은 문구를 읽어 준다(WCAG 4.1.3).
//  - 문구는 사실·이유만. 위험·안전 같은 판정어 금지.
import { kk } from '../map/log.ts';

type Opts = {
  /** 같은 key 알림은 짧은 시간(gap ms) 안에 다시 띄우지 않는다(지도 칸을 연달아 누를 때 등) */
  key?: string;
  gap?: number;
};

let box: HTMLElement | null = null;
let txt: HTMLElement | null = null;
let timer = 0;
const last = new Map<string, number>();

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function ensure() {
  if (box && document.body.contains(box)) return box;
  box = document.createElement('div');
  box.className = 'kk-toast';
  box.setAttribute('role', 'status');
  box.setAttribute('aria-live', 'polite');
  box.setAttribute('aria-atomic', 'true');
  box.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V9a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v6a5 5 0 0 1-5 5Z"/><path d="M12 11.5v4.5"/><circle cx="12" cy="8.2" r="1.5" fill="currentColor" stroke="none"/></svg><p></p>';
  txt = box.querySelector('p');
  document.body.append(box);
  return box;
}

/** 아래쪽에 떠 있는 것(바텀시트·하단 바·지도 알약·요약 카드)의 가장 높은 윗변 → 토스트는 그 위에 */
function lift() {
  const vh = innerHeight;
  let top = vh;
  const sel = ['html.msheet #main', '#v-bottom [data-bottom-bar]', '.v-tab', '.v-pill:not([hidden])', '.mv-card:not([hidden])', 'html.has-nt #kk-nt'];
  for (const s of sel) {
    for (const el of document.querySelectorAll<HTMLElement>(s)) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || r.top >= vh || r.bottom < vh - 400) continue; // 화면 아래쪽에 붙은 것만
      if (r.top < vh * 0.4) continue; // 끝까지 올린 시트는 건너뛴다: 그 위에 띄우면 머리말 메뉴를 가렸다(2026-12-01 전체 점검)
      if (getComputedStyle(el).visibility === 'hidden') continue;
      top = Math.min(top, r.top);
    }
  }
  return Math.max(0, vh - top);
}

/** PC 지도 화면이면 지도 칸 가운데 아래 */
function centerX() {
  const pane = document.getElementById('map-pane');
  if (pane && matchMedia('(min-width: 1024px)').matches) {
    const r = pane.getBoundingClientRect();
    if (r.width > 200) return r.left + r.width / 2;
  }
  return innerWidth / 2;
}

export function toast(msg: string, o: Opts = {}) {
  if (!msg) return;
  const now = Date.now();
  const key = o.key ?? msg;
  if (now - (last.get(key) ?? 0) < (o.gap ?? 1200)) return;
  last.set(key, now);
  kk('알림', { 문구: msg });
  const el = ensure();
  el.style.setProperty('--tb', `${lift()}px`);
  el.style.setProperty('--tx', `${centerX()}px`);
  // 같은 문구라도 다시 읽히게 비웠다가 채운다
  txt!.textContent = '';
  el.classList.remove('is-on');
  void el.offsetWidth;
  requestAnimationFrame(() => { txt!.textContent = msg; el.classList.add('is-on'); if (reduced()) el.classList.add('no-mo'); });
  clearTimeout(timer);
  const ms = Math.min(6000, Math.max(3500, 1800 + msg.length * 70));
  timer = window.setTimeout(hide, ms);
}

export function hide() {
  clearTimeout(timer);
  box?.classList.remove('is-on');
  // 사라진 뒤에는 글자도 비워 화면 읽기 프로그램이 다시 만나지 않게
  window.setTimeout(() => { if (box && !box.classList.contains('is-on') && txt) txt.textContent = ''; }, 300);
}

/** 자료 받기가 네트워크 때문에 실패했을 때(같은 알림은 10초에 한 번) */
export function netFail() {
  toast(navigator.onLine === false ? '인터넷 연결이 끊겨 있어요. 연결되면 다시 눌러 주세요.' : '자료를 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.', { key: 'net', gap: 10000 });
}

let wired = false;
/** 사이트 공통: 연결 끊김·다시 연결 알림. 한 번만 연결 */
export function initToast() {
  if (wired) return;
  wired = true;
  addEventListener('offline', () => toast('인터넷 연결이 끊겼어요. 이미 받은 화면은 그대로 볼 수 있어요.', { key: 'net' }));
  addEventListener('online', () => toast('인터넷에 다시 연결됐어요.', { key: 'net' }));
}

/** 받침에 따라 조사 고르기: josa('망원동', '은', '는') → '은' */
export const josa = (w: string, a: string, b: string) => {
  const c = w.charCodeAt(w.length - 1) - 0xac00;
  return c >= 0 && c <= 11171 && c % 28 ? a : b;
};

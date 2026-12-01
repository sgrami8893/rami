// 빈 화면·오류 화면을 자바스크립트로 그릴 때(EmptyState.astro와 같은 모양·같은 클래스).
import { artSvg, type EmptyArt } from '../../lib/empty-art.ts';

export type EmptyAction = { label: string; href?: string; onClick?: () => void; primary?: boolean; icon?: string };
export interface EmptyOpts { art: EmptyArt; title: string; desc?: string; size?: 'page' | 'block' | 'inline'; actions?: EmptyAction[]; link?: EmptyAction; live?: boolean }

const RETRY = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12a7 7 0 1 1-2.1-5"/><path d="M17.5 3.5v4h-4"/></svg>';
const ARROW = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 6l6 6-6 6"/></svg>';
export const ES_ICONS = { retry: RETRY, arrow: ARROW } as const;

function act(a: EmptyAction, cls: string): HTMLElement {
  const el = a.href ? Object.assign(document.createElement('a'), { href: a.href }) : Object.assign(document.createElement('button'), { type: 'button' });
  el.className = cls;
  if (a.icon) el.insertAdjacentHTML('beforeend', a.icon);
  el.append(a.label);
  if (a.onClick) el.addEventListener('click', a.onClick);
  return el;
}

/** 빈 화면 상자 하나를 만든다(붙이는 건 부르는 쪽) */
export function emptyBox(o: EmptyOpts): HTMLElement {
  const size = o.size ?? 'block';
  const box = document.createElement('div');
  box.className = `es es-${size}`;
  if (o.live) box.setAttribute('role', 'status');
  const art = document.createElement('div'); art.className = 'es-art';
  art.innerHTML = artSvg(o.art, size === 'page' ? 64 : size === 'inline' ? 30 : 52);
  const tx = document.createElement('div'); tx.className = 'es-tx';
  const t = document.createElement('p'); t.className = 'es-t'; t.textContent = o.title; tx.append(t);
  if (o.desc) { const d = document.createElement('p'); d.className = 'es-d'; d.textContent = o.desc; tx.append(d); }
  if (o.link) { const l = act({ ...o.link, icon: undefined }, 'es-link'); l.insertAdjacentHTML('beforeend', ARROW); tx.append(l); }
  box.append(art, tx);
  if (o.actions?.length) {
    const row = document.createElement('div'); row.className = 'es-act';
    o.actions.forEach((a) => row.append(act(a, `v-btn ${a.primary ? 'pri' : 'sec'}`)));
    box.append(row);
  }
  return box;
}

/** 불러오기 실패 상자(다시 시도 버튼) */
export function failBox(title: string, retry: () => void, size: 'block' | 'inline' = 'block'): HTMLElement {
  const off = navigator.onLine === false;
  return emptyBox({
    art: 'fail', size, live: true,
    title,
    desc: off ? '인터넷 연결이 끊겨 있어요. 연결되면 다시 시도해 주세요.' : '인터넷 연결이 잠시 불안정했을 수 있어요. 다시 시도해 주세요.',
    actions: [{ label: '다시 시도', primary: true, icon: RETRY, onClick: retry }],
  });
}

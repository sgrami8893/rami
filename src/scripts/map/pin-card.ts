// 핀 카드 공통(2026-12-03 사용자 '모바일에서 핀 누를 때 링크성인 것들 바로 링크로 이동하는 것도 불친절'):
// 핀을 누르면 다른 화면으로 바로 넘기지 않고, 그 자리에서 작은 카드 한 장(이름·값·지금 상태) + 할 일 버튼(길찾기·전화·자세히)을 먼저 띄운다.
// 약국·병원·화장실 카드(place-card.ts)와 같은 모양(.pd-st 상태 줄, .pd-act 버튼 줄).
import { ICONS } from '../../lib/icons.ts';
import { kakaoTo } from '../../lib/format.ts';

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
export const ic = (n: keyof typeof ICONS, s = 18) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;

export type Act = { label: string; icon: keyof typeof ICONS; pri?: boolean; href?: string; ext?: boolean; act?: string };
/** 버튼 줄: 링크(href) 또는 카드 안 동작(data-pc-act) */
export const acts = (xs: Act[]) => `<div class="pd-act">${xs.map((x) => {
  const cls = `v-btn ${x.pri ? 'pri' : 'sec'}`, inner = `${ic(x.icon)}${esc(x.label)}${x.ext ? '<span class="sr-only">(새 창)</span>' : ''}`;
  return x.href ? `<a class="${cls}" href="${esc(x.href)}"${x.ext ? ' target="_blank" rel="noopener noreferrer"' : ''}>${inner}</a>` : `<button type="button" class="${cls}" data-pc-act="${esc(x.act ?? '')}">${inner}</button>`;
}).join('')}</div>`;
export const wayAct = (name: string, lat: number, lng: number): Act => ({ label: '길찾기', icon: 'direction-sign', href: kakaoTo(name, lat, lng), ext: true });
/** 상태 한 줄(초록 점 = 지금 열림 등) */
export const status = (t: string, on: boolean | null) => `<p class="pd-st${on ? ' on' : ''}"><i></i>${esc(t)}</p>`;
/** 카드 안 버튼 동작 연결. 링크는 그대로 둔다 */
// 카드 몸통은 카드마다 같은 요소라 onclick 하나로 바꿔 끼운다(addEventListener면 지난 카드 동작이 쌓임)
export const wire = (body: HTMLElement, on: Record<string, () => void>) => { body.onclick = (e) => {
  const b = (e.target as Element).closest<HTMLElement>('[data-pc-act]'); if (!b) return;
  on[b.dataset.pcAct ?? '']?.();
}; };
/** 카드 닫기(다음 화면으로 넘어갈 때) */
// 다음 화면으로 넘어갈 때는 '카드 기록 칸'을 거두지 않는다(그 칸은 다음 화면이 바꿔 끼움: soft-nav·rent-bld). data-quiet로 shell.ts에 알림
export const closePinCard = () => { const c = document.querySelector<HTMLElement>('.mv-card:not([hidden])'); if (!c) return; c.dataset.quiet = '1'; c.querySelector<HTMLButtonElement>('.mv-card-close')?.click(); delete c.dataset.quiet; };

// 출퇴근지 페이지(src/pages/kok/to/[hub].astro): 동네 찾기 지도를 그대로 쓴다(지도 하나 유지).
// 45분 안 동네만 이름표를 띄우고 이름표엔 출퇴근 분, 출퇴근 곳 핀. 다른 화면으로 가면 지도를 원래대로.
import { onPage } from './soft-nav.ts';

type M = { hub: string; ll: [number, number]; lab: Record<string, string> };
const html = document.documentElement.dataset;
const win = window as unknown as { __kok?: { hit: Record<string, number> | null; info: unknown } };
const fire = (n: string, d: unknown) => document.dispatchEvent(new CustomEvent(n, { detail: d }));

function mount(root: HTMLElement) {
  root.dataset.ready = '1';
  const m = JSON.parse(root.dataset.map!) as M;
  const hit = Object.fromEntries(Object.keys(m.lab).map((c) => [c, 1]));
  const info = { lab: m.lab, top: [], dest: { ll: m.ll, n: m.hub } };
  // 동네 찾기 화면의 정리(clearMap)가 먼저 돌 수 있어 한 박자 뒤에 건다
  setTimeout(() => {
    html.kok = '1'; html.kokPick = ''; html.kokHub = '1'; html.kokAt = `${m.ll[0]},${m.ll[1]},13`;
    win.__kok = { hit, info };
    fire('kok:counts', hit); fire('kok:info', info); fire('kok:go', { ll: m.ll, z: 13 });
  }, 0);
  root.querySelector<HTMLButtonElement>('[data-more]')?.addEventListener('click', (e) => {
    root.querySelectorAll<HTMLElement>('.hub-it[hidden]').forEach((x) => { x.hidden = false; });
    (e.currentTarget as HTMLElement).remove();
  });
}

function leave() {
  if (html.kokHub !== '1') return;
  delete html.kokHub; delete html.kok; delete html.kokPick; delete html.kokAt;
  win.__kok = { hit: null, info: null };
  fire('kok:info', null); fire('kok:counts', null);
}

export function initHubPage() {
  onPage(() => {
    const root = document.getElementById('hub');
    if (!root) { leave(); return; }
    if (!root.dataset.ready) mount(root);
  });
}

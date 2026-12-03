// 출퇴근지·대학가 모음(/kok/to/): 줄에 마우스를 올리거나 초점이 가면 지도가 그곳 기준 45분 안 동네 '분' 이름표로 바뀐다.
// 출퇴근지 한 곳 페이지(hub-page.ts)와 같은 이벤트(kok:counts·kok:info·kok:go)를 써서 지도 하나를 그대로 쓴다.
import { onPage } from './soft-nav.ts';

type M = { hub: string; ll: [number, number]; lab: string };
/** '동 코드 8자리 + 분 2자리' 이어 붙인 줄 → { 코드: 'N분' } */
const unpack = (s: string) => { const o: Record<string, string> = {}; for (let i = 0; i + 10 <= s.length; i += 10) o[s.slice(i, i + 8)] = `${+s.slice(i + 8, i + 10)}분`; return o; };
const html = document.documentElement.dataset;
const win = window as unknown as { __kok?: { hit: Record<string, number> | null; info: unknown } };
const fire = (n: string, d: unknown) => document.dispatchEvent(new CustomEvent(n, { detail: d }));

function show(li: HTMLElement) {
  const m = JSON.parse(li.dataset.map!) as M;
  const lab = unpack(m.lab);
  li.closest('#hubx')!.querySelectorAll('li.on').forEach((x) => x.classList.remove('on'));
  li.classList.add('on');
  const hit = Object.fromEntries(Object.keys(lab).map((c) => [c, 1]));
  const info = { lab, top: [], dest: { ll: m.ll, n: m.hub } };
  html.kok = '1'; html.kokPick = ''; html.kokHub = '1'; html.kokAt = `${m.ll[0]},${m.ll[1]},13`;
  win.__kok = { hit, info };
  fire('kok:counts', hit); fire('kok:info', info); fire('kok:go', { ll: m.ll, z: 13 });
}

function mount(root: HTMLElement) {
  root.dataset.ready = '1';
  let t = 0;
  const pick = (e: Event) => {
    const li = (e.target as HTMLElement).closest<HTMLElement>('li[data-map]');
    if (!li || li.classList.contains('on')) return;
    clearTimeout(t); t = window.setTimeout(() => show(li), 120); // 목록을 훑을 때 지도가 매번 날아가지 않게 잠깐 머물면
  };
  root.addEventListener('mouseover', pick);
  root.addEventListener('focusin', pick);
  const first = root.querySelector<HTMLElement>('li.on');
  if (first) setTimeout(() => show(first), 0); // 동네 찾기 정리(clearMap)가 먼저 돌 수 있어 한 박자 뒤
}

function leave() {
  if (html.kokHub !== '1') return;
  delete html.kokHub; delete html.kok; delete html.kokPick; delete html.kokAt;
  win.__kok = { hit: null, info: null };
  fire('kok:info', null); fire('kok:counts', null);
}

export function initHubIndex() {
  onPage(() => {
    const root = document.getElementById('hubx');
    if (!root) { if (!document.getElementById('hub')) leave(); return; }
    if (!root.dataset.ready) mount(root);
  });
}

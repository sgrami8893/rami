// 사용자 참여(2026-12-01): 동네 한 표(동 페이지)와 정보 확인(생활 지도 약국·화장실 목록). 누르기만, 글·로그인 없음.
// - 서버(/api/vote, /api/check)가 준비되지 않았거나(503) 받지 못하면 칸을 아예 보여 주지 않는다(기능이 없는 것처럼).
// - 누른 뒤 막히면 공통 토스트로 이유를 짧게 알린다.
// - '이 브라우저에서 이미 눌렀는지'만 localStorage에 둔다(서버에는 누가 눌렀는지 남기지 않음).
import { onPage } from './soft-nav.ts';
import { toast, netFail } from './ui/toast.ts';
import { announce } from './copy.ts';
import { turnstileToken } from './ui/turnstile.ts';

const LS_V = 'dnkk:vote:v1', LS_C = 'dnkk:chk:v1';
const read = (k: string): Record<string, string> => { try { return JSON.parse(localStorage.getItem(k) ?? '{}') ?? {}; } catch { return {}; } };
const save = (k: string, key: string, v: string) => { try { const o = read(k); o[key] = v; localStorage.setItem(k, JSON.stringify(o)); } catch { /* 저장 못 해도 이번 화면은 그대로 */ } };
const ERR: Record<string, string> = {
  captcha: '자동 입력 방지 확인이 끝나지 않았어요. 잠시 뒤 다시 눌러 주세요.',
  timeout: '자동 입력 방지 확인이 끝나지 않았어요. 잠시 뒤 다시 눌러 주세요.',
  turnstile: '확인 도구를 불러오지 못했어요. 잠시 뒤 다시 눌러 주세요.',
};
const fail = (e: unknown) => {
  const m = e instanceof Error ? e.message : String(e);
  if (m === 'network') return netFail();
  toast(ERR[m] ?? '지금은 받을 수 없어요. 잠시 뒤 다시 눌러 주세요.');
};
async function post(url: string, body: Record<string, unknown>) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => { throw new Error('network'); });
  const j = await r.json().catch(() => ({})) as Record<string, unknown>;
  if (!r.ok || !j.ok) throw new Error(String(j.error ?? 'server'));
  return j;
}

// ───────── 동네 한 표 ─────────
type VoteQ = Record<string, { n: number; yes: number | null }>;
function initVote() {
  const box = document.querySelector<HTMLElement>('[data-vote]');
  if (!box || box.dataset.bound) return;
  box.dataset.bound = '1';
  const d = box.dataset.vote!, key = box.dataset.sitekey ?? '';
  const mine = () => read(LS_V);
  const paint = (q: VoteQ) => {
    const my = mine();
    box.querySelectorAll<HTMLElement>('[data-q]').forEach((li) => {
      const k = li.dataset.q!, r = q[k] ?? { n: 0, yes: null }, a = my[`${d}:${k}`];
      li.querySelector<HTMLElement>('.dv-btns')!.hidden = !!a;
      const res = li.querySelector<HTMLElement>('.dv-res')!, few = li.querySelector<HTMLElement>('.dv-few')!;
      res.hidden = !a || r.yes == null; few.hidden = !a || r.yes != null;
      li.querySelectorAll<HTMLElement>('[data-c]').forEach((e) => { e.textContent = r.yes == null ? `지금 ${r.n}명` : `${r.n}명`; });
      if (r.yes != null) {
        const y = li.querySelector<HTMLElement>('[data-y]')!, n = li.querySelector<HTMLElement>('[data-n]')!;
        y.textContent = `그래요 ${r.yes}%`; n.textContent = `아니에요 ${100 - r.yes}%`;
        y.classList.toggle('me', a === 'y'); n.classList.toggle('me', a === 'n');
        res.setAttribute('role', 'img'); res.setAttribute('aria-label', `그래요 ${r.yes}%, 아니에요 ${100 - r.yes}%, ${r.n}명${a ? `, 내 표는 ${a === 'y' ? '그래요' : '아니에요'}` : ''}`);
        requestAnimationFrame(() => { li.querySelector<HTMLElement>('.dv-bar span')!.style.width = `${r.yes}%`; });
      }
    });
  };
  fetch(`/api/vote?d=${d}`).then((r) => (r.ok ? r.json() : null)).then((j: { ok?: boolean; q?: VoteQ } | null) => {
    if (!j?.ok || !j.q) return; // 준비 안 됨: 칸을 숨긴 채로
    paint(j.q);
    box.hidden = false;
  }).catch(() => { /* 숨긴 채로 */ });
  box.addEventListener('click', async (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('.dv-btns button[data-a]');
    if (!b) return;
    const li = b.closest<HTMLElement>('[data-q]')!, k = li.dataset.q!, a = b.dataset.a!;
    const btns = [...li.querySelectorAll<HTMLButtonElement>('.dv-btns button')];
    btns.forEach((x) => { x.disabled = true; });
    try {
      const t = await turnstileToken(box.querySelector<HTMLElement>('[data-ts]')!, key, 'vote');
      const j = await post('/api/vote', { d, q: k, a, t });
      save(LS_V, `${d}:${k}`, a);
      paint(j.q as VoteQ);
      announce('표를 남겼어요.');
    } catch (err) { fail(err); } finally { btns.forEach((x) => { x.disabled = false; }); }
  });
}

// ───────── 정보 확인 ─────────
const md = (day: string) => `${Number(day.slice(5, 7))}월 ${Number(day.slice(8, 10))}일`;
let chkBound = false, off = false, cur: HTMLElement | null = null;
const tplOf = () => document.querySelector<HTMLTemplateElement>('template[data-check-tpl]');
const closeChk = () => { cur?.querySelector('[data-check]')?.remove(); cur?.classList.remove('pc-on'); cur = null; };
function openChk(row: HTMLElement, pid?: string) {
  const tpl = tplOf();
  if (!tpl || off || row === cur) return;
  closeChk();
  const kind = tpl.dataset.kind!, key = tpl.dataset.sitekey ?? '', id = pid ?? row.id.slice(2);
  const el = (tpl.content.firstElementChild as HTMLElement).cloneNode(true) as HTMLElement;
  el.hidden = true;
  row.append(el); row.classList.add('pc-on'); cur = row;
  const step = (n: string) => el.querySelectorAll<HTMLElement>('[data-step]').forEach((s) => { s.hidden = s.dataset.step !== n; });
  if (read(LS_C)[id]) step('3');
  const show = (j: { okN?: number; okLast?: string | null; flag?: boolean }) => {
    const st = el.querySelector<HTMLElement>('[data-st]')!;
    if (j.okN && j.okLast) { st.querySelector('span')!.textContent = `최근 3달 '지금도 있어요' ${j.okN}명 · 마지막 ${md(j.okLast)}`; st.hidden = false; } else st.hidden = true;
    el.querySelector<HTMLElement>('[data-flag]')!.hidden = !j.flag;
  };
  fetch(`/api/check?p=${encodeURIComponent(id)}`).then((r) => (r.ok ? r.json() : null)).then((j) => {
    if (cur !== row) return;
    if (!j?.ok) { off = true; closeChk(); return; }
    show(j); el.hidden = false;
  }).catch(() => { if (cur === row) closeChk(); });
  el.addEventListener('click', async (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button');
    if (!b) return;
    if (b.hasAttribute('data-next')) { step('2'); el.querySelector<HTMLButtonElement>('[data-step="2"] button')?.focus(); return; }
    const a = b.dataset.a; if (!a) return;
    const all = [...el.querySelectorAll<HTMLButtonElement>('button')];
    all.forEach((x) => { x.disabled = true; });
    try {
      const t = await turnstileToken(el.querySelector<HTMLElement>('[data-ts]')!, key, 'check');
      const j = await post('/api/check', { p: id, k: kind, a, t });
      save(LS_C, id, new Date().toISOString().slice(0, 10));
      show(j); step('3'); el.querySelector<HTMLElement>('[data-step="3"]')?.focus();
      announce('알려 주셔서 고마워요.');
    } catch (err) { fail(err); } finally { all.forEach((x) => { x.disabled = false; }); }
  });
}
const fromHash = () => { const h = decodeURIComponent(location.hash.slice(1)); if (!h.startsWith('p-')) return; const r = document.getElementById(h); if (r?.matches('article.v-row')) openChk(r); };
function initCheck() {
  cur = null; // 화면이 바뀌면 이전 줄은 없어졌다
  if (!tplOf()) return;
  fromHash();
  if (chkBound) return;
  chkBound = true;
  addEventListener('hashchange', fromHash);
  document.addEventListener('click', (e) => {
    const t = e.target as Element;
    if (!tplOf() || t.closest('a, button, [data-check]')) return;
    const r = t.closest<HTMLElement>('#main article.v-row[id^="p-"]');
    if (r) { history.replaceState(history.state, '', `#${r.id}`); openChk(r); }
  });
}

/** 지도 상세 카드(map/place-card.ts) 안에 정보 확인을 붙인다. 목록 줄과 같은 틀·같은 서버 */
export const openCheckIn = (host: HTMLElement, id: string) => openChk(host, id);

let started = false;
export function initParticipate() { if (started) return; started = true; onPage(() => { initVote(); initCheck(); }); }

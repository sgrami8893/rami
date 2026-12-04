// '담은 곳' 내 계약 만기 칸(2026-12-04). 만기일은 localStorage(LEASE_KEY)에만, 서버로 보내지 않는다.
// 우리 동네(dnkk:mydong:v1)를 둔 기기면 그 동 재계약 오른 폭 한 줄(/geo/renew.json)을 붙인다. 판정 말 없음.
import { LEASE_KEY, isYmd, leasePlan, leaseIcs, dot, type Ymd } from '../lib/lease.ts';
import { getMyDong } from './my-dong.ts';
import { dv } from './dv.ts';

const todayKst = (): Ymd => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
export const getLease = (): Ymd | null => { try { const v = localStorage.getItem(LEASE_KEY); return isYmd(v) ? v : null; } catch { return null; } };
const setLease = (v: Ymd | null) => { try { if (v) localStorage.setItem(LEASE_KEY, v); else localStorage.removeItem(LEASE_KEY); return true; } catch { return false; } };
let renewP: Promise<Record<string, [string, string, number, number]> | null> | null = null;

export function initLease() {
  const box = document.querySelector<HTMLElement>('[data-my-lease]');
  if (!box || box.dataset.bound) return; box.dataset.bound = '1';
  const form = box.querySelector<HTMLFormElement>('[data-ml-form]')!, input = box.querySelector<HTMLInputElement>('[data-ml-date]')!;
  const plan = box.querySelector<HTMLElement>('[data-ml-plan]')!, endT = box.querySelector<HTMLElement>('[data-ml-end]')!, edit = box.querySelector<HTMLButtonElement>('[data-ml-edit]')!;
  const draw = () => {
    const end = getLease();
    form.hidden = !!end; plan.hidden = !end; endT.hidden = !end; edit.hidden = !end;
    if (!end) return;
    const p = leasePlan(end, todayKst());
    endT.textContent = dot(end);
    box.querySelector('[data-ml-now]')!.textContent = p.phase === 'ended' ? `만기가 ${-p.daysLeft}일 지났어요` : p.daysLeft <= 45 ? `만기까지 ${p.daysLeft}일 남았어요` : `만기까지 약 ${p.monthsLeft}달 남았어요`;
    box.querySelector('[data-ml-d="window"]')!.textContent = `${dot(p.open)} ~ ${dot(p.close)}`;
    box.querySelector('[data-ml-d="close"]')!.textContent = dot(p.close);
    box.querySelector('[data-ml-d="end"]')!.textContent = dot(p.end);
    box.querySelectorAll<HTMLElement>('[data-ml-s]').forEach((li) => li.classList.toggle('on', li.dataset.mlS === p.phase));
    const mine = getMyDong(), rn = box.querySelector<HTMLAnchorElement>('[data-ml-rn]')!;
    rn.hidden = true;
    if (mine) {
      renewP ??= fetch(dv('/geo/renew.json')).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      renewP.then((j) => {
        const r = j?.[mine.code]; if (!r) return;
        const [nm, k, med, n] = r; const sg = med > 0 ? `+${med}%` : med < 0 ? `${med}%` : '그대로';
        rn.href = mine.href; rn.hidden = false;
        rn.innerHTML = '';
        const a = document.createElement('span'); a.textContent = `${mine.name} ${nm} ${k}는 재계약 때 보통 `;
        const b = document.createElement('b'); b.textContent = sg;
        const c = document.createElement('small'); c.textContent = `최근 12개월 ${n.toLocaleString('ko-KR')}건 · 같은 집 앞뒤 금액`;
        rn.append(a, b, document.createTextNode(' 바뀌었어요'), c);
      });
    }
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); if (isYmd(input.value) && setLease(input.value)) draw(); });
  edit.addEventListener('click', () => { const v = getLease(); if (v) input.value = v; setLease(null); draw(); input.focus(); });
  box.querySelector('[data-ml-ics]')!.addEventListener('click', () => {
    const end = getLease(); if (!end) return;
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const url = URL.createObjectURL(new Blob([leaseIcs(leasePlan(end, todayKst()), stamp)], { type: 'text/calendar;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = '계약-만기.ics'; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  });
  draw();
}

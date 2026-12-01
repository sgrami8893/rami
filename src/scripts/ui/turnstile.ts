// Cloudflare Turnstile(봇 차단) 한 번짜리 토큰. 동네 한 표·정보 확인이 누를 때마다 쓴다(토큰은 한 번만 유효).
// 대부분 보이지 않고, 의심스러울 때만 slot 자리에 체크 상자가 나타난다. 스크립트는 처음 누를 때 불러온다.
type TS = { render: (el: HTMLElement, o: Record<string, unknown>) => string; remove: (id: string) => void };
const w = window as unknown as { turnstile?: TS };
let load: Promise<TS> | null = null;
const loadTs = () => load ??= new Promise<TS>((ok, no) => {
  if (w.turnstile) return ok(w.turnstile);
  const s = document.createElement('script');
  s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  s.async = true;
  s.onload = () => (w.turnstile ? ok(w.turnstile) : no(new Error('turnstile')));
  s.onerror = () => { load = null; no(new Error('turnstile')); };
  document.head.appendChild(s);
});

/** slot 안에 위젯을 그리고 토큰을 받으면 위젯을 치운다. 40초 안에 못 받으면 실패 */
export async function turnstileToken(slot: HTMLElement, siteKey: string, action: string): Promise<string> {
  const ts = await loadTs();
  return new Promise<string>((ok, no) => {
    let id = '';
    const done = (f: () => void) => { clearTimeout(timer); try { if (id) ts.remove(id); } catch { /* 이미 없음 */ } slot.hidden = true; f(); };
    const timer = setTimeout(() => done(() => no(new Error('timeout'))), 40_000);
    slot.hidden = false;
    id = ts.render(slot, {
      sitekey: siteKey, language: 'ko', appearance: 'interaction-only', size: 'flexible', action,
      callback: (t: string) => done(() => ok(t)),
      'error-callback': () => done(() => no(new Error('captcha'))),
    });
  });
}

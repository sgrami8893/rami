// 손님 화면 오류 세기(화면 쪽, 2026-12-07 사용자 'ㅇㅇ' 자동화 7). 서버·설계 메모: functions/api/err.ts, functions/lib/errs.ts.
// 브라우저에서 JS 오류가 나면 '종류.화면 묶음.우리 코드인지' 칸 이름 하나만 보낸다(예: "TypeError.rent.ours").
// 오류 메시지·스택·주소 전체·위치·기기 정보는 보내지 않는다. 쿠키·기기 저장소에 쓰지 않는다.
// 세지 않는 경우는 동네 찾기 단계 세기와 같다(개발 화면·자동 점검 브라우저·추적 거부 신호·운영자 기기).
import { countOff } from './funnel.ts';

const KINDS = ['TypeError', 'ReferenceError', 'SyntaxError', 'RangeError'];
const PAGES = ['rent', 'kok', 'apply', 'guide', 'my', 'parking'];
const MAX = 5; // 한 번 들어와서 보낼 수 있는 최대 개수(같은 칸은 한 번)

/** 주소 첫 칸 묶음만 */
export function pageGroup(path: string): string {
  const first = path.split('/').filter(Boolean)[0] ?? '';
  return !first ? 'home' : PAGES.includes(first) ? first : 'other';
}

type Ev = { error?: unknown; filename?: string; message?: string; reason?: unknown };
/** 오류 하나 → 칸 이름. 메시지는 '조각을 못 받음'인지 가르는 데만 보고 버린다 */
export function classify(ev: Ev, path: string, origin: string): string {
  const page = pageGroup(path);
  if ('reason' in ev) {
    const r = ev.reason as { name?: string; message?: string } | undefined;
    return `${/dynamically imported module|Importing a module script failed|error loading dynamically/i.test(String(r?.message ?? '')) ? 'load' : 'promise'}.${page}.ours`;
  }
  const err = ev.error as { name?: string; message?: string } | null | undefined;
  const file = ev.filename ?? '';
  let src = 'outside';
  try { src = file && new URL(file, origin).origin === origin ? 'ours' : 'outside'; } catch { /* 바깥으로 봄 */ }
  const msg = String(err?.message ?? ev.message ?? '');
  const kind = /dynamically imported module|Importing a module script failed|ChunkLoadError/i.test(msg) ? 'load' : err?.name && KINDS.includes(err.name) ? err.name : 'other';
  return `${kind}.${page}.${src}`;
}

export function initErrCount() {
  const sent = new Set<string>();
  const send = (k: string) => {
    if (sent.size >= MAX || sent.has(k) || countOff()) return;
    sent.add(k);
    try { navigator.sendBeacon('/api/err', JSON.stringify({ k })); } catch { /* 못 보내도 화면은 그대로 */ }
  };
  addEventListener('error', (e) => { if (e instanceof ErrorEvent) send(classify(e, location.pathname, location.origin)); });
  addEventListener('unhandledrejection', (e) => send(classify({ reason: e.reason }, location.pathname, location.origin)));
}

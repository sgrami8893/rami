// 건물 정보 API 한 번 부르기(되풀이·쉬기 포함). fetch-bld.ts에서 떼어 테스트할 수 있게 함(2026-12-07 전체 점검).
// 2026-12-03부터 매일 50~60번 부른 뒤 빈 응답(본문 없음)이 4번 와서 'JSON이 아닌 응답: '으로 빨간불 → 커버리지 2.7%에서 멈춤.
// 빈 응답·JSON 아닌 응답은 '너무 자주 부름'으로 보고 30초 → 60초 → 120초 쉬고, 다시 되면 부르는 간격을 늘린다.
// 그래도 안 되면 Quota로 끝내 받은 만큼 저장하고 성공(초록)으로 끝난다 → report의 lastRun.stopped에 이유가 남는다.
import type { Page } from './parking-api.ts';

export class Quota extends Error {}

export type CallState = { calls: number; maxCalls: number; delay: number; throttled: number };
export type CallDeps = {
  fetch: (u: string) => Promise<{ status: number; text: () => Promise<string> }>;
  sleep: (ms: number) => Promise<void>;
  parse: (text: string) => Page;
};

/** 빈 응답·JSON 아닌 응답일 때 쉬는 시간(ms). 짧은 되풀이(2·4·8초)로는 풀리지 않았다(2026-12-03~06 Actions 기록) */
export const THROTTLE_WAIT = [30_000, 60_000, 120_000];
/** 너무 자주 부름이 보이면 부르는 간격을 이만큼까지 늘린다(ms) */
export const MAX_DELAY = 5_000;

const isThrottle = (m: string) => /JSON이 아닌 응답|빈 응답/.test(m);

export async function callApi(op: string, url: string, st: CallState, d: CallDeps): Promise<Page> {
  if (st.calls >= st.maxCalls) throw new Quota(`오늘 호출 상한 ${st.maxCalls}회`);
  let last = '';
  for (let a = 1; a <= 4; a++) {
    st.calls++;
    try {
      const res = await d.fetch(url);
      const text = await res.text();
      if (res.status >= 500 || res.status === 429) throw new Error(`HTTP ${res.status}`);
      if (!text.trim()) throw new Error(`빈 응답(HTTP ${res.status})`);
      try { return d.parse(text); } catch (e) {
        const m = (e as Error).message;
        if (/API 오류 22\b|LIMITED_NUMBER/i.test(m) || /LIMITED_NUMBER/i.test(text)) throw new Quota('공공데이터포털 하루 호출 한도 초과(22)');
        if (/API 오류 (20|30|31|32)\b|SERVICE_ACCESS_DENIED|SERVICE_KEY_IS_NOT_REGISTERED/i.test(m + text)) throw new Quota(`인증·활용신청 문제: ${m}`);
        throw e;
      }
    } catch (e) {
      if (e instanceof Quota) throw e;
      last = (e as Error).message;
      if (isThrottle(last)) {
        // 너무 자주 부른 것으로 보고 길게 쉬고, 이번 실행의 남은 호출은 더 천천히
        st.throttled++;
        st.delay = Math.min(MAX_DELAY, Math.max(1_000, st.delay * 2));
        if (a < 4) await d.sleep(THROTTLE_WAIT[a - 1]);
      } else if (a < 4) await d.sleep(2000 * 2 ** (a - 1));
    }
  }
  // 429(너무 자주 부름)가 4번이면 오늘은 여기까지: 받은 만큼 저장·커밋하고 다음 실행이 이어 받는다(2026-12-01 밤 1만 곳 받은 뒤 통째로 실패한 일)
  if (/HTTP 429/.test(last)) throw new Quota(`${op} HTTP 429가 4번(너무 자주 부름) — 다음 실행에 이어서`);
  // 빈 응답이 길게 쉬어도 4번이면 역시 오늘은 여기까지(2026-12-03~06 매일 빨간불이던 일)
  if (isThrottle(last)) throw new Quota(`${op} 빈 응답 4번(30·60·120초 쉬어도) — 다음 실행에 이어서 (${last.slice(0, 60)})`);
  throw new Error(`${op} 4번 실패: ${last}`);
}

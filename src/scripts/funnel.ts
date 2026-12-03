// 동네 찾기 단계 세기(화면 쪽). 서버·설계 메모: functions/api/ev.ts, functions/lib/stats.ts(키를 같게, 테스트로 맞춤).
// 보내는 것은 단계 이름 하나뿐("open" 같은). 회사·예산·고른 동·위치·기기 정보는 보내지 않고, 쿠키·기기 저장소도 쓰지 않는다.
// 한 번 들어와서 한 번 해 보는 동안 단계마다 한 번만 센다(같은 화면을 오가도 늘지 않음).
export const EV_KEYS = ['open', 'to', 'price', 'list', 'dong', 'rent', 'cand', 'link'] as const;
export type EvKey = (typeof EV_KEYS)[number];

/** 세지 않는 경우: 개발 화면, 자동 점검 브라우저, 브라우저의 '추적 거부(GPC)' 신호 */
const off = () => {
  try {
    const n = navigator as Navigator & { globalPrivacyControl?: boolean };
    return n.webdriver || n.globalPrivacyControl === true || /^(localhost|127\.|\[::1\])/.test(location.hostname) || typeof n.sendBeacon !== 'function';
  } catch { return true; }
};

export function funnel() {
  const sent = new Set<EvKey>();
  return (e: EvKey) => {
    if (sent.has(e) || off()) return;
    sent.add(e);
    try { navigator.sendBeacon('/api/ev', JSON.stringify({ e })); } catch { /* 못 보내도 화면은 그대로 */ }
  };
}

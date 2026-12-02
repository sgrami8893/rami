// 막차 시각 글자(2026-12-02). 화면(서버)과 브라우저 계산(kok-dong.ts)이 같이 쓴다
/** 분 → '밤 12:42', '밤 11:05', '새벽 1:02' */
export function clock(m: number) {
  const h = Math.floor(m / 60) % 24, mm = String(m % 60).padStart(2, '0');
  if (h < 5) return `${h === 0 ? '밤 12' : `새벽 ${h}`}:${mm}`;
  return `${h >= 18 ? '밤' : '오후'} ${h > 12 ? h - 12 : h}:${mm}`;
}

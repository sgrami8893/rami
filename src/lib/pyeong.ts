// 면적은 ㎡와 평을 같이(2026-11-30 사용자 '평수는 ㎡랑 평수 같이 보고 싶어'). 법정 단위 ㎡를 앞에, 평은 어림값(1평 = 3.3058㎡, 반올림).
// 지도 알약·필터·건물 이력·면적표가 모두 이 함수를 쓴다(같은 사이트 같은 표기).
export const PY = 3.3058;
export const py = (m2: number) => Math.round(m2 / PY);
/** 59 → '59㎡·18평' */
export const m2py = (m2: number) => `${Math.round(m2)}㎡·${py(m2)}평`;
/** 화면 읽기용: '전용 59제곱미터, 약 18평' */
export const m2pySay = (m2: number) => `${Math.round(m2)}제곱미터, 약 ${py(m2)}평`;
/** 면적표 구간 이름 '40~60㎡' → '40~60㎡ · 12~18평', '20㎡ 이하' → '20㎡ 이하 · 6평 이하' */
export const bandPy = (label: string) => {
  const r = label.match(/^(\d+)~(\d+)㎡$/);
  if (r) return `${label} · ${py(+r[1])}~${py(+r[2])}평`;
  const lo = label.match(/^(\d+)㎡ 이하$/);
  if (lo) return `${label} · ${py(+lo[1])}평 이하`;
  const hi = label.match(/^(\d+)㎡ 초과$/);
  if (hi) return `${label} · ${py(+hi[1])}평 초과`;
  return label;
};

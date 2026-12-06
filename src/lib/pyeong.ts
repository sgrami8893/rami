// 넓이는 평 먼저, ㎡는 작게 괄호(2026-12-05 사용자 '면적도 m2 보다는 평을 우선으로 쓰고싶어').
// 예: '18평(59㎡)'. 1평 = 3.3058㎡. 평은 정수로 반올림, ㎡도 정수로 반올림(공원처럼 큰 넓이는 만㎡).
// 사이트의 넓이 글자는 모두 이 파일 함수로 만든다(설계도 3-7 '넓이는 평 먼저'). 3.3058을 다른 파일에 쓰지 않는다.
// 예외: 법·제도 기준 글(전용 85㎡ 이하 등)과 서류 그대로 보여 주는 예시(등기부 표제부)는 원문이 ㎡라 ㎡ 먼저 두고 평은 괄호.
export const PY = 3.3058;
/** ㎡ → 평(정수 반올림) */
export const py = (m2: number) => Math.round(m2 / PY);
/** 평 → ㎡(정수 반올림) */
export const m2Of = (p: number) => Math.round(p * PY);
const m2t = (m2: number) => `${Math.round(m2).toLocaleString('ko-KR')}㎡`;
/** 59 → '18평(59㎡)' (글자만 넣는 곳) */
export const m2py = (m2: number) => `${py(m2)}평(${m2t(m2)})`;
/** 59 → '18평<small class="kk-m2">(59㎡)</small>' (HTML로 넣는 곳, ㎡는 작게) */
export const m2pyHtml = (m2: number) => `${py(m2)}평<small class="kk-m2">(${m2t(m2)})</small>`;
/** 화면 읽기용: '약 18평, 59제곱미터' */
export const m2pySay = (m2: number) => `약 ${py(m2)}평, ${Math.round(m2)}제곱미터`;
/** 넓이 구간 [lo, hi](㎡, hi null = 끝없음, lo 0 = 처음부터) → '12~18평(40~60㎡)' · '6평 이하(20㎡)' · '26평 넘게(85㎡)' */
export const rangePy = (lo: number, hi: number | null, more = '넘게') =>
  hi === null ? `${py(lo)}평 ${more}(${m2t(lo)})` : lo === 0 ? `${py(hi)}평 이하(${m2t(hi)})` : `${py(lo)}~${py(hi)}평(${lo}~${m2t(hi)})`;
/** 10㎡ 단위로 내린 넓이(20 = 20~29㎡) → '6~9평(20㎡대)', m2=false면 '6~9평' */
export const decadePy = (a: number, m2 = true) => `${py(a)}~${py(a + 10)}평${m2 ? `(${a}㎡대)` : ''}`;
/** 공원 같은 큰 넓이 → '약 3,600평(1.2만㎡)' (평은 100평 단위) */
export const bigPy = (m2: number) => `약 ${(Math.round(m2 / PY / 100) * 100).toLocaleString('ko-KR')}평(${m2 >= 10_000 ? `${(m2 / 10_000).toFixed(1)}만㎡` : m2t(m2)})`;
/** ㎡ 구간 이름 → 평 먼저. '40~60㎡' → '12~18평(40~60㎡)', '20㎡ 이하' → '6평 이하(20㎡)', '85㎡ 초과'·'85㎡ 넘게' → '26평 넘게(85㎡)' */
export const bandPy = (label: string) => {
  const r = label.match(/^(\d+)~(\d+)㎡$/);
  if (r) return rangePy(+r[1], +r[2]);
  const lo = label.match(/^(\d+)㎡ 이하$/);
  if (lo) return rangePy(0, +lo[1]);
  const hi = label.match(/^(\d+)㎡ (초과|넘게|이상)$/);
  if (hi) return rangePy(+hi[1], null, hi[2] === '이상' ? '이상' : '넘게');
  return label;
};
/** 짧은 구간 이름(그래프 칸 아래): '40~60㎡' → '12~18', '20㎡ 이하' → '6↓', '85㎡ 초과' → '26↑' (단위 '평'은 제목에) */
export const bandPyShort = (label: string) => {
  const r = label.match(/^(\d+)~(\d+)㎡$/);
  if (r) return `${py(+r[1])}~${py(+r[2])}`;
  const lo = label.match(/^(\d+)㎡ 이하$/);
  if (lo) return `${py(+lo[1])}↓`;
  const hi = label.match(/^(\d+)㎡ (초과|넘게|이상)$/);
  if (hi) return `${py(+hi[1])}↑`;
  return label;
};
/** 내 집 넓이 띠 다섯 칸(우리 동네 '내 월세'·새 계약 줄이 같이 씀). 자료 띠는 ㎡ 경계(20·40·60·85), 글자는 평 먼저 */
export const AREA_BAND_PY = ['20㎡ 이하', '20~40㎡', '40~60㎡', '60~85㎡', '85㎡ 넘게'].map(bandPy);

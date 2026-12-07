// '임대·청약' 글자 만들기(브라우저 지도 스크립트도 쓰므로 자료 파일을 끌어오지 않는 순수 함수만)
/** 지도 핀 하나(임대 단지 또는 청약 단지) */
export type ApPin = { id: string; nm: string; ll: [number, number]; v: string; s: string; approx?: 1; rows: [string, string][]; note?: string };
/** 목록 한 줄 = 공고 하나. k: r 임대 / a 청약 */
export type ApItem = { k: 'r' | 'a'; id: string; nm: string; where: string; who: string; type: string; b: string; e: string; url: string; price: string; pins: ApPin[]; extra?: string };

export const todayK = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, '');
export const md = (d: string) => (d.length === 8 ? `${Number(d.slice(4, 6))}월 ${Number(d.slice(6))}일` : '');
export const mdShort = (d: string) => (d.length === 8 ? `${Number(d.slice(4, 6))}/${Number(d.slice(6))}` : '');
/** 만원 → '9.8억' · '4,400만' */
export const eok = (man: number) => (man >= 10000 ? `${+(man / 10000).toFixed(1)}억` : `${man.toLocaleString('ko-KR')}만`);
/** 접수 상태 글자: '12월 15일부터' · '12월 16일까지' · '접수 중' */
export const stateOf = (b: string, e: string, t = todayK()) => (b && b > t ? `${md(b)}부터` : e ? `${md(e)}까지` : '접수 중');
export const tagOf = (b: string, e: string, t = todayK()) => (b && b > t ? `${mdShort(b)}부터` : e ? `${mdShort(e)}까지` : '접수 중');

// 지금 신청할 수 있는 무료 프로그램(2026-12-03 사용자 'ㅇㅇ', 동네 소식 칸 대신). 서울시 공공서비스예약(열린데이터광장)에서
// 문화체험·교육 중 접수 중·무료만, 구별로. 시설 대관(테니스장·회의실 등)과 서울형 키즈카페는 '프로그램'이 아니라 뺀다.
// 줄: [이름, 장소, 신청 마감 YYYY-MM-DD, 대상, 예약 주소]
export type ProgRow = [string, string, string, string, string];
export const SEOUL_GU = ['종로구', '중구', '용산구', '성동구', '광진구', '동대문구', '중랑구', '성북구', '강북구', '도봉구', '노원구', '은평구', '서대문구', '마포구', '양천구', '강서구', '구로구', '금천구', '영등포구', '동작구', '관악구', '서초구', '강남구', '송파구', '강동구'];
/** 한 구에 넣을 최대 줄 수(마감 가까운 순) */
export const PER_GU = 40;
const ENT: Record<string, string> = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };
/** '&amp;amp;lt;' 처럼 여러 번 감싼 글자도 풀고, 공백을 하나로 */
export function clean(s: unknown): string {
  let t = String(s ?? '');
  for (let i = 0; i < 4 && /&(amp|lt|gt|quot|#39|nbsp);/.test(t); i++) t = t.replace(/&amp;/g, '&').replace(/&(lt|gt|quot|#39|nbsp);/g, (m) => ENT[m]);
  return t.replace(/\s+/g, ' ').trim();
}
/** 시험용·운영 점검 줄('서비스안정화검증' 등) */
export const isTestRow = (name: string) => /테스트|test|안정화|검증|시범운영|삭제/i.test(name);
export interface RawRow { SVCSTATNM?: string; PAYATNM?: string; MINCLASSNM?: string; SVCNM?: string; PLACENM?: string; RCPTENDDT?: string; USETGTINFO?: string; SVCURL?: string; AREANM?: string }
/** 원자료 → 구별 줄(마감 지난 것·유료·대관·키즈카페·시험 줄 뺌, 같은 이름은 하나) */
export function toProgs(rows: RawRow[], today: string): Record<string, ProgRow[]> {
  const out: Record<string, ProgRow[]> = {}; const seen = new Set<string>();
  for (const r of rows) {
    const gu = clean(r.AREANM), n = clean(r.SVCNM), end = String(r.RCPTENDDT ?? '').slice(0, 10);
    if (!SEOUL_GU.includes(gu) || r.SVCSTATNM !== '접수중' || r.PAYATNM !== '무료' || r.MINCLASSNM === '서울형키즈카페') continue;
    if (!n || isTestRow(n) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || end < today) continue;
    const url = clean(r.SVCURL); if (!/^https:\/\/[a-z0-9.-]+\.seoul\.go\.kr\//.test(url)) continue;
    const k = `${gu}|${n}`; if (seen.has(k)) continue; seen.add(k);
    (out[gu] ??= []).push([n, clean(r.PLACENM).replace(/\s*>\s*/g, ' '), end, clean(r.USETGTINFO).replace(/^제한\s*없음$/, '누구나'), url]);
  }
  for (const g of Object.keys(out)) out[g] = out[g].sort((a, b) => a[2].localeCompare(b[2]) || a[0].localeCompare(b[0], 'ko')).slice(0, PER_GU);
  return out;
}

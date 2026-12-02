// 출퇴근지 15곳 목록만(가벼운 파일). 생활 가이드 글 같은 곳에서 링크를 걸 때 무거운 계산 없이 쓰려고 따로 뺌(2026-12-02 검색 유입).
export type Hub = { slug: string; name: string; st: string; line?: string; about: string };
// 역 이름은 subway.json 이름 그대로(뒤 '역' 없이). about은 제목 아래 한 줄(지역 설명, 판단 없음)
export const HUBS: Hub[] = [
  { slug: 'gangnam', name: '강남역', st: '강남', about: '테헤란로 사무실 거리 시작' },
  { slug: 'yeoksam', name: '역삼역', st: '역삼', about: '테헤란로 가운데' },
  { slug: 'samseong', name: '삼성역', st: '삼성', about: '코엑스·테헤란로 끝' },
  { slug: 'yeouido', name: '여의도역', st: '여의도', about: '금융·방송 회사 거리' },
  { slug: 'gwanghwamun', name: '광화문역', st: '광화문', about: '정부·언론 회사 거리' },
  { slug: 'cityhall', name: '시청역', st: '시청', about: '중구 사무실 거리' },
  { slug: 'euljiro', name: '을지로입구역', st: '을지로입구', about: '을지로·명동 사무실 거리' },
  { slug: 'pangyo', name: '판교역', st: '판교', about: '판교 테크노밸리' },
  { slug: 'gasan', name: '가산디지털단지역', st: '가산디지털단지', about: 'G밸리 가산 쪽' },
  { slug: 'guro', name: '구로디지털단지역', st: '구로디지털단지', about: 'G밸리 구로 쪽' },
  { slug: 'magok', name: '마곡나루역', st: '마곡나루', about: '마곡 연구 단지' },
  { slug: 'dmc', name: '디지털미디어시티역', st: '디지털미디어시티', about: '상암 방송·미디어 단지' },
  { slug: 'seongsu', name: '성수역', st: '성수', about: '성수 사무실·공장 거리' },
  { slug: 'jamsil', name: '잠실역', st: '잠실', about: '잠실 사무실·상가' },
  { slug: 'gwacheon', name: '정부과천청사역', st: '정부과천청사', about: '과천 정부청사' },
];
/** 글 안 링크 한 줄: <a>강남역</a>·<a>역삼역</a>… */
export const hubLinksHtml = (): string => HUBS.map((h) => `<a href="/kok/to/${h.slug}/">${h.name.replace(/역$/, '')}</a>`).join('·');

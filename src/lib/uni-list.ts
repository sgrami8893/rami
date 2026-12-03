// 대학 통학 페이지 목록(2026-12-03 새내기 대학생·부모 공략, 사용자 '1월까지 기다릴 이유가 있나' → 바로).
// 출퇴근지 페이지와 같은 틀: 학교에서 가장 가까운 지하철역을 기준으로 대중교통 45분 안 동네(commute-hubs.ts hubRows).
// 역이 학교 정문에서 멀어 '역 기준'이 틀린 말이 되는 학교(국민대·상명대·아주대 등)는 넣지 않았다.
// dorm = 기숙사 자료(src/data/dorm.json, 한국사학진흥재단)의 [학교 이름, 캠퍼스 이름 앞부분]. 없으면 기숙사 줄을 숨긴다.
import type { Hub } from './commute-hub-list.ts';
// camp = 캠퍼스가 있는 법정동(본관 주소 기준). 역에서 재면 캠퍼스 바로 옆 동이 멀게 나와서(버그 86) 이 동은 맨 위에 '캠퍼스 있는 동'으로
export type Uni = Hub & { short: string; dorm?: [string, string]; camp?: string };
export const UNIS: Uni[] = [
  { slug: 'snu', name: '서울대학교', short: '서울대', st: '서울대입구', about: '관악캠퍼스', dorm: ['서울대학교', '본교(관악)'], camp: '신림동' },
  { slug: 'yonsei', name: '연세대학교', short: '연세대', st: '신촌', line: '2호선', about: '신촌캠퍼스', dorm: ['연세대학교', '본교(신촌)'], camp: '신촌동' },
  { slug: 'korea', name: '고려대학교', short: '고려대', st: '안암', about: '안암캠퍼스', dorm: ['고려대학교', '본교'], camp: '안암동5가' },
  { slug: 'sogang', name: '서강대학교', short: '서강대', st: '대흥', about: '신촌캠퍼스', dorm: ['서강대학교', '본교'], camp: '신수동' },
  { slug: 'skku', name: '성균관대학교 인문사회과학캠퍼스', short: '성균관대(명륜)', st: '혜화', about: '서울 명륜동', dorm: ['성균관대학교', '인문사회'], camp: '명륜3가' },
  { slug: 'skku-suwon', name: '성균관대학교 자연과학캠퍼스', short: '성균관대(율전)', st: '성균관대', about: '수원 율전동', dorm: ['성균관대학교', '자연과학'], camp: '천천동' },
  { slug: 'hanyang', name: '한양대학교', short: '한양대', st: '한양대', about: '서울캠퍼스', dorm: ['한양대학교', '본교'], camp: '행당동' },
  { slug: 'hanyang-erica', name: '한양대학교 ERICA', short: '한양대 ERICA', st: '한대앞', about: '안산캠퍼스', dorm: ['한양대학교', '분교'], camp: '사동' },
  { slug: 'cau', name: '중앙대학교', short: '중앙대', st: '흑석', about: '서울캠퍼스', dorm: ['중앙대학교', '본교'], camp: '흑석동' },
  { slug: 'khu', name: '경희대학교', short: '경희대', st: '회기', about: '서울캠퍼스', dorm: ['경희대학교', '본교'], camp: '회기동' },
  { slug: 'khu-global', name: '경희대학교 국제캠퍼스', short: '경희대 국제', st: '영통', about: '용인 서천동', dorm: ['경희대학교', '국제'], camp: '서천동' },
  { slug: 'hufs', name: '한국외국어대학교', short: '한국외대', st: '외대앞', about: '서울캠퍼스', dorm: ['한국외국어대학교', '본교'], camp: '이문동' },
  { slug: 'konkuk', name: '건국대학교', short: '건국대', st: '건대입구', about: '서울캠퍼스', dorm: ['건국대학교', '본교'], camp: '화양동' },
  { slug: 'dongguk', name: '동국대학교', short: '동국대', st: '동대입구', about: '서울캠퍼스', dorm: ['동국대학교', '본교'], camp: '필동3가' },
  { slug: 'hongik', name: '홍익대학교', short: '홍익대', st: '홍대입구', about: '서울캠퍼스', dorm: ['홍익대학교', '본교'], camp: '상수동' },
  { slug: 'ewha', name: '이화여자대학교', short: '이화여대', st: '이대', about: '신촌캠퍼스', dorm: ['이화여자대학교', '본교'], camp: '대현동' },
  { slug: 'sookmyung', name: '숙명여자대학교', short: '숙명여대', st: '숙대입구', about: '청파동', dorm: ['숙명여자대학교', '본교'], camp: '청파동2가' },
  { slug: 'soongsil', name: '숭실대학교', short: '숭실대', st: '숭실대입구', about: '상도동', dorm: ['숭실대학교', '본교'], camp: '상도동' },
  { slug: 'sejong', name: '세종대학교', short: '세종대', st: '어린이대공원', about: '군자동', dorm: ['세종대학교', '본교'], camp: '군자동' },
  { slug: 'kw', name: '광운대학교', short: '광운대', st: '광운대', about: '월계동', dorm: ['광운대학교', '본교'], camp: '월계동' },
  { slug: 'seoultech', name: '서울과학기술대학교', short: '서울과기대', st: '공릉', about: '공릉동', dorm: ['서울과학기술대학교', '본교'], camp: '공릉동' },
  { slug: 'sungshin', name: '성신여자대학교', short: '성신여대', st: '성신여대입구', about: '돈암동', dorm: ['성신여자대학교', '본교'], camp: '동선동3가' },
  { slug: 'duksung', name: '덕성여자대학교', short: '덕성여대', st: '쌍문', about: '쌍문동', dorm: ['덕성여자대학교', '쌍문'], camp: '쌍문동' },
  { slug: 'dongduk', name: '동덕여자대학교', short: '동덕여대', st: '월곡', about: '월곡동', dorm: ['동덕여자대학교', '본교'], camp: '하월곡동' },
  { slug: 'swu', name: '서울여자대학교', short: '서울여대', st: '화랑대', about: '공릉동', dorm: ['서울여자대학교', '본교'], camp: '공릉동' },
  { slug: 'hansung', name: '한성대학교', short: '한성대', st: '한성대입구', about: '삼선동', dorm: ['한성대학교', '본교'], camp: '삼선동2가' },
  { slug: 'catholic', name: '가톨릭대학교 성심교정', short: '가톨릭대', st: '역곡', about: '부천 역곡동', dorm: ['가톨릭대학교', '성심'], camp: '역곡동' },
  { slug: 'inha', name: '인하대학교', short: '인하대', st: '인하대', about: '인천 용현동', dorm: ['인하대학교', '본교'], camp: '용현동' },
  { slug: 'inu', name: '인천대학교', short: '인천대', st: '인천대입구', about: '송도캠퍼스', dorm: ['인천대학교', '본교'], camp: '송도동' },
  { slug: 'dankook', name: '단국대학교 죽전캠퍼스', short: '단국대', st: '죽전', about: '용인 죽전동', dorm: ['단국대학교', '본교(죽전)'], camp: '죽전동' },
  { slug: 'gachon', name: '가천대학교 글로벌캠퍼스', short: '가천대', st: '가천대', about: '성남 복정동', dorm: ['가천대학교', '성남'], camp: '복정동' },
];

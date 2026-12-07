// 자료 등록표(2026-12-01 사용자 원칙: "쓰는 모든 데이터는 갱신 방안을 마련해야 한다").
// 사이트가 쓰는 src/data 의 모든 파일은 여기 한 항목에 속해야 한다. 매주 '자료 신선도 점검'(scripts/data-freshness.ts)이
// 이 표를 읽어 (1) 오래된 자료 (2) 등록 안 된 새 파일 (3) 다가오는 키 만료를 이슈 하나로 알린다. 사람용 설명은 docs/data-sources.md.
// 새 자료를 넣으면: 여기 한 항목 + docs/data-sources.md 표에 한 줄.

export type Mode = 'auto' | 'pc' | 'deadline';

export interface Ctx {
  /** 오늘(한국 시각) YYYY-MM-DD */
  today: string;
  /** 저장소 기준 상대 경로의 JSON(없거나 깨지면 null) */
  json: (path: string) => any;
  /** 그 경로(파일·폴더)를 마지막으로 바꾼 커밋 날짜 YYYY-MM-DD(없으면 null) */
  gitDate: (path: string) => string | null;
  exists: (path: string) => boolean;
}

export interface Source {
  id: string;
  name: string;
  /** 이 항목에 속한 src/data 경로. '/'로 끝나면 폴더 전체 */
  files: string[];
  /** 원천과 원천 갱신 주기(사람용) */
  origin: string;
  cycle: string;
  mode: Mode;
  /** auto: 어느 워크플로가 언제 / pc: 사용자가 할 일(명령 하나로) */
  how: string;
  /** 이 날수보다 오래되면 알린다 */
  maxAgeDays?: number;
  /** 자료 기준일(보고서 값 등). 없으면 files 중 가장 최근 커밋 날짜 */
  asOf?: (c: Ctx) => string | null;
  /** 나이와 별개로 알릴 것(문장) */
  extra?: (c: Ctx) => string[];
}

const d10 = (s: unknown) => (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null);
/** 한국 시각 오늘 */
export const kstToday = (now = new Date()) => new Date(now.getTime() + 9 * 3600e3).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400e3);
const ym = (today: string, back: number) => { const d = new Date(`${today.slice(0, 7)}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - back); return d.toISOString().slice(0, 7); };

const PC_PULL = 'PC에서 Documents\\rami 폴더: git pull → ';

export const SOURCES: Source[] = [
  // ───── 자동(GitHub Actions) ─────
  {
    id: 'rent', name: '전월세 실거래(빌라·오피스텔·아파트·원룸)',
    files: ['src/data/rent-stats.json', 'src/data/rent.report.json', 'src/data/rent-buildings/', 'src/data/rent-house-trend.json', 'src/data/rent-house-hist.json'],
    origin: '국토교통부 실거래가 공개시스템 API(공공데이터포털)', cycle: '매일(신고 기한 30일)',
    mode: 'auto', how: "data-refresh.yml 월·목 04:17 — 최근 3개월 새로, 나머지는 캐시", maxAgeDays: 10,
    asOf: (c) => d10(c.json('src/data/rent.report.json')?.fetchedAt),
    extra: (c) => {
      const r = c.json('src/data/rent.report.json'); const out: string[] = [];
      const end = r?.period?.[1];
      if (end && end < ym(c.today, 2)) out.push(`전월세 기간 끝이 ${end}예요(지금보다 2달 넘게 뒤처짐)`);
      if (r?.unknownRegion > 0) out.push(`전월세 지역을 못 알아본 거래 ${r.unknownRegion}건 → 행정구역 경계를 새로 받을 때가 됐을 수 있어요`);
      return out;
    },
  },
  {
    id: 'rent-coords', name: '전월세 건물 좌표(새 건물)',
    files: [],
    origin: '행정안전부 주소정보 내비게이션용DB(juso.go.kr, 해외 접속 불가)', cycle: '매월',
    mode: 'pc', how: `${PC_PULL}npm run pc-refresh (내비게이션용DB가 .cache\\juso 에 있으면 좌표를 채워요)`,
    extra: (c) => {
      const b = c.json('src/data/rent.report.json')?.buildings;
      if (!b?.buildings) return [];
      const r = b.located / b.buildings;
      return r < 0.97 ? [`좌표 없는 전월세 건물이 ${(100 - r * 100).toFixed(1)}%(${(b.buildings - b.located).toLocaleString('ko-KR')}곳)예요 → PC에서 좌표 채우기`] : [];
    },
  },
  {
    id: 'sale', name: '매매 실거래(전세가율)',
    files: ['src/data/sale-buildings/', 'src/data/sale.report.json'],
    origin: '국토교통부 실거래가 매매 API 3종(공공데이터포털)', cycle: '매일(신고 기한 30일)',
    mode: 'auto', how: 'data-refresh.yml 월·목 04:17', maxAgeDays: 10,
    asOf: (c) => d10(c.json('src/data/sale.report.json')?.fetchedAt),
  },
  {
    id: 'parking', name: '공영주차장',
    files: ['src/data/parking.json', 'src/data/parking.report.json'],
    origin: '전국주차장정보표준데이터 API(공공데이터포털)', cycle: '지자체가 수시로(표준데이터 분기쯤)',
    mode: 'auto', how: 'data-refresh.yml 월·목 04:17', maxAgeDays: 10,
    asOf: (c) => d10(c.json('src/data/parking.report.json')?.fetchedAt),
  },
  {
    id: 'bld-reg', name: '건물 정보(건축물대장 표제부)',
    files: ['src/data/bld-reg/', 'src/data/bld-reg.report.json'],
    origin: '국토교통부 건축HUB 건축물대장 — 대용량 통째 파일(매달 20일, hub.go.kr) + API(공공데이터포털)', cycle: '매월(통째 파일), 수시(API)',
    mode: 'auto', how: '달마다 PC: hub.go.kr 대용량 데이터 제공 → 건축물대장 표제부·총괄표제부 zip을 .cache\\inbox 에 넣고 npm run pc-refresh. 그 사이 새 건물은 bld-reg.yml 매일 02:37 API가 채움', maxAgeDays: 4,
    asOf: (c) => d10(c.json('src/data/bld-reg.report.json')?.updated),
    // 통째 파일은 매달 20일에 지난달 자료가 나온다 → 마지막으로 넣은 지 45일 넘으면 PC 일로 알림(2026-12-07)
    // API 날짜만 보면 놓친다: 받기가 50~60번 부르고 빨간불로 끝나도 report는 매일 저장돼 '갱신됨'으로 보였다(2026-12-03~06, 2.7%에서 6일 멈춤)
    extra: (c) => {
      const out: string[] = [];
      const r = c.json('src/data/bld-reg.report.json');
      const at = d10(r?.file?.at);
      if (!at) out.push('건물 정보가 아직 통째 파일로 채워지지 않았어요 → hub.go.kr 대용량 데이터 제공에서 건축물대장 표제부·총괄표제부를 받아 .cache\\inbox 에 넣고 npm run pc-refresh');
      else if (daysBetween(at, c.today) > 45) out.push(`건물 정보 통째 파일을 넣은 지 ${daysBetween(at, c.today)}일 — 새 달 파일(매달 20일)을 받아 npm run pc-refresh`);
      const run = r?.lastRun;
      if (r && run && (r.coverage ?? 0) < 0.95 && run.calls !== undefined && (run.got ?? 0) < 500) {
        const why = run.stopped ? `멈춤: ${run.stopped}` : '멈춤 이유 없음(빨간불로 끝났을 수 있어요)';
        out.push(`지난 API 실행에 ${run.got ?? 0}곳만 받았어요(호출 ${run.calls ?? 0}번, ${why}) → 받은 비율 ${((r.coverage ?? 0) * 100).toFixed(1)}%에서 안 늘고 있어요. Actions '건물 정보 받기' 기록 확인`);
      }
      return out;
    },
  },
  {
    id: 'life-api', name: '생활 자료(인구·나이대·약국·밤·주말 병원)',
    files: ['src/data/life/pop.json', 'src/data/life/age.json', 'src/data/life/pharmacy.json', 'src/data/life/clinic.json', 'src/data/life/sports.json', 'src/data/life.report.json'],
    origin: '행안부 주민등록 인구·세대(15108071)·나이대(15108074), 국립중앙의료원 약국(15000576)·병·의원(15000736)', cycle: '매월(월말 기준, 다음 달 초 공개)',
    mode: 'auto', how: 'life-data.yml 매달 15일 03:47', maxAgeDays: 40,
    asOf: (c) => { const r = c.json('src/data/life.report.json'); return [r?.pop?.at, r?.pharm?.at, r?.clinic?.at, r?.sports?.at].map(d10).filter(Boolean).sort()[0] ?? null; },
    extra: (c) => {
      const r = c.json('src/data/life.report.json'); const out: string[] = [];
      for (const [k, n] of [['pop', '인구'], ['pharm', '약국'], ['clinic', '병원'], ['sports', '체육관·수영장']] as const) {
        const e = r?.[`${k}Error`];
        if (e && (!r?.[k]?.at || d10(e.at)! >= r[k].at)) out.push(`${n} 자료를 마지막으로 받을 때 오류: ${e.msg}`);
      }
      return out;
    },
  },
  {
    id: 'tour', name: '동네 둘러보기(공원·볼거리, 2026-12-03 시장·축제 뺌)',
    files: ['src/data/life/tour.json', 'src/data/tour.report.json'],
    origin: '전국도시공원정보표준데이터(15012890), 한국관광공사 국문 관광정보 TourAPI(15101578)', cycle: '수시',
    mode: 'auto', how: 'tour-data.yml 매주 월 05:23', maxAgeDays: 10,
    asOf: (c) => d10(c.json('src/data/life/tour.json')?.at),
    extra: (c) => {
      const r = c.json('src/data/tour.report.json'); const out: string[] = [];
      if (!c.exists('src/data/life/tour.json')) return ['동네 둘러보기 자료가 아직 없어요 → 공공데이터포털에서 4가지 활용신청 뒤 tour-data.yml 실행'];
      for (const [k, n] of [['park', '도시공원'], ['sight', '관광공사 볼거리']] as const) {
        const e = r?.[`${k}Error`];
        if (e && (!r?.[k]?.at || d10(e.at)! >= r[k].at)) out.push(`${n} 자료를 마지막으로 받을 때 오류: ${e.msg}`);
      }
      return out;
    },
  },
  {
    id: 'streams', name: '천 물길(걸어서 둘러보기 산책·러닝)',
    files: ['src/data/life/streams.json'],
    origin: 'OpenStreetMap(© OpenStreetMap 기여자, ODbL) — Geofabrik 한국 파일', cycle: '수시(물길은 거의 안 바뀜)',
    mode: 'auto', how: 'stream-data.yml 매달 1일 06:41', maxAgeDays: 45,
    asOf: (c) => d10(c.json('src/data/life/streams.json')?.at),
  },
  {
    id: 'parks', name: '공원 경계(동 화면 걸어서 10분·산책길)',
    files: ['src/data/life/parks.json'],
    origin: 'OpenStreetMap(© OpenStreetMap 기여자, ODbL) — Geofabrik 한국 파일 leisure=park', cycle: '수시(공원은 거의 안 바뀜)',
    mode: 'auto', how: 'stream-data.yml 매달 1일 06:41', maxAgeDays: 45,
    asOf: (c) => d10(c.json('src/data/life/parks.json')?.at),
  },
  {
    id: 'night', name: '건물 창밖·밤길(지상 철길·큰 도로 거리, 200m 안 유흥·단란주점 수)',
    files: ['src/data/life/night.json'],
    origin: 'OpenStreetMap(© OpenStreetMap 기여자, ODbL) — Geofabrik 한국 파일, 행정안전부 식품 유흥주점영업(15154890)·단란주점영업(15154883) 조회서비스', cycle: '수시(철길·도로), 매일(인허가)',
    mode: 'auto', how: 'night-data.yml 매달 3일 05:23', maxAgeDays: 45,
    asOf: (c) => d10(c.json('src/data/life/night.json')?.barsAt || c.json('src/data/life/night.json')?.at),
  },
  {
    id: 'rent-new', name: '동마다 새로 올라온 전월세 계약(최근 8일, 2026-12-03)',
    files: ['src/data/rent-new.json'],
    origin: '국토교통부 실거래가 공개시스템 API(공공데이터포털) — 이번 달·지난달을 전날 받은 것과 견줌', cycle: '매일',
    mode: 'auto', how: 'rent-new.yml 매일 00:47', maxAgeDays: 4,
    asOf: (c) => d10(c.json('src/data/rent-new.json')?.at),
  },
  {
    id: 'programs', name: '지금 신청할 수 있는 무료 프로그램(서울, 2026-12-03)',
    files: ['src/data/life/programs.json'],
    origin: '서울 열린데이터광장 공공서비스예약(문화체험·교육, SEOUL_KEY)', cycle: '수시(접수 시작·마감)',
    mode: 'auto', how: 'programs-data.yml 매주 월 05:43', maxAgeDays: 10,
    asOf: (c) => d10(c.json('src/data/life/programs.json')?.at),
  },
  {
    id: 'shops', name: '생활 가게(편의점·마트·코인빨래방·헬스장·카페·소아과·동물병원·도서관·따릉이·밤 아이 진료)',
    files: ['src/data/life/shops.json'],
    origin: '소상공인시장진흥공단 상가(상권)정보 API, 건강보험심사평가원 병원정보서비스(공공데이터포털)', cycle: '분기(상가정보), 수시(병원)',
    mode: 'auto', how: 'shop-data.yml 매달 5일 06:13', maxAgeDays: 40,
    asOf: (c) => d10(c.json('src/data/life/shops.json')?.at),
  },
  {
    id: 'dorm', name: '대학 기숙사 수용 현황(대학 통학 페이지)',
    files: ['src/data/dorm.json'],
    origin: '한국사학진흥재단 대학별 기숙사 수용 현황 조회 서비스(공공데이터포털 15161344)', cycle: '매년(조사년도)',
    mode: 'auto', how: 'dorm-data.yml 매달 7일 06:41', maxAgeDays: 40,
    asOf: (c) => d10(c.json('src/data/dorm.json')?.at),
  },
  {
    id: 'schools', name: '초·중학교 위치·학급당 학생 수(동 화면 아이 학교, 개선 32)',
    files: ['src/data/life/schools.json'],
    origin: '학교알리미 공시 Open API(학교기본정보·학년별 학급별 학생수, 키 SCHOOLINFO_KEY)', cycle: '매년(5월쯤 공시)',
    mode: 'auto', how: 'school-data.yml 매달 5일 06:11', maxAgeDays: 40,
    asOf: (c) => d10(c.json('src/data/life/schools.json')?.at),
  },
  {
    id: 'kinders', name: '유치원 위치(동 화면 아이가 있다면, 개선 11)',
    files: ['src/data/life/kinders.json'],
    origin: '유치원알리미 공시 Open API 일반현황(basicInfo2, 키 KINDER_KEY)', cycle: '매년(4·10월쯤 공시)',
    mode: 'auto', how: 'kinder-data.yml 매달 5일 06:23', maxAgeDays: 40,
    asOf: (c) => d10(c.json('src/data/life/kinders.json')?.at),
  },
  {
    id: 'youth', name: '청년 주거 지원 정책(동 화면 청년이라면)',
    files: ['src/data/youth.json'],
    origin: '온통청년 청년정책 오픈API(한국고용정보원, 키 YOUTH_KEY)', cycle: '수시(정책 등록·수정)',
    mode: 'auto', how: 'youth-data.yml 매주 월 05:43', maxAgeDays: 14,
    asOf: (c) => d10(c.json('src/data/youth.json')?.at),
  },
  {
    id: 'waste-fee', name: '대형폐기물 수수료(이사 차례 버릴 큰 짐, 2026-12-04)',
    files: ['src/data/life/waste-fee.json'],
    origin: '공공데이터포털 전국대형폐기물수거수수료정보표준데이터(키 DATA_GO_KR_KEY)', cycle: '수시(구마다 고칠 때)',
    mode: 'auto', how: 'waste-fee-data.yml 매달 6일 06:33(신고 링크는 src/lib/waste-links.ts 손으로, 빠지면 waste-links.test.ts가 잡음)', maxAgeDays: 40,
    asOf: (c) => d10(c.json('src/data/life/waste-fee.json')?.at),
  },
  {
    id: 'childcare', name: '어린이집 위치(동 화면 아이가 있다면, 개선 11)',
    files: ['src/data/life/childcare.json'],
    origin: '어린이집정보공개포털 어린이집 기본정보 조회 Open API(키 CHILDCARE_KEY)', cycle: '수시(인가·폐지)',
    mode: 'auto', how: 'childcare-data.yml 매달 5일 06:29', maxAgeDays: 40,
    asOf: (c) => d10(c.json('src/data/life/childcare.json')?.at),
  },
  {
    id: 'er', name: '응급실(동 화면 아플 때, 개선 10)',
    files: ['src/data/life/er.json'],
    origin: '국립중앙의료원 전국 병·의원 찾기 서비스(공공데이터포털 15000736, 응급실 운영 여부)', cycle: '수시(지정 변경)',
    mode: 'auto', how: 'er-data.yml 매달 6일 05:51', maxAgeDays: 40,
    asOf: (c) => d10(c.json('src/data/life/er.json')?.at),
  },
  {
    id: 'pubrent', name: '공공임대 단지·접수 중 공고(전월세 지도 공공임대 칩)',
    files: ['src/data/pubrent.json'],
    origin: '국토교통부 마이홈포털 공공임대주택 단지정보(15110581)·공공주택 모집공고(15108420), 키 DATA_GO_KR_KEY', cycle: '수시(공고는 매일)',
    mode: 'auto', how: 'pubrent-data.yml 매일 01:57, 좌표 없는 단지는 PC npm run geo-pubrent', maxAgeDays: 4,
    asOf: (c) => d10(c.json('src/data/pubrent.json')?.at),
  },
  {
    id: 'apply', name: '청약(분양) 접수 전·접수 중 공고(임대·청약 화면)',
    files: ['src/data/apply.json'],
    origin: '한국부동산원 청약홈 분양정보 조회 서비스(15098547), 키 DATA_GO_KR_KEY', cycle: '수시(공고는 매일)',
    mode: 'auto', how: 'pubrent-data.yml 매일 01:57(공공임대와 함께, scripts/fetch-apply.ts). 좌표는 공급 위치 주소 → 실거래 건물 좌표, 없으면 법정동 가운데', maxAgeDays: 4,
    asOf: (c) => d10(c.json('src/data/apply.json')?.at),
  },
  {
    id: 'holidays', name: '공휴일(영업 중 표시)',
    files: ['src/data/holidays.json'],
    origin: '한국천문연구원 특일 정보 API(공공데이터포털 15012690)', cycle: '연 1회(6월 월력요항) + 임시공휴일 수시',
    mode: 'auto', how: 'data-freshness.yml 매주 수요일 — 올해·내년 공휴일 받기(활용신청 필요)',
    extra: (c) => {
      const h = c.json('src/data/holidays.json') ?? {};
      const y = Number(c.today.slice(0, 4)); const out: string[] = [];
      if (!h[String(y)]) out.push(`공휴일 목록에 올해(${y}) 자료가 없어요`);
      if (c.today.slice(5) >= '09-01' && !h[String(y + 1)]?.length) out.push(`공휴일 목록에 내년(${y + 1}) 자료가 없어요`);
      return out;
    },
  },

  // ───── PC(국내 접속 필요 또는 내려받은 파일) ─────
  {
    id: 'kiosks', name: '무인민원발급기',
    files: ['src/data/kiosks.json', 'src/data/kiosks.report.json', 'src/data/region-stats.json'],
    origin: '지방행정 인허가(localdata.go.kr) 무인민원발급기 CSV 2개(해외 접속 불가)', cycle: '매일(지자체 입력)',
    mode: 'pc', how: '멈춤 — 2026-12-03 사용자 "요즘 무인발급기를 쓰냐"로 페이지를 뺐어요(옛 주소는 첫 화면으로). 더 받지 않아요',
  },
  {
    id: 'kiosk-geo', name: '무인민원발급기 좌표',
    files: ['src/data/kiosk-geo.json'],
    origin: '주소정보 내비게이션용DB로 도로명주소 → 좌표', cycle: '발급기 자료를 새로 받을 때',
    mode: 'pc', how: '멈춤(2026-12-03 무인발급기 페이지 뺌)',
    extra: (c) => {
      const k = c.json('src/data/kiosks.json'), g = c.json('src/data/kiosk-geo.json');
      if (!Array.isArray(k) || !g) return [];
      const miss = new Set(k.filter((x: any) => !x.lat && x.roadAddress && !g[x.roadAddress]).map((x: any) => x.roadAddress)).size;
      return miss < 0 ? [] : []; // 2026-12-03 페이지를 빼서 좌표 알림도 멈춤
    },
  },
  {
    id: 'parking-geo', name: '공영주차장 좌표(원천에 좌표 없는 곳)',
    files: ['src/data/parking-geo.json'],
    origin: '주소정보 내비게이션용DB로 도로명주소 → 좌표', cycle: '주차장 자료에 좌표 없는 곳이 생길 때',
    mode: 'pc', how: `${PC_PULL}npm run pc-refresh`,
    extra: (c) => {
      const p = c.json('src/data/parking.json'), g = c.json('src/data/parking-geo.json') ?? {};
      if (!Array.isArray(p)) return [];
      // 키는 src/lib/parking.ts 와 같게: 도로명주소, 없으면 지번주소
      const key = (x: any) => x.roadAddress || x.jibunAddress || '';
      const miss = new Set(p.filter((x: any) => x.lat === null && key(x) && !g[key(x)]).map(key)).size;
      return miss >= 10 ? [`지도에 안 보이는 주차장(좌표 없음)이 ${miss}곳이에요 → PC에서 좌표 채우기`] : [];
    },
  },
  {
    id: 'toilet', name: '공중화장실',
    files: ['src/data/life/toilet.json'],
    origin: '행정안전부 공중화장실 정보(공공데이터포털 15012892, 시·도별 CSV)', cycle: '연 1회쯤(지자체 갱신)',
    mode: 'pc', how: `공공데이터포털에서 서울·경기·인천 CSV를 받아 .cache\\inbox 에 넣고 ${PC_PULL}npm run pc-refresh`, maxAgeDays: 200,
    asOf: (c) => d10(c.json('src/data/life/toilet.json')?.base),
  },
  {
    id: 'cctv', name: '밤길 CCTV(전월세 지도 생활 편의)',
    files: ['src/data/cctv.json'],
    origin: '행정안전부 전국CCTV표준데이터(공공데이터포털 15013094, 시·도별 CSV, 생활방범·다목적만)', cycle: '수시(지자체 갱신)',
    mode: 'pc', how: `공공데이터포털에서 서울·경기·인천 CCTV CSV를 받아 .cache\\inbox 에 넣고 ${PC_PULL}npm run pc-refresh (또는 채팅에 올리면 npm run build-cctv)`, maxAgeDays: 400,
    asOf: (c) => d10(c.json('src/data/cctv.json')?.base),
  },
  {
    id: 'toilet-geo', name: '공중화장실 좌표',
    files: ['src/data/life/toilet-geo.json'],
    origin: '주소정보 내비게이션용DB로 주소 → 좌표', cycle: '화장실 자료를 새로 받을 때',
    mode: 'pc', how: `${PC_PULL}npm run pc-refresh`,
    extra: (c) => (c.exists('src/data/life/toilet.json') && !c.exists('src/data/life/toilet-geo.json') ? ['공중화장실 좌표 파일(toilet-geo.json)이 아직 없어요 → PC에서 좌표 채우기'] : []),
  },
  {
    id: 'boundaries', name: '행정구역 경계(시도·시군구·법정동·행정동 연결)',
    files: ['src/data/geo/'],
    origin: '행정안전부 도로명주소 구역의 도형 전체분(juso.go.kr SHP, 해외 접속 불가)', cycle: '매월(행정구역 개편은 보통 1월·7월)',
    mode: 'pc', how: 'juso.go.kr에서 구역의 도형(서울·경기·인천)을 받아 python3 scripts/geo/build-boundaries.py → build-hdong.py (README 경계 갱신)', maxAgeDays: 365,
  },
  {
    id: 'subway', name: '지하철 노선·역(출퇴근 시간)',
    files: ['src/data/subway.json'],
    origin: '서울교통공사 역간거리·소요시간(15057802 CSV) + 전국 도시철도역사정보 표준데이터(15013205)', cycle: '역사정보 반기, 역간거리는 개통·개편 때',
    mode: 'pc', how: '공공데이터포털에서 두 파일을 받아 scripts/geo/subway-src 에 넣고 python3 scripts/geo/build-subway.py', maxAgeDays: 200,
  },
  {
    id: 'elev', name: '역까지 오르막(땅 높이)',
    files: ['src/data/elev.json'],
    origin: 'Copernicus DEM GLO-30(30m 땅 높이, 무료·출처 표시) + subway.json 역 + rent-buildings 건물 좌표', cycle: '땅 높이는 거의 안 바뀜. 역·건물이 바뀔 때 다시 계산',
    mode: 'pc', how: 'pip install numpy tifffile imagecodecs → python3 scripts/geo/build-elev.py (지하철 자료를 새로 만든 뒤, 또는 반년에 한 번)', maxAgeDays: 200,
    asOf: (c) => d10(c.json('src/data/elev.json')?.at),
  },
  {
    id: 'loan', name: '전세대출 금리표(나라 버팀목, 전세대출 이자 계산)',
    files: ['src/data/loan/'],
    origin: '주택도시기금(국토교통부) 버팀목·청년전용·신혼부부전용 전세자금대출 금리표', cycle: '고시 바뀔 때(해에 한두 번)',
    mode: 'pc', how: 'npm run pc-refresh (공식 페이지와 맞춰 보고 맞으면 checked를 채움 → src/data/loan/rates.json 올리기)', maxAgeDays: 120,
    asOf: (c) => d10(c.json('src/data/loan/rates.json')?.checked),
    extra: (c) => (c.json('src/data/loan/rates.json')?.checked ? [] : ['전세대출 금리표를 아직 공식 페이지와 맞춰 보지 않아 사이트에 안 보여요 → PC에서 npm run pc-refresh']),
  },
  {
    id: 'lasttrain', name: '지하철 막차(열차 시각표)',
    files: ['src/data/lasttrain.json', 'src/data/late.json'],
    origin: '철도산업정보센터 열차별 운행시각표 OpenAPI(도시·광역철도, 저작권표시) + subway.json 역', cycle: '개편 때(분기·반기)',
    mode: 'auto', how: 'subway-time.yml 1·4·7·10월 3일 04:53(센터 요청대로 한 번에 모아 받기)', maxAgeDays: 100,
    asOf: (c) => d10(c.json('src/data/lasttrain.json')?.at),
  },
  {
    id: 'bus', name: '버스 노선·정류장(출퇴근 시간)',
    files: ['src/data/bus.json'],
    origin: '서울특별시 노선정보조회 서비스(15000193, 공공누리 1유형) + 국토교통부 TAGO 버스노선정보(15098529, 경기·인천)', cycle: '매월(노선 개편 수시)',
    mode: 'auto', how: 'bus-data.yml 매주 토 03:37(한 번에 75분, 받은 지 25일 넘은 노선을 오래된 것부터 다시 받음)', maxAgeDays: 45,
    asOf: (c) => d10(c.json('src/data/bus.json')?.at),
  },
  {
    id: 'crowd', name: '출근길 붐빔(지하철 혼잡도)',
    files: ['src/data/crowd.json'],
    origin: '서울교통공사 지하철 혼잡도(공공데이터포털 15071311 odcloud, 1~8호선, 30분 칸) + subway.json 역', cycle: '분기',
    mode: 'auto', how: 'subway-crowd.yml 2·5·8·11월 15일 05:23(최신 파일 골라 받기 → build-crowd.py)', maxAgeDays: 200,
    asOf: (c) => { const a = String(c.json('src/data/crowd.json')?.at ?? ''); return a.length === 8 ? `${a.slice(0, 4)}-${a.slice(4, 6)}-${a.slice(6)}` : null; },
  },
  {
    id: 'outlines', name: '건물 외곽선·아파트 단지 경계',
    files: ['src/data/rent-outlines/', 'src/data/rent-outlines.report.json'],
    origin: '행정안전부 도로명주소 건물 도형(juso.go.kr SHP, 해외 접속 불가)', cycle: '매월',
    mode: 'pc', how: 'juso.go.kr에서 건물 도형(서울·경기·인천)을 받아 python3 scripts/geo/build-outlines.py <폴더>', maxAgeDays: 180,
    asOf: (c) => d10(c.json('src/data/rent-outlines.report.json')?.generatedAt),
  },

  // ───── 기한(키 만료) ─────
  {
    id: 'key-juso', name: '주소검색 API 개발키 만료(2027-02-25)', files: [], origin: 'juso.go.kr', cycle: '-',
    mode: 'deadline', how: 'juso.go.kr에서 운영키로 전환 신청',
    extra: (c) => (c.today >= '2027-02-01' ? ['주소검색 개발키가 2027-02-25에 끝나요 → 운영키 전환 신청'] : []),
  },
  {
    id: 'key-kric', name: '철도산업정보센터 시각표 키 만료(2027-12-02)', files: [], origin: 'openapi.kric.go.kr', cycle: '-',
    mode: 'deadline', how: 'openapi.kric.go.kr 마이페이지에서 사용 기간 연장 신청 → GitHub 비밀값 KRIC_KEY 갈기',
    extra: (c) => (c.today >= '2027-11-01' ? ['철도 시각표 키(KRIC_KEY)가 2027-12-02에 끝나요 → 연장 신청'] : []),
  },
  {
    id: 'key-vworld', name: 'VWorld 지도 개발키 만료(2027-05-26)', files: [], origin: 'vworld.kr', cycle: '-',
    mode: 'deadline', how: 'vworld.kr에서 운영키 신청',
    extra: (c) => (c.today >= '2027-04-01' ? ['VWorld 개발키가 2027-05-26에 끝나요 → 운영키 신청'] : []),
  },
];

/** 시안·테스트용 가짜 자료(갱신 대상 아님) */
export const IGNORE = [/\.mock(\.json)?$/, /\.mock\//, /(^|\/)\.gitkeep$/];

export const ownerOf = (file: string) => SOURCES.find((s) => s.files.some((f) => (f.endsWith('/') ? file.startsWith(f) : file === f)));

export interface Finding { id: string; name: string; mode: Mode; how: string; text: string }

/** 등록표 전체 판정. files = 저장소 src/data 아래 모든 파일(상대 경로) */
export function judge(c: Ctx, files: string[]): { findings: Finding[]; rows: { s: Source; asOf: string | null; age: number | null }[]; unowned: string[] } {
  const findings: Finding[] = [];
  const rows: { s: Source; asOf: string | null; age: number | null }[] = [];
  for (const s of SOURCES) {
    const present = s.files.filter((f) => c.exists(f));
    let asOf = s.asOf?.(c) ?? null;
    if (!asOf && present.length) asOf = present.map((f) => c.gitDate(f)).filter((x): x is string => !!x).sort().at(-1) ?? null;
    const age = asOf ? daysBetween(asOf, c.today) : null;
    rows.push({ s, asOf, age });
    const f = (text: string) => findings.push({ id: s.id, name: s.name, mode: s.mode, how: s.how, text });
    if (s.maxAgeDays && age !== null && age > s.maxAgeDays) {
      f(s.mode === 'auto' ? `${age}일 동안 갱신되지 않았어요(기준 ${s.maxAgeDays}일) → 자동 갱신이 멈췄는지 확인` : `${age}일 전 자료예요(기준 ${s.maxAgeDays}일) → 새로 받을 때예요`);
    }
    for (const t of s.extra?.(c) ?? []) f(t);
  }
  const unowned = files.filter((p) => !IGNORE.some((r) => r.test(p)) && !ownerOf(p));
  return { findings, rows, unowned };
}

export function reportMarkdown(r: ReturnType<typeof judge>, today: string): string {
  const L: string[] = [];
  const byMode = (m: Mode) => r.findings.filter((x) => x.mode === m);
  const sec = (title: string, xs: Finding[]) => {
    if (!xs.length) return;
    L.push(`### ${title}`, '');
    const seen = new Map<string, Finding[]>();
    for (const x of xs) seen.set(x.id, [...(seen.get(x.id) ?? []), x]);
    for (const g of seen.values()) L.push(`- **${g[0].name}**: ${g.map((x) => x.text).join(' / ')}`, `  - 할 일: ${g[0].how}`);
    L.push('');
  };
  sec('PC에서 할 일', byMode('pc'));
  sec('자동 갱신 확인', byMode('auto'));
  sec('기한', byMode('deadline'));
  if (r.unowned.length) {
    L.push('### 갱신 계획이 없는 새 자료', '', ...r.unowned.map((p) => `- \`${p}\``), '', 'scripts/lib/data-sources.ts 와 docs/data-sources.md 에 갱신 방법을 한 줄씩 넣어야 해요.', '');
  }
  L.push(`<details><summary>모든 자료 기준일 (${today} 기준)</summary>`, '', '| 자료 | 방식 | 기준일 | 지남 |', '|---|---|---|---|');
  for (const { s, asOf, age } of r.rows) if (s.mode !== 'deadline') L.push(`| ${s.name} | ${s.mode === 'auto' ? '자동' : 'PC'} | ${asOf ?? '-'} | ${age === null ? '-' : `${age}일`}${s.maxAgeDays ? ` / ${s.maxAgeDays}일` : ''} |`);
  L.push('', '</details>');
  return L.join('\n');
}

/** 특일 정보 API(getRestDeInfo) JSON 응답 → 공휴일 YYYY-MM-DD 목록. 오류 응답이면 예외 */
export function parseHolidays(raw: string): string[] {
  let j;
  try { j = JSON.parse(raw); } catch { throw new Error(`JSON이 아니에요: ${raw.replace(/\s+/g, ' ').slice(0, 160)}`); }
  const e = j?.OpenAPI_ServiceResponse?.cmmMsgHeader;
  if (e) throw new Error(`API 오류 ${e.returnReasonCode} ${e.errMsg}`);
  const h = j?.response?.header;
  if (h && h.resultCode !== '00') throw new Error(`API 오류 ${h.resultCode} ${h.resultMsg}`);
  const it = j?.response?.body?.items?.item;
  const arr = Array.isArray(it) ? it : it ? [it] : [];
  return arr.filter((x: any) => x.isHoliday === 'Y').map((x: any) => String(x.locdate)).map((s: string) => `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`);
}

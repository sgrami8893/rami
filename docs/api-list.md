# 신청한 API·자료 출처 목록

2026-12-03 기준. 키 **값**은 여기 절대 쓰지 않아요(이름만). 값은 GitHub 비밀값·Cloudflare 변수·집 PC `.env`에만 있어요.
갱신 방법·늦었다고 볼 기준은 [data-sources.md](data-sources.md), 기계가 읽는 등록표는 `scripts/lib/data-sources.ts`.

상태: **신청 필요**(사용자가 받아야 함) · **승인**(쓰는 중) · **승인·작업 중**(키는 열렸고 화면은 만드는 중) · **대기**(승인 안 남) · **확인 중**(신청함, 품질 보는 중) · **뺌**(이유는 맨 아래 표).

## 1. 키 한눈에

| 키 이름 | 무엇 | 어디서 받나 | 넣어 둔 곳 | 만료·기간 | 상태 |
|---|---|---|---|---|---|
| `DATA_GO_KR_KEY` | 공공데이터포털 일반 인증키. 포털 API는 이 키 하나로 다 써요(API마다 활용신청만 따로) | [data.go.kr](https://www.data.go.kr) 마이페이지 | GitHub 비밀값, 집 PC `.env` | API별 활용기간(개발계정은 보통 승인일부터 2년, 마이페이지에서 연장) | 승인 |
| `SEOUL_KEY` | 서울 열린데이터광장 인증키(따릉이·밤 소아과 등) | [data.seoul.go.kr](https://data.seoul.go.kr) 인증키 신청 | GitHub 비밀값(2026-12-03) | 마이페이지 확인 | 승인 |
| `KRIC_KEY` | 철도산업정보센터 열차별 운행시각표(지하철 막차) | [openapi.kric.go.kr](https://openapi.kric.go.kr) 마이페이지 | GitHub 비밀값 | **2026-12-02 ~ 2027-12-02**(11월에 연장, 월요일 점검이 알려 줌) | 승인 |
| `YOUTH_KEY` | 온통청년 청년정책 API(시군구 청년 주거 지원) | [온통청년 오픈API](https://www.youthcenter.go.kr) (포털 소개 15143273) | GitHub 비밀값(2026-12-04) | - | 승인(youth-data.yml 매주 월 05:43 자동, 동 화면 '청년이라면') |
| `PUBLIC_NAVER_MAP_KEY` | 네이버 지도(NCP Maps) Client ID, 앱 이름 'dongnekokkok' | [NAVER Cloud 콘솔](https://console.ncloud.com) → Maps → Application | Cloudflare Pages 변수, 집 PC `.env` | 만료 없음. Dynamic Map 월 600만 건 무료, **초과 허용 안 함** | 승인 |
| `PUBLIC_MAP_KEY` | 브이월드 지도 키(네이버가 안 될 때 예비 바탕, 주소 검색 좌표) | [vworld.kr](https://www.vworld.kr) 인증키 | Cloudflare Pages 변수 | 개발키 **2027-05-26** → 2027-04에 운영키 신청(dongnekokkok.kr) | 승인 |
| `PUBLIC_JUSO_KEY` | 도로명주소 검색 API(검색 창 건물·주소 찾기) | [business.juso.go.kr](https://business.juso.go.kr) | Cloudflare Pages 변수 | 개발키 **2027-02-25** → 2월 중순에 운영키 | 승인 |
| `PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile(의견 보내기 스팸 막기) | Cloudflare 대시보드 → Turnstile | Cloudflare Pages 변수(비밀은 암호화) | 만료 없음 | 승인 |
| `FEEDBACK_WEBHOOK_URL`, `FEEDBACK_SECRET` | 의견 보내기를 받는 구글 Apps Script 주소·맞춤 비밀값 | 구글 Apps Script 웹 앱 | Cloudflare Pages 함수 변수 | 만료 없음 | 승인 |
| `CF_ANALYTICS_TOKEN`(또는 `CLOUDFLARE_API_TOKEN`에 권한 추가), `CLOUDFLARE_ACCOUNT_ID` | 매주 숫자: Cloudflare Web Analytics 방문 수(권한 Account Analytics Read) | Cloudflare → My Profile → API Tokens | GitHub 비밀값(2026-12-03) | 만료 없음(토큰에 기간을 걸면 그때까지) | 승인(docs/weekly-numbers.md) |
| `GSC_SA_JSON` | 매주 숫자: 구글 서치 콘솔 검색 실적·URL 검사(읽기 전용 서비스 계정) | Google Cloud 콘솔 서비스 계정 키 + 서치 콘솔 사용자 추가 | GitHub 비밀값(2026-12-03) | 만료 없음. URL 검사 하루 2,000번 중 매주 100번 | 승인 |
| `SCHOOLINFO_KEY` | 학교알리미 공시 Open API(학교기본정보·학년별 학급별 학생수) — 동 화면 아이 학교 | [schoolinfo.go.kr](https://www.schoolinfo.go.kr) 공시정보 Open API → 인증키 발급(개발계정) | GitHub 비밀값(2026-12-03) | 학교알리미 '나의 정보'에서 확인 | 승인·작업 중(개선 32) |
| `CHILDCARE_KEY` | 어린이집정보공개포털 Open API(어린이집 위치·정원) — 생활 지도 '어린이집' 칩·동 화면 '아이가 있다면' 어린이집 거리(개선 11, #378) | [info.childcare.go.kr](https://info.childcare.go.kr) → 공공데이터 개방(Open API) → '어린이집별 기본정보 조회' 신청 | 넣음(GitHub 비밀값) | 매달 5일 06:29 자동 받기 | **승인**(2026-12-04 운영키, 개발키는 가짜 값이라 운영키로 바꿈) |
| `KINDER_KEY` | 유치원알리미 Open API(유치원 기본현황·위치) — 동 화면 '아이가 있다면' 유치원 거리(개선 11) | [e-childschoolinfo.moe.go.kr](https://e-childschoolinfo.moe.go.kr) → 공시정보 Open API → 인증키 신청(바로 발급) | GitHub 비밀값(2026-12-03) | 유치원알리미 마이페이지 확인 | 승인(일반현황 basicInfo2.do만 씀, kinder-data.yml 매달 5일, #359) |
| `CHECK_ADMIN_KEY` | 운영자 키(정보 확인 목록, 동네 찾기 통계). 매주 숫자에도 같은 값 | 직접 정한 긴 글자 | Cloudflare Pages 비밀, GitHub 비밀값(매주 숫자용) | 만료 없음 | 승인 |

## 2. 공공데이터포털 API(키 `DATA_GO_KR_KEY`)

| 자료 | 제공처 | 신청 링크 | 상태 | 갱신(우리) | 사이트 어디 | 출처 표시 |
|---|---|---|---|---|---|---|
| 연립다세대 전월세 실거래 | 국토교통부 | [15126473](https://www.data.go.kr/data/15126473/openapi.do) | 승인 | 월·목 04:17 자동 | 전월세 지도·동 화면 집값·건물 3년 이력 | 제한 없음(출처는 국토교통부 실거래가로 적음) |
| 오피스텔 전월세 실거래 | 국토교통부 | [15126475](https://www.data.go.kr/data/15126475/openapi.do) | 승인 | 월·목 자동 | 위와 같음 | 제한 없음 |
| 단독·다가구 전월세 실거래(원룸) | 국토교통부 | [15126472](https://www.data.go.kr/data/15126472/openapi.do) | 승인 | 월·목 자동 | 위와 같음 | 제한 없음 |
| 아파트 전월세 실거래 | 국토교통부 | [15126474](https://www.data.go.kr/data/15126474/openapi.do) | 승인 | 월·목 자동 | 위와 같음 | 제한 없음 |
| 매매 실거래 3종(연립·오피스텔·아파트) | 국토교통부 | [15126467](https://www.data.go.kr/data/15126467/openapi.do) · [15126464](https://www.data.go.kr/data/15126464/openapi.do) · [15126469](https://www.data.go.kr/data/15126469/openapi.do) | 승인 | 월·목 자동 | 집값 지도 매매 칩, 동 화면 '사면 보통', 건물 이력 '빌리면 / 사면' | 제한 없음 |
| 건축물대장(표제부) | 국토교통부 건축HUB | [15134735](https://www.data.go.kr/data/15134735/openapi.do) | 승인 | 매일 02:37 자동(통째 파일 사이 새 건물만) | 건물 화면 지은 해·승강기 등 | 제한 없음 |
| 전국주차장정보 표준데이터 | 지자체(행안부 표준) | [15012896](https://www.data.go.kr/data/15012896/standard.do) | 승인 | 월·목 자동 | 생활 지도 공영주차장 | **저작자표시(CC BY)** → 페이지 아래 출처 |
| 주민등록 인구·세대 | 행정안전부 | [15108071](https://www.data.go.kr/data/15108071/openapi.do) | 승인 | 매달 15일 자동 | 동 화면 인구 | 제한 없음 |
| 주민등록 성·연령별 인구 | 행정안전부 | [15108074](https://www.data.go.kr/data/15108074/openapi.do) | 승인 | 매달 15일 자동 | 동 화면 20~30대·아이 비율 | 제한 없음 |
| 약국 정보 | 국립중앙의료원 | [15000576](https://www.data.go.kr/data/15000576/openapi.do) | 승인 | 매달 15일 자동 | 생활 지도 약국(첫 칸) | 제한 없음 |
| 병·의원 찾기(밤·주말 진료) | 국립중앙의료원 | [15000736](https://www.data.go.kr/data/15000736/openapi.do) | **승인·작업 중**(2026-12-03 신청·승인, 수도권 41,711곳) | 정할 예정(매달 자동) | 지금 문 연 병원(시안 중). 예약·비대면은 안 하고 전화·앱 링크로 넘김 | 신청 페이지 이용허락 확인 |
| 전국초중등학교위치표준데이터 | 한국교육시설안전원 | [15021148](https://www.data.go.kr/data/15021148/standard.do) | 승인(2026-12-03 신청) | 안 받음(학교알리미 기본정보에 위치가 있어 그쪽을 씀) | - | - |
| 병원정보서비스 | 건강보험심사평가원 | [15001698](https://www.data.go.kr/data/15001698/openapi.do) | 승인 | 매달 5일 자동 | 동 화면 소아과 | 제한 없음 |
| 상가(상권)정보 | 소상공인시장진흥공단 | [15012005](https://www.data.go.kr/data/15012005/openapi.do) | 승인 | 매달 5일 자동 | 편의점·마트·코인빨래방·헬스장·동물병원(동 화면·동네 찾기) | 제한 없음 |
| 전국도서관 표준데이터 | 문화체육관광부 | [15013109](https://www.data.go.kr/data/15013109/standard.do) | 승인 | 매달 5일 자동 | 동 화면 '걸어서 닿는 도서관·밤 N시까지' | 신청 페이지 확인 |
| 대학 기숙사 수용 현황 | 한국사학진흥재단 | [15161344](https://www.data.go.kr/data/15161344/openapi.do) | 승인 | 매달 7일 자동 | 대학 통학 페이지 /kok/uni/ | 제한 없음 |
| 특일 정보(공휴일) | 한국천문연구원 | [15012690](https://www.data.go.kr/data/15012690/openapi.do) | 승인 | 매주 월 자동 | '지금 영업 중' 계산 | 제한 없음 |
| 전국도시공원정보 표준데이터 | 지자체(행안부 표준) | [15012890](https://www.data.go.kr/data/15012890/standard.do) | 승인 | 매주 월 자동 | 동네 둘러보기·첫 화면 좋은 점 | **저작자표시** |
| 국문 관광정보(TourAPI) | 한국관광공사 | [15101578](https://www.data.go.kr/data/15101578/openapi.do) | 승인 | 매주 월 자동 | 둘러보기(공원·산책할 곳만) | 사진은 **공공누리 제1유형(출처 표시)**만 |
| 버스노선정보(TAGO) | 국토교통부 | [15098529](https://www.data.go.kr/data/15098529/openapi.do) | 승인 | 매달 9일 자동 | 출퇴근 버스(경기·인천) | 신청 페이지 확인 |
| 서울 버스 노선정보조회 | 서울특별시 | [15000193](https://www.data.go.kr/data/15000193/openapi.do) | 승인 | 매달 9일 자동 | 출퇴근 버스(서울) | **공공누리 제1유형(출처 표시)** |
| 지하철 혼잡도 | 서울교통공사 | [15071311](https://www.data.go.kr/data/15071311/openapi.do) (odcloud) | 승인 | 2·5·8·11월 자동 | 출근길 붐빔 | 제한 없음 |
| 공공시설 개방정보 | 지자체(행안부 표준) | [15013117](https://www.data.go.kr/data/15013117/standard.do) | **승인·작업 중**(2026-12-03, 수도권 2,945곳·체육 약 700) | 정할 예정 | 구민 체육관(시안 중), 예약은 공공서비스예약 링크 | 신청 페이지 확인 |
| 유흥주점영업 조회 | 행정안전부(지방행정 인허가) | [15154890](https://www.data.go.kr/data/15154890/openapi.do) — `apis.data.go.kr/1741000/entertainment_bars/info` | 승인(2026-12-03, 수도권 영업 중 약 8천 곳·좌표 95%) | 매달 3일 `night-data.yml` | 건물 화면 '반경 200m 안 N곳' 개수만(이름·핀·주소 안 띄움, 영업 중만, 순위·판정 말 없음) | 신청 페이지 확인 |
| 단란주점영업 조회 | 행정안전부(지방행정 인허가) | [15154883](https://www.data.go.kr/data/15154883/openapi.do) — `…/1741000/singing_bars/info` | 승인(2026-12-03, 수도권 영업 중 약 4천 곳) | 매달 3일 `night-data.yml` | 위와 같음 | 신청 페이지 확인 |
| 전국보안등정보 표준데이터 | 지자체(행안부 표준) | [15017320](https://www.data.go.kr/data/15017320/standard.do) — `api.data.go.kr/openapi/tn_pubr_public_scrty_lmp_api`(응답이 `{header, body}`) | **뺌**(2026-12-03 점검: 전국 187만 개지만 서울 25구 중 약 16구만, 구로·강남·노원 등 없음 → 없는 곳이 '0개'로 보여 오해) | - | (밤길·천변 밤 러닝 길 후보였음) | 신청 페이지 확인 |
| 마이홈포털 공공임대주택 단지정보 · 공공주택 모집공고 | 국토교통부 | [15110581](https://www.data.go.kr/data/15110581/openapi.do) · [15108420](https://www.data.go.kr/data/15108420/openapi.do) | 승인(2026-12-04 요청, 개발 자동승인 → 매일 받는 중) | 매일 01:57 자동(pubrent-data.yml), 좌표 없는 단지는 PC `npm run geo-pubrent` | 집값 판 '처음이라면' 아래 접수 중 공고 한 줄(#399)·보기 칩, '임대·청약' 화면(/apply/) 임대 목록·핀 | 제한 없음, '자료: 마이홈포털(국토교통부)' |
| 청약홈 분양정보 조회 서비스 | 한국부동산원 | [15098547](https://www.data.go.kr/data/15098547/openapi.do) | 승인(2026-12-07 사용자 활용신청, 개발 자동승인 → 매일 받는 중) | 매일 01:57 자동(pubrent-data.yml, `scripts/fetch-apply.ts`), 하루 호출 10번 안팎(한도 4만) | '임대·청약' 화면(/apply/) 청약 목록·핀, 첫 화면 한 줄 | 제한 없음, '자료: 청약홈(한국부동산원)' |
| 문화정보(한눈에보는문화정보) | 한국문화정보원 | [15138937](https://www.data.go.kr/data/15138937/openapi.do) | 후보(경기·인천 동네 소식, 신청 뒤 양 보고 결정) | - | 이번 주 동네 소식 | 신청 페이지 확인 |

## 3. 공공데이터포털 파일(내려받기, 키 없음)

| 자료 | 제공처 | 링크 | 상태 | 갱신 | 사이트 어디 | 출처 표시 |
|---|---|---|---|---|---|---|
| 건축물대장 표제부·총괄표제부(통째 파일) | 국토교통부 건축HUB | [15044720](https://www.data.go.kr/data/15044720/fileData.do) → [hub.go.kr 대용량](https://www.hub.go.kr/portal/opn/lps/idx-lgcpt-pvsn-srvc-list.do) | 사용(로그인 없음, 2026-12-07) | PC, 매월 20일 뒤 | 건물 화면 지은 해·승강기 등 | 제한 없음 |
| 전국CCTV 표준데이터(생활방범·다목적만) | 지자체(행안부 표준) | [15013094](https://www.data.go.kr/data/15013094/standard.do) | 승인(API 없어 시·도 CSV) | PC, 400일 기준 | 전월세 지도 '생활 편의' CCTV 점 | 제한 없음 |
| 공중화장실 정보 | 행정안전부 | [15012892](https://www.data.go.kr/data/15012892/standard.do) | 사용(생활 지도만, 동 화면 줄은 뺌) | PC, 연 1회 | 생활 지도 화장실 | 제한 없음 |
| 서울교통공사 역간거리·소요시간 | 서울교통공사 | [15057802](https://www.data.go.kr/data/15057802/fileData.do) | 사용 | PC, 개통 때 | 출퇴근 시간 | 제한 없음 |
| 전국도시철도역사정보 표준데이터 | 운영기관(국토부 표준) | [15013205](https://www.data.go.kr/data/15013205/standard.do) | 사용 | PC, 반기 | 역 위치 | 제한 없음 |

## 4. 서울 열린데이터광장(키 `SEOUL_KEY`, 서울만)

| 자료 | 서비스 이름 | 상태 | 갱신 | 사이트 어디 | 출처 표시 |
|---|---|---|---|---|---|
| 공공자전거(따릉이) 대여소 | OA-21235 `tbCycleStationInfo` | 승인 | 매달 5일 자동(실패하면 예전 값) | 동 화면 따릉이(서울 밖 동은 줄 없음) | 서울 열린데이터광장 |
| 서울형 소아의료체계(밤·휴일 아이 진료) | OA-23002 `mgis1708328729039Point` | 승인 | 매달 5일 자동 | 동 화면 밤 아이 진료 | 서울 열린데이터광장 |
| 문화행사·공공서비스예약·TOPIS 돌발정보 | OA-15486, `ListPublicReservationCulture`, OA-13315 | 키로 열림, 작업 중 | 정할 예정 | 이번 주 동네 소식 | 서울 열린데이터광장 |
| 공공서비스예약(체육) | `ListPublicReservationSport` | 키로 열림, 단독으론 빈약(구마다 편차) | - | 체육관 칸에 링크로만 묶을 예정 | - |

## 5. 다른 기관·공개 자료

| 자료 | 제공처 | 링크 | 키 | 상태 | 갱신 | 사이트 어디 | 출처 표시 |
|---|---|---|---|---|---|---|---|
| 열차별 운행시각표(도시·광역철도) | 철도산업정보센터 | [openapi.kric.go.kr](https://openapi.kric.go.kr) | `KRIC_KEY` | 승인(~2027-12-02) | 1·4·7·10월 3일 자동. 센터 요청: 하루 1번·한꺼번에 | 역 막차·출퇴근 막차 | **저작권표시** |
| 운영기관 역사 코드정보(엑셀) | 레일포털 | [data.kric.go.kr 자료실](https://data.kric.go.kr/rips/M_04_02/detail.do?id=18) | 없음 | 사용 | 받을 때마다 새로 | 막차 역 맞추기 | - |
| 도로명주소 구역·건물 도형, 내비게이션용DB | 행정안전부(주소정보누리집) | [business.juso.go.kr](https://business.juso.go.kr) | 없음(로그인·수동, 해외 막힘) | 사용 | PC, 경계 연 1~2회·건물 도형 180일 | 동 경계·건물 모양·좌표 찾기 | '주소정보 관리기관(행정안전부, 시도, 시군구)' |
| 도로명주소 검색 API | 행정안전부 | 위와 같음 | `PUBLIC_JUSO_KEY` | 승인(~2027-02-25) | 방문자가 검색할 때 바로 | 검색 창 | 위와 같음 |
| 네이버 지도(Dynamic Map) | NAVER Cloud | [ncloud Maps](https://www.ncloud.com/product/applicationService/maps) | `PUBLIC_NAVER_MAP_KEY` | 승인 | 실시간 | 모든 지도 바탕·항공 | 지도 위 NAVER 로고·저작권(가리지 않기) |
| 브이월드 지도·좌표 | 국토교통부 공간정보 오픈플랫폼 | [vworld.kr](https://www.vworld.kr) | `PUBLIC_MAP_KEY` | 승인(개발키 ~2027-05-26) | 실시간. **받은 결과 저장 금지** 약관 | 예비 바탕, 검색 결과 좌표(저장 안 함) | **공공누리 제1유형** '© 브이월드' |
| OpenFreeMap | OpenFreeMap | [openfreemap.org](https://openfreemap.org) | 없음 | 사용(두 번째 예비) | 실시간 | 예비 바탕 | © OpenMapTiles, © OpenStreetMap 기여자(ODbL) |
| OpenStreetMap 한국 파일 | Geofabrik | [download.geofabrik.de](https://download.geofabrik.de/asia/south-korea.html) | 없음 | 사용 | 매달 1일 자동 | 천 물길(산책·러닝) | **© OpenStreetMap 기여자, ODbL** |
| Copernicus DEM GLO-30(땅 높이) | ESA·EU Copernicus(AWS 공개) | [Copernicus DEM](https://registry.opendata.aws/copernicus-dem/) | 없음 | 사용 | PC, 역·건물 바뀔 때 | 역까지 오르막 | '© DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA' |
| 전세자금대출 금리표(버팀목·청년·신혼) | 주택도시기금(국토교통부) | [nhuf.molit.go.kr](https://nhuf.molit.go.kr) | 없음(해외 막힘) | 사용 | PC, 고시 바뀔 때 | 건물 화면 전세대출 이자 | 출처 기관명 |
| Cloudflare Web Analytics·D1 | Cloudflare | 대시보드 | 없음 | 사용 | - | 방문 통계, 동네 한 표·정보 확인 개수 | - |

**링크만 거는 곳(자료를 받지 않음, 키 없음)**: HUG 안심전세, 금융감독원 '금융상품 한눈에', 네이버부동산·호갱노노(건물 찾기), 서울 공공서비스예약. 자료를 긁거나 저장하지 않고 약관이 허용하는 링크만 써요.

## 6. 뺀 자료(다시 넣기 전에 이유부터 보기)

| 자료 | 신청 여부 | 뺀 날 | 이유 |
|---|---|---|---|
| LH 분양임대 공고(15058530, 15056765) | 신청·승인 | 2026-12-03 | 시·도 단위뿐, 수도권 모집 10여 건, 정정공고 중복, 엉뚱한 공고 섞임. LH청약플러스가 더 잘함 |
| 생활쓰레기 배출 표준데이터(15025450) | 신청 | 2026-12-03 | 구·권역 단위, 빠진 구 많고 2019~2023 기준. 동네끼리 차이가 없음 |
| 수영장업(15155038) | 신청 | 2026-12-03 | 사립·어린이 수영교실 허가 목록뿐, 구민 수영장이 아님 |
| 1인 세대(15097974) | 승인 | 2026-12-03 | 어림값이라 틀릴 수 있음('틀린 거면 제공할 수 없지') |
| 다이소(상가정보에서 이름으로) | 같은 키 | 2026-12-03 | 동네 찾기에 쓸모 적음 |
| 카페 줄(동 화면) | 같은 키 | 2026-12-03 | 어느 동네나 많아 차이가 없음(받기는 계속, 화면에서만 뺌) |
| 전국문화축제 표준데이터(15013104)·TourAPI 축제 | 승인 | 2026-12-03 | 축제 38개뿐, 방향에 안 맞음 |
| 전통시장 | - | 2026-12-02 | 383곳뿐, 대상(1인·신혼)은 마트·배달을 씀 |
| 관광 볼거리 중 기념관·관청·묘역·종교·리조트 | TourAPI | 2026-12-03 | 사는 사람이 매일 쓰는 곳이 아님 |
| 무인민원발급기(localdata CSV, 15154774) | - | 2026-12-03 | 요즘 잘 안 씀 → 페이지 삭제, 옛 주소는 첫 화면으로 |
| 공중화장실(동 화면 줄) | - | 2026-12-03 | 동 화면에선 뺌, 생활 지도엔 남김 |
| 소음 측정값 | - | 2026-12-03 | 측정 지점이 적어 건물마다 못 보여 줌(대신 철길·큰 도로 거리) |
| 브이월드 하천망 | - | 2026-12-02 | 약관 저장 금지(19조 6항) → OSM으로 |
| 브이월드 지오코더 | - | 2026-11 | 받은 결과 저장 금지 → 내비게이션용DB로 |
| TAGO 지하철 API | - | 2026-12-02 | 폐기됨 |
| 연령 인구 odcloud(15099158) | - | 2026-12-02 | 2022년에서 멈춤 → 15108074로 |
| 서울교통공사 열차시간표(15143847)·국가철도공단 시각표(15041665)·첫막차(15056647) | 후보 | 2026-12-02 | KRIC 시각표 하나로 수도권 전 노선이 돼서 안 씀 |
| 9호선 혼잡도 | - | 2026-12-03 | 공개 자료 없음(승하차 수뿐) |

## 새로 신청하면

1. 이 문서 표에 한 줄(상태 '대기'나 '확인 중').
2. 키가 새로 생기면 1번 표에 키 **이름**과 만료일. 만료가 있으면 `scripts/lib/data-sources.ts`에 `key-…` 항목을 더해 월요일 점검이 미리 알리게 해요.
3. 승인되면 `.github/workflows/data-api-keycheck.yml`에 한 줄 더하고 '지금 실행'으로 열렸는지 봐요.
4. 화면에 붙이면 [data-sources.md](data-sources.md) 갱신 표에도 한 줄.

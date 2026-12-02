# 자료 출처와 갱신 계획

원칙(2026-12-01 사용자): **사이트가 쓰는 모든 자료는 갱신 방안이 있어야 한다.**

- 기계가 읽는 등록표: `scripts/lib/data-sources.ts`. `src/data`의 모든 파일은 여기 한 항목에 속해야 해요.
- 매주 수요일 07:13(한국 시각) **자료 신선도 점검**(`.github/workflows/data-freshness.yml`)이 이 등록표를 읽어 아래를 이슈 하나('자료 갱신할 때예요')로 알려요. 같은 내용이면 다시 쓰지 않고, 다 해결되면 자동으로 닫아요.
  - 기준일보다 오래된 자료(자동 자료가 멈췄거나, PC 자료를 새로 받을 때)
  - 좌표 빠짐(주차장·발급기·화장실·전월세 건물)
  - 전월세 기간이 뒤처짐, 지역을 못 알아본 거래(경계 갱신 신호), 생활 자료 받기 오류
  - **갱신 계획이 없는 새 파일**(등록표에 없는 `src/data` 파일)
  - 키 만료 예고(주소검색 2027-02-25, VWorld 2027-05-26)
- 내 PC에서 지금 상태 보기: `npm run data-freshness`
- **자료 정합성 점검**(2026-12-01 사용자 "검사 꾸준히"): `scripts/lib/consistency.ts`가 자료끼리 맞는지 본다 — 지역 이름·코드(경계 ↔ 전월세·매매·건축물대장·외곽선·생활·주차장·발급기), 건수 ↔ 보고서, 중복 ID, 좌표가 자기 지역 안인지, 지하철 그래프(먼 구간·끊긴 역·끊긴 노선·수도권 밖 좌표), 동 페이지 기준(유형 합), 인구 빈칸, 자료 끝 달.
  - **막음(error)**: 우리 코드·만든 자료가 틀린 것 → PR마다 'PR 검사'(`.github/workflows/pr-check.yml`)의 `npm test`가 실패. 자동 갱신(data-refresh·life-data)도 `npm test`를 돌려서 틀린 자료가 main에 안 들어가요.
  - **알림(warn)**: 원천 자료 잡음·PC 갱신이 필요한 것 → 매주 수요일 같은 이슈 '자료 갱신할 때예요'에 함께 적혀요.
  - 내 PC에서: `npm run check-consistency`

## 한눈에

| 자료 | 파일(`src/data/`) | 원천 | 원천 갱신 | 우리 갱신 | 늦었다고 볼 기준 |
|---|---|---|---|---|---|
| 전월세 실거래(빌라·오피스텔·아파트·원룸) | `rent-stats.json`, `rent.report.json`, `rent-buildings/`, `rent-house-trend.json`, `rent-house-hist.json` | 국토부 실거래가 API | 매일(신고 기한 30일) | **자동** 월·목 04:17 `data-refresh.yml` | 10일, 기간 끝이 2달 넘게 뒤처짐 |
| 재계약 인상률(갱신 계약의 종전 보증금·월세, 2026-12-01) | `rent-stats.json`의 `byType.*.renew`, `rent-buildings/` 건물 맨 끝 칸 | 국토부 실거래가 API 같은 응답의 `contractType`·`preDeposit`·`preMonthlyRent` | 매일 | **자동**(전월세와 같은 실행). 옛 캐시 달은 실행마다 최근 달부터 2,500곳씩 다시 받아 채움(`--upgrade`) | 전월세와 같음. `rent.report.json`의 `renewal.staleCacheMonths`가 0이 되면 다 채운 것 |
| 전월세 건물 좌표(새 건물) | `rent-buildings/` 안 좌표 | 주소정보 내비게이션용DB | 매월 | **PC** `npm run pc-refresh -- --rent` | 좌표 있는 건물 97% 미만 |
| 매매 실거래(전세가율) | `sale-buildings/`, `sale.report.json` | 국토부 매매 API 3종 | 매일 | **자동** 월·목 `data-refresh.yml` | 10일 |
| 공영주차장 | `parking.json`, `parking.report.json` | 전국주차장정보표준데이터 API | 지자체 수시 | **자동** 월·목 `data-refresh.yml` | 10일 |
| 건물 정보(건축물대장) | `bld-reg/`, `bld-reg.report.json` | 건축HUB 건축물대장 API | 수시 | **자동** 매일 02:37 `bld-reg.yml` | 4일 |
| 생활 자료(인구·나이대·1인 세대·약국) | `life/pop.json`, `life/age.json`, `life/hh.json`, `life/pharmacy.json`, `life.report.json` | 행안부 주민등록(15108071·15108074·15097974), 국립중앙의료원 약국(15000576) | 매월 | **자동** 매달 15일 03:47 `life-data.yml` | 40일, 받기 오류 |
| 동네 둘러보기(공원·볼거리, 2026-12-03 전통시장·축제 뺌) | `life/tour.json`, `tour.report.json` | 도시공원 표준데이터(15012890, 이용허락 저작자표시), 한국관광공사 TourAPI(15101578). 화면엔 공원·천·이름이 '공원'인 볼거리만(동 위 그림은 볼거리 지붕까지) — 출처는 동 페이지 바닥 '자료 출처'와 둘러보기 칸 아래에 표시 | 수시 | **자동** 매주 월 05:23 `tour-data.yml` | 10일, 받기 오류 |
| 천 물길(산책·러닝) | `life/streams.json` | OpenStreetMap(© OpenStreetMap 기여자, ODbL), Geofabrik 한국 파일을 osmium으로 거름. 수도권 이름 '…천', 덮인 물길 제외, 2km 이상. 출처는 둘러보기 칸 아래·동 페이지 '자료 출처'. 브이월드 하천망은 약관 19조 6항(저장 금지)으로 쓰지 않음 | 수시 | **자동** 매달 1일 06:41 `stream-data.yml` | 45일 |
| 생활 가게(편의점·마트·코인빨래방·헬스장·카페·소아과·동물병원) | `life/shops.json` | 소상공인시장진흥공단 상가(상권)정보 API(업종 소분류 G20405 편의점·S20902 셀프 빨래방·R10307 헬스장·I21201 카페, 종합 소매 G204·생활용품 G212에서 이름으로 다이소·대형마트/체인 슈퍼, 동물병원은 소분류 이름에 '수의'·'동물병원'이 든 업종 — 2026-12-03), 건강보험심사평가원 병원정보서비스(진료과목 11 중 이름에 '소아'·'어린이'). 둘 다 2026-12-02 활용신청 승인(같은 키) | 분기 | **자동** 매달 5일 06:13 `shop-data.yml` | 40일 |
| 공휴일(지금 영업 중) | `holidays.json` | 한국천문연구원 특일 정보 API(15012690) | 연 1회 + 임시공휴일 | **자동** 매주 수 `data-freshness.yml`(15012690 활용신청 필요) | 받기 실패, 올해 목록 없음, 9월부터 내년 목록 없음 |
| 무인민원발급기(2026-12-03 페이지 뺌, 받지 않음) | `kiosks.json`, `kiosks.report.json`, `region-stats.json` | localdata.go.kr CSV 2개 | 매일 | **멈춤** — 옛 `/muin/` 주소는 `public/_redirects`로 첫 화면에 넘김 | 없음 |
| 무인발급기 좌표 | `kiosk-geo.json` | 내비게이션용DB | 발급기 새로 받을 때 | **PC** `npm run pc-refresh` | 좌표 없는 주소 60곳 넘음 |
| 주차장 좌표(원천에 없는 곳) | `parking-geo.json` | 내비게이션용DB | 좌표 없는 곳 생길 때 | **PC** `npm run pc-refresh` | 지도에 안 보이는 주차장 10곳 이상 |
| 공중화장실 | `life/toilet.json` | 행안부 공중화장실 정보 CSV(15012892) | 연 1회쯤 | **PC** CSV → `.cache\inbox` → `npm run pc-refresh` | 200일 |
| 공중화장실 좌표 | `life/toilet-geo.json` | 내비게이션용DB | 화장실 새로 받을 때 | **PC** `npm run pc-refresh` | 파일 없음 |
| 지하철 노선·역(출퇴근) | `subway.json` | 서울교통공사 역간거리(15057802) + 도시철도역사정보 표준데이터(15013205) | 반기, 개통 때 | **PC** `scripts/geo/subway-src`에 넣고 `python3 scripts/geo/build-subway.py` | 200일 |
| 행정구역 경계 | `geo/`(시도·시군구·법정동·행정동 연결) | juso.go.kr 구역의 도형 | 매월(개편은 1월·7월) | **PC** `scripts/geo/build-boundaries.py` → `build-hdong.py` | 365일, 지역 못 알아본 거래 |
| 역까지 오르막(땅 높이) | `elev.json` | Copernicus DEM GLO-30(무료·출처 표시) + 지하철역 + 전월세 건물 좌표 | 땅 높이는 거의 안 바뀜 | **PC** `python3 scripts/geo/build-elev.py`(클라우드에서도 됨) | 200일 |
| 전세대출 금리표(나라 버팀목, 2026-12-02) | `loan/rates.json` | 주택도시기금(국토교통부) 버팀목·청년전용·신혼부부전용 전세자금대출 금리표. 사이트·GitHub(해외)에서 접속 불가. 은행 상품은 안 다룸(금감원 '금융상품 한눈에' 링크만) | 고시 바뀔 때 | **PC** `npm run pc-refresh`(`fetch-loan`이 공식 페이지 표와 맞춰 보고 맞으면 `checked`를 채움. `checked`가 비면 화면에 안 보이고 미리 보기 `?loan=1`만) | 120일, `checked` 빈 값 |
| 지하철 막차(2026-12-02) | `lasttrain.json`(역·방향별 막차), `late.json`(밤 늦은 열차 정차 순서, 출퇴근 막차 계산용) | 철도산업정보센터 열차별 운행시각표 OpenAPI(도시·광역철도만, 저작권표시). 역 코드는 레일포털 자료실 '운영기관_역사_코드정보' 엑셀(받을 때마다 새로). 키는 GitHub 비밀값 `KRIC_KEY`(사용 기간 2027-12-02까지 → 11월에 연장). 센터 요청: 하루 1번·한꺼번에, 과도한 호출 감시 | 개편 때 | **자동** 1·4·7·10월 3일 04:53 `subway-time.yml`(클라우드 개발 환경에선 센터 접속 불가) | 100일 |
| 버스 노선·정류장(출퇴근, 2026-12-02) | `bus.json`(노선별 정류장 순서, 정류장 사이 어림 초, 배차 절반 기다림) | 서울특별시 노선정보조회 서비스(15000193, 공공누리 1유형 출처표시, 하루 1,000번) + 국토교통부 TAGO 버스노선정보(15098529, 경기·인천, 하루 10,000번·동시 30). 버스는 공개 시각표가 없어 거리·속도로 어림(`build-bus.py` 맨 위 설명) | 매월 | **자동** 매달 9일 03:37 `bus-data.yml`(받기 → `build-bus.py` → 검사 → main 커밋, 1시간 30분쯤. 클라우드 개발 환경에선 공공데이터포털 접속 불가) | 45일 |
| 출근길 붐빔(2026-12-02) | `crowd.json`(역 × 다음 역 방향 × 평일 아침 6:30~9:30 30분 칸, 정원 대비 %) | 서울교통공사 지하철 혼잡도(공공데이터포털 15071311, odcloud, 키 `DATA_GO_KR_KEY`). 1~8호선 서울교통공사 구간만. 방향은 노선별 상선 끝 역 쪽(1호선 소요산·3호선 대화·4호선 진접·5호선 방화·6호선 응암·7호선 장암·8호선 별내), 2호선은 본선만(번호 커지는 쪽=내선) | 분기 | **자동** 2·5·8·11월 15일 05:23 `subway-crowd.yml` | 200일 |
| 건물 외곽선·단지 경계 | `rent-outlines/`, `rent-outlines.report.json` | juso.go.kr 건물 도형 | 매월 | **PC** `python3 scripts/geo/build-outlines.py <폴더>` | 180일 |

시안·테스트용 가짜 자료(`*.mock.json`, `rent-buildings.mock/`)는 갱신 대상이 아니에요. 지도 배경(VWorld 타일)은 실시간으로 불러와서 갱신할 게 없고, 키 만료만 챙겨요. 동네 한 표·정보 확인 개수는 사용자가 누를 때 바로 쌓이는 값이라(Cloudflare D1) 받을 자료가 없어요. '확인 필요'로 모인 장소는 [docs/participate.md](participate.md) 순서로 원천 자료와 견줘 고쳐요.

## 왜 어떤 건 PC에서만 되나요

GitHub Actions(해외 서버)에서는 `apis.data.go.kr`·`api.data.go.kr`·`api.odcloud.kr`이 열려서 공공데이터포털 API는 전부 자동으로 받아요. 하지만 `localdata.go.kr`(발급기 CSV), `juso.go.kr`(주소정보 DB·도형), 공공데이터포털 **파일 내려받기**는 해외 접속이 막히거나 로그인·수동 내려받기가 필요해서 사용자 PC가 필요해요. 좌표는 VWorld 지오코더를 쓰지 않아요(받은 결과 저장 금지 약관) → PC의 내비게이션용DB로 찾아요.

## PC에서 할 때(명령 하나)

평소에는 아무것도 안 해도 돼요. 매주 이슈가 'PC에서 할 일'을 말할 때만:

1. 이슈가 내려받으라고 한 파일이 있으면 받아서 `Documents\rami\.cache\inbox` 폴더에 넣어요.
   - 무인발급기: localdata.go.kr에서 `무인민원발급기정보_설치정보조회.csv`, `무인민원발급기정보_발급제증명조회.csv`
   - 공중화장실: 공공데이터포털에서 서울·경기·인천 CSV(파일 이름에 '화장실'이 들어가게)
   - 좌표가 필요하면 juso.go.kr '내비게이션용DB'(전체분)를 `.cache\juso`에 풀어 둬요(이미 있으면 그대로, 분기에 한 번 새로 받으면 충분).
2. `git pull` → `npm run pc-refresh`
3. 마지막에 나오는 '올릴 파일'을 GitHub `src/data` 해당 폴더에 업로드 → 자동 배포. 다음 수요일 점검에서 이슈가 닫혀요.

`npm run pc-refresh`가 하는 일: inbox의 발급기 CSV → `update-data`, 화장실 CSV → `build-toilet`, 내비게이션용DB가 있으면 `geo-kiosks`(발급기·주차장 좌표)·`geo-toilets`(화장실 좌표). `--rent`를 붙이면 전월세를 다시 받아 새 건물 좌표까지 채워요(1시간쯤, 이슈가 말할 때만). 경계·건물 도형·지하철은 1년에 한두 번이라 위 표의 명령을 따로 돌려요.

## 새 자료를 넣을 때

1. `scripts/lib/data-sources.ts`의 `SOURCES`에 한 항목(파일, 원천, 원천 주기, 자동/PC, 할 일, 늦었다고 볼 날수, 가능하면 보고서의 기준일).
2. 이 문서 표에 한 줄.
3. 공공데이터포털 API면 GitHub Actions로 자동 수집을 먼저 검토해요(`DATA_GO_KR_KEY` 하나로 활용신청만 하면 돼요). 안 되는 이유가 있을 때만 PC로.

등록 안 하면 수요일 점검 이슈에 '갱신 계획이 없는 새 자료'로 떠요.

## 앞으로 자동으로 바꿀 수 있는 것

- 공중화장실: 공공데이터포털 '전국공중화장실표준데이터' API(`tn_pubr_public_toilet_api`)가 있어요(지금 키로는 '등록되지 않은 키'). 활용신청하면 자동 수집 + 원천 좌표로 PC 좌표 작업이 줄 수 있어요.
- 지하철역 정보: '전국도시철도역사정보표준데이터'도 표준데이터 API가 있으면 같은 방법으로 자동화할 수 있어요.

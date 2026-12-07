# 도메인 연결·검색 등록 순서 (dongnekokkok.kr)

2026-12-02 도메인 구매·연결. 본 배포(main)는 환경변수 `SITE_URL`에 pages.dev 값이 남아 있어도 정식 도메인으로 빌드해요(src/config.ts). 미리보기 배포는 미리보기 주소로 빌드되어 계속 검색 차단이에요.

예전(도메인 구매 전)에는 `*.pages.dev`로 빌드되어 모든 화면이 `noindex`, robots.txt는 검색엔진 전체 차단(메신저 미리보기 봇만 허용)이에요.
`SITE_URL`이 `PROD_URL`(https://dongnekokkok.kr)과 같아지는 순간 아래가 자동으로 바뀌어요(src/config.ts `NOINDEX_ALL`).

- robots.txt: 전체 허용 + `Sitemap: https://dongnekokkok.kr/sitemap-index.xml`
- 모든 화면의 `noindex` 해제(색인 기준 미달 화면은 계속 noindex·사이트맵 제외)
- canonical, og:url, og:image, 사이트맵, RSS, 구조화 데이터 주소가 전부 새 도메인

## 1. 도메인 연결 (Cloudflare)
1. 도메인 구매 후 Cloudflare에 네임서버 연결.
2. Workers & Pages → `dongnekokkok` → Custom domains에 `dongnekokkok.kr`, `www.dongnekokkok.kr` 추가.
3. Settings → Environment variables(Production)에서 `SITE_URL`을 `https://dongnekokkok.kr`로 바꾸거나 지우고 다시 배포.
4. 확인: `https://dongnekokkok.kr/robots.txt`에 `Allow: /`와 Sitemap 줄이 보이고, 홈 소스에 `noindex`가 없어야 해요.

## 2. 옛 주소 정리 (중복 색인 방지)
- 코드로 이미: `www.dongnekokkok.kr`·`dongnekokkok.pages.dev`로 들어오면 화면이 정식 도메인이 열리는지 확인한 뒤 같은 경로로 옮겨요(BaseLayout). 아래 대시보드 301은 더 깔끔한 방법이라 시간 날 때 걸어 두면 좋아요.
- `www` → 맨 도메인 301: Rules → Redirect Rules(`www.dongnekokkok.kr/*` → `https://dongnekokkok.kr/${1}`, 쿼리 유지).
- `dongnekokkok.pages.dev` → 새 도메인 301: Bulk Redirects(경로·쿼리 유지). 미리보기 주소(`<브랜치>.dongnekokkok.pages.dev`)는 그대로 둬요.
- 리다이렉트를 걸기 전에도 public/_headers가 `*.pages.dev`에 `X-Robots-Tag: noindex`를 붙여 둬요.

## 3. 도메인에 묶인 키 (안 하면 지도·검색·의견이 멈춰요)
- VWorld: 서비스 URL에 `https://dongnekokkok.kr` 추가(개발키 2027-05-26 만료 → 운영키 신청 때 함께).
- 주소검색(juso.go.kr): 승인키 서비스 URL에 새 도메인 추가(개발키 2027-02-25 만료).
- Turnstile(의견 보내기): 위젯 Hostnames에 새 도메인 추가.

## 4. 검색엔진 등록
**구글 서치 콘솔**
1. 속성 추가 → '도메인' 속성 → Cloudflare DNS에 TXT 레코드(콘솔이 Cloudflare면 자동 추가 버튼을 줘요).
   HTML 태그 방식을 쓰면 값을 Pages 환경변수 `GOOGLE_SITE_VERIFICATION`에 넣고 재배포(홈에만 출력).
2. Sitemaps에 `sitemap-index.xml` 제출.
3. URL 검사로 홈, `/rent/`, `/parking/`, `/muin/`, `/guide/` 색인 요청.

**네이버 서치어드바이저**
1. 사이트 등록 `https://dongnekokkok.kr` → 'HTML 태그' 확인 → content 값을 `NAVER_SITE_VERIFICATION` 환경변수에 넣고 재배포 후 확인.
2. 요청 → 사이트맵 제출: `https://dongnekokkok.kr/sitemap-index.xml`
3. 요청 → RSS 제출: `https://dongnekokkok.kr/rss.xml` (생활 가이드 + 무인발급기 가이드)
4. 요청 → 웹 페이지 수집: 홈과 도구 첫 화면 몇 개.
5. 검증 → robots.txt·웹 페이지 최적화로 홈 한 번 점검.

**다음(카카오)**: 다음 검색 등록(register.search.daum.net)에 사이트 등록.
**빙**: Bing Webmaster Tools → '구글 서치 콘솔에서 가져오기'.

## 5. 공유 미리보기
- 카카오톡: 카카오 개발자 '공유 디버거'에서 홈·도구 주소의 캐시 초기화.
- 이미지를 바꾸면 BaseLayout의 `og…png?v=`, src/lib/og.ts의 `?v=`를 올려요.

## 6. 1~2주 뒤 확인
- 구글: 서치 콘솔 '페이지' 보고서(색인됨/제외 이유), `site:dongnekokkok.kr`.
- 네이버: 서치어드바이저 '사이트 진단'의 수집 현황.
- 리치 결과 테스트(search.google.com/test/rich-results)로 홈(WebSite·Organization), 발급기 상세(Place), 가이드(Article) 확인.

## 7. 색인이 안 늘 때 (2026-12-07)
- Actions → '구글 색인 진단' → Run workflow. 사이트맵 상태와 갈래별(동 화면·집값·집 공부·약국…) 표본 URL 검사 결과가 요약에 나와요(`scripts/gsc-diagnose.ts`, 읽기 전용).
- 2026-12-07 첫 진단: 막힌 곳 없음(noindex·robots·정규 주소 모두 정상). 구글이 가져간 10곳은 모두 색인됨. 나머지는 '발견됨 - 아직 안 가져감'(48/67)·'아직 모름'(9/67) = 새 도메인이라 구글이 하루에 가져가는 양이 적은 탓.
- 그래서: 사이트맵에서 주차장 한 곳 화면(약 5,400개, 전체의 65%)을 뺌 → 동 화면·집 공부 글이 앞으로. 동 화면 제목은 'OO구 OO동 살기 어때요? 출근 N분·막차·월세'.
- 사람이 할 일: 서치 콘솔 URL 검사 → '색인 생성 요청'(하루 10개쯤)으로 /kok/, /rent/, /guide/first/, /kok/to/ 같은 첫 화면부터. 바깥 링크(블로그 글 등)가 생기면 구글이 더 자주 와요.

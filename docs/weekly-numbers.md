# 매주 월요일 숫자

2026-12-03 사용자 ㅇㅇ(사전 부검 위험 1 "만들기만 하고 아무도 안 봤다", 위험 4 "검색에서 안 잡혔다").
매주 월요일 새벽 03:47에 GitHub Actions(`.github/workflows/weekly-numbers.yml`)가 지난주(월~일) 숫자를 모아 그 전 주와 비교하고,
이슈 **'매주 숫자(월요일)'**에 댓글로 남겨요. 04:10 전체 점검이 그 댓글도 읽어 아침 보고에 한 줄로 넣어요(지난주 대비, 3주 정체면 경고, 연결 안 된 칸 안내. 2026-12-03 사용자 '숫자 보고도 전체 점검에 합쳐').

| 숫자 | 어디서 | 필요한 것(GitHub 비밀값) | 없으면 |
|---|---|---|---|
| 하루 평균 방문, 페이지 본 수 | Cloudflare Web Analytics | `CF_ANALYTICS_TOKEN`(또는 배포용 `CLOUDFLARE_API_TOKEN`에 권한 추가) + `CLOUDFLARE_ACCOUNT_ID` | 대시보드 링크 |
| 구글 검색 노출·클릭 | 서치 콘솔 검색 실적 | `GSC_SA_JSON` | 서치 콘솔 링크 |
| 구글 색인 비율 | 사이트맵 주소 100개를 골라 URL 검사 | `GSC_SA_JSON` | 서치 콘솔 링크 |
| 네이버 검색 노출·클릭 | 서치어드바이저 | 자동으로 가져올 API가 없음 | 늘 링크 |
| 동네 찾기 시작·끝까지 | 사이트 `/api/ev` | `CHECK_ADMIN_KEY`(Cloudflare에 넣은 것과 같은 값) | 통계 화면 링크 |

키가 하나도 없어도 돌아가요. 없는 칸만 '연결 전'으로 쓰고 볼 곳 링크를 줘요.
비밀값 넣는 곳: GitHub 저장소 → Settings → Secrets and variables → Actions → New repository secret. 키는 채팅에 붙이지 않아요.

## 1. Cloudflare 방문 수 (5분)

- 배포용 토큰(`CLOUDFLARE_API_TOKEN`, docs/deploy.md)을 이미 만들었거나 만들 거면: 그 토큰 권한에 **Account · Account Analytics · Read** 한 줄만 더해요. 그럼 새 비밀값은 필요 없어요.
- 따로 만들려면: Cloudflare → 오른쪽 위 사람 아이콘 → My Profile → API Tokens → Create Token → Custom token
  → 권한 **Account · Account Analytics · Read** → Create → 나온 값을 GitHub 비밀값 `CF_ANALYTICS_TOKEN`으로.
- `CLOUDFLARE_ACCOUNT_ID`: Cloudflare 첫 화면 주소창 `dash.cloudflare.com/여기글자` 부분.
- (선택) 계정에 다른 사이트도 Web Analytics를 켜 뒀다면 저장소 **변수**(Variables) `CF_SITE_TAG`에 dongnekokkok 사이트 태그를 넣어요.

## 2. 구글 서치 콘솔 (10분)

구글이 "로봇 계정"(서비스 계정)에게 서치 콘솔을 읽기만 하게 허락하는 방식이에요.

1. https://console.cloud.google.com 에서 새 프로젝트(이름 아무거나) 만들기.
2. 위 검색창에 "Google Search Console API" → **사용**.
3. 왼쪽 메뉴 IAM 및 관리자 → 서비스 계정 → **서비스 계정 만들기** → 이름 아무거나 → 역할은 건너뛰고 완료.
4. 만든 서비스 계정 → 키 → 키 추가 → 새 키 → **JSON** → 파일이 내려받아져요.
5. 서치 콘솔(search.google.com/search-console) → dongnekokkok.kr → 설정 → 사용자 및 권한 → 사용자 추가 →
   서비스 계정 이메일(…@….iam.gserviceaccount.com) 넣고 권한 **제한됨**.
6. 내려받은 JSON 파일을 메모장으로 열어 **내용 전체**를 GitHub 비밀값 `GSC_SA_JSON`에 붙여 넣기. 그다음 파일은 지워요.

속성 이름은 `sc-domain:dongnekokkok.kr`(도메인 속성) → `https://dongnekokkok.kr/`(주소 속성) 순서로 알아서 찾아요. 다르면 저장소 변수 `GSC_SITE`에 넣어요.
구글 숫자는 하루이틀 늦게 모여서 월요일 아침엔 일요일 숫자가 덜 들어와 있을 수 있어요.

## 3. 동네 찾기 수

Cloudflare → dongnekokkok → Settings → Variables and Secrets의 `CHECK_ADMIN_KEY`와 **같은 값**을 GitHub 비밀값 `CHECK_ADMIN_KEY`로 넣어요.

## 판단 기준(사전 부검)

- 방문·동네 찾기 숫자가 몇 주째 안 오르면 새 기능을 잠깐 멈추고 왜 그런지 봐요.
- 2월 말에 구글 색인 비율이 30%가 안 되면 위험 신호(동 페이지를 늘리기보다 진짜 질문에 답하는 글 쪽으로).

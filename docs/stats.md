# 방문 통계

2026-12-02 사용자: 동네 찾기에서 사람들이 어디서 멈추는지 보고 싶다(핵심 지표 = 끝까지 해 본 비율). 무료, 쿠키 없음, 개인정보 없음.

| 무엇을 | 어떻게 | 어디서 봐요 |
|---|---|---|
| 페이지 방문 수, 들어온 경로, 많이 본 페이지, 폰/PC | Cloudflare Web Analytics(쿠키 없는 분석, 무료) | Cloudflare 대시보드 → Web Analytics |
| 동네 찾기 단계별 수 | 단계마다 `/api/ev`에 단계 이름 하나만 보냄 → D1 `ev` 표에 날짜·단계별 개수 | `https://<사이트>/api/ev` (운영자 키) |

## 동네 찾기 단계

처음부터 시작한 사람(주소에 고른 값이 없을 때)만, 한 번 해 보는 동안 단계마다 한 번 세요.

`open` 시작(오가는 곳 화면) → `to` 오가는 곳·관심 지역을 고름 → `list` 결과 목록(**끝까지 해 봄**) → `dong` 결과에서 동네 하나 열어 봄 → `rent` 집 구경 → `cand` 담은 동네 나란히. `price`는 결과에서 집값을 바꿔 본 수예요.

2026-12-07부터(사용자 A안) 첫 화면이 '오가는 곳'이고, 고르면 기본 예산으로 바로 결과가 나와요. 그 전 숫자(`open`=중요한 것 화면, `to`=회사·학교 화면, `price`=집값 화면)와 단계 뜻이 달라요.

- `link`: 공유 링크·새로 고침으로 결과부터 연 횟수(단계 비율에는 넣지 않음).
- 세지 않는 경우: localhost, 자동 점검 브라우저(webdriver), 브라우저의 추적 거부(GPC) 신호, **운영자·점검 기기**(`/api/ev?me=1`을 한 번 열거나 그 화면의 '이 기기는 세지 않기'를 켠 브라우저).
- ⚠ 2026-12-07 확인: 11/30~12/6 '시작 57'은 대부분 12-02·03 우리 점검·시험(그때는 첫 화면이 곧 동네 찾기라 첫 화면만 열어도 '시작'). 12-04~06은 시작 2번. 사용자 PC의 Claude 브라우저·사용자 본인 브라우저에서 `/api/ev?me=1`을 한 번 열어 두면 섞이지 않아요.
- 매주 숫자(이슈 #309)에 단계별 줄과 /kok/ 연 수(Cloudflare)가 같이 나와요. 손으로 돌릴 때는 Actions → '매주 숫자' → Run workflow에서 comment를 끄면 댓글 없이 실행 기록에만 남아요.
- 보내지 않는 것: 회사·학교, 예산, 고른 동, 위치, 기기 정보. 쿠키·기기 저장소에 쓰지 않아요(운영자·점검 기기 표시만 읽어요). 코드: `src/scripts/funnel.ts`, `functions/api/ev.ts`, `functions/lib/stats.ts`, 테스트 `scripts/test/stats.test.ts`.

## 손님 화면 오류 수(2026-12-07)

손님 브라우저에서 JS 오류가 나면 `/api/err`에 칸 이름 하나(`종류.화면 묶음.우리 코드인지`, 예: `TypeError.rent.ours`)만 보내 D1 `err` 표에 날짜별 개수로 쌓아요. 오류 문구·스택·주소 전체·위치·기기 정보는 보내지 않아요. 한 번 들어와 다섯 번까지, 같은 칸은 한 번. 세지 않는 경우는 단계 세기와 같아요.

- 종류: TypeError·ReferenceError·SyntaxError·RangeError·load(화면 조각 못 받음)·promise(처리 안 된 약속)·other. 화면 묶음: home·rent·kok·apply·guide·my·parking·other. 우리 코드(ours)·바깥 스크립트(outside).
- 매주 숫자(이슈 #309)에 '화면 오류' 한 줄: 지난주 합계·전주 대비·많은 것 셋. '우리 코드'가 늘면 그 화면부터 봐요.
- 손으로 볼 때: `curl -H "x-kk-key: $CHECK_ADMIN_KEY" https://dongnekokkok.kr/api/err?days=14`
- 코드: `src/scripts/err-count.ts`, `functions/api/err.ts`, `functions/lib/errs.ts`, 테스트 `scripts/test/errs.test.ts`. 설정은 단계 세기와 같아서(KK_DB·CHECK_ADMIN_KEY) 따로 할 일 없어요.

## 켜는 법 (한 번)

1. **Cloudflare Web Analytics**: 대시보드 → Workers & Pages → dongnekokkok → **Metrics** → Web Analytics **Enable**. 다음 배포부터 모든 페이지에 Cloudflare가 측정 스크립트를 자동으로 넣어요(코드 수정 없음).
2. **단계 수**: D1 바인딩 `KK_DB`는 동네 한 표 때 이미 걸어 둔 것을 같이 써요. 표(`ev`)는 첫 요청 때 자동으로 만들어져요.
3. **운영자 키**: Settings → Variables and Secrets에 `CHECK_ADMIN_KEY`(아무 긴 글자, 암호화)가 없으면 넣고 재배포. 정보 확인 '확인 필요' 목록과 같은 키예요.

## 보는 법

`https://<사이트>/api/ev`를 열고 운영자 키를 넣으면 기간별 단계 막대(시작한 사람 중 %)와 날짜별 표가 나와요. 검색에는 안 나오게(noindex) 해 뒀어요. 키는 그 탭 안에서만 기억해요.

## 개인정보처리방침

`/privacy/` 2항 '쿠키, 광고, 방문 통계'에 두 가지를 적었어요. 세는 항목을 늘리면 방침도 같이 고쳐요.

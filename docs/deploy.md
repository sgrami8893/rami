# 배포 방식(2026-12-03부터)

Cloudflare 무료 요금은 Git 빌드가 한 달 500번이고 한 번에 하나씩만 빌드해서, 연달아 병합하면 줄이 서고 12월 초에 한도에 닿을 뻔했다. 그래서 바꿨다.

## 규칙
- **모든 작업 PR은 `dev`로 병합한다**(main 아님). 자료 자동 갱신 봇도 `dev`에 커밋한다.
- **하루 한 번 새벽 02:30(한국 시각, 2026-12-03 사용자 요청)** `.github/workflows/deploy.yml`이 dev를 main으로 한꺼번에 올리고 사이트에 배포한다(묶음 배포). dev에 새것이 없으면 아무것도 안 한다.
- 급하면 바로 올리기: Actions → '배포' → Run workflow → 'dev를 사이트에 올리기(묶음 배포)'.
  `gh api -X POST repos/sgrami8893/rami/actions/workflows/deploy.yml/dispatches -f ref=main -f 'inputs[what]=dev를 사이트에 올리기(묶음 배포)'`
- dev에 병합될 때마다 미리보기 https://dev.dongnekokkok.pages.dev 에 올라간다(검색 차단, 네이버 지도 키가 이 주소엔 안 묶여 있어 브이월드 지도로 보임, Functions의 D1 등은 미리보기 설정을 따름).
- 빌드는 GitHub Actions에서 하고 `wrangler pages deploy`(직접 올리기)로 Cloudflare에 올린다. 직접 올리기는 Git 빌드 500번에 세지 않는다.
- 누군가 main에 바로 병합해도 그 커밋을 Actions가 빌드해 올린다(되도록 dev로).
- PR 브랜치를 dev 최신으로 맞춘 뒤 병합한다. dev와 main이 엇갈리면 묶음 배포가 main을 dev에 먼저 합친다(겹치면 '배포 실패' 이슈).

## 배포 뒤 확인·되돌리기(2026-12-07)
- 실사이트에 올리면 `.github/workflows/after-deploy.yml`이 1분 뒤 주요 화면 7개(`scripts/lib/smoke.ts` SMOKE_PAGES)를 PC 1440·폰 390으로 연다(`scripts/e2e/smoke.mjs`).
- **깨짐**(안 열림·빈 화면·지도 안 뜸·핀 0개)이 2분 뒤 다시 봐도 같으면 Cloudflare Pages를 배포 전 버전(`canonical_deployment`)으로 되돌리고 이슈 '배포 뒤 확인: 되돌렸어요'를 연다. main 브랜치는 그대로라 dev에서 고친 뒤 다시 배포한다. 다음 배포가 확인을 통과하면 이슈가 닫힌다.
- **살펴볼 것**(네이버 대신 예비 지도·브라우저 JS 오류·20초 넘게 느림)은 되돌리지 않고 이슈 '배포 뒤 확인: 살펴볼 것'에 한 번만 쓴다(같은 내용이면 다시 안 씀).
- 확인 도구가 못 돌면 되돌리지 않고 이슈 '배포 뒤 확인: 확인 못 함'.
- 손으로: Actions → '배포 뒤 확인' → Run workflow(확인만, 되돌리기 없음). 화면을 늘리려면 SMOKE_PAGES에 한 줄.
- 되돌린 걸 손으로 풀려면 Cloudflare → dongnekokkok → Deployments에서 원하는 배포 '…' → Rollback.

## 준비(한 번, 사용자)
GitHub 저장소 → Settings → Secrets and variables → Actions → New repository secret:

| 이름 | 어디서 |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Cloudflare → My Profile → API Tokens → Create Token → Custom token, 권한 Account · Cloudflare Pages · Edit |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare → Workers & Pages 오른쪽(또는 계정 홈 주소창 dash.cloudflare.com/**여기**) |
| `PUBLIC_NAVER_MAP_KEY`, `PUBLIC_JUSO_KEY` (+ Cloudflare에 있으면 `PUBLIC_TURNSTILE_SITE_KEY`, `PUBLIC_MAP_KEY`, `MAP_PROVIDER`) | Cloudflare → dongnekokkok → Settings → Variables and Secrets(프로덕션)의 값을 그대로 |

`SITE_URL`은 넣지 않는다(기본값이 정식 도메인). Functions가 쓰는 비밀값(FEEDBACK_SECRET 등)·D1 연결은 Cloudflare 설정에 그대로 둔다.
키가 없으면 묶음 배포는 테스트·빌드만 확인하고 main에 올려 Cloudflare Git 빌드가 배포한다(전환 전 상태).

## 전환 마지막(키를 넣고 Actions 배포가 한 번 성공한 뒤)
Cloudflare → Workers & Pages → dongnekokkok → Settings → Build → Branch control → 'Enable automatic production branch deployments' 끄기 → Save. 이후 Cloudflare는 직접 빌드하지 않는다(`[CF-Pages-Skip]`도 필요 없음).

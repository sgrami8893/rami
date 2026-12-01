# 동네 한 표 · 정보 확인 (사용자 참여)

2026-12-01 사용자 "사용자 참여 컨텐츠". 험담·개인정보 위험이 있는 자유 글(후기·댓글)은 받지 않고 **누르기만** 해요.

| 기능 | 어디에 | 무엇을 | 보여 주는 것 |
|---|---|---|---|
| 동네 한 표 | 동 페이지(`/kok/…/{동}/`) | 질문 3개(밤에 조용한 편, 언덕, 장보기)에 그래요/아니에요 | 10명이 넘으면 %, 그 전엔 인원만 |
| 정보 확인 | 약국·공중화장실 목록에서 고른 줄 | 지금도 있어요 / 문이 잠겨 있어요 / 자리가 달라요 / 아예 없어졌어요 | 최근 3달 '있어요' 인원·날짜, 다르다는 답이 3명 이상이고 '있어요'보다 많으면 '확인 필요' |

- 질문은 `src/lib/participate.ts`(화면)와 `functions/lib/participate.ts`(서버) 두 곳에 같은 키로 있어요. **안전·치안·사람 평가 질문은 넣지 않아요**(판정 금지 원칙).
- 저장은 개수만(동·질문별, 장소·날짜별). IP·기기·쿠키·계정은 저장하지 않아요. 같은 브라우저 중복은 localStorage 표시, 봇은 Turnstile(의견 보내기와 같은 키)로 막아요.
- 서버가 준비되지 않으면(`/api/vote`가 503) 두 칸 모두 화면에 나오지 않아요.

## 켜는 법 (한 번, 3분)

1. Cloudflare 대시보드 → **Storage & Databases → D1 SQL Database → Create** → 이름 `dongnekokkok` → 만들기. (표는 첫 요청 때 자동으로 만들어져요. SQL을 직접 돌릴 필요 없어요.)
2. **Workers & Pages → dongnekokkok(Pages 프로젝트) → Settings → Bindings → Add → D1 database** → 변수 이름 `KK_DB`, 데이터베이스 `dongnekokkok` → 저장. Production(필요하면 Preview도)에 걸어요.
3. (선택) 같은 화면 **Variables and Secrets**에 `CHECK_ADMIN_KEY`(아무 긴 글자, 암호화) → '확인 필요' 목록을 볼 때 써요.
4. **Deployments**에서 최근 배포를 **Retry deployment**(바인딩은 다음 배포부터 붙어요).

`TURNSTILE_SECRET_KEY`와 빌드 변수 `PUBLIC_TURNSTILE_SITE_KEY`는 의견 보내기에서 이미 넣어 둔 것을 같이 써요.

## '확인 필요' 장소 고치기

```
curl -H "x-kk-key: <CHECK_ADMIN_KEY>" https://<사이트>/api/check?list=1
```
나온 장소(id·종류·답 개수)를 원천 자료와 견줘요. 약국은 다음 달 자동 갱신에서 원천이 바뀌면 저절로 반영되고, 공중화장실은 다음 CSV 갱신 때 확인해요. 원천이 그대로인데 현장이 다르면 원천 기관에 알리는 것이 바른 순서예요(우리 자료만 몰래 고치지 않음).

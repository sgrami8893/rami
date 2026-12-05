# 동네콕콕 날짜별 자료 기록

사이트 자료(dev 브랜치 src/data)는 갱신 때마다 덮어써져요. 이 브랜치는 매주 일요일 그 주의 동·건물 요약값을 날짜 폴더로 남겨요.
만드는 곳: dev 브랜치 `scripts/data-history.ts`(+ `scripts/history/collect.ts`), `.github/workflows/data-history.yml`.

- `index.json`: 묶음마다 칸 이름(cols)·설명·마지막으로 바뀐 날짜(last). 날짜마다 새로 쓴 묶음(dates).
- `YYYY/YYYY-MM-DD/<묶음>.json`: 그 주에 바뀐 묶음만 있어요. 어떤 날의 값은 그 날짜 이하에서 가장 최근 파일이에요.
- 묶음: rent(동·시군구 전월세 가운데 값·재계약 %), day(동마다 '여기 살면 하루' 숫자), bld(건물별 최근 12개월 요약, 달마다 한 번),
  care(법정동 약국·밤 병원 곳 수), park(공영주차장 곳·면 수), lasttrain(역별 막차), crowd(출근길 붐빔).
- 원자료(거래 한 건·가게 이름·전화)와 개인 정보는 없어요. 숫자는 만 원·분·곳 수.
- 이 브랜치는 사이트 빌드·배포와 상관없어요. dev·main에 병합하지 마세요.

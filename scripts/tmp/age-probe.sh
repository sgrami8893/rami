#!/bin/bash
# 임시: 연령 API 어느 방식이 빠른지 재기(병합 전 삭제)
B="https://apis.data.go.kr/1741000/stdgSexdAgePpltn/selectStdgSexdAgePpltn?serviceKey=${DATA_GO_KR_KEY}&type=JSON&regSeCd=1"
for ym in 202610 202609; do
for q in "stdgCd=1111000000&lv=3&numOfRows=10" "stdgCd=1111000000&lv=3&numOfRows=100" "stdgCd=1111014000&lv=7&numOfRows=10" "stdgCd=1111014000&lv=4&numOfRows=10" "stdgCd=1162000000&lv=3&numOfRows=100" "stdgCd=1100000000&lv=3&numOfRows=10"; do
  s=$(date +%s)
  out=$(curl -s --max-time 150 "$B&srchFrYm=$ym&srchToYm=$ym&pageNo=1&$q" | head -c 400 | tr -d '\n')
  e=$(date +%s)
  echo "$ym $q -> $((e - s))s :: ${out:0:300}"
done; done

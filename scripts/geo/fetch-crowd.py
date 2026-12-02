#!/usr/bin/env python3
"""서울교통공사 지하철 혼잡도(공공데이터포털 15071311, odcloud): 역 × 상하선(내외선) × 평일/토/일 × 30분 칸 혼잡도(%).
분기마다 새 파일이 올라온다 → 문서(infuser)에서 가장 최근 파일 경로를 골라 다 받는다. 키: DATA_GO_KR_KEY.
나오는 것: .cache/crowd/rows.json (원본 줄 그대로) + 파일 날짜.
"""
import json, os, re, sys, urllib.parse, urllib.request

DOC = 'https://infuser.odcloud.kr/oas/docs?namespace=15071311/v1'
K = os.environ.get('DATA_GO_KR_KEY', '')


def get(url):
    with urllib.request.urlopen(url, timeout=60) as r:
        return json.loads(r.read())


if __name__ == '__main__':
    if not K:
        sys.exit('DATA_GO_KR_KEY 비밀값이 없어요')
    doc = get(DOC)
    paths = sorted(((re.search(r'_(\d{8})\s*$', v['get']['summary']) or [None, ''])[1], p) for p, v in doc['paths'].items())
    d, path = paths[-1]
    print('파일', d, path, flush=True)
    rows, page = [], 1
    while True:
        j = get(f'https://api.odcloud.kr/api{path}?' + urllib.parse.urlencode({'serviceKey': K, 'page': page, 'perPage': 1000, 'returnType': 'JSON'}))
        rows += j.get('data', [])
        if len(rows) >= j.get('totalCount', 0) or not j.get('data'):
            break
        page += 1
    os.makedirs('.cache/crowd', exist_ok=True)
    json.dump({'at': d, 'rows': rows}, open('.cache/crowd/rows.json', 'w'), ensure_ascii=False)
    print(f'줄 {len(rows)}', flush=True)

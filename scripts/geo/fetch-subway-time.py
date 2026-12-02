#!/usr/bin/env python3
"""수도권 도시·광역철도 역별 열차 시각표 받기(철도산업정보센터 OpenAPI, 저작권표시).

GitHub Actions에서만 돈다(철도산업정보센터는 클라우드 개발 환경에서 막혀 있음). 키는 비밀값 KRIC_KEY.
센터 요청: 요청 횟수 제한은 없지만 매크로처럼 자주 부르지 말고 한 번에 모아 받기 → 석 달에 한 번 한꺼번에 받는다.
역 코드는 레일포털 자료실 '운영기관_역사_코드정보'(data.kric.go.kr/rips/M_04_02/detail.do?id=18) 엑셀을 그때그때 받는다.

나오는 것: .cache/kric/codes.csv(역 코드 표), .cache/kric/tt-{요일코드}.json.gz
  {"운영기관|노선|역코드": [[열차번호, 도착 "HHMMSS"|null, 출발 "HHMMSS"|null], ...]}
요일코드: 8 평일, 7 토요일, 9 휴일.
"""
import csv, gzip, io, json, os, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

OUT = '.cache/kric'
CODES_URL = 'https://data.kric.go.kr/rips/download.file?type=L&id=18&answerId=18&fileId=1'
API = 'https://openapi.kric.go.kr/openapi/trainUseInfo/subwayTimetable'
# 수도권 밖(부산·대구·대전·광주, 동해선·대경선)은 뺀다
SKIP_OPR = {'BG', 'BS', 'DG', 'DJ', 'GJ'}
SKIP_LN = {('KR', 'K6'), ('KR', 'K7')}


def get(url, tries=4, timeout=60):
    for i in range(tries):
        try:
            with urllib.request.urlopen(url, timeout=timeout) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            if i == tries - 1:
                raise
            time.sleep(3 * (i + 1))


def codes():
    os.makedirs(OUT, exist_ok=True)
    import openpyxl  # Actions에서 pip install openpyxl
    wb = openpyxl.load_workbook(io.BytesIO(get(CODES_URL)), read_only=True)
    rows = []
    for ws in wb.worksheets:
        for i, r in enumerate(ws.iter_rows(values_only=True)):
            r = [str(v or '').strip() for v in (r or ())[:6]]
            # 머리줄·빈 줄·제목 줄은 건너뛴다(역 코드 줄만: 칸 6개, 둘째 줄부터)
            if len(r) < 6 or not r[0] or not r[4] or r[0] == 'RAIL_OPR_ISTT_CD':
                continue
            rows.append(r)
    with open(f'{OUT}/codes.csv', 'w', newline='') as f:
        w = csv.writer(f)
        w.writerow(['opr', 'opr_nm', 'ln', 'ln_nm', 'stin', 'stin_nm'])
        w.writerows(rows)
    return [r for r in rows if r[0] not in SKIP_OPR and (r[0], r[2]) not in SKIP_LN]


def one(key, day):
    opr, ln, stin = key
    q = urllib.parse.urlencode({'serviceKey': KEY, 'format': 'json', 'dayCd': day, 'railOprIsttCd': opr, 'lnCd': ln, 'stinCd': stin})
    j = json.loads(get(f'{API}?{q}'))
    code = j.get('header', {}).get('resultCode')
    if code == '03':
        return key, []
    if code != '00':
        raise RuntimeError(f'{key} {day}: {j.get("header")}')
    return key, [[b['trnNo'], b.get('arvTm'), b.get('dptTm')] for b in j.get('body') or []]


if __name__ == '__main__':
    KEY = os.environ.get('KRIC_KEY', '')
    if not KEY:
        sys.exit('KRIC_KEY 비밀값이 없어요')
    days = (sys.argv[1] if len(sys.argv) > 1 else '8,9').split(',')
    st = codes()
    keys = sorted({(r[0], r[2], r[4]) for r in st})
    print(f'역 {len(keys)}곳 · 요일 {days}', flush=True)
    for day in days:
        out, empty, t0 = {}, 0, time.time()
        # 한 번에 3개씩만(센터 부담 줄이기)
        with ThreadPoolExecutor(3) as ex:
            for n, (k, rows) in enumerate(ex.map(lambda k: one(k, day), keys), 1):
                if rows:
                    out['|'.join(k)] = rows
                else:
                    empty += 1
                if n % 100 == 0:
                    print(f'  {day}: {n}/{len(keys)} ({time.time() - t0:.0f}s)', flush=True)
        with gzip.open(f'{OUT}/tt-{day}.json.gz', 'wt') as f:
            json.dump(out, f, separators=(',', ':'), ensure_ascii=False)
        print(f'요일 {day}: 시각표 있는 역 {len(out)}곳, 없는 역 {empty}곳, 열차 정차 {sum(map(len, out.values()))}번', flush=True)

#!/usr/bin/env python3
"""수도권 전철 막차 계산(scripts/geo/fetch-subway-time.py 가 받은 시각표 → 우리 역 그래프 src/data/subway.json 의 역 번호).

나오는 것
1) src/data/lasttrain.json  역마다 방향별 막차(동 화면 '이 동네 역 막차')
   {v, src, at, d: {"역번호": [[다음 역 번호, 그 방향 막차의 종착역 번호, 평일 분, 휴일 분], ...]}}
   분은 그날 0시부터(자정 넘으면 24*60 이상). 휴일 시각표가 없으면 -1.
2) src/data/late.json  밤 늦은 열차(22시 이후 출발하는 칸이 있는 열차)의 정차 순서(동네 찾기 '회사에서 막차로 집까지')
   {v, at, from: 22*60, wk: [[역번호, 분, 역번호, 분, ...], ...], hol: [...]}
판단 없이 시각표 그대로. 열차번호가 같은 정차들을 시간순으로 이어 열차 하나의 길로 본다(같은 노선 안에서만).
"""
import csv, json, re, sys, zlib, collections
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / '.cache/kric'
LATE_FROM = 22 * 60

LINE = {  # 철도산업정보센터 노선 이름 → 우리 그래프 노선 이름
    **{f'{i}호선': f'{i}호선' for i in range(1, 10)},
    '수인분당': '수인분당선', '경의중앙': '경의중앙선', '경춘': '경춘선', '경강': '경강선', '서해선': '서해선',
    '공항': '공항철도', '신분당': '신분당선', '에버라인': '용인경전철', '의정부': '의정부경전철', '우이신설': '우이신설선',
    '김포골드라인': '김포골드라인', '신림선': '신림선', '자기부상': '자기부상', '인천1호선': '인천지하철 1호선', '인천2호선': '인천지하철 2호선',
}


def norm(s):
    s = re.sub(r'\(.*?\)', '', s or '').replace(' ', '').replace('·', '').replace('.', '')
    return s[:-1] if len(s) > 2 and s.endswith('역') else s


def mins(t):
    if not t or len(t) < 4:
        return None
    m = int(t[:2]) * 60 + int(t[2:4])
    return m + 24 * 60 if m < 3 * 60 else m  # 새벽 3시 전은 전날 밤의 연장


def main():
    g = json.loads((ROOT / 'src/data/subway.json').read_text())
    idx = {}
    for i, (nm, ln, *_r) in enumerate(g['s']):
        idx.setdefault((ln, norm(nm)), i)
    codes = list(csv.DictReader(open(CACHE / 'codes.csv')))
    kmap, miss = {}, collections.Counter()
    for r in codes:
        ln = LINE.get(r['ln_nm'])
        if not ln or r['opr'] in ('BG', 'BS', 'DG', 'DJ', 'GJ') or (r['opr'], r['ln']) in (('KR', 'K6'), ('KR', 'K7')):
            continue
        i = idx.get((ln, norm(r['stin_nm'])))
        if i is None:
            miss[f"{r['ln_nm']} {r['stin_nm']}"] += 1
            continue
        kmap['|'.join((r['opr'], r['ln'], r['stin']))] = i
    print(f'역 코드 맞춤: {len(kmap)}곳, 못 맞춘 곳 {len(miss)}', file=sys.stderr)
    if miss:
        print('  ' + ', '.join(list(miss)[:80]), file=sys.stderr)

    out_last, late = {}, {}
    for day, tag in (('8', 'wk'), ('9', 'hol')):
        f = CACHE / f'tt-{day}.json.gz'
        if not f.exists():
            continue
        tt = json.loads(zlib.decompressobj(16 + zlib.MAX_WBITS).decompress(f.read_bytes()))  # gzip 한 덩어리만(뒤에 붙은 것 무시)
        trains = collections.defaultdict(list)  # (노선, 열차번호) → [(분, 역번호)]
        for key, rows in tt.items():
            i = kmap.get(key)
            if i is None:
                continue
            ln = g['s'][i][1]
            for trn, arv, dpt in rows:
                m = mins(dpt) or mins(arv)
                if m is not None:
                    trains[(ln, trn)].append((m, i, mins(dpt)))
        last = collections.defaultdict(dict)  # 역 → 다음 역 → (분, 종착)
        late_rows = []
        for (_ln, _trn), stops in trains.items():
            stops.sort()
            # 같은 역 두 번(순환·회차) 정리: 시간순 그대로 두되 바로 이어진 같은 역은 하나로
            seq = [s for k, s in enumerate(stops) if k == 0 or s[1] != stops[k - 1][1]]
            if len(seq) < 2:
                continue
            term = seq[-1][1]
            for k in range(len(seq) - 1):
                m, i, dep = seq[k]
                if dep is None:
                    continue
                nxt = seq[k + 1][1]
                cur = last[i].get(nxt)
                if cur is None or dep > cur[0]:
                    last[i][nxt] = (dep, term)
            if seq[-2][0] >= LATE_FROM:
                late_rows.append([v for m, i, _d in seq if m >= LATE_FROM - 30 for v in (i, m)])
        late[tag] = late_rows
        for i, d in last.items():
            for nxt, (m, term) in d.items():
                row = out_last.setdefault(str(i), {}).setdefault(nxt, [nxt, term, -1, -1])
                if tag == 'wk':
                    row[1] = term
                row[2 if tag == 'wk' else 3] = m
        print(f'{tag}: 열차 {len(trains)}편, 늦은 열차 {len(late_rows)}편', file=sys.stderr)

    src = '철도산업정보센터 열차별 운행시각표(도시·광역철도)'
    at = date.today().isoformat()
    (ROOT / 'src/data/lasttrain.json').write_text(json.dumps(
        {'v': 1, 'src': src, 'at': at, 'd': {k: list(v.values()) for k, v in sorted(out_last.items(), key=lambda x: int(x[0]))}},
        ensure_ascii=False, separators=(',', ':')))
    (ROOT / 'src/data/late.json').write_text(json.dumps(
        {'v': 1, 'src': src, 'at': at, 'from': LATE_FROM - 30, 'wk': late.get('wk', []), 'hol': late.get('hol', [])}, separators=(',', ':')))


if __name__ == '__main__':
    main()

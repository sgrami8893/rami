"""동네 콕보기 출퇴근(지하철) 어림 시간용 수도권 전철 그래프를 만든다.

입력(scripts/geo/subway-src/, 사용자가 2026-12-01 올린 공공데이터 원본):
  - seoul-metro-dist-240810.csv : 서울교통공사 역간거리 및 소요시간(1~8호선, 2024-08-10, UTF-8로 변환해 둠)
  - station-info-20260630.xlsx  : 전국 도시철도역사정보 표준데이터(역 이름·노선·좌표, 2026-06-30)
출력: src/data/subway.json
  { v, src, s: [[이름, 노선, 위도, 경도], ...], e: [[a, b, 초], ...] }

시간 규칙(어림, 화면에 '어림'이라고 적는다):
  - 서울교통공사 1~8호선: 원본 역간 소요시간 + 역마다 서는 시간 20초.
  - 다른 노선: 같은 노선 역끼리 좌표로 앞뒤 역을 이어(가장 가까운 역 + 반대쪽에서 가장 가까운 역),
    서울교통공사 구간으로 맞춘 '정차 포함 평균 속도'로 시간을 낸다.
  - 갈아타기: 같은 이름(괄호·끝 '역' 뺌)이면서 700m 안, 또는 다른 노선 역이 250m 안이면 잇고, 화면 계산에서 환승 시간을 더한다.
수도권(서울·인천·경기)만 남긴다. 판정·순위 없음, 사실 숫자(분)만.
"""
import csv, json, math, re, sys
from pathlib import Path
import openpyxl

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'scripts/geo/subway-src'
OUT = ROOT / 'src/data/subway.json'

NOT_CAPITAL = ('부산', '대구', '대전', '광주', '김해')
def capital(row):
    addr = str(row[12] or '')
    if any(k in str(row[11] or '') for k in NOT_CAPITAL) or any(k in str(row[3] or '') for k in NOT_CAPITAL):
        return False
    if addr:
        return addr.startswith(('서울', '인천', '경기'))
    return 36.9 < row[9] < 38.3 and 126.3 < row[10] < 127.9

def norm(n):
    n = re.sub(r'\(.*?\)', '', str(n)).strip()
    if n.endswith('역') and len(n) > 2:
        n = n[:-1]
    return n

def hav(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(h))

# 노선 이름 → 짧은 이름(화면용)
def short_line(ln, op):
    ln = re.sub(r'\s+', ' ', str(ln)).strip()
    m = re.fullmatch(r'([1-8])호선', ln)
    if m and '서울교통공사' in str(op):
        return f'{m.group(1)}호선'
    if '9호선' in ln: return '9호선'
    if ln == '8호선' or '광역철도 8호선' in ln: return '8호선'
    if ln == '진접선': return '4호선'
    if ln in ('경부선', '경원선', '경인선', '장항선'): return '1호선'
    if ln == '안산과천선' or ln == '진접선': return '4호선'
    if ln == '도시철도 7호선': return '7호선'
    if ln == '일산선': return '3호선'
    if ln == '분당선' or ln == '수인선': return '수인분당선'
    if ln == '인천국제공항선': return '공항철도'
    if '신림선' in ln: return '신림선'
    if ln == '의정부': return '의정부경전철'
    if ln == '에버라인': return '용인경전철'
    if ln == '자기부상철도': return '자기부상'
    if ln == '김포도시철도': return '김포골드라인'
    return ln

def main():
    wb = openpyxl.load_workbook(SRC / 'station-info-20260630.xlsx', read_only=True)
    rows = [r for r in list(wb.active.iter_rows(values_only=True))[1:] if r[9] and r[10] and capital(r)]
    # 원본 노선(운영 단위)별 역
    st = []  # [이름, 짧은 노선, lat, lng, 원본노선, 운영기관]
    seen = {}
    for r in rows:
        nm, ln = norm(r[1]), str(r[3]).strip()
        key = (nm, ln)
        if key in seen: continue
        seen[key] = len(st)
        st.append([nm, short_line(ln, r[11]), round(float(r[9]), 5), round(float(r[10]), 5), ln, str(r[11] or '')])

    edges = {}
    DWELL = 20  # 원본 소요시간은 달리는 시간만(강남→잠실 6역 9분) → 역마다 서는 시간 20초를 더한다
    def link(a, b, sec):
        if a == b: return
        sec += DWELL
        k = (min(a, b), max(a, b))
        if k not in edges or edges[k] > sec: edges[k] = sec

    # 1) 서울교통공사 1~8호선: 원본 소요시간
    sm = {}
    for i, s in enumerate(st):
        if '서울교통공사' in s[5] and re.fullmatch(r'[1-8]호선', s[4]):
            sm[(s[4][0], s[0])] = i
    # 이름 다른 것 맞춤(원본 CSV 짧은 이름 → 표준데이터)
    alias = {'당고개': '불암산'}
    def find_sm(line, name):
        n = norm(name)
        n = alias.get(n, n)
        if (line, n) in sm: return sm[(line, n)]
        # 같은 노선에서 앞부분이 같은 역
        c = [i for (l, nm), i in sm.items() if l == line and (nm.startswith(n) or n.startswith(nm))]
        if len(c) == 1: return c[0]
        o = [i for (l, nm), i in sm.items() if nm == n]  # 표준데이터에 다른 호선으로만 있는 역(까치산)
        return o[0] if o else None
    BRANCH = {('2', '용답'): '성수', ('2', '도림천'): '신도림', ('5', '둔촌동'): '강동'}
    pairs = []  # (km, sec) 보정용
    miss = []
    with open(SRC / 'seoul-metro-dist-240810.csv', encoding='utf-8') as f:
        prev = None
        for r in csv.DictReader(f):
            line, name = r['호선'], r['역명']
            mm, ss = r['소요시간'].split(':')
            sec = int(mm) * 60 + int(ss)
            cur = find_sm(line, name)
            if cur is None:
                miss.append((line, name)); prev = None; continue
            if (line, norm(name)) in BRANCH:
                prev = find_sm(line, BRANCH[(line, norm(name))])
            if prev is not None and sec > 0:
                link(prev, cur, sec)
                pairs.append((hav(st[prev][2:4], st[cur][2:4]), sec))
            prev = cur
    if miss: print('서울교통공사 CSV에서 못 맞춘 역:', miss, file=sys.stderr)
    # 평균 속도(정차 포함): 초 = A + km * B (최소제곱)
    n = len(pairs); sx = sum(p[0] for p in pairs); sy = sum(p[1] for p in pairs)
    sxx = sum(p[0] ** 2 for p in pairs); sxy = sum(p[0] * p[1] for p in pairs)
    B = (n * sxy - sx * sy) / (n * sxx - sx * sx); A = (sy - B * sx) / n
    print(f'보정: 초 = {A:.0f} + km × {B:.0f} ({n}구간)', file=sys.stderr)

    # 2) 다른 노선: 좌표로 앞뒤 역 잇기
    by_line = {}
    for i, s in enumerate(st):
        if '서울교통공사' in s[5] and re.fullmatch(r'[1-8]호선', s[4]): continue
        by_line.setdefault(s[4], []).append(i)
    for ln, ids in by_line.items():
        for i in ids:
            others = sorted((hav(st[i][2:4], st[j][2:4]), j) for j in ids if j != i)
            if not others: continue
            d1, j1 = others[0]
            if d1 < 15: link(i, j1, round(A + d1 * B))
            v1 = (st[j1][2] - st[i][2], st[j1][3] - st[i][3])
            for d, j in others[1:]:
                v = (st[j][2] - st[i][2], st[j][3] - st[i][3])
                if v[0] * v1[0] + v[1] * v1[1] < 0:  # 반대쪽
                    if d < 15: link(i, j, round(A + d * B))
                    break

    # 3) 갈아타기 표시(같은 이름 700m 안, 또는 250m 안): 시간 0, 화면에서 환승 시간 더함 → 음수 표시 -1
    for i in range(len(st)):
        for j in range(i + 1, len(st)):
            if st[i][4] == st[j][4]: continue
            d = hav(st[i][2:4], st[j][2:4])
            if (st[i][0] == st[j][0] and d < 0.7) or d < 0.25:
                edges[(i, j)] = -1

    out = {
        'v': 1,
        'src': '서울교통공사 역간거리 및 소요시간(2024-08-10), 전국 도시철도역사정보 표준데이터(2026-06-30)',
        'a': [round(A), round(B)],
        's': [s[:4] for s in st],
        'e': [[a, b, s] for (a, b), s in sorted(edges.items())],
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'{len(st)}역 · {len(edges)}개 연결 → {OUT.relative_to(ROOT)} ({OUT.stat().st_size // 1024}KB)', file=sys.stderr)

if __name__ == '__main__':
    main()

#!/usr/bin/env python3
"""버스 출퇴근 어림용 수도권 버스 노선 그래프를 만든다(2026-12-02).

입력: scripts/geo/bus-src/raw.json.gz (fetch-bus.py, 서울 노선정보조회 + 국토교통부 TAGO 버스노선정보)
출력: src/data/bus.json
  { v: 1, at, src,
    s: [위도×1e5 차이, 경도×1e5 차이, ...]      정류장(같은 이름·30m 안은 하나로)
    r: [[번호, 기다림 초, 정류장 수], ...]        노선(방향 구분 없이 원본 순서 그대로 한 줄)
    q: [정류장 번호, ...]                          노선마다 정류장 순서를 이어 붙임
    t: [10초 단위, ...]                            노선마다 다음 정류장까지(정류장 수 - 1개) }
시간 규칙(어림, 화면에 '어림'이라고 적는다. 버스는 공개된 시간표가 없다):
  - 정류장 사이: 거리 ÷ 달리는 속도(일반 22km/h, 한 구간 1.2km 넘으면 45km/h, 3km 넘으면 고속도로로 보고 65km/h) + 서는 시간 20초.
    거리는 서울은 원본 구간거리, 경기·인천은 좌표 직선 × 1.15.
  - 타기 전 기다림: 배차간격의 절반(1.5~20분), 배차를 모르면 6분.
  - '(미정차)' 지점은 빼고 거리는 앞뒤로 합친다.
판정·순위 없음, 사실 숫자(분)만.
"""
import gzip, json, math, re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / 'scripts/geo/bus-src/raw.json.gz'
OUT = ROOT / 'src/data/bus.json'
V_KMH, V_FAST, FAST_M, V_HWY, HWY_M, DWELL, DETOUR = 22, 45, 1200, 65, 3000, 20, 1.15
WAIT_MIN, WAIT_MAX, WAIT_UNK = 90, 1200, 360
MERGE_M = 30


def hav(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 6371000 * 2 * math.asin(math.sqrt(h))


def norm(n):
    return re.sub(r'\s|\(.*?\)|\.', '', str(n))


def capital(lat, lon):
    return 36.85 < lat < 38.35 and 126.3 < lon < 127.9


def seg_s(m):
    return m / ((V_HWY if m > HWY_M else V_FAST if m > FAST_M else V_KMH) / 3.6) + DWELL


def main():
    raw = json.load(gzip.open(RAW, 'rt'))
    R = raw['r']
    stops, grid, sid = [], {}, {}

    def stop(name, lat, lon):
        k = (norm(name), round(lat, 4), round(lon, 4))
        if k in sid:
            return sid[k]
        gx, gy = int(lat * 300), int(lon * 300)  # 약 370m × 290m 칸
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for i in grid.get((gx + dx, gy + dy), ()):
                    s = stops[i]
                    if s[0] == k[0] and hav((lat, lon), (s[1], s[2])) <= MERGE_M:
                        sid[k] = i
                        return i
        i = len(stops)
        stops.append((k[0], lat, lon))
        grid.setdefault((gx, gy), []).append(i)
        sid[k] = i
        return i

    routes, q, t = [], [], []
    seen = set()
    nskip = 0
    for key in sorted(R):
        v = R[key]
        no = str(v.get('no') or '')
        # 밤에만 다니는 심야버스(N…·심야)와 예약 버스는 출퇴근 어림에서 뺀다
        if re.match(r'^N\d', no) or '심야' in no or '예약' in no or '심야' in str(v.get('tp') or ''):
            continue
        seq = v.get('s') or []
        pts, acc = [], 0.0
        prev = None
        for row in seq:
            name, lat, lon = row[0], row[1], row[2]
            d = row[3] if key.startswith('S') and len(row) > 3 and isinstance(row[3], int) and row[3] > 0 else None
            if prev is not None:
                acc += d if d is not None else hav(prev, (lat, lon)) * DETOUR
            prev = (lat, lon)
            if '미정차' in str(name) or not capital(lat, lon):
                continue
            pts.append((stop(name, lat, lon), acc))
            acc = 0.0
        # 같은 정류장이 바로 이어지면(합쳐진 정류장) 하나로
        clean = []
        for s, a in pts:
            if clean and clean[-1][0] == s:
                continue
            clean.append((s, a))
        if len(clean) < 2:
            nskip += 1
            continue
        sig = (v.get('no'), tuple(s for s, _ in clean))
        if sig in seen:  # 서울·TAGO에 같은 노선이 두 번
            continue
        seen.add(sig)
        hw = v.get('hw')
        wait = WAIT_UNK if not hw else min(WAIT_MAX, max(WAIT_MIN, hw * 60 / 2))
        routes.append([str(v.get('no') or ''), round(wait), len(clean)])
        q.extend(s for s, _ in clean)
        t.extend(max(1, round(seg_s(a) / 10)) for _, a in clean[1:])

    # 정류장: 좌표 차이 부호화(1e5 ≈ 1m)
    flat, pl, po = [], 0, 0
    for _, lat, lon in stops:
        a, b = round(lat * 1e5), round(lon * 1e5)
        flat += [a - pl, b - po]
        pl, po = a, b
    out = {'v': 1, 'at': raw.get('at', ''), 'src': '서울특별시 노선정보조회 서비스, 국토교통부 (TAGO) 버스노선정보(공공데이터포털)',
           's': flat, 'r': routes, 'q': q, 't': t}
    OUT.write_text(json.dumps(out, separators=(',', ':'), ensure_ascii=False))
    print(f'정류장 {len(stops)}곳, 노선 {len(routes)}개(빈 노선 {nskip}), 정류장 줄 {len(q)}, {OUT.stat().st_size / 1e6:.1f}MB')


if __name__ == '__main__':
    main()

"""역까지 오르막(2026-12-02): 동마다 '가까운 역에서 이 동네 집들까지 걸으면 몇 m 올라가나'를 미리 계산한다.

원천: Copernicus DEM GLO-30(30m 땅 높이, 무료·출처 표시, 상업 이용 가능).
  © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA
  타일은 AWS 공개 버킷(copernicus-dem-30m)에서 받아 .cache/dem 에 둔다(커밋하지 않음). 땅 높이는 거의 안 바뀌어서 한 번 만들면 끝.
  지하철역이 새로 생기거나(subway.json 갱신) 전월세 건물이 크게 늘면 다시 돌린다.

계산(사실 숫자만, 판정 없음):
  - '집' 위치 = 그 동의 전월세 거래 건물 좌표(src/data/rent-buildings). 산·공원까지 섞이지 않게 실제 집만 쓴다. 3채 미만인 동은 뺀다.
  - 동 가운데(경계의 l)에서 2km 안 역마다: 역 → 건물 직선 위 15m 간격 높이 중 가장 높은 곳 − 역 높이(음수면 0).
    건물 흔적 잡음을 줄이려고 길 위 높이는 90m(7칸) 이동 중앙값으로 다듬는다. 그 동 건물들의 가운데 값(중앙값)을 m로 반올림.
  - 동 안 높낮이: 건물 땅 높이 90번째 − 10번째 백분위.
출력: src/data/elev.json {v, src, at, d: {동코드: [건물 수, 높낮이m, [[역 번호(subway.json s), 오르막m], ...]]}}

  pip install numpy tifffile imagecodecs
  python3 scripts/geo/build-elev.py
"""
import glob, json, math, os, sys, urllib.request
from datetime import date
from pathlib import Path
import numpy as np, tifffile

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / '.cache' / 'dem'
OUT = ROOT / 'src' / 'data' / 'elev.json'
WALK_MAX_KM = 2.0  # kok-commute.ts 와 같은 값
TILES = [(la, lo) for la in (36, 37, 38) for lo in (126, 127)]

def tile_path(la, lo):
    n = f'Copernicus_DSM_COG_10_N{la:02d}_00_E{lo:03d}_00_DEM'
    p = CACHE / f'{n}.tif'
    if not p.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        print('받는 중', n, file=sys.stderr)
        urllib.request.urlretrieve(f'https://copernicus-dem-30m.s3.amazonaws.com/{n}/{n}.tif', p)
    return p

T = {}
for la, lo in TILES:
    T[(la, lo)] = tifffile.imread(tile_path(la, lo)).astype(np.float32)

def z(lat, lon):
    a = T.get((int(math.floor(lat)), int(math.floor(lon))))
    if a is None: return float('nan')
    h, w = a.shape
    y = (math.floor(lat) + 1 - lat) * h - 0.5; x = (lon - math.floor(lon)) * w - 0.5
    y0, x0 = int(max(0, min(h - 2, math.floor(y)))), int(max(0, min(w - 2, math.floor(x))))
    fy, fx = min(1, max(0, y - y0)), min(1, max(0, x - x0))
    q = a[y0:y0 + 2, x0:x0 + 2]
    return float(q[0, 0] * (1 - fy) * (1 - fx) + q[0, 1] * (1 - fy) * fx + q[1, 0] * fy * (1 - fx) + q[1, 1] * fy * fx)

def km(a, b):
    dy = (a[0] - b[0]) * 111.32; dx = (a[1] - b[1]) * 111.32 * math.cos(math.radians((a[0] + b[0]) / 2))
    return math.hypot(dx, dy)

def climb(st, b):
    d = km(st, b) * 1000
    n = max(2, int(d / 15) + 1)
    zs = np.array([z(st[0] + (b[0] - st[0]) * t, st[1] + (b[1] - st[1]) * t) for t in np.linspace(0, 1, n)])
    if n >= 7:
        pad = np.pad(zs, 3, mode='edge')
        zs = np.array([np.median(pad[i:i + 7]) for i in range(n)])
    return max(0.0, float(zs.max() - zs[0]))

def inside(pt, ring):  # pt=(lat,lon), ring=[[lon,lat],...]
    x, y, c = pt[1], pt[0], False
    for i in range(len(ring)):
        x1, y1 = ring[i]; x2, y2 = ring[i - 1]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1: c = not c
    return c

def polys(g):
    return g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]

sub = json.load(open(ROOT / 'src/data/subway.json'))
stations = [(s[2], s[3]) for s in sub['s']]
st_z = [z(*s) for s in stations]

# 전월세 건물 좌표: 시도별 → (sgg slug, 동 이름) → [(lat,lon)]
bld = {}
for f in glob.glob(str(ROOT / 'src/data/rent-buildings/*.json')):
    j = json.load(open(f))
    sido = j['sido']
    for r in j['b']:
        if isinstance(r[6], (int, float)) and isinstance(r[7], (int, float)):
            bld.setdefault((sido, r[0]), []).append((r[6], r[7]))

out = {}
for f in sorted(glob.glob(str(ROOT / 'src/data/geo/emd/*.json'))):
    sido, sgg = Path(f).stem.split('__')
    pts = bld.get((sido, sgg), [])
    if not pts: continue
    for ft in json.load(open(f))['features']:
        p = ft['properties']; ps = polys(ft['geometry'])
        mine = [b for b in pts if any(inside(b, poly[0]) and not any(inside(b, h) for h in poly[1:]) for poly in ps)]
        mine = [b for b in mine if not math.isnan(z(*b))]  # 타일 밖(백령도 등 섬)은 뺀다
        if len(mine) < 3: continue
        if len(mine) > 60:  # 계산량을 줄이려고 고르게 60채만
            mine = [mine[i] for i in np.linspace(0, len(mine) - 1, 60).astype(int)]
        bz = np.array([z(*b) for b in mine])
        rng = int(round(float(np.percentile(bz, 90) - np.percentile(bz, 10))))
        c = (p['l'][0], p['l'][1])
        # 동 가운데 2km 안 역 + 집들 가까이(1km 안) 역(2026-12-03: 큰 동은 가운데가 집들과 멀어 가까운 역이 빠졌다 — 검단 당하동 완정역)
        near = [i for i, s in enumerate(stations) if km(c, s) <= WALK_MAX_KM or (km(c, s) <= 6 and min(km(b, s) for b in mine) <= 1.0)]
        ups = []
        for i in near:
            ups.append([i, int(round(float(np.median([climb(stations[i], b) for b in mine]))))])
        out[p['c']] = [len(mine), rng, ups]
    print(sido, sgg, len(out), file=sys.stderr)

json.dump({'v': 1, 'src': 'Copernicus DEM GLO-30(© DLR e.V. 2010-2014, © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the EU and ESA)',
           'at': date.today().isoformat(), 'd': out}, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
print('저장', OUT, len(out), '동', file=sys.stderr)

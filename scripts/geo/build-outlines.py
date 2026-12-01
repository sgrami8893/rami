"""건물 외곽선·아파트 단지 경계 → 전월세 지도용 단순화 자료 (2026-11-30).

입력: 행정안전부 도로명주소 '도로명주소 건물 도형'(juso.go.kr, SHP, UTM-K EPSG:5179, CP949) 서울·경기·인천을 압축 푼 폴더.
      건물 도형 층과 '건물군'(집합건물 단지) 층을 쓴다. 출입구·연결선 층은 쓰지 않는다.
출력: src/data/rent-outlines/{sido}.json, src/data/rent-outlines.report.json

원칙
  - 우리 자료(src/data/rent-buildings)에 있는 건물만 뽑는다. 원본 SHP를 통째로 다시 내보내지 않는다(재배포 아님, 시각화용 가공).
  - 도형만 쓴다. 원본의 다른 속성(층수 등)은 하나도 옮기지 않는다(층 표시 금지 원칙).
  - 필지(연속지적도)는 쓰지 않는다: 편집도라 좌표가 어긋날 수 있어 경계선처럼 보이면 오해를 산다(사용자 판단 2026-11-30).

매칭: 우리 건물 좌표는 같은 주소정보(내비게이션용DB)의 건물 중심점이라, 속성을 맞추지 않고 '점이 들어 있는 건물 도형'으로 붙인다.
      점이 어느 도형에도 안 들어가면 15m 안의 가장 가까운 도형. 아파트(유형 2)는 그 건물을 품은 건물군을 단지 경계로 쓰고,
      건물군 안의 건물 도형을 모두 함께 낸다.

쓰는 법: pip install pyshp shapely pyproj
         python3 scripts/geo/build-outlines.py <압축 푼 폴더>             # 만들기
         python3 scripts/geo/build-outlines.py <압축 푼 폴더> --inspect   # 층 이름·필드·개수만 보기
         층을 못 알아보면 --bld <파일이름 일부> --grp <파일이름 일부> 로 지정한다.
도구: pyshp(MIT), shapely(BSD-3), pyproj(MIT). 화면 번들에는 들어가지 않는 빌드 도구.
"""
import glob, json, os, sys, warnings
warnings.filterwarnings("ignore", category=DeprecationWarning)
from datetime import date
import shapefile
from shapely import STRtree
from shapely.geometry import shape, Point, Polygon, MultiPolygon
from shapely.ops import transform, unary_union, polylabel
from shapely.validation import make_valid
from pyproj import Transformer

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
DATA = os.path.join(ROOT, 'src', 'data')
NEAR_M = 15        # 점이 도형 밖일 때 붙여 줄 최대 거리
SIMPLIFY_M = 0.5   # 단순화 허용 오차(미터)
GRP_BUFFER_M = 0.0 # 건물군을 그대로 쓴다(필요하면 살짝 키움)
Q = 1e6            # 좌표 정수화(약 0.1m)

args, BLD, GRP, INSPECT = [], None, None, False
_it = iter(sys.argv[1:])
for a in _it:
    if a == '--inspect': INSPECT = True
    elif a == '--bld': BLD = next(_it, None)
    elif a == '--grp': GRP = next(_it, None)
    else: args.append(a)
if not args: sys.exit(__doc__)
SRC = args[0]

def reader(p):
    for enc in ('cp949', 'utf-8'):
        try:
            r = shapefile.Reader(p, encoding=enc); r.record(0) if len(r) else None; return r
        except Exception: pass
    return None

layers = []
for p in sorted(glob.glob(os.path.join(SRC, '**', '*.shp'), recursive=True)):
    r = reader(p)
    if r is None: print('읽기 실패:', p); continue
    layers.append((p, r))

def kind(p, r):
    n = os.path.basename(p).upper()
    if r.shapeType not in (5, 15, 25): return None  # 다각형만
    if GRP and GRP.upper() in n: return 'grp'
    if BLD and BLD.upper() in n: return 'bld'
    if BLD or GRP: return None
    if any(t in n for t in ('GROUP', 'GRP', 'GRUP', '건물군')): return 'grp'
    if any(t in n for t in ('ENTRC', 'ENT', 'LINK', '출입구', '연결')): return None
    if any(t in n for t in ('RNADR_MST', 'BULD', 'BLD', 'BDNG', '건물')): return 'bld'
    return None

if INSPECT:
    for p, r in layers:
        print(f'{os.path.relpath(p, SRC)}  도형={r.shapeType}  개수={len(r):,}  분류={kind(p, r)}  bbox={[round(x) for x in r.bbox]}')
        print('   필드:', ', '.join(f[0] for f in r.fields[1:]))
    sys.exit(0)

to_m = Transformer.from_crs(4326, 5179, always_xy=True).transform
to_deg = Transformer.from_crs(5179, 4326, always_xy=True).transform

def polys(g):
    g = make_valid(g)
    out = []
    for x in (g.geoms if hasattr(g, 'geoms') else [g]):
        if isinstance(x, Polygon): out.append(x)
        elif isinstance(x, MultiPolygon): out.extend(x.geoms)
    return out

FLAGS = []  # 건물마다 '집합건물 건물군 형상인가'(EQB_MAN_SN 건물군일련번호가 0이 아니면)
def load(k):
    geoms = []
    for p, r in layers:
        if kind(p, r) != k: continue
        projected = r.bbox[2] > 180
        n0 = len(geoms)
        names = [f[0].upper() for f in r.fields[1:]]
        qi = names.index('EQB_MAN_SN') if 'EQB_MAN_SN' in names else None
        for sr in r.iterShapeRecords():
            s = sr.shape
            if s.shapeType == 0 or not s.points: continue
            g = shape(s.__geo_interface__)
            if not projected: g = transform(to_m, g)
            g = unary_union(polys(g))
            if not g.is_empty:
                geoms.append(g)
                if k == 'bld':
                    try: FLAGS.append(qi is not None and int(sr.record[qi] or 0) != 0)
                    except (TypeError, ValueError): FLAGS.append(False)
        print(f'  {k}: {os.path.relpath(p, SRC)} {len(geoms) - n0:,}개')
    return geoms

print('도형 읽는 중…')
blds = load('bld'); grps = load('grp')
if not blds: sys.exit('건물 도형 층을 못 찾았어요. --inspect 로 층 이름을 보고 --bld <이름 일부> 로 지정해 주세요.')
if not grps: print('  (건물군 층이 따로 없어요: 건물 도형을 단지 경계로도 씁니다)')
bt = STRtree(blds)
# '도로명주소 건물 도형'(TL_SGCO_RNADR_MST)은 집합건물이면 건물군 형상 하나를 준다(활용가이드) → 건물 층을 단지 경계로도 쓴다.
# 2026-12-01: 단지 안 상가·관리동처럼 따로 주소가 붙은 작은 단독건물에 좌표가 떨어지면 그 작은 도형을 단지로 그렸다(목련선경 등)
# → 아파트는 건물군 형상(EQB_MAN_SN≠0)만 단지 후보로 쓰고, 점이 건물군 밖이면 60m 안의 가장 가까운 건물군.
SAME = not grps
GIDX = [k for k, f in enumerate(FLAGS) if f] if SAME else list(range(len(grps)))
if SAME: grps = [blds[k] for k in GIDX]
gt = STRtree(grps) if grps else None
APT_NEAR = 15

def find(tree, geoms, pt, near=NEAR_M):
    hit = [int(i) for i in tree.query(pt) if geoms[i].contains(pt)]
    if hit: return min(hit, key=lambda i: geoms[i].area)
    if near:
        i = tree.query_nearest(pt, max_distance=near)
        if len(i): return int(i[0])
    return None

def enc(g):
    """외곽선 하나 → [lng0, lat0, dlng, dlat, …] 정수(1e-6도). 구멍은 버린다(건물 모양에는 충분)."""
    out = []
    for poly in polys(g.simplify(SIMPLIFY_M, preserve_topology=True)):
        ring = list(transform(to_deg, poly).exterior.coords)[:-1]
        if len(ring) < 3: continue
        flat, px, py = [], 0, 0
        for x, y in ring:
            ix, iy = round(x * Q), round(y * Q)
            flat += [ix - px, iy - py]; px, py = ix, iy
        out.append(flat)
    return out

report = {'generatedAt': date.today().isoformat(), 'source': '행정안전부 도로명주소 건물 도형', 'sido': {}}
os.makedirs(os.path.join(DATA, 'rent-outlines'), exist_ok=True)
by_sido = {}
for f in sorted(glob.glob(os.path.join(DATA, 'rent-buildings', '*.json'))):
    d = json.load(open(f, encoding='utf-8'))
    by_sido.setdefault(d['sido'], []).extend(d['b'])

for sido, rows in by_sido.items():
    o, g, og = {}, {}, {}
    st = {'건물': 0, '좌표없음': 0, '안에듦': 0, '가까움': 0, '없음': 0, '아파트': 0, '단지경계': 0}
    for row in rows:
        slug, dong, jibun, _name, typ, _y, lat, lng = row[:8]
        st['건물'] += 1
        if lat is None or lng is None: st['좌표없음'] += 1; continue
        key = f'{slug}|{dong}|{jibun}'
        pt = Point(to_m(lng, lat))
        i = find(bt, blds, pt)
        if i is None: st['없음'] += 1; continue
        st['안에듦' if blds[i].contains(pt) else '가까움'] += 1
        if typ == 2:
            st['아파트'] += 1
            j = None
            if gt is not None:
                hit = [int(x) for x in gt.query(pt) if grps[x].contains(pt)]
                if hit: j = max(hit, key=lambda x: grps[x].area)  # 겹치면 큰 쪽(단지 전체)
                else:
                    # 점이 건물군 밖: 단지 안 상가·관리동에 떨어진 경우만 옆 건물군으로 옮긴다(아주 가깝고, 내 건물이 단지보다 훨씬 작을 때).
                    # 나홀로 아파트(단독건물)는 옆 단지에 붙이지 않고 제 건물 모양만 그린다(2026-12-01 표본 점검: 15m·면적 10% 넘으면 남의 단지가 섞임)
                    near = gt.query_nearest(pt, max_distance=APT_NEAR)
                    if len(near) and grps[int(near[0])].distance(pt) <= APT_NEAR and blds[i].area <= 0.1 * grps[int(near[0])].area:
                        j = int(near[0]); st['단지가까움'] = st.get('단지가까움', 0) + 1
            if j is not None:
                st['단지경계'] += 1
                gid = str(j)
                if gid not in g:
                    area = grps[j].buffer(GRP_BUFFER_M) if GRP_BUFFER_M else grps[j]
                    inside = [k for k in bt.query(area) if not (SAME and k == GIDX[j]) and area.contains(blds[k].representative_point())]
                    # 알약 자리: 단지 도형 안쪽에서 가장 깊은 점(오목한 단지도 안에 들어감, 사용자 요청 2026-11-30)
                    big = max(polys(area), key=lambda x: x.area)
                    cx, cy = to_deg(*polylabel(big, tolerance=1).coords[0])
                    g[gid] = {'c': [round(cx, 6), round(cy, 6)], 'o': enc(area), 'b': [r for k in inside for r in enc(blds[k])]}
                og[key] = gid
                continue
        o[key] = enc(blds[i])
    out = {'v': 1, 'sido': sido, 'source': report['source'], 'generatedAt': report['generatedAt'], 'o': o, 'g': g, 'og': og}
    p = os.path.join(DATA, 'rent-outlines', f'{sido}.json')
    with open(p, 'w', encoding='utf-8') as fh: json.dump(out, fh, ensure_ascii=False, separators=(',', ':'))
    mb = os.path.getsize(p) / 1e6
    has = st['건물'] - st['좌표없음']
    st['매칭률'] = f"{(st['안에듦'] + st['가까움']) / has * 100:.1f}%" if has else '-'
    st['단지매칭률'] = f"{st['단지경계'] / st['아파트'] * 100:.1f}%" if st['아파트'] else '-'
    st['파일MB'] = round(mb, 1)
    report['sido'][sido] = st
    print(sido, st)
    if mb > 24: print(f'  ⚠ {sido}.json 이 {mb:.1f}MB라 깃허브 웹 업로드 한도(25MB)에 가까워요. 알려 주세요.')

json.dump(report, open(os.path.join(DATA, 'rent-outlines.report.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('끝. src/data/rent-outlines/ 와 src/data/rent-outlines.report.json 을 올려 주세요.')

"""행정동 → 법정동 연결표(2026-11-30 사용자 결정: 동 기준은 법정동, 행정동 이름으로 찾아도 법정동으로 이어지게).

입력: 행안부 도로명주소 '구역의 도형 전체분'의 행정동 도형(TL_SCCO_GEMD, UTM-K·CP949)을 푼 폴더,
      그리고 이미 만든 법정동 경계(src/data/geo/emd/*.json, build-boundaries.py 출력).
방법: 같은 시·군·구 안에서 행정동 도형과 법정동 도형이 겹치는 넓이 비율을 잰다. 행정동 넓이의 5% 이상 겹치는 법정동만 남기고 큰 순으로.
출력: src/data/geo/hdong.json  {"seoul__mapo-gu": {"망원1동": [["망원동", 97], ...]}, ...}  (숫자 = 행정동 넓이 중 그 법정동 비율 %)
      행정동 이름이 법정동 이름과 같으면(예: '연희동'이 둘 다) 넣지 않는다(검색이 이미 찾는다).
도구: pyshp(MIT), shapely(BSD-3), pyproj(MIT). 쓰는 법: python3 scripts/geo/build-hdong.py <GEMD 폴더>
"""
import glob, json, os, sys
import shapefile
from shapely.geometry import shape
from shapely.validation import make_valid
from shapely.ops import transform
from pyproj import Transformer

SRC = sys.argv[1]
GEO = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'data', 'geo'))
tf = Transformer.from_crs(5179, 4326, always_xy=True)

# 법정동 도형: 시·군·구 코드 앞 5자리 → [(파일, 동 이름, 도형)]
by5 = {}
for p in glob.glob(os.path.join(GEO, 'emd', '*.json')):
    f = os.path.basename(p)[:-5]
    for ft in json.load(open(p, encoding='utf-8'))['features']:
        g = make_valid(shape(ft['geometry']))
        by5.setdefault(ft['properties']['c'][:5], []).append((f, ft['properties']['k'], g))

out = {}
miss = 0
for shp in glob.glob(os.path.join(SRC, '**', '*GEMD*.shp'), recursive=True):
    r = shapefile.Reader(shp, encoding='cp949')
    for sr in r.iterShapeRecords():
        code, name = sr.record[0], sr.record[1]
        cands = by5.get(code[:5])
        if not cands or sr.shape.shapeType == 0: miss += 1; continue
        g = make_valid(transform(tf.transform, make_valid(shape(sr.shape.__geo_interface__))))
        if g.area == 0: continue
        hits = {}
        for f, k, eg in cands:
            if not g.intersects(eg): continue
            a = g.intersection(eg).area / g.area
            if a >= 0.05: hits[(f, k)] = hits.get((f, k), 0) + a
        if not hits: miss += 1; continue
        f0 = max(hits, key=hits.get)[0]
        lst = sorted(((k, round(a * 100)) for (f, k), a in hits.items() if f == f0), key=lambda x: -x[1])
        if len(lst) == 1 and lst[0][0] == name: continue
        out.setdefault(f0, {})[name] = [list(x) for x in lst]

out = {k: dict(sorted(v.items())) for k, v in sorted(out.items())}
json.dump(out, open(os.path.join(GEO, 'hdong.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('행정동', sum(len(v) for v in out.values()), '개 연결, 못 찾음', miss)

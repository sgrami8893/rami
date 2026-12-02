#!/usr/bin/env python3
"""수도권 버스 노선·정류장 순서·배차간격 받기(버스 출퇴근 어림용, 2026-12-02).

- 서울: 서울특별시_노선정보조회 서비스(공공데이터포털 15000193, 공공누리 1유형 출처표시)
    getBusRouteList(전체 노선 + 배차 term) → getStaionByRoute(노선마다 정류장 순서·좌표·구간거리)
    개발계정 하루 1,000번 → 한 번에 SEOUL_MAX곳까지만 받고, 나머지는 다음 실행에서 이어 받는다.
- 경기·인천: 국토교통부_(TAGO)_버스노선정보(15098529, 이용허락 제한 없음)
    getRouteNoList(도시마다 전체 노선) → getRouteAcctoThrghSttnList(정류장 순서·좌표) + getRouteInfoIem(배차 intervaltime)
    동시 세션 30개 제한 → 3개씩.
GitHub Actions에서만 돈다(클라우드 개발 환경은 공공데이터포털 막힘). 키는 비밀값 DATA_GO_KR_KEY.

나오는 것: scripts/geo/bus-src/raw.json.gz (이어 받기용으로 있으면 읽고 모자란 것만 받음)
  {"at": "YYYY-MM-DD", "r": {노선키: {"no": 번호, "tp": 유형, "hw": 배차분|null, "s": [[이름, 위도, 경도], ...]}}}
  노선키: 서울 "S<busRouteId>", 경기·인천 "<routeid>"(GGB…/ICB…)
"""
import gzip, json, os, sys, time, urllib.parse, urllib.request, datetime
from concurrent.futures import ThreadPoolExecutor

OUT = 'scripts/geo/bus-src/raw.json.gz'
SEOUL = 'http://ws.bus.go.kr/api/rest/busRouteInfo'
TAGO = 'https://apis.data.go.kr/1613000/BusRouteInfoInqireService'
SEOUL_MAX = int(os.environ.get('SEOUL_MAX', '950'))
# 서울 노선 유형: 1 공항 2 마을 3 간선 4 지선 5 순환 6 광역 7 인천 8 경기 9 폐지 0 공용
# 7·8(인천·경기 버스)은 TAGO에서 받으니 뺀다(하루 1,000번 아끼기). 9 폐지도 뺀다.
SEOUL_SKIP_TP = {'7', '8', '9'}
CAPITAL_TAGO = lambda c: c == 23 or 31000 <= c < 32000


def get(url, tries=7, timeout=60):
    for i in range(tries):
        try:
            with urllib.request.urlopen(url, timeout=timeout) as r:
                b = r.read()
            if b'30/30' in b or b'30\\/30' in b or b'LIMITED_NUMBER_OF_SERVICE_REQUESTS_PER_SECOND' in b:
                raise RuntimeError('busy')  # 동시 세션 30개 넘음 → 조금 쉬었다 다시
            return b
        except Exception:  # noqa: BLE001
            if i == tries - 1:
                raise
            time.sleep(4 * (i + 1))


def items(j):
    it = ((j.get('response') or {}).get('body') or {})
    it = (it.get('items') or {}) if isinstance(it, dict) else {}
    it = it.get('item') if isinstance(it, dict) else None
    return [] if it is None else (it if isinstance(it, list) else [it])


def tago(op, **q):
    q = {'serviceKey': KEY, '_type': 'json', **q}
    for i in range(6):
        j = json.loads(get(f'{TAGO}/{op}?{urllib.parse.urlencode(q, safe="%")}'))
        if str(((j.get('response') or {}).get('header') or {}).get('resultCode')) != '99':
            break
        time.sleep(5 * (i + 1))
    code = str(((j.get('response') or {}).get('header') or {}).get('resultCode'))
    if code not in ('00', '0'):
        raise RuntimeError(f'{op} {q.get("routeId") or q.get("cityCode")}: {j.get("response", {}).get("header")}')
    return j


def seoul(op, **q):
    q = {'serviceKey': KEY, 'resultType': 'json', **q}
    j = json.loads(get(f'{SEOUL}/{op}?{urllib.parse.urlencode(q, safe="%")}'))
    h = j.get('msgHeader') or {}
    if str(h.get('headerCd')) not in ('0', '4'):  # 4 = 결과 없음
        raise RuntimeError(f'{op} {q.get("busRouteId")}: {h}')
    return (j.get('msgBody') or {}).get('itemList') or []


def num(v):
    try:
        f = float(v)
        return f if f > 0 else None
    except (TypeError, ValueError):
        return None


def seoul_route(rid):
    rows = seoul('getStaionByRoute', busRouteId=rid)
    rows.sort(key=lambda r: int(r['seq']))
    return [[r['stationNm'], round(float(r['gpsY']), 6), round(float(r['gpsX']), 6), int(float(r.get('fullSectDist') or 0)), r.get('direction') or '']
            for r in rows if num(r.get('gpsY'))]


def tago_route(city, rid):
    j = tago('getRouteAcctoThrghSttnList', cityCode=city, routeId=rid, numOfRows=1000)
    rows = sorted(items(j), key=lambda r: int(r['nodeord']))
    info = items(tago('getRouteInfoIem', cityCode=city, routeId=rid))
    hw = num(info[0].get('intervaltime')) if info else None
    return hw, [[r['nodenm'], round(float(r['gpslati']), 6), round(float(r['gpslong']), 6), r.get('updowncd', '')]
                for r in rows if num(r.get('gpslati'))]


if __name__ == '__main__':
    KEY = urllib.parse.quote(os.environ.get('K') or os.environ.get('DATA_GO_KR_KEY', ''), safe='')
    if not KEY:
        sys.exit('DATA_GO_KR_KEY 비밀값이 없어요')
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    raw = {'at': '', 'r': {}}
    if os.path.exists(OUT):
        raw = json.load(gzip.open(OUT, 'rt'))
    R = raw['r']
    def save():
        raw['at'] = datetime.date.today().isoformat()
        with gzip.open(OUT, 'wt') as f:
            json.dump(raw, f, separators=(',', ':'), ensure_ascii=False)

    want = set(sys.argv[1:] or ['seoul', 'tago'])
    t0 = time.time()

    if 'seoul' in want:
        lst = seoul('getBusRouteList', strSrch='')
        tps = {}
        for r in lst:
            tps[r['routeType']] = tps.get(r['routeType'], 0) + 1
        print('서울 노선', len(lst), '유형별', dict(sorted(tps.items())), flush=True)
        todo = []
        for r in lst:
            if r['routeType'] in SEOUL_SKIP_TP:
                continue
            k = 'S' + r['busRouteId']
            meta = {'no': r['busRouteNm'], 'tp': 'S' + r['routeType'], 'hw': num(r.get('term'))}
            if k in R and R[k].get('s'):
                R[k].update(meta)
            else:
                todo.append((k, r['busRouteId'], meta))
        print(f'서울 받을 노선 {len(todo)}곳 (이번엔 {min(len(todo), SEOUL_MAX)}곳)', flush=True)
        bad = 0
        for n, (k, rid, meta) in enumerate(todo[:SEOUL_MAX], 1):
            try:
                R[k] = {**meta, 's': seoul_route(rid)}
                bad = 0
            except Exception as e:  # noqa: BLE001
                print('  서울 실패', k, e, flush=True)
                bad += 1
                if bad >= 10:  # 하루 한도를 넘었거나 막힘 → 다음 실행에서 이어 받기
                    break
            if n % 100 == 0:
                print(f'  서울 {n} ({time.time() - t0:.0f}s)', flush=True)
        raw['seoul_left'] = max(0, len(todo) - SEOUL_MAX)
        save()

    if 'tago' in want:
        cities = [c['citycode'] for c in items(tago('getCtyCodeList', numOfRows=500)) if CAPITAL_TAGO(int(c['citycode']))]
        routes = {}
        for c in cities:
            page = 1
            while True:
                try:
                    j = tago('getRouteNoList', cityCode=c, numOfRows=500, pageNo=page)
                except Exception as e:  # noqa: BLE001
                    print('  노선 목록 실패', c, page, e, flush=True)
                    time.sleep(20)
                    try:
                        j = tago('getRouteNoList', cityCode=c, numOfRows=500, pageNo=page)
                    except Exception as e2:  # noqa: BLE001
                        print('  다시 실패', c, page, e2, flush=True)
                        break
                its = items(j)
                for r in its:
                    routes.setdefault(r['routeid'], (c, str(r['routeno']), r.get('routetp') or ''))
                total = int(((j['response']['body']) or {}).get('totalCount') or 0)
                if page * 500 >= total or not its:
                    break
                page += 1
        print(f'경기·인천 도시 {len(cities)}곳, 노선 {len(routes)}곳 ({time.time() - t0:.0f}s)', flush=True)
        todo = [(rid, *v) for rid, v in routes.items() if not (rid in R and R[rid].get('s'))]

        def one(t):
            rid, c, no, tp = t
            try:
                hw, s = tago_route(c, rid)
                return rid, {'no': no, 'tp': tp, 'hw': hw, 's': s}
            except Exception as e:  # noqa: BLE001
                print('  TAGO 실패', rid, e, flush=True)
                return rid, None
        with ThreadPoolExecutor(3) as ex:
            for n, (rid, v) in enumerate(ex.map(one, todo), 1):
                if v:
                    R[rid] = v
                if n % 200 == 0:
                    print(f'  TAGO {n}/{len(todo)} ({time.time() - t0:.0f}s)', flush=True)
                if n % 1000 == 0:
                    save()

    save()
    print(f'노선 {len(R)}곳 저장, 정류장 줄 {sum(len(v["s"]) for v in R.values())} ({time.time() - t0:.0f}s)', flush=True)

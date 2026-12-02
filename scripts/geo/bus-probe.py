"""임시: 버스 API 응답 모양 확인(Actions에서). 병합 전 뺀다."""
import json, os, urllib.parse, urllib.request
K = urllib.parse.quote(os.environ['K'], safe='')
def get(u, n=900):
    try:
        with urllib.request.urlopen(u, timeout=40) as r: b = r.read().decode('utf-8', 'replace')
    except Exception as e: b = f'ERR {e}'
    print('===', u.replace(K, 'KEY')[:160]); print(len(b), 'B'); print(b[:n]); print(); return b
S = 'http://ws.bus.go.kr/api/rest/busRouteInfo'
b = get(f'{S}/getBusRouteList?serviceKey={K}&strSrch=146&resultType=json')
try:
    rid = json.loads(b)['msgBody']['itemList'][0]['busRouteId']
    get(f'{S}/getStaionByRoute?serviceKey={K}&busRouteId={rid}&resultType=json', 1500)
    get(f'{S}/getRouteInfo?serviceKey={K}&busRouteId={rid}&resultType=json', 1200)
except Exception as e: print('seoul parse', e)
b = get(f'{S}/getBusRouteList?serviceKey={K}&strSrch=&resultType=json', 300)
try: print('seoul all routes:', len(json.loads(b)['msgBody']['itemList']))
except Exception as e: print('seoul all', e)
T = 'https://apis.data.go.kr/1613000/BusRouteInfoInqireService'
b = get(f'{T}/getCtyCodeList?serviceKey={K}&_type=json&numOfRows=300', 6000)
for city, no in (('31010', '7770'), ('23', '1400')):
    b = get(f'{T}/getRouteNoList?serviceKey={K}&_type=json&cityCode={city}&routeNo={no}&numOfRows=5', 1200)
    try:
        it = json.loads(b)['response']['body']['items']['item']; it = it if isinstance(it, list) else [it]
        rid = it[0]['routeid']
        get(f'{T}/getRouteAcctoThrghSttnList?serviceKey={K}&_type=json&cityCode={city}&routeId={rid}&numOfRows=3', 1500)
        get(f'{T}/getRouteInfoIem?serviceKey={K}&_type=json&cityCode={city}&routeId={rid}', 1200)
    except Exception as e: print('tago parse', e)
    b = get(f'{T}/getRouteNoList?serviceKey={K}&_type=json&cityCode={city}&numOfRows=3&pageNo=1', 600)

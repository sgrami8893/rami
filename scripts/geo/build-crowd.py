#!/usr/bin/env python3
"""출근길 붐빔(서울교통공사 지하철 혼잡도 → 우리 역 그래프 src/data/subway.json 의 역 번호).

들어오는 것: .cache/crowd/rows.json (scripts/geo/fetch-crowd.py)
나오는 것: src/data/crowd.json
  {v, src, at, slots: ["6:30", ...], d: {"역번호": [[다음 역 번호, 칸별 %...], ...]}}
  '다음 역' 쪽으로 가는 열차가 이 역을 떠날 때의 평일 혼잡도(정원 대비 %, 원자료 그대로 반올림).
방향: 상선/하선은 노선마다 '상선 끝 역' 쪽으로 가까워지면 상선. 2호선은 본선만(역 번호가 커지는 쪽=내선), 지선·응암순환은 뺀다.
판단 없이 원자료 숫자 그대로. 서울교통공사 구간(1~8호선)만 있다.
"""
import collections, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SLOTS = ['6시30분', '7시00분', '7시30분', '8시00분', '8시30분', '9시00분', '9시30분']
UP_END = {'1호선': '소요산', '3호선': '대화', '4호선': '진접', '5호선': '방화', '6호선': '응암', '7호선': '장암', '8호선': '별내'}
SKIP = {('2호선', n) for n in ('용답', '신답', '용두', '신설동', '도림천', '양천구청', '신정네거리', '까치산', '성수E', '신도림E', '신설동E')}
SKIP |= {('6호선', n) for n in ('역촌', '불광', '독바위', '연신내', '구산')}


def norm(s):
    s = re.sub(r'\(.*?\)', '', s or '').replace(' ', '').replace('·', '').replace('.', '')
    return s[:-1] if len(s) > 2 and s.endswith('역') else s


def main():
    g = json.loads((ROOT / 'src/data/subway.json').read_text())
    S = g['s']
    idx, alias = {}, collections.defaultdict(list)  # 운영 경계에서 같은 역이 두 개(0초로 이어짐)인 곳이 있다
    for i, (nm, ln, *_r) in enumerate(S):
        idx.setdefault((ln, norm(nm)), i)
        alias[(ln, norm(nm))].append(i)
    nb = collections.defaultdict(set)  # 같은 노선 이웃(갈아타기 칸 -1 은 빼고)
    for a, b, t in g['e']:
        if t >= 0 and S[a][1] == S[b][1] and S[a][0] != S[b][0]:
            nb[a].add(b); nb[b].add(a)

    tw = collections.defaultdict(set)
    for a, b, t in g['e']:
        if S[a][1] == S[b][1] and S[a][0] == S[b][0]:
            tw[a].add(b); tw[b].add(a)

    def dist_from(src):
        D, q = {src: 0}, collections.deque([src])
        while q:
            u = q.popleft()
            for v in nb[u] | tw[u]:
                if v not in D:
                    D[v] = D[u] + (v in nb[u]); q.append(v)
        return D

    up_d = {ln: dist_from(idx[(ln, norm(end))]) for ln, end in UP_END.items() if (ln, norm(end)) in idx}
    raw = json.loads((ROOT / '.cache/crowd/rows.json').read_text())
    num2 = {}  # 2호선 본선 역 → 원자료 역 번호
    for r in raw['rows']:
        if r['호선'] == '2호선' and 201 <= int(r['역번호']) <= 243:
            i = idx.get(('2호선', norm(r['역명'])))
            if i is not None:
                num2[i] = int(r['역번호'])

    out, miss = collections.defaultdict(dict), collections.Counter()
    for r in raw['rows']:
        ln, nm = r['호선'], norm(r['역명'])
        if r['구분'] != '평일' or (ln, nm) in SKIP:
            continue
        if (ln, nm) not in idx:
            miss[f'{ln} {r["역명"]}'] += 1
            continue
        vals = [round(float(r.get(k) or 0)) for k in SLOTS]
        for i, n in ((i, n) for i in alias[(ln, nm)] for n in nb[i]):
            if ln == '2호선':
                if i not in num2 or n not in num2:
                    continue
                step = (num2[n] - num2[i]) % 43  # 1이면 번호가 커지는 쪽(내선)
                dirn = '내선' if step == 1 else '외선' if step == 42 else None
            else:
                D = up_d.get(ln, {})
                if i not in D or n not in D:
                    continue
                dirn = '상선' if D[n] < D[i] else '하선'
            if dirn == r['상하구분']:
                out[i][n] = vals
    if miss:
        print('못 맞춘 역: ' + ', '.join(miss), file=sys.stderr)
    print(f'역 {len(out)}곳, 방향 {sum(map(len, out.values()))}개', file=sys.stderr)
    (ROOT / 'src/data/crowd.json').write_text(json.dumps({
        'v': 1, 'src': '서울교통공사 지하철 혼잡도', 'at': raw.get('at', ''),
        'slots': [s.replace('시', ':').replace('분', '').lstrip('0') for s in SLOTS],
        'd': {str(i): [[n, *v] for n, v in sorted(d.items())] for i, d in sorted(out.items())},
    }, ensure_ascii=False, separators=(',', ':')))


if __name__ == '__main__':
    main()

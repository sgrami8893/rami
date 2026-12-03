// 임시(병합 전 지움): 국민체육진흥공단 전국체육시설 정보(15113986) 양 세기. 키는 출력하지 않음
const KEY = (process.env.DATA_GO_KR_KEY ?? '').trim();
const K = /%[0-9A-Fa-f]{2}/.test(KEY) ? KEY : encodeURIComponent(KEY);
const hide = (s) => String(s).split(KEY).join('***').split(K).join('***');
const base = 'https://apis.data.go.kr/B551014/SRVC_API_SFMS_FACI/TODZ_API_SFMS_FACI';
const t1 = await (await fetch(`${base}?serviceKey=${K}&pageNo=1&numOfRows=3&resultType=json`)).text();
console.log('RAW1', hide(t1.slice(0, 3000)));
let j; try { j = JSON.parse(t1); } catch { process.exit(0); }
const body = j.response?.body ?? j.body ?? {};
console.log('TOTAL', body.totalCount);
const rows = [];
for (let p = 1; p <= 400; p++) {
  const t = await (await fetch(`${base}?serviceKey=${K}&pageNo=${p}&numOfRows=1000&resultType=json`)).text();
  let x; try { x = JSON.parse(t); } catch { console.log('bad page', p, hide(t.slice(0, 200))); break; }
  let it = (x.response?.body ?? x.body)?.items?.item ?? [];
  if (!Array.isArray(it)) it = [it];
  rows.push(...it);
  if (it.length < 1000) break;
}
console.log('GOT', rows.length, 'keys', Object.keys(rows[0] ?? {}).join(','));
const pc = (arr, f) => Object.fromEntries([...arr.reduce((m, r) => { const k = f(r); return m.set(k, (m.get(k) ?? 0) + 1); }, new Map())].sort((a, b) => b[1] - a[1]));
const g = (r, re) => { const k = Object.keys(r).find((k) => re.test(k)); return k ? r[k] : undefined; };
console.log('sido', JSON.stringify(pc(rows, (r) => g(r, /ctpv|sido/i))));
const metro = rows.filter((r) => /서울|경기|인천/.test(g(r, /ctpv|sido/i) ?? ''));
console.log('metro div', JSON.stringify(pc(metro, (r) => g(r, /se_nm|div/i))));
console.log('metro state', JSON.stringify(pc(metro, (r) => g(r, /stt|state/i))));
const pub = metro.filter((r) => /공공/.test(g(r, /fclty_se|se_nm|div/i) ?? '') );
console.log('pub n', pub.length, 'sample', JSON.stringify(pub[0]), JSON.stringify(pub[Math.floor(pub.length/2)]));
console.log('pub by sido+sgg', JSON.stringify(pc(pub, (r) => (g(r, /ctpv|sido/i) ?? '') + ' ' + (g(r, /sgg|signgu/i) ?? ''))));

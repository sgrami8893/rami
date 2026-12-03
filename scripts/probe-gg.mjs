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
const sido = (r) => r.addr_ctpv_nm ?? (r.faci_road_addr || r.faci_addr || '').split(' ')[0];
const metro = rows.filter((r) => /^(서울|경기|인천)/.test(sido(r) ?? ''));
console.log('metro', metro.length, 'gb', JSON.stringify(pc(metro, (r) => r.faci_gb_nm)), 'stat', JSON.stringify(pc(metro, (r) => r.faci_stat_nm)));
const pub = metro.filter((r) => r.faci_gb_nm === '공공' && /정상/.test(r.faci_stat_nm ?? ''));
const xy = pub.filter((r) => +r.faci_lat > 33);
const SP = /체육관|수영장|테니스|축구|풋살|게이트볼|파크골프|야구|간이운동장|롤러|빙상|국궁|씨름|육상|체력단련/;
const sp = xy.filter((r) => SP.test(r.ftype_nm ?? ''));
console.log('pub', pub.length, 'xy', xy.length, 'sports', sp.length, 'sample', JSON.stringify(pub[0]));
console.log('base_ymd', JSON.stringify(pc(pub, (r) => String(r.base_ymd ?? r.updt_dt ?? '').slice(0, 4))));
for (const S of ['서울', '인천', '경기']) {
  const a = sp.filter((r) => sido(r)?.startsWith(S));
  console.log(S, a.length, 'bySgg', JSON.stringify(pc(a, (r) => r.addr_cpb_nm ?? r.cpb_nm)));
  console.log(S, 'gym+pool bySgg', JSON.stringify(pc(a.filter((r) => /체육관|수영장/.test(r.ftype_nm)), (r) => r.addr_cpb_nm ?? r.cpb_nm)));
}
console.log('kinds', JSON.stringify(pc(sp, (r) => r.ftype_nm)).slice(0, 1500));

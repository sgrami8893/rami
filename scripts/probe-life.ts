// 생활 자료 API 응답 형식 확인(인증키는 가림). PR에서만 쓴다.
const KEY = (process.env.DATA_GO_KR_KEY ?? '').trim();
const k = /%[0-9A-Fa-f]{2}/.test(KEY) ? KEY : encodeURIComponent(KEY);
const hide = (s: string) => [KEY, k].filter(Boolean).reduce((a, x) => a.split(x).join('***'), s);
const urls: [string, string][] = [
  ['인구 법정동 lv3', `https://apis.data.go.kr/1741000/stdgPpltnHhStus/selectStdgPpltnHhStus?serviceKey=${k}&stdgCd=1144012300&srchFrYm=202610&srchToYm=202610&lv=3&regSeCd=1&type=JSON&numOfRows=5&pageNo=1`],
  ['인구 법정동 lv2', `https://apis.data.go.kr/1741000/stdgPpltnHhStus/selectStdgPpltnHhStus?serviceKey=${k}&stdgCd=1144000000&srchFrYm=202610&srchToYm=202610&lv=2&regSeCd=1&type=JSON&numOfRows=5&pageNo=1`],
  ['세대원수 swagger', `https://infuser.odcloud.kr/oas/docs?namespace=15097974/v1`],
  ['약국 NMC', `https://apis.data.go.kr/B552657/ErmctInsttInfoInqireService/getParmacyListInfoInqire?serviceKey=${k}&Q0=${encodeURIComponent('서울특별시')}&Q1=${encodeURIComponent('마포구')}&pageNo=1&numOfRows=2`],
  ['약국 HIRA', `https://apis.data.go.kr/B551182/pharmacyInfoService/getParmacyBasisList?serviceKey=${k}&sidoCd=110000&numOfRows=2&pageNo=1&_type=json`],
  ['화장실 표준', `https://api.data.go.kr/openapi/tn_pubr_public_toilet_api?serviceKey=${k}&type=json&numOfRows=2&pageNo=1`],
];
for (const [name, u] of urls) {
  try {
    const r = await fetch(u, { signal: AbortSignal.timeout(30000) });
    const t = await r.text();
    console.log(`\n=== ${name} → HTTP ${r.status}\n${hide(t.slice(0, name.includes('swagger') ? 6000 : 2500))}`);
  } catch (e) { console.log(`\n=== ${name} → 실패 ${(e as Error).message}`); }
}

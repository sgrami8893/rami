// 임시: 신청한 API 열림 확인
const D = (process.env.DATA_GO_KR_KEY ?? '').trim();
const DK = /%[0-9A-Fa-f]{2}/.test(D) ? D : encodeURIComponent(D);
const U = [
  ['공공시설개방', `https://api.data.go.kr/openapi/tn_pubr_public_pblfclt_opn_info_api?serviceKey=${DK}&type=json&pageNo=1&numOfRows=2`],
  ['수영장 a', `https://apis.data.go.kr/1741000/swimming_pools/info?serviceKey=${DK}&pageNo=1&numOfRows=2&returnType=json`],
  ['수영장 b', `https://apis.data.go.kr/1741000/swimming_pool/info?serviceKey=${DK}&pageNo=1&numOfRows=2&returnType=json`],
  ['수영장 c', `https://apis.data.go.kr/1741000/swimming_pools?serviceKey=${DK}&pageNo=1&numOfRows=2&returnType=json`],
  ['종합체육(참고)', `https://apis.data.go.kr/1741000/comprehensive_sports_facilities/info?serviceKey=${DK}&pageNo=1&numOfRows=2&returnType=json`],
];
for (const [n, u] of U) {
  try { const r = await fetch(u); const t = await r.text(); console.log(`== ${n} HTTP ${r.status}\n${t.replaceAll(D, '***').slice(0, 1200)}\n`); }
  catch (e) { console.log(`== ${n} 오류 ${e.message}`); }
}

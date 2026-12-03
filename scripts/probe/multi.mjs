// 임시: 여러 공공 API가 열리는지, 몇 건인지 확인(키는 출력 안 함)
const D = (process.env.DATA_GO_KR_KEY ?? '').trim(), S = (process.env.SEOUL_KEY ?? '').trim();
const DK = /%[0-9A-Fa-f]{2}/.test(D) ? D : encodeURIComponent(D);
const U = [
  ['공공시설개방 표준', `https://api.data.go.kr/openapi/tn_pubr_public_pblfclt_opn_info_api?serviceKey=${DK}&type=json&pageNo=1&numOfRows=3`],
  ['서울 공공예약 체육', `http://openapi.seoul.go.kr:8088/${S}/json/ListPublicReservationSport/1/3/`],
  ['서울 공공체육시설', `http://openapi.seoul.go.kr:8088/${S}/json/ListPublicSportsFacility/1/3/`],
  ['서울 반려견 놀이터', `http://openapi.seoul.go.kr:8088/${S}/json/TbPetPlayground/1/3/`],
  ['체육시설 표준(추정)', `https://api.data.go.kr/openapi/tn_pubr_public_sports_fclty_api?serviceKey=${DK}&type=json&pageNo=1&numOfRows=3`],
];
for (const [n, u] of U) {
  try { const t = await (await fetch(u)).text(); console.log(`== ${n}\n${t.replaceAll(D, '***').replaceAll(S || '@@', '***').slice(0, 1500)}\n`); }
  catch (e) { console.log(`== ${n} 오류 ${e.message}`); }
}

// 국토부 전월세 실거래 API 주소(fetch-rent·fetch-rent-new 같이 씀)
import type { HouseType } from './rent.ts';

/** 엔드포인트. 오피스텔은 포털 15126475 페이지에서 확인(2026-11-25). 연립다세대(RH)는 같은 규칙으로 추정 → --sample로 확인 */
export const RENT_API: Record<HouseType, string> = {
  villa: 'https://apis.data.go.kr/1613000/RTMSDataSvcRHRent/getRTMSDataSvcRHRent',
  officetel: 'https://apis.data.go.kr/1613000/RTMSDataSvcOffiRent/getRTMSDataSvcOffiRent',
  // 아파트 전월세(데이터 15126474, --apt 일 때만). 같은 DATA_GO_KR_KEY로 '활용신청'이 따로 승인돼 있어야 한다
  apt: 'https://apis.data.go.kr/1613000/RTMSDataSvcAptRent/getRTMSDataSvcAptRent',
  // 원룸·다가구 = 단독/다가구 전월세(데이터 15126472, 2026-12-01). 같은 키로 '활용신청'이 따로 승인돼 있어야 한다.
  // 기본으로 한 번 시험해 되면 받고, 안 되면 건너뛴다(--no-house 로 끔). 지번 일부 비공개라 동 통계에만 쓴다
  house: 'https://apis.data.go.kr/1613000/RTMSDataSvcSHRent/getRTMSDataSvcSHRent',
};

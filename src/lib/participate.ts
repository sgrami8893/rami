// 사용자 참여(누르기만) 화면 설정. 서버 쪽 검사·저장은 functions/lib/participate.ts(키를 같게).
import { FEEDBACK } from '../config.ts';

/** 동네 한 표 질문. 느낌을 묻는 것만, 안전·치안·사람 평가는 넣지 않는다 */
export const VOTE_QS = [
  { k: 'quiet', q: '밤에 조용한 편이에요?' },
  { k: 'hill', q: '걸어 다닐 때 언덕이 많아요?' },
  { k: 'shop', q: '장보기 편해요?' },
  // 2026-12-01 사용자 '젊은 세입자 위주, 1인만 말고 신혼부부도': 혼자 살기·배달·아이 키우기를 더함
  { k: 'alone', q: '혼자 살기 편해요?' },
  { k: 'deliv', q: '배달이 잘 와요?' },
  { k: 'kids', q: '아이 키우기 편해요?' },
] as const;
export const VOTE_MIN = 10;
/** Turnstile 공개 키가 있어야 켠다(D1이 없으면 화면이 서버 답을 보고 숨긴다) */
export const PARTICIPATE = { enabled: FEEDBACK.enabled, siteKey: FEEDBACK.siteKey } as const;

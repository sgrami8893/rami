// 동네 찾기 '중요한 것'(2026-12-02 사용자 "동네찾기도 나한테 우선순위를 물었으면 좋겠어 출퇴근 등등" → 시안 A '처음에 물어보기').
// 3개까지 누른 순서 = 우선순위. 결과는 ①이 비슷한 동네(같은 칸)끼리 ②로, 그다음 ③으로 줄 세운다. 점수·순위·추천 말은 쓰지 않는다.
// 주소 ?pr=c,f,s (글자 하나씩). 화면(KokFinder.astro)과 계산(kok-page.ts)이 같은 목록을 쓴다.
export type PriKey = 'c' | 'l' | 'n' | 'w' | 'f' | 't' | 's' | 'g' | 'y' | 'k';
export const PRI: { k: PriKey; n: string; s: string; short: string }[] = [
  { k: 'c', n: '출퇴근 짧게', s: '회사·학교까지', short: '출퇴근' },
  // 막차 늦게(2026-12-03 개선 2: 밤늦게 오는 사람이 '회사에서 몇 시까지 돌아갈 수 있나'로 고르고 싶어 했다). 회사·학교를 넣었을 때만
  { k: 'l', n: '막차 늦게', s: '회사에서 몇 시까지', short: '막차 늦게' },
  { k: 'w', n: '같은 돈에 넓게', s: '예산 안 집 넓이', short: '넓게' },
  { k: 'f', n: '역까지 평지', s: '오르막 적게', short: '역까지 평지' },
  { k: 't', n: '역 가까이', s: '걸어서 몇 분', short: '역 가까이' },
  { k: 's', n: '생활 가게 가까이', s: '편의점·마트·빨래방', short: '생활 가게' },
  { k: 'g', n: '천변·공원 산책', s: '걷기·러닝 길', short: '천변·공원' },
  { k: 'n', n: '고를 집 많이', s: '예산 안 거래가 많은 곳', short: '고를 집 많이' },
  { k: 'y', n: '새 건물', s: '지은 해', short: '새 건물' },
  { k: 'k', n: '아이 키우기', s: '소아과 가까이', short: '아이 키우기' },
];
export const PRI_MAX = 3;
export const parsePri = (v: string | null): PriKey[] => [...new Set((v ?? '').split(',').filter((x): x is PriKey => PRI.some((p) => p.k === x)))].slice(0, PRI_MAX);

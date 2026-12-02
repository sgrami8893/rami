// 동네 둘러보기 계산(scripts/lib/tour.ts): 소개 한 줄 조사, 동마다 고르기, 축제 기간 글자
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { introLine, pickForDong, festDays, parkKeep, toDay, normName, type TourRow } from '../lib/tour.ts';
import { walkIntro, walkMin, cleanUrl, festLink, festKind, shortFest } from '../lib/tour.ts';

const R = (k: TourRow['k'], n: string, x: Partial<TourRow> = {}): TourRow => ({ k, id: n, n, sub: '', lat: 37.5, lng: 126.9, d: '11440123', ...x });

test('소개 한 줄: 받침에 맞는 조사, 시장 → 넓은 공원 → 볼거리 순', () => {
  assert.equal(introLine([R('market', '망원시장'), R('park', '망원한강공원', { s: '100' })]), '망원시장과 망원한강공원이 있는 동네예요.');
  assert.equal(introLine([R('park', '작은공원', { s: '10' }), R('park', '큰나무 숲', { s: '900' })]), '큰나무 숲과 작은공원이 있는 동네예요.');
  assert.equal(introLine([R('sight', '망원정')]), '망원정이 있는 동네예요.');
  assert.equal(introLine([R('market', '서교시장'), R('sight', '홍대 거리')]), '서교시장과 홍대 거리가 있는 동네예요.');
  assert.equal(introLine([R('market', '시장 가'), R('sight', '나루')]), '시장 가와 나루가 있는 동네예요.');
  assert.equal(introLine([R('fest', '축제')]), null); // 축제만으로는 소개하지 않음(날짜 지나면 틀림)
  assert.equal(introLine([]), null);
});

test('동마다 고르기: 종류별 개수 제한, 끝난 축제 빼기, 가까운 축제 먼저', () => {
  const rows = [
    ...[1, 2, 3].map((i) => R('market', `시장${i}`)),
    ...[1, 2, 3].map((i) => R('park', `공원${i}`, { s: String(i) })),
    R('sight', '가'), R('sight', '나', { img: 'https://x/y.jpg' }), R('sight', '다'), R('sight', '라'),
    R('fest', '끝난', { s: '2026-11-01', e: '2026-11-03' }), R('fest', '나중', { s: '2026-12-20' }), R('fest', '곧', { s: '2026-12-05', e: '2026-12-07' }), R('fest', '더나중', { s: '2027-01-02' }),
  ];
  const got = pickForDong(rows, '2026-12-01').map((r) => r.n);
  assert.deepEqual(got, ['시장1', '시장2', '공원3', '공원2', '나', '가', '다', '곧', '나중']);
});

test('축제 기간 글자·날짜·공원 구분·이름 비교', () => {
  assert.equal(festDays('2026-12-06', '2026-12-08'), '12월 6일~8일');
  assert.equal(festDays('2026-12-30', '2027-01-02'), '12월 30일~1월 2일');
  assert.equal(festDays('2026-12-06'), '12월 6일');
  assert.equal(toDay('20261205'), '2026-12-05');
  assert.equal(toDay('2026.12.05'), '2026-12-05');
  assert.equal(toDay(''), '');
  assert.ok(parkKeep('근린공원') && !parkKeep('어린이공원') && !parkKeep('소공원') && !parkKeep(''));
  assert.equal(normName('망원 한강공원(망원지구)'), normName('망원한강공원'));
});

test('한국관광공사 응답(resultCode 0000)을 정상으로 읽는다', async () => {
  const { pickItems } = await import('../lib/life.ts');
  const r = pickItems('{"response":{"header":{"resultCode":"0000","resultMsg":"OK"},"body":{"items":{"item":[{"title":"망원정","mapx":"126.9","mapy":"37.55"}]},"numOfRows":1,"pageNo":1,"totalCount":5}}}');
  assert.equal(r.total, 5);
  assert.equal(r.items[0].title, '망원정');
});

test('walkIntro: 시장 하나 + 공원(넓은 순), 묘지는 소개에서 뺌, 사실만', () => {
  const r = (k: 'market' | 'park' | 'sight', n: string, min: number, s?: string) => ({ k, id: n, n, sub: '', lat: 0, lng: 0, d: '1', s, min });
  assert.equal(walkIntro([r('market', '망원시장', 4), r('sight', '서울함공원', 10), r('park', '외국인묘지공원', 5, '9999')]), '망원시장과 서울함공원이 걸어서 15분 안에 있는 동네예요.');
  assert.equal(walkIntro([r('park', '작은공원', 3, '100'), r('park', '큰공원', 9, '5000')]), '큰공원이 걸어서 15분 안에 있는 동네예요.');
  assert.equal(walkIntro([r('water', '홍제천', 13), r('park', '궁동', 12, '9000')]), '홍제천과 궁동공원이 걸어서 15분 안에 있는 동네예요.');
  // 기념비·가게 이름은 소개 첫 줄에서 뺌(2026-12-02 점검), '…거리'는 둠
  assert.equal(walkIntro([r('sight', '해병대 104고지 전적비', 2), r('sight', '4233마음센터 연남점', 3), r('sight', '도자기카페 줄', 4), r('sight', '연남동 공방거리', 6)]), '연남동 공방거리가 걸어서 15분 안에 있는 동네예요.');
  assert.equal(walkIntro([]), null);
  assert.equal(walkMin(500), 10);
});

test('cleanUrl·festLink: 관광공사 a 태그·www 주소 다듬기, 없으면 검색', () => {
  assert.equal(cleanUrl('<a href="http://www.seoul.go.kr/fest" target="_blank">서울</a>'), 'http://www.seoul.go.kr/fest');
  assert.equal(cleanUrl('www.yp21.go.kr'), 'https://www.yp21.go.kr/');
  assert.equal(cleanUrl('javascript:alert(1)'), undefined);
  assert.equal(cleanUrl(''), undefined);
  assert.equal(festLink({ n: '광화문 마켓', u: 'https://a.kr/' }).label, '홈페이지');
  assert.equal(festLink({ n: '광화문 마켓' }).href, 'https://search.naver.com/search.naver?query=%EA%B4%91%ED%99%94%EB%AC%B8%20%EB%A7%88%EC%BC%93');
});

test('festKind·shortFest: 이름으로 종류, 지도 이름표는 연도·회차 떼기', () => {
  assert.equal(festKind('2026 HUG RUN 허그런'), 'sport');
  assert.equal(festKind('광화문 마켓'), 'market');
  assert.equal(festKind('《소장품, 시대의 장면들》'), 'exhibit');
  assert.equal(festKind('서울빛초롱축제'), 'light');
  assert.equal(festKind('국악공연 진연'), 'show');
  assert.equal(festKind('양평빙송어축제'), 'fest');
  assert.equal(shortFest('2026 HUG RUN 허그런'), 'HUG RUN 허그런');
  assert.equal(shortFest('2026년 제8회 운정호수공원 불꽃축제'), '운정호수공원 불꽃축제');
  assert.equal(shortFest('제4회 겨울엔 양평'), '겨울엔 양평');
});

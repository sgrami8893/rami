// 처음 집 구하는 10걸음(2026-12-01 사용자 "초보 세입자 친절하게 공부도", "놀면서 배울 수 있게", "계약이 제일 어려워 무섭고").
// 칸마다 해 보기 하나 + O/X 하나 + 출처. 판정·추천 없이 법 조문과 공식 안내에 적힌 사실만, 해요체·쉬운 말.
// 자주 바뀌는 숫자(최우선변제 금액, 보증보험 조건)는 넣지 않고 공식 링크만 건다.
// 조문은 2026-12-01 기준(korea.legal 인용으로 대조, 법제처 원문 링크). 법이 바뀌면 이 파일만 고친다.
import type { Source } from './guides.ts';
import { BASE_RATE, BASE_RATE_CHECKED, conversionRate } from '../../scripts/lib/rent-calc.ts';

export const FIRST_BASE = '/guide/first/';
export const FIRST_TITLE = '처음 집 구하는 10걸음';
export const firstPath = (slug: string) => `${FIRST_BASE}${slug}/`;

const law = (name: string, art: string) => ({ name: `${name} ${art} (국가법령정보센터)`, url: `https://www.law.go.kr/법령/${name.replace(/\s/g, '')}` });
const S = {
  lease: (art: string) => law('주택임대차보호법', art),
  leaseDecree: (art: string) => law('주택임대차보호법 시행령', art),
  reg: law('부동산등기법', '제6조'),
  iros: { name: '대법원 인터넷등기소(등기사항증명서 열람·발급, 확정일자)', url: 'https://www.iros.go.kr' },
  gov24: { name: '정부24(전입신고, 건축물대장 열람·발급)', url: 'https://www.gov.kr' },
  nsdi: { name: '국가공간정보포털(부동산중개업 조회)', url: 'https://www.nsdi.go.kr' },
  hug: { name: '주택도시보증공사 HUG(전세보증금반환보증, 안심전세 앱)', url: 'https://www.khug.or.kr' },
  klac: { name: '대한법률구조공단(전화 132)', url: 'https://www.klac.or.kr' },
  rtms: { name: '부동산거래관리시스템(주택 임대차 신고)', url: 'https://rtms.molit.go.kr' },
  rt: { name: '국토교통부 실거래가 공개시스템', url: 'https://rt.molit.go.kr' },
  bok: { name: '한국은행 기준금리', url: 'https://www.bok.or.kr/portal/singl/baseRate/list.do?dataSeCd=01&menuNo=200643' },
} satisfies Record<string, Source | ((a: string) => Source)>;

export type Group = 'pick' | 'contract' | 'live';
export const GROUPS: { key: Group; name: string; note: string }[] = [
  { key: 'pick', name: '고르기', note: '집값 숫자 읽기' },
  { key: 'contract', name: '계약 마당', note: '제일 어려운 곳, 천천히 5칸' },
  { key: 'live', name: '살면서', note: '이사한 뒤와 2년 뒤' },
];

export interface Step {
  slug: string; group: Group; short: string; title: string; lead: string;
  /** 해 보기 종류(FirstPlay.astro·scripts/first-steps.ts가 같은 이름으로 그린다) */
  play: 'price' | 'convert' | 'ratio' | 'register' | 'landlord' | 'contract' | 'check6' | 'balance' | 'movein' | 'renew';
  /** 해 보기 아래 사실 한두 줄(직접 쓴 문장만 set:html) */
  facts: string[];
  ox: { q: string; a: boolean; why: string };
  sources: Source[];
  more?: { label: string; href: string }[];
}

export const STEPS: Step[] = [
  {
    slug: 'price', group: 'pick', short: '시세 보기', title: "'시세'는 어떻게 정해요?",
    lead: '거래를 싼 것부터 줄 세웠어요. 한가운데 거래를 눌러 보세요.',
    play: 'price',
    facts: ['이 사이트의 시세는 최근 1년 실제 계약을 금액순으로 줄 세운 <b>가운데 값(중위값)</b>이에요. 같은 동네라도 넓이·층·건물 나이에 따라 금액이 달라요.'],
    ox: { q: '시세는 그 동네 모든 거래의 평균이다?', a: false, why: '평균이 아니라 <b>가운데 값</b>이에요. 아주 비싼 거래 몇 건에 덜 흔들려요.' },
    sources: [S.rt],
    more: [{ label: '빌라·오피스텔 전세 시세 확인하는 법', href: '/guide/villa-officetel-jeonse-price-check/' }],
  },
  {
    slug: 'convert', group: 'pick', short: '전세·월세', title: '보증금을 월세로 바꾸면 얼마일까요?',
    lead: '보증금 2억 원 중 얼마를 월세로 바꿀지 밀어 보세요.',
    play: 'convert',
    facts: [`계약 중에 보증금을 월세로 바꿀 때는 법이 정한 비율(전환율)을 넘을 수 없어요. '연 10%'와 '기준금리 + 연 2%' 중 낮은 쪽이고, 지금은 <b>연 ${conversionRate()}%</b>예요(기준금리 ${BASE_RATE}%, ${BASE_RATE_CHECKED} 확인).`, '새로 계약할 때 정하는 월세에는 이 상한이 바로 적용되지 않아요. 그래서 위 금액은 참고 계산이에요.'],
    ox: { q: '계약 중 보증금을 월세로 바꿀 때 비율은 집주인 마음대로 정할 수 있다?', a: false, why: '법에 상한이 있어요. 연 10%와 기준금리 + 연 2% 중 <b>낮은 쪽</b>을 넘을 수 없어요.' },
    sources: [S.lease('제7조의2'), S.leaseDecree('제9조'), S.bok],
    more: [{ label: '보증금을 월세로 바꿀 때 전환율 상한 계산하기', href: '/guide/jeonse-to-wolse-conversion/' }],
  },
  {
    slug: 'ratio', group: 'pick', short: '집값 대비 전세금', title: '전세금이 집값의 몇 %일까요?',
    lead: '집값 3억 원짜리 집이에요. 전세금을 밀어 보세요.',
    play: 'ratio',
    facts: ['전세금을 집값으로 나눈 값을 전세가율이라고 해요. 전세금이 집값에 가까울수록 집값이 내려갔을 때 보증금을 돌려받기 어려워질 수 있어요.', '이 사이트의 건물 화면에서는 같은 건물·같은 넓이의 전세 시세와 매매 시세를 함께 볼 수 있어요(거래가 있을 때).'],
    ox: { q: '전세금이 집값보다 높아질 수는 없다?', a: false, why: '높아질 수 있어요. 집값이 내려가거나 처음부터 높게 계약하면 전세금이 집값을 넘기도 해요. 그래서 <b>두 숫자를 나란히</b> 보는 거예요.' },
    sources: [S.rt],
  },
  {
    slug: 'register', group: 'contract', short: '등기부에서 주인·빚 찾기', title: '등기부에서 주인과 빚을 찾아보세요',
    lead: '연습용 등기부예요. 먼저 집주인 이름을 눌러 보세요.',
    play: 'register',
    facts: ['등기부(등기사항증명서)는 집주인 동의 없이 누구나 대법원 인터넷등기소에서 열람하거나 뗄 수 있어요.', '<b>표제부</b>는 어떤 집인지, <b>갑구</b>는 누구 집인지(소유권), <b>을구</b>는 소유권 말고 다른 권리(근저당권·전세권 등)가 적히는 칸이에요.'],
    ox: { q: '등기부는 집주인 허락을 받아야 볼 수 있다?', a: false, why: '아니에요. <b>누구나</b> 인터넷등기소에서 볼 수 있어요.' },
    sources: [S.iros],
    more: [{ label: '계약 전에 떼 보는 서류', href: '/guide/documents-before-lease/' }],
  },
  {
    slug: 'landlord', group: 'contract', short: '집주인이 보여 줘야 하는 것', title: '계약할 때 집주인이 보여 줘야 하는 건?',
    lead: '법에 적힌 것 두 가지를 골라 보세요.',
    play: 'landlord',
    facts: ['주택임대차보호법 제3조의7은 계약할 때 임대인이 ① 그 집의 <b>확정일자 부여일·차임·보증금 등 정보</b>와 ② <b>국세·지방세 납세증명서</b>를 임차인에게 보여 주도록 정해요.', '임대인이 계약 전에 정보 열람(미납 국세·지방세 열람 등)에 동의하면 서류를 보여 주는 것 대신할 수 있어요.', '집이 경매로 넘어가면 밀린 세금이나 앞선 세입자의 보증금이 순서에 따라 먼저 나갈 수 있어서 함께 보는 정보예요.'],
    ox: { q: '집주인의 밀린 세금은 세입자가 알 방법이 없다?', a: false, why: '계약할 때 집주인이 <b>납세증명서</b>를 보여 주거나 열람에 동의하도록 법에 적혀 있어요.' },
    sources: [S.lease('제3조의7')],
  },
  {
    slug: 'contract', group: 'contract', short: '계약서 빈칸과 특약', title: '계약서, 칸마다 눌러 보세요',
    lead: '연습용 계약서예요. 칸을 누르면 뜻이 나와요.',
    play: 'contract',
    facts: ['특약은 두 사람이 따로 합의한 약속을 적는 칸이에요. 말로 한 약속을 글로 남기면 나중에 둘 다 같은 내용을 볼 수 있어요.', '주택임대차보호법을 어기는 약정 중 <b>임차인에게 불리한 것은 효력이 없어요</b>(제10조). 특약에 적어도 마찬가지예요.'],
    ox: { q: '특약에 적으면 법보다 세입자에게 불리한 약속도 효력이 있다?', a: false, why: '주택임대차보호법을 어기는 약정 중 임차인에게 불리한 것은 <b>효력이 없어요</b>(제10조).' },
    sources: [S.lease('제10조'), S.lease('제4조')],
  },
  {
    slug: 'check6', group: 'contract', short: '내 손으로 확인하는 6가지', title: '도장 찍기 전, 내 손으로 확인하는 6가지',
    lead: '하나씩 열어 보고 눌러서 체크해요. 체크는 이 기기에만 남아요.',
    play: 'check6',
    facts: ['혼자 보기 어려우면 물어봐도 돼요. <b>대한법률구조공단(132)</b>이나 주택임대차분쟁조정위원회에서 상담을 받을 수 있어요.'],
    ox: { q: '건축물대장에는 그 건물이 무슨 용도로 허가됐는지 적혀 있다?', a: true, why: '맞아요. 건축물대장에는 용도·면적·층수 같은 건물 정보가 적혀 있고, 위반건축물이면 그 표시도 있어요.' },
    sources: [S.iros, S.gov24, S.nsdi, S.hug, S.klac],
  },
  {
    slug: 'balance', group: 'contract', short: '잔금 날 순서 맞추기', title: '잔금 날, 순서를 맞춰 보세요',
    lead: '카드를 눌러 1번부터 순서대로 놓아요.',
    play: 'balance',
    facts: ['등기부는 계약한 뒤에도 바뀔 수 있어요. 잔금 직전에 다시 보면 계약 때와 같은지 알 수 있어요.', '근저당 같은 <b>등기는 접수한 때부터</b> 효력이 생기지만(부동산등기법 제6조), 세입자의 <b>대항력은 입주와 전입신고 다음 날</b>부터예요(주택임대차보호법 제3조). 하루 차이가 순서를 가를 수 있어요.'],
    ox: { q: '등기부는 계약한 날 한 번 보면 그 뒤로는 바뀌지 않는다?', a: false, why: '계약한 뒤에도 새 등기가 생길 수 있어요. 그래서 <b>잔금 직전</b>에 한 번 더 보는 거예요.' },
    sources: [S.lease('제3조'), S.reg, S.iros],
  },
  {
    slug: 'move-in', group: 'live', short: '이사하는 날', title: '전입신고, 언제부터 효력이 생길까요?',
    lead: '이삿날을 눌러 보세요.',
    play: 'movein',
    facts: ['법에는 입주와 전입신고를 마치면 <b>"그 다음 날부터"</b> 제3자에게 효력이 생긴다고 적혀 있어요(제3조).', '여기에 계약서 <b>확정일자</b>까지 갖추면, 집이 경매로 넘어갈 때 뒤 순서 권리자보다 먼저 보증금을 받을 수 있어요(제3조의2).', '일정 금액을 넘는 주택 임대차 계약은 30일 안에 신고해야 하고, 신고하면 확정일자를 받은 것으로 봐요. 대상은 부동산거래관리시스템에서 확인하세요.'],
    ox: { q: '확정일자만 받으면 우선변제권이 생긴다?', a: false, why: '<b>입주 + 전입신고</b>(대항력)를 갖춘 뒤에 <b>확정일자</b>까지 있어야 해요. 셋이 한 세트예요.' },
    sources: [S.lease('제3조'), S.lease('제3조의2'), S.gov24, S.iros, S.rtms],
    more: [{ label: '전입신고와 확정일자, 무엇이 다르고 언제 하나요', href: '/guide/move-in-and-fixed-date/' }],
  },
  {
    slug: 'renew', group: 'live', short: '2년 뒤·돌려받기', title: '2년 뒤, 다시 계약하거나 돌려받을 때',
    lead: '지금 보증금을 밀어 보세요.',
    play: 'renew',
    facts: ['임차인은 계약 끝나기 <b>6개월 전부터 2개월 전까지</b> 갱신을 요구할 수 있고, 집주인은 정당한 사유 없이 거절하지 못해요. <b>한 번</b> 쓸 수 있고 2년 더 살 수 있어요(제6조의3).', '올려 달라는 요구는 약정한 보증금·월세의 <b>20분의 1(5%)</b>을 넘지 못해요. 시·도 조례로 더 낮게 정할 수 있어요(제7조).', '계약이 끝났는데 보증금을 못 돌려받았다면 법원에 <b>임차권등기명령</b>을 신청할 수 있어요. 등기를 마치면 이사를 가도 이미 가진 대항력·우선변제권이 유지돼요(제3조의3).'],
    ox: { q: '계약갱신요구권은 원하는 만큼 여러 번 쓸 수 있다?', a: false, why: '<b>한 번</b>만 쓸 수 있고, 갱신된 계약은 2년이에요.' },
    sources: [S.lease('제6조의3'), S.lease('제7조'), S.lease('제3조의3'), S.klac],
  },
];

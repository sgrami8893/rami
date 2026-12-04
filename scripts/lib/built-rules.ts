// 빌드된 화면 글자 검사 규칙(2026-12-03 개선 30). scripts/check-built.ts가 dist/의 모든 HTML에 돌린다.
// 오늘 손으로 찾은 버그(시간 오타 41·77·94·99, 0분·1~1분 73, 빈 문장, '만' 빠진 금액, 목록 중복 44·76)를 다시 못 들어오게.
// 규칙을 더할 때: 실제 dist에서 거짓 경보가 0인지 먼저 보고 error로, 애매하면 warn으로.
export type Hit = { page: string; near: string };
export type Rule = { id: string; level: 'error' | 'warn'; title: string; re: RegExp; skip?: (m: RegExpMatchArray, text: string) => boolean };

export const RULES: Rule[] = [
  // ② 프로그램 글자가 그대로 나옴
  { id: 'js-word', level: 'error', title: "NaN·undefined·null 같은 프로그램 글자", re: /(?<![A-Za-z_])(NaN|undefined|null|Infinity|\[object Object\])(?![A-Za-z_])/g },
  // ③ 이상한 시간: '0분', '1~1분', '5~3분'
  { id: 'zero-min', level: 'error', title: "'0분'(걸어서 0분 등)", re: /(?<![\d.,~])0분/g },
  { id: 'same-range', level: 'error', title: "'1~1분'처럼 같은 수의 범위, 거꾸로 된 범위", re: /(?<![\d.,])(\d+)~(\d+)(분|건|평|만)/g, skip: (m) => Number(m[1]) < Number(m[2]) },
  // ④ 망가진 시각: 25:00, 23:.00, 17:300, 시 24 넘음, '새벽 0시'
  { id: 'bad-clock', level: 'error', title: '25:00·23:.00·17:300 같은 망가진 시각', re: /(?<![\d.:])(\d{1,2}):(\.\d+|\d{3,}|\d(?!\d))|(?<![\d.:])(2[5-9]|[3-9]\d):\d\d(?!\d)/g },
  { id: 'zero-hour', level: 'error', title: "'새벽 0시'·'0시 30분' 같은 시각", re: /(?:새벽|밤|오전|오후)\s?0시/g },
  // ⑤ 빈 문장: 빈 괄호, 가운데 점이 겹침, 문장 끝에 쉼표
  { id: 'empty-paren', level: 'error', title: '빈 괄호 ()', re: /\(\s*\)/g },
  { id: 'dot-dot', level: 'error', title: "'· ·'처럼 비어 있는 칸", re: /·[ \t]*·/g },
  // ⑩ '알고 보면' 한 줄(2026-12-03 동마다 의외의 사실): 판정·추천 말이나 집값이 끼면 막는다. 상자 글자 = '알고 보면' 다음 세 줄(사실·설명·옆 동)
  { id: 'fact-judge', level: 'error', title: "'알고 보면' 줄에 판정·추천 말이나 집값", re: /알고 보면\n(?:[^\n]*\n)?[^\n]*?(좋아요|좋은|나빠|나쁜|추천|최고|최악|싸요|싼 |비싸|안전|위험|살기|보증금|월세|전세|매매|억)/g },
  { id: 'rank-one', level: 'error', title: "'1번째로'(→ '가장')", re: /(?<![\d,])1번째로/g },
  // ⑪ 판정·추천·순위 말(2026-12-04 전체 점검 C-3 자동화): 동네·집을 좋다/나쁘다·몇 위로 말하지 않는다. 법률 말 '선순위·뒤 순위·순위가 앞서·순위는 날짜'·청약 '순위와 점수'는 빼고
  { id: 'judge-word', level: 'error', title: '판정·추천·순위 말(추천 동네·살기 좋은·N위 등)', re: /(추천해요|추천합니다|추천 동네|살기 좋은|가장 좋은|최고의|안전한 동네|위험한 동네|좋은 동네|나쁜 동네|싼 동네|가성비|(?<!선|후|뒤 |\d)순위(?!가 앞|와 점수|가 뒤|는 날짜)|(?<![\d.])[1-9]위(?=[ ·,)]))/g },
  // ⑫ 전세사기 건물·집주인 단위 자료 금지(사용자 원칙): 이 동·건물·집주인을 전세사기·깡통과 묶은 말
  { id: 'fraud-unit', level: 'error', title: '전세사기·깡통을 특정 건물·집주인과 묶은 말', re: /(이 건물|이 집주인|이 임대인|이 집)[^\n]{0,12}(전세사기|깡통)|(전세사기|깡통)[^\n]{0,6}(건물 목록|집주인 명단|임대인 명단)/g },
  // ⑬ 금액 쓰는 법 한 가지(C-6): '만원'은 '만 원'으로(지도 이름표 '1억/125만'은 원을 안 붙여서 해당 없음). 공고 원문을 그대로 옮긴 칸은 알림만
  { id: 'man-won', level: 'warn', title: "'3만원'처럼 붙여 쓴 금액(→ '3만 원')", re: /\d만원/g },
  // ① '만'이 빠진 금액: '보증금 3,000 / 월세 60'처럼 단위 없이 끝남(지도 이름표 '2,000/70'은 HTML에 없다)
  { id: 'no-man', level: 'warn', title: "'만'이 빠졌을 수 있는 금액(월세·보증금 뒤 숫자만)", re: /(?:월세|보증금)\s*(\d[\d,.]*)(?![\d,.]*\s*(?:만|억|원|%|건|곳|년|개|명|평|㎡|분|번|층|위|배|\/))/g, skip: (m) => Number(m[1].replace(/,/g, '')) < 10 },
];

// 태그 속 값(따옴표 안)에 '>'가 있어도 태그 끝으로 보지 않게(data-* JSON)
const ATTR = `(?:[^>"']|"[^"]*"|'[^']*')*`;
/** 화면에 보이는 글자만: script·style·주석·태그를 빼고, 태그 자리는 줄 바꿈(문장끼리 붙지 않게) */
export function visibleText(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|template|noscript|svg)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(new RegExp(`<(?:p|li|div|h[1-6]|tr|td|th|dt|dd|section|article|header|footer|summary|details|br|option|figcaption)\\b${ATTR}>`, 'gi'), '\n')
    .replace(new RegExp(`</?[a-zA-Z][\\w-]*${ATTR}>`, 'g'), ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*/g, '\n');
}

/** ⑨ 같은 목록(ul·ol) 안에 글자가 똑같은 줄이 두 번(화장실 916곳처럼 같은 자리·같은 이름 중복) */
export function listDups(html: string): string[] {
  const out: string[] = [];
  const clean = html.replace(/<(script|style|template|svg)\b[\s\S]*?<\/\1>/gi, '');
  for (const m of clean.matchAll(/<(ul|ol)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const seen = new Set<string>();
    for (const li of m[2].matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)) {
      const t = li[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      if (t.length < 6) continue; // '더 보기' 같은 짧은 줄은 빼고
      if (seen.has(t)) { out.push(t.slice(0, 80)); break; }
      seen.add(t);
    }
  }
  return out;
}

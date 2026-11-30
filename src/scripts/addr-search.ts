// 주소 검색(행정안전부 도로명주소 검색 API). 승인키가 있을 때만 SearchSheet가 불러온다(config.ts JUSO).
// - 지번·도로명 주소처럼 보이는 검색어(숫자나 '로·길'이 들어감)만 보낸다. 동 이름만 넣으면 기존 목록 검색으로 충분하다.
// - 검색어는 브라우저가 juso.go.kr로 직접 보내고, 우리 서버·분석 도구·저장소에는 남기지 않는다.
// - 결과의 법정동(emdNm)·시군구(sggNm)로 우리 동 페이지를 찾아 연결만 한다. 결과 주소는 이 화면에만 잠깐 보인다.
type Row = [string, string, string, { r?: string; p?: string; m?: string }, 1?];
type Juso = { roadAddr: string; jibunAddr: string; siNm: string; sggNm: string; emdNm: string };
const looksLikeAddr = (s: string) => /\d/.test(s) || /(로|길)\s*$/.test(s.trim()) || /(로|길)\s*\d/.test(s);
type Res = { results?: { common?: { errorCode?: string; errorMessage?: string }; juso?: Juso[] | null } };
/** '은이로 60번길 1'처럼 도로명과 '번길'을 띄어 쓰면 API가 못 찾는다 → 붙여 쓴다(2026-11-30 사용자 제보). '60 번길'도 붙인다 */
export const normAddr = (s: string) => s.replace(/(\d+)\s+(번길|길|로)(?=\s|$|\d)/g, '$1$2').replace(/([가-힣]+(?:로|길))\s+(\d+(?:번길|길))/g, '$1$2').replace(/(\d+(?:번길|길))(\d)/g, '$1 $2').replace(/\s+/g, ' ').trim();
type Out = { list: Juso[]; err?: string };
/** JSONP(행안부가 교차 출처 호출용으로 주는 addrLinkApiJsonp.do). 응답은 우리 콜백 하나만 부르고, 8초 넘으면 버린다 */
let jn = 0;
function jsonp(q: Record<string, string>): Promise<Res> {
  return new Promise((res) => {
    const cb = `__dnkkJuso${++jn}`, s = document.createElement('script');
    const done = (v: Res) => { delete (window as unknown as Record<string, unknown>)[cb]; s.remove(); clearTimeout(t); res(v); };
    const t = window.setTimeout(() => done({}), 8000);
    (window as unknown as Record<string, unknown>)[cb] = (v: { returnXml?: string } & Res) => done(v);
    const u = new URL('https://business.juso.go.kr/addrlink/addrLinkApiJsonp.do');
    u.search = new URLSearchParams({ ...q, callback: cb }).toString();
    s.src = u.href; s.referrerPolicy = 'origin'; s.onerror = () => done({});
    document.head.append(s);
  });
}
let timer = 0, seq = 0;
const cache = new Map<string, Out>();
/** 결과가 없거나 실패하면 검색 안내 줄(#v-s-msg)에 이유를 쓴다. 목록 검색 결과가 이미 보이면(안내 줄이 숨겨짐) 건드리지 않는다 */
const say = (t: string) => { const m = document.getElementById('v-s-msg'); if (m && !m.hidden) m.textContent = t; };

export function addrSearch(raw: string, rows: Row[], pref: 'r' | 'p' | 'm', LABEL: Record<'r' | 'p' | 'm', string>) {
  const box = document.getElementById('v-s-addr');
  const sheet = document.getElementById('v-sheet');
  const key = sheet?.dataset.juso;
  if (!box || !key) return;
  const kw = normAddr(raw.replace(/[%=><[\]]/g, '')); // API가 거부하는 특수문자 제거 + 띄어쓰기 정리
  clearTimeout(timer);
  if (kw.length < 3 || !looksLikeAddr(kw)) { box.hidden = true; if (/\d/.test(kw)) say('주소는 도로명과 건물번호까지 넣어 주세요(예: 월드컵로 10).'); return; }
  const my = ++seq;
  timer = window.setTimeout(async () => {
    let got = cache.get(kw);
    if (!got) {
      const q = { confmKey: key, currentPage: '1', countPerPage: '8', keyword: kw, resultType: 'json' };
      let j: Res = {};
      try {
        // 6초 안에 답이 없으면 끊고 JSONP로 한 번 더(예전엔 시간 제한이 없어 '찾는 중'에 멈출 수 있었다)
        const ac = new AbortController(); const t = window.setTimeout(() => ac.abort(), 6000);
        try {
          const u = new URL('https://business.juso.go.kr/addrlink/addrLinkApi.do');
          u.search = new URLSearchParams(q).toString();
          const r = await fetch(u, { referrerPolicy: 'origin', credentials: 'omit', signal: ac.signal });
          j = await r.json() as Res;
        } finally { clearTimeout(t); }
      } catch { j = await jsonp(q); } // 브라우저 교차 출처가 막히거나 늦으면 API가 제공하는 JSONP 주소로
      const c = j.results?.common;
      got = !c ? { list: [], err: 'net' } : c.errorCode === '0' ? { list: j.results!.juso ?? [] } : { list: [], err: `${c.errorMessage ?? ''}(${c.errorCode ?? ''})` };
      if (got.err !== 'net') cache.set(kw, got); // 연결 실패는 다음 입력 때 다시 해 본다
    }
    const list = got.list;
    if (my !== seq) return; // 더 새 입력이 있으면 버린다
    const out = box.querySelector('.v-s-addr-list')!;
    const seen = new Set<string>();
    const items = list.flatMap((a) => {
      // 우리 목록에서 같은 시·군·구의 같은 법정동 찾기(시군구 이름이 '성남시 분당구'처럼 두 단어일 수 있음)
      // 우리 목록의 지역 이름은 '경기 성남시'(구 없이 시까지)일 때가 있고, 주소 API는 '성남시 중원구'처럼 구까지 준다(2026-11-30 은행동 제보).
      // → 시·도 첫 두 글자가 같고, 우리 시·군·구 이름(시·도 뺀 부분)이 API 시군구 안에 있거나 그 반대면 같은 곳으로 본다
      const row = rows.find(([n, c]) => { if (n !== a.emdNm) return false; const [sd, ...rest] = c.split(' '); const sg = rest.join(' ');
        return a.siNm.startsWith(sd.slice(0, 2)) && !!sg && (a.sggNm.includes(sg) || sg.includes(a.sggNm) || a.sggNm.split(' ').every((w) => c.includes(w))); });
      if (!row || seen.has(row[0] + row[1])) return [];
      seen.add(row[0] + row[1]);
      const h = row[3];
      const k = h[pref] ? pref : (['r', 'p', 'm'] as const).find((x) => h[x]);
      if (!k) return [];
      const a2 = document.createElement('a'); a2.className = 'main'; a2.href = h[k]!;
      const t = document.createElement('span'); t.textContent = `${row[0]} · ${LABEL[k]}`;
      const s = document.createElement('small'); s.textContent = a.roadAddr || a.jibunAddr;
      a2.append(t, s);
      const d = document.createElement('div'); d.className = 'v-sres-row'; d.append(a2);
      return [d];
    });
    out.replaceChildren(...items);
    box.hidden = !items.length;
    if (items.length) say('주소로 찾은 동네가 아래에 있어요.');
    else if (got.err === 'net') say('주소 검색 서버에 연결하지 못했어요. 잠시 뒤 다시 해 보거나 동 이름으로 찾아 주세요.');
    else if (got.err) say(`주소 검색이 지금 안 돼요${got.err.length > 4 ? `: ${got.err}` : ''}. 동 이름으로 찾아 주세요.`);
    else if (list.length) say(`'${list[0].sggNm} ${list[0].emdNm}' 주소예요. 이 동네는 아직 정보가 없어요(지금은 서울·경기·인천의 거래·주차장이 있는 동만 있어요).`);
    else say('그 주소를 찾지 못했어요. 도로명과 건물번호(예: 월드컵로 10)나 동과 지번(예: 망원동 123)으로 넣어 보세요.');
  }, 350);
}

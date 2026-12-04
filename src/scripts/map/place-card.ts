// 생활 지도 핀을 누르면 뜨는 상세 카드(2026-12-01 사용자 '약국이나 화장실은 상세보기할게 없어?').
// 다른 화면으로 넘어가지 않고 카드 한 장에서 끝: 지금 여는지 · 오늘 몇 시까지 · 요일별 시간 · 길찾기 · 전화 · 주소 복사 · 정보 확인.
// 사실만 적는다(자료에 없는 시설은 '없음'이라 하지 않고 비워 둔다). 자세한 자료는 누를 때 그 시·군·구 것만 받는다(/geo/place-d/).
import { kstNow } from '../../../scripts/lib/hours.ts';
import { kakaoTo } from '../../lib/format.ts';
import holidaysJson from '../../data/holidays.json';
import { ICONS } from '../../lib/icons.ts';
import { initCopy } from '../copy.ts';
import { dv } from '../dv.ts';

const holidays = new Set<string>(Object.entries(holidaysJson).filter(([k]) => /^\d{4}$/.test(k)).flatMap(([, v]) => v as string[]));
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const ic = (n: keyof typeof ICONS, s = 18) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;
const FLAG: Record<string, string> = { b: '비상벨', d: '기저귀 교환대', a: '장애인용 칸', c: '입구 CCTV' };
const DAY = ['월', '화', '수', '목', '금', '토', '일', '공휴일'];

const cache = new Map<string, Promise<Record<string, string[]>>>();
const detailOf = (tool: string, href: string) => {
  const m = /^\/(\w+)\/([\w-]+)\/([^/#]+)\/#p-(.+)$/.exec(href);
  if (!m) return Promise.resolve(null);
  const key = `${tool}/${m[2]}__${m[3]}`;
  if (!cache.has(key)) cache.set(key, fetch(dv(`/geo/place-d/${key}.json`)).then((r) => (r.ok ? r.json() : {})).catch(() => { cache.delete(key); return {}; }));
  return cache.get(key)!.then((d) => ({ id: m[4], row: d[m[4]] ?? null }));
};

const hm = (t: string) => { const n = Number(t); const h = Math.floor(n / 100), mi = n % 100; return h >= 24 ? `새벽 ${h - 24}:${String(mi).padStart(2, '0')}` : `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`; };
const mins = (t: string) => Math.floor(Number(t) / 100) * 60 + (Number(t) % 100);
/** 월(0)~일(6)·공휴일(7) 8칸 → 오늘 칸 번호 */
const todayIdx = (now = kstNow()) => (holidays.has(now.ymd) ? 7 : (now.dow + 6) % 7);

/** 요일별 [시작,끝](HHMM) 8칸으로 지금 상태 한 줄 */
function statusLine(days: ([string, string] | null)[]) {
  if (!days.some(Boolean)) return { on: null as boolean | null, t: '운영시간 정보가 없어요' };
  const now = kstNow(), ti = todayIdx(now), d = days[ti];
  if (d) {
    const [o, c] = d.map(mins), cc = c <= o ? c + 1440 : c;
    if (now.minutes >= o && now.minutes < cc) return { on: true, t: `지금 열려 있어요 · 오늘 ${hm(d[1])}까지` };
    if (now.minutes < o) return { on: false, t: `지금은 닫혀 있어요 · 오늘 ${hm(d[0])}에 열어요` };
  }
  // 다음 여는 날(공휴일은 모르니 요일만 본다)
  for (let k = 1; k <= 7; k++) {
    const i = ((ti === 7 ? (now.dow + 6) % 7 : ti) + k) % 7, n = days[i];
    if (n) return { on: false, t: `지금은 닫혀 있어요 · ${k === 1 ? '내일' : `${DAY[i]}요일`} ${hm(n[0])}에 열어요` };
  }
  return { on: false, t: '지금은 닫혀 있어요' };
}
/** 같은 시간인 이웃 요일은 묶어서(월~금) */
function weekRows(days: ([string, string] | null)[]) {
  const ti = todayIdx(), out: { k: string; v: string; today: boolean }[] = [];
  const txt = (d: [string, string] | null) => (d ? `${hm(d[0])}~${hm(d[1])}` : '쉬어요');
  for (let i = 0; i < 7;) {
    let j = i; while (j + 1 < 7 && txt(days[j + 1]) === txt(days[i])) j++;
    out.push({ k: i === j ? DAY[i] : `${DAY[i]}~${DAY[j]}`, v: txt(days[i]), today: ti >= i && ti <= j });
    i = j + 1;
  }
  out.push({ k: '공휴일', v: txt(days[7]), today: ti === 7 });
  return out;
}
/** 화장실 개방시간 글자 → 8칸(매일 같은 시간일 때만) */
const toiletDays = (open: string): ([string, string] | null)[] | null => {
  if (open === '24시간') return Array(8).fill(['0000', '2400']);
  // 밤늦게 닫는 곳은 '~새벽 01:00'·'~밤 12:30'으로 온다(normOpen)
  const m = /^(\d{2}):(\d{2})~(?:(?:새벽|밤) )?(\d{2}):(\d{2})$/.exec(open);
  if (!m) return null;
  const h = /밤 12/.test(open) ? '00' : m[3];
  return Array(8).fill([`${m[1]}${m[2]}`, `${h}${m[4]}`]);
};

export type PlacePt = { name: string; href: string; lat: number; lng: number };
/** 카드 안 HTML. 자료를 못 받으면 길찾기만 있는 짧은 카드 */
// 전화는 약국만: 화장실 번호는 관리 부서라 가는 사람이 걸 일이 없다(2026-12-01 사용자 '화장실 전화는 왜 있어?')
export async function placeCardHtml(tool: 'pharmacy' | 'clinic' | 'sports' | 'toilet' | 'childcare', p: PlacePt) {
  initCopy();
  const got = await detailOf(tool, p.href);
  const row = got?.row ?? null;
  const [addr = '', tel = ''] = row ?? [];
  let head = '', body = '';
  if (tool === 'childcare') {
    // 어린이집(2026-12-04): 유형 · 정원 · 현원(자료에 적힌 사실). 입소 대기는 아이사랑 포털 몫
    const [, , , kind = '', cap = '', now = ''] = row ?? [];
    const nums = [cap ? `정원 ${Number(cap).toLocaleString('ko-KR')}명` : '', now ? `현원 ${Number(now).toLocaleString('ko-KR')}명` : ''].filter(Boolean).join(' · ');
    if (kind) body += `<p class="pd-kind">${esc(String(kind))}${nums ? ` · ${nums}` : ''}</p>`;
  } else if (tool === 'sports') {
    // 체육관·수영장(2026-12-03): 운영시간·강습은 자료에 없다 → 종류와 전화로 넘긴다(예약·강습 신청은 각 시설 몫)
    if (row?.[3]) body += `<p class="pd-kind">${esc(String(row[3]))}</p>`;
  } else if (tool !== 'toilet') {
    const days = (row?.[2] ?? '').split('|').map((x) => (x ? (x.split('-') as [string, string]) : null));
    while (days.length < 8) days.push(null);
    const s = statusLine(days);
    head = `<p class="pd-st${s.on ? ' on' : ''}"><i aria-hidden="true"></i>${esc(s.t)}</p>`;
    if (tool === 'clinic' && row?.[3]) body += `<p class="pd-kind">${esc(String(row[3]).split(',').join(' · '))}</p>`;
    if (days.some(Boolean)) body += `<details class="pd-wk"><summary>요일별 시간${ic('chevron-down', 16)}</summary><dl>${weekRows(days).map((r) => `<div${r.today ? ' class="td"' : ''}><dt>${r.k}${r.today ? '<small>오늘</small>' : ''}</dt><dd>${r.v}</dd></div>`).join('')}</dl></details>`;
  } else {
    const [, , kind = '', open = '', flags = ''] = row ?? [];
    const dd = toiletDays(open);
    const s = dd ? (open === '24시간' ? { on: true, t: '24시간 열려 있어요' } : statusLine(dd)) : { on: null, t: open ? `개방시간 ${open}` : '개방시간 정보가 없어요' };
    head = `<p class="pd-st${s.on ? ' on' : ''}"><i aria-hidden="true"></i>${esc(s.t)}</p>`;
    const fl = [...flags].map((f) => FLAG[f]).filter(Boolean);
    body = (kind ? `<p class="pd-kind">${esc(kind)}</p>` : '') + (fl.length ? `<ul class="pd-fl" aria-label="있는 시설">${fl.map((f) => `<li>${f}</li>`).join('')}</ul>` : '');
  }
  const way = `<div class="pd-act"><a class="v-btn pri" href="${esc(kakaoTo(p.name, p.lat, p.lng))}" target="_blank" rel="noopener noreferrer">${ic('direction-sign')}길찾기<span class="sr-only">(카카오맵, 새 창)</span></a>${tel && tool !== 'toilet' ? `<a class="v-btn sec" href="tel:${esc(tel)}">${ic('phone')}전화</a>` : ''}</div>`;
  const ad = addr ? `<p class="pd-addr"><span>${esc(addr)}</span><button type="button" data-copy="${esc(addr)}" aria-label="주소 복사">${ic('copy', 16)}<span>복사</span></button></p>` : '';
  // 출처 바로잡음(2026-12-03): 약국·병원 시간은 국립중앙의료원 자료. 병원은 진료·예약을 하지 않고 전화로 넘긴다(전문 앱 상생)
  const note = tool === 'childcare' ? '<p class="pd-note">입소 대기 신청은 <a href="https://www.childcare.go.kr" target="_blank" rel="noopener">아이사랑 ↗<span class="sr-only">(새 창)</span></a>에서 해요. 운영시간·보육료는 전화로 확인해 주세요.</p>' : tool === 'sports' ? '<p class="pd-note">운영시간·강습·대관은 시설마다 달라서 전화로 확인해 주세요.</p>' : tool === 'clinic' ? '<p class="pd-note">점심시간·접수 마감은 따로 있을 수 있으니 가기 전에 전화로 확인해 주세요.</p>' : tool === 'pharmacy' ? '<p class="pd-note">공휴일·사정에 따라 다를 수 있으니 급하면 전화로 확인해 주세요.</p>' : '<p class="pd-note">현장 사정에 따라 다를 수 있어요.</p>';
  return { html: `${head}${ad}${body}${way}<div class="pd-chk" data-chk-host></div>${note}`, id: got?.id ?? null };
}

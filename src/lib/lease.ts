// 내 계약 만기 달력(2026-12-04 사용자 '이대로 만들기'): 만기일 하나로 주택임대차보호법 기준 날짜를 계산한다.
// - 계약갱신요구권(제6조의3): 만기 6개월 전부터 2개월 전까지 '2년 더' 요구, 한 번, 올릴 수 있는 건 5%까지(제7조).
// - 묵시적 갱신(제6조): 둘 다 2개월 전까지 말이 없으면 같은 조건으로 이어지고, 세입자는 언제든 나간다고 알릴 수 있고 3개월 뒤 끝난다(제6조의2).
// 판정 말 없이 날짜·사실만. 만기일은 이 기기(localStorage)에만 두고 서버로 보내지 않는다.
export type Ymd = string; // 'YYYY-MM-DD'
export const LEASE_KEY = 'dnkk:lease:v1';

const pad = (n: number) => String(n).padStart(2, '0');
const toYmd = (y: number, m: number, d: number): Ymd => `${y}-${pad(m)}-${pad(d)}`;
const parse = (s: Ymd) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); return m ? { y: +m[1], m: +m[2], d: +m[3] } : null; };
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** 달력으로 n개월 앞(음수면 뒤). 그 달에 같은 날이 없으면 그 달 마지막 날(5월 31일의 3개월 전 → 2월 28·29일) */
export function addMonths(s: Ymd, n: number): Ymd {
  const p = parse(s)!; const t = p.y * 12 + (p.m - 1) + n; const y = Math.floor(t / 12), m = (t % 12) + 1;
  return toYmd(y, m, Math.min(p.d, lastDay(y, m)));
}
export const isYmd = (s: unknown): s is Ymd => { if (typeof s !== 'string') return false; const p = parse(s); return !!p && p.m >= 1 && p.m <= 12 && p.d >= 1 && p.d <= lastDay(p.y, p.m); };
/** 날짜 차이(일) b - a */
export const daysBetween = (a: Ymd, b: Ymd) => { const x = parse(a)!, y = parse(b)!; return Math.round((Date.UTC(y.y, y.m - 1, y.d) - Date.UTC(x.y, x.m - 1, x.d)) / 86400000); };

export type LeasePhase = 'before' | 'window' | 'quiet' | 'ended';
export interface LeasePlan { end: Ymd; open: Ymd; close: Ymd; phase: LeasePhase; daysLeft: number; monthsLeft: number }
/** 만기 end, 오늘 today 기준. open~close가 갱신요구 기간(6개월 전~2개월 전) */
export function leasePlan(end: Ymd, today: Ymd): LeasePlan {
  const open = addMonths(end, -6), close = addMonths(end, -2);
  const daysLeft = daysBetween(today, end);
  const phase: LeasePhase = daysLeft < 0 ? 'ended' : today < open ? 'before' : today <= close ? 'window' : 'quiet';
  return { end, open, close, phase, daysLeft, monthsLeft: Math.max(0, Math.round(daysLeft / 30.4)) };
}

/** 화면에 보일 날짜 '2027.3.31' */
export const dot = (s: Ymd) => { const p = parse(s)!; return `${p.y}.${p.m}.${p.d}`; };

/** 달력에 넣기(.ics): 하루짜리 일정 3개 + 하루 전 알림. 표준 iCalendar(RFC 5545), 줄 끝 CRLF */
export function leaseIcs(p: LeasePlan, stamp: string): string {
  const d = (s: Ymd) => s.replaceAll('-', '');
  const next = (s: Ymd) => { const x = parse(s)!; const t = new Date(Date.UTC(x.y, x.m - 1, x.d + 1)); return toYmd(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()); };
  const ev = (id: string, s: Ymd, title: string, body: string) => [
    'BEGIN:VEVENT', `UID:${id}-${d(p.end)}@dongnekokkok.kr`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d(s)}`, `DTEND;VALUE=DATE:${d(next(s))}`,
    `SUMMARY:${title}`, `DESCRIPTION:${body}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${title}`, 'TRIGGER:-P1D', 'END:VALARM', 'END:VEVENT',
  ];
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//dongnekokkok//lease//KO', 'CALSCALE:GREGORIAN',
    ...ev('open', p.open, '계약갱신요구 기간 시작(만기 6개월 전)', '오늘부터 만기 2개월 전까지 2년 더 살겠다고 요구할 수 있어요. 한 번 쓸 수 있고 올릴 수 있는 건 5%까지예요.'),
    ...ev('close', p.close, '계약갱신요구 마지막 날(만기 2개월 전)', '둘 다 아무 말 없으면 같은 조건으로 2년 이어져요(묵시적 갱신).'),
    ...ev('end', p.end, '전월세 계약 끝나는 날', '이사한다면 보증금 돌려받는 날과 이사 날을 맞춰요.'),
    'END:VCALENDAR', '',
  ].join('\r\n');
}

// 공중화장실 CSV 한 줄 → 저장 행. 계산만(테스트 가능).
import { resolveRegion } from './regions.ts';
import type { DongIndex } from './life.ts';

/** [관리번호, 이름, 구분, 주소(도로명 우선), 동코드8, 개방시간, 표시글자(b 비상벨 · d 기저귀 교환대 · a 장애인용 · c 입구 CCTV), 전화] */
export type ToiletRow = [string, string, string, string, string, string, string, string];

const yes = (v: string) => /^(Y|예|있음|유)$/i.test((v ?? '').trim());
/** '상시' → '24시간', '정시' + 상세 → 상세(09:00~18:00), 모르면 '' */
export function openText(kind: string, detail: string) {
  const k = (kind ?? '').trim(), d = (detail ?? '').trim().replace(/\s*~\s*/g, '~');
  if (/^상시|24\s*시간/.test(k) || /^24\s*시간|^00:00~24:00$/.test(d)) return '24시간';
  if (d && /\d/.test(d)) return d.length > 30 ? d.slice(0, 30) : d;
  return k === '정시' ? '시간 확인' : k;
}

/** 주소 글자에서 그 시·군·구의 법정동 찾기. 읍·면은 경계 이름이 '와부읍 덕소리'라 읍·면과 리가 둘 다 있어야 한다. 괄호 안 '(권선동)'도 본다 */
export function dongIn(addr: string, file: string, idx: DongIndex): string {
  if (!addr) return '';
  const toks = new Set(addr.replace(/[(),]/g, ' ').split(/\s+/).filter(Boolean));
  let best = '';
  for (const k of idx.namesIn(file)) {
    const parts = k.split(' ');
    if (parts.every((p) => toks.has(p)) && k.length > best.length) best = k;
  }
  return best ? idx.codeOf(file, best) ?? '' : '';
}

/** orgSgg: 개방자치단체코드 → 시·군·구(주소에 구 이름이 빠진 줄을 같은 기관의 다른 줄로 채운다) */
export function toiletRow(o: Record<string, string>, idx: DongIndex, orgSgg?: Map<string, string>): { row: ToiletRow } | { skip: string } {
  if (o['데이터갱신구분'] === 'D') return { skip: '삭제 표시' };
  const name = o['화장실명'], road = o['소재지도로명주소'], jibun = o['소재지지번주소'];
  if (!name) return { skip: '이름 없음' };
  const addr = road || jibun;
  if (!addr) return { skip: '주소 없음' };
  // 동: 지번주소의 법정동이 가장 정확, 없으면 도로명주소 괄호 안 동
  const reg = resolveRegion(jibun || road, jibun) ?? resolveRegion(road);
  const file = reg ? `${reg.sido}__${reg.sigungu}` : orgSgg?.get(o['개방자치단체코드']);
  if (!file) return { skip: '수도권 밖 또는 시·군·구 모름' };
  if (reg) orgSgg?.set(o['개방자치단체코드'], file);
  const c = dongIn(jibun, file, idx) || dongIn(road, file, idx);
  const n = (k: string) => Number(o[k] || 0) || 0;
  const flags = (yes(o['비상벨설치여부']) ? 'b' : '') + (yes(o['기저귀교환대유무']) ? 'd' : '')
    + (n('남성용-장애인용대변기수') + n('여성용-장애인용대변기수') > 0 ? 'a' : '') + (yes(o['화장실입구CCTV설치유무']) ? 'c' : '');
  return { row: [o['관리번호'] || `${file}|${name}|${addr}`, name, o['구분명'] || '', addr, c, openText(o['개방시간'], o['개방시간상세']), flags, (o['전화번호'] || '').replace(/[^\d-]/g, '')] };
}

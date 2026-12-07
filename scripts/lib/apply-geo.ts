// 청약(분양) 공급 위치 → 좌표(2026-12-07). 청약홈 분양정보엔 좌표가 없고 '공급 위치' 주소 글자만 있다.
// 1) 주소에서 시·도 · 시·군·구 · 법정동 · 지번을 읽는다(도로명만 있으면 괄호 안 동 이름).
// 2) 지번이 있으면 이미 저장소에 있는 실거래 건물 좌표(pubrent-geo.ts와 같은 방식, PNU)로 맞춘다 → 정확한 자리(ok: 1).
// 3) 못 맞추면 그 법정동 가운데(ok: 0). 새로 짓는 땅이라 건물 좌표가 없는 일이 많다. 화면은 '○○동 안, 자리는 대략'이라고 적는다.
// 동을 못 읽으면 null → 지도에 올리지 않고 목록에만.
import { readFileSync } from 'node:fs';
import { SIGUNGU, type SidoSlug } from './regions.ts';

type EmdProp = { k: string; c: string; l?: [number, number] };
export type ApplyAddr = { sido: string; sgg: string; dong: string; san: boolean; bon: number; bu: number };
const SIDO: [RegExp, string][] = [[/^서울/, 'seoul'], [/^인천/, 'incheon'], [/^경기/, 'gyeonggi']];

/** 주소 글자 → 시·도 slug · 시·군·구 이름 · 동 · 지번. 수도권이 아니거나 동을 못 읽으면 null */
export function parseApplyAddr(raw: string): ApplyAddr | null {
  const s = raw.replace(/\s+/g, ' ').trim();
  const sido = SIDO.find(([re]) => re.test(s))?.[1];
  if (!sido) return null;
  const rest = s.replace(/^\S+\s+/, '');
  // 시·군·구: '수원시 장안구' / '마포구' / '양평군'
  const m = rest.match(/^((?:\S+시\s+)?\S+[구군]|\S+시)\s+(.*)$/);
  if (!m) return null;
  const sgg = m[1], tail = m[2];
  // 법정동(읍·면 뒤 리는 리를 동으로): '아현동 699-1', '화도읍 묵현리 12', 도로명이면 괄호 안 '(아현동)'
  const jm = tail.match(/([가-힣]+[0-9]*[동리가])\s*,?\s+(?:[가-힣]+[동리가]\s+)?(산\s*)?(\d+)(?:-(\d+))?/);
  if (jm && !/[로길]$/.test(jm[1])) return { sido, sgg, dong: jm[1], san: !!jm[2], bon: Number(jm[3]), bu: Number(jm[4] ?? 0) };
  const pm = tail.match(/\(([가-힣]+[0-9]*[동리가])(?:[,\s][^)]*)?\)/) ?? tail.match(/(?:^|\s)([가-힣]+[0-9]*[동리가])(?:[,\s]|$)/);
  if (pm && !/[로길]$/.test(pm[1])) return { sido, sgg, dong: pm[1], san: false, bon: 0, bu: 0 };
  return null;
}

export function applyGeo(find: (pnu: string) => [number, number] | null) {
  // 시·군·구 이름 → 경계 파일(sido__slug). '수원시 장안구'는 시 파일 하나에 구가 다 들어 있다
  const fileOf = (a: ApplyAddr) => {
    const list = SIGUNGU[a.sido as SidoSlug] ?? [];
    const hit = list.find((g) => g.name === a.sgg || g.aliases?.includes(a.sgg)) ?? list.find((g) => g.name === a.sgg.split(' ')[0]);
    return hit ? `${a.sido}__${hit.slug}` : null;
  };
  const cache = new Map<string, EmdProp[]>();
  const props = (file: string) => {
    if (!cache.has(file)) { try { cache.set(file, (JSON.parse(readFileSync(`src/data/geo/emd/${file}.json`, 'utf8')).features as { properties: EmdProp }[]).map((f) => f.properties)); } catch { cache.set(file, []); } }
    return cache.get(file)!;
  };
  return {
    /** → [위도, 경도, 정확(1)/동 가운데(0), 동 이름] */
    find(raw: string): [number, number, 0 | 1, string] | null {
      const a = parseApplyAddr(raw);
      if (!a) return null;
      const f = fileOf(a);
      for (const file of f ? [f] : []) {
        const p = props(file).find((x) => x.k === a.dong || x.k.endsWith(` ${a.dong}`)); // 읍·면 아래 리는 '양지읍 양지리'처럼 적혀 있다
        if (!p) continue;
        if (a.bon) {
          const pnu = `${p.c}00${a.san ? '2' : '1'}${String(a.bon).padStart(4, '0')}${String(a.bu).padStart(4, '0')}`;
          const xy = find(pnu);
          if (xy) return [xy[0], xy[1], 1, a.dong];
        }
        if (p.l) return [p.l[0], p.l[1], 0, a.dong];
      }
      return null;
    },
  };
}

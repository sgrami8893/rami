// 디자인 규칙 자동 검사(2026-12-07 사용자 'ㅇㅇ', 자동화 8). 설계도 1-2 원칙 13 '값은 토큰으로만', 4장 디자인 규칙.
// 토큰(src/styles/global.css @theme의 --color-*·--text-*·--radius-*·--shadow-*)에 없는 색·글자 크기·모서리·그림자를 찾는다.
// 이미 있던 것은 기준 파일(scripts/design-baseline.json)에 세어 두고, PR이 '늘린' 것만 빨간불(조금씩 줄여 가는 방식).
// 꼭 써야 하는 값(지도 바탕 그림 등)은 그 줄 끝에 `design-ok` 주석을 달면 건너뛴다.

export type Tokens = { colors: Set<string>; colorNames: Map<string, string>; fontPx: Set<number>; radiusPx: Set<number> };
export type Found = { kind: 'color' | 'font' | 'radius' | 'shadow'; value: string; line: number };
export type Counts = Record<string, Record<string, number>>; // 파일 → 'kind:value' → 개수

/** 토큰은 아니지만 늘 괜찮은 것 */
export const ALLOW = {
  fontPx: [16], // iOS 입력칸 확대 막기(설계도 4장)
  radiusPx: [0, 99, 999, 9999], // 0·알약
};

const DEF = /--(?:color|text|radius|shadow)-[\w-]+\s*:[^;}]+;?/g;

const hex6 = (h: string): string => {
  let s = h.replace('#', '').toLowerCase();
  if (s.length === 3 || s.length === 4) s = [...s.slice(0, 3)].map((c) => c + c).join('');
  return '#' + s.slice(0, 6);
};

export function readTokens(css: string): Tokens {
  const t: Tokens = { colors: new Set(), colorNames: new Map(), fontPx: new Set(), radiusPx: new Set() };
  for (const m of css.matchAll(/(--color-[\w-]+)\s*:\s*(#[0-9a-fA-F]{3,8})\b/g)) { const h = hex6(m[2]); t.colors.add(h); if (!t.colorNames.has(h)) t.colorNames.set(h, m[1]); }
  for (const m of css.matchAll(/--text-[a-z0-9]+\s*:\s*calc\(\s*([\d.]+)px/g)) t.fontPx.add(Number(m[1]));
  for (const m of css.matchAll(/--radius-[\w-]+\s*:\s*([\d.]+)px/g)) t.radiusPx.add(Number(m[1]));
  return t;
}

const rgbHex = (r: number, g: number, b: number) => '#' + [r, g, b].map((x) => Math.round(x).toString(16).padStart(2, '0')).join('');

export function findValues(src: string, t: Tokens): Found[] {
  const out: Found[] = [];
  const lines = src.split('\n');
  let inBlock = false; // /* … */ 여러 줄 주석 안
  lines.forEach((raw, i) => {
    if (/design-ok/.test(raw)) return;
    // 주석은 건너뜀(PR 번호 '#254' 같은 것이 색으로 잡히지 않게)
    let line = raw;
    if (inBlock) { const e = line.indexOf('*/'); if (e < 0) return; line = line.slice(e + 2); inBlock = false; }
    line = line.replace(/\/\*.*?\*\//g, '').replace(/<!--.*?-->/g, '').replace(/(^|[\s;{}(,])\/\/.*$/, '$1');
    const open = line.indexOf('/*'); if (open >= 0) { line = line.slice(0, open); inBlock = true; }
    line = line.replace(DEF, '');
    const add = (kind: Found['kind'], value: string) => out.push({ kind, value, line: i + 1 });
    // 색: #hex (주소 조각 '#cand'·'#bld=' 같은 건 앞뒤 글자로 거름)
    for (const m of line.matchAll(/(?<![\w&/#-])#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w=-])/g)) {
      const h = hex6(m[0]);
      if (!t.colors.has(h) && h !== '#000000' && h !== '#ffffff') add('color', m[0].toLowerCase());
    }
    // 색: rgb()/rgba() 숫자 — 흰/검(투명도 있는 그림자·덮개)과 토큰 색은 통과
    for (const m of line.matchAll(/rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/g)) {
      const h = rgbHex(+m[1], +m[2], +m[3]);
      if (t.colors.has(h) || h === '#000000' || h === '#ffffff') continue;
      if (/box-shadow|--[\w-]*sh/.test(line) || /^\d{1,2}$/.test(m[1]) && +m[1] < 40 && +m[2] < 40 && +m[3] < 40) continue; // 그림자 안 어두운 색은 그림자 검사가 맡음
      add('color', h);
    }
    // 글자 크기
    const fonts = [...line.matchAll(/font-size\s*:\s*([\d.]+)px/g), ...line.matchAll(/\btext-\[([\d.]+)px\]/g)];
    for (const m of fonts) { const n = Number(m[1]); if (!t.fontPx.has(n) && !ALLOW.fontPx.includes(n)) add('font', `${m[1]}px`); }
    // 모서리
    const radii = [...line.matchAll(/border(?:-[a-z]+)*-radius\s*:\s*([^;}"'`]+)/g), ...line.matchAll(/\brounded(?:-[a-z]+)?-\[([^\]]+)\]/g)];
    for (const m of radii) for (const p of m[1].matchAll(/([\d.]+)px/g)) { const n = Number(p[1]); if (!t.radiusPx.has(n) && !ALLOW.radiusPx.includes(n)) add('radius', `${p[1]}px`); }
    // 그림자: var(--shadow-…)·none·테두리 고리(0 0 0 Npx)·안쪽 고리만 통과
    for (const m of line.matchAll(/box-shadow\s*:\s*([^;}"'`]+)/g)) {
      const v = m[1].trim();
      if (/^(none|inherit|initial|unset)$/.test(v)) continue;
      const layers = v.split(/,(?![^(]*\))/).map((s) => s.trim()).filter(Boolean);
      // 흐림(세 번째 길이)이 0이거나 없으면 그림자가 아니라 선·고리(설계도 4장: 테두리 고리는 그림자 아님)
      const isLine = (l: string) => { const n = l.replace(/^inset\s+/, '').match(/-?[\d.]+(px)?(?=\s|$)/g) ?? []; return n.length < 3 || parseFloat(n[2]) === 0; };
      const bad = layers.filter((l) => !/^var\(--(shadow|sh|kk|pp)[\w-]*/.test(l) && !isLine(l));
      if (bad.length) add('shadow', bad.join(', ').replace(/\s+/g, ' ').slice(0, 80));
    }
  });
  return out;
}

export function countOf(found: Found[]): Record<string, number> {
  const c: Record<string, number> = {};
  for (const f of found) c[`${f.kind}:${f.value}`] = (c[`${f.kind}:${f.value}`] ?? 0) + 1;
  return c;
}

export function compare(base: Counts, now: Counts): { added: { file: string; key: string; more: number }[]; fixed: { file: string; key: string }[] } {
  const added: { file: string; key: string; more: number }[] = [];
  const fixed: { file: string; key: string }[] = [];
  for (const [file, c] of Object.entries(now)) for (const [key, n] of Object.entries(c)) { const b = base[file]?.[key] ?? 0; if (n > b) added.push({ file, key, more: n - b }); }
  for (const [file, c] of Object.entries(base)) for (const [key, n] of Object.entries(c)) if ((now[file]?.[key] ?? 0) < n) fixed.push({ file, key });
  return { added, fixed };
}

export function nearestColor(hex: string, t: Tokens): { name: string; hex: string } | null {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(hex6(h).slice(i, i + 2), 16));
  const [r, g, b] = rgb(hex);
  let best: { name: string; hex: string; d: number } | null = null;
  for (const [h, name] of t.colorNames) { const [r2, g2, b2] = rgb(h); const d = (r - r2) ** 2 + (g - g2) ** 2 + (b - b2) ** 2; if (!best || d < best.d) best = { name, hex: h, d }; }
  return best && best.d < 40 ** 2 ? { name: best.name, hex: best.hex } : null;
}

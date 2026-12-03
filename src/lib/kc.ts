// 콕 그래프(2026-12-02 사용자 '글보다 그래프', '진짜 이쁘고 마우스 갖다대면 실제 값이 나오면 좋겠어').
// 모든 화면이 같은 모양: 이 동네(또는 지금 보는 것) = 유칼립투스, 나머지 = 옅은 유칼립투스, 비교(수도권 가운데) = 회색 세로 눈금.
// 서버(Astro set:html)와 브라우저(innerHTML) 모두 이 함수들로 같은 HTML을 만든다. 말풍선은 src/scripts/ui/kc-tip.ts 하나가 맡는다.
// 사실 숫자만: 좋다·나쁘다 색 없음. 글자는 늘 잉크색. 눈에 보이는 글자(이름·값)는 그대로 읽히고, 비교값은 sr-only 글자로도 넣는다.
// 이름·값 글자는 모두 esc()를 거친다(동 이름 등은 자료에서 온 글자).

export type KcTip = { t: string; v: string; r?: [('' | 'ref' | 't'), string, string?][] };
const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s: string | number) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);
const tipAttr = (t?: KcTip) => (t ? ` data-kc="${esc(JSON.stringify(t))}"` : '');
const pc = (v: number) => `${Math.max(0, Math.min(100, Math.round(v * 1000) / 10))}%`;

export type KcRow = { nm: string; sub?: string; v: number | null; txt: string; vs?: string; ref?: number | null; refTxt?: string; me?: boolean; href?: string; attr?: string; tip?: KcTip; after?: string };
/** 가로 막대(+ 비교 눈금). 막대는 폭의 74%까지(오른쪽에 값 글자 자리). refL은 첫 줄 눈금 위에 한 번만 */
export function kcBars(rows: KcRow[], opt: { max?: number; refL?: string; label?: string; lw?: number } = {}) {
  const vals = rows.flatMap((r) => [r.v ?? 0, r.ref ?? 0]);
  const mx = opt.max ?? (Math.max(...vals, 1) * 1.02);
  // 비교 눈금이 있으면 막대를 조금 짧게(64%) — 눈금 뒤로 민 값 글자가 오른쪽에 들어갈 자리(2026-12-03 '44만' 위로 눈금이 지나가던 것)
  const cap = rows.some((r) => r.ref != null) ? 64 : 74;
  let first = true;
  const body = rows.map((r) => {
    const tag = r.href ? 'a' : 'div';
    const w = r.v == null ? 0 : Math.max(1.5, (r.v / mx) * cap);
    let ref = '', push = '';
    if (r.ref != null) {
      const rl = (r.ref / mx) * cap;
      ref = `<i class="ref" style="left:${rl.toFixed(1)}%"${first && opt.refL ? ` data-l="${esc(opt.refL)}"` : ''} aria-hidden="true"></i>`; first = false;
      // 눈금이 막대 끝보다 오른쪽이면 값 글자를 눈금 뒤로 민다(글자 위로 눈금이 지나가지 않게)
      if (rl > w - 0.5) push = ` style="margin-left:calc(${(rl - w).toFixed(1)}% + 8px)"`;
    }
    return `<${tag} class="kc-row${r.me ? ' me' : ''}"${r.href ? ` href="${esc(r.href)}"` : ' tabindex="0"'}${r.attr ? ` ${r.attr}` : ''}${tipAttr(r.tip)}><span class="nm">${esc(r.nm)}${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</span><span class="kc-bar"><i class="f" style="width:${w.toFixed(1)}%"></i><span class="v"${push}>${esc(r.txt)}${r.vs ? `<small>${esc(r.vs)}</small>` : ''}</span>${ref}${r.refTxt ? `<span class="sr-only">, ${esc(r.refTxt)}</span>` : ''}</span>${r.after ? `<span class="after">${esc(r.after)}</span>` : ''}</${tag}>`;
  }).join('');
  return `<div class="kc-rows"${opt.lw ? ` style="--kc-lw:${opt.lw}px"` : ''}${opt.label ? ` role="group" aria-label="${esc(opt.label)}"` : ''}>${body}</div>`;
}

export type KcRange = { nm: string; sub?: string; q: number[] | null; med: number; n: number; txt: string; tip?: KcTip };
/** 범위 막대: 점 = 가운데값, 진한 띠 = 거래 절반(25~75%), 옅은 선 = 80%(10~90%). q = [최저, 10%, 25%, 가운데, 75%, 90%, 최고] */
export function kcRanges(rows: KcRange[], ticks: { v: number; l: string }[], lo: number, hi: number, lw = 92) {
  const P = (v: number) => pc((v - lo) / (hi - lo || 1));
  const grid = ticks.map((t) => `<i class="kc-gl" style="left:${P(t.v)}"></i>`).join('');
  const body = rows.map((r) => {
    const q = r.q;
    const marks = q ? `<i class="wh" style="left:${P(q[1])};width:calc(${P(q[5])} - ${P(q[1])})"></i><i class="bx" style="left:${P(q[2])};width:calc(${P(q[4])} - ${P(q[2])})"></i>` : '';
    return `<div class="kc-row" tabindex="0"${tipAttr(r.tip)}><span class="nm">${esc(r.nm)}${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</span><span class="tr">${grid}${marks}<i class="md" style="left:${P(r.med)}"></i></span><span class="val">${esc(r.txt)}<small>${esc(r.n.toLocaleString('ko-KR'))}건</small></span></div>`;
  }).join('');
  const ax = ticks.map((t) => `<span style="left:${P(t.v)}">${esc(t.l)}</span>`).join('');
  return `<div class="kc-rg" style="--kc-lw:${lw}px">${body}<div class="kc-ax" aria-hidden="true"><span class="in">${ax}</span></div></div>`;
}

export type KcPart = { l: string; n: number; c: 0 | 1 | 2 | 3 | 4; tip?: KcTip; key?: boolean };
/** 한 덩어리를 나눈 막대 + 아래 이름표(이름 · N건). 14% 넘는 칸엔 % 글자 */
export function kcSeg(parts: KcPart[], opt: { label: string; unit?: string; thin?: boolean; named?: boolean }) {
  const total = parts.reduce((s, p) => s + p.n, 0) || 1, unit = opt.unit ?? '건';
  const share = (n: number) => Math.round((n / total) * 100);
  const segs = parts.filter((p) => p.n > 0).map((p) => `<i class="p${p.c}" style="flex:${p.n}" tabindex="0"${tipAttr(p.tip ?? { t: p.l, v: `${p.n.toLocaleString('ko-KR')}${unit} · ${share(p.n)}%` })}>${!opt.thin && share(p.n) >= 14 ? `${opt.named ? `${esc(p.l)} ` : ''}${share(p.n)}%` : ''}</i>`).join('');
  // named: 이름을 칸 안에 적고 아래 이름표를 뺀다(2026-12-03 '너무 길어지면 줄일 방안'). 좁은 칸(14% 미만)은 말풍선·aria로
  const key = parts.filter((p) => p.key !== false).map((p) => `<span><i class="p${p.c}"></i>${esc(p.l)} <b>${p.n.toLocaleString('ko-KR')}${esc(unit)}</b></span>`).join('');
  if (opt.named) return `<div class="kc-seg${opt.thin ? ' thin' : ''}" role="img" aria-label="${esc(`${opt.label}: ${parts.map((p) => `${p.l} ${share(p.n)}%`).join(', ')}`)}">${segs}</div>`;
  return `<div class="kc-seg${opt.thin ? ' thin' : ''}" role="img" aria-label="${esc(`${opt.label}: ${parts.map((p) => `${p.l} ${p.n.toLocaleString('ko-KR')}${unit}`).join(', ')}`)}">${segs}</div><div class="kc-segkey" aria-hidden="true">${key}</div>`;
}

/** 눈금자: 값 하나 + 수도권 가운데 눈금. 큰 글자(txt) 옆에 작은 설명(sub) */
export function kcMeter(o: { label: string; v: number; max: number; txt: string; sub?: string; ref?: number | null; refL?: string; ends: [string, string]; tip?: KcTip }) {
  const ref = o.ref != null ? `<i class="ref" style="left:${pc(o.ref / o.max)}" data-l="${esc(o.refL ?? '')}"></i>` : '';
  return `<div class="kc-meter" tabindex="0"${tipAttr(o.tip)}><p class="lb">${esc(o.label)}</p><p class="top"><b>${esc(o.txt)}</b>${o.sub ? `<span>${esc(o.sub)}</span>` : ''}${o.ref != null && o.refL ? `<span class="sr-only">, ${esc(o.refL)}</span>` : ''}</p><span class="tk" aria-hidden="true"><i class="f" style="width:${pc(o.v / o.max)}"></i>${ref}</span><span class="ends" aria-hidden="true"><span>${esc(o.ends[0])}</span><span>${esc(o.ends[1])}</span></span></div>`;
}

/** 축 눈금 고르기(1·2·2.5·5 단위) */
export function niceTicks(lo: number, hi: number, n = 4) {
  const raw = (hi - lo) / n, m = 10 ** Math.floor(Math.log10(raw || 1));
  const st = [1, 2, 2.5, 5, 10].map((k) => k * m).find((s) => s >= raw)!;
  const a = Math.floor(lo / st) * st, b = Math.ceil(hi / st) * st;
  const out: number[] = []; for (let v = a; v <= b + st / 2; v += st) out.push(v);
  return { lo: a, hi: b, ticks: out };
}

export type KcSpan = { nm: string; sub?: string; lo: number; hi: number; dot: number | null; txt: string; small: string; me?: boolean; tip?: KcTip };
/** 범위 막대(정해진 범위 하나 + 내 칸 점). 금리표처럼 '최저~최고' 사이에서 내 값이 어디인지 */
export function kcSpans(rows: KcSpan[], ticks: { v: number; l: string }[], lo: number, hi: number, lw = 110, label = '') {
  const P = (v: number) => pc((v - lo) / (hi - lo || 1));
  const grid = ticks.map((t) => `<i class="kc-gl" style="left:${P(t.v)}"></i>`).join('');
  const body = rows.map((r) => `<div class="kc-row${r.me ? ' me' : ''}" tabindex="0"${tipAttr(r.tip)}><span class="nm">${esc(r.nm)}${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</span><span class="tr">${grid}<i class="bx" style="left:${P(r.lo)};width:calc(${P(r.hi)} - ${P(r.lo)})"></i>${r.dot != null ? `<i class="md" style="left:${P(r.dot)}"></i>` : ''}</span><span class="val">${esc(r.txt)}<small>${esc(r.small)}</small></span></div>`).join('');
  const ax = ticks.map((t) => `<span style="left:${P(t.v)}">${esc(t.l)}</span>`).join('');
  return `<div class="kc-rg" style="--kc-lw:${lw}px"${label ? ` role="group" aria-label="${esc(label)}"` : ''}>${body}<div class="kc-ax" aria-hidden="true"><span class="in">${ax}</span></div></div>`;
}

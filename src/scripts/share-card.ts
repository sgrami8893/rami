// 보내는 카드 그림(2026-12-07 사용자 '좋아 12'): ① 내 집값 어디쯤 카드 ② 동네 카드. 캔버스로 이 기기에서만 그린다(서버로 아무것도 안 보냄).
// 미리 보기 창에서 보내기(휴대폰 공유 창)·이미지 저장·이미지 복사·주소 복사. 판정 말 없이 숫자만. 파란색 없음, 유칼립투스.
import { toast } from './ui/toast.ts';
import { announce } from './copy.ts';

export type RankCard = {
  kind: 'rank'; dong: string; place: string; /** '빌라 6~12평 월세' */ what: string; n: number; at: number; below: number; same: number; above: number;
  bins: number[]; me: number; lo: string; mid: string; hi: string; /** 카드에 넣을 내 값 글자(안 넣으면 없음) */ mine?: string; basis: string; url: string;
};
export type DongCard = {
  kind: 'dong'; dong: string; place: string; hero: { k: string; v: string; s: string } | null; rows: { k: string; v: string; s?: string }[]; basis: string; url: string;
};
export type Card = RankCard | DongCard;
type Variant = 'a' | 'b';

const W = 1080, H = 1350;
const C = { brand: '#3B7366', deep: '#1F3D36', press: '#2E5C51', weak: '#F3F7F6', soft: '#B7CEC8', pin: '#E8F0ED', line: '#CFDCD8', ink: '#191F28', ink2: '#4E5968', ink3: '#5F6B78', card: '#FFFFFF' };
const FONT = '"Pretendard Variable", "Pretendard Fallback", system-ui, sans-serif';
const HOST = 'dongnekokkok.kr';

type Ctx = CanvasRenderingContext2D;
const font = (c: Ctx, w: number, px: number) => { c.font = `${w} ${px}px ${FONT}`; };
/** 너비에 맞게 글자 크기를 줄여 쓴다. 쓴 크기를 돌려준다 */
function fit(c: Ctx, s: string, x: number, y: number, max: number, w: number, px: number, color: string, align: CanvasTextAlign = 'left') {
  let p = px;
  for (font(c, w, p); c.measureText(s).width > max && p > 20; p -= 2) font(c, w, p - 2);
  c.fillStyle = color; c.textAlign = align; c.textBaseline = 'alphabetic'; c.fillText(s, x, y);
  return p;
}
function box(c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string) { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill(); }
/** 알약 이름표. 너비를 돌려준다 */
function pill(c: Ctx, s: string, x: number, y: number, px: number, bg: string, fg: string, align: 'left' | 'center' = 'left') {
  font(c, 700, px);
  const w = c.measureText(s).width + px * 1.3, h = px * 1.9, x0 = align === 'center' ? x - w / 2 : x;
  box(c, x0, y, w, h, h / 2, bg);
  c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, x0 + w / 2, y + h / 2 + px * 0.04);
  return w;
}
/** 로고 줄: 잎 점 + 동네콕콕 */
function brand(c: Ctx, x: number, y: number, color: string, dot: string) {
  c.beginPath(); c.arc(x + 13, y - 13, 13, 0, Math.PI * 2); c.fillStyle = dot; c.fill();
  font(c, 800, 36); c.fillStyle = color; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText('동네콕콕', x + 38, y);
}
/** 긴 글을 너비에 맞춰 줄 나눔(띄어쓰기 기준) */
function wrap(c: Ctx, s: string, max: number) {
  const out: string[] = []; let cur = '';
  for (const w of s.split(' ')) { const t = cur ? `${cur} ${w}` : w; if (c.measureText(t).width > max && cur) { out.push(cur); cur = w; } else cur = t; }
  if (cur) out.push(cur);
  return out;
}
function foot(c: Ctx, card: Card, color: string, sub: string, y = H - 150) {
  font(c, 500, 24); c.fillStyle = sub; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  wrap(c, card.basis, W - 160).slice(0, 2).forEach((l, i) => c.fillText(l, 80, y + i * 34));
  brand(c, 80, H - 62, color, C.brand);
  font(c, 700, 30); c.fillStyle = color; c.textAlign = 'right'; c.fillText(HOST, W - 80, H - 62);
}
/** 동네 지붕 줄 그림(카드 B 머리): 잎 핀 하나와 낮은 집들 */
function roofs(c: Ctx, y: number, color: string) {
  c.save(); c.strokeStyle = color; c.lineWidth = 6; c.lineJoin = 'round'; c.lineCap = 'round';
  const hs = [34, 54, 42, 68, 46, 58, 38, 50, 64, 44];
  let x = 60;
  c.beginPath(); c.moveTo(0, y);
  hs.forEach((h, i) => { const w = 86 + (i % 3) * 14; c.lineTo(x, y); c.lineTo(x, y - h + 18); c.lineTo(x + w / 2, y - h); c.lineTo(x + w, y - h + 18); c.lineTo(x + w, y); x += w + 12; });
  c.lineTo(W, y); c.stroke(); c.restore();
}

function bars(c: Ctx, card: RankCard, x: number, y: number, w: number, h: number, base: string, me: string, label: string, sub: string) {
  const n = card.bins.length, gap = 10, bw = (w - gap * (n - 1)) / n, top = Math.max(...card.bins, 1);
  card.bins.forEach((v, i) => {
    const bh = Math.max(8, (v / top) * h), bx = x + i * (bw + gap);
    box(c, bx, y + h - bh, bw, bh, Math.min(12, bw / 2), i === card.me ? me : base);
  });
  // 이름표는 막대를 다 그린 뒤에(옆 막대에 가리지 않게)
  { const v = card.bins[card.me] ?? 0, bh = Math.max(8, (v / top) * h), bx = x + card.me * (bw + gap);
    pill(c, '내 집', Math.min(x + w - 70, Math.max(x + 70, bx + bw / 2)), y + h - bh - 66, 28, me, '#FFFFFF', 'center'); }
  font(c, 600, 26); c.fillStyle = sub; c.textBaseline = 'alphabetic';
  c.textAlign = 'left'; c.fillText(card.lo, x, y + h + 44);
  c.textAlign = 'center'; c.fillText(`가운데 ${card.mid}`, x + w / 2, y + h + 44);
  c.textAlign = 'right'; c.fillText(card.hi, x + w, y + h + 44);
  void label;
}

function drawRank(c: Ctx, card: RankCard, v: Variant) {
  const counts = `낮은 계약 ${card.below.toLocaleString('ko-KR')}건${card.same ? ` · 같은 값 ${card.same.toLocaleString('ko-KR')}건` : ''} · 높은 계약 ${card.above.toLocaleString('ko-KR')}건`;
  const line = `계약 ${card.n.toLocaleString('ko-KR')}건을 낮은 값부터 줄 세우면`;
  const hero = `${card.at.toLocaleString('ko-KR')}번째`;
  if (v === 'a') {
    c.fillStyle = C.weak; c.fillRect(0, 0, W, H);
    box(c, 40, 40, W - 80, H - 80, 56, C.card);
    pill(c, '내 집값, 이 동에서 어디쯤?', 80, 96, 30, C.pin, C.press);
    fit(c, card.dong, 80, 290, W - 160, 800, 104, C.ink);
    fit(c, `${card.place} · ${card.what}`, 80, 350, W - 160, 600, 36, C.ink2);
    fit(c, line, 80, 470, W - 160, 600, 36, C.ink2);
    fit(c, hero, 80, 610, W - 160, 800, 136, C.brand);
    fit(c, counts, 80, 672, W - 160, 600, 30, C.ink2);
    bars(c, card, 80, 800, W - 160, 250, C.line, C.brand, '', C.ink3);
    if (card.mine) fit(c, card.mine, 80, 1150, W - 160, 700, 32, C.ink);
    foot(c, card, C.ink, C.ink3, card.mine ? H - 150 : H - 170);
  } else {
    c.fillStyle = C.card; c.fillRect(0, 0, W, H);
    c.fillStyle = C.brand; c.fillRect(0, 0, W, 690);
    roofs(c, 690, 'rgba(255,255,255,.16)');
    pill(c, '내 집값, 이 동에서 어디쯤?', 80, 80, 30, 'rgba(255,255,255,.16)', '#FFFFFF');
    fit(c, card.dong, 80, 270, W - 160, 800, 100, '#FFFFFF');
    fit(c, `${card.place} · ${card.what}`, 80, 328, W - 160, 600, 34, 'rgba(255,255,255,.86)');
    fit(c, line, 80, 420, W - 160, 600, 34, 'rgba(255,255,255,.86)');
    fit(c, hero, 80, 548, W - 160, 800, 124, '#FFFFFF');
    fit(c, counts, 80, 604, W - 160, 600, 30, 'rgba(255,255,255,.86)');
    bars(c, card, 80, 800, W - 160, 230, C.pin, C.brand, '', C.ink3);
    if (card.mine) fit(c, card.mine, 80, 1136, W - 160, 700, 32, C.ink);
    foot(c, card, C.ink, C.ink3, card.mine ? H - 150 : H - 170);
  }
}

function drawDong(c: Ctx, card: DongCard, v: Variant) {
  const rows = card.rows.slice(0, v === 'a' ? 5 : 4);
  if (v === 'a') {
    c.fillStyle = C.weak; c.fillRect(0, 0, W, H);
    box(c, 40, 40, W - 80, H - 80, 56, C.card);
    pill(c, card.place, 80, 96, 30, C.pin, C.press);
    fit(c, card.dong, 80, 286, W - 160, 800, 116, C.ink);
    let y = 336;
    if (card.hero) {
      box(c, 80, y, W - 160, 246, 40, C.weak);
      pill(c, card.hero.k, 116, y + 30, 28, C.brand, '#FFFFFF');
      fit(c, card.hero.v, 116, y + 174, W - 232, 800, 100, C.brand);
      fit(c, card.hero.s, 116, y + 220, W - 232, 600, 28, C.ink2);
      y += 270;
    }
    const rh = Math.min(108, (H - 236 - y) / Math.max(rows.length, 1));
    rows.forEach((r, i) => {
      const ry = y + i * rh;
      if (i) { c.fillStyle = '#EEF0F3'; c.fillRect(80, ry, W - 160, 2); }
      const pw = pill(c, r.k, 80, ry + rh / 2 - 27, 28, C.pin, C.press);
      fit(c, r.v, W - 80, ry + rh / 2 + (r.s ? 0 : 16), W - 220 - pw, 800, 44, C.ink, 'right');
      if (r.s) fit(c, r.s, W - 80, ry + rh / 2 + 32, W - 220 - pw, 500, 23, C.ink3, 'right');
    });
    foot(c, card, C.ink, C.ink3, H - 170);
  } else {
    c.fillStyle = C.card; c.fillRect(0, 0, W, H);
    c.fillStyle = C.brand; c.fillRect(0, 0, W, 640);
    roofs(c, 640, 'rgba(255,255,255,.16)');
    pill(c, card.place, 80, 80, 30, 'rgba(255,255,255,.16)', '#FFFFFF');
    fit(c, card.dong, 80, 280, W - 160, 800, 124, '#FFFFFF');
    if (card.hero) {
      fit(c, card.hero.k, 80, 370, W - 160, 600, 34, 'rgba(255,255,255,.86)');
      fit(c, card.hero.v, 80, 492, W - 160, 800, 116, '#FFFFFF');
      fit(c, card.hero.s, 80, 542, W - 160, 600, 28, 'rgba(255,255,255,.86)');
    }
    // 네 칸(2×2)
    const gx = 24, tw = (W - 160 - gx) / 2, th = 190, y0 = 690;
    rows.forEach((r, i) => {
      const x = 80 + (i % 2) * (tw + gx), y = y0 + Math.floor(i / 2) * (th + gx);
      box(c, x, y, tw, th, 32, C.weak);
      fit(c, r.k, x + 30, y + 54, tw - 60, 700, 28, C.press);
      fit(c, r.v, x + 30, y + 118, tw - 60, 800, 50, C.ink);
      if (r.s) fit(c, r.s, x + 30, y + 160, tw - 60, 500, 23, C.ink3);
    });
    foot(c, card, C.ink, C.ink3, H - 170);
  }
}

/** 카드 그림을 캔버스에. 글꼴(Pretendard 조각)이 올 때까지 기다린다 */
export async function drawCard(card: Card, variant: Variant = 'a'): Promise<HTMLCanvasElement> {
  const all = JSON.stringify(card) + '동네콕콕내집값이동에서어디쯤계약건을낮은값부터줄세우면번째같은높은가운데';
  try { await Promise.all([500, 600, 700, 800].map((w) => document.fonts.load(`${w} 40px "Pretendard Variable"`, all))); } catch { /* 기본 글꼴로 */ }
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!;
  if (card.kind === 'rank') drawRank(c, card, variant); else drawDong(c, card, variant);
  return cv;
}

const variantOf = (): Variant => (new URLSearchParams(location.search).get('card') === 'b' ? 'b' : 'a');
const alt = (card: Card) => card.kind === 'rank'
  ? `${card.dong} ${card.what} 계약 ${card.n}건을 낮은 값부터 줄 세우면 ${card.at}번째. 낮은 계약 ${card.below}건, 같은 값 ${card.same}건, 높은 계약 ${card.above}건.`
  : `${card.place} ${card.dong}. ${card.hero ? `${card.hero.k} ${card.hero.v}, ${card.hero.s}. ` : ''}${card.rows.map((r) => `${r.k} ${r.v}${r.s ? ` ${r.s}` : ''}`).join(', ')}.`;

let dlg: HTMLDialogElement | null = null;
/** 미리 보기 창을 연다. opts.toggle: 카드에 내 값 넣기 체크(어디쯤 카드) */
export async function openCard(make: (withMine: boolean) => Card, from?: HTMLElement, opts: { toggle?: string } = {}) {
  dlg?.remove();
  const d = document.createElement('dialog'); dlg = d;
  d.className = 'sc-dlg'; d.setAttribute('aria-labelledby', 'sc-h');
  d.innerHTML = `<div class="sc-in"><div class="sc-top"><h2 id="sc-h">카드로 보내기</h2><button type="button" class="sc-x" data-x aria-label="닫기"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
<div class="sc-pv" data-pv></div>
${opts.toggle ? `<label class="sc-tg"><input type="checkbox" data-sc-mine /><span>${opts.toggle}</span></label>` : ''}
<div class="sc-act"><button type="button" class="sc-b main" data-share hidden>보내기</button><button type="button" class="sc-b main" data-save>이미지 저장</button><button type="button" class="sc-b" data-img hidden>이미지 복사</button><button type="button" class="sc-b" data-link>주소 복사</button></div>
<p class="sc-note">그림은 이 기기에서만 만들어요. 넣은 값은 어디로도 보내지 않아요.</p></div>`;
  document.body.append(d);
  const pv = d.querySelector<HTMLElement>('[data-pv]')!, mine = d.querySelector<HTMLInputElement>("[data-sc-mine]");
  let card = make(false), blob: Blob | null = null;
  const fileOf = () => new File([blob!], `동네콕콕-${card.dong}.png`, { type: 'image/png' });
  const text = () => (card.kind === 'rank' ? `${card.dong} ${card.what}, 내 집은 어디쯤? 동네콕콕` : `${card.dong} 한 장 카드 · 동네콕콕`);
  const bShare = d.querySelector<HTMLButtonElement>('[data-share]')!, bSave = d.querySelector<HTMLButtonElement>('[data-save]')!, bImg = d.querySelector<HTMLButtonElement>('[data-img]')!;
  const paint = async () => {
    card = make(!!mine?.checked);
    const cv = await drawCard(card, variantOf());
    blob = await new Promise<Blob | null>((r) => cv.toBlob(r, 'image/png'));
    cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', alt(card));
    pv.replaceChildren(cv);
    if (!blob) return;
    let can = false;
    try { can = !!navigator.canShare?.({ files: [fileOf()] }); } catch { can = false; }
    bShare.hidden = !can; bSave.classList.toggle('main', !can);
    bImg.hidden = can || !(navigator.clipboard && 'write' in navigator.clipboard && typeof ClipboardItem !== 'undefined');
  };
  mine?.addEventListener('change', () => void paint());
  const close = () => { d.close(); };
  d.addEventListener('close', () => { d.remove(); if (dlg === d) dlg = null; document.removeEventListener('dnkk:swap', close); from?.focus(); });
  d.addEventListener('click', (e) => { if (e.target === d) close(); });
  d.querySelector('[data-x]')!.addEventListener('click', close);
  document.addEventListener('dnkk:swap', close);
  bShare.addEventListener('click', async () => {
    if (!blob) return;
    try { await navigator.share({ files: [fileOf()], title: text(), text: `${text()}\n${card.url}` }); } catch (e) { if ((e as Error).name !== 'AbortError') toast('보내기 창을 열지 못했어요. 이미지를 저장해서 보내 주세요.'); }
  });
  bSave.addEventListener('click', () => {
    if (!blob) return;
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = `동네콕콕-${card.dong}.png`; d.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    announce('카드 이미지를 저장했어요.');
  });
  bImg.addEventListener('click', async () => {
    if (!blob) return;
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); toast('이미지를 복사했어요. 채팅 창에 붙여 넣어 보내세요.'); }
    catch { toast('이 브라우저가 이미지 복사를 막았어요. 이미지 저장을 눌러 주세요.'); }
  });
  d.querySelector('[data-link]')!.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(card.url); toast('주소를 복사했어요.'); }
    catch { toast('이 브라우저가 복사를 막았어요. 주소창의 주소를 직접 복사해 주세요.'); }
  });
  d.showModal();
  await paint();
}

/** 동 화면 이름 옆 '카드' 버튼(동네 카드) */
export function dongCardBtn(root: ParentNode) {
  const b = root.querySelector<HTMLButtonElement>('[data-dong-card]');
  if (!b || b.dataset.bound) return; b.dataset.bound = '1';
  b.addEventListener('click', () => {
    const v = JSON.parse(b.dataset.dongCard || 'null') as Omit<DongCard, 'kind' | 'url'> | null;
    if (!v) return;
    void openCard(() => ({ kind: 'dong', ...v, url: `${location.origin}${location.pathname}` }), b);
  });
}

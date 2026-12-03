// 담은 집 비교(2026-12-02 B안 다듬기 '표 대신 카드 + 한 줄씩'). PC·폰 모두 화면 전체를 덮는 판 하나.
// - 위: 2곳 이상이면 '가장 넓은 집 · 가장 새 집 · 가장 최근 계약' 한 줄 카드(사실만, 좋다·나쁘다 없음)
// - 가운데: 집 카드(이름 · 동 · 지은 해 · 'N평쯤 · 값 범위'), 이력 보기·빼기
// - 아래: 보러 가기 전에 이것만(공식 사이트)
// 값은 지금 고른 전세/월세와 가격 필터(있으면) 기준으로 자료에서 다시 계산한다. 주소 끝 #homes로 열어 '뒤로'가 닫기.
import { readHomes, removeHome, tipsBlock, type HomeCand } from './home-cand.ts';
import type { Seen } from './home-seen.ts';
import { visitSummary } from './visit-check.ts';
import { loadBld, fitInfo, builtYear, easy, ymKo, type Bld, type BldFile } from './rent-bld.ts';
import { rentMode, T_NAME } from './v2-rent-mode.ts';
import { priceRange } from './rent-filter.ts';
import { py } from '../lib/pyeong.ts';
import { announce } from './copy.ts';
import { netFail } from './ui/toast.ts';
import { placeOf, commuteFn, commuteText, outLinks } from './home-near.ts';

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const HOUSE = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h16"/><path d="M6 20v-9l6-5 6 5v9"/><path d="M10 20v-4h4v4"/></svg>';
type One = { c: HomeCand; b: Bld | null; f: BldFile | null };

let open: HTMLElement | null = null;
export async function openCompare(from?: HTMLElement) {
  if (open) return;
  const wrap = h('div', 'home-cmp-wrap');
  wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-labelledby', 'home-cmp-h');
  const inner = h('div', 'home-cmp-in');
  const top = h('div', 'home-cmp-top');
  const back = h('button', 'home-cmp-back'); back.type = 'button';
  back.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg><span>돌아가기</span>';
  const title = h('h2', 'home-cmp-h'); title.id = 'home-cmp-h'; title.tabIndex = -1;
  top.append(back, title);
  const body = h('div', 'home-cmp-body');
  body.append(h('p', 'v-cap', '담은 집을 불러오는 중이에요'));
  inner.append(top, body); wrap.append(inner);
  document.body.append(wrap);
  document.documentElement.classList.add('home-cmp-on');
  open = wrap;
  let pushed = false;
  if (location.hash !== '#homes') { history.pushState(history.state, '', `${location.pathname}${location.search}#homes`); pushed = true; }
  const close = () => {
    if (!open) return;
    open.remove(); open = null;
    document.documentElement.classList.remove('home-cmp-on');
    removeEventListener('popstate', onPop); document.removeEventListener('keydown', onKey); document.removeEventListener('dnkk:swap', onSwap);
    from?.focus();
  };
  const onPop = () => { if (location.hash !== '#homes') { pushed = false; close(); } };
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') shut(); };
  const onSwap = () => close();
  const shut = () => { if (pushed) { pushed = false; history.back(); } else close(); };
  addEventListener('popstate', onPop); document.addEventListener('keydown', onKey); document.addEventListener('dnkk:swap', onSwap);
  back.addEventListener('click', shut);
  title.textContent = '담은 집';
  title.focus();

  const draw = async () => {
    const cands = readHomes();
    title.textContent = cands.length ? `담은 집 ${cands.length}곳` : '담은 집';
    if (!cands.length) {
      const e = h('div', 'home-empty');
      e.append(h('p', 'font-bold text-ink', '담은 집이 없어요'), h('p', '', '집 목록이나 건물 이력에서 ☆를 누르면 여기 모여요.'));
      body.replaceChildren(e, tipsBlock());
      return;
    }
    const ones: One[] = await Promise.all(cands.map(async (c) => { const f = await loadBld(c.src || '/geo/rent-b/', c.file).catch(() => null); return { c, f, b: f?.list.find((x) => x.id === c.id) ?? null }; }));
    if (!open) return;
    if (ones.every((o) => !o.f)) netFail();
    const k = rentMode().k, kn = k === 'j' ? '전세' : '월세';
    // 출퇴근(동네 찾기 ?to=가 있을 때, 이 브라우저 안에서만)·걸어서 역(건물 이력 12번째 칸)
    const place = await placeOf(), fn = place ? await commuteFn(place) : null;
    if (!open) return;
    const info = ones.map((o) => { const c: [number, number] | null = o.b && o.b.lat != null && o.b.lng != null ? [o.b.lat, o.b.lng] : null; const m = c && fn ? fn(c) : null; return { ...o, x: o.b && o.f ? fitInfo(o.b, k, o.f.span) : null, yr: o.b ? builtYear(o.b) : null, com: m, comT: c && place ? commuteText(place, c, m) : null, st: o.b?.near?.[0] || null }; });
    const pr = priceRange(k);
    const sub = h('p', 'home-cmp-sub', `${kn}${pr ? ' · 지금 고른 값 안에서' : ''} 실제 계약 기준이에요.`);
    const parts: HTMLElement[] = [sub];
    // 한 줄 카드(2곳 이상, 값이 갈릴 때만)
    const ok = info.filter((i) => i.x);
    if (ok.length >= 2) {
      const hl = h('div', 'home-hl');
      const add = (l: string, v: string) => { const d = h('div'); d.append(h('span', '', l), h('b', '', v)); hl.append(d); };
      const wide = [...ok].sort((a, b) => b.x!.area - a.x!.area);
      if (wide[0].x!.area !== wide[wide.length - 1].x!.area) add('가장 넓은 집', `${wide[0].c.name || '이름 없는 건물'} · ${py(wide[0].x!.area)}평쯤`);
      const yrs = ok.filter((i) => i.yr).sort((a, b) => b.yr! - a.yr!);
      if (yrs.length >= 2 && yrs[0].yr !== yrs[yrs.length - 1].yr) add('가장 새 집', `${yrs[0].c.name || '이름 없는 건물'} · ${yrs[0].yr}년`);
      const cm = ok.filter((i) => i.com != null).sort((a, b) => a.com! - b.com!);
      if (place && cm.length >= 2 && cm[0].com !== cm[cm.length - 1].com) add('출퇴근 가장 짧은 집', `${cm[0].c.name || '이름 없는 건물'} · ${place.n}까지 ${cm[0].comT}`);
      const sn = ok.filter((i) => i.st).sort((a, b) => a.st! - b.st!);
      if (sn.length >= 2 && sn[0].st !== sn[sn.length - 1].st) add('역에서 가장 가까운 집', `${sn[0].c.name || '이름 없는 건물'} · 걸어서 ${sn[0].st}분`);
      const rc = [...ok].sort((a, b) => b.x!.last.m - a.x!.last.m)[0];
      add('가장 최근 계약', `${rc.c.name || '이름 없는 건물'} · ${ymKo(rc.f!.from, rc.x!.last.m)} ${k === 'j' ? easy(rc.x!.last.dep) : `${easy(rc.x!.last.dep)}/${rc.x!.last.mon}만`}`);
      parts.push(hl);
    }
    const cards = h('ul', 'home-cards');
    for (const i of info) {
      const li = h('li', 'home-card');
      const th = h('span', 'home-th'); th.innerHTML = HOUSE;
      const a = h('a', 'home-card-n', i.c.name || '이름 없는 건물'); a.href = `${i.c.path}#bld=${encodeURIComponent(i.c.id)}`;
      const meta = h('p', 'home-card-m', `${i.c.dong}${i.yr ? ` · ${i.yr}년 지음` : ''}${i.b ? ` · ${T_NAME[(['v', 'o', 'a'] as const)[i.b.t] ?? 'v']}` : ''}`);
      const val = h('p', 'home-card-v', i.x ? `${py(i.x.area)}평쯤 · ${i.x.text}` : i.b ? `이 값의 ${kn} 계약은 없어요` : '자료에서 찾지 못했어요');
      const x = h('button', 'home-card-x', '빼기'); x.type = 'button'; x.setAttribute('aria-label', `${i.c.name || '이름 없는 건물'} 빼기`);
      x.addEventListener('click', () => { removeHome(i.c.id); announce(`${i.c.name || '건물'}을(를) 뺐어요.`); void draw().then(() => title.focus()); });
      const sn = (i.c as HomeCand & { seen?: Seen }).seen;
      const seenP = sn ? h('p', 'home-card-s', `본 값 ${sn.k === 'j' ? `전세 ${easy(sn.dep)}` : `${easy(sn.dep)} / 월 ${sn.mon}만`}`) : null;
      const nr = [i.comT && place ? `${place.n}까지 ${i.comT}` : '', i.st ? `역 ${i.st}분` : '', i.b?.near?.[3] ? `빨래방 ${i.b.near[3]}분` : ''].filter(Boolean).join(' · ');
      const nearP = nr ? h('p', 'home-card-s', nr) : null;
      const go = i.b ? outLinks(i.b) : [];
      const goP = go.length ? h('p', 'home-card-go') : null;
      go.forEach((l) => { const g = h('a', '', `${l.n} ↗`); g.href = l.href; g.target = '_blank'; g.rel = 'noopener'; g.setAttribute('aria-label', `${i.c.name || '이 집'} 근처 ${l.n}에서 보기(새 창)`); goP!.append(g); });
      // 집 볼 때 체크리스트(2026-12-03): 본 개수 + '걸려요' 누른 항목 이름만(판정 없음) + 메모
      const vs = visitSummary(i.c.id);
      const visitP = h('p', 'home-card-s vc-sum');
      if (vs) {
        visitP.append(document.createTextNode(`집 볼 때 ${vs.total}개 중 ${vs.seen}개`));
        if (vs.flagged.length) vs.flagged.forEach((f) => visitP.append(h('span', 'vc-tag', f)));
        else if (vs.seen) visitP.append(h('span', 'vc-tag ok', '걸린 것 없음'));
        if (vs.memo) visitP.append(h('span', 'vc-memo-s', `메모: ${vs.memo}`));
      } else visitP.textContent = '집 볼 때 체크리스트: 아직 안 봤어요';
      li.append(th, a, meta, val, ...(nearP ? [nearP] : []), ...(seenP ? [seenP] : []), visitP, ...(goP ? [goP] : []), x);
      cards.append(li);
    }
    parts.push(cards, tipsBlock(), h('p', 'home-note', '최근 3년 국토교통부 실거래예요. 층·호수는 보여 주지 않아요. 지금 나와 있는 집은 부동산 앱에서 찾아봐요.'));
    body.replaceChildren(...parts);
  };
  await draw();
}

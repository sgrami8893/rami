// 전세대출 금리표 맞춰 보기(2026-12-02). 주택도시기금 사이트는 클라우드·GitHub(해외)에서 접속이 막혀 사용자 PC에서 돈다(npm run pc-refresh가 부름).
//   npm run fetch-loan
// 하는 일
//   1) nhuf.molit.go.kr 첫 화면에서 '버팀목'·'청년전용'·'신혼부부전용' 전세 상품 페이지 링크를 찾아 받는다
//   2) 페이지의 표를 글로 풀어 .cache/loan/ 에 남긴다(사람이 볼 수 있게)
//   3) src/data/loan/rates.json 의 상품마다 표 칸 금리가 그 상품 페이지에 모두 있는지 본다
//      모두 있으면 checked(맞춰 본 날)·asOf를 오늘로 적는다 → 사이트에 전세대출 이자가 보이기 시작
//      다르면 못 찾은 칸을 보여 주고 rates.json은 그대로(화면에 안 보임). .cache/loan/ 파일을 Claude에게 보내 주면 표를 고쳐요.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const BASE = 'https://nhuf.molit.go.kr';
const FILE = 'src/data/loan/rates.json';
const OUT = '.cache/loan';
// 상품 페이지는 링크 글자(이름) 그대로로 고른다(버팀목이 들어간 다른 상품 페이지가 많음)
const KEYS: Record<string, RegExp> = { youth: /^청년전용\s*버팀목\s*전세/, newly: /^신혼부부전용\s*전세/, basic: /^버팀목\s*전세자금$/ };

async function get(url: string): Promise<string> {
  const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (rate check)' } });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  const buf = new Uint8Array(await r.arrayBuffer());
  const head = new TextDecoder('latin1').decode(buf.slice(0, 2000));
  const cs = (r.headers.get('content-type') ?? '').match(/charset=([\w-]+)/i)?.[1] ?? head.match(/charset=["']?([\w-]+)/i)?.[1] ?? 'utf-8';
  return new TextDecoder(/euc-kr|ks_c/i.test(cs) ? 'euc-kr' : 'utf-8').decode(buf);
}
const text = (html: string) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<br\s*\/?>/gi, ' ').replace(/<\/(td|th)>/gi, ' | ').replace(/<\/tr>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ');
const tables = (html: string) => [...html.matchAll(/<table[\s\S]*?<\/table>/gi)].map((m) => text(m[0]).split('\n').map((l) => l.trim()).filter(Boolean).join('\n'));
// 버팀목·신혼부부전용 페이지는 금리 칸(<td id="LOANRATE…">)이 비어 있고, 열린 뒤 JS가
// POST /init/include/NewBabyGetInform.jsp 로 받은 JSON({LOANRATE: 2.5, LOANRATE1: …})으로 채운다(2026-12-02 PC에서 확인).
// 그래서 칸 id를 문서 순서대로 모으고, 페이지 스크립트의 호출 값으로 같은 JSON을 받아 칸에 넣는다.
async function fillRates(html: string, url: string): Promise<number[] | null> {
  const ids = [...html.matchAll(/id=["'](LOANRATE\d*)["']/g)].map((m) => m[1]);
  if (!ids.length) return null;
  const pick = (k: string) => html.match(new RegExp(`${k}["']?\\s*[:=]\\s*["']([^"']+)["']`))?.[1];
  const form = new URLSearchParams();
  const sel = pick('newBabyGetBuySelect'), gb = pick('productgb');
  if (sel) form.set('newBabyGetBuySelect', sel);
  if (gb) form.set('productgb', gb);
  const ep = new URL(html.match(/["']([^"']*NewBabyGetInform\.jsp)["']/)?.[1] ?? '/init/include/NewBabyGetInform.jsp', url).href;
  const r = await fetch(ep, { method: 'POST', body: form, headers: { 'content-type': 'application/x-www-form-urlencoded; charset=UTF-8', 'x-requested-with': 'XMLHttpRequest', referer: url, 'user-agent': 'Mozilla/5.0 (rate check)' } });
  const raw = await r.text();
  let j: Record<string, unknown> = {};
  writeFileSync(`${OUT}/raw-${ids.length}-${(sel ?? 'x').replace(/\W/g, '')}.txt`, raw);
  // 응답은 '{arrJson : [{"LOANRATE" : "1.9", …}]}'처럼 바깥 이름에 따옴표가 없어 JSON.parse가 안 된다 → 안쪽 배열만 읽는다
  try {
    const arr = raw.match(/arrJson\s*:\s*(\[[\s\S]*\])/)?.[1];
    const v = JSON.parse(arr ?? raw.trim());
    j = Array.isArray(v) ? v[0] ?? {} : (v.arrJson?.[0] ?? v);
  } catch { console.log(`· 금리 JSON을 못 읽었어요(${ep}): ${raw.trim().slice(0, 200)}`); return null; }
  const vals = ids.map((id) => Number(String(j[id] ?? j[id.toLowerCase()] ?? '').replace(/[^\d.]/g, '')));
  writeFileSync(`${OUT}/json-${ids.length}-${(sel ?? 'x').replace(/\W/g, '')}.json`, `${JSON.stringify({ ep, sel, gb, ids, j }, null, 2)}\n`);
  return vals.every((v) => v > 0 && v < 10) ? vals : null;
}
const pcts = (s: string) => new Set([...s.matchAll(/(\d\.\d{1,2})\s*%/g)].map((m) => Number(m[1])));

const main = async () => {
  mkdirSync(OUT, { recursive: true });
  const home = await get(BASE);
  const links = new Map<string, string>();
  for (const m of home.matchAll(/<a[^>]+href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const t = text(m[2]).trim();
    if (/전세|버팀목/.test(t) && /버팀목|청년전용|신혼부부전용/.test(t)) links.set(new URL(m[1], BASE).href, t);
  }
  if (!links.size) { console.log('주택도시기금 첫 화면에서 전세 상품 링크를 못 찾았어요. 사이트 모양이 바뀐 것 같아요 → 금리표 화면 캡처를 Claude에게 보내 주세요.'); process.exit(1); }
  const pages: { url: string; name: string; body: string; grid: number[] | null }[] = [];
  for (const [url, name] of [...links].slice(0, 15)) {
    try {
      const html = await get(url);
      const t = tables(html).join('\n\n');
      const grid = await fillRates(html, url).catch((e) => { console.log(`· 금리 칸 채우기 실패: ${name} (${(e as Error).message})`); return null; });
      pages.push({ url, name, body: `${text(html)}\n${t}${grid ? `\n${grid.map((v) => `${v}%`).join(' ')}` : ''}`, grid });
      writeFileSync(`${OUT}/${pages.length}-${name.replace(/[^\p{L}\p{N}]+/gu, '_').slice(0, 30)}.txt`, `${name}\n${url}\n\n${t}\n`);
    } catch (e) { console.log(`· 못 받음: ${name} (${(e as Error).message})`); }
  }
  const data = JSON.parse(readFileSync(FILE, 'utf8'));
  let ok = true, changed = false;
  for (const p of data.products) {
    const pg = pages.filter((x) => KEYS[p.id]?.test(x.name.trim()));
    // 칸 금리를 순서대로 받았고(소득 행 × 보증금 열) 칸 수가 같으면 공식 값으로 표를 바로 맞춘다
    const g = pg.find((x) => x.grid && x.grid.length === p.incomes.length * p.deps.length)?.grid;
    if (g) {
      // 칸 순서 확인: 금리는 소득이 높을수록·보증금이 클수록 같거나 높다. 행 순서로 안 맞으면 열 순서로 읽어 보고, 둘 다 안 맞으면 고치지 않는다
      const R = p.incomes.length, C = p.deps.length;
      const rowMajor = p.incomes.map((_: number, i: number) => g.slice(i * C, (i + 1) * C));
      const colMajor = p.incomes.map((_: number, i: number) => p.deps.map((__: number, j: number) => g[j * R + i]));
      const mono = (t: number[][]) => t.every((r, i) => r.every((v, j) => (j === 0 || v >= r[j - 1]) && (i === 0 || v >= t[i - 1][j])));
      const next = mono(rowMajor) ? rowMajor : mono(colMajor) ? colMajor : null;
      if (!next) { ok = false; console.log(`✗ ${p.name}: 공식 금리 칸 순서를 알아보지 못했어요 ${JSON.stringify(g)}`); continue; }
      if (JSON.stringify(next) !== JSON.stringify(p.rates)) { console.log(`· ${p.name}: 공식 표로 고쳤어요 ${JSON.stringify(p.rates)} → ${JSON.stringify(next)}`); p.rates = next; }
      console.log(`✓ ${p.name}: 공식 페이지 금리 칸 ${g.length}개와 같아요`);
      continue;
    }
    const found = new Set<number>(); for (const x of pg) for (const v of pcts(x.body)) found.add(v);
    const miss = [...new Set<number>(p.rates.flat())].filter((v) => !found.has(v));
    if (!pg.length) { ok = false; console.log(`✗ ${p.name}: 상품 페이지를 못 찾았어요`); }
    else if (miss.length) { ok = false; changed = true; console.log(`✗ ${p.name}: 공식 페이지에 없는 금리 ${miss.map((v) => `${v}%`).join(', ')}`); }
    else console.log(`✓ ${p.name}: 표 칸 금리가 공식 페이지와 같아요`);
  }
  if (ok) {
    const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    data.checked = today; data.asOf = today;
    writeFileSync(FILE, `${JSON.stringify(data, null, 2)}\n`);
    console.log(`\n금리표를 공식 페이지와 맞춰 봤어요(${today}). ${FILE} 을 GitHub에 올리면 사이트에 전세대출 이자가 보여요.`);
  } else {
    if (changed && data.checked) { data.checked = null; writeFileSync(FILE, `${JSON.stringify(data, null, 2)}\n`); console.log(`\n금리가 바뀐 것 같아 사이트에서 잠시 숨겨요(${FILE} 의 checked를 비움 → GitHub에 올려 주세요).`); }
    console.log(`\n금리가 바뀌었거나 페이지를 못 읽었어요. ${OUT} 폴더의 .txt 파일(또는 금리표 화면 캡처)을 Claude에게 보내 주세요. 그동안 사이트에는 안 보여요.`);
    process.exit(1);
  }
};
main().catch((e) => { console.log(`주택도시기금 사이트에 못 들어갔어요: ${(e as Error).message}`); process.exit(1); });

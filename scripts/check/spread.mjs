// 쓰는 법: node scripts/check/spread.mjs   (전체 점검 C-9, 빌드 없이 원자료로 약 1분)
// 결과: 종류마다 '걸어서 10분 안인 수도권 사람 %' 표 + 첫 화면 이름표·동 화면 알고 보면에 흔한 종류가 나온 동 수 + 흔한 종류 목록이 바뀌었는지. 하나라도 있으면 종료 코드 1.
import { createServer } from 'vite';
const s = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const { run, COMMON, WITHIN } = await s.ssrLoadModule('/scripts/check/spread.ts');
  const r = run();
  console.log(`수도권 동 ${r.dongs}곳(사람 300명 넘는 곳), 사는 사람 수로 무게`);
  console.log(`종류\t${WITHIN}분 안\t가운데\t위20%\t판단`);
  for (const x of r.table) console.log(`${x.k}\t${x.share}%\t${x.mid}분\t${x.top20}분\t${x.common ? `흔함(${COMMON * 100}% 넘음) → 이름표·비교에 쓰지 않기` : ''}`);
  if (r.hits.length) { console.log('\n첫 화면 이름표에 흔한 종류가 나온 동:'); for (const [k, n] of r.hits) console.log(`  ${k}: ${n}곳`); process.exitCode = 1; }
  else console.log('\n첫 화면 이름표에 흔한 종류 없음');
  if (r.facts.length) { console.log('\n동 화면 알고 보면에 흔한 종류가 나온 동:'); for (const [k, n] of r.facts) console.log(`  ${k}: ${n}곳`); process.exitCode = 1; }
  else console.log('동 화면 알고 보면에 흔한 종류 없음');
  if (r.drift.length) { console.log(`\n흔한 종류가 바뀌었어요(${r.drift.join(' ')}): src/lib/common.ts COMMON_NOW를 고치고 하루 카드·담은 동네 나란히·동네 찾기 글을 다시 봐요`); process.exitCode = 1; }
  else console.log('흔한 종류 목록(common.ts COMMON_NOW)과 같음');
} finally { await s.close(); }

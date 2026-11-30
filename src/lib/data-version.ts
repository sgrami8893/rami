// 우리 자료(경계·전월세·주차장 JSON, /search.json) 버전(2026-11-30 사용자 '넣을 수 있는 데이터는 다 캐시, 갱신 시 바로 바꿔치기').
// 빌드 때 자료와 그 자료를 만드는 코드의 내용을 해시해 <html data-dv>에 싣는다. 브라우저는 /geo/*.json?v=해시 로 받고
// 그 주소는 1년 동안 다시 묻지 않는다(public/_headers). 자료가 바뀌면 해시가 바뀌어 주소가 달라지므로 다음 화면부터 바로 새 자료를 받는다.
// HTML은 Cloudflare 기본(매번 재검증)이라 새 해시가 곧바로 전달된다. 코드만 바뀐 배포에선 해시가 그대로라 캐시가 유지된다.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const INPUTS = ['src/data', 'src/lib', 'src/pages/geo', 'src/pages/search.json.ts', 'scripts/lib', 'src/config.ts'];

function walk(p: string, out: string[]) {
  if (!existsSync(p)) return;
  if (statSync(p).isDirectory()) for (const n of readdirSync(p).sort()) walk(join(p, n), out);
  else out.push(p);
}

function compute() {
  const h = createHash('sha256');
  const files: string[] = [];
  for (const p of INPUTS) walk(join(process.cwd(), p), files);
  for (const f of files) { h.update(f.slice(process.cwd().length)); h.update(readFileSync(f)); }
  return h.digest('hex').slice(0, 12);
}

export const DATA_V = compute();

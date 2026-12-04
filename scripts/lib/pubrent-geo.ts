// 공공임대 단지 좌표(2026-12-04): 마이홈포털 단지정보엔 좌표가 없고 PNU(필지 번호)만 있다.
// 클라우드(GitHub Actions)에서도 붙일 수 있게, 이미 저장소에 있는 건물 좌표(전월세·매매 실거래 건물: 주소정보 DB로 찾은 건물 가운데)를
// '법정동 + 지번'으로 맞춘다. 같은 지번이 없으면 같은 본번(부번 다름, 큰 단지는 필지가 여럿)을 쓰되, 좌표가 그 PNU의 법정동 안일 때만.
// 못 찾은 단지는 PC의 주소정보 DB(npm run geo-pubrent)로 채운다.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { DongIndex, type EmdFeature } from './life.ts';

type Pt = [number, number];
export function pubGeo() {
  const emd: Record<string, EmdFeature[]> = {};
  for (const f of readdirSync('src/data/geo/emd')) if (f.endsWith('.json')) emd[f.slice(0, -5)] = JSON.parse(readFileSync(`src/data/geo/emd/${f}`, 'utf8')).features;
  const idx = new DongIndex(emd);
  const nameOf = new Map<string, string>(); // 법정동 코드 8자리 → 이름
  for (const fs of Object.values(emd)) for (const f of fs) nameOf.set(f.properties.c, f.properties.k);
  const exact = new Map<string, Pt[]>(), byMain = new Map<string, Pt[]>();
  const add = (m: Map<string, Pt[]>, k: string, p: Pt) => { const a = m.get(k); if (a) a.push(p); else m.set(k, [p]); };
  for (const dir of ['src/data/rent-buildings', 'src/data/sale-buildings']) {
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir)) {
      if (!f.endsWith('.json')) continue;
      const rows = (JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')).b ?? []) as unknown[][];
      for (const r of rows) {
        // 전월세 [시군구, 동, 지번, 이름, 유형, 해, 위도, 경도, …] · 매매엔 좌표가 없을 수 있다
        const dong = String(r[1] ?? ''), jb = String(r[2] ?? ''), lat = Number(r[6]), lng = Number(r[7]);
        if (!dong || !jb || !(lat > 33 && lat < 39 && lng > 124 && lng < 132)) continue;
        add(exact, `${dong}|${jb}`, [lat, lng]);
        add(byMain, `${dong}|${jb.replace(/-\d+$/, '')}`, [lat, lng]);
      }
    }
  }
  const inDong = (p: Pt, c8: string) => idx.find(p[0], p[1])?.c === c8;
  return {
    size: exact.size,
    /** PNU 19자리 → 좌표(못 찾으면 null) */
    find(pnu: string): Pt | null {
      if (!/^\d{19}$/.test(pnu)) return null;
      const c8 = pnu.slice(0, 8), dong = nameOf.get(c8);
      if (!dong) return null;
      const san = pnu[10] === '2' ? '산' : '', bon = Number(pnu.slice(11, 15)), bu = Number(pnu.slice(15, 19));
      if (!bon) return null;
      const main = `${san}${bon}`;
      for (const k of [`${dong}|${main}${bu ? `-${bu}` : ''}`, `${dong}|${main}`]) {
        const hit = (exact.get(k) ?? []).find((p) => inDong(p, c8));
        if (hit) return hit;
      }
      const near = (byMain.get(`${dong}|${main}`) ?? []).filter((p) => inDong(p, c8));
      if (!near.length) return null;
      const la = near.map((p) => p[0]), lo = near.map((p) => p[1]);
      if (Math.max(...la) - Math.min(...la) > 0.005 || Math.max(...lo) - Math.min(...lo) > 0.006) return null; // 같은 본번이 넓게 흩어져 있으면(약 500m 넘게) 안 씀
      // 같은 본번 여러 건물: 가운데(평균)
      return [+(near.reduce((a, p) => a + p[0], 0) / near.length).toFixed(6), +(near.reduce((a, p) => a + p[1], 0) / near.length).toFixed(6)];
    },
  };
}

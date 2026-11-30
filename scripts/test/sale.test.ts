import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSale, slimSale, buildSales, type Sale } from '../lib/sale.ts';

test('매매: 금액 쉼표·해제 거래·개인정보 필드', () => {
  const it = { sggCd: '11440', umdNm: '망원동', dealYear: '2026', dealMonth: '9', dealDay: '12', dealAmount: ' 52,500', excluUseAr: '59.9', jibun: '519', mhouseNm: '어느빌라', floor: '3', buyerGbn: '개인', cdealType: '' };
  const s = normalizeSale(it, 'villa') as Sale;
  assert.equal(s.price, 52500); assert.equal(s.ym, '2026-09'); assert.equal(s.bname, '어느빌라');
  assert.equal(normalizeSale({ ...it, cdealType: 'O' }, 'villa'), 'cancel');
  const slim = slimSale(it);
  assert.ok(!('floor' in slim) && !('dealDay' in slim) && !('buyerGbn' in slim));
});

test('매매: 건물 파일은 지번·유형으로 묶고 층·날짜(일) 없음', () => {
  const base = { type: 'villa' as const, code: '11440', dong: '망원동', area: 59.9, jibun: '519', bname: 'A' };
  const r = buildSales([{ ...base, ym: '2026-08', price: 50000 }, { ...base, ym: '2026-09', price: 52000 }], { now: new Date('2026-11-15') });
  assert.equal(r.buildings, 1);
  const row = r.files[0].b[0];
  assert.equal(row[2], '519'); assert.equal(row[3], 0);
  assert.equal(row[4][0].length, 5); // [면적, 월, 가격, 월, 가격]
});

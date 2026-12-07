// 화면 그림 비교(2026-12-07 자동화 5) 규칙 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHOT_WIDTHS, SHOT_PAGES, viewportOf, shotName, isChanged, diffReport, type DiffRow } from '../lib/shots.ts';

test('폭 다섯 개(375·390·1024·1280·1440)와 주요 화면', () => {
  assert.deepEqual(SHOT_WIDTHS, [375, 390, 1024, 1280, 1440]);
  assert.ok(SHOT_PAGES.includes('/') && SHOT_PAGES.includes('/rent/'));
});

test('폭 1024 미만은 폰(터치), 이상은 PC', () => {
  assert.deepEqual(viewportOf(375), { width: 375, height: 812, mobile: true });
  assert.deepEqual(viewportOf(1280), { width: 1280, height: 900, mobile: false });
});

test('파일 이름: 한글 주소도 안전한 이름으로, 겹치지 않게', () => {
  const a = shotName('/kok/seoul/mapo-gu/망원동/', 390);
  assert.match(a, /^[a-z0-9-]+-390\.png$/);
  assert.equal(shotName('/', 1440), 'home-1440.png');
  const all = SHOT_PAGES.flatMap((p) => SHOT_WIDTHS.map((w) => shotName(p, w)));
  assert.equal(new Set(all).size, all.length);
});

test('바뀐 것: 픽셀 0.2% 넘게 다르거나 크기가 다르면', () => {
  assert.equal(isChanged({ diffPx: 0, totalPx: 1e6, sizeDiff: false }), false);
  assert.equal(isChanged({ diffPx: 1500, totalPx: 1e6, sizeDiff: false }), false);
  assert.equal(isChanged({ diffPx: 2500, totalPx: 1e6, sizeDiff: false }), true);
  assert.equal(isChanged({ diffPx: 0, totalPx: 1e6, sizeDiff: true }), true);
});

test('보고: 바뀐 것만 그림, 없으면 한 줄', () => {
  const rows: DiffRow[] = [
    { name: 'home-390.png', path: '/', width: 390, diffPx: 9000, totalPx: 390 * 844, sizeDiff: false, changed: true },
    { name: 'rent-1440.png', path: '/rent/', width: 1440, diffPx: 0, totalPx: 1440 * 900, sizeDiff: false, changed: false },
  ];
  const md = diffReport(rows, 'https://raw.example/pr-1');
  assert.match(md, /바뀐 화면 1/);
  assert.match(md, /!\[[^\]]*\]\(https:\/\/raw\.example\/pr-1\/home-390\.png\)/);
  assert.ok(!md.includes('rent-1440.png)'));
  assert.match(diffReport(rows.map((r) => ({ ...r, changed: false })), 'x'), /바뀐 화면 없음/);
});

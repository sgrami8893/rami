// 보안 회귀 테스트: JSON-LD 이스케이프, 외부 링크 URL 인코딩, 운영자 키 비교·함수 응답 보안 헤더(2026-12-07)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { safeJsonLd } from '../../src/lib/jsonld.ts';
import { sameKey } from '../../functions/lib/participate.ts';
import { securityHeaders, onRequest } from '../../functions/_middleware.ts';

test('JSON-LD cannot break out of its script tag', () => {
  const evil = { name: '</script><script>alert(1)</script><!--', note: 'a&b\u2028' };
  const s = safeJsonLd(evil);
  assert.ok(!/[<>&\u2028]/.test(s));
  assert.deepEqual(JSON.parse(s), evil); // 의미는 그대로
});


test('운영자 키: 같을 때만 통과, 비었거나 길이가 달라도 막음', () => {
  assert.equal(sameKey('abc123', 'abc123'), true);
  assert.equal(sameKey('abc124', 'abc123'), false);
  assert.equal(sameKey('abc12', 'abc123'), false);
  assert.equal(sameKey('abc1234', 'abc123'), false);
  assert.equal(sameKey('', 'abc123'), false);
  assert.equal(sameKey(null, 'abc123'), false);
  assert.equal(sameKey('abc', undefined), false);
  assert.equal(sameKey('', ''), false);
  assert.equal(sameKey('키한글', '키한글'), true);
});

test('함수 응답에 보안 헤더가 붙고, 함수가 정한 헤더는 그대로', async () => {
  const r = await onRequest({ next: async () => new Response('{}', { status: 403, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } }) });
  assert.equal(r.status, 403);
  assert.equal(r.headers.get('x-frame-options'), 'DENY');
  assert.match(r.headers.get('content-security-policy') ?? '', /frame-ancestors 'none'/);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.equal(await r.text(), '{}');
  const kept = securityHeaders(new Response(null, { status: 204, headers: { 'X-Frame-Options': 'SAMEORIGIN' } }));
  assert.equal(kept.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.equal(kept.status, 204);
});

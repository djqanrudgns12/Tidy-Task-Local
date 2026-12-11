import test from 'node:test';
import assert from 'node:assert/strict';
import { TimeoutError, withTimeout } from './withTimeout.js';

test('제시간에 끝나면 결과를 그대로 돌려준다', async () => {
  assert.equal(await withTimeout(Promise.resolve(42), 50), 42);
  assert.equal(await withTimeout('값', 50), '값');
});

test('원래 작업의 실패는 그대로 전한다', async () => {
  await assert.rejects(withTimeout(Promise.reject(new Error('읽기 실패')), 50), /읽기 실패/);
});

test('끝나지 않는 작업은 시간이 지나면 TimeoutError로 끝난다 (init이 영원히 기다리지 않음)', async () => {
  const never = new Promise(() => {});
  const started = Date.now();
  await assert.rejects(withTimeout(never, 30, '저장소 키 읽기'), (error) => {
    assert.ok(error instanceof TimeoutError);
    assert.match(error.message, /저장소 키 읽기/);
    return true;
  });
  assert.ok(Date.now() - started < 1000);
});

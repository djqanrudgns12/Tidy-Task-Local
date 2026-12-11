import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCustomFonts } from './customFontList.js';

test('정상 목록은 내용·순서·객체를 그대로 둔다', () => {
  const a = { name: '내 글꼴', path: 'C:/fonts/a.ttf' };
  const b = { name: '두 번째', path: 'C:/fonts/b.otf', extra: 1 };
  const out = normalizeCustomFonts([a, b]);
  assert.deepEqual(out, [a, b]);
  assert.equal(out[0], a);
});

test('배열이 아니면 빈 목록', () => {
  for (const raw of [undefined, null, {}, '글꼴', 3]) assert.deepEqual(normalizeCustomFonts(raw), []);
});

test('빈 항목·이름이나 경로가 없는 항목은 빼고, 같은 이름은 처음 것만 둔다', () => {
  const out = normalizeCustomFonts([
    null,
    'C:/fonts/a.ttf',
    { name: '', path: 'x' },
    { name: '   ', path: 'x' },
    { name: '이름만' },
    { path: 'C:/fonts/no-name.ttf' },
    { name: 7, path: 'x' },
    { name: '같은', path: 'C:/fonts/first.ttf' },
    { name: '같은', path: 'C:/fonts/second.ttf' },
  ]);
  assert.deepEqual(out, [{ name: '같은', path: 'C:/fonts/first.ttf' }]);
});

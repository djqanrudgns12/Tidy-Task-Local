import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

const forbidden = /@tauri-apps|\.svelte|appState/i;

// 주석·문자열은 무시하고 재수출과 함수 안의 동적 import까지 검사한다.
function* imports(node) {
  if (!node || typeof node !== 'object') return;
  if (['ImportDeclaration', 'ExportNamedDeclaration', 'ExportAllDeclaration', 'ImportExpression'].includes(node.type) && node.source) {
    const source = node.source;
    const spec = source.type === 'TemplateLiteral' && !source.expressions.length
      ? source.quasis[0].value.cooked : source.value;
    assert.equal(typeof spec, 'string', '검사할 수 없는 동적 import');
    yield spec;
  }
  for (const child of Object.values(node)) yield* imports(child);
}

test('app-pure 전체 의존 경로에서 앱 상태·Svelte·Tauri를 제외한다', () => {
  const visited = new Set();
  function visit(url) {
    const path = fileURLToPath(url);
    assert.doesNotMatch(path, forbidden);
    if (visited.has(path)) return;
    visited.add(path);
    const ast = parse(readFileSync(path, 'utf8'), { ecmaVersion: 'latest', sourceType: 'module' });
    for (const spec of imports(ast)) {
      assert.doesNotMatch(spec, forbidden, path + ' → ' + spec);
      if (spec.startsWith('.')) visit(new URL(spec, url));
    }
  }
  visit(new URL('../src/app-pure/index.js', import.meta.url));
  assert.ok(visited.size > 1, '실제 앱 모듈을 순회해야 함');
});

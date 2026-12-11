import test from 'node:test';
import assert from 'node:assert/strict';
import { repairTodoLists, uniqueById } from './todoIntegrity.js';

// 결정적인 새 id (테스트에서 어떤 항목이 새 id를 받았는지 보기 쉽게)
function idMaker() {
  let n = 0;
  return () => `new-${++n}`;
}

test('고칠 것이 없으면 입력 배열을 그대로 돌려준다 (저장 파일이 바뀌지 않음)', () => {
  const todos = [{ id: 'a', text: '하나' }, { id: 2, text: '둘' }];
  const archived = [{ id: 'c', text: '셋', completed: true }];
  const result = repairTodoLists(todos, archived, idMaker());
  assert.equal(result.changed, false);
  assert.equal(result.todos, todos);
  assert.equal(result.archivedTodos, archived);
});

test('값이 없으면 빈 목록 (옛 기본값 `v || []`과 같음)', () => {
  for (const empty of [undefined, null]) {
    const result = repairTodoLists(empty, empty, idMaker());
    assert.deepEqual(result.todos, []);
    assert.deepEqual(result.archivedTodos, []);
    assert.equal(result.repaired.dropped, 0);
  }
});

test('같은 목록 안에서 겹친 id는 뒤쪽 항목만 새 id를 받는다 (내용·순서 유지)', () => {
  const todos = [
    { id: 'x', text: '먼저', deadline: '2026-12-24' },
    { id: 'x', text: '나중', lastNotified: '2026-12-10' },
    { id: 'y', text: '다른 일' },
  ];
  const result = repairTodoLists(todos, [], idMaker());
  assert.equal(result.changed, true);
  assert.deepEqual(result.todos.map((t) => t.id), ['x', 'new-1', 'y']);
  assert.deepEqual(result.todos.map((t) => t.text), ['먼저', '나중', '다른 일']);
  // 앞 항목은 같은 객체 그대로(D-Day 연결·리마인더 기록 유지), 뒤 항목은 다른 필드를 모두 보존
  assert.equal(result.todos[0], todos[0]);
  assert.equal(result.todos[1].lastNotified, '2026-12-10');
  // 입력은 바꾸지 않는다
  assert.equal(todos[1].id, 'x');
});

test('할 일과 마감된 일 사이에 겹친 id는 마감된 일 쪽이 새 id를 받는다', () => {
  const result = repairTodoLists(
    [{ id: 't1', text: '할 일' }],
    [{ id: 't1', text: '끝난 일', completed: true }, { id: 'done', text: '다른 끝난 일' }],
    idMaker(),
  );
  assert.equal(result.todos[0].id, 't1');
  assert.deepEqual(result.archivedTodos.map((t) => t.id), ['new-1', 'done']);
  assert.equal(result.archivedTodos[0].completed, true);
});

test('id가 없거나 쓸 수 없는 값이면 새 id를 준다', () => {
  const result = repairTodoLists(
    [{ text: '없음' }, { id: '', text: '빈 글자' }, { id: null, text: 'null' }, { id: NaN, text: 'NaN' }, { id: {}, text: '객체' }, { id: 0, text: '숫자 0은 쓸 수 있음' }],
    [],
    idMaker(),
  );
  assert.deepEqual(result.todos.map((t) => t.id), ['new-1', 'new-2', 'new-3', 'new-4', 'new-5', 0]);
  assert.equal(result.repaired.newIds, 5);
});

test('text가 문자열이 아니면 문자열로 바꾼다 (null·undefined는 빈 글자)', () => {
  const result = repairTodoLists(
    [{ id: 'a', text: null }, { id: 'b' }, { id: 'c', text: 42 }],
    [],
    idMaker(),
  );
  assert.deepEqual(result.todos.map((t) => t.text), ['', '', '42']);
  assert.equal(result.repaired.texts, 3);
});

test('글자·숫자만 남은 항목은 버리지 않고 할 일로 살리고, 빈 값만 뺀다', () => {
  const result = repairTodoLists(
    ['장보기', null, 7, undefined, true, [1, 2], { id: 'ok', text: '정상' }],
    ['끝난 글자'],
    idMaker(),
  );
  assert.deepEqual(result.todos, [
    { id: 'new-1', text: '장보기', completed: false },
    { id: 'new-2', text: '7', completed: false },
    { id: 'ok', text: '정상' },
  ]);
  assert.deepEqual(result.archivedTodos, [{ id: 'new-3', text: '끝난 글자', completed: true }]);
  assert.equal(result.repaired.wrapped, 3);
  assert.equal(result.repaired.dropped, 4);
});

test('목록이 배열이 아닌 값(손상)이면 빈 목록으로 읽는다', () => {
  const result = repairTodoLists({ 0: { id: 'a' } }, 'oops', idMaker());
  assert.deepEqual(result.todos, []);
  assert.deepEqual(result.archivedTodos, []);
  assert.equal(result.changed, true);
});

test('고친 결과는 언제나 두 목록 전체에서 id가 고유하다 (무작위 입력)', () => {
  let seed = 7;
  const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const pick = () => {
    const r = rand();
    if (r < 0.05) return null;
    if (r < 0.1) return '글자';
    const idChoice = rand();
    const id = idChoice < 0.2 ? undefined : idChoice < 0.3 ? '' : `id-${Math.floor(rand() * 6)}`;
    return { id, text: rand() < 0.1 ? null : `할 일 ${Math.floor(rand() * 100)}` };
  };
  for (let round = 0; round < 200; round += 1) {
    const todos = Array.from({ length: Math.floor(rand() * 8) }, pick);
    const archived = Array.from({ length: Math.floor(rand() * 8) }, pick);
    const result = repairTodoLists(todos, archived, idMaker());
    const ids = [...result.todos, ...result.archivedTodos].map((t) => t.id);
    assert.equal(new Set(ids).size, ids.length, `round ${round}`);
    for (const t of [...result.todos, ...result.archivedTodos]) {
      assert.equal(typeof t.text, 'string');
    }
    // 한 번 고친 결과를 다시 고치면 아무것도 바뀌지 않는다 (켤 때마다 id가 바뀌지 않음)
    const again = repairTodoLists(result.todos, result.archivedTodos, idMaker());
    assert.equal(again.changed, false);
  }
});

test('uniqueById: 겹침이 없으면 같은 배열, 있으면 뒤에 나온 것을 빼고 알린다', () => {
  const list = [{ id: 'a' }, { id: 'b' }];
  let calls = 0;
  assert.equal(uniqueById(list, () => { calls += 1; }), list);
  assert.equal(calls, 0);

  const dup = [{ id: 'a', n: 1 }, { id: 'b' }, { id: 'a', n: 2 }, null];
  const shown = uniqueById(dup, () => { calls += 1; });
  assert.deepEqual(shown, [{ id: 'a', n: 1 }, { id: 'b' }]);
  assert.equal(calls, 1);
  assert.deepEqual(uniqueById(/** @type {any} */ (undefined)), []);
});

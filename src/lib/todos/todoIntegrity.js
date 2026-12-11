// 할 일·마감된 일 목록의 "모양"을 지키는 순수 로직
//
// 왜 필요한가 (6.1.1, "내용을 불러오는 중..."에서 멈춤):
//   할 일 목록은 Svelte의 키 있는 목록({#each ... (todo.id)})으로 그립니다. Svelte 5는 배포 빌드에서도
//   같은 키가 두 번 나오면 오류(each_key_duplicate)를 던지고, 첫 화면에서 그 오류가 나면 본문이 그려지지 않아
//   창이 "내용을 불러오는 중..." 화면에 그대로 멈춥니다. 저장 파일은 그대로라 다시 켜도 똑같이 멈춥니다.
//   옛 버전은 Date.now()로 id를 만들어(붙여넣기·가져오기 등 같은 밀리초) id가 겹친 할 일이 남아 있을 수 있고,
//   id가 없거나 null·문자열 같은 항목도 같은 방식으로 화면을 멈춥니다.
//   D-Day 목록은 normalizeDdayList가 이미 중복을 거르지만, 할 일 목록에는 이 장치가 없었습니다.
//
// 원칙: 내용은 하나도 버리지 않습니다.
//   - 겹친 id·빈 id → 뒤쪽 항목에 새 id를 줍니다(앞 항목은 그대로라 D-Day 연결·리마인더 기록이 유지됨).
//   - 글자(text)가 문자열이 아니면 문자열로 바꿉니다(null·undefined → '').
//   - 문자열·숫자만 있는 항목은 그 글자를 가진 할 일로 살립니다. 빈 값(null·undefined·true/false)만 뺍니다.
//   - 고칠 것이 없으면 입력 배열을 그대로 돌려줍니다(저장 파일이 한 글자도 바뀌지 않음).

/**
 * @typedef {{ todos: any[], archivedTodos: any[], changed: boolean, repaired: { newIds: number, texts: number, wrapped: number, dropped: number } }} TodoListsRepair
 */

/** @param {unknown} id */
function isUsableId(id) {
  return (typeof id === 'string' && id.length > 0) || (typeof id === 'number' && Number.isFinite(id));
}

/**
 * 할 일 목록 하나를 고칩니다. seen은 두 목록이 함께 쓰는 "이미 쓴 id" 모음입니다.
 * 왜 두 목록을 함께 보는가: 완료·복원·되돌리기가 모두 id로 두 목록 사이를 오가므로,
 *   한쪽에만 고유해도 양쪽에 같은 id가 있으면 엉뚱한 항목이 옮겨지거나 되살아나지 않습니다.
 * @param {unknown} raw
 * @param {Set<unknown>} seen
 * @param {() => string} makeId
 * @param {TodoListsRepair['repaired']} repaired
 * @param {boolean} completedDefault 글자만 있던 항목을 살릴 때의 완료 여부
 */
function repairList(raw, seen, makeId, repaired, completedDefault) {
  if (!Array.isArray(raw)) {
    // 값이 아예 없으면(옛 기본값 `v || []`과 같음) 고친 것으로 세지 않습니다.
    if (raw !== undefined && raw !== null && raw !== false && raw !== '' && raw !== 0) repaired.dropped += 1;
    return { list: [], changed: raw !== undefined && raw !== null };
  }
  let changed = false;
  /** @type {any[]} */
  const out = [];
  for (const item of raw) {
    if (typeof item === 'string' || typeof item === 'number') {
      // 글자만 남은 항목: 내용을 버리지 않고 할 일로 살립니다.
      const id = makeId();
      seen.add(id);
      out.push({ id, text: String(item), completed: completedDefault });
      repaired.wrapped += 1;
      changed = true;
      continue;
    }
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      // null·undefined·true/false·배열은 할 일로 읽을 내용이 없습니다.
      repaired.dropped += 1;
      changed = true;
      continue;
    }
    let next = item;
    if (!isUsableId(item.id) || seen.has(item.id)) {
      next = { ...next, id: makeId() };
      repaired.newIds += 1;
    }
    if (typeof next.text !== 'string') {
      next = { ...next, text: next.text === undefined || next.text === null ? '' : String(next.text) };
      repaired.texts += 1;
    }
    if (next !== item) changed = true;
    seen.add(next.id);
    out.push(next);
  }
  return { list: changed ? out : raw, changed };
}

/**
 * 할 일·마감된 일 두 목록을 함께 고칩니다. 할 일 쪽을 먼저 봐서, 겹치면 마감된 일 쪽이 새 id를 받습니다.
 * @param {unknown} todos
 * @param {unknown} archivedTodos
 * @param {() => string} makeId 새 id를 만드는 함수 (ids.js의 newId)
 * @returns {TodoListsRepair}
 */
export function repairTodoLists(todos, archivedTodos, makeId) {
  /** @type {Set<unknown>} */
  const seen = new Set();
  const repaired = { newIds: 0, texts: 0, wrapped: 0, dropped: 0 };
  const a = repairList(todos, seen, makeId, repaired, false);
  const b = repairList(archivedTodos, seen, makeId, repaired, true);
  return {
    todos: a.list,
    archivedTodos: b.list,
    changed: a.changed || b.changed,
    repaired,
  };
}

/**
 * 키 있는 목록에 그릴 때 같은 id가 두 번 나오지 않게 합니다(뒤에 나온 것을 뺌).
 * 왜 화면에서도 거르는가: 불러올 때 고쳐도, 실행 중에 알 수 없는 경로로 겹친 id가 생기면
 *   목록 전체가 오류로 멈춥니다. 겹침을 찾으면 onDuplicate로 알려 저장 데이터를 고치게 합니다.
 * 고칠 것이 없으면 입력 배열을 그대로 돌려줍니다.
 * @template {{ id?: unknown }} T
 * @param {(T | null | undefined)[]} list
 * @param {() => void} [onDuplicate]
 * @returns {T[]}
 */
export function uniqueById(list, onDuplicate) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  let clean = true;
  for (const item of list) {
    if (!item || seen.has(item.id)) { clean = false; break; }
    seen.add(item.id);
  }
  if (clean) return /** @type {T[]} */ (list);
  onDuplicate?.();
  seen.clear();
  /** @type {T[]} */
  const out = [];
  for (const item of list) {
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

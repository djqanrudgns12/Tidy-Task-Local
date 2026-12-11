// 사용자가 추가한 글꼴 목록(customFonts)의 모양을 지키는 순수 로직 (6.1.1)
//
// 왜 필요한가: 메모 창은 그릴 때(할 일 목록 글꼴, App의 CSS 변수 적용) appState.allFonts로
//   각 항목의 name을 꺼냅니다. 저장된 목록에 빈 항목(null)이나 이름 없는 항목이 하나라도 섞이면
//   그 자리에서 오류가 나 창이 "내용을 불러오는 중..."에 멈출 수 있었습니다.
//   읽을 때 쓸 수 있는 항목만 남기고, 같은 이름은 처음 것만 둡니다.
// 저장 파일은 고치지 않습니다(메모리의 목록만 정리). 새 글꼴 등록은 매니저가 저장소를 다시 읽어 씁니다.

/**
 * @param {unknown} raw
 * @returns {{ name: string, path: string }[]}
 */
export function normalizeCustomFonts(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  /** @type {{ name: string, path: string }[]} */
  const out = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const { name, path } = /** @type {{ name?: unknown, path?: unknown }} */ (item);
    if (typeof name !== 'string' || !name.trim() || typeof path !== 'string' || !path) continue;
    if (seen.has(name)) continue;
    seen.add(name);
    out.push(/** @type {{ name: string, path: string }} */ (item));
  }
  return out;
}

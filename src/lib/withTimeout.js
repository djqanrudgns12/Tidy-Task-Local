// 끝나지 않는 Promise에 시간 제한을 둡니다.
// 왜 (6.1.1): 창이 켜질 때 저장소 읽기·창 목록 조회 같은 IPC 하나가 답하지 않으면 init()이 영원히 기다려
//   창이 "내용을 불러오는 중..." 화면에 멈췄습니다(닫기 버튼도 없는 화면). 시간을 넘기면 실패로 보고
//   이미 있는 안전 경로(저장 잠금 화면·나중에 다시 시도)로 넘어가게 합니다.
// 원래 작업은 취소되지 않습니다. 늦게 끝나도 결과만 버려지므로, 부작용 없는 읽기·등록에만 씁니다.

export class TimeoutError extends Error {
  /** @param {string} label @param {number} ms */
  constructor(label, ms) {
    super(`${label}: ${ms}ms 안에 끝나지 않았습니다.`);
    this.name = 'TimeoutError';
  }
}

/**
 * @template T
 * @param {Promise<T> | T} work
 * @param {number} ms
 * @param {string} [label]
 * @returns {Promise<T>}
 */
export function withTimeout(work, ms, label = '작업') {
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new TimeoutError(label, ms)), ms);
  });
  return /** @type {Promise<T>} */ (Promise.race([Promise.resolve(work), timeout]).finally(() => clearTimeout(timer)));
}

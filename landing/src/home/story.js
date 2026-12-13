// 01 내 책상: 왼쪽 단계를 읽어 내려가면 오른쪽의 실제 메모 창이 그 단계를 직접 보여 준다.
// 창에 보내는 명령은 사람이 누르는 단추와 같은 appState 함수를 부른다(체험판 MemoDemo.svelte 참고).
import { stageOf } from './demo-stage.js';

// 마감일 색 다섯 단계를 보여 줄 때 "수학 단원평가 채점하기"(d3)를 옮겨 놓을 날짜(오늘부터 며칠)
const DUE_STEPS = [
  { kind: 'later', days: 10 },
  { kind: 'week', days: 5 },
  { kind: 'soon', days: 2 },
  { kind: 'today', days: 0 },
  { kind: 'overdue', days: -1 },
];

export function initStory(root = document) {
  const story = root.querySelector('[data-story]');
  if (!story) return;
  const steps = /** @type {HTMLElement[]} */ ([...story.querySelectorAll('[data-step]')]);
  const frame = story.querySelector('.demo-frame');
  const dueItems = /** @type {HTMLElement[]} */ ([...story.querySelectorAll('[data-due-scale] li')]);
  const tasks = /** @type {HTMLElement[]} */ ([...story.querySelectorAll('[data-task]')]);
  let active = '';
  let dueIndex = -1;
  let timer = 0;

  const send = (/** @type {object} */ data) => stageOf(frame)?.send(data);

  /** @param {number} index */
  function showDue(index) {
    if (index === dueIndex) return;
    dueIndex = index;
    dueItems.forEach((li, i) => {
      li.classList.toggle('is-on', i === index);
      li.style.setProperty('--c-on', getComputedStyle(li.querySelector('i') || li).backgroundColor);
    });
    if (index >= 0) send({ deadline: { id: 'd3', days: DUE_STEPS[index].days } });
  }

  /** @param {string} id */
  function enter(id) {
    if (id === active) return;
    active = id;
    clearTimeout(timer);
    steps.forEach((s) => s.classList.toggle('is-on', s.dataset.step === id));
    // 단계마다 처음 자료에서 다시 시작해, 거꾸로 올라와도 화면이 꼬이지 않게 한다
    send({ reset: true });
    dueIndex = -1;
    if (id !== 'deadline') dueItems.forEach((li) => li.classList.remove('is-on'));
    if (id === 'erase') timer = window.setTimeout(() => send({ cmd: 'delete', id: 'd2' }), 700);
    if (id === 'select') timer = window.setTimeout(() => send({ cmd: 'select', ids: ['d4', 'd5'] }), 500);
  }

  let raf = 0;
  function measure() {
    raf = 0;
    const line = window.innerHeight * 0.55;
    let current = '';
    let progress = 0;
    for (const s of steps) {
      const r = s.getBoundingClientRect();
      if (r.top < line) {
        current = s.dataset.step || '';
        progress = Math.min(1, Math.max(0, (line - r.top) / Math.max(1, r.height)));
      }
    }
    const storyRect = story.getBoundingClientRect();
    if (storyRect.bottom < 0 || storyRect.top > window.innerHeight) return;
    if (!current) current = steps[0]?.dataset.step || '';
    enter(current);
    // 마감일 단계: 읽어 내려간 만큼 날짜를 하루하루 당긴다(스크롤을 올리면 되돌아감)
    if (current === 'deadline') showDue(Math.min(DUE_STEPS.length - 1, Math.floor(progress * DUE_STEPS.length * 1.1)));
  }
  const schedule = () => { if (!raf) raf = requestAnimationFrame(measure); };
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule, { passive: true });
  frame?.addEventListener('tidy-demo-ready', () => { active = ''; dueIndex = -1; schedule(); });
  schedule();

  // 범례 칩을 눌러도 그 단계로 바꿔 볼 수 있게
  dueItems.forEach((li, i) => {
    li.tabIndex = 0;
    li.setAttribute('role', 'button');
    const pick = () => { dueIndex = -1; showDue(i); };
    li.addEventListener('click', pick);
    li.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
  });

  // 직접 해 보기: 체험판이 알려 주는 과제 달성 신호로 체크 표시를 긋는다
  const done = new Set();
  frame?.addEventListener('tidy-demo', (/** @type {any} */ e) => {
    const d = e.detail;
    if (d?.event !== 'task' || active !== 'try') return;
    const li = tasks.find((t) => t.dataset.task === d.task);
    if (!li || done.has(d.task)) return;
    done.add(d.task);
    li.classList.add('is-done');
    if (done.size === tasks.length) story.querySelector('[data-tasks]')?.classList.add('is-all-done');
  });
}

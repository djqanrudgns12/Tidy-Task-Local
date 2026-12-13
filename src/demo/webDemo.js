// 랜딩페이지 체험판 진입점 — `vite build --mode web-demo`에서만 번들에 들어갑니다(src/main.js 분기).
// 랜딩이 <iframe src=".../demo/?demo=digital&theme=sage">처럼 불러 실제 앱 컴포넌트를 그대로 띄웁니다.
import { mount } from 'svelte';

/** 툴킷 창 이름 그대로 띄우는 체험(ToolkitApp이 창 이름으로 도구를 고릅니다). */
const TOOLKIT_DEMOS = new Set([
  'digital', 'analog', 'hourglass', 'stopwatch', 'clock', 'focus-bell', 'dice',
  'picker', 'picker-group', 'tournament', 'scoreboard-personal', 'scoreboard-group',
  'scoreboard-custom', 'thermometer', 'thermometer-display', 'dday', 'vote', 'seating',
  'noticeboard', 'roster', 'toolkit',
]);
/** 학급 명단이 있어야 바로 시작되는 도구 */
const NEEDS_CLASS = new Set(['picker', 'picker-group', 'vote', 'seating', 'roster', 'scoreboard-personal', 'thermometer']);
const SESSION_KEY = 'tidy-web-demo-session';

/**
 * Windows에서 "애니메이션 효과"를 끄면 브라우저가 prefers-reduced-motion: reduce를 알립니다.
 * 체험판은 사용자 결정(2026-12-14)으로 OS 설정과 상관없이 실제 앱의 전체 움직임을 보여 줍니다.
 * CSS 쪽은 빌드 때 바꾸고(scripts/web-demo), JS에서 묻는 matchMedia도 여기서 같은 답을 돌려줍니다.
 */
function forceFullMotion() {
  const native = window.matchMedia.bind(window);
  window.matchMedia = (query) => {
    const q = String(query);
    if (/prefers-reduced-motion\s*:\s*reduce/.test(q)) return native('not all');
    if (/prefers-reduced-motion\s*:\s*no-preference/.test(q)) return native('all');
    return native(q);
  };
}

/**
 * 같은 랜딩 방문(세션 값이 같음)에서는 상태를 이어 가고, 새 방문이면 체험 자료를 처음으로 되돌립니다.
 * @param {URLSearchParams} params
 */
function prepareSession(params) {
  const session = params.get('session') || '';
  let fresh = true;
  try {
    fresh = !session || localStorage.getItem(SESSION_KEY) !== session;
    if (fresh) {
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith('tidy-') || key.startsWith('meal-preview:')) localStorage.removeItem(key);
      }
      if (session) localStorage.setItem(SESSION_KEY, session);
    }
  } catch {
    // 저장소를 쓸 수 없는 브라우저(쿠키 차단)는 매번 처음 상태로 봅니다.
  }
  return fresh;
}

async function seedClassroom() {
  const { execute, readRoster } = await import('../lib/classroom/repository.js');
  const { DEMO_CLASS_NAME, DEMO_STUDENTS } = await import('./fixtures.js');
  let s = await readRoster();
  const existing = s.classes.find((c) => c.name === DEMO_CLASS_NAME);
  if (existing) {
    if (s.defaultClassId !== existing.id) await execute({ type: 'setDefault', classId: existing.id }, s.revision);
    return;
  }
  s = (await execute({ type: 'createClass', name: DEMO_CLASS_NAME }, s.revision)).snapshot;
  const cl = s.classes.at(-1);
  if (!cl) return;
  s = (await execute({
    type: 'saveStudents',
    classId: cl.id,
    students: DEMO_STUDENTS.map((name, i) => ({ id: null, number: i + 1, name, gender: i % 2 ? 'male' : 'female' })),
    deleteIds: [],
  }, s.revision)).snapshot;
  await execute({ type: 'setDefault', classId: cl.id }, s.revision);
}

/**
 * 툴킷 테마·다크 모드를 미리보기 저장소에 적습니다(툴킷 창이 바로 따라 바뀜).
 * @param {{ toolkitTheme?: string, dark?: boolean }} look
 */
async function applyToolkitLook(look) {
  const { patchSettings } = await import('../lib/toolkit/store.js');
  /** @type {Record<string, unknown>} */
  const patch = {};
  if (typeof look.toolkitTheme === 'string') patch.theme = look.toolkitTheme;
  if (typeof look.dark === 'boolean') patch.darkMode = look.dark;
  if (Object.keys(patch).length) await patchSettings('toolkit', patch);
}

/**
 * 랜딩(부모 창)과 주고받는 약속. 같은 출처에서 온 메시지만 받습니다.
 * @param {(data: any) => void} onLook
 */
function listenParent(onLook) {
  window.addEventListener('message', (event) => {
    if (event.origin !== location.origin) return;
    const data = event.data;
    if (!data || data.type !== 'tidy-demo:look') return;
    onLook(data);
  });
}

/**
 * @param {string} type
 * @param {Record<string, unknown>} [detail]
 */
function tellParent(type, detail = {}) {
  try {
    window.parent?.postMessage({ type, demo: document.documentElement.dataset.webDemo, ...detail }, location.origin);
  } catch {
    // 단독으로 연 체험판 페이지
  }
}

/** @param {HTMLElement} target */
export async function startWebDemo(target) {
  forceFullMotion();
  const params = new URLSearchParams(location.search);
  const demo = params.get('demo') || 'memo';
  document.documentElement.dataset.webDemo = demo;
  document.documentElement.lang = 'ko';
  prepareSession(params);

  if (demo === 'memo') {
    const { default: MemoDemo } = await import('./MemoDemo.svelte');
    const app = mount(MemoDemo, { target });
    tellParent('tidy-demo:ready');
    return app;
  }

  if (TOOLKIT_DEMOS.has(demo)) {
    const look = {
      toolkitTheme: params.get('tk') || undefined,
      dark: params.has('dark') ? params.get('dark') !== '0' : undefined,
    };
    await applyToolkitLook(look);
    if (NEEDS_CLASS.has(demo)) await seedClassroom().catch((error) => console.warn('가상 학급 준비 실패', error));
    listenParent((/** @type {any} */ data) => void applyToolkitLook(data));
    const { default: ToolkitApp } = await import('../components/toolkit/ToolkitApp.svelte');
    const app = mount(ToolkitApp, { target, props: { label: demo } });
    tellParent('tidy-demo:ready');
    return app;
  }

  if (demo === 'meal') {
    const { default: MealDesign } = await import('../components/meal/MealDesign.svelte');
    const app = mount(MealDesign, { target });
    tellParent('tidy-demo:ready');
    return app;
  }

  target.textContent = '알 수 없는 체험이에요.';
  return null;
}

export { listenParent, tellParent };

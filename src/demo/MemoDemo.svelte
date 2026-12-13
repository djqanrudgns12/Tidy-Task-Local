<script>
  // 랜딩페이지 체험판: 실제 메모 창(제목줄 · 툴바 · 할 일 · 마감된 일 · 메모)을 그대로 띄웁니다.
  // 왜 앱 컴포넌트를 직접 쓰는가: 랜딩용으로 다시 그린 흉내는 글꼴·크기·색·움직임이 앱과 달라
  // "앱처럼 보이지 않는다"는 문제가 있었습니다(2026-12-14). 저장은 메모리에서만 하고 Tauri 저장소는 건드리지 않습니다.
  import { onMount, tick } from 'svelte';
  import { scale } from 'svelte/transition';
  import { Check } from 'lucide-svelte';
  import { mockIPC, mockWindows } from '@tauri-apps/api/mocks';
  import { appState } from '../lib/appState.svelte.js';
  import MemoBody from '../components/MemoBody.svelte';
  import Titlebar from '../components/Titlebar.svelte';
  import MainToolbar from '../components/MainToolbar.svelte';
  import BulkSelectDock from '../components/todo/BulkSelectDock.svelte';
  import CalendarPanel from '../components/datePicker/CalendarPanel.svelte';
  import { getTidyTheme, TIDY_THEMES } from '../lib/themes.js';
  import { createMemoLayoutController } from '../lib/layout/memoLayoutController.js';
  import { resolveNotesPreference } from '../lib/layout/memoLayout.js';
  import { resolveTodoBadgeMetrics } from '../lib/todos/todoBadgeMetrics.js';
  import { todoBadgeFit } from '../lib/todos/todoBadgeFit.svelte.js';
  import { datePicker } from '../lib/datePicker/datePickerClient.svelte.js';
  import { calendarPalette, toStyleText } from '../lib/datePicker/palette.js';
  import { todayKey } from '../lib/dateUtils.js';
  import { DEMO_NOTES, dayFromToday, demoArchived, demoTodos } from './fixtures.js';
  import { listenParent, tellParent } from './webDemo.js';

  const params = new URLSearchParams(location.search);

  mockIPC((command) => {
    if (command.endsWith('get_all_webviews') || command.endsWith('get_all_windows')) return [];
    if (command.endsWith('is_fullscreen') || command.endsWith('is_maximized')) return false;
    return null;
  }, { shouldMockEvents: true });
  mockWindows('main');

  // 체험판에서는 디스크에 쓰지 않고, 새 창을 띄우는 동작은 짧은 안내로 대신합니다.
  appState.save = async () => {};
  appState.saveNow = async () => {};
  appState.spawnNewWindow = async () => appState.triggerToast('notice', '앱에서는 새 메모 창이 바로 열려요');
  appState.spawnTinyNote = async () => appState.triggerToast('notice', '앱에서는 Tiny Note가 바탕화면에 붙어요');
  // 랜딩의 "직접 해 보기" 과제(할 일 쓰기 · 마감일 고르기 · 지운 것 되돌리기)를 해냈는지 알립니다.
  // 앱 함수는 그대로 부르고 알림만 덧붙입니다 — 랜딩 장면이 보내는 명령은 이 함수들을 거치지 않으므로 사람의 조작만 셉니다.
  const appAddTodo = appState.addTodo.bind(appState);
  appState.addTodo = (/** @type {string} */ text, deadline = '') => {
    appAddTodo(text, deadline);
    tellParent('tidy-demo:event', { event: 'task', task: 'add' });
  };
  const appUndoDeletions = appState.undoRecentDeletions.bind(appState);
  appState.undoRecentDeletions = () => {
    const result = appUndoDeletions();
    if (result?.restored) tellParent('tidy-demo:event', { event: 'task', task: 'undo' });
    return result;
  };
  appState.uiFontSize = Number(params.get('ui-size')) || 10;
  appState.fontSize = Number(params.get('text-size')) || 10;
  appState.uiFontFamily = params.get('font') || '메이플스토리 L';
  appState.fontFamily = appState.uiFontFamily;
  appState.headerDesign = params.get('design') === 'classic' ? 'classic' : 'modern';
  appState.themeColor = params.get('theme') || 'amber';
  appState.isDarkMode = params.get('dark') === '1';
  appState.title = params.get('title') || '오늘 할 일';
  appState.isPinned = false;
  appState.todos = demoTodos();
  appState.archivedTodos = demoArchived();
  appState.notes = DEMO_NOTES;
  appState.notesPaneHeight = Number(params.get('notes')) || 120;
  appState.showArchived = params.get('archived') !== '0';
  appState.showNotes = params.get('notes-pane') !== '0';

  let windowEl = $state(/** @type {HTMLElement | null} */ (null));

  const controller = createMemoLayoutController({
    readNotesPreference: () => resolveNotesPreference(appState.notesPaneHeight, appState.notesHeight),
    commitNotesPreference: (px) => { appState.notesPaneHeight = px; },
    applyMinHeight: () => {},
    getWorkAreaHeight: () => Math.max(window.innerHeight, 600),
    headerSelector: '.main-header',
    getWindowRect: () => ({ top: 0, bottom: window.innerHeight }),
  });

  // 앱(App.svelte)이 창 맨 위에 거는 글꼴·크기·테마 변수와 같은 값을 겁니다.
  $effect(() => {
    const root = document.documentElement;
    const fontStack = (/** @type {string} */ name) => appState.allFonts.find((f) => f.name === name)?.family || '"Malgun Gothic", sans-serif';
    root.style.setProperty('--global-font-family', fontStack(appState.fontFamily));
    root.style.setProperty('--ui-font-family', fontStack(appState.uiFontFamily));
    root.style.setProperty('--global-font-size', `${appState.fontSize}pt`);
    root.style.setProperty('--ui-font-size', `${appState.uiFontSize}pt`);
    root.style.setProperty('--ui-font-scale', String((appState.uiFontSize || 10) / 10));
    const tb = resolveTodoBadgeMetrics(appState.uiFontSize || 10);
    root.style.setProperty('--tb-h', `${tb.heightPx}px`);
    root.style.setProperty('--tb-fs', `${tb.fontSizePx}px`);
    root.style.setProperty('--tb-icon', `${tb.iconSizePx}px`);
    root.style.setProperty('--tb-radius', `${tb.radiusPx}px`);
    root.style.setProperty('--tb-date-base-w', `${tb.slotWidthPx}px`);
    root.style.setProperty('--global-letter-spacing', `${appState.letterSpacing ?? 0}em`);
    document.body.style.setProperty('font-family', fontStack(appState.uiFontFamily), 'important');
    root.style.fontSize = `${appState.uiFontSize}pt`;
    const theme = (getTidyTheme(appState.themeColor) || getTidyTheme('amber') || TIDY_THEMES[0]).tidy;
    root.style.setProperty('--global-theme-color', appState.isDarkMode ? '#23272e' : theme.bg);
    root.style.setProperty('--global-section-bg', appState.isDarkMode ? '#2b3039' : theme.section);
    root.style.setProperty('--global-border-color', appState.isDarkMode ? 'rgba(255,255,255,.08)' : theme.border);
    root.style.colorScheme = appState.isDarkMode ? 'dark' : 'light';
    controller.requestRecomputeNextFrame();
  });

  // ── 마감일 달력: 앱에서는 별도 창(date-picker)으로 뜨지만, 브라우저에는 창이 없으므로
  //    같은 달력 카드(CalendarPanel)를 버튼 아래에 띄웁니다. 고른 날짜는 앱과 같은 onSelect로 넘깁니다.
  /** @type {{ key: string, top: number, left: number, value: string, onSelect: (v: string) => void } | null} */
  let picker = $state(null);
  const pickerStyle = $derived(`${toStyleText(calendarPalette(appState.themeColor, appState.isDarkMode))};font-family:var(--ui-font-family);font-size:${appState.uiFontSize}pt`);
  /** @type {any} */ (datePicker).open = async (/** @type {any} */ options) => {
    if (picker?.key === options.key) { closePicker(); return; }
    const rect = options.anchor.getBoundingClientRect();
    const width = 250;
    const left = Math.max(6, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 6));
    const below = rect.bottom + 6;
    const top = below + 290 > window.innerHeight ? Math.max(6, rect.top - 296) : below;
    datePicker.openKey = options.key;
    picker = { key: options.key, top, left, value: options.value || '', onSelect: options.onSelect };
    tellParent('tidy-demo:event', { event: 'picker-open' });
  };
  function closePicker() {
    picker = null;
    datePicker.openKey = null;
  }
  /** @param {string} key */
  function pick(key) {
    const current = picker;
    closePicker();
    current?.onSelect(key);
    tellParent('tidy-demo:event', { event: 'deadline-picked', value: key });
    if (key) tellParent('tidy-demo:event', { event: 'task', task: 'date' });
  }

  // 랜딩이 스크롤 장면에서 실제 창을 조종할 때 쓰는 약속(테마 바꾸기, 마감일 바꾸기 등).
  listenParent(async (/** @type {any} */ data) => {
    if (typeof data.theme === 'string' && getTidyTheme(data.theme)) appState.themeColor = data.theme;
    if (typeof data.dark === 'boolean') appState.isDarkMode = data.dark;
    if (data.design === 'modern' || data.design === 'classic') appState.headerDesign = data.design;
    if (typeof data.font === 'string' && appState.allFonts.some((f) => f.name === data.font)) {
      appState.uiFontFamily = data.font;
      appState.fontFamily = data.font;
    }
    if (data.deadline && typeof data.deadline.id === 'string' && Number.isFinite(data.deadline.days)) {
      appState.setTodoDeadline(data.deadline.id, dayFromToday(data.deadline.days));
    }
    // 장면 연출용 명령: 사람이 누르는 단추와 같은 appState 함수를 부릅니다(지우기 → 되돌리기 알림까지 실제와 같음).
    if (data.cmd === 'delete' && typeof data.id === 'string' && appState.todos.some((t) => t.id === data.id)) {
      appState.deleteTodo(data.id);
    }
    if (data.cmd === 'complete' && typeof data.id === 'string' && appState.todos.some((t) => t.id === data.id)) {
      appState.toggleTodo(data.id);
    }
    if (data.cmd === 'select' && Array.isArray(data.ids)) {
      const ids = data.ids.filter((/** @type {unknown} */ id) => typeof id === 'string' && appState.todos.some((t) => t.id === id));
      appState.isEditMode = ids.length > 0;
      appState.selectedTodoIds = ids;
    }
    if (data.reset) {
      appState.todos = demoTodos();
      appState.archivedTodos = demoArchived();
      appState.notes = DEMO_NOTES;
      appState.isEditMode = false;
      appState.selectedTodoIds = [];
      closePicker();
    }
    controller.markProgrammatic();
    await tick();
    controller.recompute();
  });

  onMount(() => {
    controller.noteGeometry({ y: 0, height: window.innerHeight });
    const onResize = () => {
      controller.markProgrammatic();
      controller.noteResized(window.innerHeight);
    };
    window.addEventListener('resize', onResize);
    /** @param {PointerEvent} e */
    const outside = (e) => {
      const el = /** @type {Element | null} */ (e.target);
      if (picker && el && !el.closest('.demo-picker') && !el.closest('[data-todo-deadline-btn]')) closePicker();
    };
    window.addEventListener('pointerdown', outside, true);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointerdown', outside, true);
      controller.destroy();
    };
  });

  /** 스플리터 끌기 — 체험판은 창 크기를 바꿀 수 없으므로 메모 높이만 조절합니다. @param {PointerEvent} e */
  function onsplitterdown(e) {
    const target = /** @type {HTMLElement} */ (e.currentTarget);
    target.setPointerCapture(e.pointerId);
    const startY = e.clientY;
    const startNotes = appState.notesPaneHeight || 120;
    const move = (/** @type {PointerEvent} */ ev) => {
      appState.notesPaneHeight = Math.max(70, Math.min(window.innerHeight * 0.55, startNotes - (ev.clientY - startY)));
      controller.markProgrammatic();
      controller.recompute();
    };
    const up = () => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
  }

  const today = todayKey();
</script>

<div class="demo-window" bind:this={windowEl} class:dark={appState.isDarkMode}>
  <Titlebar />
  <MainToolbar />
  {#if appState.isEditMode}
    {@const visibleSelectedCount = appState.filteredTodos.filter((t) => appState.selectedTodoIds.includes(t.id)).length}
    {@const bulkLayoutSignature = `${appState.filteredTodos.map((t) => `${t.id}:${t.deadline || ''}`).join('|')}#${todoBadgeFit.slotPx}`}
    <BulkSelectDock
      sortOrder={appState.sortOrder === 'desc' ? 'desc' : 'asc'}
      totalCount={appState.filteredTodos.length}
      {visibleSelectedCount}
      selectedCount={appState.selectedTodoIds.length}
      themeColor={appState.themeColor}
      dark={appState.isDarkMode}
      globalFontSizePt={appState.fontSize || 10}
      uiFontSizePt={appState.uiFontSize || 10}
      fontFamily={appState.fontFamily}
      uiFontFamily={appState.uiFontFamily}
      headerDesign={appState.headerDesign}
      layoutSignature={bulkLayoutSignature}
      dateSlotPx={todoBadgeFit.slotPx}
      frozen={appState.isUpdateFrozen}
      onToggleAll={() => (appState.selectedTodoIds.length > 0 ? appState.deselectAll() : appState.selectAll())}
      onToggleSort={() => appState.toggleDeadlineSort()}
      onArchive={() => {
        const n = appState.selectedTodoIds.length;
        if (!n) return;
        appState.triggerToast('notice', `${n}개를 보관함 카드로 넣었어요`);
      }}
      onDdayPointerDown={() => {}}
      onDdayClick={() => {
        const n = appState.selectedTodoIds.length;
        if (n) appState.triggerToast('notice', `${n}개를 D-Day로 고정했어요`);
      }}
      onComplete={() => appState.archiveSelected()}
      onDelete={() => appState.deleteSelected()}
    />
  {/if}
  <div class="demo-body">
    <MemoBody layout={controller} {onsplitterdown} />
  </div>

  {#if picker}
    <div class="demo-picker" style="top:{picker.top}px;left:{picker.left}px;{pickerStyle}" transition:scale={{ duration: 160, start: 0.94, opacity: 0 }}>
      <CalendarPanel
        value={picker.value}
        todayKey={today}
        onpick={pick}
        onclear={() => pick('')}
        onescape={closePicker}
      />
    </div>
  {/if}

  {#if appState.noticeToastMessage}
    <div class="demo-toast" transition:scale={{ duration: 300, start: 0.8, opacity: 0 }}>
      <div class="demo-toast-card" role="status"
        style="background-color:{appState.isDarkMode ? 'rgba(30, 41, 59, 0.96)' : 'rgba(255, 251, 235, 0.97)'};border-color:{appState.isDarkMode ? 'rgba(251, 191, 36, 0.35)' : 'rgba(217, 119, 6, 0.35)'};">
        <span class="demo-toast-icon" style="background-color:{appState.isDarkMode ? 'rgba(251, 191, 36, 0.2)' : 'rgba(217, 119, 6, 0.14)'};color:{appState.isDarkMode ? '#fbbf24' : '#b45309'};"><Check size={12} strokeWidth={3} /></span>
        <span class="demo-toast-text" style="color:{appState.isDarkMode ? '#fef3c7' : '#92400e'};">{appState.noticeToastMessage}</span>
      </div>
    </div>
  {/if}
</div>

<style>
  :global(html), :global(body), :global(#app) { margin: 0; width: 100%; height: 100%; overflow: hidden; background: var(--global-theme-color); }
  .demo-window {
    position: relative;
    height: 100vh;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background: var(--global-theme-color);
    font-family: var(--ui-font-family);
    font-size: var(--ui-font-size);
  }
  .demo-body { flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; }
  .demo-picker { position: fixed; z-index: 50; }
  .demo-toast { position: absolute; inset-inline: 0; top: 50%; transform: translateY(-50%); display: flex; justify-content: center; pointer-events: none; padding: 0 16px; z-index: 99999; }
  .demo-toast-card { display: flex; align-items: center; gap: 8px; padding: 10px 14px; border-radius: 18px; border: 1px solid; box-shadow: 0 10px 26px rgba(15, 23, 42, 0.18); backdrop-filter: blur(6px); max-width: 100%; }
  .demo-toast-icon { width: 20px; height: 20px; border-radius: 6px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
  .demo-toast-text { font-size: 11px; font-weight: 800; letter-spacing: -0.01em; line-height: 1.35; }
</style>

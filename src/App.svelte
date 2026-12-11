<script>
  // @ts-nocheck — 타입 주석이 아직 없는 기존 코드라 타입 검사에서 뺍니다. 고칠 때 JSDoc 타입을 붙이고 이 줄을 지워 주세요.
  import { applyHeaderDesignChoice } from './lib/headerDesign.js';
  import { onMount, onDestroy } from "svelte";
  import { slide, fade, scale } from "svelte/transition";
  import { Check, Flag } from "lucide-svelte";
  import { computeDdayCounter, formatDotDate, stripHtmlToTitle } from "./lib/dday/ddayModel.js";
  import { STABLE_MAX_PT } from "./lib/fontSize.js";
  import { formatDeadlineChip, resolveDeadlineTone } from "./lib/editor/richTextFormat.js";
  import { appState } from "./lib/appState.svelte.js";
  import { archiveState } from "./lib/archiveStore.svelte.js";
  import { planBulkDdayPin } from "./lib/dday/ddayActions.js";
  import { pickSelectedTodos, todoToArchiveNote } from "./lib/todos/todoArchive.js";
  import { describeArchiveResult, describeArchiveUndo } from "./lib/todos/bulkActions.js";
  import { resolveTodoBadgeMetrics } from "./lib/todos/todoBadgeMetrics.js";
  import { todoBadgeFit } from "./lib/todos/todoBadgeFit.svelte.js";
  import { datePicker } from "./lib/datePicker/datePickerClient.svelte.js";
  import { memoPickerAppearance } from "./lib/datePicker/memoAppearance.js";
  import { TINY_NOTE_MIN_WIDTH, TINY_NOTE_ROLLED_HEIGHT } from "./lib/tinyNoteWindow.js";
  import { getTidyTheme } from "./lib/themes.js";
  import { isDataWindowLabel } from "./lib/windows/windowLabels.js";
  import { hasWindowContent } from "./lib/storage/windowDataCodec.js";
  import { playChime } from "./lib/sound.js";
  import { ensureWindowOnScreen, getMonitorGeometries } from "./lib/windows/windowRegistry.js";
  import { resolveSavedPosition } from "./lib/windows/windowPlacement.js";
  import { UPDATE_NOTICE_WINDOW_LABEL } from "./lib/updateNotice.js";
  import { startStartupNotices, captureStartupProfile } from "./lib/startupNotices.js";
  import { createMemoLayoutController, connectMemoLayoutToWindow } from "./lib/layout/memoLayoutController.js";
  import { DEFAULT_NOTES_H, TODOS_MIN_H, resolveNotesPreference, splitterWindowHeight } from "./lib/layout/memoLayout.js";

  import Titlebar from "./components/Titlebar.svelte";
  import MainToolbar from "./components/MainToolbar.svelte";
  import BulkSelectDock from "./components/todo/BulkSelectDock.svelte";
  import BulkArchiveMenu from "./components/todo/BulkArchiveMenu.svelte";
  import MemoBody from "./components/MemoBody.svelte";
  import SettingsModal from "./components/SettingsModal.svelte";
  import FloatingRTE from "./components/FloatingRTE.svelte";
  import ReminderPopup from "./components/ReminderPopup.svelte";
  import StickerWindow from "./components/StickerWindow.svelte";
  import ArchiveWindow from "./components/ArchiveWindow.svelte";
  import UpdateBanner from "./components/UpdateBanner.svelte";
  import UpdateGuide from "./components/UpdateGuide.svelte";
  import UpdateInstallOverlay from "./components/UpdateInstallOverlay.svelte";
  import WindowRescue from "./components/WindowRescue.svelte";
  import { withTimeout } from "./lib/withTimeout.js";

  import { toggleMeal } from './lib/meal/mealWindows.js';
  import { DDAY_WIDGET_LABEL, openDdayWidget, toggleDdayWidget } from './lib/dday/ddayWidgetWindow.js';
  import { convertFileSrc, invoke } from "@tauri-apps/api/core";
  import { getCurrentWindow } from "@tauri-apps/api/window";
  import { ensureLaunchAtStartup } from "./lib/autostart.js";
  import {
    handleSettings,
    openArchiveWindow,
    toggleRemindersShared,
  } from "./lib/headerWindows.js";
  import {
    buildDdayBannerMeta,
    nextBannerToggleMode,
    rememberVisibleBannerMode,
  } from "./lib/windows/contextMenuLayout.js";
  import { APPEARANCE_CHANGED_EVENT, applySharedSettings } from "./lib/settings/settingsForm.js";
  import { listen, emit, emitTo } from "@tauri-apps/api/event";
  import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
  import { LazyStore } from "@tauri-apps/plugin-store";
  import { save as saveDialog, open as openDialog } from "@tauri-apps/plugin-dialog";
  import { writeTextFile, readTextFile } from "@tauri-apps/plugin-fs";
  import {
    PhysicalPosition,
    LogicalSize,
    LogicalPosition,
  } from "@tauri-apps/api/dpi";

  /** @type {(() => void) | undefined} */
  let unlistenHeaderDesign;
  let unlistenApplySettings,
    unlistenResetConfig,
    unlistenClose,
    unlistenMove,
    unlistenFocus,
    unlistenResize;

  // 데이터를 담는 창(main / note-* / tinynote-*)인지 판별합니다.
  // 설정·컨텍스트메뉴·환영 같은 임시 UI 창은 저장 플러시 대상이 아닙니다.
  // (판별 규칙은 appState와 똑같아야 하므로 windowLabels.js 한 곳을 공유합니다.)
  const isDataWindow = isDataWindowLabel;

  // ✨ [시작 멈춤 안내] (6.1.1) "내용을 불러오는 중..."이 이 시간보다 길면 [다시 불러오기]·[창 닫기]를 보여 줍니다.
  // 왜: 제목줄 없는 창이라 불러오기가 멈추면 사용자가 할 수 있는 일이 없었습니다.
  //   시작할 때 기다리는 IPC에는 시간 제한이 있어 보통은 이 안내 전에 본문이나 저장 잠금 화면으로 넘어갑니다.
  const BOOT_SLOW_NOTICE_MS = 15000;
  let bootSlow = $state(false);
  const bootSlowTimer = setTimeout(() => {
    if (!appState.isReady) bootSlow = true;
  }, BOOT_SLOW_NOTICE_MS);
  // 메인 창이 첫 실행 상태를 읽는 데 두는 시간 (넘기면 "모름"으로 보고 안내를 건너뜀)
  const STARTUP_PROFILE_TIMEOUT_MS = 8000;

  // ✨ [새로고침 단축키 막기] (6.1.1) F5 · Ctrl+R · Ctrl+Shift+R · Ctrl+F5
  // 왜: Tauri 2.10은 WebView2의 브라우저 단축키를 끄지 않아, 배포 앱에서도 이 키를 누르면 창 전체가 새로고침되었습니다.
  //   쓰던 중에 갑자기 "내용을 불러오는 중..."이 뜨고, 저장 대기 중이던 입력(최대 1초)과 되돌리기 기록이 사라졌습니다.
  //   메모 창에는 이 키를 쓰는 기능이 없으므로 막기만 합니다. 개발 중에는 새로고침이 필요하므로 그대로 둡니다.
  //   capture 단계: 편집기·입력칸이 이벤트 전파를 멈춰도 먼저 받습니다.
  //   e.code: 한글 입력 상태에서는 Ctrl+R의 key가 'ㄱ'으로 들어옵니다.
  /** @param {KeyboardEvent} e */
  function blockReloadShortcut(e) {
    const isReload = e.key === "F5"
      || ((e.ctrlKey || e.metaKey) && !e.altKey && (e.code === "KeyR" || e.key === "r" || e.key === "R"));
    if (isReload) e.preventDefault();
  }
  if (!import.meta.env.DEV) {
    window.addEventListener("keydown", blockReloadShortcut, { capture: true });
  }

  // 본문을 그리다 오류가 나면(<svelte:boundary>) 콘솔에 남깁니다. 화면은 WindowRescue가 맡습니다.
  /** @param {unknown} error */
  function reportRenderError(error) {
    console.error(`🛑 [${getCurrentWindow().label}] 메모 창 화면을 그리지 못했습니다:`, error);
  }

  // 창이 백그라운드로 가거나 언로드될 때 예약된 저장을 즉시 확정합니다.
  function handleVisibilityFlush(e) {
    if (!isDataWindow(getCurrentWindow().label)) return;

    // 웹뷰가 사라지는 마지막 순간(pagehide)에는 무조건 기록합니다.
    if (e?.type === "pagehide") {
      appState.flushPendingSaves(true);
      return;
    }
    // 단순히 다른 창으로 넘어간 경우엔 "예약된 저장이 있을 때만" 기록합니다.
    if (document.visibilityState !== "visible") {
      appState.flushPendingSaves();
    }
  }

  let isFirstLoad = true;
  let showDeleteModal = $state(false);

  import {
    applyEditorContextFormat,
    captureEditorContext,
    runEditorContextAction,
  } from './lib/windows/editorContext.js';
  let contextEditor = null;
  let contextTodoId = null;
  let contextDdayId = null;
  let contextType = 'bar';
  let contextToken = '';
  let contextSessionDirty = false;
  let contextHistoryTimer = null;
  /** @type {'single' | 'bento'} */
  let lastVisibleBannerMode = 'single';
  let unlistenCtxAction;
  let unlistenCtxLiveAction;

  /** @param {string | null} todoId */
  function buildTodoMetaById(todoId) {
    const todo = todoId ? appState.todos.find((t) => t.id === todoId) : null;
    if (!todo) return null;
    const linked = appState.findActiveDdayForTodo(todo.id);
    return {
      id: todo.id,
      titlePreview: stripHtmlToTitle(todo.text, 24),
      hasDeadline: Boolean(todo.deadline),
      deadlineLabel: formatDotDate(todo.deadline) || '',
      deadlineChip: formatDeadlineChip(todo.deadline),
      deadlineTone: resolveDeadlineTone(todo.deadline),
      linkedDdayId: linked?.id || null,
      linkedCounter: linked ? computeDdayCounter(linked, appState.todayKey).label : '',
    };
  }

  /** @param {string | null} ddayId */
  function buildDdayBannerMetaById(ddayId) {
    const item = ddayId ? appState.activeDdays.find((d) => d.id === ddayId) : null;
    if (!item) return null;
    return buildDdayBannerMeta(item, {
      todayKey: appState.todayKey,
      accent: appState.getThemeAccentColor(),
      bannerMode: appState.ddayBannerMode,
      bannerCount: appState.bannerDdays.length,
    });
  }

  /** @param {MouseEvent} e */
  function captureDdayBannerMeta(e) {
    const isTiny = getCurrentWindow().label.startsWith('tinynote-');
    if (isTiny || !(e.target instanceof Element)) {
      contextDdayId = null;
      return null;
    }
    const direct = e.target.closest('[data-dday-id][data-dday-surface]');
    const surface = !direct ? e.target.closest('[data-dday-surface="banner"]') : null;
    const rawId =
      direct?.getAttribute('data-dday-id')
      || surface?.getAttribute('data-dday-fallback-id')
      || null;
    const meta = buildDdayBannerMetaById(rawId);
    contextDdayId = meta ? meta.id : null;
    return meta;
  }

  /** @param {MouseEvent} e */
  function captureTodoMeta(e) {
    const isTiny = getCurrentWindow().label.startsWith('tinynote-');
    const row = !isTiny && e.target instanceof Element ? e.target.closest('.todo-row[data-todo-id]') : null;
    const rawId = row?.getAttribute('data-todo-id') || null;
    const meta = buildTodoMetaById(rawId);
    contextTodoId = meta ? meta.id : null;
    return meta;
  }
  import { showNoteContextMenu } from './lib/windows/noteContextMenu.js';

  async function handleBarContextMenu(e) {
    if (!isDataWindow(getCurrentWindow().label)) return;
    if (appState.isUpdateFrozen) return;

    e.preventDefault();
    // 우클릭 메뉴가 열릴 때 FloatingRTE와 겹치지 않도록 즉시 숨깁니다.
    window.dispatchEvent(new CustomEvent('tidy-context-menu-open'));

    if (contextHistoryTimer) {
      clearTimeout(contextHistoryTimer);
      contextHistoryTimer = null;
      appState.pushToHistory();
    }

    const isTiny = getCurrentWindow().label.startsWith('tinynote-');
    const ddayBannerMeta = captureDdayBannerMeta(e);
    if (ddayBannerMeta) {
      contextEditor = null;
      contextTodoId = null;
    } else {
      contextEditor = captureEditorContext(e.target, appState.allFonts, {
        fontFamily: appState.fontFamily,
        fontSize: appState.fontSize,
      });
    }
    const todoMeta = ddayBannerMeta ? null : captureTodoMeta(e);
    const type = isTiny ? 'tiny' : ddayBannerMeta ? 'dday-banner' : todoMeta ? 'todo' : contextEditor ? 'text' : 'bar';
    const isRichTextEditor = Boolean(
      contextEditor
      && !(contextEditor.editor instanceof HTMLInputElement || contextEditor.editor instanceof HTMLTextAreaElement)
    );
    lastVisibleBannerMode = rememberVisibleBannerMode(appState.ddayBannerMode, lastVisibleBannerMode);
    contextType = type;
    contextToken = crypto.randomUUID();
    contextSessionDirty = false;

    // 메뉴를 띄울 화면 좌표를 "물리 픽셀"로 계산합니다.
    // 왜: 배율이 다른 모니터에서는 논리 좌표의 기준이 창마다 달라, 메뉴가 엉뚱한 곳(화면 밖)에 떴습니다.
    const [scaleFactor, pos, mealWin, ddayWidgetWin] = await Promise.all([
      getCurrentWindow().scaleFactor(),
      getCurrentWindow().innerPosition(),
      type === 'bar' ? WebviewWindow.getByLabel('meal').catch(() => null) : Promise.resolve(null),
      type === 'dday-banner' || (type === 'todo' && Boolean(todoMeta?.linkedDdayId))
        ? WebviewWindow.getByLabel(DDAY_WIDGET_LABEL).catch(() => null)
        : Promise.resolve(null),
    ]);
    const anchor = !e.clientX && !e.clientY && e.target instanceof Element ? e.target.getBoundingClientRect() : null;
    const screenX = Math.round(pos.x + (anchor ? anchor.left + 8 : e.clientX) * scaleFactor);
    const screenY = Math.round(pos.y + (anchor ? anchor.top + 24 : e.clientY) * scaleFactor);

    try {
      await showNoteContextMenu({
        x: screenX,
        y: screenY,
        type: type,
        token: contextToken,
        // 우클릭 메뉴가 쓰는 설정값만 보냅니다. (예전에는 할 일 전체를 깊은 복사해 매번 전송했습니다)
        state: {
          themeColor: appState.themeColor,
          isDarkMode: appState.isDarkMode,
          uiFontFamily: appState.uiFontFamily,
          uiFontSize: appState.uiFontSize,
          showArchived: appState.showArchived,
          showNotes: appState.showNotes,
          showReminders: appState.showReminders,
          isEditMode: appState.isEditMode,
          isPinned: appState.isPinned,
          isRolledUp: appState.isRolledUp,
          isFullscreen: appState.isFullscreen,
          hasEditor: !!contextEditor,
          isRichTextEditor,
          hasSelection: !!contextEditor?.hasSelection,
          selectionFormat: contextEditor?.selectionFormat || null,
          fonts: appState.allFonts.map((f) => ({ name: f.name, family: f.family })),
          maxFontPt: isTiny ? Infinity : STABLE_MAX_PT,
          canUndo: appState.canUndo,
          canRedo: appState.canRedo,
          activeDdayCount: appState.activeDdays.length,
          bannerDdayCount: appState.bannerDdays.length,
          ddayBannerMode: appState.ddayBannerMode,
          mealOpen: Boolean(mealWin),
          ddayWidgetOpen: Boolean(ddayWidgetWin),
          todoMeta,
          ddayBannerMeta,
        },
        requester: getCurrentWindow().label
      });
    } catch (error) {
      console.error('[ContextMenu] 메뉴를 열지 못했습니다:', error);
    }
  }

  // ✨ 내부 스플리터 드래그 상태 (끄는 동안만 값이 있음)
  /** @type {{ startY: number, targetY: number, startWindowH: number, startWindowW: number, startTodosH: number, lastH: number, frame: number } | null} */
  let splitterDrag = null;

  let resizeSaveTimeout = null;
  // onMount 안쪽에서만 선언돼 있어서 onDestroy에서 참조 시 에러가 나던 변수를 위로 끌어올립니다.
  let moveSaveTimeout = null;
  /** @type {(() => void) | null} */
  let disconnectMemoLayout = null;
  let layoutDestroyed = false;

  // 저장된 창 크기를 화면 안으로 되돌릴 때의 최소 높이(제목줄·툴바 + 할 일 최소)
  const CHROME_MIN_H = 210;

  // ── 메모 창 세로 배치 ──
  // 할 일·마감된 일·중요한 일 메모의 높이는 모두 layout/memoLayout.js 규칙 하나가 정합니다.
  // (위쪽 테두리·스플리터 = 할 일만, 아래쪽 테두리 = 메모 빈 곳 → 할 일 빈 곳 → …, 창 최소 높이도 같은 규칙)
  // 예전처럼 여기서 notesHeight를 직접 더하고 빼거나 CSS min/max-height로 높이를 정하지 마세요.
  // 영역 마크업과 내용 측정은 components/MemoBody.svelte에 있습니다.
  const memoLayout = createMemoLayoutController({
    readNotesPreference: () => resolveNotesPreference(appState.notesPaneHeight, appState.notesHeight),
    commitNotesPreference: (px) => {
      if (appState.notesPaneHeight === px) return;
      appState.notesPaneHeight = px;
      appState.save();
    },
    applyMinHeight: (minH) => {
      if (!isLayoutManagedWindow()) return;
      getCurrentWindow().setMinSize(new LogicalSize(280, minH)).catch(() => {});
    },
    getWorkAreaHeight,
    isProgrammaticResize: () => appState.isProgrammaticResize,
    headerSelector: ".main-header",
  });

  // 이 배치를 쓰는 창(일반 메모 창)인지. Tiny Note·보조 창은 자기 배치를 따로 가집니다.
  function isLayoutManagedWindow() {
    const label = getCurrentWindow().label;
    return label === "main" || label.startsWith("note-");
  }

  // 작업 표시줄을 제외한 화면 세로/가로 크기. 값이 이상하면 안전한 기본값을 씁니다.
  function getWorkAreaHeight() {
    const h = window.screen?.availHeight;
    return typeof h === "number" && h > 200 ? h : 900;
  }
  function getWorkAreaWidth() {
    const w = window.screen?.availWidth;
    return typeof w === "number" && w > 200 ? w : 1600;
  }

  // 안전 클램프: 저장된 창 크기가 현재 모니터보다 크면 화면 안으로 되돌립니다.
  // 왜: 큰 모니터에서 쓰던 크기가 노트북에서 그대로 복원되면 창이 화면을 벗어나
  //     테두리를 잡을 수 없어 크기 조절 자체가 불가능해집니다.
  function clampSizeToScreen(w, h) {
    const maxW = Math.max(280, getWorkAreaWidth() - 20);
    const maxH = Math.max(CHROME_MIN_H, getWorkAreaHeight() - 20);
    return {
      w: Math.min(Math.round(w), maxW),
      h: Math.min(Math.round(h), maxH),
    };
  }

  // ─── 0. 위쪽 테두리 더블클릭 → 세로 최대화 토글 ───
  // 왜: Windows 기본 동작에서 아래쪽 테두리 더블클릭은 세로 스냅이 되지만,
  //     decorations:false 앱에서는 위쪽 테두리에 Titlebar가 덮여있어 동작하지 않습니다.
  async function handleTopEdgeDblClick() {
    const win = getCurrentWindow();
    // 전체화면이나 롤업 상태에서는 무시
    if (appState.isFullscreen) return;
    if (appState.isRolledUp) return;

    try {
      const monitor = await win.currentMonitor();
      if (!monitor) return;

      const factor = await win.scaleFactor();
      // 모니터 작업영역 (작업 표시줄 제외)을 Logical 단위로 변환
      const monitorPos = {
        x: monitor.position.x / factor,
        y: monitor.position.y / factor
      };
      
      // ✨ [TCREI] 프로그래매틱 리사이즈 락 온: 브라우저 resize 이벤트가 스냅을 해제하지 못하게 방어
      appState.isProgrammaticResize = true;

      if (!appState.isVerticalSnapped) {
        // ── 세로 스냅 진입: 현재 Y좌표와 높이를 백업 후 세로 최대화 ──
        const pos = await win.outerPosition();
        const logicalPos = pos.toLogical(factor);
        const size = await win.innerSize();
        const logicalSize = size.toLogical(factor);

        appState.preSnapPosY = logicalPos.y;
        appState.preSnapHeight = logicalSize.height;
        appState.isVerticalSnapped = true;

        // 너비(X좌표)는 유지, Y를 모니터 상단으로 이동, 높이를 작업영역(window.screen.availHeight) 전체로
        await win.setPosition(new LogicalPosition(
          Math.round(logicalPos.x),
          Math.round(monitorPos.y)
        ));
        await win.setSize(new LogicalSize(
          Math.round(logicalSize.width),
          Math.round(window.screen.availHeight) // ✨ 네이티브 OS 핏 (작업표시줄 보호)
        ));
      } else {
        // ── 세로 스냅 해제: 백업된 원래 Y좌표와 높이로 복원 ──
        appState.isVerticalSnapped = false;

        const size = await win.innerSize();
        const logicalSize = size.toLogical(factor);

        if (appState.preSnapPosY !== null) {
          const pos = await win.outerPosition();
          const logicalPos = pos.toLogical(factor);
          await win.setPosition(new LogicalPosition(
            Math.round(logicalPos.x),
            Math.round(appState.preSnapPosY)
          ));
        }
        if (appState.preSnapHeight !== null) {
          await win.setSize(new LogicalSize(
            Math.round(logicalSize.width),
            Math.round(appState.preSnapHeight)
          ));
        }

        appState.preSnapPosY = null;
        appState.preSnapHeight = null;
      }

      // 변경된 크기/위치를 즉시 상태에 반영 후 저장
      const updatedSize = await win.innerSize();
      const updatedPos = await win.outerPosition();
      const updatedLogicalSize = updatedSize.toLogical(factor);
      appState.windowWidth = updatedLogicalSize.width;
      appState.windowHeight = updatedLogicalSize.height;
      appState.rememberWindowPosition(updatedPos, factor);
      appState.saveNow();

      // ✨ [TCREI] 락 오프 (이벤트 루프 대기를 위해 setTimeout 활용)
      setTimeout(() => { appState.isProgrammaticResize = false; }, 300);
    } catch (e) {
      console.warn("세로 스냅 처리 오류:", e);
      appState.isProgrammaticResize = false;
    }
  }

  // ─── 1. 창 크기 저장 ───
  // 영역 높이 배분은 여기서 하지 않습니다(layout/memoLayoutController.js가 창 이벤트로 직접 처리).
  // 이 처리기는 창 크기를 기억하고, 사용자가 높이를 바꾸면 세로 스냅을 푸는 일만 합니다.
  function handleDdayBannerLayout() {
    if (!isLayoutManagedWindow()) return;
    memoLayout.markProgrammatic();
    memoLayout.recompute();
  }

  function handleBrowserResize() {
    // 최소화하면 창 안쪽 크기가 0으로 보고됩니다. 이 값을 저장하면 다음 실행 때 창 크기가 0이 됩니다.
    if (window.innerWidth <= 0 || window.innerHeight <= 0) return;
    // ✨ [TCREI: Persistence] 전체화면일 때는 크기 업데이트를 건너뜁니다.
    // 왜: 전체화면 진입 전 저장해둔 원래 창 크기(windowWidth/Height)를 보존하기 위함입니다.
    //     방어하지 않으면 모니터 해상도(1920×1080 등)가 일반 창 크기로 덮어쓰여집니다.
    if (appState.isFullscreen) return;

    // ✨ [세로 스냅 자동 해제] 사용자가 수동으로 창 "높이"를 드래그하면 세로 스냅 상태를 해제합니다.
    // 왜: 너비(Width)만 조절할 때는 네이티브 OS처럼 세로 스냅 상태가 유지되어야 완벽합니다.
    if (appState.isVerticalSnapped && !appState.isProgrammaticResize) {
      // 현재 높이가 최대 가용 높이(작업표시줄 제외)와 달라졌다면 수동으로 높이를 변경한 것입니다. (DPI 오차 5px 허용)
      if (Math.abs(window.innerHeight - window.screen.availHeight) > 5) {
        appState.isVerticalSnapped = false;
        appState.preSnapPosY = null;
        appState.preSnapHeight = null;
      }
    }

    appState.windowWidth = window.innerWidth;
    appState.windowHeight = window.innerHeight;

    if (resizeSaveTimeout) clearTimeout(resizeSaveTimeout);
    resizeSaveTimeout = setTimeout(() => {
      appState.save();
    }, 300);
  }

  // 글자 크기·글꼴이 바뀌면 메모 최소 높이(머리글 + 두 줄)와 목록 높이가 바뀝니다.
  // CSS 변수가 적용된 다음 프레임에 다시 잽니다.
  $effect(() => {
    if (!appState.isReady) return;
    void [appState.fontSize, appState.uiFontSize, appState.fontFamily, appState.uiFontFamily, appState.letterSpacing, appState.headerDesign];
    memoLayout.requestRecomputeNextFrame();
  });

  // ─── 2. 스플리터 ───
  // 스플리터는 "할 일 높이"만 바꿉니다. 마감된 일·메모는 그대로 두고 창이 그만큼 아래로 늘고 줄어듭니다.
  // 할 일은 최소(TODOS_MIN_H) 아래로 줄지 않습니다. 끄는 동안의 창 크기 변화는 배치 컨트롤러가
  // "사용자의 아래쪽 끌기"가 아니라 hold로 처리하므로 메모·마감된 일이 흔들리지 않습니다.
  function startSplitterDrag(e) {
    if (e.button !== 0 || splitterDrag) return;
    e.preventDefault();

    const startTodosH = memoLayout.beginSplitterDrag();
    splitterDrag = {
      startY: e.screenY,
      targetY: e.screenY,
      startWindowH: window.innerHeight,
      startWindowW: window.innerWidth,
      startTodosH: startTodosH ?? TODOS_MIN_H,
      lastH: window.innerHeight,
      frame: 0,
    };

    e.currentTarget.setPointerCapture(e.pointerId);
    window.addEventListener("pointermove", onSplitterDrag);
    window.addEventListener("pointerup", endSplitterDrag);
    window.addEventListener("pointercancel", endSplitterDrag);
    window.addEventListener("blur", endSplitterDrag);
    document.body.style.cursor = "row-resize";
  }

  function onSplitterDrag(e) {
    if (!splitterDrag) return;
    splitterDrag.targetY = e.screenY;
    if (splitterDrag.frame) return;
    // 포인터 이동은 화면 갱신보다 자주 오므로 한 프레임에 한 번만 창 크기를 바꿉니다.
    splitterDrag.frame = requestAnimationFrame(() => {
      const drag = splitterDrag;
      if (!drag) return;
      drag.frame = 0;
      const nextH = splitterWindowHeight({
        startWindowH: drag.startWindowH,
        startTodosH: drag.startTodosH,
        todosMin: TODOS_MIN_H,
        pointerDelta: drag.targetY - drag.startY,
        maxWindowH: getWorkAreaHeight(),
      });
      if (nextH === drag.lastH) return;
      drag.lastH = nextH;
      getCurrentWindow().setSize(new LogicalSize(drag.startWindowW, nextH)).catch(() => {});
    });
  }

  function endSplitterDrag(e) {
    if (!splitterDrag) return;
    if (splitterDrag.frame) cancelAnimationFrame(splitterDrag.frame);
    splitterDrag = null;
    memoLayout.endSplitterDrag();
    window.removeEventListener("pointermove", onSplitterDrag);
    window.removeEventListener("pointerup", endSplitterDrag);
    window.removeEventListener("pointercancel", endSplitterDrag);
    window.removeEventListener("blur", endSplitterDrag);
    document.body.style.cursor = "";

    if (e?.currentTarget?.releasePointerCapture) {
      try { e.currentTarget.releasePointerCapture(e.pointerId); } catch (err) {}
    }

    const win = getCurrentWindow();
    win
      .innerSize()
      .then(async (size) => {
        const logical = size.toLogical(await win.scaleFactor());
        appState.windowHeight = logical.height;
        appState.windowWidth = logical.width;
        appState.saveNow();
      })
      .catch(() => {
        appState.windowHeight = window.innerHeight;
        appState.windowWidth = window.innerWidth;
        appState.saveNow();
      });
  }

  function applyCSSVars() {
    const root = document.documentElement;

    const getFamily = (name) => {
      const found = appState.allFonts.find((f) => f.name === name);
      return found ? found.family : '"Gulim", sans-serif';
    };

    const realGlobalFont = getFamily(appState.fontFamily || "메이플스토리 L");
    const realUiFont = getFamily(appState.uiFontFamily || "메이플스토리 L");

    root.style.setProperty("--global-font-family", realGlobalFont);
    root.style.setProperty("--ui-font-family", realUiFont);
    root.style.setProperty(
      "--global-font-size",
      `${appState.fontSize || 10}pt`,
    );
    root.style.setProperty("--ui-font-size", `${appState.uiFontSize || 10}pt`);
    // 기본 크기(10pt)에 대한 배율. px로 디자인된 조각(D-Day 배너·머리 칩 등)이 calc(px * 배율)로
    // 화면 글자 크기를 따라가게 합니다. (CSS는 길이끼리 나눌 수 없어 숫자 배율을 따로 둡니다)
    root.style.setProperty("--ui-font-scale", String((appState.uiFontSize || 10) / 10));
    const tb = resolveTodoBadgeMetrics(appState.uiFontSize || 10);
    root.style.setProperty("--tb-h", `${tb.heightPx}px`);
    root.style.setProperty("--tb-fs", `${tb.fontSizePx}px`);
    root.style.setProperty("--tb-icon", `${tb.iconSizePx}px`);
    root.style.setProperty("--tb-radius", `${tb.radiusPx}px`);
    root.style.setProperty("--tb-date-base-w", `${tb.slotWidthPx}px`);
    root.style.setProperty("--global-letter-spacing", `${appState.letterSpacing ?? 0}em`);

    const theme = getTidyTheme(appState.themeColor).tidy;
    if (!appState.isDarkMode) {
      root.style.setProperty("--global-theme-color", theme.bg);
      root.style.setProperty("--global-section-bg", theme.section);
      root.style.setProperty("--global-border-color", theme.border);
    } else {
      // ✨ [다크모드 재설계] One Dark 스타일: 명도를 높여 장시간 사용 시 눈 피로 최소화
      root.style.setProperty("--global-theme-color", "#23272e");
      root.style.setProperty("--global-section-bg", "#2b3039");
      root.style.setProperty("--global-border-color", "rgba(255,255,255,0.08)");
    }

    document.body.style.setProperty("font-family", realUiFont, "important");
    root.style.fontSize = `${appState.uiFontSize || 10}pt`;
  }

  onMount(async () => {
    // 🚨 [TCREI: Integrity] 아카이브 창은 자체 archiveStore만 사용하므로
    // appState.init()을 호출하면 windowLabel="archive"가 되어
    // performSave()가 "archive" 키에 유령 데이터를 생성합니다. 이를 방지합니다.
    const _label = getCurrentWindow().label;
    if (_label === 'archive' || _label === UPDATE_NOTICE_WINDOW_LABEL) return;

    // ✨ [표시 보장] 시작 과정 어디에서 오류가 나더라도 데이터 창은 몇 초 안에 반드시 화면에 나타나게 합니다.
    // 왜: 창은 숨긴 채 만들어지고 아래 코드가 위치를 맞춘 뒤 직접 보여 주는데, 중간에 예외가 나면
    //     창이 숨은 채로 남아 "메모가 사라졌다"처럼 보였습니다. 이미 보이는 창에 show()를 다시 불러도 영향이 없습니다.
    if (isDataWindow(_label)) {
      setTimeout(() => {
        getCurrentWindow().show().catch(() => {});
      }, 4000);
    }

    // 메모 기본값을 저장하기 전에 기존 설치인지 판정합니다.
    // 시간 제한(6.1.1): 여기서 멈추면 appState.init()이 시작조차 못 해 창이 로딩 화면에 멈춥니다.
    const startupProfile = _label === 'main'
      ? await withTimeout(captureStartupProfile(), STARTUP_PROFILE_TIMEOUT_MS, '첫 실행 상태 읽기').catch(error => {
          console.warn('첫 실행 상태를 읽지 못했습니다:', error);
          return null;
        })
      : null;
    await appState.init();
    applyCSSVars();

    const currentWindow = getCurrentWindow();

    // ✨ 메인 창 최초 실행 시진 레모 탄산 시작음 (1회만)
    if (currentWindow.label === 'main' && !appState.globalMuteSound) {
      playChime('start');
    }

    // 공지 대기는 메인 창 복원과 분리해 앱 사용을 막지 않습니다.
    if (currentWindow.label === "main" && appState._hydrated) {
      void startStartupNotices(startupProfile);
    }

    const isValidPos = (val) =>
      val !== null &&
      val !== undefined &&
      !isNaN(val) &&
      typeof val === "number";

    const isVisiblePos = 
      (val) => isValidPos(val) && val > -10000 && val < 20000;
    const isValidSize = (val) => isValidPos(val) && val > 0;

    if (currentWindow.label !== "settings") {
      // 아래의 위치·크기 복원이 만드는 창 크기 변화는 사용자의 끌기가 아닙니다.
      memoLayout.markProgrammatic(1500);
      // ✨ [TCREI: Persistence] 전체화면 상태 복원
      // 왜 크기/위치를 먼저 설정하는가: setFullscreen(true) 직전의 크기를 OS가 "이전 크기"로 기억합니다.
      // 이렇게 해야 앱 재시작 후 전체화면을 해제할 때 저장된 크기로 정확히 돌아갑니다.
      // ✨ [위치 복원 · 화면 밖 방지] (windows/windowPlacement.js)
      // 저장된 좌표를 "지금 연결된 모니터" 기준으로 해석해 물리 좌표로 옮깁니다.
      // 왜: 배율이 다른 모니터(예: 200% + 100%)를 함께 쓰면 논리 좌표를 그대로 되돌릴 때 좌표가 배율만큼
      //     커져 창이 화면 밖에 놓였습니다. 해석할 수 없으면(모니터 분리 등) 기본 위치에 둔 뒤,
      //     크기까지 맞춘 다음 "제목줄이 화면 안에 보이는지" 검사해 필요하면 주 모니터 가운데로 옮깁니다.
      const monitors = await getMonitorGeometries();
      const savedPosition = resolveSavedPosition({
        physicalX: appState.windowPhysX,
        physicalY: appState.windowPhysY,
        logicalX: appState.windowPosX,
        logicalY: appState.windowPosY,
        width: appState.windowWidth,
        height: appState.windowHeight,
      }, monitors);

      if (appState.isFullscreen) {
        // 1단계: 전체화면 진입 전의 크기/위치를 먼저 설정
        if (savedPosition) {
          try {
            await currentWindow.setPosition(new PhysicalPosition(savedPosition.x, savedPosition.y));
          } catch (e) {}
        }
        if (isValidSize(appState.windowWidth) && isValidSize(appState.windowHeight)) {
          try {
            await currentWindow.setSize(
              new LogicalSize(
                Math.round(appState.windowWidth),
                Math.round(appState.windowHeight),
              ),
            );
          } catch (e) {}
        }
        // 전체화면은 "창이 놓인 모니터"에서 켜지므로, 화면 밖이면 먼저 보이는 곳으로 옮깁니다.
        await ensureWindowOnScreen(currentWindow, monitors);
        // 2단계: 그 후 전체화면 진입 → OS가 위의 크기를 "이전 크기"로 기억
        try {
          await currentWindow.setFullscreen(true);
        } catch (e) {
          console.warn("전체화면 복원 실패:", e);
        }
      } else {
        // 일반 상태: 기존 위치/크기 복원 로직 (기존 코드 완전 보존)
        if (savedPosition) {
          try {
            await currentWindow.setPosition(new PhysicalPosition(savedPosition.x, savedPosition.y));
          } catch (e) {
            console.warn("위치 복원 실패:", e);
          }
        }

        if (
          isValidSize(appState.windowWidth) &&
          isValidSize(appState.windowHeight)
        ) {
          try {
            // ✨ [TCREI: Integrity] 롤업 상태인 Tiny Note는 높이를 35로 강제 고정하여 레이아웃 경합으로 인한 빈 공간 발생을 완벽 방지
            // 저장된 크기를 현재 모니터 작업영역 안으로 먼저 가둡니다.
            const safe = clampSizeToScreen(appState.windowWidth, appState.windowHeight);
            let restoreWidth = safe.w;
            let restoreHeight = safe.h;
            if (appState.isRolledUp && currentWindow.label.startsWith("tinynote-")) {
              restoreHeight = 35;
            }

            await currentWindow.setSize(
              new LogicalSize(restoreWidth, restoreHeight),
            );

            // 클램프로 값이 줄어들었다면 상태에도 반영해 다음 실행부터 정상값이 되도록 합니다.
            if (!appState.isRolledUp) {
              appState.windowWidth = restoreWidth;
              appState.windowHeight = restoreHeight;
            }
          } catch (e) {
            console.warn("크기 복원 실패:", e);
          }
        }

        // 크기까지 적용한 뒤, 최종 위치가 화면 안인지 확인합니다.
        await ensureWindowOnScreen(currentWindow, monitors);
      }

      setTimeout(async () => {
        try {
          await currentWindow.show();
          await currentWindow.setFocus();
        } catch (e) {}
      }, 50);

      // Tiny Note는 스냅과 위치 저장을 StickerWindow의 단일 네이티브 리스너가 담당합니다.
      if (!currentWindow.label.startsWith("tinynote-")) {
        try {
          unlistenMove = await currentWindow.onMoved(async (event) => {
            if (
              event.payload &&
              typeof event.payload.x === "number" &&
              typeof event.payload.y === "number"
            ) {
              try {
                if 
                  (event.payload.x <= -10000 || event.payload.y <= -10000) return;
                const scale = await currentWindow.scaleFactor();
                // 이벤트 값(물리 좌표)을 그대로 기억하고, 논리 좌표도 함께 남깁니다.
                appState.rememberWindowPosition(event.payload, scale);

                if (moveSaveTimeout) clearTimeout(moveSaveTimeout);
                moveSaveTimeout = setTimeout(() => {
                  appState.save();
                }, 300);
              } catch (e) {}
            }
          });
        } catch (e) {}
      }

      if (isLayoutManagedWindow()) {
        window.addEventListener("resize", handleBrowserResize);
        window.addEventListener("tidy-dday-banner-layout", handleDdayBannerLayout);
        // 창 이동·크기 알림으로 "아래쪽 테두리 끌기"를 판별합니다. 위치·크기 복원을 마친 뒤에 연결해야
        // 복원 때의 크기 변화를 사용자의 끌기로 오해하지 않습니다(복원은 메모 높이를 바꾸면 안 됨).
        // 기다리지 않습니다: 아래의 닫기 처리기 등록이 이 연결 때문에 늦어지면 안 됩니다.
        connectMemoLayoutToWindow(memoLayout, currentWindow).then((disconnect) => {
          if (layoutDestroyed) disconnect();
          else disconnectMemoLayout = disconnect;
        });
      }

    }

    if (currentWindow.label === "main" && appState._hydrated) {
      const savedWindows = [
        ...($state.snapshot(appState.activeExtraWindows) || []),
      ];

      if (savedWindows.length > 0) {
        // reload() 제거: 스토어는 앱 전체가 인스턴스 하나를 공유하므로,
        //    여기서 디스크를 다시 읽으면 다른 창이 방금 set()한(아직 디스크에 안 쓴)
        //    내용이 옛 파일 내용으로 되돌려져 사라집니다. LazyStore가 알아서 읽어옵니다.
        const mainStore = new LazyStore("tidy-task-config.json");

        const validWindows = [];

        for (const label of savedWindows) {
          try {
            const winData = await mainStore.get(label);

            if (!winData) continue;

            // 빈 창 판정은 저장 엔진·새 창 생성과 같은 기준(hasWindowContent)을 씁니다.
            const hasContent = hasWindowContent(winData);
            
            // ✨ 1. 시작할 때도 HTML 찌꺼기 필터링을 거쳐 진짜 빈 창은 명부에서 영구 삭제
            if (hasContent) {
              validWindows.push(label);
              const tX = winData.windowPosX ?? null;
              const tY = winData.windowPosY ?? null;
              const tW = winData.windowWidth ?? null;
              const tH = winData.windowHeight ?? null;

              // ✨ 2. 일반 메모장과 Tiny Note의 태생적 크기, 투명도, 제목을 완벽히 구분해서 부활시킴
              let isTiny = label.startsWith("tinynote-");
              
              // 🚨 [TCREI: Integrity] 롤업 상태에서 끝난 창은 초기 높이를 35px로 강제합니다.
              // 왜: 기본값(280px)으로 생성하면 StickerWindow.onMount에서 롤업을 복원하기 전까지
              //     순간적으로 큰 창이 보였다가 줄어드는 깜박임이 발생합니다.
              const isRolledUp = winData.isRolledUp || false;
              
              let winOpts = {
                url: "index.html",
                title: isTiny ? `Tiny Note ${label.split('-')[1]}` : `Tidy Task Note ${label.split('-')[1]}`,
                width: isTiny ? 250 : 380,
                height: (isTiny && isRolledUp) ? 35 : (isTiny ? 280 : 500),
                minWidth: isTiny ? TINY_NOTE_MIN_WIDTH : 250,
                minHeight: (isTiny && isRolledUp) ? 35 : (isTiny ? 45 : 300),
                decorations: false,
                transparent: !isTiny, // Tiny Note는 transparent false 기반이어야 테마 배경색이 정상 적용됨
                visible: false,
              };

              if (isVisiblePos(tX) && isVisiblePos(tY)) {
                winOpts.x = Math.round(tX);
                winOpts.y = Math.round(tY);
              }

              await new Promise((resolve) => {
                try {
                  const subWin = new WebviewWindow(label, winOpts);
             
                  subWin.once("tauri://created", async () => {
                    // 🚨 [TCREI: Integrity] 롤업 상태인 창은 저장된 크기로 복원하지 않고,
                    // 35px로 고정합니다. StickerWindow.onMount에서 철벽 락을 걸어줍니다.
                    if (isRolledUp && isTiny) {
                      try {
                        await subWin.setMaxSize(null);
                        await subWin.setMinSize(new LogicalSize(TINY_NOTE_MIN_WIDTH, TINY_NOTE_ROLLED_HEIGHT));
                        // ✨ [TCREI: Integrity] tW는 Logical 단위로 저장되어 있으므로 devicePixelRatio 나누기 제거
                        await subWin.setSize(new LogicalSize(isValidSize(tW) ? Math.round(tW) : 250, 35));
                        await subWin.setResizable(false);
                      } catch(e) {}
                    } else if (winData.isFullscreen) {
                      // ✨ [TCREI: Persistence] 서브 창 전체화면 복원
                      // 크기/위치를 먼저 설정한 후 전체화면 진입 → OS가 "이전 크기" 기억
                      if (isValidSize(tW) && isValidSize(tH)) {
                        try { await subWin.setSize(new LogicalSize(Math.round(tW), Math.round(tH))); } catch(e) {}
                      }
                      try { await subWin.setFullscreen(true); } catch(e) {}
                    } else if (isValidSize(tW) && isValidSize(tH)) {
                      try {
                        // ✨ [TCREI: Integrity] 저장 단위가 Logical이므로 LogicalSize로 복원
                        // 왜 변경했는가: 이전 PhysicalSize를 사용하면 DPI 스케일링(125%)에서
                        // Logical 380px → Physical(380) → 실제 380/1.25=304px로 축소됨
                        // 서브 창도 동일하게 화면 작업영역 안으로 가둡니다.
                        const safeSub = clampSizeToScreen(tW, tH);
                        await subWin.setSize(
                          new LogicalSize(safeSub.w, safeSub.h),
                        );
                      } catch (e) {}
                    }
                    try {
                      await subWin.show();
                    } catch (_) {}
                    resolve();
                  });
                 
                  subWin.once("tauri://error", () => {
                    console.warn(
                      `[Tidy Task] ${label} 창 생성 오류 — 계속 진행`,
                    );
                    resolve(); 
                  });
                  setTimeout(resolve, 5000);

                } catch (e) {
                  console.warn(`[Tidy Task] ${label} WebviewWindow 예외:`, e);
                  resolve();
                }
              });
            }
          } catch (e) {
            console.log(`[Tidy Task] ${label} 소생 실패 — 스킵`);
          }
        }

        if (validWindows.length !== savedWindows.length) {
          await mainStore.set("activeExtraWindows", validWindows);
          await mainStore.save();
          appState.activeExtraWindows = validWindows;
        }
      }
    }

    unlistenClose = await currentWindow.onCloseRequested(async (event) => {
      const win = getCurrentWindow();
      if (win.label === "settings") return;

      event.preventDefault();

      // 리마인더·환영·우클릭 메뉴 같은 보조 창은 저장할 데이터가 없으므로 바로 닫습니다.
      // 왜: 예전에는 보조 창도 닫힐 때 저장 엔진을 돌렸고, 그 저장이 매니저에게
      //     "리마인더 동기화" 신호를 보내 사용자가 방금 누른 "1시간 뒤 알림"을 초기화했습니다.
      if (!isDataWindow(win.label)) {
        await win.destroy();
        return;
      }

      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }

      // ✨ 매니저 창이 닫힐 때 권한을 미리 넘깁니다.
      // 권한과 점검 타이머를 내려놓은 뒤, 누가 닫히는지(라벨)를 함께 알려 후보에서 빼게 합니다.
      // 왜 여기서도 알리는가: 창이 실제로 사라지는 것은 아래의 저장이 모두 끝난 뒤라서,
      //   Rust의 "창이 사라졌다" 알림만 기다리면 그 사이 매니저가 비어 있게 됩니다.
      //   (두 알림 모두 같은 규칙으로 다시 계산하므로 두 번 와도 결과는 같습니다)
      if (appState.isManager) {
        appState.resignManager();
        await emit('window-roster-changed', { closed: win.label });
      }

      try {
        const factor = await win.scaleFactor();
        const nativeFullscreen = await win.isFullscreen();
        // 최소화된 채 닫히면(작업 표시줄에서 닫기 등) 윈도우가 창을 화면 밖(-32000)으로 옮겨 둔 상태이고
        // 크기도 0으로 보고되므로, 그때의 좌표·크기는 기억하지 않고 마지막으로 보이던 값을 유지합니다.
        const minimized = await win.isMinimized().catch(() => false);
        appState.isFullscreen = nativeFullscreen;

        // ✨ [TCREI: Persistence] 전체화면 상태에서 닫을 때는 크기/위치를 덮어쓰지 않습니다.
        // 왜: 전체화면 해상도(1920×1080 등)가 일반 창 크기로 저장되면,
        //     다음 실행 시 전체화면이 아닌데 전체화면 크기의 기형적 창이 열립니다.
        if (!nativeFullscreen && !minimized) {
          // setPosition() 과 같은 기준(outer)으로 저장해야 재시작 때 위치가 밀리지 않습니다.
          // 물리 좌표까지 함께 남겨 배율이 다른 모니터에서도 정확히 복원합니다.
          appState.rememberWindowPosition(await win.outerPosition(), factor);

          // 롤업 높이(35px)는 정상 복원 크기가 아닙니다. 롤업 직전 높이를 보존합니다.
          if (!(win.label.startsWith("tinynote-") && appState.isRolledUp)) {
            const size = await win.innerSize();
            const logicalSize = size.toLogical(factor);
            appState.windowWidth = logicalSize.width;
            appState.windowHeight = logicalSize.height;
          }
        }
      } catch (e) {}

      // saveNow 대신 flushPendingSaves: 예약만 되고 아직 기록되지 않은 변경분까지
      //    모두 디스크에 밀어넣고, 쓰기 큐가 완전히 빌 때까지 기다린 뒤 창을 파괴합니다.
      await appState.flushPendingSaves(true);
      await win.destroy();
    });

    // 마지막 한 글자 방어: 창이 포커스를 잃거나 화면에서 숨겨질 때 예약 저장을 즉시 확정합니다.
    // 왜: PC 종료/절전처럼 앱이 정상 종료 절차를 밟지 못하는 상황에서는
    //     500ms 디바운스 타이머가 그대로 증발해 마지막 입력이 사라집니다.
    if (isDataWindow(currentWindow.label)) {
      try {
        unlistenFocus = await currentWindow.onFocusChanged(({ payload: focused }) => {
          if (!focused) appState.flushPendingSaves();
        });
      } catch (e) {}
    }

    document.addEventListener("visibilitychange", handleVisibilityFlush);
    window.addEventListener("pagehide", handleVisibilityFlush);

    if (appState.customFonts && appState.customFonts.length > 0) {
      for (const cf of appState.customFonts) {
        try {
          const assetUrl = convertFileSrc(cf.path);
          const font = new FontFace(cf.name, `url(${assetUrl})`);
          const loadedFont = await font.load();
          document.fonts.add(loadedFont);
        } catch (e) {
          console.warn(`Saved font ${cf.name} could not be loaded`, e);
        }
      }
    }

    // 시작프로그램 등록 확인은 데이터 창만 합니다. (리마인더·우클릭 메뉴 같은 보조 창까지 매번 확인할 필요가 없습니다)
    // 기본은 켜짐입니다. 설정 창(동작 → 컴퓨터를 켜면 자동 실행)에서 끈 경우에는 다시 등록하지 않습니다. (lib/autostart.js)
    if (isDataWindow(currentWindow.label)) {
      try {
        await ensureLaunchAtStartup();
      } catch (error) {
        console.error("자동 시작 등록 실패:", error);
      }
    }

    if (currentWindow.label !== "settings") {
      unlistenHeaderDesign = await listen('req-set-header-design', (event) => applyHeaderDesignChoice(appState, event.payload, currentWindow.label));
      unlistenApplySettings = await listen(
        "req-apply-settings",
        async (event) => {
          const s = event.payload;

          // 모양·글자는 요청한 창만 바꾸지만 알림·무음은 모든 데이터 창이 함께 기억합니다.
          // 매니저만 바꾸면 다른 창이 다음에 저장하거나 권한을 이어받을 때 옛 값으로 돌아갑니다.
          const prevShowReminders = appState.showReminders;
          const sharedChanged = isDataWindow(currentWindow.label) && applySharedSettings(appState, s);
          if (sharedChanged && appState.isManager && appState.showReminders !== prevShowReminders) {
            if (appState.showReminders) {
              setTimeout(() => appState.checkReminders(true), 300);
            } else {
              const existingWindow = await WebviewWindow.getByLabel('reminder');
              if (existingWindow) await existingWindow.close();
            }
          }

          if (s.targetWindow && s.targetWindow !== currentWindow.label) {
            if (sharedChanged) await appState.saveNow();
            return;
          }

          if (s.headerDesign !== undefined) appState.headerDesign = s.headerDesign === 'modern' ? 'modern' : 'classic';
          appState.fontSize = s.fontSize;
          appState.uiFontSize = s.uiFontSize;
          appState.themeColor = s.themeColor;
          appState.uiFontFamily = s.uiFontFamily;
          appState.isDarkMode = s.isDarkMode;
          appState.showArchived = s.showArchived;
          appState.showNotes = s.showNotes;
          
          if (s.globalFont !== undefined && s.globalFont !== appState.fontFamily) {
            appState.applyFontToAllText(s.globalFont);
          }

          applyCSSVars();
          // 저장이 끝난 뒤 알립니다. D-Day 위젯·컨트롤·리마인더는 저장 알림(dday:window-updated 등)으로,
          // 저장소를 직접 읽는 아카이브 창은 이 알림으로 열린 채 바로 따라 바뀝니다(설정 창 [적용]).
          await appState.saveNow();
          void emit(APPEARANCE_CHANGED_EVENT, { label: currentWindow.label }).catch(() => {});
        },
      );

      // (창 하나의 내용 초기화는 상단 메뉴의 "모든 내용 초기화"가 맡습니다 — HeaderActions.svelte.
      //  설정 창의 "데이터 초기화"는 앱 데이터 전체를 지우는 절차라 여기로 오지 않습니다 — src-tauri/src/factory_reset.rs)

      // 설정 초기화: 이 창의 모양·글자·창 크기를 처음 상태로 되돌립니다. 할 일·메모는 건드리지 않습니다.
      // 알림·무음 같은 앱 전체 값은 설정 창이 이어서 보내는 'req-apply-settings'(기본값)로 맞춥니다.
      unlistenResetConfig = await currentWindow.listen(
        "req-reset-config",
        async () => {
          appState.fontFamily = "메이플스토리 L";
          appState.uiFontFamily = "메이플스토리 L";
          // 커스텀 폰트 목록은 앱 전체가 공유하는 자원이라 창 하나의 "설정 초기화"로 비우지 않습니다.
          // (예전에는 이 창의 글꼴 목록에서만 사라져 재시작 전까지 선택할 수 없었습니다.)
          appState.fontSize = 10;
          appState.headerDesign = 'classic';
          appState.uiFontSize = 10;
          appState.themeColor = "amber";
          appState.opacity = 1.0;
          appState.isPinned = false;
          appState.isDarkMode = false;
          appState.showArchived = true;
          appState.showNotes = true;

          appState.todoHeight = 145;
          appState.notesPaneHeight = DEFAULT_NOTES_H;
          appState.windowWidth = 380;
          appState.windowHeight = 500;
          // 아래 크기 변경은 프로그램이 한 것이라 메모 높이를 바꾸지 않습니다(hold).
          memoLayout.markProgrammatic();
          try {
            const win = getCurrentWindow();
            // 핀 표시만 꺼지면 실제 창은 계속 위에 남으므로 Windows의 고정 상태도 함께 풉니다.
            await win.setAlwaysOnTop(false);
            // 저장값(windowWidth/Height)이 논리 단위이므로 크기 적용도 논리 단위로 맞춥니다.
            // (물리 단위면 125%·150% 배율 화면에서 창이 작아졌습니다.)
            await win.setSize(new LogicalSize(380, 500));
          } catch (e) {}

          appState.applyFontToAllText("메이플스토리 L");
          applyCSSVars();
          await appState.saveNow();
          void emit(APPEARANCE_CHANGED_EVENT, { label: currentWindow.label }).catch(() => {});
        },
      );
    }

    // 트레이 요청(새 창·새 Tiny Note·좌표 초기화)과 커스텀 폰트 등록은 이제 매니저 창이 처리합니다.
    // (appState.setupManagerListeners 참고 — main이 닫혀 있어도 동작하도록 옮겼습니다)

    if (currentWindow.label !== "ctx-menu") {
      unlistenCtxAction = await currentWindow.listen('ctx-action', async (ev) => {
        const action = ev.payload;
        if (action.startsWith('tiny-')) {
          window.dispatchEvent(new CustomEvent('tiny-context-action', { detail: action }));
        }
        else if (contextEditor && ['undo', 'redo', 'cut', 'copy', 'paste', 'select-all'].includes(action)) {
          await currentWindow.setFocus();
          try { await runEditorContextAction(contextEditor, action); }
          catch (error) { console.warn('[ContextMenu] 편집 실행 실패:', error); }
        }
        else if (action === 'undo') appState.undo();
        else if (action === 'redo') appState.redo();
        else if (action === 'toggle-edit') appState.toggleEditMode();
        else if (action === 'spawn-window') appState.spawnNewWindow();
        else if (action === 'spawn-tiny') appState.spawnTinyNote();
        else if (action === 'open-meal') await toggleMeal();
        else if (action === 'open-archive') await openArchiveWindow();
        else if (action === 'open-dday-control') void appState.openDdayControl({ initialTab: 'list' });
        else if (action === 'open-dday-widget') await openDdayWidget();
        else if (action === 'open-toolkit') await invoke('toolkit_open', { role: 'toolkit-summon' });
        else if (action === 'toggle-archived') { appState.showArchived = !appState.showArchived; appState.save(); }
        else if (action === 'toggle-notes') { appState.showNotes = !appState.showNotes; appState.save(); }
        else if (action === 'dday-open-control') {
          void appState.openDdayControl({ focusDdayId: contextDdayId });
        }
        else if (action === 'dday-edit' && contextDdayId) {
          void appState.openDdayControl({ editDdayId: contextDdayId });
        }
        else if (action === 'dday-create') {
          void appState.openDdayControl({ openCreate: true });
        }
        else if (action === 'dday-complete' && contextDdayId) {
          appState.pushToHistory();
          await appState.applyDdayCommand('complete', { ddayId: contextDdayId });
        }
        else if (action === 'dday-delete' && contextDdayId) {
          appState.pushToHistory();
          await appState.applyDdayCommand('delete', { ddayId: contextDdayId, deleteLinkedTodo: false });
        }
        else if (action === 'todo-pin-dday' && contextTodoId) {
          const t = appState.todos.find((item) => item.id === contextTodoId);
          if (t) {
            if (t.deadline) void appState.pinTodoAsDday(t.id);
            else appState.pendingPinTodoId = t.id;
          }
        }
        else if (action === 'todo-open-dday' && contextTodoId) {
          const linked = appState.findActiveDdayForTodo(contextTodoId);
          void appState.openDdayControl({ focusDdayId: linked?.id || null });
        }
        else if (action === 'todo-unpin-dday' && contextTodoId) {
          void appState.unpinTodoDday(contextTodoId);
        }
        else if (action === 'todo-edit-deadline' && contextTodoId) {
          document.querySelector(`[data-todo-id="${CSS.escape(contextTodoId)}"] [data-todo-deadline-btn]`)?.click();
        }
        else if (action === 'todo-complete' && contextTodoId) {
          appState.toggleTodo(contextTodoId);
        }
        else if (action === 'todo-delete' && contextTodoId) {
          appState.deleteTodo(contextTodoId);
        }
        else if (action === 'cut') document.execCommand('cut');
        else if (action === 'copy') document.execCommand('copy');
        else if (action === 'paste') {
          try {
            const text = await navigator.clipboard.readText();
            document.execCommand('insertText', false, text);
          } catch (e) {}
        }
        else if (action === 'symbols') window.dispatchEvent(new CustomEvent('open-symbol-popup'));
        // 상단 메뉴의 [설정]과 같은 함수로 엽니다(창 크기·보내는 값이 한곳에서 정해지도록).
        else if (action === 'open-settings') await handleSettings();
        else if (action === 'open-help') {
          try {
            const existingHelp = await WebviewWindow.getByLabel('help');

            if (existingHelp) {
              await existingHelp.show();
              await existingHelp.unminimize();
              await existingHelp.setFocus();
            } else {
              const helpWin = new WebviewWindow('help', {
                url: 'help.html',
                title: '기능 설명',
                width: 600,
                height: 700,
                decorations: true,
                transparent: false,
                alwaysOnTop: false,
                center: true,
                visible: true,
                resizable: true
              });
              helpWin.once('tauri://error', (e) => {
                console.warn('[Help] 창 생성 오류:', e);
              });
            }
          } catch (e) { console.warn('[Help] 열기 실패:', e); }
        }
        else if (action === 'export') {
          try {
            const filePath = await saveDialog({
              title: 'Tidy Task 메모장으로 내보내기',
              defaultPath: 'tidy-task-export.txt',
              filters: [{ name: 'Text Files', extensions: ['txt'] }]
            });

            if (filePath) {
              const content = appState.exportToTxt();
              await writeTextFile(filePath, content);
            }
          } catch (e) { console.warn('[Export] 내보내기 실패:', e); }
        }
        else if (action === 'import') {
          try {
            const filePath = await openDialog({
              title: 'Tidy Task 메모장 가져오기',
              filters: [{ name: 'Text Files', extensions: ['txt'] }],
              multiple: false
            });

            if (filePath) {
              const content = await readTextFile(filePath);
              await appState.importFromTxt(content);
            }
          } catch (e) { console.warn('[Import] 가져오기 실패:', e); }
        }
      });

      // 메뉴를 닫지 않고 연속 서식 변경·히스토리 복구를 처리하는 양방향 IPC 리스너
      unlistenCtxLiveAction = await currentWindow.listen('ctx-live-action', async (ev) => {
        const payload = ev.payload;
        if (!payload || appState.isUpdateFrozen) return;
        if (contextToken && payload.token && payload.token !== contextToken) return;

        if (payload.kind === 'format') {
          if (!contextEditor?.hasSelection) return;
          // 최초 서식 변경 직전에 기준 스냅샷을 남겨 Undo로 원래 모양을 정확히 복원합니다.
          if (!contextSessionDirty) {
            appState.pushToHistory();
            contextSessionDirty = true;
          }
          const isTiny = currentWindow.label.startsWith('tinynote-');
          const result = applyEditorContextFormat(
            contextEditor,
            { op: payload.op, value: payload.value },
            appState.allFonts,
            {
              maxPt: isTiny ? Infinity : STABLE_MAX_PT,
              defaults: { fontFamily: appState.fontFamily, fontSize: appState.fontSize },
            }
          );
          if (!result?.ok) return;

          // 크기 연타(400ms 이내)는 1회 히스토리로 병합해 20칸 기록 스택 낭비를 막습니다.
          if (contextHistoryTimer) {
            clearTimeout(contextHistoryTimer);
            contextHistoryTimer = null;
          }
          if (payload.op === 'size') {
            contextHistoryTimer = setTimeout(() => {
              contextHistoryTimer = null;
              appState.pushToHistory();
            }, 400);
          } else {
            appState.pushToHistory();
          }

          void emitTo('ctx-menu', 'ctx-state-synced', {
            token: contextToken,
            patch: {
              selectionFormat: result.selectionFormat,
              canUndo: true,
              canRedo: appState.canRedo,
            },
          }).catch(() => {});
        } else if (payload.kind === 'toggle') {
          const act = payload.action;
          if (act === 'dday-channel' && contextDdayId) {
            const ch = payload.value?.channel;
            const target = appState.activeDdays.find((d) => d.id === contextDdayId);
            if (!target || !['showInTodo', 'showInBanner', 'showInWidget'].includes(ch)) return;
            // showInTodo 해제 시 연결된 할 일이 제거되므로, 실행 취소(↩)로 100% 원복되도록 직전 스냅샷을 남깁니다.
            appState.pushToHistory();
            await appState.applyDdayCommand('update', {
              ddayId: contextDdayId,
              patch: { [ch]: !target[ch] },
            });
            void emitTo('ctx-menu', 'ctx-state-synced', {
              token: contextToken,
              patch: {
                ddayBannerMeta: buildDdayBannerMetaById(contextDdayId),
                activeDdayCount: appState.activeDdays.length,
                bannerDdayCount: appState.bannerDdays.length,
                canUndo: appState.canUndo,
                canRedo: appState.canRedo,
              },
            }).catch(() => {});
          } else if (act === 'dday-banner-mode') {
            const nextMode = payload.value;
            if (!['single', 'bento', 'hidden'].includes(nextMode)) return;
            lastVisibleBannerMode = rememberVisibleBannerMode(nextMode, lastVisibleBannerMode);
            await appState.setDdayBannerMode(nextMode);
            void emitTo('ctx-menu', 'ctx-state-synced', {
              token: contextToken,
              patch: {
                ddayBannerMode: appState.ddayBannerMode,
                ddayBannerMeta: contextDdayId ? buildDdayBannerMetaById(contextDdayId) : null,
              },
            }).catch(() => {});
          } else if (act === 'toggle-dday-widget') {
            const res = await toggleDdayWidget();
            void emitTo('ctx-menu', 'ctx-state-synced', {
              token: contextToken,
              patch: { ddayWidgetOpen: res.open },
            }).catch(() => {});
          } else if (act === 'toggle-reminders') {
            const nextVal = toggleRemindersShared(payload.value);
            void emitTo('ctx-menu', 'ctx-state-synced', {
              token: contextToken,
              patch: { showReminders: nextVal },
            }).catch(() => {});
          } else if (act === 'toggle-archived') {
            appState.showArchived = !appState.showArchived;
            appState.save();
            void emitTo('ctx-menu', 'ctx-state-synced', {
              token: contextToken,
              patch: { showArchived: appState.showArchived },
            }).catch(() => {});
          } else if (act === 'toggle-notes') {
            appState.showNotes = !appState.showNotes;
            appState.save();
            void emitTo('ctx-menu', 'ctx-state-synced', {
              token: contextToken,
              patch: { showNotes: appState.showNotes },
            }).catch(() => {});
          } else if (act === 'toggle-banner') {
            lastVisibleBannerMode = rememberVisibleBannerMode(appState.ddayBannerMode, lastVisibleBannerMode);
            const nextMode = nextBannerToggleMode(appState.ddayBannerMode, lastVisibleBannerMode);
            await appState.setDdayBannerMode(nextMode);
            void emitTo('ctx-menu', 'ctx-state-synced', {
              token: contextToken,
              patch: { ddayBannerMode: appState.ddayBannerMode },
            }).catch(() => {});
          } else if (act === 'toggle-edit') {
            appState.toggleEditMode();
            void emitTo('ctx-menu', 'ctx-state-synced', {
              token: contextToken,
              patch: { isEditMode: appState.isEditMode },
            }).catch(() => {});
          } else if (act === 'tiny-pin') {
            appState.isPinned = !appState.isPinned;
            await currentWindow.setAlwaysOnTop(appState.isPinned).catch(() => {});
            appState.save();
            void emitTo('ctx-menu', 'ctx-state-synced', {
              token: contextToken,
              reassertTop: appState.isPinned,
              patch: { isPinned: appState.isPinned },
            }).catch(() => {});
          } else if (act === 'tiny-theme') {
            appState.pushToHistory();
            appState.cycleTinyNoteTheme();
            void emitTo('ctx-menu', 'ctx-state-synced', {
              token: contextToken,
              patch: {
                themeColor: appState.themeColor,
                isDarkMode: appState.isDarkMode,
                canUndo: appState.canUndo,
                canRedo: appState.canRedo,
              },
            }).catch(() => {});
          }
        } else if (payload.kind === 'history') {
          if (contextHistoryTimer) {
            clearTimeout(contextHistoryTimer);
            contextHistoryTimer = null;
            appState.pushToHistory();
          }
          if (payload.action === 'undo') await appState.undo();
          else if (payload.action === 'redo') await appState.redo();

          // Undo로 해당 할 일이나 D-Day 항목이 사라졌으면 메뉴를 안전하게 닫습니다.
          const refreshedTodo = contextTodoId ? buildTodoMetaById(contextTodoId) : null;
          const refreshedDday = contextDdayId ? buildDdayBannerMetaById(contextDdayId) : null;
          if ((contextType === 'todo' && contextTodoId && !refreshedTodo) || (contextType === 'dday-banner' && contextDdayId && !refreshedDday)) {
            contextEditor = null;
            void emitTo('ctx-menu', 'ctx-state-synced', { token: contextToken, close: true }).catch(() => {});
            return;
          }
          // 스냅샷 복원으로 DOM 노드가 교체되므로 기존 선택 Range를 정리해 깨진 참조를 막습니다.
          if (contextEditor) {
            contextEditor.range = null;
            contextEditor.hasSelection = false;
            contextEditor.selectionFormat = null;
          }
          void emitTo('ctx-menu', 'ctx-state-synced', {
            token: contextToken,
            patch: {
              canUndo: appState.canUndo,
              canRedo: appState.canRedo,
              themeColor: appState.themeColor,
              isDarkMode: appState.isDarkMode,
              todoMeta: refreshedTodo,
              ddayBannerMeta: refreshedDday,
              activeDdayCount: appState.activeDdays.length,
              bannerDdayCount: appState.bannerDdays.length,
              showArchived: appState.showArchived,
              showNotes: appState.showNotes,
              hasSelection: false,
              selectionFormat: null,
            },
          }).catch(() => {});
        }
      });
    }
  });

  // 업데이트 설치 직전 입력 잠금이 걸리면 떠 있던 우클릭 메뉴도 즉시 닫습니다.
  $effect(() => {
    if (appState.isUpdateFrozen && contextToken) {
      void emitTo('ctx-menu', 'ctx-state-synced', { token: contextToken, close: true }).catch(() => {});
    }
  });

  onDestroy(() => {
    window.removeEventListener("keydown", blockReloadShortcut, { capture: true });
    clearTimeout(bootSlowTimer);
    if (unlistenHeaderDesign) unlistenHeaderDesign();
    if (unlistenApplySettings) unlistenApplySettings();
    if (unlistenResetConfig) unlistenResetConfig();
    if (unlistenClose) unlistenClose();
    if (unlistenMove) unlistenMove();
    if (unlistenFocus) unlistenFocus();
    if (unlistenCtxAction) unlistenCtxAction();
    if (unlistenCtxLiveAction) unlistenCtxLiveAction();
    if (contextHistoryTimer) clearTimeout(contextHistoryTimer);
    window.removeEventListener("resize", handleBrowserResize);
    window.removeEventListener("tidy-dday-banner-layout", handleDdayBannerLayout);
    layoutDestroyed = true;
    disconnectMemoLayout?.();
    memoLayout.destroy();
    document.removeEventListener("visibilitychange", handleVisibilityFlush);
    window.removeEventListener("pagehide", handleVisibilityFlush);
    if (resizeSaveTimeout) clearTimeout(resizeSaveTimeout);
    if (moveSaveTimeout) clearTimeout(moveSaveTimeout);
  });

  $effect(() => {
    if (!appState.isReady) return;

    // ✨ [TCREI: Reactivity-Isolated] CSS 변수 재적용이 필요한 "설정 변경"만 트리거합니다.
    // 왜: 이전 코드에서는 appState.notes와 appState.todos도 여기에 포함되어 있었는데,
    //     이 두 값은 한 글자 입력할 때마다 변경되므로 매번 applyCSSVars()와 save()가
    //     불필요하게 실행되어 IME 조합을 방해하고, 이중 저장을 유발했습니다.
    //     notes/todos의 저장은 NoteEditor/TodoList 컴포넌트에서 이미 자체적으로 수행합니다.
    const triggers = [
      appState.fontFamily,
      appState.fontSize,
      appState.uiFontSize,
      appState.themeColor,
      appState.opacity,
      appState.isDarkMode,
      appState.showArchived,
      appState.showNotes,
    ];

    applyCSSVars();

    if (isFirstLoad) {
      isFirstLoad = false;
      return;
    }

    appState.save();
  });

  function confirmDelete() {
    appState.deleteSelected();
    showDeleteModal = false;
  }

  // ── 다중 선택 [아카이브] · [D-Day] ──
  // 한 번 누른 동작이 끝나기 전에 다시 누르면 같은 할 일이 두 번 보관·고정되므로 막습니다.
  let bulkBusy = $state(false);
  const BULK_DDAY_PICKER_KEY = "bulk-dday";
  // 달력이 이미 열려 있을 때 다시 누르면 닫기. (달력의 "초점 잃음"이 click보다 먼저 와서 pointerdown 때 봅니다)
  let bulkDdayToggleIntent = false;

  // [아카이브] 고르기 드롭다운(BulkArchiveMenu). 열려 있으면 { anchor: 버튼, rail: 도크 }.
  /** @type {{ anchor: HTMLElement, rail: HTMLElement | null } | null} */
  let archiveMenu = $state(null);

  /** 저장소 잠김 안내. 잠긴 동안에는 목록에서 뺀 결과를 저장할 수 없어, 보관함에만 들어가고 할 일이 되살아납니다. */
  function warnArchiveLocked() {
    if (!appState.storageError) return false;
    appState.triggerToast("notice", "저장소를 읽지 못해 지금은 보관할 수 없어요");
    return true;
  }

  // [아카이브]는 바로 보관하지 않고 "복사해서 보관 · 옮겨서 보관" 드롭다운을 엽니다. 열린 채 다시 누르면 닫힙니다.
  // (드롭다운의 바깥 누름 판정이 이 버튼을 빼 두어, 누르는 순간 닫혔다가 다시 열리는 일이 없습니다)
  /** @param {MouseEvent & { currentTarget: HTMLElement }} event */
  function handleArchiveClick(event) {
    if (archiveMenu) {
      closeArchiveMenu(false);
      return;
    }
    if (bulkBusy || appState.isUpdateFrozen || appState.selectedTodoIds.length === 0) return;
    if (warnArchiveLocked()) return;
    // 두 팝업이 겹쳐 뜨지 않게 일괄 [D-Day] 달력은 닫습니다.
    if (datePicker.openKey === BULK_DDAY_PICKER_KEY) datePicker.close("other");
    const anchor = event.currentTarget;
    archiveMenu = { anchor, rail: anchor.closest("[data-bulk-dock]") };
  }

  /** @param {boolean} returnFocus Esc로 닫았으면 키보드 초점을 [아카이브]로 돌려줍니다. */
  function closeArchiveMenu(returnFocus) {
    const anchor = archiveMenu?.anchor;
    archiveMenu = null;
    if (returnFocus && anchor?.isConnected) anchor.focus({ preventScroll: true });
  }

  /** @param {'copy' | 'move'} mode */
  function chooseArchiveMode(mode) {
    closeArchiveMenu(false);
    void archiveSelectedToBox(mode);
  }

  // 선택 모드가 끝나거나 고른 것이 없어지거나 업데이트로 잠기면 드롭다운도 닫습니다(가리킬 선택이 없음).
  $effect(() => {
    if (!archiveMenu) return;
    if (!appState.isEditMode || appState.selectedTodoIds.length === 0 || appState.isUpdateFrozen || !archiveMenu.anchor.isConnected) {
      closeArchiveMenu(false);
    }
  });

  // 고른 할 일을 아카이브(보관함) 카드로 하나씩 넣습니다.
  //   copy(복사해서 보관): 할 일은 그대로 · 선택도 그대로(이어서 [마감]·[D-Day] 가능).
  //   move(옮겨서 보관): 들어간 것을 확인한 뒤에만 할 일 목록에서 뺍니다.
  //     왜 확인 뒤에 빼는가: 보관이 실패했는데 먼저 지우면 할 일이 어디에도 남지 않습니다.
  /** @param {'copy' | 'move'} [mode] */
  async function archiveSelectedToBox(mode = "move") {
    if (bulkBusy || appState.isUpdateFrozen) return;
    // 저장소가 잠긴 동안(storageError)에는 목록에서 뺀 결과를 저장할 수 없어, 보관함에만 들어가고 할 일이 되살아납니다.
    if (warnArchiveLocked()) return;
    const picked = pickSelectedTodos($state.snapshot(appState.todos), $state.snapshot(appState.selectedTodoIds));
    if (picked.length === 0) return;
    bulkBusy = true;
    try {
      if (!archiveState.isReady) await archiveState.init();
      const look = { themeColor: appState.themeColor, isDarkMode: appState.isDarkMode, sourceLabel: appState.windowLabel };
      const added = await archiveState.addNotes(picked.map((todo) => todoToArchiveNote(todo, look)));
      const ok = Array.isArray(added);
      if (ok) {
        // Ctrl+Z는 "보관한 일" 전체를 되돌립니다: 그때 넣은 보관함 카드가 빠지고(옮겼다면 할 일도 돌아옴), Ctrl+Y면 다시 들어갑니다.
        const noteIds = added.map((note) => note.id);
        if (mode === "copy") {
          // 메모 창 내용이 그대로라 보통은 되돌리기 칸이 생기지 않습니다 → 칸을 강제로 남기고, 되돌릴 때 무엇이 빠졌는지 알립니다.
          appState.recordHistoryEffect({
            undo: async () => {
              await archiveState.removeNotes(noteIds);
              appState.triggerToast("notice", describeArchiveUndo(noteIds.length));
            },
            redo: () => archiveState.reinsertNotes(added),
          });
        } else {
          await appState.removeTodosByIds(picked.map((todo) => todo.id), {
            historyEffect: {
              undo: () => archiveState.removeNotes(noteIds),
              redo: () => archiveState.reinsertNotes(added),
            },
          });
        }
      }
      appState.triggerToast("notice", describeArchiveResult(picked.length, ok, mode));
    } catch (error) {
      console.error("아카이브 보관 실패:", error);
      appState.triggerToast("notice", describeArchiveResult(picked.length, false, mode));
    } finally {
      bulkBusy = false;
    }
  }

  /** @param {PointerEvent} event */
  function handleBulkDdayPointerDown(event) {
    if (event.button !== 0) return;
    bulkDdayToggleIntent = datePicker.isToggleTarget(BULK_DDAY_PICKER_KEY);
  }

  // 고른 할 일을 한 번에 D-Day로 고정합니다. 마감일 없는 할 일이 섞여 있으면 달력을 띄워 날짜를 한 번 고르게 하고,
  // 고른 날을 그 할 일들의 마감일로 함께 정합니다(한 개씩 고정할 때와 같은 흐름).
  /** @param {MouseEvent & { currentTarget: HTMLElement }} event */
  async function handleBulkDday(event) {
    // 두 팝업이 겹쳐 뜨지 않게 [아카이브] 드롭다운은 닫습니다.
    if (archiveMenu) closeArchiveMenu(false);
    const anchor = event.currentTarget;
    const viaKeyboard = event.detail === 0;
    const intent = bulkDdayToggleIntent;
    bulkDdayToggleIntent = false;
    if (intent && !viaKeyboard) {
      if (datePicker.openKey === BULK_DDAY_PICKER_KEY) datePicker.close("toggle");
      return;
    }
    if (bulkBusy || appState.isUpdateFrozen || appState.selectedTodoIds.length === 0) return;
    const plan = planBulkDdayPin(
      { todos: $state.snapshot(appState.todos), archivedTodos: [], ddayItems: $state.snapshot(appState.ddayItems) },
      $state.snapshot(appState.selectedTodoIds),
    );
    if (plan.needDate.length === 0) {
      bulkBusy = true;
      try { await appState.pinSelectedAsDdays(); } finally { bulkBusy = false; }
      return;
    }
    void datePicker.open({
      key: BULK_DDAY_PICKER_KEY,
      anchor,
      value: "",
      viaKeyboard,
      appearance: memoPickerAppearance(appState),
      // "날짜 없음"을 고르면(빈 값) 마감일이 있는 할 일만 고정합니다.
      onSelect: (value) => {
        if (bulkBusy) return;
        bulkBusy = true;
        appState.pinSelectedAsDdays(value || "").finally(() => { bulkBusy = false; });
      },
    });
  }

  // 선택 모드를 끝내거나 고른 것이 없어지면 일괄 [D-Day]용 달력도 닫습니다(가리킬 선택이 없음).
  $effect(() => {
    if (datePicker.openKey !== BULK_DDAY_PICKER_KEY) return;
    if (!appState.isEditMode || appState.selectedTodoIds.length === 0 || appState.isUpdateFrozen) datePicker.close("gone");
  });

  function isEditingActive() {
    const el = document.activeElement;
    return (
      el &&
      (el.tagName === "INPUT" ||
        el.tagName === "TEXTAREA" ||
        (el instanceof HTMLElement && el.isContentEditable))
    );
  }

  function handleGlobalKeydown(e) {
    if (appState.storageError) return;
    // ✨ 자간 단축키: Alt+Shift+N (좁히기) / Alt+Shift+W (넓히기)
    if (e.altKey && e.shiftKey) {
      if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        appState.adjustLetterSpacing(-0.05);
        return;
      }
      if (e.key.toLowerCase() === 'w') {
        e.preventDefault();
        appState.adjustLetterSpacing(0.05);
        return;
      }
    }

    if (e.ctrlKey || e.metaKey) {
      // ✨ Ctrl+S: 예약된 저장을 기다리지 않고 지금 바로 디스크에 기록합니다. (도움말에 안내된 단축키)
      if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        appState.flushPendingSaves(true).then((ok) => { if (ok) appState.triggerToast('save'); });
        return;
      }

      if (appState.isEditMode && appState.selectedTodoIds.length > 0) {
        const key = e.key.toLowerCase();
        if (key === 'b') { e.preventDefault(); appState.applyStyleToSelected('format', 'bold'); return; }
        if (key === 'i') { e.preventDefault(); appState.applyStyleToSelected('format', 'italic'); return; }
        if (key === 'u') { e.preventDefault(); appState.applyStyleToSelected('format', 'underline'); return; }
      }

      if (e.key.toLowerCase() === "z") {
        if (!isEditingActive()) {
          e.preventDefault();
          appState.undo();
        }
        return;
      }
      if (e.key.toLowerCase() === "y") {
        if (!isEditingActive()) {
          e.preventDefault();
          appState.redo();
        }
        return;
      }

      if (e.key.toLowerCase() === "c" && !isEditingActive()) {
        if (appState.isEditMode && appState.selectedTodoIds.length > 0) {
          e.preventDefault();
          let selectable = [...appState.filteredTodos];
          if (appState.showArchived) {
            selectable = [...selectable, ...appState.filteredArchivedTodos];
          }

          const selectedItemsInOrder = selectable
            .filter((t) => appState.selectedTodoIds.includes(t.id))
            .map((t) => {
              const temp = document.createElement("div");
              temp.innerHTML = t.text;
              return (temp.innerText || temp.textContent || "").trim();
            });

          if (selectedItemsInOrder.length > 0) {
            const copyText = selectedItemsInOrder.join("\n");
            navigator.clipboard
              .writeText(copyText)
              .then(() => {
                appState.triggerToast("copy");
              })
              .catch(console.error);
          }
        }
      }
    }
  }

  function handleGlobalPaste(e) {
    if (appState.storageError) return;
    if (isEditingActive()) return;
    if (!appState.isEditMode) return;

    const text = (e.clipboardData || e.originalEvent?.clipboardData)?.getData(
      "text/plain",
    );
    if (!text) return;

    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    if (lines.length === 0) return;

    if (lines.length > 10) {
      e.preventDefault();
      appState.triggerToast("limit");
      return;
    }

    e.preventDefault();
    appState.addMultipleTodos(lines);

    appState.triggerToast("paste");
  }
</script>

<svelte:window onkeydown={handleGlobalKeydown} onpaste={handleGlobalPaste} oncontextmenu={handleBarContextMenu} />

{#if getCurrentWindow().label === "settings"}
  <div class="h-screen w-screen bg-transparent overflow-hidden">
    <SettingsModal />
  </div>
{:else if getCurrentWindow().label === "reminder"}
  <ReminderPopup />
{:else if appState.storageError && isDataWindow(getCurrentWindow().label)}
  <div class="h-screen w-screen rounded-lg border border-red-300 bg-amber-50 p-5 text-sm text-red-800 flex flex-col justify-center gap-3">
    <strong>저장 데이터를 아직 읽지 못했습니다.</strong>
    <p>기존 내용을 보호하기 위해 편집과 저장을 멈췄습니다. 자동으로 다시 시도하고 있습니다.</p>
    <p>계속 이 화면이면 Tidy Task를 완전히 종료한 뒤 다시 실행해 주세요.</p>
    <button class="self-start rounded border border-red-300 px-3 py-1" onclick={() => getCurrentWindow().close()}>창 닫기</button>
  </div>
{:else if getCurrentWindow().label.startsWith("tinynote-") && appState.isReady}
  <!-- 본문을 그리다 오류가 나도 로딩 화면에 멈추지 않고 안내·복구 버튼을 보여 줍니다 (6.1.1) -->
  <svelte:boundary onerror={reportRenderError}>
    <StickerWindow />
    {#snippet failed(error, reset)}
      <WindowRescue mode="error" {error} onretry={reset} />
    {/snippet}
  </svelte:boundary>
{:else if getCurrentWindow().label === "archive"}
  <ArchiveWindow />
{:else if appState.isReady}
  <!-- 본문을 그리다 오류가 나도 로딩 화면에 멈추지 않고 안내·복구 버튼을 보여 줍니다 (6.1.1)
       왜: Svelte는 본문 첫 그리기가 오류로 끝나면 이전 화면("내용을 불러오는 중...")을 그대로 둡니다. -->
  <svelte:boundary onerror={reportRenderError}>
  <div
    class="h-screen w-screen flex flex-col overflow-hidden relative shadow-2xl rounded-lg border-2 transition-opacity duration-100"
    style="
      border-color: {appState.isDarkMode
      ? 'rgba(255,255,255,0.08)'
      : 'rgba(120,53,15,0.10)'};
      background-color: var(--global-theme-color);
      opacity: {appState.opacity};
      font-family: var(--ui-font-family);
      font-size: var(--ui-font-size);
    "
    role="presentation"
  >
    <!-- ✨ [세로 스냅] 위쪽 테두리 더블클릭 감지 영역 (4px 투명) -->
    <!-- 왜: decorations:false에서는 위쪽 테두리에 Titlebar가 덮여있어 OS의 세로 스냅이 작동하지 않습니다. -->
    <!-- 이 div가 최상단에서 더블클릭을 감지하여 세로 최대화를 대신 수행합니다. -->
    {#if !appState.isFullscreen && !appState.isRolledUp}
      <div
        class="absolute top-0 left-0 right-0 h-[4px] cursor-n-resize"
        style="z-index: 99999;"
        ondblclick={handleTopEdgeDblClick}
        role="presentation"
      ></div>
    {/if}

    <Titlebar />

    <MainToolbar />

    <!-- 저장소를 읽지 못해 저장이 잠긴 상태를 사용자에게 분명히 알립니다.
         왜: 조용히 실패하면 사용자가 계속 입력하다가 나중에 통째로 잃습니다.
         이 배너가 보이는 동안 앱은 디스크에 아무것도 쓰지 않고, 백그라운드에서
         스스로 재시도하다가 성공하면 배너가 사라지고 원래 데이터를 되살립니다. -->
    {#if appState.storageError}
      <div
        transition:slide={{ duration: 150 }}
        class="shrink-0 px-3 py-1.5 text-[11px] font-bold flex items-center gap-2"
        style="background-color: rgba(239,68,68,0.14); color: {appState.isDarkMode ? '#fca5a5' : '#b91c1c'};"
      >
        <span>저장소를 읽지 못했습니다. 데이터 보호를 위해 저장을 잠시 멈췄어요 (자동 재시도 중)</span>
      </div>
    {/if}

    <!-- ✨ [업데이트 안내] 새 버전이 발견되면 뜨는 얇은 알림 띠입니다.
         왜 매니저 창에서만 뜨는가: 메모장을 여러 개 켜 두어도 같은 알림이 겹쳐 뜨지 않도록,
         리마인더와 동일하게 "매니저 권한을 가진 창 하나"만 사용자에게 말을 겁니다. -->
    {#if appState.isUpdateBannerVisible && appState.updateInfo}
      <UpdateBanner />
    {/if}

    {#if appState.isEditMode}
      {@const visibleSelectedCount = appState.filteredTodos.filter((t) =>
        appState.selectedTodoIds.includes(t.id),
      ).length}
      {@const bulkLayoutSignature = `${appState.filteredTodos
        .map((t) => `${t.id}:${t.deadline || ""}`)
        .join("|")}#${todoBadgeFit.slotPx}`}
      <BulkSelectDock
        sortOrder={appState.sortOrder === "desc" ? "desc" : "asc"}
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
        busy={bulkBusy}
        frozen={appState.isUpdateFrozen}
        ddayPickerOpen={datePicker.openKey === BULK_DDAY_PICKER_KEY}
        archiveMenuOpen={archiveMenu !== null}
        onToggleAll={() =>
          appState.selectedTodoIds.length > 0
            ? appState.deselectAll()
            : appState.selectAll()}
        onToggleSort={() => appState.toggleDeadlineSort()}
        onArchive={handleArchiveClick}
        onDdayPointerDown={handleBulkDdayPointerDown}
        onDdayClick={handleBulkDday}
        onComplete={() => appState.archiveSelected()}
        onDelete={() => (showDeleteModal = true)}
      />
    {/if}

    <!-- [아카이브] 고르기 드롭다운: body로 옮겨 그려 할 일 목록·도크 위에 뜹니다(docs/PRD-bulk-archive-dropdown.md). -->
    <BulkArchiveMenu
      open={archiveMenu !== null}
      count={appState.selectedTodoIds.length}
      anchor={archiveMenu?.anchor ?? null}
      rail={archiveMenu?.rail ?? null}
      themeColor={appState.themeColor}
      dark={appState.isDarkMode}
      uiFontSizePt={appState.uiFontSize || 10}
      onchoose={chooseArchiveMode}
      onclose={closeArchiveMenu}
    />

    <MemoBody layout={memoLayout} onsplitterdown={startSplitterDrag} />

    {#if showDeleteModal}
      <div
        transition:fade={{ duration: 150 }}
        class="absolute inset-0 flex items-center justify-center p-4 bg-black/20 backdrop-blur-[2px]"
        style="z-index: 99999;"
      >
        <div
          transition:scale={{ duration: 200, start: 0.95 }}
          class="w-[220px] rounded-xl shadow-2xl flex flex-col overflow-hidden border"
          style="
            background-color: {appState.isDarkMode
            ? '#252830'
            : getTidyTheme(appState.themeColor).tidy.bg};
            border-color: {appState.isDarkMode
            ? 'rgba(255,255,255,0.1)'
            : 'rgba(0,0,0,0.08)'};
"
        >
          <div class="px-4 py-5 text-center flex flex-col gap-1">
            <span
              class="text-[12px] font-bold"
              style="color: {appState.isDarkMode ? '#e2e8f0' : '#1f2937'};"
            >
              선택한 항목 삭제
            </span>
            <span
              class="text-[10px]"
              style="color: {appState.isDarkMode ? '#94a3b8' : '#6b7280'};"
            >
              정말로 완전히 지울까요?
            </span>
          </div>

          <div
            class="flex border-t"
            style="border-color: {appState.isDarkMode
              ? 'rgba(255,255,255,0.06)'
              : 'rgba(0,0,0,0.06)'};"
          >
            <button
              onclick={() => (showDeleteModal = false)}
              class="flex-1 py-2 text-[11px] font-bold transition-colors active:bg-black/5"
              style="color: {appState.isDarkMode
                ? '#94a3b8'
                : '#6b7280'}; border-right: 1px solid {appState.isDarkMode
                ? 'rgba(255,255,255,0.06)'
                : 'rgba(0,0,0,0.06)'};"
            >
              취소
            </button>
            <button
              onclick={confirmDelete}
              class="flex-1 py-2 text-[11px] font-bold text-red-500 transition-colors hover:text-red-600 active:bg-red-500/10"
            >
              확인
            </button>
          </div>
        </div>
      </div>
    {/if}

    {#if appState.showMaxWindowToast}
      <div
        transition:scale={{ duration: 300, start: 0.8, opacity: 0 }}
        class="absolute inset-0 flex items-center justify-center pointer-events-none px-4"
        style="z-index: 99999;"
      >
        <div
          class="px-4 py-2.5 rounded-[20px] shadow-xl flex items-center gap-2 border"
          style="
            background-color: {appState.isDarkMode
            ? 'rgba(2, 44, 34, 0.95)'
            : 'rgba(240, 253, 244, 0.95)'}; 
            backdrop-filter: blur(4px);
            border-color: {appState.isDarkMode
            ? 'rgba(52, 211, 153, 0.2)'
            : 'rgba(74, 222, 128, 0.4)'};
            box-shadow: 0 8px 25px rgba(5, 150, 105, 0.15);
          "
        >
          <span class="text-[14px] leading-none mb-[1px]">🌱</span>
          <span
            class="text-[11px] font-extrabold tracking-tight"
            style="color: {appState.isDarkMode ? '#6ee7b7' : '#059669'};"
          >
            더이상 생성할 수 없습니다(최대 10개)
          </span>
        </div>
      </div>
    {/if}

    {#if appState.showPasteLimitToast || appState.showCopySuccessToast || appState.showPasteSuccessToast || appState.showSaveToast || appState.showDdayKeptToast || appState.noticeToastMessage}
      <div
        transition:scale={{ duration: 300, start: 0.8, opacity: 0 }}
        class="absolute inset-x-0 top-1/2 -translate-y-1/2 flex items-center justify-center pointer-events-none px-4"
        style="z-index: 99999;"
      >
        {#if appState.showPasteLimitToast}
          <div
            class="px-4 py-2.5 rounded-[20px] shadow-xl flex items-center gap-2 border"
            style="
              background-color: {appState.isDarkMode
              ? 'rgba(69, 10, 10, 0.95)'
              : 'rgba(254, 242, 242, 0.95)'}; 
              backdrop-filter: blur(4px);
              border-color: {appState.isDarkMode
              ? 'rgba(248, 113, 113, 0.2)'
              : 'rgba(248, 113, 113, 0.4)'};
              box-shadow: 0 8px 25px rgba(220, 38, 38, 0.15);
            "
          >
            <span class="text-[14px] leading-none mb-[1px]">🚫</span>
            <span
              class="text-[11px] font-extrabold tracking-tight"
              style="color: {appState.isDarkMode ? '#fca5a5' : '#dc2626'};"
            >
              10줄 이상 붙여넣기는 불가합니다.
            </span>
          </div>
        {:else if appState.showCopySuccessToast}
          <div
            class="px-5 py-3 rounded-[20px] shadow-xl flex flex-col items-center justify-center gap-1 border text-center"
            style="
              background-color: {appState.isDarkMode
              ? 'rgba(30, 58, 138, 0.95)'
              : 'rgba(239, 246, 255, 0.95)'}; 
              backdrop-filter: blur(4px);
              border-color: {appState.isDarkMode
              ? 'rgba(96, 165, 250, 0.2)'
              : 'rgba(96, 165, 250, 0.4)'};
              box-shadow: 0 8px 25px rgba(37, 99, 235, 0.15);
            "
          >
            <span
              class="text-[18px] leading-none mb-0.5"
              style="animation: bounce 1s infinite;">📋</span
            >
            <span
              class="text-[11px] font-extrabold tracking-tight"
              style="color: {appState.isDarkMode
                ? '#93c5fd'
                : '#2563eb'}; line-height: 1.4;"
            >
              내용을 복사했습니다!<br />이제 붙여넣기 해보세요
            </span>
          </div>
        {:else if appState.showPasteSuccessToast}
          <div
            class="px-4 py-2.5 rounded-[20px] shadow-xl flex items-center gap-2 border"
            style="
              background-color: {appState.isDarkMode
              ? 'rgba(20, 83, 45, 0.95)'
              : 'rgba(240, 253, 244, 0.95)'}; 
              backdrop-filter: blur(4px);
              border-color: {appState.isDarkMode
              ? 'rgba(74, 222, 128, 0.2)'
              : 'rgba(74, 222, 128, 0.4)'};
              box-shadow: 0 8px 25px rgba(22, 163, 74, 0.15);
            "
          >
            <span class="text-[14px] leading-none mb-[1px]">✨</span>
            <span
              class="text-[11px] font-extrabold tracking-tight"
              style="color: {appState.isDarkMode ? '#86efac' : '#16a34a'};"
            >
              할 일 목록에 추가되었습니다!
            </span>
          </div>
        {:else if appState.showSaveToast}
          <!-- Ctrl+S 즉시 저장 안내 (붙여넣기 완료 안내와 같은 디자인) -->
          <div
            class="px-4 py-2.5 rounded-[20px] shadow-xl flex items-center gap-2 border"
            style="
              background-color: {appState.isDarkMode
              ? 'rgba(20, 83, 45, 0.95)'
              : 'rgba(240, 253, 244, 0.95)'};
              backdrop-filter: blur(4px);
              border-color: {appState.isDarkMode
              ? 'rgba(74, 222, 128, 0.2)'
              : 'rgba(74, 222, 128, 0.4)'};
              box-shadow: 0 8px 25px rgba(22, 163, 74, 0.15);
            "
          >
            <span class="text-[14px] leading-none mb-[1px]">💾</span>
            <span
              class="text-[11px] font-extrabold tracking-tight"
              style="color: {appState.isDarkMode ? '#86efac' : '#16a34a'};"
            >
              지금 내용을 저장했습니다!
            </span>
          </div>
        {:else if appState.showDdayKeptToast}
          <div
            class="px-3.5 py-2.5 rounded-[18px] shadow-xl flex items-center gap-2 border max-w-full"
            style="
              background-color: {appState.isDarkMode
              ? 'rgba(30, 41, 59, 0.96)'
              : 'rgba(255, 251, 235, 0.97)'};
              backdrop-filter: blur(6px);
              border-color: {appState.isDarkMode
              ? 'rgba(251, 191, 36, 0.35)'
              : 'rgba(217, 119, 6, 0.35)'};
              box-shadow: 0 10px 26px rgba(15, 23, 42, 0.18);
            "
          >
            <span
              class="w-5 h-5 rounded-md flex items-center justify-center shrink-0"
              style="
                background-color: {appState.isDarkMode
                ? 'rgba(251, 191, 36, 0.2)'
                : 'rgba(217, 119, 6, 0.14)'};
                color: {appState.isDarkMode ? '#fbbf24' : '#b45309'};
              "
            >
              <Flag size={12} strokeWidth={2.4} />
            </span>
            <span
              class="text-[11px] font-extrabold tracking-tight leading-snug"
              style="color: {appState.isDarkMode ? '#fef3c7' : '#92400e'};"
            >
              할 일만 지우고 D-Day는 컨트롤 타워에 남겼어요
            </span>
          </div>
        {:else if appState.noticeToastMessage}
          <!-- 다중 선택 [아카이브]·[D-Day] 결과 안내 (D-Day 남김 안내와 같은 모양) -->
          <div
            class="px-3.5 py-2.5 rounded-[18px] shadow-xl flex items-center gap-2 border max-w-full"
            role="status"
            style="
              background-color: {appState.isDarkMode
              ? 'rgba(30, 41, 59, 0.96)'
              : 'rgba(255, 251, 235, 0.97)'};
              backdrop-filter: blur(6px);
              border-color: {appState.isDarkMode
              ? 'rgba(251, 191, 36, 0.35)'
              : 'rgba(217, 119, 6, 0.35)'};
              box-shadow: 0 10px 26px rgba(15, 23, 42, 0.18);
            "
          >
            <span
              class="w-5 h-5 rounded-md flex items-center justify-center shrink-0"
              style="
                background-color: {appState.isDarkMode
                ? 'rgba(251, 191, 36, 0.2)'
                : 'rgba(217, 119, 6, 0.14)'};
                color: {appState.isDarkMode ? '#fbbf24' : '#b45309'};
              "
            >
              <Check size={12} strokeWidth={3} />
            </span>
            <span
              class="text-[11px] font-extrabold tracking-tight leading-snug"
              style="color: {appState.isDarkMode ? '#fef3c7' : '#92400e'};"
            >
              {appState.noticeToastMessage}
            </span>
          </div>
        {/if}
      </div>
    {/if}

    <!-- ✨ [업데이트 안내] 배너를 누르면 열리는 단계별 안내 창 -->
    {#if appState.isUpdateGuideOpen}
      <UpdateGuide />
    {/if}

    <!-- ✨ [업데이트 안내] 설정에서 직접 확인했을 때의 "이미 최신" 응답 -->
    {#if appState.showUpToDateToast}
      <div
        transition:scale={{ duration: 300, start: 0.8, opacity: 0 }}
        class="absolute inset-0 flex items-center justify-center pointer-events-none px-4"
        style="z-index: 99999;"
      >
        <div
          class="px-4 py-2.5 rounded-[20px] shadow-xl flex items-center gap-2 border"
          style="
            background-color: {appState.isDarkMode
            ? 'rgba(20, 83, 45, 0.95)'
            : 'rgba(240, 253, 244, 0.95)'};
            backdrop-filter: blur(4px);
            border-color: {appState.isDarkMode
            ? 'rgba(74, 222, 128, 0.2)'
            : 'rgba(74, 222, 128, 0.4)'};
            box-shadow: 0 8px 25px rgba(22, 163, 74, 0.15);
          "
        >
          <span class="text-[14px] leading-none mb-[1px]">✅</span>
          <span
            class="text-[11px] font-extrabold tracking-tight"
            style="color: {appState.isDarkMode ? '#86efac' : '#16a34a'};"
          >
            이미 최신 버전을 쓰고 계세요!
          </span>
        </div>
      </div>
    {/if}
  </div>

  <FloatingRTE />
    {#snippet failed(error, reset)}
      <WindowRescue mode="error" {error} onretry={reset} />
    {/snippet}
  </svelte:boundary>
{:else if bootSlow && isDataWindow(getCurrentWindow().label)}
  <WindowRescue mode="slow" />
{:else}
  <div
    class="h-screen w-screen flex flex-col items-center justify-center transition-colors"
    style="background-color: {appState.isDarkMode ? '#23272e' : '#f4ebce'};"
  >
    <div class="animate-pulse flex flex-col items-center gap-2">
      <span
        class="text-[11px] font-bold tracking-widest"
        style="color: {appState.isDarkMode ? '#6b7280' : '#d97706'};"
      >
        내용을 불러오는 중...
      </span>
    </div>
  </div>
{/if}

<!-- ✨ [업데이트 설치 직전] 입력 잠금 덮개.
     메모 창은 마지막 저장을 마친 뒤 설치가 끝날 때까지(앱이 닫힐 때까지) 새 입력을 받지 않습니다.
     설정 창도 저장·설치 단계에서는 막습니다. 여기서 바꾼 설정은 이미 저장을 마친 메모 창에 기록되지 못하기 때문입니다. -->
{#if appState.isUpdateFrozen || (getCurrentWindow().label === "settings" && (appState.updateInstallPhase === "preparing" || appState.updateInstallPhase === "installing"))}
  <UpdateInstallOverlay />
{/if}
